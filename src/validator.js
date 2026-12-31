export const PLATFORMS = Object.freeze([
  'YouTube',
  'TikTok',
  'Instagram',
  'Blog',
  'Podcast',
  'Lainnya',
]);

export const FORMATS = Object.freeze([
  'Video Pendek',
  'Long-form',
  'Carousel',
  'Artikel',
  'Thread',
  'Live',
]);

export const STATUSES = Object.freeze([
  'idea',
  'scripting',
  'production',
  'ready',
  'published',
]);

export const ACTIVE_STATUSES = Object.freeze([
  'scripting',
  'production',
  'ready',
]);

export const STATUSES_REQUIRING_DATE = Object.freeze([
  'ready',
  'published',
]);

export const HOOK_MAX_LENGTH = 200;
export const EVALUATION_MAX_LENGTH = 1000;
export const REVENUE_NOTE_MAX_LENGTH = 200;
export const MAX_METRIC_VALUE = 1000000000;
export const MAX_REVENUE = 1000000000000;
export const POST_URL_MAX_LENGTH = 500;
export const SNAPSHOT_SOURCES = Object.freeze(['manual', 'import', 'auto']);

export const METRIC_LABELS = Object.freeze({
  views: 'Views',
  likes: 'Likes',
  comments: 'Komentar',
});

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isEmptyTargetDate(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  );
}

/**
 * Memeriksa string tanggal ketat berformat YYYY-MM-DD yang benar-benar ada
 * di kalender Gregorian (mis. 2026-02-30 ditolak, 2028-02-29 diterima).
 */
export function isValidDateString(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Timestamp ISO 8601 lengkap dengan zona waktu (mis. hasil Date#toISOString()).
 */
export function isValidIsoTimestamp(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const [, year, month, day, hour, minute, second, , zone] = match;

  if (!isValidDateString(`${year}-${month}-${day}`)) {
    return false;
  }

  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
    return false;
  }

  if (zone !== 'Z') {
    const zoneHour = Number(zone.slice(1, 3));
    const zoneMinute = Number(zone.slice(4, 6));
    if (zoneHour > 23 || zoneMinute > 59) {
      return false;
    }
  }

  return !Number.isNaN(Date.parse(value));
}

/**
 * Nilai metrik (views/likes/comments) wajib bilangan bulat 0..MAX_METRIC_VALUE.
 */
export function isValidMetricValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_METRIC_VALUE;
}

/**
 * Pendapatan (Rupiah) wajib bilangan bulat 0..MAX_REVENUE.
 */
export function isValidRevenueValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_REVENUE;
}

/**
 * URL postingan opsional: kosong/null boleh; bila diisi wajib http(s) dan ≤ 500 karakter.
 */
export function isValidPostUrl(value) {
  if (value === undefined || value === null || value === '') {
    return true;
  }
  if (typeof value !== 'string' || value.length > POST_URL_MAX_LENGTH) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Memvalidasi satu snapshot metrik manual.
 *
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateMetricSnapshot(snapshot) {
  if (!isPlainObject(snapshot)) {
    return {
      valid: false,
      errors: { snapshot: 'Snapshot metrik harus berupa objek.' },
    };
  }

  const errors = {};

  if (typeof snapshot.id !== 'string' || snapshot.id.trim() === '') {
    errors.id = 'ID snapshot wajib diisi.';
  }

  if (!isValidDateString(snapshot.date)) {
    errors.date = 'Tanggal snapshot harus valid dengan format YYYY-MM-DD.';
  }

  for (const key of ['views', 'likes', 'comments']) {
    if (!isValidMetricValue(snapshot[key])) {
      errors[key] = `${METRIC_LABELS[key]} harus bilangan bulat 0 sampai 1.000.000.000.`;
    }
  }

  if (snapshot.source !== undefined && !SNAPSHOT_SOURCES.includes(snapshot.source)) {
    errors.source = 'Sumber snapshot harus manual, import, atau auto.';
  }

  if (snapshot.fetchedAt !== undefined && snapshot.fetchedAt !== null) {
    if (!isValidIsoTimestamp(snapshot.fetchedAt)) {
      errors.fetchedAt = 'fetchedAt harus berupa timestamp ISO yang valid atau null.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Memvalidasi satu ContentItem lengkap.
 *
 * Field v0.4 (metricSnapshots, evaluation, revenue, revenueNote) boleh
 * undefined agar payload v1/v2 tetap lolos untuk dimigrasikan; normalisasi
 * mengisi default-nya.
 *
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateContentItem(item) {
  if (!isPlainObject(item)) {
    return {
      valid: false,
      errors: { item: 'Data konten harus berupa objek.' },
    };
  }

  const errors = {};

  if (typeof item.title !== 'string' || item.title.trim() === '') {
    errors.title = 'Judul wajib diisi.';
  }

  if (!PLATFORMS.includes(item.platform)) {
    errors.platform = 'Platform wajib dipilih dari daftar yang tersedia.';
  }

  if (!FORMATS.includes(item.format)) {
    errors.format = 'Format wajib dipilih dari daftar yang tersedia.';
  }

  if (!STATUSES.includes(item.status)) {
    errors.status = 'Status wajib dipilih dari daftar yang tersedia.';
  }

  const targetDateEmpty = isEmptyTargetDate(item.targetDate);

  if (!targetDateEmpty && !isValidDateString(item.targetDate)) {
    errors.targetDate = 'Tanggal target harus valid dengan format YYYY-MM-DD.';
  } else if (
    STATUSES_REQUIRING_DATE.includes(item.status) &&
    targetDateEmpty
  ) {
    errors.targetDate =
      'Tanggal target wajib diisi untuk status Ready atau Published.';
  }

  if (item.hook !== undefined && item.hook !== null) {
    if (typeof item.hook !== 'string') {
      errors.hook = 'Hook harus berupa teks.';
    } else if (item.hook.length > HOOK_MAX_LENGTH) {
      errors.hook = `Hook maksimal ${HOOK_MAX_LENGTH} karakter.`;
    }
  }

  if (
    item.audience !== undefined &&
    item.audience !== null &&
    typeof item.audience !== 'string'
  ) {
    errors.audience = 'Target audiens harus berupa teks.';
  }

  if (
    item.notes !== undefined &&
    item.notes !== null &&
    typeof item.notes !== 'string'
  ) {
    errors.notes = 'Catatan harus berupa teks.';
  }

  if (!Array.isArray(item.checklist)) {
    errors.checklist = 'Checklist produksi harus berupa array.';
  } else {
    const invalidIndex = item.checklist.findIndex(
      (entry) =>
        !isPlainObject(entry) ||
        typeof entry.id !== 'string' ||
        entry.id.trim() === '' ||
        typeof entry.label !== 'string' ||
        entry.label.trim() === '' ||
        typeof entry.isDone !== 'boolean',
    );

    if (invalidIndex !== -1) {
      errors.checklist = `Item checklist ke-${invalidIndex + 1} harus memiliki id, label, dan status isDone yang valid.`;
    }
  }

  if (!isValidIsoTimestamp(item.createdAt)) {
    errors.createdAt = 'createdAt harus berupa timestamp ISO yang valid.';
  }

  if (item.archivedAt !== undefined && item.archivedAt !== null) {
    if (!isValidIsoTimestamp(item.archivedAt)) {
      errors.archivedAt = 'archivedAt harus berupa timestamp ISO yang valid atau null.';
    } else if (item.status !== 'published') {
      errors.archivedAt = 'Hanya konten Published yang dapat diarsipkan.';
    }
  }

  if (item.metricSnapshots !== undefined) {
    if (!Array.isArray(item.metricSnapshots)) {
      errors.metricSnapshots = 'Snapshot metrik harus berupa array.';
    } else {
      const seenIds = new Set();
      const seenDates = new Set();

      for (let index = 0; index < item.metricSnapshots.length; index++) {
        const snapshot = item.metricSnapshots[index];
        const result = validateMetricSnapshot(snapshot);

        if (!result.valid) {
          errors.metricSnapshots = `Snapshot metrik ke-${index + 1} tidak valid.`;
          break;
        }

        if (seenIds.has(snapshot.id)) {
          errors.metricSnapshots = `ID snapshot metrik ke-${index + 1} duplikat.`;
          break;
        }

        if (seenDates.has(snapshot.date)) {
          errors.metricSnapshots = `Tanggal snapshot metrik ke-${index + 1} duplikat.`;
          break;
        }

        seenIds.add(snapshot.id);
        seenDates.add(snapshot.date);
      }
    }
  }

  if (item.evaluation !== undefined) {
    if (typeof item.evaluation !== 'string') {
      errors.evaluation = 'Catatan evaluasi harus berupa teks.';
    } else if (item.evaluation.length > EVALUATION_MAX_LENGTH) {
      errors.evaluation = `Catatan evaluasi maksimal ${EVALUATION_MAX_LENGTH} karakter.`;
    }
  }

  if (item.revenue !== undefined && !isValidRevenueValue(item.revenue)) {
    errors.revenue = 'Pendapatan harus bilangan bulat 0 sampai 1.000.000.000.000.';
  }

  if (item.revenueNote !== undefined) {
    if (typeof item.revenueNote !== 'string') {
      errors.revenueNote = 'Catatan pendapatan harus berupa teks.';
    } else if (item.revenueNote.length > REVENUE_NOTE_MAX_LENGTH) {
      errors.revenueNote = `Catatan pendapatan maksimal ${REVENUE_NOTE_MAX_LENGTH} karakter.`;
    }
  }

  if (item.postUrl !== undefined && item.postUrl !== null) {
    if (typeof item.postUrl !== 'string') {
      errors.postUrl = 'URL postingan harus berupa teks.';
    } else if (item.postUrl.trim() !== '' && !isValidPostUrl(item.postUrl.trim())) {
      errors.postUrl = `URL postingan harus diawali http:// atau https:// dan maksimal ${POST_URL_MAX_LENGTH} karakter.`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Memeriksa apakah status boleh diubah ke nextStatus.
 * Status ready/published mensyaratkan targetDate yang valid.
 *
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateStatusChange(item, nextStatus) {
  if (!STATUSES.includes(nextStatus)) {
    return { valid: false, error: 'Status tujuan tidak valid.' };
  }

  if (STATUSES_REQUIRING_DATE.includes(nextStatus)) {
    const targetDate = isPlainObject(item) ? item.targetDate : undefined;

    if (isEmptyTargetDate(targetDate)) {
      return {
        valid: false,
        error:
          'Tanggal target wajib diisi sebelum status diubah ke Ready atau Published.',
      };
    }

    if (!isValidDateString(targetDate)) {
      return {
        valid: false,
        error:
          'Isi tanggal target yang valid (YYYY-MM-DD) sebelum mengubah status.',
      };
    }
  }

  return { valid: true, error: null };
}
