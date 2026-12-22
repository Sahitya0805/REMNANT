import { clearFlowCookie, readFlow, redirect, redirectUriFor, requestTokens, tokenCookies } from './_lib/oauth.js';

// Reached as /callback, the redirect URI Swiggy has allowlisted (see vercel.json).
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const flow = readFlow(request);
  const code = params.get('code');
  const redirectUri = redirectUriFor(request);
  const fail = (reason: string) => redirect(`/?login=${reason}`, [clearFlowCookie(request)]);

  if (params.get('error')) return fail('denied');
  if (!flow || !code || !redirectUri || params.get('state') !== flow.state) return fail('expired');

  try {
    const tokens = await requestTokens({
      grant_type: 'authorization_code',
      code,
      code_verifier: flow.verifier,
      redirect_uri: redirectUri,
      client_id: flow.clientId,
    });
    return redirect('/', [clearFlowCookie(request), ...tokenCookies(request, tokens)]);
  } catch (error) {
    console.error('Swiggy login could not finish:', (error as Error).message);
    return fail('failed');
  }
}
