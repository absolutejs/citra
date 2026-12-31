import { createAppleClientSecret } from './arctic-utils';
import { anilistProfileQuery } from './graphqlQueries';
import {
	CustomProviderCredentials,
	CustomProviderCredentialsBase,
	CustomProviderDefinition,
	DefineProviders,
	ProviderConfig
} from './types';
import {
	assertWithingsSuccess,
	databricksOrigin,
	encodeBase64,
	getWithingsSignatureParams,
	shopifyOrigin,
	tenantOrigin
} from './utils';

export const defineProviders: DefineProviders = (providers) => providers;

const INTERCOM_AUTHORIZATION_URLS = {
	au: 'https://app.au.intercom.com/oauth',
	eu: 'https://app.eu.intercom.com/oauth',
	us: 'https://app.intercom.com/oauth'
} as const;

/* Slack's Web API reads a token from a form body or a bearer header, never
 * from JSON, and answers every call with HTTP 200 and `ok`. A token Slack no
 * longer accepts is already as revoked as it can be. */
const SLACK_TOKEN_GONE = new Set([
	'account_inactive',
	'invalid_auth',
	'token_expired',
	'token_revoked'
]);
const slackRevocation = {
	authIn: 'header',
	encoding: 'application/x-www-form-urlencoded',
	includeClientCredentials: false,
	url: 'https://slack.com/api/auth.revoke',
	validateResponse: (value: unknown) => {
		if (!value || typeof value !== 'object')
			throw new Error('Slack revocation returned no answer');
		if ('ok' in value && value.ok === true) return;
		const error =
			'error' in value && typeof value.error === 'string'
				? value.error
				: 'unknown_error';
		if (!SLACK_TOKEN_GONE.has(error))
			throw new Error(`Slack revocation failed: ${error}`);
	}
} as const;

export const providers = defineProviders({
	'42': {
		authorizationUrl: 'https://api.intra.42.fr/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.intra.42.fr/v2/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.intra.42.fr/oauth/token'
		}
	},
	absolutejs: {
		authorizationUrl: (config) =>
			`https://${config.baseURL ?? 'absolutejs.ai'}/oauth2/authorize`,
		email: ['email'],
		fullName: ['name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`https://${config.baseURL ?? 'absolutejs.ai'}/oauth2/userinfo`
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: (config) =>
				`https://${config.baseURL ?? 'absolutejs.ai'}/oauth2/revoke`
		},
		// A control plane falls back to the scopes the client is registered
		// for when the authorize request names none, so asking is optional.
		scopeRequired: false,
		subject: ['sub'],
		subjectBySource: {
			idToken: ['sub'],
			profile: ['sub']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`https://${config.baseURL ?? 'absolutejs.ai'}/oauth2/token`
		}
	},
	airtable: {
		authorizationUrl: 'https://airtable.com/oauth2/v1/authorize',
		email: ['email'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.airtable.com/v0/meta/whoami'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://airtable.com/oauth2/v1/token'
		}
	},
	amazoncognito: {
		authorizationUrl: (config) =>
			`https://${config.domain}/oauth2/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) => `https://${config.domain}/oauth2/userInfo`
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: (config) => `https://${config.domain}/oauth2/revoke`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `https://${config.domain}/oauth2/token`
		}
	},
	anilist: {
		authorizationUrl: 'https://anilist.co/api/v2/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			body: {
				query: anilistProfileQuery
			},
			encoding: 'application/json',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json'
			},
			method: 'POST',
			url: 'https://graphql.anilist.co'
		},
		scopeRequired: false,
		subject: ['data', 'Viewer', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://anilist.co/api/v2/oauth/token'
		}
	},
	apple: {
		authorizationUrl: 'https://appleid.apple.com/auth/authorize',
		createAuthorizationURLSearchParams: {
			response_mode: 'form_post'
		},
		createClientSecret: (config) => createAppleClientSecret(config),
		isOIDC: true,
		isRefreshable: true,
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: 'https://appleid.apple.com/auth/revoke'
		},
		scopeRequired: false,
		subject: ['sub'],
		subjectBySource: {
			idToken: ['sub']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://appleid.apple.com/auth/token'
		}
	},
	asana: {
		authorizationUrl: 'https://app.asana.com/-/oauth_authorize',
		email: ['data', 'email'],
		fullName: ['data', 'name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://app.asana.com/api/1.0/users/me'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			inputSource: 'refreshToken',
			tokenParamName: 'token',
			url: 'https://app.asana.com/-/oauth_revoke'
		},
		// An app registered with full permissions may not name scopes.
		scopeRequired: false,
		subject: ['data', 'gid'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://app.asana.com/-/oauth_token'
		}
	},
	atlassian: {
		authorizationUrl: 'https://auth.atlassian.com/authorize',
		createAuthorizationURLSearchParams: {
			audience: 'api.atlassian.com'
		},
		email: ['email'],
		fullName: ['name'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['picture'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.atlassian.com/me'
		},
		scopeRequired: true,
		subject: ['account_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://auth.atlassian.com/oauth/token'
		}
	},
	attio: {
		authorizationUrl: 'https://app.attio.com/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.attio.com/v2/self'
		},
		scopeRequired: true,
		subject: ['workspace_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://app.attio.com/oauth/token'
		}
	},
	auth0: {
		authorizationUrl: (config) => `https://${config.domain}/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) => `https://${config.domain}/userinfo`
		},
		revocationRequest: {
			authIn: 'body',
			body: new URLSearchParams({
				token_type_hint: 'refresh_token'
			}),
			encoding: 'application/json',
			inputSource: 'refreshToken',
			tokenParamName: 'token',
			url: (config) => `https://${config.domain}/oauth/revoke`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `https://${config.domain}/oauth/token`
		}
	},
	authentik: {
		authorizationUrl: (config) =>
			`https://${config.baseURL}/oauth/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) => `https://${config.baseURL}/api/v3/user/`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `https://${config.baseURL}/oauth/token`
		}
	},
	autodesk: {
		authorizationUrl:
			'https://developer.api.autodesk.com/authentication/v2/authorize',
		email: ['email'],
		familyName: ['family_name'],
		fullName: ['name'],
		givenName: ['given_name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.userprofile.autodesk.com/userinfo'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://developer.api.autodesk.com/authentication/v2/token'
		}
	},
	azureadb2c: {
		authorizationUrl: (config) =>
			`https://${config.tenantSubdomain}.b2clogin.com/${config.tenantSubdomain}.onmicrosoft.com/${config.policy}/oauth2/v2.0/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: false,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`https://${config.tenantSubdomain}.b2clogin.com/${config.tenantSubdomain}.onmicrosoft.com/${config.policy}/oauth2/v2.0/token`
		}
	},
	bamboohr: {
		authorizationUrl: (config) =>
			`${tenantOrigin(config.companyDomain, 'bamboohr.com')}/authorize.php`,
		createAuthorizationURLSearchParams: { request: 'authorize' },
		isOIDC: false,
		// Refresh tokens come only with the `offline_access` scope.
		isRefreshable: true,
		scopeRequired: true,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/json',
			url: (config) =>
				`${tenantOrigin(config.companyDomain, 'bamboohr.com')}/token.php?request=token`
		}
	},
	basecamp: {
		// 37signals Launchpad (OAuth draft 5): `type` stands in for grant_type.
		authorizationUrl: 'https://launchpad.37signals.com/authorization/new',
		createAuthorizationURLSearchParams: { type: 'web_server' },
		email: ['identity', 'email_address'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://launchpad.37signals.com/authorization.json'
		},
		refreshAccessTokenBody: { type: 'refresh' },
		scopeRequired: false,
		subject: ['identity', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://launchpad.37signals.com/authorization/token'
		},
		validateAuthorizationCodeBody: { type: 'web_server' }
	},
	battlenet: {
		authorizationUrl: 'https://oauth.battle.net/authorize',
		isOIDC: true,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://oauth.battle.net/userinfo'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.battle.net/token'
		}
	},
	bitbucket: {
		authorizationUrl: 'https://bitbucket.org/site/oauth2/authorize',
		fullName: ['display_name'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['links', 'avatar', 'href'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.bitbucket.org/2.0/user'
		},
		scopeRequired: false,
		subject: ['uuid'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://bitbucket.org/site/oauth2/access_token'
		}
	},
	box: {
		authorizationUrl: 'https://account.box.com/api/oauth2/authorize',
		email: ['login'],
		fullName: ['name'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['avatar_url'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.box.com/2.0/users/me'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: 'https://api.box.com/oauth2/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.box.com/oauth2/token'
		}
	},
	bungie: {
		authorizationUrl: 'https://www.bungie.net/en/OAuth/Authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			headers: {
				'X-API-Key': '<YOUR_API_KEY>'
			},
			method: 'GET',
			url: 'https://www.bungie.net/Platform/User/GetCurrentBungieNetUser'
		},
		scopeRequired: false,
		subject: ['Response', 'membershipId'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.bungie.net/Platform/App/OAuth/token'
		}
	},
	calendly: {
		authorizationUrl: 'https://auth.calendly.com/oauth/authorize',
		email: ['resource', 'email'],
		fullName: ['resource', 'name'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.calendly.com/users/me'
		},
		scopeRequired: false,
		subject: ['resource', 'uri'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://auth.calendly.com/oauth/token'
		}
	},
	clickup: {
		// Tokens do not expire and there is no refresh grant; the person picks
		// the Workspaces at consent instead of scopes.
		authorizationUrl: 'https://app.clickup.com/api',
		email: ['user', 'email'],
		fullName: ['user', 'username'],
		isOIDC: false,
		isRefreshable: false,
		picture: ['user', 'profilePicture'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.clickup.com/api/v2/user'
		},
		scopeRequired: false,
		subject: ['user', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/json',
			url: 'https://api.clickup.com/api/v2/oauth/token'
		}
	},
	close: {
		authorizationUrl: 'https://app.close.com/oauth2/authorize/',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.close.com/api/v1/me/'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.close.com/oauth2/token/'
		}
	},
	coinbase: {
		authorizationUrl: 'https://www.coinbase.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.coinbase.com/v2/user'
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.coinbase.com/oauth/token'
		}
	},
	databricks: {
		// Each customer registers the app on their own account or workspace.
		authorizationUrl: (config) =>
			`${databricksOrigin(config.host)}/oidc/v1/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `${databricksOrigin(config.host)}/oidc/v1/token`
		}
	},
	discord: {
		authorizationUrl: 'https://discord.com/api/oauth2/authorize',
		email: ['email'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['avatar'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://discord.com/api/users/@me'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://discord.com/api/oauth2/token'
		}
	},
	docusign: {
		authorizationUrl: (config) =>
			config.environment === 'production'
				? 'https://account.docusign.com/oauth/auth'
				: 'https://account-d.docusign.com/oauth/auth',
		email: ['email'],
		fullName: ['name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				config.environment === 'production'
					? 'https://account.docusign.com/oauth/userinfo'
					: 'https://account-d.docusign.com/oauth/userinfo'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				config.environment === 'production'
					? 'https://account.docusign.com/oauth/token'
					: 'https://account-d.docusign.com/oauth/token'
		}
	},
	donationalerts: {
		authorizationUrl: 'https://www.donationalerts.com/oauth/authorize',
		email: ['data', 'email'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['data', 'avatar'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.donationalerts.com/api/v1/user/oauth'
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.donationalerts.com/oauth/token'
		}
	},
	dribbble: {
		authorizationUrl: 'https://dribbble.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.dribbble.com/v2/user'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://dribbble.com/oauth/token'
		}
	},
	dropbox: {
		authorizationUrl: 'https://www.dropbox.com/oauth2/authorize',
		email: ['email'],
		familyName: ['name', 'surname'],
		fullName: ['name', 'display_name'],
		givenName: ['name', 'given_name'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'POST',
			url: 'https://api.dropboxapi.com/2/users/get_current_account'
		},
		revocationRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://api.dropboxapi.com/2/auth/token/revoke'
		},
		scopeRequired: false,
		subject: ['account_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.dropboxapi.com/oauth2/token'
		}
	},
	epicgames: {
		authorizationUrl: 'https://www.epicgames.com/id/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.epicgames.dev/epic/oauth/v2/userInfo'
		},
		scopeRequired: false,
		subject: ['account_id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.epicgames.dev/epic/oauth/v1/token'
		}
	},
	etsy: {
		authorizationUrl: 'https://www.etsy.com/oauth/connect',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://openapi.etsy.com/v3/application/users/me'
		},
		scopeRequired: false,
		subject: ['results', '0', 'user_id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.etsy.com/v3/public/oauth/token'
		}
	},
	eventbrite: {
		// Tokens are long-lived; there is no refresh grant.
		authorizationUrl: 'https://www.eventbrite.com/oauth/authorize',
		email: ['emails', '0', 'email'],
		fullName: ['name'],
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.eventbriteapi.com/v3/users/me/'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.eventbrite.com/oauth/token'
		}
	},
	facebook: {
		authorizationUrl: 'https://www.facebook.com/v16.0/dialog/oauth',
		email: ['email'],
		familyName: ['family_name'],
		fullName: ['name'],
		givenName: ['given_name'],
		isOIDC: true,
		isRefreshable: false,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'query',
			encoding: 'application/json',
			method: 'GET',
			searchParams: [['fields', 'id,name,email,picture']],
			url: 'https://graph.facebook.com/me'
		},
		scopeRequired: false,
		subject: ['sub'],
		subjectBySource: {
			idToken: ['sub'],
			profile: ['id']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://graph.facebook.com/v16.0/oauth/access_token'
		}
	},
	figma: {
		authorizationUrl: 'https://www.figma.com/oauth',
		email: ['email'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['img_url'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.figma.com/v1/me'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.figma.com/v1/oauth/token'
		}
	},
	freshbooks: {
		authorizationUrl: 'https://auth.freshbooks.com/oauth/authorize/',
		email: ['email'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.freshbooks.com/auth/api/v1/users/me'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: 'https://api.freshbooks.com/auth/oauth/revoke'
		},
		// Scopes are fixed on the app, not requested at authorization.
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/json',
			url: 'https://api.freshbooks.com/auth/oauth/token'
		}
	},
	gitea: {
		authorizationUrl: (config) => `${config.baseURL}/login/oauth/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) => `${config.baseURL}/api/v1/user`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `${config.baseURL}/login/oauth/access_token`
		}
	},
	github: {
		authorizationUrl: 'https://github.com/login/oauth/authorize',
		email: ['email'],
		isOIDC: false,
		isRefreshable: false,
		picture: ['avatar_url'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.github.com/user'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://github.com/login/oauth/access_token'
		}
	},
	gitlab: {
		authorizationUrl: (config) => `${config.baseURL}/oauth/authorize`,
		email: ['email'],
		fullName: ['name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://gitlab.com/api/v4/user'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: (config) => `${config.baseURL}/oauth/revoke`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `${config.baseURL}/oauth/token`
		}
	},
	gohighlevel: {
		// The v2 listing can show only Uninstall for an existing agency app.
		// The account chooser lets the member authorize a specific location.
		authorizationUrl:
			'https://marketplace.gohighlevel.com/oauth/chooselocation',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			// LeadConnector's API rejects requests without a Version header
			// ("version header was not found." -> 401).
			headers: {
				Version: '2021-07-28'
			},
			method: 'GET',
			url: 'https://services.leadconnectorhq.com/users/me'
		},
		scopeRequired: true,
		// GoHighLevel marketplace tokens are location-scoped and there is no
		// profile endpoint reachable with the contacts/opportunities scope
		// (/users/me requires the `users` scope -> 401). The connected identity
		// is returned as top-level fields in the token-exchange response, so the
		// subject is read from there (locationId = the connected sub-account).
		subject: ['locationId'],
		subjectBySource: {
			tokenResponse: ['locationId']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://services.leadconnectorhq.com/oauth/token'
		}
	},
	google: {
		authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
		email: ['email'],
		familyName: ['family_name'],
		fullName: ['name'],
		givenName: ['given_name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://openidconnect.googleapis.com/v1/userinfo'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: 'https://oauth2.googleapis.com/revoke'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectBySource: {
			idToken: ['sub'],
			profile: ['sub']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth2.googleapis.com/token'
		}
	},
	gorgias: {
		// Identity comes only in the id_token; refresh needs the `offline` scope.
		authorizationUrl: (config) =>
			`${tenantOrigin(config.subdomain, 'gorgias.com')}/oauth/authorize`,
		isOIDC: true,
		isRefreshable: true,
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`${tenantOrigin(config.subdomain, 'gorgias.com')}/oauth/token`
		}
	},
	gumroad: {
		// Access tokens do not expire.
		authorizationUrl: 'https://gumroad.com/oauth/authorize',
		email: ['user', 'email'],
		fullName: ['user', 'name'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.gumroad.com/v2/user'
		},
		scopeRequired: false,
		subject: ['user', 'user_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.gumroad.com/oauth/token'
		}
	},
	harvest: {
		authorizationUrl: 'https://id.getharvest.com/oauth2/authorize',
		email: ['user', 'email'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			// Harvest refuses API requests without a User-Agent.
			headers: { 'User-Agent': 'citra' },
			method: 'GET',
			url: 'https://id.getharvest.com/api/v2/accounts'
		},
		scopeRequired: false,
		subject: ['user', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://id.getharvest.com/api/v2/oauth2/token'
		}
	},
	hubspot: {
		authorizationUrl: 'https://app.hubspot.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'body',
			body: { token_type_hint: 'access_token' },
			encoding: 'application/x-www-form-urlencoded',
			includeClientCredentials: true,
			method: 'POST',
			tokenParamName: 'token',
			url: 'https://api.hubapi.com/oauth/2026-09/token/introspect',
			validateResponse: (value: unknown) => {
				if (
					!value ||
					typeof value !== 'object' ||
					!('active' in value) ||
					value.active !== true ||
					!('hub_id' in value) ||
					!Number.isSafeInteger(value.hub_id) ||
					Number(value.hub_id) <= 0
				) {
					throw new Error(
						'HubSpot returned an inactive token or invalid portal identity'
					);
				}
				// Introspection can echo bearer tokens; never persist them as profile metadata.
				const signed = Reflect.get(value, 'signed_access_token');
				Reflect.set(
					value,
					'is_user_level',
					Boolean(
						signed &&
						typeof signed === 'object' &&
						Reflect.get(signed, 'isUserLevel') === true
					)
				);
				Reflect.deleteProperty(value, 'token');
				Reflect.deleteProperty(value, 'signed_access_token');
			}
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			inputSource: 'refreshToken',
			tokenParamName: 'token',
			url: 'https://api.hubapi.com/oauth/2026-03/token/revoke'
		},
		scopeRequired: true,
		subject: ['hub_id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.hubapi.com/oauth/2026-09/token'
		}
	},
	huggingface: {
		authorizationUrl: 'https://huggingface.co/oauth/authorize',
		email: ['email'],
		fullName: ['name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://huggingface.co/oauth/userinfo'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://huggingface.co/oauth/token'
		}
	},
	intercom: {
		// The consent page lives in the workspace's region; tokens are
		// long-lived and scopes are fixed on the app.
		authorizationUrl: (config: {
			region?: keyof typeof INTERCOM_AUTHORIZATION_URLS;
		}) => INTERCOM_AUTHORIZATION_URLS[config.region ?? 'us'],
		email: ['email'],
		fullName: ['name'],
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.intercom.io/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.intercom.io/auth/eagle/token'
		}
	},
	intuit: {
		authorizationUrl: 'https://appcenter.intuit.com/connect/oauth2',
		isOIDC: true,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				config.environment === 'production'
					? 'https://accounts.platform.intuit.com/v1/openid_connect/userinfo'
					: 'https://sandbox-accounts.platform.intuit.com/v1/openid_connect/userinfo'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			headers: (config) => ({
				Authorization: `Basic ${encodeBase64(`${config.clientId}:${config.clientSecret}`)}`
			}),
			tokenParamName: 'token',
			url: 'https://developer.api.intuit.com/v2/oauth2/tokens/revoke'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer'
		}
	},
	kakao: {
		authorizationUrl: 'https://kauth.kakao.com/oauth/authorize',
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://kapi.kakao.com/v2/user/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://kauth.kakao.com/oauth/token'
		}
	},
	keycloak: {
		authorizationUrl: (config) =>
			`${config.realmURL}/protocol/openid-connect/auth`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`${config.realmURL}/protocol/openid-connect/userinfo`
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: (config) => `${config.realmURL}/protocol/openid-connect/revoke`
		},
		scopeRequired: false,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `${config.realmURL}/protocol/openid-connect/token`
		}
	},
	kick: {
		authorizationUrl: 'https://id.kick.com/oauth/authorize',
		email: ['data', 'email'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['data', 'profile_picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.kick.com/public/v1/users'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: 'https://id.kick.com/oauth/revoke'
		},
		scopeRequired: true,
		subject: ['data', 'user_id'],
		subjectType: 'number', // Has to include 'user:read'
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://id.kick.com/oauth/token'
		}
	},
	klaviyo: {
		authorizationUrl: 'https://www.klaviyo.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		// Klaviyo identifies the connected account, not a person.
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			headers: {
				accept: 'application/vnd.api+json',
				revision: '2024-10-15'
			},
			method: 'GET',
			url: 'https://a.klaviyo.com/api/accounts'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			inputSource: 'refreshToken',
			tokenParamName: 'token',
			url: 'https://a.klaviyo.com/oauth/revoke'
		},
		scopeRequired: true,
		subject: ['data', '0', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://a.klaviyo.com/oauth/token'
		}
	},
	lichess: {
		authorizationUrl: 'https://lichess.org/oauth/authorize',
		isOIDC: false,
		isRefreshable: false,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://lichess.org/api/account'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://lichess.org/api/token'
		}
	},
	line: {
		authorizationUrl: 'https://access.line.me/oauth2/v2.1/authorize',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.line.me/v2/profile'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.line.me/oauth2/v2.1/token'
		}
	},
	linear: {
		authorizationUrl: 'https://linear.app/oauth/authorize',
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			body: {
				query: `query { viewer { id name } }`
			},
			encoding: 'application/json',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json'
			},
			method: 'POST',
			url: 'https://api.linear.app/graphql'
		},
		revocationRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://api.linear.app/oauth/revoke'
		},
		scopeRequired: false,
		subject: ['data', 'viewer', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.linear.app/oauth/token'
		}
	},
	linkedin: {
		authorizationUrl: 'https://www.linkedin.com/oauth/v2/authorization',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.linkedin.com/v2/me'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string', // Has to be at least one not including 'openid'
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.linkedin.com/oauth/v2/accessToken'
		}
	},
	mailchimp: {
		// Tokens never expire. The metadata answer names the account's data
		// center (`dc`, `api_endpoint`), which every API call goes to.
		authorizationUrl: 'https://login.mailchimp.com/oauth2/authorize',
		email: ['login', 'email'],
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			authScheme: 'OAuth',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://login.mailchimp.com/oauth2/metadata'
		},
		scopeRequired: false,
		subject: ['user_id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://login.mailchimp.com/oauth2/token'
		}
	},
	mastodon: {
		authorizationUrl: (config) => `${config.baseURL}/oauth/authorize`,
		isOIDC: false,
		isRefreshable: false,
		picture: ['avatar'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`${config.baseURL}/api/v1/accounts/verify_credentials`
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: (config) => `${config.baseURL}/oauth/revoke`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `${config.baseURL}/oauth/token`
		}
	},
	mercadolibre: {
		authorizationUrl: 'https://auth.mercadolibre.com/authorization',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.mercadolibre.com/users/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.mercadolibre.com/oauth/token'
		}
	},
	mercadopago: {
		authorizationUrl: 'https://auth.mercadopago.com/authorization',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.mercadopago.com/v1/users/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.mercadopago.com/oauth/token'
		}
	},
	microsoftentraexternalid: {
		authorizationUrl: (config) =>
			`https://${config.tenantSubdomain}.ciamlogin.com/${config.tenantId}/oauth2/v2.0/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: false,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`https://${config.tenantSubdomain}.ciamlogin.com/${config.tenantId}/oauth2/v2.0/token`
		}
	},
	microsoftentraid: {
		authorizationUrl: (config) =>
			`https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://graph.microsoft.com/oidc/userinfo'
		},
		scopeRequired: false,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`
		}
	},
	miro: {
		authorizationUrl: 'https://miro.com/oauth/authorize',
		fullName: ['user', 'name'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.miro.com/v1/oauth-token'
		},
		scopeRequired: false,
		subject: ['user', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.miro.com/v1/oauth/token'
		}
	},
	monday: {
		authorizationUrl: 'https://auth.monday.com/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			body: {
				query: 'query { me { id name email } }'
			},
			encoding: 'application/json',
			headers: {
				'Content-Type': 'application/json'
			},
			method: 'POST',
			url: 'https://api.monday.com/v2'
		},
		scopeRequired: true,
		subject: ['data', 'me', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://auth.monday.com/oauth2/token'
		}
	},
	moneybird: {
		// No person endpoint: a connection is to the administrations the
		// token can reach.
		authorizationUrl: 'https://moneybird.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: 'https://moneybird.com/oauth/revoke'
		},
		scopeRequired: false,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://moneybird.com/oauth/token'
		}
	},
	myanimelist: {
		authorizationUrl: 'https://myanimelist.net/v1/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'plain',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.myanimelist.net/v2/users/@me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://myanimelist.net/v1/oauth2/token'
		}
	},
	naver: {
		authorizationUrl: 'https://nid.naver.com/oauth2.0/authorize',
		email: ['response', 'email'],
		fullName: ['response', 'name'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['response', 'profile_image'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://openapi.naver.com/v1/nid/me'
		},
		scopeRequired: false,
		subject: ['response', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://nid.naver.com/oauth2.0/token'
		}
	},
	neon: {
		authorizationUrl: 'https://oauth2.neon.tech/oauth2/auth',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://oauth2.neon.tech/userinfo'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: 'https://oauth2.neon.tech/oauth2/revoke'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth2.neon.tech/oauth2/token'
		}
	},
	notion: {
		authorizationUrl: 'https://api.notion.com/v1/oauth/authorize',
		email: ['bot', 'owner', 'user', 'person', 'email'],
		isOIDC: false,
		isRefreshable: false,
		picture: ['bot', 'owner', 'user', 'avatar_url'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			headers: {
				'Notion-Version': '2022-06-28'
			},
			method: 'GET',
			url: 'https://api.notion.com/v1/users/me'
		},
		scopeRequired: false,
		subject: ['bot', 'owner', 'user', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://api.notion.com/v1/oauth/token'
		}
	},
	okta: {
		authorizationUrl: (config) =>
			`https://${config.domain}/oauth2/default/v1/authorize`,
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`https://${config.domain}/oauth2/default/v1/userinfo`
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: (config) => `https://${config.domain}/oauth2/default/v1/revoke`
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `https://${config.domain}/oauth2/default/v1/token`
		}
	},
	onspark: {
		authorizationUrl: 'https://onspark.com/oauth2/authorize',
		email: ['email'],
		familyName: ['family_name'],
		fullName: ['name'],
		givenName: ['given_name'],
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://onspark.com/oauth2/userinfo'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: 'https://onspark.com/oauth2/revoke'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://onspark.com/oauth2/token'
		}
	},
	osu: {
		authorizationUrl: 'https://osu.ppy.sh/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		picture: ['avatar_url'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://osu.ppy.sh/api/v2/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://osu.ppy.sh/oauth/token'
		}
	},
	pagerduty: {
		authorizationUrl: 'https://identity.pagerduty.com/oauth/authorize',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: true,
		subject: ['user_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://identity.pagerduty.com/oauth/token'
		}
	},
	patreon: {
		authorizationUrl: 'https://www.patreon.com/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.patreon.com/api/oauth2/v2/identity'
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.patreon.com/api/oauth2/token'
		}
	},
	pipedrive: {
		authorizationUrl: 'https://oauth.pipedrive.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.pipedrive.com/v1/users/me'
		},
		scopeRequired: true,
		subject: ['data', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.pipedrive.com/oauth/token'
		}
	},
	polar: {
		authorizationUrl: 'https://polar.sh/oauth2/authorize',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.polar.sh/v1/oauth2/userinfo'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'token',
			url: 'https://api.polar.sh/v1/oauth2/revoke'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.polar.sh/v1/oauth2/token'
		}
	},
	polaraccesslink: {
		authorizationUrl: 'https://flow.polar.com/oauth2/authorization',
		isOIDC: false,
		isRefreshable: false,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.polaraccesslink.com/v3/users/me'
		},
		scopeRequired: false,
		// Only the token response names the person.
		subject: ['x_user_id'],
		subjectBySource: { tokenResponse: ['x_user_id'] },
		subjectType: 'number',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://polarremote.com/v2/oauth2/token'
		}
	},
	polarteampro: {
		authorizationUrl: 'https://auth.polar.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.polaraccesslink.com/v3/users/<USER_ID>'
			// TODO: Implement Polar AccessLink profile request which needs an additional user ID parameter
		},
		scopeRequired: false,
		subject: ['x_user_id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://auth.polar.com/oauth/token'
		}
	},
	posthog: {
		authorizationUrl: 'https://oauth.posthog.com/oauth/authorize/',
		email: ['email'],
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://oauth.posthog.com/oauth/userinfo/'
		},
		scopeRequired: true,
		subject: ['sub'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.posthog.com/oauth/token/'
		}
	},
	printful: {
		// Printful names the redirect `redirect_url`.
		authorizationUrl: 'https://www.printful.com/oauth/authorize',
		createAuthorizationURLSearchParams: (config) => ({
			redirect_url: config.redirectUri
		}),
		isOIDC: false,
		isRefreshable: true,
		scopeRequired: false,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.printful.com/oauth/token'
		}
	},
	procore: {
		authorizationUrl: (config) =>
			config.environment === 'production'
				? 'https://login.procore.com/oauth/authorize'
				: 'https://login-sandbox.procore.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				config.environment === 'production'
					? 'https://api.procore.com/rest/v1.0/me'
					: 'https://sandbox.procore.com/rest/v1.0/me'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: (config) =>
				config.environment === 'production'
					? 'https://login.procore.com/oauth/revoke'
					: 'https://login-sandbox.procore.com/oauth/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				config.environment === 'production'
					? 'https://login.procore.com/oauth/token'
					: 'https://login-sandbox.procore.com/oauth/token'
		}
	},
	reddit: {
		authorizationUrl: 'https://www.reddit.com/api/v1/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://oauth.reddit.com/api/v1/me'
		},
		revocationRequest: {
			authIn: 'header',
			body: new URLSearchParams({
				token_type_hint: 'refresh_token'
			}),
			encoding: 'application/json',
			inputSource: 'refreshToken',
			url: 'https://www.reddit.com/api/v1/revoke_token'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.reddit.com/api/v1/access_token'
		}
	},
	roblox: {
		authorizationUrl: 'https://apis.roblox.com/oauth/v1/authorize',
		isOIDC: true,
		isRefreshable: true,
		picture: ['picture'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://apis.roblox.com/oauth/v1/userinfo'
		},
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://apis.roblox.com/oauth/v1/token'
		}
	},
	salesforce: {
		authorizationUrl:
			'https://login.salesforce.com/services/oauth2/authorize',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://login.salesforce.com/services/oauth2/userinfo'
		},
		revocationRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://login.salesforce.com/services/oauth2/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://login.salesforce.com/services/oauth2/token'
		}
	},
	sentry: {
		authorizationUrl: 'https://sentry.io/oauth/authorize/',
		email: ['user', 'email'],
		fullName: ['user', 'name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: true,
		subject: ['user', 'id'],
		subjectBySource: { tokenResponse: ['user', 'id'] },
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://sentry.io/oauth/token/'
		}
	},
	shikimori: {
		authorizationUrl: 'https://shikimori.org/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://shikimori.one/api/users/whoami'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://shikimori.org/oauth/token'
		}
	},
	shippo: {
		// Partner credentials come from Shippo; tokens never expire.
		authorizationUrl: 'https://goshippo.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: false,
		scopeRequired: false,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://goshippo.com/oauth/access_token'
		}
	},
	shopify: {
		// Per store. `expiring=1` asks for expiring offline tokens, which
		// Shopify requires of new public apps. The shop is the identity.
		authorizationUrl: (config) =>
			`${shopifyOrigin(config.shop)}/admin/oauth/authorize`,
		isOIDC: false,
		isRefreshable: true,
		scopeDelimiter: ',',
		scopeRequired: true,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`${shopifyOrigin(config.shop)}/admin/oauth/access_token`
		},
		validateAuthorizationCodeBody: { expiring: '1' }
	},
	slack: {
		authorizationUrl: 'https://slack.com/openid/connect/authorize',
		isOIDC: true,
		isRefreshable: true,
		profileRequest: {
			authIn: 'query',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://slack.com/api/users.identity'
		},
		revocationRequest: slackRevocation,
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://slack.com/api/openid.connect.token'
		}
	},
	// Slack's oauth/v2 USER-token grant (vs `slack`, which is OIDC "Sign in with Slack").
	// Use this to read a user's data (channels, messages, files) on their behalf: scopes go
	// in `user_scope`, and the user token comes back nested at authed_user.access_token —
	// both handled generically via scopeParamName + accessTokenPath. Subject + profile come
	// from auth.test (works with any token, no extra scope).
	slackuser: {
		accessTokenPath: ['authed_user', 'access_token'],
		authorizationUrl: 'https://slack.com/oauth/v2/authorize',
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'POST',
			url: 'https://slack.com/api/auth.test'
		},
		revocationRequest: slackRevocation,
		scopeParamName: 'user_scope',
		scopeRequired: true,
		subject: ['user_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://slack.com/api/oauth.v2.access'
		}
	},
	snowflake: {
		// Each customer's administrator creates the integration and hands over
		// the client. The username comes back with the code exchange.
		authorizationUrl: (config) =>
			`${tenantOrigin(config.account, 'snowflakecomputing.com')}/oauth/authorize`,
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: false,
		subject: ['username'],
		subjectBySource: { tokenResponse: ['username'] },
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`${tenantOrigin(config.account, 'snowflakecomputing.com')}/oauth/token-request`
		}
	},
	splitwise: {
		authorizationUrl: 'https://secure.splitwise.com/oauth/authorize',
		email: ['user', 'email'],
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://secure.splitwise.com/api/v3.0/get_current_user'
		},
		scopeRequired: false,
		subject: ['user', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://secure.splitwise.com/oauth/token'
		}
	},
	spotify: {
		authorizationUrl: 'https://accounts.spotify.com/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.spotify.com/v1/me'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://accounts.spotify.com/api/token'
		}
	},
	square: {
		authorizationUrl: (config) =>
			config.environment === 'production'
				? 'https://connect.squareup.com/oauth2/authorize'
				: 'https://connect.squareupsandbox.com/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				config.environment === 'production'
					? 'https://connect.squareup.com/v2/merchants/me'
					: 'https://connect.squareupsandbox.com/v2/merchants/me'
		},
		scopeRequired: true,
		subject: ['merchant', 'id'],
		subjectBySource: { tokenResponse: ['merchant_id'] },
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/json',
			url: (config) =>
				config.environment === 'production'
					? 'https://connect.squareup.com/oauth2/token'
					: 'https://connect.squareupsandbox.com/oauth2/token'
		}
	},
	startgg: {
		authorizationUrl: 'https://start.gg/oauth/authorize',
		email: ['data', 'currentUser', 'email'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			body: {
				query: `query { currentUser { id slug email player { gamerTag } } }`
			},
			encoding: 'application/json',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json'
			},
			method: 'POST',
			url: 'https://api.start.gg/gql/alpha'
		},
		scopeRequired: false,
		subject: ['data', 'currentUser', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.start.gg/oauth/access_token'
		}
	},
	strava: {
		authorizationUrl: 'https://www.strava.com/oauth/authorize',
		familyName: ['lastname'],
		givenName: ['firstname'],
		isOIDC: false, // TODO: Certain providers like Strava arent oidc but dont need to get the user profile, it would save a fetch call
		isRefreshable: true,
		picture: ['profile'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://www.strava.com/api/v3/athlete'
		},
		revocationRequest: {
			authIn: 'query',
			body: new URLSearchParams({
				token_type_hint: 'access_token'
			}),
			encoding: 'application/json',
			tokenParamName: 'access_token',
			url: 'https://www.strava.com/oauth/deauthorize'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://www.strava.com/oauth/token'
		}
	},
	supabase: {
		// The person picks one organization; scopes are fixed on the app.
		authorizationUrl: 'https://api.supabase.com/v1/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		scopeRequired: false,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'header',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.supabase.com/v1/oauth/token'
		}
	},
	synology: {
		authorizationUrl: (config) =>
			`${config.baseURL}/webman/sso/SSOOauth.cgi?client_id=${config.clientId}&response_type=code&redirect_uri=${config.redirectUri}`,
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`${config.baseURL}/webman/sso/SSOUserInfo.cgi?client_id=${config.clientId}&access_token=${config.accessToken}`
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`${config.baseURL}/webman/sso/SSOAccessToken.cgi?client_id=${config.clientId}&client_secret=${config.clientSecret}`
		}
	},
	tiktok: {
		authorizationUrl: 'https://www.tiktok.com/v2/auth/authorize',
		clientIdParamName: 'client_key',
		createAuthorizationURLSearchParams: (config) => ({
			client_key: config.clientId
		}),
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			searchParams: [['fields', 'open_id,avatar_url,display_name']],
			url: 'https://open.tiktokapis.com/v2/user/info/'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			includeClientCredentials: true,
			tokenParamName: 'token',
			url: 'https://open.tiktokapis.com/v2/oauth/revoke/'
		},
		scopeDelimiter: ',',
		scopeRequired: false,
		subject: ['data', 'user', 'open_id'],
		subjectBySource: {
			profile: ['data', 'user', 'open_id'],
			tokenResponse: ['open_id']
		},
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://open.tiktokapis.com/v2/oauth/token/'
		}
	},
	tiltify: {
		authorizationUrl: 'https://v5api.tiltify.com/oauth/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://v5api.tiltify.com/api/public/current-user'
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://v5api.tiltify.com/oauth/token'
		}
	},
	todoist: {
		authorizationUrl: 'https://app.todoist.com/oauth/authorize',
		email: ['email'],
		fullName: ['full_name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.todoist.com/api/v1/user'
		},
		scopeDelimiter: ',',
		scopeRequired: true,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.todoist.com/oauth/access_token'
		}
	},
	tumblr: {
		authorizationUrl: 'https://www.tumblr.com/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.tumblr.com/v2/user/info'
		},
		scopeRequired: false,
		subject: ['response', 'user', 'name'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.tumblr.com/v2/oauth2/token'
		}
	},
	twitch: {
		authorizationUrl: 'https://id.twitch.tv/oauth2/authorize',
		isOIDC: true,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			headers: (config) => ({
				'Client-Id': config.clientId
			}),
			method: 'GET',
			url: 'https://api.twitch.tv/helix/users'
		},
		revocationRequest: {
			authIn: 'query',
			encoding: 'application/json',
			headers: (config) => ({
				'Client-Id': config.clientId
			}),
			tokenParamName: 'token',
			url: 'https://id.twitch.tv/oauth2/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://id.twitch.tv/oauth2/token'
		}
	},
	twitter: {
		authorizationUrl: 'https://twitter.com/i/oauth2/authorize',
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.twitter.com/2/users/me'
		},
		revocationRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://api.twitter.com/2/oauth2/revoke'
		},
		scopeRequired: false,
		subject: ['data', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.twitter.com/2/oauth2/token'
		}
	},
	typeform: {
		// Refresh tokens come only with the `offline` scope.
		authorizationUrl: 'https://api.typeform.com/oauth/authorize',
		email: ['email'],
		isOIDC: false,
		isRefreshable: true,
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.typeform.com/me'
		},
		scopeRequired: true,
		subject: ['user_id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.typeform.com/oauth/token'
		}
	},
	vk: {
		authorizationUrl: 'https://oauth.vk.com/authorize',
		isOIDC: false,
		isRefreshable: false,
		profileRequest: {
			authIn: 'query',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.vk.com/method/users.get'
		},
		scopeRequired: false,
		subject: ['response', '0', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.vk.com/access_token'
		}
	},
	withings: {
		accessTokenPath: ['body', 'access_token'],
		authorizationUrl: 'https://account.withings.com/oauth2_user/authorize2',
		isOIDC: false,
		isRefreshable: true,
		refreshAccessTokenBody: {
			action: 'requesttoken'
		},
		revocationRequest: {
			authIn: 'body',
			body: (config) => getWithingsSignatureParams(config, 'revoke'),
			encoding: 'application/x-www-form-urlencoded',
			includeClientCredentials: false,
			inputSource: 'subject',
			inputType: 'number',
			tokenParamName: 'userid',
			url: 'https://wbsapi.withings.net/v2/oauth2',
			validateResponse: (value) => assertWithingsSuccess(value)
		},
		scopeDelimiter: ',',
		scopeRequired: true,
		subject: ['userid'],
		subjectBySource: {
			tokenResponse: ['body', 'userid']
		},
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://wbsapi.withings.net/v2/oauth2'
		},
		validateAuthorizationCodeBody: {
			action: 'requesttoken'
		}
	},
	wordpresscom: {
		// WordPress.com has no refresh grant: an expired token means signing in again.
		authorizationUrl: 'https://public-api.wordpress.com/oauth2/authorize',
		email: ['email'],
		fullName: ['display_name'],
		isOIDC: false,
		isRefreshable: false,
		picture: ['avatar_URL'],
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://public-api.wordpress.com/rest/v1.1/me'
		},
		scopeRequired: false,
		subject: ['ID'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://public-api.wordpress.com/oauth2/token'
		}
	},
	workos: {
		authorizationUrl: (config) =>
			`https://${config.domain}/oauth2/authorize`,
		createAuthorizationURLSearchParams: () => {
			const nonce = crypto.randomUUID();

			return {
				nonce
			};
		},
		email: ['email'],
		familyName: ['family_name'],
		fullName: ['name'],
		givenName: ['given_name'],
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'POST',
			url: (config) => `https://${config.domain}/oauth2/userinfo`
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) => `https://${config.domain}/oauth2/token`
		}
	},
	wrike: {
		// The token answer names the account's host (US or EU data center);
		// every API call, the person's own record included, goes there, so
		// there is no fixed profile endpoint.
		authorizationUrl: 'https://login.wrike.com/oauth2/authorize/v4',
		isOIDC: false,
		isRefreshable: true,
		scopeDelimiter: ',',
		scopeRequired: false,
		subject: [],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://login.wrike.com/oauth2/token'
		}
	},
	yahoo: {
		authorizationUrl: 'https://api.login.yahoo.com/oauth2/request_auth',
		isOIDC: true,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.login.yahoo.com/openid/v1/userinfo'
		},
		revocationRequest: {
			authIn: 'header',
			encoding: 'application/json',
			url: 'https://api.login.yahoo.com/oauth2/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://api.login.yahoo.com/oauth2/get_token'
		}
	},
	yandex: {
		authorizationUrl: 'https://oauth.yandex.com/authorize',
		createAuthorizationURLSearchParams: {
			device_id: crypto.randomUUID(),
			device_name: `${navigator.platform ?? 'Unknown'} — ${(navigator.userAgent.split(')')[0] || '').split('(').pop() || 'Unknown'}`
		},
		email: ['default_email'],
		familyName: ['last_name'],
		fullName: ['real_name'],
		givenName: ['first_name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://login.yandex.ru/info'
		},
		revocationRequest: {
			authIn: 'body',
			encoding: 'application/json',
			tokenParamName: 'access_token',
			url: 'https://oauth.yandex.com/revoke_token'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://oauth.yandex.com/token'
		}
	},
	zendesk: {
		authorizationUrl: (config) =>
			`${tenantOrigin(config.subdomain, 'zendesk.com')}/oauth/authorizations/new`,
		email: ['user', 'email'],
		fullName: ['user', 'name'],
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`${tenantOrigin(config.subdomain, 'zendesk.com')}/api/v2/users/me.json`
		},
		scopeRequired: true,
		subject: ['user', 'id'],
		subjectType: 'number',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`${tenantOrigin(config.subdomain, 'zendesk.com')}/oauth/tokens`
		}
	},
	zoho: {
		authorizationUrl: (config) =>
			`https://accounts.zoho.${config.region ?? 'com'}/oauth/v2/auth`,
		isOIDC: false,
		isRefreshable: true,
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: (config) =>
				`https://accounts.zoho.${config.region ?? 'com'}/oauth/user/info`
		},
		revocationRequest: {
			authIn: 'query',
			encoding: 'application/x-www-form-urlencoded',
			tokenParamName: 'token',
			url: (config) =>
				`https://accounts.zoho.${config.region ?? 'com'}/oauth/v2/token/revoke`
		},
		scopeRequired: true,
		subject: ['ZUID'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: (config) =>
				`https://accounts.zoho.${config.region ?? 'com'}/oauth/v2/token`
		}
	},
	zoom: {
		authorizationUrl: 'https://zoom.us/oauth/authorize',
		email: ['email'],
		familyName: ['last_name'],
		givenName: ['first_name'],
		isOIDC: false,
		isRefreshable: true,
		picture: ['pic_url'],
		PKCEMethod: 'S256',
		profileRequest: {
			authIn: 'header',
			encoding: 'application/json',
			method: 'GET',
			url: 'https://api.zoom.us/v2/users/me'
		},
		revocationRequest: {
			authIn: 'query',
			encoding: 'application/json',
			headers: (config) => ({
				Authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`
			}),
			tokenParamName: 'token',
			url: 'https://zoom.us/oauth/revoke'
		},
		scopeRequired: false,
		subject: ['id'],
		subjectType: 'string',
		tokenRequest: {
			authIn: 'body',
			encoding: 'application/x-www-form-urlencoded',
			url: 'https://zoom.us/oauth/token'
		}
	}
});

/** Capture a caller-defined provider as a literal. Call with a config directly
 *  for the backward-compatible open credential shape, or call
 *  `defineProvider<Credentials>()(config)` to attach an exact credential
 *  contract and type every config callback with it. */
export function defineProvider<const Config extends ProviderConfig>(
	config: Config
): CustomProviderDefinition<Config, CustomProviderCredentials>;
export function defineProvider<
	Credentials extends CustomProviderCredentialsBase
>(): <const Config extends ProviderConfig<Credentials>>(
	config: Config
) => CustomProviderDefinition<Config, Credentials>;
export function defineProvider(config?: ProviderConfig) {
	return config === undefined
		? <Config extends ProviderConfig>(providerConfig: Config) =>
				providerConfig
		: config;
}
