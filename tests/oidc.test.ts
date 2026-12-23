import { Buffer } from 'node:buffer';
import { describe, expect, test } from 'bun:test';
import { createOIDCClient, verifyIdToken } from '../src/oidc';
import { decodeJWT, encodeBase64 } from '../src/utils';

const MS_PER_SECOND = 1000;
const ONE_HOUR_SECONDS = 3600;
const RSA_MODULUS_LENGTH = 2048;

const ISSUER = 'https://idp.example.com';
const AUDIENCE = 'client-123';

const toBase64Url = (input: string | Uint8Array) =>
	encodeBase64(
		typeof input === 'string' ? new TextEncoder().encode(input) : input
	)
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

const buildIdToken = async (input: {
	alg: string;
	additionalClaims?: Record<string, unknown>;
	audience?: string | string[];
	expiresInSeconds?: number;
	issuer?: string;
	kid: string;
	nonce?: string;
	signParams: AlgorithmIdentifier | EcdsaParams;
	signingKey: CryptoKey;
	subject?: string;
}) => {
	const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);
	const header: Record<string, string> = {
		alg: input.alg,
		kid: input.kid,
		typ: 'JWT'
	};
	const payload: Record<string, unknown> = {
		aud: input.audience ?? AUDIENCE,
		exp: nowSeconds + (input.expiresInSeconds ?? ONE_HOUR_SECONDS),
		iat: nowSeconds,
		iss: input.issuer ?? ISSUER,
		nonce: input.nonce,
		sub: input.subject ?? 'user-789',
		...input.additionalClaims
	};
	const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(
		JSON.stringify(payload)
	)}`;
	const signature = await crypto.subtle.sign(
		input.signParams,
		input.signingKey,
		new TextEncoder().encode(signingInput)
	);

	return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
};

const exportPublicJwk = async (publicKey: CryptoKey, kid: string) => {
	const jwk: JsonWebKey & { kid?: string } = await crypto.subtle.exportKey(
		'jwk',
		publicKey
	);
	jwk.kid = kid;

	return jwk;
};

const rsaKeyPair = await crypto.subtle.generateKey(
	{
		hash: 'SHA-256',
		modulusLength: RSA_MODULUS_LENGTH,
		name: 'RSASSA-PKCS1-v1_5',
		publicExponent: new Uint8Array([1, 0, 1])
	},
	true,
	['sign', 'verify']
);
const rsaJwk = await exportPublicJwk(rsaKeyPair.publicKey, 'rsa-key');
const rsaParams: AlgorithmIdentifier = { name: 'RSASSA-PKCS1-v1_5' };

const ecKeyPair = await crypto.subtle.generateKey(
	{ name: 'ECDSA', namedCurve: 'P-256' },
	true,
	['sign', 'verify']
);
const ecJwk = await exportPublicJwk(ecKeyPair.publicKey, 'ec-key');
const ecParams: EcdsaParams = { hash: 'SHA-256', name: 'ECDSA' };

describe('createOIDCClient', () => {
	test('validates successful HTTP token responses', async () => {
		const originalFetch = globalThis.fetch;
		globalThis.fetch = async (input) => {
			const url = input instanceof Request ? input.url : input.toString();
			if (url.endsWith('/.well-known/openid-configuration')) {
				return Response.json({
					authorization_endpoint: `${ISSUER}/authorize`,
					issuer: ISSUER,
					jwks_uri: `${ISSUER}/jwks`,
					token_endpoint: `${ISSUER}/token`
				});
			}

			return Response.json({ error: 'invalid_grant' });
		};

		try {
			const client = await createOIDCClient({
				clientId: AUDIENCE,
				clientSecret: 'client-secret',
				issuer: ISSUER,
				redirectUri: 'https://app.example.test/callback'
			});

			await expect(
				client.validateAuthorizationCode({
					code: 'expired-code',
					codeVerifier:
						'test-verifier-test-verifier-test-verifier-1234'
				})
			).rejects.toThrow('OAuth token exchange failed: invalid_grant');
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});

describe('verifyIdToken (RS256)', () => {
	test('accepts a correctly signed token and returns its claims', async () => {
		const idToken = await buildIdToken({
			additionalClaims: { name: 'Sören 李明' },
			alg: 'RS256',
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams,
			subject: 'user-789'
		});

		const claims = await verifyIdToken({
			audience: AUDIENCE,
			idToken,
			issuer: ISSUER,
			jwks: [rsaJwk]
		});

		expect(claims.name).toBe('Sören 李明');
		expect(claims.sub).toBe('user-789');
		expect(claims.iss).toBe(ISSUER);
	});

	test('rejects a tampered payload', async () => {
		const idToken = await buildIdToken({
			alg: 'RS256',
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});
		const [header, , signature] = idToken.split('.');
		const forgedPayload = toBase64Url(
			JSON.stringify({
				aud: AUDIENCE,
				exp: Math.floor(Date.now() / MS_PER_SECOND) + ONE_HOUR_SECONDS,
				iss: ISSUER,
				sub: 'attacker'
			})
		);
		const forged = `${header}.${forgedPayload}.${signature}`;

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken: forged,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('signature verification failed');
	});

	test('rejects a token for a different audience', async () => {
		const idToken = await buildIdToken({
			alg: 'RS256',
			audience: 'someone-else',
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('"aud"');
	});

	test('requires azp to select this client from multiple audiences', async () => {
		const missingAzp = await buildIdToken({
			alg: 'RS256',
			audience: [AUDIENCE, 'api-client'],
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});
		const matchingAzp = await buildIdToken({
			additionalClaims: { azp: AUDIENCE },
			alg: 'RS256',
			audience: [AUDIENCE, 'api-client'],
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken: missingAzp,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('"azp"');
		expect(
			(
				await verifyIdToken({
					audience: AUDIENCE,
					idToken: matchingAzp,
					issuer: ISSUER,
					jwks: [rsaJwk]
				})
			).azp
		).toBe(AUDIENCE);
	});

	test('rejects an expired token', async () => {
		const idToken = await buildIdToken({
			alg: 'RS256',
			expiresInSeconds: -ONE_HOUR_SECONDS,
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('expired');
	});

	test('rejects tokens issued in the future or not active yet', async () => {
		const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);
		const issuedInFuture = await buildIdToken({
			additionalClaims: { iat: nowSeconds + ONE_HOUR_SECONDS },
			alg: 'RS256',
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});
		const notActive = await buildIdToken({
			additionalClaims: { nbf: nowSeconds + ONE_HOUR_SECONDS },
			alg: 'RS256',
			kid: 'rsa-key',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken: issuedInFuture,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('"iat"');
		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken: notActive,
				issuer: ISSUER,
				jwks: [rsaJwk]
			})
		).rejects.toThrow('not active');
	});

	test('rejects a nonce mismatch and accepts a matching nonce', async () => {
		const idToken = await buildIdToken({
			alg: 'RS256',
			kid: 'rsa-key',
			nonce: 'expected-nonce',
			signingKey: rsaKeyPair.privateKey,
			signParams: rsaParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken,
				issuer: ISSUER,
				jwks: [rsaJwk],
				nonce: 'wrong-nonce'
			})
		).rejects.toThrow('"nonce"');

		const claims = await verifyIdToken({
			audience: AUDIENCE,
			idToken,
			issuer: ISSUER,
			jwks: [rsaJwk],
			nonce: 'expected-nonce'
		});
		expect(claims.sub).toBe('user-789');
	});
});

describe('verifyIdToken (ES256)', () => {
	test('accepts an ECDSA P-256 signed token', async () => {
		const idToken = await buildIdToken({
			alg: 'ES256',
			kid: 'ec-key',
			signingKey: ecKeyPair.privateKey,
			signParams: ecParams
		});

		const claims = await verifyIdToken({
			audience: AUDIENCE,
			idToken,
			issuer: ISSUER,
			jwks: [ecJwk]
		});

		expect(claims.sub).toBe('user-789');
	});

	test('rejects when no JWKS key matches the kid', async () => {
		const idToken = await buildIdToken({
			alg: 'ES256',
			kid: 'unknown-key',
			signingKey: ecKeyPair.privateKey,
			signParams: ecParams
		});

		expect(
			verifyIdToken({
				audience: AUDIENCE,
				idToken,
				issuer: ISSUER,
				jwks: [ecJwk]
			})
		).rejects.toThrow('No JWKS key');
	});
});

test('JWT JSON preserves Unicode and rejects invalid UTF-8', () => {
	for (const name of [
		'Sören',
		'José',
		'Łukasz',
		'李明',
		'نورا',
		'🌿',
		'e\u0301',
		'Alex'
	]) {
		const payload = toBase64Url(JSON.stringify({ name }));
		expect(decodeJWT(`fixture.${payload}.fixture`).name).toBe(name);
	}
	const invalid = toBase64Url(Buffer.from('{"x":"\xff"}', 'latin1'));
	expect(() => decodeJWT(`fixture.${invalid}.fixture`)).toThrow();
});
