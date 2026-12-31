import { validateContentItem } from './validator.js';

export const STORAGE_KEY = 'content-creator-manager:state';
export const PREFS_KEY = 'content-creator-manager:prefs';
export const SCHEMA_VERSION = 4;
export const EXPORT_APP_ID = 'content-creator-manager';
export const VIEW_MODES = Object.freeze(['focus', 'galeri', 'tabel', 'papan']);

const HOUR_MS = 60 * 60 * 1000;

function pad2(value) {
  return String(value).padStart(2, '0');
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function formatLocalDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getSafeBaseDate(now) {
  return now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
}

/**
 * Data contoh awal (6 konten) dengan tanggal relatif terhadap `now`.
 * Dua konten aktif sengaja dijadwalkan di hari yang sama agar badge PADAT!
 * langsung terlihat saat pertama kali membuka aplikasi.
 */
export function createSampleItems(now = new Date()) {
  const base = getSafeBaseDate(now);
  const target = (dayOffset) => formatLocalDate(addDays(base, dayOffset));
  const createdAt = (hoursAgo) =>
    new Date(base.getTime() - hoursAgo * HOUR_MS).toISOString();

  const samples = [
    {
      id: 'sample-hook-scroll',
      title: '5 Hook Video yang Bikin Orang Berhenti Scroll',
      platform: 'TikTok',
      format: 'Video Pendek',
      status: 'ready',
      targetDate: target(1),
      hook: 'Kalau 3 detik pertama videomu belum bikin penasaran, scroll berikutnya sudah menang.',
      audience: 'Kreator pemula & social media admin',
      checklist: [
        { id: 'sample-hook-scroll-c1', label: 'Riset hook & referensi', isDone: true },
        { id: 'sample-hook-scroll-c2', label: 'Tulis skrip 45 detik', isDone: true },
        { id: 'sample-hook-scroll-c3', label: 'Rekam layar & b-roll', isDone: true },
        { id: 'sample-hook-scroll-c4', label: 'Edit + pasang caption', isDone: false },
      ],
      notes: 'Potong bagian pembuka jadi 3 detik. Uji A/B dua versi hook di TikTok.',
      createdAt: createdAt(1),
      archivedAt: null,
    },
    {
      id: 'sample-bts-studio',
      title: 'Behind The Scene: Setup Studio Rp5 Juta',
      platform: 'YouTube',
      format: 'Long-form',
      status: 'production',
      targetDate: target(1),
      hook: 'Studio Rp5 juta, tetap bisa kelihatan mahal kalau tiga lampu ini ditata benar.',
      audience: 'YouTuber pemula yang bikin konten dari kamar',
      checklist: [
        { id: 'sample-bts-studio-c1', label: 'Susun shot list', isDone: true },
        { id: 'sample-bts-studio-c2', label: 'Siapkan set studio', isDone: true },
        { id: 'sample-bts-studio-c3', label: 'Rekam BTS', isDone: false },
        { id: 'sample-bts-studio-c4', label: 'Edit rough cut', isDone: false },
        { id: 'sample-bts-studio-c5', label: 'Desain thumbnail', isDone: false },
      ],
      notes: 'Rekam BTS dengan kamera HP. Jangan lupa lampu utama digeser 45 derajat.',
      createdAt: createdAt(2),
      archivedAt: null,
    },
    {
      id: 'sample-edit-tools',
      title: '3 Tools Edit Video yang Wajib Dicoba',
      platform: 'Instagram',
      format: 'Carousel',
      status: 'scripting',
      targetDate: target(3),
      hook: 'Tiga tools ini yang paling sering dipakai editor untuk memangkas waktu kerja.',
      audience: 'Editor video & kreator konten',
      checklist: [
        { id: 'sample-edit-tools-c1', label: 'Kurasi 3 tools', isDone: true },
        { id: 'sample-edit-tools-c2', label: 'Tulis copy tiap slide', isDone: false },
        { id: 'sample-edit-tools-c3', label: 'Desain slide carousel', isDone: false },
      ],
      notes: 'Bandingkan potong klip, subtitle, dan color grading. Simpan screenshot UI untuk slide.',
      createdAt: createdAt(3),
      archivedAt: null,
    },
    {
      id: 'sample-riset-tren',
      title: 'Riset Tren Konten Edukasi Bulan Ini',
      platform: 'Blog',
      format: 'Artikel',
      status: 'idea',
      targetDate: '',
      hook: 'Lima tren konten edukasi yang bakal ramai diperbincangkan bulan ini.',
      audience: 'Content strategist & pendidik',
      checklist: [],
      notes: 'Cari 5 data pendukung dan satu contoh konten viral per tren. Jadwalkan riset sebelum menulis.',
      createdAt: createdAt(4),
      archivedAt: null,
    },
    {
      id: 'sample-podcast-audiens',
      title: 'Podcast: Membangun Audiens dari Nol',
      platform: 'Podcast',
      format: 'Live',
      status: 'published',
      targetDate: target(-2),
      hook: 'Audiens tidak tumbuh dari viral sekali, tapi dari alasan untuk datang lagi.',
      audience: 'Calon podcaster & kreator jangka panjang',
      checklist: [
        { id: 'sample-podcast-audiens-c1', label: 'Susun daftar pertanyaan', isDone: true },
        { id: 'sample-podcast-audiens-c2', label: 'Rekam episode', isDone: true },
        { id: 'sample-podcast-audiens-c3', label: 'Edit audio', isDone: true },
        { id: 'sample-podcast-audiens-c4', label: 'Publikasi & promosi', isDone: true },
      ],
      notes: 'Tayang di Spotify dan YouTube. Potong 3 klip pendek untuk TikTok.',
      createdAt: createdAt(5),
      archivedAt: null,
    },
    {
      id: 'sample-mitos-produktif',
      title: 'Mitos Produktivitas Kreator',
      platform: 'TikTok',
      format: 'Thread',
      status: 'idea',
      targetDate: '',
      hook: 'Produktivitas kreator bukan soal bangun jam 5, tapi soal mengurangi keputusan kecil.',
      audience: 'Freelancer kreatif & mahasiswa',
      checklist: [
        { id: 'sample-mitos-produktif-c1', label: 'Rancang alur thread', isDone: false },
        { id: 'sample-mitos-produktif-c2', label: 'Cari referensi pendukung', isDone: false },
      ],
      notes: 'Rancang thread 7 poin. Tambahkan satu pertanyaan interaktif di akhir.',
      createdAt: createdAt(6),
      archivedAt: null,
    },
  ];

  // Default skema v3: tracker & evaluasi kosong untuk data contoh.
  return samples.map(normalizeItem);
}

function getDefaultStorage() {
  try {
    return typeof globalThis.localStorage === 'object'
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

function isStorageUsable(storage) {
  return (
    storage !== null &&
    typeof storage === 'object' &&
    typeof storage.getItem === 'function' &&
    typeof storage.setItem === 'function'
  );
}

function isValidItemList(items) {
  if (!Array.isArray(items)) {
    return false;
  }

  const seenIds = new Set();

  for (const item of items) {
    if (
      item === null ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' ||
      item.id.trim() === '' ||
      seenIds.has(item.id)
    ) {
      return false;
    }

    if (!validateContentItem(item).valid) {
      return false;
    }

    seenIds.add(item.id);
  }

  return true;
}

export function normalizeSnapshot(snapshot) {
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return snapshot;
  }

  return {
    ...snapshot,
    source: snapshot.source === undefined ? 'manual' : snapshot.source,
    fetchedAt: snapshot.fetchedAt === undefined ? null : snapshot.fetchedAt,
  };
}

export function normalizeItem(item) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) {
    return item;
  }

  const snapshots =
    item.metricSnapshots === undefined
      ? []
      : Array.isArray(item.metricSnapshots)
        ? item.metricSnapshots.map(normalizeSnapshot)
        : item.metricSnapshots;

  return {
    ...item,
    archivedAt: item.archivedAt === undefined ? null : item.archivedAt,
    metricSnapshots: snapshots,
    evaluation: item.evaluation === undefined ? '' : item.evaluation,
    revenue: item.revenue === undefined ? 0 : item.revenue,
    revenueNote: item.revenueNote === undefined ? '' : item.revenueNote,
    postUrl: item.postUrl === undefined || item.postUrl === null ? '' : item.postUrl,
  };
}

export function normalizeItems(items) {
  return Array.isArray(items) ? items.map(normalizeItem) : items;
}

/**
 * Snapshot dari cadangan/lokal lama (skema < 4) belum punya field `source`.
 * Setelah normalisasi nilainya jatuh ke 'manual'; untuk data yang diimpor
 * dari luar, tandai sebagai 'import' agar asal angkanya jujur di UI.
 */
function markLegacySnapshotsImported(items) {
  return items.map((item) => ({
    ...item,
    metricSnapshots: Array.isArray(item.metricSnapshots)
      ? item.metricSnapshots.map((snapshot) => ({
          ...snapshot,
          source: snapshot.source === 'manual' ? 'import' : snapshot.source,
        }))
      : item.metricSnapshots,
  }));
}

function isValidPayload(payload, expectedVersion) {
  return (
    payload !== null &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    payload.version === expectedVersion &&
    isValidItemList(payload.items)
  );
}

/**
 * Menyimpan seluruh konten ke storage sebagai payload skema v3.
 * Item lama tanpa archivedAt dinormalisasi menjadi null; field tracker &
 * evaluasi yang belum ada diisi default kosong/0.
 * Menolak menulis data yang tidak valid agar storage tidak ikut rusak.
 *
 * @returns {boolean} true bila berhasil ditulis.
 */
export function saveContent(items, storage = getDefaultStorage()) {
  const normalizedItems = normalizeItems(items);

  if (!isStorageUsable(storage) || !isValidItemList(normalizedItems)) {
    return false;
  }

  try {
    const payload = JSON.stringify({
      version: SCHEMA_VERSION,
      items: normalizedItems,
    });
    storage.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Memuat konten dari storage dengan fallback aman.
 *
 * source:
 * - 'storage'   : data versi terbaru yang valid (termasuk array kosong)
 * - 'migrated'  : data versi 1/2 yang valid -> dinormalisasi ke versi 3 (field tracker & evaluasi diberi default)
 * - 'seed'      : storage kosong / tidak tersedia -> data contoh awal
 * - 'recovered' : data rusak / versi tidak cocok -> data contoh awal + perbaiki storage
 *
 * saved: apakah state saat ini berhasil tertulis di storage.
 *
 * @returns {{ items: object[], source: 'storage' | 'migrated' | 'seed' | 'recovered', saved: boolean }}
 */
export function loadContent(storage = getDefaultStorage(), now = new Date()) {
  if (!isStorageUsable(storage)) {
    return { items: createSampleItems(now), source: 'seed', saved: false };
  }

  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { items: createSampleItems(now), source: 'seed', saved: false };
  }

  if (raw === null) {
    const items = createSampleItems(now);
    return { items, source: 'seed', saved: saveContent(items, storage) };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }

  // Migrasi non-destruktif skema 1/2/3 -> 4 (v1.0):
  // archivedAt: null untuk v1, default tracker & evaluasi, postUrl kosong,
  // dan snapshot lama diberi source 'manual'.
  if (isValidPayload(parsed, 1) || isValidPayload(parsed, 2) || isValidPayload(parsed, 3)) {
    const items = normalizeItems(parsed.items);
    return { items, source: 'migrated', saved: saveContent(items, storage) };
  }

  if (!isValidPayload(parsed, SCHEMA_VERSION)) {
    const items = createSampleItems(now);
    return { items, source: 'recovered', saved: saveContent(items, storage) };
  }

  return {
    items: normalizeItems(parsed.items),
    source: 'storage',
    saved: true,
  };
}

/**
 * Membaca data lokal peninggalan versi browser (v0.1–v0.5, skema 1–4) untuk
 * ditawarkan sebagai impor ke cloud. Tidak pernah membuat data contoh dan
 * mengembalikan null bila tidak ada payload lokal yang valid.
 */
export function readLegacyLocalData(storage = getDefaultStorage()) {
  if (!isStorageUsable(storage)) {
    return null;
  }

  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }

  if (!raw) {
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const version = parsed.version;
  if (![1, 2, 3, SCHEMA_VERSION].includes(version) || !isValidItemList(parsed.items)) {
    return null;
  }

  const items = normalizeItems(parsed.items);

  return {
    items: version < SCHEMA_VERSION ? markLegacySnapshotsImported(items) : items,
    sourceVersion: version,
    preferences: loadPreferences(storage),
  };
}

/**
 * Menyusun payload cadangan JSON (v4) dari daftar item. Ekspor tidak
 * menyertakan preferensi tampilan karena key-nya terpisah.
 */
export function buildExportPayload(items, now = new Date()) {
  const safeNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  return {
    app: EXPORT_APP_ID,
    version: SCHEMA_VERSION,
    exportedAt: safeNow.toISOString(),
    items: normalizeItems(items),
  };
}

/**
 * Mem-parse isi file cadangan (string JSON atau objek). Menerima cadangan
 * skema 1, 2, 3, maupun 4 (atau array item langsung); item lama dinormalisasi
 * ke bentuk v4 tanpa mengubah isi konten. Payload rusak/tidak valid ditolak
 * dengan pesan yang jelas.
 *
 * @returns {{ ok: true, items: object[], migrated: boolean, sourceVersion: number } | { ok: false, error: string }}
 */
export function parseImportPayload(input) {
  let parsed = input;

  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch {
      return { ok: false, error: 'File bukan JSON yang valid.' };
    }
  }

  if (Array.isArray(parsed)) {
    if (!isValidItemList(parsed)) {
      return { ok: false, error: 'Data cadangan rusak atau berisi item yang tidak valid.' };
    }

    return {
      ok: true,
      items: normalizeItems(parsed),
      migrated: false,
      sourceVersion: SCHEMA_VERSION,
    };
  }

  if (parsed === null || typeof parsed !== 'object') {
    return { ok: false, error: 'Isi file bukan cadangan Studio Konten yang valid.' };
  }

  if (parsed.app !== undefined && parsed.app !== EXPORT_APP_ID) {
    return { ok: false, error: 'Isi file bukan cadangan Studio Konten yang valid.' };
  }

  const version = parsed.version;

  if (![1, 2, 3, SCHEMA_VERSION].includes(version)) {
    return { ok: false, error: 'Versi cadangan tidak didukung.' };
  }

  if (!isValidItemList(parsed.items)) {
    return { ok: false, error: 'Data cadangan rusak atau berisi item yang tidak valid.' };
  }

  const migrated = version < SCHEMA_VERSION;
  const items = normalizeItems(parsed.items);

  return {
    ok: true,
    items: migrated ? markLegacySnapshotsImported(items) : items,
    migrated,
    sourceVersion: version,
  };
}

function normalizeViewMode(value) {
  if (value === 'list') {
    return 'focus';
  }
  if (value === 'board') {
    return 'papan';
  }
  return VIEW_MODES.includes(value) ? value : 'focus';
}

export const DEFAULT_PREFERENCES = Object.freeze({
  view: 'focus',
  sfx: false,
  motion: false,
});

function normalizePreferences(value) {
  const source =
    value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    view: normalizeViewMode(source.view),
    // Opt-in ketat: hanya boolean `true` yang menyalakan SFX/animasi.
    sfx: source.sfx === true,
    motion: source.motion === true,
  };
}

/**
 * Preferensi tampilan + Zine Hidup (SFX & animasi opsional) disimpan terpisah
 * dari data konten agar skema konten tetap bersih. Nilai rusak/tidak dikenal
 * kembali ke default: Fokus, SFX mati, animasi mati.
 */
export function loadPreferences(storage = getDefaultStorage()) {
  if (!isStorageUsable(storage)) {
    return { ...DEFAULT_PREFERENCES };
  }

  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) {
      return { ...DEFAULT_PREFERENCES };
    }
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Menyimpan seluruh preferensi. Gagal menyimpan bukan error fatal; preferensi
 * tetap berlaku untuk sesi ini.
 */
export function savePreferences(preferences, storage = getDefaultStorage()) {
  if (!isStorageUsable(storage)) {
    return false;
  }

  try {
    storage.setItem(PREFS_KEY, JSON.stringify(normalizePreferences(preferences)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Kompatibilitas v0.4: membaca/menyimpan mode tampilan saja tanpa menghapus
 * preferensi Zine Hidup yang mungkin sudah tersimpan.
 */
export function loadViewPreference(storage = getDefaultStorage()) {
  return loadPreferences(storage).view;
}

export function saveViewPreference(view, storage = getDefaultStorage()) {
  const current = loadPreferences(storage);
  return savePreferences({ ...current, view }, storage);
}
