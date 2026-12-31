import { normalizeItem } from './storage.js';

export const DEFAULT_CLOUD_PREFERENCES = Object.freeze({
  view: 'focus',
  sfx: false,
  motion: false,
});

const VIEW_MODES = ['focus', 'galeri', 'tabel', 'papan'];
const SYNC_PROVIDERS = ['youtube', 'instagram', 'tiktok'];

function normalizeView(value) {
  if (value === 'list') return 'focus';
  if (value === 'board') return 'papan';
  return VIEW_MODES.includes(value) ? value : 'focus';
}

function errorText(error, fallback = 'Permintaan ke server gagal.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error.message === 'string' && error.message) return error.message;
  return fallback;
}

export async function describeFunctionError(error) {
  if (!error) {
    return 'Permintaan ke server gagal.';
  }
  try {
    const response = error.context;
    if (response && typeof response.json === 'function') {
      const body = await response.clone().json();
      if (body && typeof body.error === 'string' && body.error) {
        return body.error;
      }
      if (body && typeof body.message === 'string' && body.message) {
        return body.message;
      }
    }
  } catch {
    // pakai pesan default di bawah
  }
  return errorText(error, 'Fungsi server gagal dijalankan.');
}

/* ----------------------------------------------------------- mapping rows */

export function snapshotRowToItem(row) {
  return {
    id: row.id,
    date: row.date,
    views: Number(row.views) || 0,
    likes: Number(row.likes) || 0,
    comments: Number(row.comments) || 0,
    source: ['manual', 'import', 'auto'].includes(row.source) ? row.source : 'manual',
    fetchedAt: row.fetched_at ?? null,
  };
}

export function rowToItem(row, snapshots = []) {
  return normalizeItem({
    id: row.id,
    title: row.title,
    platform: row.platform,
    format: row.format,
    status: row.status,
    targetDate: row.target_date || '',
    hook: row.hook || '',
    audience: row.audience || '',
    notes: row.notes || '',
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    createdAt: row.created_at,
    archivedAt: row.archived_at ?? null,
    metricSnapshots: snapshots,
    evaluation: row.evaluation || '',
    revenue: Number(row.revenue) || 0,
    revenueNote: row.revenue_note || '',
    postUrl: row.post_url || '',
  });
}

export function itemToRow(userId, item) {
  const postUrl = typeof item.postUrl === 'string' ? item.postUrl.trim() : '';
  return {
    user_id: userId,
    id: item.id,
    title: item.title,
    platform: item.platform,
    format: item.format,
    status: item.status,
    target_date: item.targetDate ? item.targetDate : null,
    hook: item.hook || '',
    audience: item.audience || '',
    notes: item.notes || '',
    checklist: Array.isArray(item.checklist) ? item.checklist : [],
    created_at: item.createdAt,
    archived_at: item.archivedAt ?? null,
    evaluation: item.evaluation || '',
    revenue: Number.isInteger(item.revenue) ? item.revenue : 0,
    revenue_note: item.revenueNote || '',
    post_url: postUrl === '' ? null : postUrl,
  };
}

export function snapshotToRow(userId, contentId, snapshot) {
  return {
    user_id: userId,
    id: snapshot.id,
    content_id: contentId,
    date: snapshot.date,
    views: Number(snapshot.views) || 0,
    likes: Number(snapshot.likes) || 0,
    comments: Number(snapshot.comments) || 0,
    source: ['manual', 'import', 'auto'].includes(snapshot.source) ? snapshot.source : 'manual',
    fetched_at: snapshot.fetchedAt ?? null,
  };
}

/* ----------------------------------------------------------- fetch data */

export async function fetchItems(client, userId) {
  const [contentsResult, snapshotsResult] = await Promise.all([
    client
      .from('contents')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    client
      .from('metric_snapshots')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: true }),
  ]);

  if (contentsResult.error) {
    throw new Error(errorText(contentsResult.error, 'Gagal memuat konten dari cloud.'));
  }
  if (snapshotsResult.error) {
    throw new Error(errorText(snapshotsResult.error, 'Gagal memuat snapshot metrik.'));
  }

  const byContent = new Map();
  for (const row of snapshotsResult.data || []) {
    const list = byContent.get(row.content_id) || [];
    list.push(snapshotRowToItem(row));
    byContent.set(row.content_id, list);
  }

  return (contentsResult.data || []).map((row) =>
    rowToItem(
      row,
      (byContent.get(row.id) || []).slice().sort((a, b) => a.date.localeCompare(b.date)),
    ),
  );
}

export async function fetchPreferences(client, userId) {
  const { data, error } = await client
    .from('user_preferences')
    .select('view, sfx, motion')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(errorText(error, 'Gagal memuat preferensi dari cloud.'));
  }
  if (!data) {
    return { ...DEFAULT_CLOUD_PREFERENCES };
  }
  return {
    view: normalizeView(data.view),
    sfx: data.sfx === true,
    motion: data.motion === true,
  };
}

export async function savePreferences(client, userId, prefs) {
  const row = {
    user_id: userId,
    view: normalizeView(prefs.view),
    sfx: prefs.sfx === true,
    motion: prefs.motion === true,
  };
  const { error } = await client
    .from('user_preferences')
    .upsert(row, { onConflict: 'user_id' });
  if (error) {
    throw new Error(errorText(error, 'Gagal menyimpan preferensi ke cloud.'));
  }
}

export async function fetchConnections(client) {
  const { data, error } = await client.rpc('list_platform_connections');
  if (error) {
    throw new Error(errorText(error, 'Gagal memuat koneksi platform.'));
  }
  return Array.isArray(data) ? data : [];
}

export async function disconnectPlatform(client, platform) {
  if (!SYNC_PROVIDERS.includes(platform)) {
    throw new Error('Platform tidak dikenal.');
  }
  const { data, error } = await client.rpc('disconnect_platform', { p_platform: platform });
  if (error) {
    throw new Error(errorText(error, 'Gagal memutuskan koneksi platform.'));
  }
  return data === true;
}

export async function fetchSyncLogs(client, userId, limit = 12) {
  const { data, error } = await client
    .from('sync_logs')
    .select('id, platform, status, items_checked, snapshots_created, snapshots_updated, message, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    throw new Error(errorText(error, 'Gagal memuat riwayat sinkronisasi.'));
  }
  return data || [];
}

/* ----------------------------------------------------------- mutations */

/**
 * Menyimpan selisih prevItems -> nextItems ke Supabase (upsert konten berubah,
 * hapus konten yang hilang, lalu rekonsiliasi snapshot per konten).
 * Item dengan id sama dianggap satu entitas milik pengguna.
 */
export async function saveItemsDiff(client, userId, prevItems, nextItems) {
  const prevById = new Map(prevItems.map((item) => [item.id, item]));
  const nextById = new Map(nextItems.map((item) => [item.id, item]));

  const deletedIds = Array.from(prevById.keys()).filter((id) => !nextById.has(id));
  if (deletedIds.length > 0) {
    const { error } = await client
      .from('contents')
      .delete()
      .eq('user_id', userId)
      .in('id', deletedIds);
    if (error) {
      throw new Error(errorText(error, 'Gagal menghapus konten di cloud.'));
    }
  }

  const changedItems = nextItems.filter((item) => {
    const previous = prevById.get(item.id);
    return !previous || JSON.stringify(previous) !== JSON.stringify(item);
  });

  if (changedItems.length === 0) {
    return;
  }

  // 1) Upsert konten (snapshot belum bisa di-insert sebelum konten ada).
  const contentRows = changedItems.map((item) => itemToRow(userId, item));
  const { error: contentError } = await client
    .from('contents')
    .upsert(contentRows, { onConflict: 'user_id,id' });
  if (contentError) {
    throw new Error(errorText(contentError, 'Gagal menyimpan konten ke cloud.'));
  }

  // 2) Rekonsiliasi snapshot untuk konten yang berubah.
  const snapshotRows = [];
  const removals = [];

  for (const item of changedItems) {
    const previousSnapshots = Array.isArray(prevById.get(item.id)?.metricSnapshots)
      ? prevById.get(item.id).metricSnapshots
      : [];
    const previousMap = new Map(previousSnapshots.map((snapshot) => [snapshot.id, snapshot]));
    const nextSnapshots = Array.isArray(item.metricSnapshots) ? item.metricSnapshots : [];

    for (const snapshot of nextSnapshots) {
      const previous = previousMap.get(snapshot.id);
      if (!previous || JSON.stringify(previous) !== JSON.stringify(snapshot)) {
        snapshotRows.push(snapshotToRow(userId, item.id, snapshot));
      }
    }

    const nextIds = new Set(nextSnapshots.map((snapshot) => snapshot.id));
    for (const snapshotId of previousMap.keys()) {
      if (!nextIds.has(snapshotId)) {
        removals.push({ contentId: item.id, snapshotId });
      }
    }
  }

  // Kursi unik (user_id, content_id, date): hapus snapshot yang dibuang dulu
  // sebelum upsert agar penggantian tanggal yang sama tidak bentrok.
  for (const removal of removals) {
    const { error } = await client
      .from('metric_snapshots')
      .delete()
      .eq('user_id', userId)
      .eq('content_id', removal.contentId)
      .eq('id', removal.snapshotId);
    if (error) {
      throw new Error(errorText(error, 'Gagal menghapus snapshot metrik di cloud.'));
    }
  }

  if (snapshotRows.length > 0) {
    const { error: snapshotError } = await client
      .from('metric_snapshots')
      .upsert(snapshotRows, { onConflict: 'user_id,id' });
    if (snapshotError) {
      throw new Error(errorText(snapshotError, 'Gagal menyimpan snapshot metrik ke cloud.'));
    }
  }
}

/* ------------------------------------------------------- edge functions */

export async function startPlatformOAuth(client, platform) {
  if (!SYNC_PROVIDERS.includes(platform)) {
    throw new Error('Platform tidak dikenal.');
  }
  const { data, error } = await client.functions.invoke('oauth-start', {
    body: { platform },
  });
  if (error) {
    throw new Error(await describeFunctionError(error));
  }
  if (!data || typeof data.url !== 'string') {
    throw new Error('Server tidak mengembalikan URL OAuth.');
  }
  return data.url;
}

export async function requestMetricSync(client, platform = null) {
  const body = platform ? { platform } : {};
  const { data, error } = await client.functions.invoke('sync-metrics', { body });
  if (error) {
    throw new Error(await describeFunctionError(error));
  }
  return data || { ok: true, results: [] };
}
