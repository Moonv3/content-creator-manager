import { corsHeaders, errorMessage, jsonResponse, safeEqual } from '../_shared/http.ts';
import { createServiceClient, getAuthenticatedUser } from '../_shared/supabase.ts';
import {
  fetchMetrics,
  isProviderConfigured,
  refreshTokens,
  type Provider,
  type RawMetrics,
} from '../_shared/providers.ts';
import { decryptSecret, encryptSecret } from '../_shared/crypto.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const PROVIDERS: Provider[] = ['youtube', 'instagram', 'tiktok'];
const PROVIDER_LABELS: Record<Provider, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
};
const MAX_VALUE = 1000000000;

interface ConnectionRow {
  id: string;
  user_id: string;
  platform: Provider;
  platform_user_id: string | null;
  platform_username: string | null;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  status: string;
}

interface SyncResult {
  platform: Provider;
  status: 'success' | 'partial' | 'error';
  message: string;
  itemsChecked: number;
  snapshotsCreated: number;
  snapshotsUpdated: number;
}

function cleanUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
}

export function extractPostId(platform: Provider, raw: string): string | null {
  const url = cleanUrl(raw);
  if (!url) {
    return null;
  }
  const host = hostOf(url);
  if (platform === 'youtube') {
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      if (url.pathname === '/watch') {
        const id = url.searchParams.get('v') || '';
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      const match = /^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/.exec(url.pathname);
      return match ? match[1] : null;
    }
    return null;
  }
  if (platform === 'instagram') {
    if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) {
      return null;
    }
    const match = /^\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/.exec(url.pathname);
    return match ? match[1] : null;
  }
  if (host !== 'tiktok.com' && !host.endsWith('.tiktok.com')) {
    return null;
  }
  const match = /\/video\/(\d{5,25})/.exec(url.pathname);
  return match ? match[1] : null;
}

function contentProvider(platformName: string): Provider | null {
  if (platformName === 'YouTube') return 'youtube';
  if (platformName === 'Instagram') return 'instagram';
  if (platformName === 'TikTok') return 'tiktok';
  return null;
}

function todayInJakarta(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function clampMetric(value: unknown, fallback: unknown): number {
  const num = Number(value ?? fallback ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.min(MAX_VALUE, Math.trunc(num));
}

function pickMetrics(raw: RawMetrics, base: { views: unknown; likes: unknown; comments: unknown }) {
  return {
    views: clampMetric(raw.views ?? base.views, 0),
    likes: clampMetric(raw.likes ?? base.likes, 0),
    comments: clampMetric(raw.comments ?? base.comments, 0),
  };
}

function truncate(text: string, max = 500): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function writeLog(
  service: SupabaseClient,
  connection: ConnectionRow,
  result: SyncResult,
): Promise<void> {
  const now = new Date().toISOString();
  const message = truncate(result.message);
  await service
    .from('platform_connections')
    .update({
      last_sync_at: now,
      last_sync_status: result.status,
      last_sync_message: message,
      ...(result.status === 'error' && result.message.includes('Token') ? {} : { status: 'active' }),
    })
    .eq('id', connection.id)
    .eq('user_id', connection.user_id);

  await service.from('sync_logs').insert({
    user_id: connection.user_id,
    platform: connection.platform,
    status: result.status,
    items_checked: result.itemsChecked,
    snapshots_created: result.snapshotsCreated,
    snapshots_updated: result.snapshotsUpdated,
    message,
  });
}

async function syncConnection(
  service: SupabaseClient,
  connection: ConnectionRow,
): Promise<SyncResult> {
  const platform = connection.platform;
  const baseResult: SyncResult = {
    platform,
    status: 'error',
    message: '',
    itemsChecked: 0,
    snapshotsCreated: 0,
    snapshotsUpdated: 0,
  };

  if (!isProviderConfigured(platform)) {
    baseResult.message = `Kredensial OAuth ${PROVIDER_LABELS[platform]} belum diset di server.`;
    await writeLog(service, connection, baseResult);
    return baseResult;
  }

  let accessToken: string;
  let refreshToken: string | null = null;
  try {
    accessToken = await decryptSecret(connection.access_token);
    refreshToken = connection.refresh_token ? await decryptSecret(connection.refresh_token) : null;
  } catch (error) {
    baseResult.message = `Token ${PROVIDER_LABELS[platform]} tidak bisa dibaca. Hubungkan ulang akun. (${errorMessage(error)})`;
    await service.from('platform_connections').update({ status: 'error' }).eq('id', connection.id);
    await writeLog(service, connection, baseResult);
    return baseResult;
  }

  let refreshed = false;
  const expiresAt = connection.expires_at ? Date.parse(connection.expires_at) : NaN;
  const needsRefresh =
    connection.status === 'expired' ||
    (Number.isFinite(expiresAt) && expiresAt < Date.now() + 5 * 60 * 1000);

  const tryRefresh = async (): Promise<boolean> => {
    if (refreshed) {
      return false;
    }
    refreshed = true;
    try {
      const next = await refreshTokens(platform, { accessToken, refreshToken });
      accessToken = next.accessToken;
      refreshToken = next.refreshToken ?? refreshToken;
      const { error } = await service
        .from('platform_connections')
        .update({
          access_token: await encryptSecret(next.accessToken),
          refresh_token: refreshToken ? await encryptSecret(refreshToken) : null,
          token_type: next.tokenType,
          expires_at: next.expiresAt,
          status: 'active',
        })
        .eq('id', connection.id);
      if (error) {
        throw new Error(error.message);
      }
      return true;
    } catch (error) {
      baseResult.message = `Gagal memperbarui token ${PROVIDER_LABELS[platform]}: ${errorMessage(error)}. Hubungkan ulang akun.`;
      await service
        .from('platform_connections')
        .update({ status: 'error', last_sync_at: new Date().toISOString(), last_sync_status: 'error', last_sync_message: truncate(baseResult.message) })
        .eq('id', connection.id);
      await service.from('sync_logs').insert({
        user_id: connection.user_id,
        platform,
        status: 'error',
        items_checked: 0,
        snapshots_created: 0,
        snapshots_updated: 0,
        message: truncate(baseResult.message),
      });
      return false;
    }
  };

  if (needsRefresh) {
    const ok = await tryRefresh();
    if (!ok) {
      return baseResult;
    }
  }

  // Konten milik pengguna yang punya URL postingan untuk platform ini.
  const { data: contentRows, error: contentError } = await service
    .from('contents')
    .select('id, title, platform, post_url')
    .eq('user_id', connection.user_id)
    .not('post_url', 'is', null)
    .neq('post_url', '');
  if (contentError) {
    baseResult.message = `Gagal membaca konten: ${contentError.message}`;
    await writeLog(service, connection, baseResult);
    return baseResult;
  }

  const targets: Array<{ contentId: string; postId: string }> = [];
  for (const row of contentRows || []) {
    if (contentProvider(String(row.platform)) !== platform) {
      continue;
    }
    const postId = extractPostId(platform, String(row.post_url || ''));
    if (postId) {
      targets.push({ contentId: String(row.id), postId });
    }
  }
  baseResult.itemsChecked = targets.length;

  if (targets.length === 0) {
    baseResult.status = 'success';
    baseResult.message = 'Belum ada konten dengan URL postingan yang cocok untuk platform ini.';
    await writeLog(service, connection, baseResult);
    return baseResult;
  }

  const postIds = targets.map((target) => target.postId);
  let metricsMap: Map<string, RawMetrics>;
  try {
    try {
      metricsMap = await fetchMetrics(platform, accessToken, postIds, connection.platform_user_id);
    } catch (firstError) {
      if (refreshed) {
        throw firstError;
      }
      const ok = await tryRefresh();
      if (!ok) {
        return baseResult;
      }
      metricsMap = await fetchMetrics(platform, accessToken, postIds, connection.platform_user_id);
    }
  } catch (error) {
    baseResult.message = `Gagal mengambil metrik ${PROVIDER_LABELS[platform]}: ${errorMessage(error)}`;
    await writeLog(service, connection, baseResult);
    return baseResult;
  }

  const today = todayInJakarta();
  const nowIso = new Date().toISOString();
  let created = 0;
  let updated = 0;
  let skippedManual = 0;
  let missing = 0;
  const errors: string[] = [];

  for (const target of targets) {
    const raw = metricsMap.get(target.postId);
    if (!raw) {
      missing += 1;
      continue;
    }

    const { data: existing } = await service
      .from('metric_snapshots')
      .select('id, views, likes, comments, source')
      .eq('user_id', connection.user_id)
      .eq('content_id', target.contentId)
      .eq('date', today)
      .maybeSingle();

    if (existing && existing.source !== 'auto') {
      skippedManual += 1;
      continue;
    }

    const { data: latest } = await service
      .from('metric_snapshots')
      .select('views, likes, comments')
      .eq('user_id', connection.user_id)
      .eq('content_id', target.contentId)
      .order('date', { ascending: false })
      .limit(1)
      .maybeSingle();

    const base = existing || latest || { views: 0, likes: 0, comments: 0 };
    const values = pickMetrics(raw, base);

    if (existing) {
      const { error } = await service
        .from('metric_snapshots')
        .update({ ...values, fetched_at: nowIso, source: 'auto' })
        .eq('user_id', connection.user_id)
        .eq('id', existing.id);
      if (error) {
        errors.push(error.message);
      } else {
        updated += 1;
      }
    } else {
      const { error } = await service.from('metric_snapshots').insert({
        user_id: connection.user_id,
        id: `auto-${crypto.randomUUID()}`,
        content_id: target.contentId,
        date: today,
        ...values,
        source: 'auto',
        fetched_at: nowIso,
      });
      if (error) {
        errors.push(error.message);
      } else {
        created += 1;
      }
    }
  }

  const notes: string[] = [
    `${targets.length} konten dengan URL ${PROVIDER_LABELS[platform]} diperiksa`,
    `${created} snapshot baru`,
    `${updated} diperbarui`,
  ];
  if (skippedManual > 0) {
    notes.push(`${skippedManual} dilewati karena sudah ada snapshot manual hari ini`);
  }
  if (missing > 0) {
    notes.push(`${missing} postingan tidak ditemukan/dapat diakses di akun terhubung`);
  }
  if (errors.length > 0) {
    notes.push(`galat simpan: ${errors[0]}`);
  }

  baseResult.snapshotsCreated = created;
  baseResult.snapshotsUpdated = updated;
  baseResult.status =
    missing > 0 || errors.length > 0 || (created + updated === 0 && skippedManual === 0)
      ? 'partial'
      : 'success';
  baseResult.message = `${notes.join(', ')}.`.replace(/^./, (char) => char.toUpperCase());

  await writeLog(service, connection, baseResult);
  return baseResult;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Metode tidak didukung.' }, 405);
  }

  try {
    let body: { platform?: string } = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const requestedPlatform = body.platform ? String(body.platform).toLowerCase() : '';
    if (requestedPlatform && !PROVIDERS.includes(requestedPlatform as Provider)) {
      return jsonResponse({ error: 'Platform tidak dikenal.' }, 400);
    }

    const cronSecret = request.headers.get('x-cron-secret') || '';
    const configuredCronSecret = Deno.env.get('CRON_SECRET') || '';
    const isCron = Boolean(configuredCronSecret) && safeEqual(cronSecret, configuredCronSecret);

    let userId: string | null = null;
    if (!isCron) {
      const { user, error } = await getAuthenticatedUser(request);
      if (!user) {
        return jsonResponse({ error: error || 'Silakan login terlebih dahulu.' }, 401);
      }
      userId = user.id;
    }

    const service = createServiceClient();
    let query = service
      .from('platform_connections')
      .select(
        'id, user_id, platform, platform_user_id, platform_username, access_token, refresh_token, expires_at, status',
      )
      .order('connected_at', { ascending: true })
      .limit(200);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    if (requestedPlatform) {
      query = query.eq('platform', requestedPlatform);
    }

    const { data: connections, error: connectionError } = await query;
    if (connectionError) {
      throw new Error(connectionError.message);
    }
    if (!connections || connections.length === 0) {
      return jsonResponse({
        ok: true,
        results: [],
        message: requestedPlatform
          ? `Belum ada akun ${PROVIDER_LABELS[requestedPlatform as Provider]} yang terhubung.`
          : 'Belum ada akun platform yang terhubung.',
      });
    }

    const results: SyncResult[] = [];
    for (const connection of connections as ConnectionRow[]) {
      try {
        results.push(await syncConnection(service, connection));
      } catch (error) {
        const fallback: SyncResult = {
          platform: connection.platform,
          status: 'error',
          message: truncate(errorMessage(error)),
          itemsChecked: 0,
          snapshotsCreated: 0,
          snapshotsUpdated: 0,
        };
        try {
          await writeLog(service, connection, fallback);
        } catch {
          // abaikan kegagalan logging agar sync akun lain tetap jalan
        }
        results.push(fallback);
      }
    }

    return jsonResponse({ ok: true, results });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, 500);
  }
});
