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
 * Memvalidasi satu ContentItem lengkap.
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
