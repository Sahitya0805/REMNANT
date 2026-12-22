import { clearTokenCookies, json, readAccessToken, SWIGGY_BASE } from '../_lib/oauth.js';

export async function POST(request: Request): Promise<Response> {
  const token = readAccessToken(request);
  if (token) {
    // Always clear our cookies, even if Swiggy can't be reached to revoke the session.
    await fetch(`${SWIGGY_BASE}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);
  }
  return json({ ok: true }, 200, clearTokenCookies(request));
}
