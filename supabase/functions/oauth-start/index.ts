import { corsHeaders, errorMessage, jsonResponse } from '../_shared/http.ts';
import { getAuthenticatedUser, createServiceClient, getFunctionUrl, getAppUrl } from '../_shared/supabase.ts';
import {
  buildAuthorizeUrl,
  isProviderConfigured,
  pkceChallengeFor,
  type Provider,
} from '../_shared/providers.ts';
import { randomToken } from '../_shared/crypto.ts';

const PROVIDERS: Provider[] = ['youtube', 'instagram', 'tiktok'];

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak didukung.' }, 405);
  }

  try {
    const { user, error: authError } = await getAuthenticatedUser(request);
    if (!user) {
      return jsonResponse({ error: authError || 'Silakan login terlebih dahulu.' }, 401);
    }

    let body: { platform?: string } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const platform = String(body.platform || '').toLowerCase() as Provider;
    if (!PROVIDERS.includes(platform)) {
      return jsonResponse({ error: 'Platform tidak dikenal.' }, 400);
    }
    if (!isProviderConfigured(platform)) {
      return jsonResponse(
        {
          error: `Koneksi ${platform} belum dikonfigurasi di server. Minta admin mengisi secret OAuth platform tersebut.`,
        },
        503,
      );
    }

    const state = randomToken(32);
    const codeVerifier = randomToken(48);
    const codeChallenge = await pkceChallengeFor(codeVerifier);
    const redirectUri = getFunctionUrl('oauth-callback');
    const url = await buildAuthorizeUrl(platform, { state, redirectUri, codeChallenge });

    const service = createServiceClient();
    const nowIso = new Date().toISOString();
    await service.from('oauth_states').delete().lt('expires_at', nowIso);

    const { error: insertError } = await service.from('oauth_states').insert({
      state,
      user_id: user.id,
      platform,
      code_verifier: codeVerifier,
      return_to: getAppUrl(),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (insertError) {
      throw new Error(insertError.message);
    }

    return jsonResponse({ url });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, 500);
  }
});
