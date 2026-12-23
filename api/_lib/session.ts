import { SwiggyAuthError } from './mcp.js';
import { clearTokenCookies, json, readAccessToken, readRefreshToken, requestTokens, tokenCookies } from './oauth.js';

/** Runs `work` with the user's token, refreshing it once if it has expired, and answers with the result as JSON. */
export async function respondWithToken(request: Request, label: string, work: (token: string) => Promise<unknown>): Promise<Response> {
  let token = readAccessToken(request);
  const refreshToken = readRefreshToken(request);
  let cookies: string[] = [];

  const refresh = async () => {
    if (!refreshToken) throw new SwiggyAuthError('No refresh token');
    try {
      const tokens = await requestTokens({ grant_type: 'refresh_token', refresh_token: refreshToken });
      cookies = tokenCookies(request, tokens);
      return tokens.access_token;
    } catch {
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
      if (!(error instanceof SwiggyAuthError) || cookies.length) throw error;
      return json(await work(await refresh()), 200, cookies);
    }
  } catch (error) {
    if (error instanceof SwiggyAuthError) return json({ error: 'signed_out' }, 401, clearTokenCookies(request));
    console.error(`${label} failed:`, (error as Error).message);
    return json({ error: 'swiggy_unavailable' }, 502, cookies);
  }
}
