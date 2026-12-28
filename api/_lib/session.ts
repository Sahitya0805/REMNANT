import { SwiggyAuthError, SwiggyBusyError, SwiggyToolError } from './mcp.js';
import { clearTokenCookies, json, readAccessToken, readRefreshToken, requestTokens, tokenCookies } from './oauth.js';

/** Swiggy can turn away an old login with something other than "unauthorized". A new token settles it either way. */
const isTurnedAway = (error: unknown) => {
  const { code } = error as { code?: unknown };
  return typeof code === 'number' && code >= 400 && code < 500 && code !== 429;
};

/**
 * Runs `work` with the user's token, refreshing it once if it has expired, and answers with the result as JSON.
 * With `renewAnyway`, a new token is also tried after a failure that doesn't name the login. Only for reads.
 */
export async function respondWithToken(request: Request, label: string, work: (token: string) => Promise<unknown>, renewAnyway = false): Promise<Response> {
  let token = readAccessToken(request);
  const refreshToken = readRefreshToken(request);
  let cookies: string[] = [];

  const refresh = async () => {
    if (!refreshToken) throw new SwiggyAuthError('No refresh token');
    try {
      const tokens = await requestTokens({ grant_type: 'refresh_token', refresh_token: refreshToken });
      cookies = tokenCookies(request, tokens);
      return tokens.access_token;
    } catch (error) {
      // Only a clear no ends the login. Swiggy being busy or down doesn't.
      const { status } = error as { status?: number };
      if (status === undefined || status === 429 || status >= 500) throw error;
      throw new SwiggyAuthError('Refresh failed');
    }
  };

  try {
    if (!token) {
      if (!refreshToken) return json({ error: 'signed_out' }, 401);
      token = await refresh();
    }
    try {
      return json(await work(token), 200, cookies);
    } catch (error) {
      const isRefused = error instanceof SwiggyAuthError || (refreshToken && !(error instanceof SwiggyBusyError) && (renewAnyway || isTurnedAway(error)));
      if (!isRefused || cookies.length) throw error;
      return json(await work(await refresh()), 200, cookies);
    }
  } catch (error) {
    if (error instanceof SwiggyAuthError) return json({ error: 'signed_out' }, 401, clearTokenCookies(request));
    if (error instanceof SwiggyBusyError || (error as { status?: number }).status === 429) {
      console.error(`${label} reached Swiggy's limit`);
      return json({ error: 'busy', seconds: (error as SwiggyBusyError).seconds }, 429, cookies);
    }
    console.error(`${label} failed:`, (error as Error).message);
    // Swiggy's code and its own words, so the person can see what is wrong.
    const { code, status = code } = error as { code?: unknown; status?: unknown };
    return json({
      error: 'swiggy_unavailable',
      status: typeof status === 'number' ? status : undefined,
      detail: error instanceof SwiggyToolError ? error.detail : undefined,
    }, 502, cookies);
  }
}
