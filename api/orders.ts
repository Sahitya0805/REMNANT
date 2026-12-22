import { clearTokenCookies, json, readAccessToken, readRefreshToken, requestTokens, tokenCookies } from './_lib/oauth.js';
import { fetchLiveOrders, SwiggyAuthError } from './_lib/swiggyOrders.js';

export const maxDuration = 60;

export async function GET(request: Request): Promise<Response> {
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
      return json(await fetchLiveOrders(token), 200, cookies);
    } catch (error) {
      if (!(error instanceof SwiggyAuthError) || cookies.length) throw error;
      return json(await fetchLiveOrders(await refresh()), 200, cookies);
    }
  } catch (error) {
    if (error instanceof SwiggyAuthError) return json({ error: 'signed_out' }, 401, clearTokenCookies(request));
    console.error('Orders request failed:', (error as Error).message);
    return json({ error: 'swiggy_unavailable' }, 502, cookies);
  }
}
