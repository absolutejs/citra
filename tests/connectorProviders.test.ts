import { afterEach, expect, test } from 'bun:test';
import { createOAuth2Client } from '../src';

const original = globalThis.fetch;
const requests: Request[] = [];
const respond = (body: Record<string, unknown>) => {
	globalThis.fetch = async (input, init) => {
		requests.push(
			input instanceof Request ? input : new Request(input, init)
		);

		return Response.json(body);
	};
};
afterEach(() => {
	globalThis.fetch = original;
	requests.length = 0;
});

const base: { clientId: string; clientSecret: string; redirectUri: string } = {
	clientId: 'client',
	clientSecret: 'secret',
	redirectUri: 'https://example.test/callback'
};

test('tenant providers send every request to the configured tenant', async () => {
	respond({ access_token: 'synthetic', token_type: 'Bearer' });
	const zendesk = await createOAuth2Client('zendesk', {
		...base,
		subdomain: 'acme'
	});
	const url = await zendesk.createAuthorizationUrl({
		codeVerifier: 'v'.repeat(43),
		scope: ['read'],
		state: 's'
	});
	expect(url.origin).toBe('https://acme.zendesk.com');
	await zendesk.validateAuthorizationCode({
		code: 'code',
		codeVerifier: 'v'.repeat(43)
	});
	expect(requests[0]?.url).toBe('https://acme.zendesk.com/oauth/tokens');
});

test('tenant names that would leave the provider domain are refused', async () => {
	await Promise.all(
		['evil.com/x', 'a@b', 'a..b', '-a', ''].map(async (subdomain) => {
			await expect(
				createOAuth2Client('zendesk', { ...base, subdomain })
			).rejects.toThrow();
		})
	);
	await expect(
		createOAuth2Client('shopify', { ...base, shop: 'shop.evil.com' })
	).rejects.toThrow();
	await expect(
		createOAuth2Client('databricks', { ...base, host: 'https://evil.com' })
	).rejects.toThrow();
	const shop = await createOAuth2Client('shopify', {
		...base,
		shop: 'Acme.myshopify.com'
	});
	const url = await shop.createAuthorizationUrl({
		scope: ['read_products', 'write_orders'],
		state: 's'
	});
	expect(url.origin).toBe('https://acme.myshopify.com');
	expect(url.searchParams.get('scope')).toBe('read_products,write_orders');
});

test('Shopify asks for expiring offline tokens', async () => {
	respond({ access_token: 'synthetic', refresh_token: 'r' });
	const shop = await createOAuth2Client('shopify', { ...base, shop: 'acme' });
	await shop.validateAuthorizationCode({ code: 'code' });
	const body = new URLSearchParams(await requests[0]!.text());
	expect(body.get('expiring')).toBe('1');
});

test('Basecamp uses Launchpad type parameters', async () => {
	respond({ access_token: 'synthetic', refresh_token: 'r' });
	const basecamp = await createOAuth2Client('basecamp', base);
	const url = await basecamp.createAuthorizationUrl({ state: 's' });
	expect(url.searchParams.get('type')).toBe('web_server');
	await basecamp.validateAuthorizationCode({ code: 'code' });
	await basecamp.refreshAccessToken('r');
	const [exchange, refresh] = await Promise.all(
		requests.map(
			async (request) => new URLSearchParams(await request.text())
		)
	);
	expect(exchange?.get('type')).toBe('web_server');
	expect(refresh?.get('type')).toBe('refresh');
});

test('Mailchimp metadata is read with the OAuth scheme', async () => {
	respond({ dc: 'us1', login: { email: 'a@b.test' }, user_id: 7 });
	const mailchimp = await createOAuth2Client('mailchimp', base);
	await mailchimp.fetchUserProfile('token');
	expect(requests[0]?.headers.get('Authorization')).toBe('OAuth token');
});

test('Printful gets its redirect as redirect_url', async () => {
	const printful = await createOAuth2Client('printful', base);
	const url = await printful.createAuthorizationUrl({ state: 's' });
	expect(url.searchParams.get('redirect_url')).toBe(base.redirectUri);
});

test('Square and DocuSign stay in their environment', async () => {
	const square = await createOAuth2Client('square', {
		...base,
		environment: 'sandbox'
	});
	expect(
		(
			await square.createAuthorizationUrl({
				scope: ['MERCHANT_PROFILE_READ'],
				state: 's'
			})
		).origin
	).toBe('https://connect.squareupsandbox.com');
	const docusign = await createOAuth2Client('docusign', {
		...base,
		environment: 'production'
	});
	expect(
		(
			await docusign.createAuthorizationUrl({
				codeVerifier: 'v'.repeat(43),
				scope: ['signature'],
				state: 's'
			})
		).origin
	).toBe('https://account.docusign.com');
});
