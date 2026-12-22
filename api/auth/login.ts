import { createPkce, flowCookie, redirect, redirectUriFor, registerClient, SWIGGY_BASE } from '../_lib/oauth.js';

export async function GET(request: Request): Promise<Response> {
  const redirectUri = redirectUriFor(request);
  if (!redirectUri) return redirect('/?login=unsupported_host');

  try {
    const clientId = await registerClient(redirectUri);
    const { verifier, challenge, state } = createPkce();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      scope: 'mcp:tools',
    });
    return redirect(`${SWIGGY_BASE}/auth/authorize?${params}`, [flowCookie(request, { state, verifier, clientId })]);
  } catch (error) {
    console.error('Swiggy login could not start:', (error as Error).message);
    return redirect('/?login=unavailable');
  }
}
