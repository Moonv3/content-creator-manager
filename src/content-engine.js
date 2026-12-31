import {
  ACTIVE_STATUSES,
  STATUSES,
  isValidDateString,
  isValidIsoTimestamp,
} from './validator.js';

export const ARCHIVE_SUGGEST_AFTER_DAYS = 30;

/**
 * Konten dianggap terarsip bila memiliki archivedAt berupa timestamp ISO.
 * Field null/undefined berarti konten masih aktif di Studio.
 */
export function isArchivedItem(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof item.archivedAt === 'string' &&
    item.archivedAt.trim() !== ''
  );
}

/**
 * Memisahkan konten aktif (Studio) dan konten arsip tanpa memutasi array asli.
 *
 * @returns {{ active: object[], archived: object[] }}
 */
export function splitItemsByArchive(items) {
  const active = [];
  const archived = [];

  if (!Array.isArray(items)) {
    return { active, archived };
  }

  for (const item of items) {
    if (isArchivedItem(item)) {
      archived.push(item);
    } else {
      active.push(item);
    }
  }

  return { active, archived };
}

/**
 * Menghitung progres checklist produksi.
 * Checklist kosong atau bukan array menghasilkan 0/0 (0%) tanpa NaN.
 *
 * @returns {{ doneCount: number, totalCount: number, percent: number }}
 */
export function getProgress(checklist) {
  const list = Array.isArray(checklist) ? checklist : [];
  const totalCount = list.length;
  const doneCount = list.reduce(
    (count, entry) =>
      count + (entry !== null && typeof entry === 'object' && entry.isDone === true ? 1 : 0),
    0,
  );
  const percent =
    totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  return { doneCount, totalCount, percent };
}

/**
 * Memetakan tanggal yang mengalami penumpukan jadwal ke jumlah konten aktif.
 * Hanya status scripting/production/ready dengan targetDate valid yang dihitung.
 * Tanggal dengan kurang dari 2 konten aktif tidak dimasukkan.
 *
 * @returns {Record<string, number>}
 */
export function getClashMap(items) {
  const map = {};

  if (!Array.isArray(items)) {
    return map;
  }

  const counts = new Map();

  for (const item of items) {
    if (
      item === null ||
      typeof item !== 'object' ||
      isArchivedItem(item) ||
      !ACTIVE_STATUSES.includes(item.status) ||
      !isValidDateString(item.targetDate)
    ) {
      continue;
    }

    counts.set(item.targetDate, (counts.get(item.targetDate) || 0) + 1);
  }

  for (const [date, count] of counts) {
    if (count >= 2) {
      map[date] = count;
    }
  }

  return map;
}

/**
 * Menandai apakah satu item termasuk jadwal padat berdasarkan clashMap.
 */
export function isClashing(item, clashMap) {
  if (
    item === null ||
    typeof item !== 'object' ||
    isArchivedItem(item) ||
    !ACTIVE_STATUSES.includes(item.status) ||
    !isValidDateString(item.targetDate) ||
    clashMap === null ||
    typeof clashMap !== 'object'
  ) {
    return false;
  }

  if (!Object.prototype.hasOwnProperty.call(clashMap, item.targetDate)) {
    return false;
  }

  return Number(clashMap[item.targetDate]) >= 2;
}

function normalizeFilterValue(value) {
  if (value === undefined || value === null) {
    return '';
  }

  const text = String(value).trim();
  return text.toLowerCase() === 'all' ? '' : text;
}

/**
 * Memfilter item tanpa memutasi array asli.
 * Filter gabungan bersifat AND; search mencakup title, hook, dan notes.
 * clashOnly selalu dihitung dari seluruh items, bukan hasil filter lain.
 */
export function filterItems(items, filters = {}) {
  if (!Array.isArray(items)) {
    return [];
  }

  const activeFilters =
    filters !== null && typeof filters === 'object' ? filters : {};

  const status = normalizeFilterValue(activeFilters.status);
  const platform = normalizeFilterValue(activeFilters.platform);
  const format = normalizeFilterValue(activeFilters.format);
  const keyword =
    typeof activeFilters.search === 'string'
      ? activeFilters.search.trim().toLowerCase()
      : '';
  const clashOnly = activeFilters.clashOnly === true;
  const clashMap = clashOnly ? getClashMap(items) : null;

  return items.filter((item) => {
    const entry =
      item !== null && typeof item === 'object' ? item : {};

    if (status && entry.status !== status) {
      return false;
    }

    if (platform && entry.platform !== platform) {
      return false;
    }

    if (format && entry.format !== format) {
      return false;
    }

    if (clashOnly && !isClashing(entry, clashMap)) {
      return false;
    }

    if (keyword) {
      const matches = ['title', 'hook', 'notes'].some(
        (field) =>
          typeof entry[field] === 'string' &&
          entry[field].toLowerCase().includes(keyword),
      );

      if (!matches) {
        return false;
      }
    }

    return true;
  });
}

function parseCreatedAt(item) {
  if (
    item === null ||
    typeof item !== 'object' ||
    typeof item.createdAt !== 'string'
  ) {
    return Number.NaN;
  }

  const time = Date.parse(item.createdAt);
  return Number.isFinite(time) ? time : Number.NaN;
}

/**
 * Mengurutkan salinan array item:
 * - item dengan targetDate valid lebih dulu, kronologis menaik
 *   (tanggal sama: createdAt menaik);
 * - item tanpa targetDate valid di akhir, createdAt menurun (terbaru dulu);
 * - createdAt tidak valid diletakkan terakhir di kelompoknya;
 * - urutan asli dipertahankan jika masih seri.
 */
export function sortItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  const decorated = items.map((item, index) => {
    const entry = item !== null && typeof item === 'object' ? item : {};
    const hasDate = isValidDateString(entry.targetDate);

    return {
      item,
      index,
      hasDate,
      targetDate: hasDate ? entry.targetDate : '',
      time: parseCreatedAt(item),
    };
  });

  decorated.sort((a, b) => {
    if (a.hasDate !== b.hasDate) {
      return a.hasDate ? -1 : 1;
    }

    if (a.hasDate && a.targetDate !== b.targetDate) {
      return a.targetDate < b.targetDate ? -1 : 1;
    }

    const aHasTime = Number.isFinite(a.time);
    const bHasTime = Number.isFinite(b.time);

    if (aHasTime !== bHasTime) {
      return aHasTime ? -1 : 1;
    }

    if (aHasTime && a.time !== b.time) {
      const diff = a.time - b.time;
      return a.hasDate ? diff : -diff;
    }

    return a.index - b.index;
  });

  return decorated.map((entry) => entry.item);
}

/**
 * Kombinasi filter lalu sortir. Clash tetap dihitung dari dataset penuh.
 */
export function getFilteredItems(items, filters = {}) {
  return sortItems(filterItems(items, filters));
}

/**
 * Ringkasan studio: jumlah konten aktif per status dan jumlah tanggal padat.
 * Konten arsip tidak dihitung ke ringkasan maupun deteksi bentrok.
 *
 * @returns {{ statusCounts: Record<string, number>, clashDateCount: number, activeCount: number, archivedCount: number }}
 */
export function getStudioSummary(items) {
  const list = Array.isArray(items) ? items : [];
  const { active, archived } = splitItemsByArchive(list);
  const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  let activeCount = 0;

  for (const item of active) {
    if (
      item !== null &&
      typeof item === 'object' &&
      Object.prototype.hasOwnProperty.call(statusCounts, item.status)
    ) {
      statusCounts[item.status] += 1;
      activeCount += 1;
    }
  }

  return {
    statusCounts,
    clashDateCount: Object.keys(getClashMap(active)).length,
    activeCount,
    archivedCount: archived.length,
  };
}

function parseArchivedAt(item) {
  if (
    item === null ||
    typeof item !== 'object' ||
    typeof item.archivedAt !== 'string'
  ) {
    return Number.NaN;
  }

  const time = Date.parse(item.archivedAt);
  return Number.isFinite(time) ? time : Number.NaN;
}

/**
 * Mengurutkan konten arsip: archivedAt terbaru lebih dulu, lalu createdAt
 * terbaru, lalu urutan asli. Array asli tidak dimutasi.
 */
export function sortArchivedItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  const decorated = items.map((item, index) => ({
    item,
    index,
    archivedTime: parseArchivedAt(item),
    createdTime: parseCreatedAt(item),
  }));

  decorated.sort((a, b) => {
    if (Number.isFinite(a.archivedTime) && Number.isFinite(b.archivedTime) && a.archivedTime !== b.archivedTime) {
      return b.archivedTime - a.archivedTime;
    }

    if (Number.isFinite(a.archivedTime) !== Number.isFinite(b.archivedTime)) {
      return Number.isFinite(a.archivedTime) ? -1 : 1;
    }

    if (Number.isFinite(a.createdTime) && Number.isFinite(b.createdTime) && a.createdTime !== b.createdTime) {
      return b.createdTime - a.createdTime;
    }

    return a.index - b.index;
  });

  return decorated.map((entry) => entry.item);
}

/**
 * Filter arsip (pencarian, platform, format) lalu urutkan terbaru diarsipkan.
 * Filter status dan clash tidak dipakai di arsip.
 */
export function getFilteredArchiveItems(items, filters = {}) {
  const { archived } = splitItemsByArchive(items);
  const activeFilters =
    filters !== null && typeof filters === 'object' ? filters : {};

  const filtered = filterItems(archived, {
    search: activeFilters.search,
    platform: activeFilters.platform,
    format: activeFilters.format,
  });

  return sortArchivedItems(filtered);
}

/**
 * Menghitung selisih hari kalender lokal dari targetDate sampai `now`.
 * Mengembalikan null bila tanggal tidak valid.
 */
export function getDaysSinceTargetDate(item, now = new Date()) {
  if (
    item === null ||
    typeof item !== 'object' ||
    !isValidDateString(item.targetDate)
  ) {
    return null;
  }

  const [year, month, day] = item.targetDate.split('-').map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  const base = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayUtc = Date.UTC(base.getFullYear(), base.getMonth(), base.getDate());

  return Math.floor((todayUtc - targetUtc) / 86400000);
}

/**
 * Konten Published aktif disarankan masuk arsip bila sudah tayang >= 30 hari.
 * Saran hanya muncul untuk konten yang belum diarsipkan dan punya tanggal valid.
 */
export function shouldSuggestArchive(item, now = new Date()) {
  if (
    item === null ||
    typeof item !== 'object' ||
    isArchivedItem(item) ||
    item.status !== 'published'
  ) {
    return false;
  }

  const days = getDaysSinceTargetDate(item, now);
  return days !== null && days >= ARCHIVE_SUGGEST_AFTER_DAYS;
}

/**
 * Apakah archivedAt berupa timestamp ISO valid (dipakai untuk data arsip).
 */
export function hasValidArchivedAt(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    isValidIsoTimestamp(item.archivedAt)
  );
}

/* ------------------------------------------------ tracker & evaluasi (v0.4) */

const metricNumberFormatter = new Intl.NumberFormat('id-ID');
const rupiahFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const rateFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

function toFiniteCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function getSnapshotList(item) {
  if (item === null || typeof item !== 'object' || !Array.isArray(item.metricSnapshots)) {
    return [];
  }

  return item.metricSnapshots.filter(
    (snapshot) =>
      snapshot !== null &&
      typeof snapshot === 'object' &&
      typeof snapshot.date === 'string',
  );
}

/**
 * Snapshot metrik diurutkan naik berdasarkan tanggal (tidak memutasi aslinya).
 * Bila tanggal sama, urutan asli dipertahankan.
 */
export function getSortedSnapshots(item) {
  return [...getSnapshotList(item)].sort((a, b) =>
    a.date === b.date ? 0 : a.date < b.date ? -1 : 1,
  );
}

/**
 * Snapshot terbaru (tanggal paling akhir) atau null bila belum ada.
 */
export function getLatestSnapshot(item) {
  const sorted = getSortedSnapshots(item);
  return sorted.length > 0 ? sorted[sorted.length - 1] : null;
}

/**
 * Snapshot sebelum yang terbaru, atau null bila snapshot kurang dari dua.
 */
export function getPreviousSnapshot(item) {
  const sorted = getSortedSnapshots(item);
  return sorted.length > 1 ? sorted[sorted.length - 2] : null;
}

/**
 * Selisih metrik snapshot terbaru terhadap snapshot sebelumnya.
 * Null bila snapshot belum ada atau baru satu (belum ada pembanding).
 *
 * @returns {{ views: number, likes: number, comments: number } | null}
 */
export function getMetricDelta(item) {
  const latest = getLatestSnapshot(item);
  const previous = getPreviousSnapshot(item);

  if (!latest || !previous) {
    return null;
  }

  return {
    views: toFiniteCount(latest.views) - toFiniteCount(previous.views),
    likes: toFiniteCount(latest.likes) - toFiniteCount(previous.likes),
    comments: toFiniteCount(latest.comments) - toFiniteCount(previous.comments),
  };
}

/**
 * Tingkat interaksi = (likes + komentar) / views × 100, dibulatkan 1 desimal.
 * Views 0 atau snapshot tidak ada menghasilkan 0 tanpa NaN.
 */
export function getEngagementRate(snapshot) {
  if (snapshot === null || typeof snapshot !== 'object') {
    return 0;
  }

  const views = toFiniteCount(snapshot.views);
  if (views === 0) {
    return 0;
  }

  const interactions = toFiniteCount(snapshot.likes) + toFiniteCount(snapshot.comments);
  return Math.round((interactions / views) * 1000) / 10;
}

/**
 * Rincian tracker satu item: snapshot terbaru/sebelumnya, delta, tingkat
 * interaksi, pendapatan, dan jumlah snapshot.
 */
export function getItemMetricSummary(item) {
  const latest = getLatestSnapshot(item);
  const revenue =
    item !== null && typeof item === 'object' ? toFiniteCount(item.revenue) : 0;

  return {
    latest,
    previous: getPreviousSnapshot(item),
    delta: getMetricDelta(item),
    rate: latest ? getEngagementRate(latest) : null,
    revenue,
    snapshotCount: getSnapshotList(item).length,
  };
}

/**
 * Agregat laporan seluruh konten (Studio + Arsip).
 * Views/likes/komentar memakai snapshot terbaru tiap konten (bukan jumlah
 * seluruh snapshot) agar metrik kumulatif tidak terhitung ganda.
 */
export function getReportSummary(items) {
  const list = Array.isArray(items)
    ? items.filter((item) => item !== null && typeof item === 'object')
    : [];

  let views = 0;
  let likes = 0;
  let comments = 0;
  let revenue = 0;
  let trackedCount = 0;
  let snapshotCount = 0;
  let monetizedCount = 0;
  let archivedCount = 0;

  for (const item of list) {
    const latest = getLatestSnapshot(item);
    const snapshots = getSnapshotList(item);
    const itemRevenue = toFiniteCount(item.revenue);

    snapshotCount += snapshots.length;
    revenue += itemRevenue;

    if (itemRevenue > 0) {
      monetizedCount += 1;
    }

    if (isArchivedItem(item)) {
      archivedCount += 1;
    }

    if (latest) {
      trackedCount += 1;
      views += toFiniteCount(latest.views);
      likes += toFiniteCount(latest.likes);
      comments += toFiniteCount(latest.comments);
    }
  }

  const engagementRate =
    views > 0 ? Math.round(((likes + comments) / views) * 1000) / 10 : 0;

  return {
    totalItems: list.length,
    trackedCount,
    snapshotCount,
    monetizedCount,
    archivedCount,
    views,
    likes,
    comments,
    revenue,
    engagementRate,
  };
}

/**
 * Rekap metrik & pendapatan per platform, diurutkan dari views terbesar.
 */
export function getPlatformReport(items) {
  const groups = new Map();
  const list = Array.isArray(items) ? items : [];

  for (const item of list) {
    if (item === null || typeof item !== 'object' || typeof item.platform !== 'string') {
      continue;
    }

    if (!groups.has(item.platform)) {
      groups.set(item.platform, {
        platform: item.platform,
        count: 0,
        trackedCount: 0,
        views: 0,
        likes: 0,
        comments: 0,
        revenue: 0,
        engagementRate: 0,
      });
    }

    const row = groups.get(item.platform);
    row.count += 1;
    row.revenue += toFiniteCount(item.revenue);

    const latest = getLatestSnapshot(item);
    if (latest) {
      row.trackedCount += 1;
      row.views += toFiniteCount(latest.views);
      row.likes += toFiniteCount(latest.likes);
      row.comments += toFiniteCount(latest.comments);
    }
  }

  const rows = Array.from(groups.values());
  for (const row of rows) {
    row.engagementRate =
      row.views > 0 ? Math.round(((row.likes + row.comments) / row.views) * 1000) / 10 : 0;
  }

  return rows.sort(
    (a, b) =>
      b.views - a.views ||
      b.revenue - a.revenue ||
      a.platform.localeCompare(b.platform, 'id'),
  );
}

/**
 * Urutan baris rapor per konten: views terbaru terbesar, lalu pendapatan,
 * lalu judul.
 */
export function sortReportItems(items) {
  const list = Array.isArray(items)
    ? items.filter((item) => item !== null && typeof item === 'object')
    : [];

  return [...list].sort((a, b) => {
    const viewsA = toFiniteCount(getLatestSnapshot(a)?.views);
    const viewsB = toFiniteCount(getLatestSnapshot(b)?.views);
    if (viewsA !== viewsB) {
      return viewsB - viewsA;
    }

    const revenueDiff = toFiniteCount(b.revenue) - toFiniteCount(a.revenue);
    if (revenueDiff !== 0) {
      return revenueDiff;
    }

    return String(a.title || '').localeCompare(String(b.title || ''), 'id');
  });
}

/* --------------------------------------------- format angka & rupiah (v0.4) */

export function formatMetricNumber(value) {
  return metricNumberFormatter.format(Math.max(0, Math.round(toFiniteCount(value))));
}

export function formatSignedMetric(value) {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  if (safe > 0) {
    return `+${metricNumberFormatter.format(safe)}`;
  }
  if (safe < 0) {
    return `−${metricNumberFormatter.format(Math.abs(safe))}`;
  }
  return '0';
}

export function formatRupiah(value) {
  const safe = Math.max(0, Math.round(toFiniteCount(value)));
  return `Rp ${rupiahFormatter.format(safe)}`;
}

export function formatEngagementRate(rate) {
  const safe = Number.isFinite(rate) && rate > 0 ? rate : 0;
  return `${rateFormatter.format(safe)}%`;
}
