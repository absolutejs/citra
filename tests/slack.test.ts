import { expect, test } from 'bun:test';
import { createOAuth2Client } from '../src';

const TOKENS_ALREADY_GONE = [
	'invalid_auth',
	'token_revoked',
	'token_expired',
	'account_inactive'
];

/* Slack reads a revocation's token only from a form body or a bearer
 * header (a JSON body answers `not_authed`), and reports the outcome as
 * `ok` in an HTTP 200. The stand-in answers by token: `gone-<error>` and
 * `fail-<error>` as Slack would for that error, anything else ok. */
for (const provider of ['slack', 'slackuser'] as const)
	test(`${provider} revokes with a bearer token and reads Slack's ok`, async () => {
		const original = globalThis.fetch;
		const requests: Request[] = [];
		globalThis.fetch = async (input) => {
			if (!(input instanceof Request)) throw Error('Expected Request');
			requests.push(input);
			const token = (input.headers.get('authorization') ?? '').replace(
				'Bearer ',
				''
			);
			const error = token.split('-').slice(1).join('_');

			return Response.json(
				error ? { error, ok: false } : { ok: true, revoked: true }
			);
		};
		try {
			const client = await createOAuth2Client(provider, {
				clientId: 'client',
				clientSecret: 'secret',
				redirectUri: 'https://example.test/callback'
			});
			expect(client.resolveRevocationInput({ accessToken: 'xoxp' })).toBe(
				'xoxp'
			);
			await client.revokeToken('xoxp');
			const [sent] = requests;
			expect(sent?.url).toBe('https://slack.com/api/auth.revoke');
			expect(sent?.method).toBe('POST');
			expect(sent?.headers.get('authorization')).toBe('Bearer xoxp');
			// The client's secret never goes to the revocation endpoint.
			expect((await sent?.text()) ?? '').not.toContain('secret');
			expect(sent?.headers.get('content-type') ?? '').not.toContain(
				'json'
			);

			// A token Slack no longer accepts is already revoked.
			await Promise.all(
				TOKENS_ALREADY_GONE.map((error) =>
					client.revokeToken(`gone-${error.replaceAll('_', '-')}`)
				)
			);
			// Anything else is a failure, though the HTTP status is 200.
			await expect(
				client.revokeToken('fail-ratelimited')
			).rejects.toThrow('Slack revocation failed: ratelimited');
		} finally {
			globalThis.fetch = original;
		}
	});
