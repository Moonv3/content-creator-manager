import { sha256Base64Url } from './crypto.ts';

export type Provider = 'youtube' | 'instagram' | 'tiktok';

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scopes: string[];
  tokenType: string | null;
}

export interface ProviderIdentity {
  platformUserId: string | null;
  username: string | null;
}

export interface RawMetrics {
  views: number | null;
  likes: number | null;
  comments: number | null;
}

export interface AuthorizeResult {
  url: string;
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Konfigurasi server belum lengkap: ${name} belum diset.`);
  }
  return value;
}

function graphVersion(): string {
  return Deno.env.get('META_GRAPH_VERSION') || 'v23.0';
}

function expiresAtFrom(seconds: unknown, fallbackMs?: number): string | null {
  const value = Number(seconds);
  if (Number.isFinite(value) && value > 0) {
    return new Date(Date.now() + value * 1000).toISOString();
  }
  if (fallbackMs) {
    return new Date(Date.now() + fallbackMs).toISOString();
  }
  return null;
}

function splitScopes(raw: unknown, fallback: string[]): string[] {
  if (typeof raw === 'string' && raw.trim() !== '') {
    return raw
      .split(/[\s,]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return fallback;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : null;
}

async function readJson(response: Response): Promise<any> {
  let data: any = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const message =
      data?.error?.message ||
      (typeof data?.error === 'string' ? data.error : null) ||
      data?.error_description ||
      data?.message ||
      `Permintaan ke platform gagal (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return data;
}

export function isProviderConfigured(platform: Provider): boolean {
  if (platform === 'youtube') {
    return Boolean(Deno.env.get('YOUTUBE_CLIENT_ID') && Deno.env.get('YOUTUBE_CLIENT_SECRET'));
  }
  if (platform === 'instagram') {
    return Boolean(Deno.env.get('META_APP_ID') && Deno.env.get('META_APP_SECRET'));
  }
  return Boolean(Deno.env.get('TIKTOK_CLIENT_KEY') && Deno.env.get('TIKTOK_CLIENT_SECRET'));
}

export async function buildAuthorizeUrl(
  platform: Provider,
  options: { state: string; redirectUri: string; codeChallenge: string | null },
): Promise<string> {
  const { state, redirectUri, codeChallenge } = options;

  if (platform === 'youtube') {
    const params = new URLSearchParams({
      client_id: requireEnv('YOUTUBE_CLIENT_ID'),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.readonly',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    if (codeChallenge) {
      params.set('code_challenge', codeChallenge);
      params.set('code_challenge_method', 'S256');
    }
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  if (platform === 'instagram') {
    const params = new URLSearchParams({
      client_id: requireEnv('META_APP_ID'),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope:
        'instagram_basic,instagram_manage_insights,pages_show_list,pages_read_engagement,business_management',
      state,
    });
    return `https://www.facebook.com/${graphVersion()}/dialog/oauth?${params.toString()}`;
  }

  const params = new URLSearchParams({
    client_key: requireEnv('TIKTOK_CLIENT_KEY'),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'user.info.basic,video.list',
    state,
  });
  if (codeChallenge) {
    params.set('code_challenge', codeChallenge);
    params.set('code_challenge_method', 'S256');
  }
  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

export async function pkceChallengeFor(verifier: string): Promise<string> {
  return sha256Base64Url(verifier);
}

// ------------------------------------------------------------------ identity

async function fetchYouTubeIdentity(accessToken: string): Promise<ProviderIdentity> {
  const response = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const data = await readJson(response);
  const channel = Array.isArray(data?.items) ? data.items[0] : null;
  return {
    platformUserId: channel?.id ? String(channel.id) : null,
    username: channel?.snippet?.title ? String(channel.snippet.title) : null,
  };
}

async function fetchTikTokIdentity(accessToken: string): Promise<ProviderIdentity> {
  const response = await fetch(
    'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const data = await readJson(response);
  const user = data?.data?.user || {};
  return {
    platformUserId: user.open_id ? String(user.open_id) : null,
    username: user.username ? String(user.username) : user.display_name ? String(user.display_name) : null,
  };
}

async function resolveInstagramAccount(
  userAccessToken: string,
): Promise<{ identity: ProviderIdentity; pageAccessToken: string }> {
  const params = new URLSearchParams({
    fields: 'id,name,access_token,instagram_business_account{id,username}',
    limit: '100',
    access_token: userAccessToken,
  });
  const response = await fetch(
    `https://graph.facebook.com/${graphVersion()}/me/accounts?${params.toString()}`,
  );
  const data = await readJson(response);
  const pages = Array.isArray(data?.data) ? data.data : [];
  const page = pages.find((entry: any) => entry?.instagram_business_account?.id);
  if (!page) {
    throw new Error(
      'Akun Instagram Business/Creator yang terhubung ke Facebook Page tidak ditemukan. Hubungkan IG ke Page lalu coba lagi.',
    );
  }
  return {
    identity: {
      platformUserId: String(page.instagram_business_account.id),
      username: page.instagram_business_account.username
        ? String(page.instagram_business_account.username)
        : page.name
          ? String(page.name)
          : null,
    },
    pageAccessToken: page.access_token ? String(page.access_token) : userAccessToken,
  };
}

// ------------------------------------------------------------------ exchange

export async function exchangeCode(
  platform: Provider,
  options: { code: string; redirectUri: string; codeVerifier: string | null },
): Promise<{ tokens: OAuthTokens; identity: ProviderIdentity }> {
  const { code, redirectUri, codeVerifier } = options;

  if (platform === 'youtube') {
    const body = new URLSearchParams({
      code,
      client_id: requireEnv('YOUTUBE_CLIENT_ID'),
      client_secret: requireEnv('YOUTUBE_CLIENT_SECRET'),
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    if (codeVerifier) {
      body.set('code_verifier', codeVerifier);
    }
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await readJson(response);
    const tokens: OAuthTokens = {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : null,
      expiresAt: expiresAtFrom(data.expires_in),
      scopes: splitScopes(data.scope, ['https://www.googleapis.com/auth/youtube.readonly']),
      tokenType: data.token_type ? String(data.token_type) : 'Bearer',
    };
    const identity = await fetchYouTubeIdentity(tokens.accessToken);
    return { tokens, identity };
  }

  if (platform === 'tiktok') {
    const body = new URLSearchParams({
      client_key: requireEnv('TIKTOK_CLIENT_KEY'),
      client_secret: requireEnv('TIKTOK_CLIENT_SECRET'),
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    });
    if (codeVerifier) {
      body.set('code_verifier', codeVerifier);
    }
    const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await readJson(response);
    const tokens: OAuthTokens = {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : null,
      expiresAt: expiresAtFrom(data.expires_in),
      scopes: splitScopes(data.scope, ['user.info.basic', 'video.list']),
      tokenType: data.token_type ? String(data.token_type) : 'Bearer',
    };
    const identity = await fetchTikTokIdentity(tokens.accessToken);
    if (!identity.platformUserId && data.open_id) {
      identity.platformUserId = String(data.open_id);
    }
    return { tokens, identity };
  }

  // Instagram Graph API: short-lived code -> long-lived user token -> page token.
  const clientId = requireEnv('META_APP_ID');
  const clientSecret = requireEnv('META_APP_SECRET');
  const shortParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code,
  });
  const shortResponse = await fetch(
    `https://graph.facebook.com/${graphVersion()}/oauth/access_token?${shortParams.toString()}`,
  );
  const shortData = await readJson(shortResponse);

  const longParams = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: clientId,
    client_secret: clientSecret,
    fb_exchange_token: String(shortData.access_token),
  });
  const longResponse = await fetch(
    `https://graph.facebook.com/${graphVersion()}/oauth/access_token?${longParams.toString()}`,
  );
  const longData = await readJson(longResponse);
  const longUserToken = String(longData.access_token);
  const { identity, pageAccessToken } = await resolveInstagramAccount(longUserToken);

  return {
    tokens: {
      accessToken: pageAccessToken,
      // Simpan long-lived user token untuk refresh page token berikutnya.
      refreshToken: longUserToken,
      expiresAt: expiresAtFrom(longData.expires_in, 60 * 24 * 60 * 60 * 1000),
      scopes: [
        'instagram_basic',
        'instagram_manage_insights',
        'pages_show_list',
        'pages_read_engagement',
        'business_management',
      ],
      tokenType: 'Bearer',
    },
    identity,
  };
}

// ------------------------------------------------------------------- refresh

export async function refreshTokens(
  platform: Provider,
  current: { accessToken: string; refreshToken: string | null },
): Promise<OAuthTokens> {
  if (platform === 'youtube') {
    if (!current.refreshToken) {
      throw new Error('Refresh token YouTube tidak tersedia. Hubungkan ulang akun.');
    }
    const body = new URLSearchParams({
      client_id: requireEnv('YOUTUBE_CLIENT_ID'),
      client_secret: requireEnv('YOUTUBE_CLIENT_SECRET'),
      refresh_token: current.refreshToken,
      grant_type: 'refresh_token',
    });
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await readJson(response);
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : current.refreshToken,
      expiresAt: expiresAtFrom(data.expires_in),
      scopes: splitScopes(data.scope, ['https://www.googleapis.com/auth/youtube.readonly']),
      tokenType: data.token_type ? String(data.token_type) : 'Bearer',
    };
  }

  if (platform === 'tiktok') {
    if (!current.refreshToken) {
      throw new Error('Refresh token TikTok tidak tersedia. Hubungkan ulang akun.');
    }
    const body = new URLSearchParams({
      client_key: requireEnv('TIKTOK_CLIENT_KEY'),
      client_secret: requireEnv('TIKTOK_CLIENT_SECRET'),
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken,
    });
    const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await readJson(response);
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : current.refreshToken,
      expiresAt: expiresAtFrom(data.expires_in),
      scopes: splitScopes(data.scope, ['user.info.basic', 'video.list']),
      tokenType: data.token_type ? String(data.token_type) : 'Bearer',
    };
  }

  // Instagram: segarkan long-lived user token lalu ambil page token baru.
  const userToken = current.refreshToken || current.accessToken;
  const params = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: requireEnv('META_APP_ID'),
    client_secret: requireEnv('META_APP_SECRET'),
    fb_exchange_token: userToken,
  });
  const response = await fetch(
    `https://graph.facebook.com/${graphVersion()}/oauth/access_token?${params.toString()}`,
  );
  const data = await readJson(response);
  const longUserToken = String(data.access_token);
  const { pageAccessToken } = await resolveInstagramAccount(longUserToken);
  return {
    accessToken: pageAccessToken,
    refreshToken: longUserToken,
    expiresAt: expiresAtFrom(data.expires_in, 60 * 24 * 60 * 60 * 1000),
    scopes: [
      'instagram_basic',
      'instagram_manage_insights',
      'pages_show_list',
      'pages_read_engagement',
      'business_management',
    ],
    tokenType: 'Bearer',
  };
}

// ------------------------------------------------------------------- metrics

function shortcodeFromPermalink(permalink: unknown): string | null {
  if (typeof permalink !== 'string') {
    return null;
  }
  const match = /\/(?:p|reel|reels|tv)\/([^/?#]+)/.exec(permalink);
  return match ? match[1] : null;
}

function extractInsightValue(payload: any, metricName: string): number | null {
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const entry = list.find((item: any) => item?.name === metricName) || list[0];
  if (!entry) {
    return null;
  }
  if (Array.isArray(entry.values) && entry.values.length > 0) {
    const last = entry.values[entry.values.length - 1];
    return toNumberOrNull(last?.value);
  }
  if (entry.total_value && typeof entry.total_value === 'object') {
    return toNumberOrNull(entry.total_value.value);
  }
  return null;
}

async function fetchYouTubeMetrics(
  accessToken: string,
  ids: string[],
): Promise<Map<string, RawMetrics>> {
  const result = new Map<string, RawMetrics>();
  for (let start = 0; start < ids.length; start += 50) {
    const chunk = ids.slice(start, start + 50);
    const params = new URLSearchParams({
      part: 'statistics',
      id: chunk.join(','),
    });
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const data = await readJson(response);
    for (const item of Array.isArray(data?.items) ? data.items : []) {
      const stats = item?.statistics || {};
      result.set(String(item.id), {
        views: toNumberOrNull(stats.viewCount),
        likes: toNumberOrNull(stats.likeCount),
        comments: toNumberOrNull(stats.commentCount),
      });
    }
  }
  return result;
}

async function fetchTikTokMetrics(
  accessToken: string,
  ids: string[],
): Promise<Map<string, RawMetrics>> {
  const wanted = new Set(ids);
  const result = new Map<string, RawMetrics>();
  let cursor: number | undefined;
  for (let page = 0; page < 10; page += 1) {
    const body: Record<string, unknown> = { max_count: 100 };
    if (cursor) {
      body.cursor = cursor;
    }
    const response = await fetch(
      'https://open.tiktokapis.com/v2/video/list/?fields=id,like_count,comment_count,view_count,share_count',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    );
    const data = await readJson(response);
    const errorCode = data?.error?.code;
    if (errorCode && errorCode !== 'ok') {
      throw new Error(data?.error?.message || 'TikTok menolak permintaan daftar video.');
    }
    const videos = Array.isArray(data?.data?.videos) ? data.data.videos : [];
    for (const video of videos) {
      const id = String(video.id);
      if (wanted.has(id)) {
        result.set(id, {
          views: toNumberOrNull(video.view_count),
          likes: toNumberOrNull(video.like_count),
          comments: toNumberOrNull(video.comment_count),
        });
      }
    }
    const hasMore = Boolean(data?.data?.has_more);
    cursor = data?.data?.cursor ? Number(data.data.cursor) : undefined;
    if (!hasMore || !cursor || result.size >= wanted.size) {
      break;
    }
  }
  return result;
}

async function fetchInstagramMetrics(
  accessToken: string,
  accountId: string | null,
  shortcodes: string[],
): Promise<Map<string, RawMetrics>> {
  if (!accountId) {
    throw new Error('ID akun Instagram belum tersimpan. Hubungkan ulang akun Instagram.');
  }
  const wanted = new Set(shortcodes);
  const mediaByShortcode = new Map<string, any>();
  let after: string | null = null;

  for (let page = 0; page < 5; page += 1) {
    const params = new URLSearchParams({
      fields: 'id,permalink,media_type,like_count,comments_count,timestamp',
      limit: '100',
      access_token: accessToken,
    });
    if (after) {
      params.set('after', after);
    }
    const response = await fetch(
      `https://graph.facebook.com/${graphVersion()}/${encodeURIComponent(accountId)}/media?${params.toString()}`,
    );
    const data = await readJson(response);
    const media = Array.isArray(data?.data) ? data.data : [];
    for (const item of media) {
      const shortcode = shortcodeFromPermalink(item.permalink);
      if (shortcode && wanted.has(shortcode)) {
        mediaByShortcode.set(shortcode, item);
      }
    }
    const nextAfter = data?.paging?.cursors?.after;
    const hasNext = Boolean(data?.paging?.next);
    if (!hasNext || !nextAfter || mediaByShortcode.size >= wanted.size) {
      break;
    }
    after = nextAfter;
  }

  const result = new Map<string, RawMetrics>();
  for (const shortcode of shortcodes) {
    const media = mediaByShortcode.get(shortcode);
    if (!media) {
      continue;
    }
    let views: number | null = null;
    try {
      const insightParams = new URLSearchParams({
        metric: 'views',
        access_token: accessToken,
      });
      const insightResponse = await fetch(
        `https://graph.facebook.com/${graphVersion()}/${encodeURIComponent(media.id)}/insights?${insightParams.toString()}`,
      );
      if (insightResponse.ok) {
        const insightData = await insightResponse.json();
        views = extractInsightValue(insightData, 'views');
      }
    } catch {
      views = null;
    }
    result.set(shortcode, {
      views,
      likes: toNumberOrNull(media.like_count),
      comments: toNumberOrNull(media.comments_count),
    });
  }
  return result;
}

export async function fetchMetrics(
  platform: Provider,
  accessToken: string,
  ids: string[],
  accountId: string | null = null,
): Promise<Map<string, RawMetrics>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) {
    return new Map();
  }
  if (platform === 'youtube') {
    return fetchYouTubeMetrics(accessToken, unique);
  }
  if (platform === 'tiktok') {
    return fetchTikTokMetrics(accessToken, unique);
  }
  return fetchInstagramMetrics(accessToken, accountId, unique);
}
