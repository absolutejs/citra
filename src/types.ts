import { providers } from './providers';

// Built-in provider definitions predate custom credential inference and use
// heterogeneous credential maps. Keep their contextual callback parameter
// open while custom definitions opt into a concrete credential contract.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyProviderCredentials = any;

export type NonEmptyArray<T> = [T, ...T[]];
type URLSearchParamsInit =
	| string
	| Record<string, string>
	| string[][]
	| URLSearchParams;

type ProfileRequestConfig<Credentials = AnyProviderCredentials> = {
	url: string | ((config: Credentials) => string);
	method: 'GET' | 'POST';
	// 'path' appends the access token as the final URL path segment — required by
	// providers whose token-info endpoint is keyed by the token itself (e.g.
	// HubSpot's GET /oauth/v1/access-tokens/{token}), not a Bearer header.
	authIn: 'header' | 'query' | 'path' | 'body';
	// The Authorization scheme for header auth. Defaults to `Bearer`;
	// Mailchimp's metadata endpoint wants `OAuth`.
	authScheme?: string;
	tokenParamName?: string;
	includeClientCredentials?: boolean;
	validateResponse?: (value: unknown) => void;
	headers?: HeadersInit | ((config: Credentials) => HeadersInit);
	body?:
		| URLSearchParamsInit
		| ((config: Credentials) => URLSearchParamsInit)
		| ((config: Credentials) => Promise<URLSearchParamsInit>);
	searchParams?:
		| URLSearchParamsInit
		| ((config: Credentials) => URLSearchParamsInit)
		| ((config: Credentials) => Promise<URLSearchParamsInit>);
	encoding: 'application/x-www-form-urlencoded' | 'application/json';
};

type BaseRevocation<Credentials = AnyProviderCredentials> = {
	url: string | ((config: Credentials) => string);
	headers?: HeadersInit | ((config: Credentials) => HeadersInit);
	body?:
		| URLSearchParamsInit
		| ((config: Credentials) => URLSearchParamsInit)
		| ((config: Credentials) => Promise<URLSearchParamsInit>);
	encoding: 'application/x-www-form-urlencoded' | 'application/json';
	/**
	 * Set to false when the provider authenticates the request through a
	 * provider-specific signature already included in `body`.
	 */
	includeClientCredentials?: boolean;
	/**
	 * Tells generalized auth systems which authorization value the provider's
	 * revocation endpoint expects. Defaults to `accessToken`.
	 */
	inputSource?: RevocationInputSource;
	// Some providers return operation status inside an HTTP 200 JSON body.
	validateResponse?: (value: unknown) => void | Promise<void>;
};

type NamedRevocation<Credentials = AnyProviderCredentials> =
	BaseRevocation<Credentials> & {
		authIn: 'query' | 'body';
		tokenParamName: 'token' | 'access_token' | 'refresh_token' | 'userid';
		inputType?: 'string' | 'number';
	};

type HeaderRevocation<Credentials = AnyProviderCredentials> =
	BaseRevocation<Credentials> & {
		authIn: 'header';
		tokenParamName?: never;
	};

type RevocationRequestConfig<Credentials = AnyProviderCredentials> =
	| NamedRevocation<Credentials>
	| HeaderRevocation<Credentials>;

type TokenRequestConfig<Credentials = AnyProviderCredentials> = {
	url: string | ((config: Credentials) => string);
	authIn: 'body' | 'header';
	encoding: 'application/x-www-form-urlencoded' | 'application/json';
};

export type DefineProviders = <
	ProviderMap extends Record<string, ProviderConfig<AnyProviderCredentials>>
>(
	providerMap: ProviderMap
) => {
	[ProviderName in keyof ProviderMap]: ProviderMap[ProviderName] &
		ProviderConfig<AnyProviderCredentials>;
};

export type ProvidersMap = typeof providers;
export type ProviderConfiguration = (typeof providers)[keyof typeof providers];
export type ProviderOption = keyof typeof providers;

export type OAuth2RequestOptions = {
	url: string;
	body?: Record<string, unknown> | URLSearchParams;
	authIn: 'header' | 'body' | 'query';
	encoding: 'application/x-www-form-urlencoded' | 'application/json';
	headers?: HeadersInit;
	clientId: string;
	clientIdParamName?: string;
	clientSecret?: string;
};

export type PKCEProvider = {
	[K in ProviderOption]: (typeof providers)[K]['PKCEMethod'] extends
		| 'S256'
		| 'plain'
		? K
		: never;
}[ProviderOption];

export type OIDCProvider = {
	[K in ProviderOption]: (typeof providers)[K]['isOIDC'] extends true
		? K
		: never;
}[ProviderOption];

export type RefreshableProvider = {
	[K in ProviderOption]: (typeof providers)[K]['isRefreshable'] extends true
		? K
		: never;
}[ProviderOption];

export type ProfileProvider = {
	[K in ProviderOption]: (typeof providers)[K]['profileRequest'] extends ProfileRequestConfig
		? K
		: never;
}[ProviderOption];

export type RevocableProvider = {
	[K in ProviderOption]: (typeof providers)[K]['revocationRequest'] extends RevocationRequestConfig
		? K
		: never;
}[ProviderOption];

export type ScopeRequiredProvider = {
	[K in ProviderOption]: (typeof providers)[K]['scopeRequired'] extends true
		? K
		: never;
}[ProviderOption];

export type BaseOAuth2Client<P extends ProviderOption> = {
	createAuthorizationUrl(
		opts: { state: string } & (P extends PKCEProvider
			? { codeVerifier: string }
			: { codeVerifier?: string }) &
			(P extends ScopeRequiredProvider
				? { scope: NonEmptyArray<string> }
				: { scope?: string[] }) & {
				searchParams?: [string, string][];
			}
	): Promise<URL>;

	validateAuthorizationCode(
		opts: { code: string } & (P extends PKCEProvider
			? { codeVerifier: string }
			: { codeVerifier?: string })
	): Promise<OAuth2TokenResponse>;
};

export type ProfileOAuth2Client = {
	fetchUserProfile(accessToken: string): Promise<Record<string, unknown>>;
};

export type RefreshableOAuth2Client = {
	refreshAccessToken(refreshToken: string): Promise<OAuth2TokenResponse>;
};

export type RevocationInputSource = 'accessToken' | 'refreshToken' | 'subject';

export type RevocationInputContext = {
	accessToken?: string;
	refreshToken?: string;
	subject?: string | number;
};

export type RevocableOAuth2Client<Input extends string | number = string> = {
	resolveRevocationInput(context: RevocationInputContext): Input;
	revokeToken(input: Input): Promise<void>;
};

export type RevocationInputForProvider<P extends ProviderOption> =
	(typeof providers)[P]['revocationRequest'] extends {
		inputType: 'number';
	}
		? number
		: string;

type ProfileCapability<P extends ProviderOption> = ProviderOption extends P
	? Partial<ProfileOAuth2Client>
	: P extends ProfileProvider
		? ProfileOAuth2Client
		: unknown;

export type OAuth2Client<P extends ProviderOption> = BaseOAuth2Client<P> &
	ProfileCapability<P> &
	(P extends RefreshableProvider ? RefreshableOAuth2Client : unknown) &
	(P extends RevocableProvider
		? RevocableOAuth2Client<RevocationInputForProvider<P>>
		: unknown);

export type CustomProviderCredentialsBase = {
	clientId: string;
	clientSecret?: string | null;
	redirectUri?: string;
};

/** Backward-compatible open credential shape for custom providers that do
 *  not declare a narrower credential contract. */
export type CustomProviderCredentials = CustomProviderCredentialsBase & {
	[key: string]: unknown;
};

/** Same capability derivation as the built-in map, but computed from a
 *  caller-supplied config literal: PKCE/scope requirements shape the option
 *  types, and refresh/revoke methods only exist when the config declares
 *  them. Intersecting with ProviderConfig keeps optional keys indexable. */
export type BaseOAuth2ClientForConfig<C extends ProviderConfig> = {
	createAuthorizationUrl(
		opts: { state: string } & ((C & ProviderConfig)['PKCEMethod'] extends
			| 'S256'
			| 'plain'
			? { codeVerifier: string }
			: { codeVerifier?: string }) &
			((C & ProviderConfig)['scopeRequired'] extends true
				? { scope: NonEmptyArray<string> }
				: { scope?: string[] }) & {
				searchParams?: [string, string][];
			}
	): Promise<URL>;

	validateAuthorizationCode(
		opts: { code: string } & ((C & ProviderConfig)['PKCEMethod'] extends
			| 'S256'
			| 'plain'
			? { codeVerifier: string }
			: { codeVerifier?: string })
	): Promise<OAuth2TokenResponse>;
};

export type OAuth2ClientForConfig<C extends ProviderConfig> =
	BaseOAuth2ClientForConfig<C> &
		((C & ProviderConfig)['profileRequest'] extends ProfileRequestConfig
			? ProfileOAuth2Client
			: unknown) &
		((C & ProviderConfig)['isRefreshable'] extends true
			? RefreshableOAuth2Client
			: unknown) &
		((C &
			ProviderConfig)['revocationRequest'] extends RevocationRequestConfig
			? RevocableOAuth2Client<
					(C & ProviderConfig)['revocationRequest'] extends {
						inputType: 'number';
					}
						? number
						: string
				>
			: unknown);

export type TypeMap = {
	string: string;
	number: number;
	boolean: boolean;
	object: Record<string, unknown>;
};

export type ProviderConfig<Credentials = AnyProviderCredentials> = {
	authorizationUrl: string | ((config: Credentials) => string);
	createAuthorizationURLSearchParams?:
		| Record<string, string>
		| ((config: Credentials) => Record<string, string>);
	// Some providers, notably Apple, require a signed client assertion instead
	// of a stored client-secret string.
	createClientSecret?: (config: Credentials) => string | Promise<string>;

	isOIDC: boolean;
	isRefreshable: boolean;
	PKCEMethod?: 'S256' | 'plain';
	// Some OIDC providers intentionally return identity only in the id_token.
	profileRequest?: ProfileRequestConfig<Credentials>;
	refreshAccessTokenBody?: Record<string, string>;
	revocationRequest?: RevocationRequestConfig<Credentials>;
	scopeRequired: boolean;
	// The authorize-URL query param the requested scopes are sent under. Defaults to
	// `scope`; Slack's user-token oauth/v2 flow uses `user_scope`.
	scopeParamName?: string;
	// What the token and revocation endpoints call the client id. Defaults to
	// `client_id`; TikTok uses `client_key`.
	clientIdParamName?: string;
	// Scope join delimiter in the authorize URL. Defaults to a space; Withings uses ','.
	scopeDelimiter?: string;
	// Dotted path to the access token in the token response when it is NOT the top-level
	// `access_token` (e.g. Slack oauth/v2 nests the user token at authed_user.access_token).
	// When set, validateAuthorizationCode normalizes the response so `access_token` holds it.
	accessTokenPath?: string[];
	tokenRequest: TokenRequestConfig<Credentials>;
	validateAuthorizationCodeBody?: Record<string, string>;
	subject: string[];
	subjectBySource?: {
		idToken?: string[];
		profile?: string[];
		// Some providers (e.g. GoHighLevel) return the connected identity as
		// top-level fields in the OAuth token-exchange response itself rather
		// than via a profile endpoint, so the subject is read straight from the
		// token response.
		tokenResponse?: string[];
	};
	subjectType: 'string' | 'number';
	email?: string[];
	fullName?: string[];
	givenName?: string[];
	familyName?: string[];
	picture?: string[];
};

declare const customProviderCredentials: unique symbol;

/** A provider definition with a compile-time credential contract attached.
 *  The symbol is type-only; it adds no runtime property to the definition. */
export type CustomProviderDefinition<
	Config extends ProviderConfig<Credentials>,
	Credentials extends CustomProviderCredentialsBase
> = Config & {
	readonly [customProviderCredentials]: Credentials;
};

export type CredentialsForCustomProvider<Definition> = Definition extends {
	readonly [customProviderCredentials]: infer Credentials extends
		CustomProviderCredentialsBase;
}
	? Credentials
	: CustomProviderCredentials;

export type OAuth2TokenResponse = {
	access_token: string;
	refresh_token?: string;
	token_type?: string;
	expires_in?: number;
	scope?: string;
	id_token?: string;
	// Providers may return additional top-level fields in the token-exchange
	// response (e.g. GoHighLevel's `locationId`/`userId`/`companyId`). These are
	// preserved by validateAuthorizationCode and may be used as the subject
	// source via `subjectBySource.tokenResponse`.
	[key: string]: unknown;
};

type FortyTwoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
/**
 * An AbsoluteJS control plane acting as the identity provider.
 *
 * `baseURL` defaults to the hosted control plane at `absolutejs.ai`; a
 * self-hosted control plane sets it to its own origin host.
 */
type AbsoluteJSOAuth2Credentials = {
	baseURL?: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type AmazonCognitoOAuth2Credentials = {
	domain: string;
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type AniListOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type AppleOAuth2Credentials = {
	clientId: string;
	teamId: string;
	keyId: string;
	pkcs8PrivateKey: Uint8Array;
	redirectUri: string;
};
type Auth0OAuth2Credentials = {
	domain: string;
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type AuthentikOAuth2Credentials = {
	baseURL: string;
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type AutodeskOAuth2Credentials = {
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type AzureAdB2COAuth2Credentials = {
	tenantSubdomain: string;
	policy: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type AtlassianOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BattlenetOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BitbucketOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BoxOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BungieOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type CalendlyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type CoinbaseOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type DiscordOAuth2Credentials = {
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type DonationAlertsOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type DribbbleOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type DropboxOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type EpicGamesOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type EtsyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type FacebookOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type FigmaOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type GiteaOAuth2Credentials = {
	baseURL: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type GitHubOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string | null;
};
type HubSpotOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type GoHighLevelOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PipedriveOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type GitLabOAuth2Credentials = {
	baseURL: string;
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type GoogleOAuth2Credentials = {
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type ProcoreOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	environment: 'sandbox' | 'production';
};
type IntuitOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	environment: 'sandbox' | 'production';
};
type KakaoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type KeycloakOAuth2Credentials = {
	realmURL: string;
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type KickOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type LichessOAuth2Credentials = {
	clientId: string;
	redirectUri: string;
};
type LINEOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type LinearOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type LinkedInOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MastodonOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	baseURL: string;
};
type MercadoLibreOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MercadoPagoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MicrosoftEntraIdOAuth2Credentials = {
	tenantId: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MicrosoftEntraExternalIdOAuth2Credentials = {
	tenantSubdomain: string;
	tenantId: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MyAnimeListOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type NaverOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type NeonOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type NotionOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type OktaOAuth2Credentials = {
	domain: string;
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type OnSparkOAuth2Credentials = {
	clientId: string;
	clientSecret: string | null;
	redirectUri: string;
};
type OsuOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PatreonOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PolarOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PolarAccessLinkOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PolarTeamProOAuthOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type RedditOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type RobloxOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SalesforceOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ShikimoriOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SlackOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SpotifyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type StartGGOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type StravaOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SynologyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TikTokOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TiltifyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TumblrOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TwitchOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TwitterOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type VKOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type WithingsOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type AttioOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type CloseOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MondayOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ZohoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	region?: string;
};
type WorkOSOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	domain: string;
};
type YahooOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type YandexOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ZoomOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};

type AirtableOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type AsanaOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BasecampOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ClickupOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type DocusignOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	environment: 'sandbox' | 'production';
};
type FreshbooksOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type HarvestOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type KlaviyoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MailchimpOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MiroOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type MoneybirdOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PosthogOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SplitwiseOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TodoistOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type TypeformOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type WordpresscomOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type WrikeOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type BamboohrOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	companyDomain: string;
};
type DatabricksOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	host: string;
};
type EventbriteOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type GorgiasOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	subdomain: string;
};
type GumroadOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type HuggingfaceOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type IntercomOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	region?: 'us' | 'eu' | 'au';
};
type PagerdutyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type PrintfulOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type SentryOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ShippoOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ShopifyOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	shop: string;
};
type SnowflakeOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	account: string;
};
type SquareOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	environment: 'sandbox' | 'production';
};
type SupabaseOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
};
type ZendeskOAuth2Credentials = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	subdomain: string;
};

export type CredentialsMap = {
	'42': FortyTwoOAuth2Credentials;
	absolutejs: AbsoluteJSOAuth2Credentials;
	airtable: AirtableOAuth2Credentials;
	amazoncognito: AmazonCognitoOAuth2Credentials;
	anilist: AniListOAuth2Credentials;
	apple: AppleOAuth2Credentials;
	asana: AsanaOAuth2Credentials;
	atlassian: AtlassianOAuth2Credentials;
	attio: AttioOAuth2Credentials;
	auth0: Auth0OAuth2Credentials;
	authentik: AuthentikOAuth2Credentials;
	autodesk: AutodeskOAuth2Credentials;
	azureadb2c: AzureAdB2COAuth2Credentials;
	bamboohr: BamboohrOAuth2Credentials;
	basecamp: BasecampOAuth2Credentials;
	battlenet: BattlenetOAuth2Credentials;
	bitbucket: BitbucketOAuth2Credentials;
	box: BoxOAuth2Credentials;
	bungie: BungieOAuth2Credentials;
	calendly: CalendlyOAuth2Credentials;
	clickup: ClickupOAuth2Credentials;
	close: CloseOAuth2Credentials;
	coinbase: CoinbaseOAuth2Credentials;
	databricks: DatabricksOAuth2Credentials;
	discord: DiscordOAuth2Credentials;
	docusign: DocusignOAuth2Credentials;
	donationalerts: DonationAlertsOAuth2Credentials;
	dribbble: DribbbleOAuth2Credentials;
	dropbox: DropboxOAuth2Credentials;
	epicgames: EpicGamesOAuth2Credentials;
	etsy: EtsyOAuth2Credentials;
	eventbrite: EventbriteOAuth2Credentials;
	facebook: FacebookOAuth2Credentials;
	figma: FigmaOAuth2Credentials;
	freshbooks: FreshbooksOAuth2Credentials;
	gitea: GiteaOAuth2Credentials;
	github: GitHubOAuth2Credentials;
	gitlab: GitLabOAuth2Credentials;
	gohighlevel: GoHighLevelOAuth2Credentials;
	google: GoogleOAuth2Credentials;
	gorgias: GorgiasOAuth2Credentials;
	gumroad: GumroadOAuth2Credentials;
	harvest: HarvestOAuth2Credentials;
	hubspot: HubSpotOAuth2Credentials;
	huggingface: HuggingfaceOAuth2Credentials;
	intercom: IntercomOAuth2Credentials;
	intuit: IntuitOAuth2Credentials;
	kakao: KakaoOAuth2Credentials;
	keycloak: KeycloakOAuth2Credentials;
	kick: KickOAuth2Credentials;
	klaviyo: KlaviyoOAuth2Credentials;
	lichess: LichessOAuth2Credentials;
	line: LINEOAuth2Credentials;
	linear: LinearOAuth2Credentials;
	linkedin: LinkedInOAuth2Credentials;
	mailchimp: MailchimpOAuth2Credentials;
	mastodon: MastodonOAuth2Credentials;
	mercadolibre: MercadoLibreOAuth2Credentials;
	mercadopago: MercadoPagoOAuth2Credentials;
	microsoftentraexternalid: MicrosoftEntraExternalIdOAuth2Credentials;
	microsoftentraid: MicrosoftEntraIdOAuth2Credentials;
	miro: MiroOAuth2Credentials;
	monday: MondayOAuth2Credentials;
	moneybird: MoneybirdOAuth2Credentials;
	myanimelist: MyAnimeListOAuth2Credentials;
	naver: NaverOAuth2Credentials;
	neon: NeonOAuth2Credentials;
	notion: NotionOAuth2Credentials;
	okta: OktaOAuth2Credentials;
	onspark: OnSparkOAuth2Credentials;
	osu: OsuOAuth2Credentials;
	pagerduty: PagerdutyOAuth2Credentials;
	patreon: PatreonOAuth2Credentials;
	pipedrive: PipedriveOAuth2Credentials;
	polar: PolarOAuth2Credentials;
	polaraccesslink: PolarAccessLinkOAuth2Credentials;
	polarteampro: PolarTeamProOAuthOAuth2Credentials;
	posthog: PosthogOAuth2Credentials;
	printful: PrintfulOAuth2Credentials;
	procore: ProcoreOAuth2Credentials;
	reddit: RedditOAuth2Credentials;
	roblox: RobloxOAuth2Credentials;
	salesforce: SalesforceOAuth2Credentials;
	sentry: SentryOAuth2Credentials;
	shikimori: ShikimoriOAuth2Credentials;
	shippo: ShippoOAuth2Credentials;
	shopify: ShopifyOAuth2Credentials;
	slack: SlackOAuth2Credentials;
	slackuser: SlackOAuth2Credentials;
	snowflake: SnowflakeOAuth2Credentials;
	splitwise: SplitwiseOAuth2Credentials;
	spotify: SpotifyOAuth2Credentials;
	square: SquareOAuth2Credentials;
	startgg: StartGGOAuth2Credentials;
	strava: StravaOAuth2Credentials;
	supabase: SupabaseOAuth2Credentials;
	synology: SynologyOAuth2Credentials;
	tiktok: TikTokOAuth2Credentials;
	tiltify: TiltifyOAuth2Credentials;
	todoist: TodoistOAuth2Credentials;
	tumblr: TumblrOAuth2Credentials;
	twitch: TwitchOAuth2Credentials;
	twitter: TwitterOAuth2Credentials;
	typeform: TypeformOAuth2Credentials;
	vk: VKOAuth2Credentials;
	withings: WithingsOAuth2Credentials;
	wordpresscom: WordpresscomOAuth2Credentials;
	workos: WorkOSOAuth2Credentials;
	wrike: WrikeOAuth2Credentials;
	yahoo: YahooOAuth2Credentials;
	yandex: YandexOAuth2Credentials;
	zendesk: ZendeskOAuth2Credentials;
	zoho: ZohoOAuth2Credentials;
	zoom: ZoomOAuth2Credentials;
};

export type CredentialsFor<P extends keyof typeof providers> =
	P extends keyof CredentialsMap ? CredentialsMap[P] : never;
