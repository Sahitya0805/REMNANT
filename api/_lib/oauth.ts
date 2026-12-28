import crypto from 'node:crypto';

export const SWIGGY_BASE = 'https://mcp.swiggy.com';

// Swiggy matches this exactly against its allowlist. Tell builders@swiggy.in before changing it.
const PRODUCTION_ORIGIN = 'https://remnant-teal.vercel.app';

const FLOW_COOKIE = 'remnant_oauth';
const ACCESS_COOKIE = 'remnant_at';
const REFRESH_COOKIE = 'remnant_rt';
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

export interface Tokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

export interface OAuthFlow {
  state: string;
  verifier: string;
  clientId: string;
}

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);

/** The redirect URI for this host, or null where Swiggy would reject the login (e.g. preview deployments). */
export function redirectUriFor(request: Request): string | null {
  const host = request.headers.get('host') ?? new URL(request.url).host;
  if (isLocal(host)) return `http://${host}/callback`;
  return `https://${host}` === PRODUCTION_ORIGIN ? `${PRODUCTION_ORIGIN}/callback` : null;
}

function cookie(request: Request, name: string, value: string, maxAge: number): string {
  const host = request.headers.get('host') ?? new URL(request.url).host;
  const secure = isLocal(host) ? '' : ' Secure;';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${maxAge}`;
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== name) continue;
    try {
      return decodeURIComponent(rest.join('=')) || null;
    } catch {
      return null;
    }
  }
  return null;
}

export const createPkce = () => {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, state: crypto.randomBytes(16).toString('base64url') };
};

export const flowCookie = (request: Request, flow: OAuthFlow) =>
  cookie(request, FLOW_COOKIE, JSON.stringify(flow), 600);

export const clearFlowCookie = (request: Request) => cookie(request, FLOW_COOKIE, '', 0);

export function readFlow(request: Request): OAuthFlow | null {
  try {
    const flow = JSON.parse(readCookie(request, FLOW_COOKIE) ?? 'null');
    return flow?.state && flow?.verifier && flow?.clientId ? flow : null;
  } catch {
    return null;
  }
}

export function tokenCookies(request: Request, tokens: Tokens): string[] {
  const cookies = [cookie(request, ACCESS_COOKIE, tokens.access_token, tokens.expires_in)];
  if (tokens.refresh_token) {
    cookies.push(cookie(request, REFRESH_COOKIE, tokens.refresh_token, REFRESH_MAX_AGE));
  }
  return cookies;
}

export const clearTokenCookies = (request: Request) => [
  cookie(request, ACCESS_COOKIE, '', 0),
  cookie(request, REFRESH_COOKIE, '', 0),
];

export const readAccessToken = (request: Request) => readCookie(request, ACCESS_COOKIE);
export const readRefreshToken = (request: Request) => readCookie(request, REFRESH_COOKIE);

export async function registerClient(redirectUri: string): Promise<string> {
  const response = await fetch(`${SWIGGY_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'REMNANT',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Client registration failed (${response.status})`);
  const { client_id } = await response.json() as { client_id?: string };
  if (!client_id) throw new Error('Client registration returned no client_id');
  return client_id;
}

/** Exchanges an authorization code or refresh token. Never log the response: it holds credentials. */
export async function requestTokens(body: Record<string, string>): Promise<Tokens> {
  const response = await fetch(`${SWIGGY_BASE}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw Object.assign(new Error(`Token request failed (${response.status})`), { status: response.status });
  const tokens = await response.json() as Partial<Tokens>;
  if (!tokens.access_token) throw Object.assign(new Error('Token response had no access_token'), { status: 400 });
  return {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_in: tokens.expires_in ?? 432_000,
  };
}

export function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  cookies.forEach(value => headers.append('Set-Cookie', value));
  return new Response(null, { status: 302, headers });
}

export function json(body: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  cookies.forEach(value => headers.append('Set-Cookie', value));
  return new Response(JSON.stringify(body), { status, headers });
}
