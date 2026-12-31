import { errorMessage, redirectResponse } from '../_shared/http.ts';
import { createServiceClient, getAppUrl, getFunctionUrl } from '../_shared/supabase.ts';
import { exchangeCode, type Provider } from '../_shared/providers.ts';
import { encryptSecret } from '../_shared/crypto.ts';

const PROVIDERS: Provider[] = ['youtube', 'instagram', 'tiktok'];

function withResult(appUrl: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString();
  return `${appUrl}/?${query}`;
}

Deno.serve(async (request) => {
  const appUrl = getAppUrl();

  if (request.method !== 'GET') {
    return redirectResponse(withResult(appUrl, { oauth: 'error', message: 'Metode callback tidak didukung.' }));
  }

  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  const providerError = url.searchParams.get('error') || '';
  const providerErrorDescription =
    url.searchParams.get('error_description') || url.searchParams.get('error_message') || '';

  if (!state) {
    return redirectResponse(
      withResult(appUrl, { oauth: 'error', message: 'State OAuth tidak ditemukan. Ulangi proses koneksi.' }),
    );
  }

  const service = createServiceClient();
  // Hapus-sekaligus-ambil agar state benar-benar sekali pakai (atomik).
  const { data: stateRow, error: stateError } = await service
    .from('oauth_states')
    .delete()
    .eq('state', state)
    .select('*')
    .maybeSingle();

  if (stateError || !stateRow) {
    return redirectResponse(
      withResult(appUrl, { oauth: 'error', message: 'State OAuth tidak valid atau sudah dipakai. Ulangi koneksi.' }),
    );
  }

  const platform = stateRow.platform as Provider;
  const returnTo =
    typeof stateRow.return_to === 'string' && stateRow.return_to.startsWith(appUrl)
      ? stateRow.return_to.replace(/\/+$/, '')
      : appUrl;
  const fail = (message: string) =>
    redirectResponse(withResult(returnTo, { oauth: 'error', platform, message }));

  if (!PROVIDERS.includes(platform)) {
    return fail('Platform OAuth tidak dikenal.');
  }
  if (new Date(stateRow.expires_at).getTime() < Date.now()) {
    return fail('Sesi koneksi OAuth sudah kedaluwarsa. Coba hubungkan lagi.');
  }
  if (providerError) {
    return fail(providerErrorDescription || `Platform menolak otorisasi (${providerError}).`);
  }
  if (!code) {
    return fail('Kode otorisasi tidak ditemukan di callback.');
  }

  try {
    const redirectUri = getFunctionUrl('oauth-callback');
    const { tokens, identity } = await exchangeCode(platform, {
      code,
      redirectUri,
      codeVerifier: stateRow.code_verifier || null,
    });

    const encryptedAccess = await encryptSecret(tokens.accessToken);
    const encryptedRefresh = tokens.refreshToken ? await encryptSecret(tokens.refreshToken) : null;

    const { error: upsertError } = await service.from('platform_connections').upsert(
      {
        user_id: stateRow.user_id,
        platform,
        platform_user_id: identity.platformUserId,
        platform_username: identity.username,
        access_token: encryptedAccess,
        refresh_token: encryptedRefresh,
        token_type: tokens.tokenType,
        scopes: tokens.scopes,
        expires_at: tokens.expiresAt,
        status: 'active',
        connected_at: new Date().toISOString(),
        last_sync_at: null,
        last_sync_status: null,
        last_sync_message: null,
      },
      { onConflict: 'user_id,platform' },
    );
    if (upsertError) {
      throw new Error(upsertError.message);
    }

    return redirectResponse(withResult(returnTo, { connected: platform }));
  } catch (error) {
    return fail(errorMessage(error, 'Gagal menyelesaikan koneksi OAuth.'));
  }
});
