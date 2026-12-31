import { afterEach, expect, it } from 'bun:test';
import {
	createOAuth2Client,
	extractPropFromIdentity,
	normalizeProviderIdentity
} from '../src';
import { providers } from '../src/providers';

const POLAR_USER = 10_579;
const redirectUri = 'https://app.example.test/callback';
const realFetch = globalThis.fetch;
const answerWith = (body: Record<string, unknown>) => {
	const requests: Request[] = [];
	const answer = async (
		input: string | URL | Request,
		init?: RequestInit
	) => {
		requests.push(new Request(input, init));

		return Response.json(body);
	};
	globalThis.fetch = Object.assign(answer, {
		preconnect: realFetch.preconnect
	});

	return requests;
};

afterEach(() => {
	globalThis.fetch = realFetch;
});

it('sends people to their own Cognito domain', async () => {
	const client = await createOAuth2Client('amazoncognito', {
		clientId: 'id',
		clientSecret: 'secret',
		domain: 'acme.auth.us-east-1.amazoncognito.com',
		redirectUri
	});
	const url = await client.createAuthorizationUrl({
		codeVerifier: 'x'.repeat(43),
		state: 's'
	});
	expect(url.hostname).toBe('acme.auth.us-east-1.amazoncognito.com');
});

it('asks the Keycloak realm, not Kick, who someone is', async () => {
	const requests = answerWith({ sub: 'person' });
	const client = await createOAuth2Client('keycloak', {
		clientId: 'id',
		clientSecret: 'secret',
		realmURL: 'https://login.example.test/realms/acme',
		redirectUri
	});
	expect(await client.fetchUserProfile('token')).toEqual({ sub: 'person' });
	expect(requests[0]?.url).toBe(
		'https://login.example.test/realms/acme/protocol/openid-connect/userinfo'
	);
});

it('speaks to TikTok, by its names for things', async () => {
	const requests = answerWith({
		access_token: 'token',
		data: { user: { open_id: 'person' } },
		open_id: 'person'
	});
	const client = await createOAuth2Client('tiktok', {
		clientId: 'key',
		clientSecret: 'secret',
		redirectUri
	});
	const url = await client.createAuthorizationUrl({
		codeVerifier: 'x'.repeat(43),
		scope: ['user.info.basic', 'video.list'],
		state: 's'
	});
	expect(url.searchParams.get('client_key')).toBe('key');
	expect(url.searchParams.get('scope')).toBe('user.info.basic,video.list');
	const tokens = await client.validateAuthorizationCode({
		code: 'code',
		codeVerifier: 'x'.repeat(43)
	});
	await client.refreshAccessToken('refresh');
	await client.revokeToken('token');
	const bodies = await Promise.all(
		requests.map(
			async (request) => new URLSearchParams(await request.text())
		)
	);
	expect(bodies.map((body) => body.get('client_key'))).toEqual([
		'key',
		'key',
		'key'
	]);
	expect(bodies.some((body) => body.has('client_id'))).toBe(false);
	const profile = await client.fetchUserProfile('token');
	const asked = requests.at(-1);
	expect(asked?.url).toStartWith(
		'https://open.tiktokapis.com/v2/user/info/?fields=open_id'
	);
	expect(asked?.headers.get('authorization')).toBe('Bearer token');
	const { subject, subjectType } = providers.tiktok;
	const fromTokens = normalizeProviderIdentity({
		identity: tokens,
		providerConfiguration: providers.tiktok,
		source: 'tokenResponse'
	});
	expect(extractPropFromIdentity(profile, subject, subjectType)).toBe(
		'person'
	);
	expect(extractPropFromIdentity(fromTokens, subject, subjectType)).toBe(
		'person'
	);
});

it('reads a Polar Flow person from the token response', () => {
	const { polaraccesslink } = providers;
	expect(polaraccesslink.subjectBySource.tokenResponse).toEqual([
		'x_user_id'
	]);
	expect(
		normalizeProviderIdentity({
			identity: { access_token: 'token', x_user_id: POLAR_USER },
			providerConfiguration: polaraccesslink,
			source: 'tokenResponse'
		})
	).toHaveProperty('x_user_id', POLAR_USER);
});

it('finds the person in any OIDC id token, where the standard puts them', () => {
	const missing = Object.entries(providers)
		.filter(([, provider]) => provider.isOIDC)
		.filter(([, provider]) => {
			const identity = normalizeProviderIdentity({
				identity: { sub: 'person' },
				providerConfiguration: provider,
				source: 'idToken'
			});

			return (
				extractPropFromIdentity(
					identity,
					provider.subject,
					provider.subjectType
				) !== 'person'
			);
		})
		.map(([name]) => name);
	expect(missing).toEqual([]);
});
