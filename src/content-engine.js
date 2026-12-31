import {
  ACTIVE_STATUSES,
  STATUSES,
  isValidDateString,
} from './validator.js';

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
 * Ringkasan studio: jumlah konten per status dan jumlah tanggal padat.
 *
 * @returns {{ statusCounts: Record<string, number>, clashDateCount: number }}
 */
export function getStudioSummary(items) {
  const list = Array.isArray(items) ? items : [];
  const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, 0]));

  for (const item of list) {
    if (
      item !== null &&
      typeof item === 'object' &&
      Object.prototype.hasOwnProperty.call(statusCounts, item.status)
    ) {
      statusCounts[item.status] += 1;
    }
  }

  return {
    statusCounts,
    clashDateCount: Object.keys(getClashMap(list)).length,
  };
}
