import {
  PLATFORMS,
  FORMATS,
  STATUSES,
  HOOK_MAX_LENGTH,
  EVALUATION_MAX_LENGTH,
  REVENUE_NOTE_MAX_LENGTH,
  MAX_REVENUE,
  isValidDateString,
  validateContentItem,
  validateStatusChange,
  validateMetricSnapshot,
} from './validator.js';
import {
  ARCHIVE_SUGGEST_AFTER_DAYS,
  getProgress,
  getClashMap,
  isClashing,
  isArchivedItem,
  splitItemsByArchive,
  getFilteredItems,
  getFilteredArchiveItems,
  getStudioSummary,
  shouldSuggestArchive,
  getSortedSnapshots,
  getLatestSnapshot,
  getEngagementRate,
  getItemMetricSummary,
  getReportSummary,
  getPlatformReport,
  sortReportItems,
  formatMetricNumber,
  formatSignedMetric,
  formatRupiah,
  formatEngagementRate,
} from './content-engine.js';
import {
  VIEW_MODES,
  buildExportPayload,
  parseImportPayload,
  readLegacyLocalData,
} from './storage.js';
import { createSfxEngine } from './zine-fx.js';
import { supabase, isSupabaseConfigured } from './supabase-client.js';
import {
  fetchItems,
  fetchPreferences,
  savePreferences as savePreferencesCloud,
  fetchConnections,
  disconnectPlatform,
  fetchSyncLogs,
  saveItemsDiff,
  startPlatformOAuth,
  requestMetricSync,
  describeFunctionError,
} from './cloud-store.js';
import {
  PLATFORM_TO_PROVIDER,
  PROVIDER_LABELS,
  SYNC_PROVIDERS,
} from './platform-links.js';

const STATUS_LABELS = Object.freeze({
  idea: 'Idea',
  scripting: 'Scripting',
  production: 'Production',
  ready: 'Ready',
  published: 'Published',
});

const STATUS_DESCRIPTIONS = Object.freeze({
  idea: 'Ide mentah & riset',
  scripting: 'Tulis skrip & hook',
  production: 'Rekam & edit',
  ready: 'Siap tayang',
  published: 'Sudah tayang',
});

const DEFAULT_FILTERS = Object.freeze({
  status: '',
  platform: '',
  format: '',
  search: '',
  clashOnly: false,
});

const DEFAULT_ARCHIVE_FILTERS = Object.freeze({
  search: '',
  platform: '',
  format: '',
});

const COLUMN_PREVIEW_LIMIT = 6;
const MAX_CHECKLIST_LABEL = 120;

const DAYS_SHORT = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const MONTHS_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const state = {
  items: [],
  filters: { ...DEFAULT_FILTERS },
  archiveFilters: { ...DEFAULT_ARCHIVE_FILTERS },
  page: 'studio',
  view: 'focus',
  sfx: false,
  motion: false,
  expanded: new Set(),
  editingId: null,
  detailId: null,
  deletingId: null,
  pendingImport: null,
  user: null,
  connections: [],
  syncLogs: [],
  syncBusy: false,
  authBusy: false,
  legacyLocal: null,
  disconnectArmed: null,
  appStarted: false,
  appLoading: false,
};

let idCounter = 0;
let cloudWriteChain = Promise.resolve();

function byId(id) {
  return document.getElementById(id);
}

const els = {
  issueDate: byId('issue-date'),
  mainContent: byId('main-content'),
  authGate: byId('auth-gate'),
  authForm: byId('auth-form'),
  authEmail: byId('auth-email'),
  authSubmit: byId('auth-submit'),
  authStatus: byId('auth-status'),
  authConfigError: byId('auth-config-error'),
  authUserEmail: byId('auth-user-email'),
  btnLogout: byId('btn-logout'),
  syncPanel: byId('sync-panel'),
  workspaceTabs: Array.from(document.querySelectorAll('.workspace-tab')),
  navStudioCount: byId('nav-studio-count'),
  navArchiveCount: byId('nav-archive-count'),
  studioView: byId('studio-view'),
  archiveView: byId('archive-view'),
  reportView: byId('report-view'),
  summaryGrid: byId('summary-grid'),
  resultCount: byId('result-count'),
  contentArea: byId('content-area'),
  studioBoard: byId('studio-board'),
  filterForm: byId('filter-form'),
  filterSearch: byId('filter-search'),
  filterStatus: byId('filter-status'),
  filterPlatform: byId('filter-platform'),
  filterFormat: byId('filter-format'),
  filterClash: byId('filter-clash'),
  filterReset: byId('filter-reset'),
  viewButtons: Array.from(document.querySelectorAll('.view-btn')),
  viewSwitches: Array.from(document.querySelectorAll('[data-view-switch]')),
  btnAdd: byId('btn-add-content'),
  toastRegion: byId('toast-region'),
  fxButtons: Array.from(document.querySelectorAll('[data-fx-toggle]')),

  archiveTotalCount: byId('archive-total-count'),
  archiveSessionCount: byId('archive-session-count'),
  archiveResultCount: byId('archive-result-count'),
  archiveContent: byId('archive-content'),
  archiveFilterForm: byId('archive-filter-form'),
  archiveSearch: byId('archive-search'),
  archivePlatform: byId('archive-platform'),
  archiveFormat: byId('archive-format'),
  archiveReset: byId('archive-reset'),

  navReportCount: byId('nav-report-count'),
  reportContent: byId('report-content'),
  btnExportJson: byId('btn-export-json'),
  btnImportJson: byId('btn-import-json'),
  importFile: byId('import-file'),
  importDialog: byId('import-dialog'),
  importSummary: byId('import-summary'),
  importNote: byId('import-note'),
  confirmImportBtn: byId('confirm-import-btn'),

  backToTop: byId('back-to-top'),
  floatingTop: byId('floating-top'),
  siteFooter: document.querySelector('.site-footer'),

  contentDialog: byId('content-dialog'),
  contentDialogKicker: byId('content-dialog-kicker'),
  contentDialogTitle: byId('content-dialog-title'),
  contentForm: byId('content-form'),
  contentSubmitLabel: byId('content-submit-label'),
  formGeneralError: byId('form-general-error'),
  fieldTitle: byId('field-title'),
  fieldPlatform: byId('field-platform'),
  fieldFormat: byId('field-format'),
  fieldStatus: byId('field-status'),
  fieldTargetDate: byId('field-targetDate'),
  fieldHook: byId('field-hook'),
  fieldAudience: byId('field-audience'),
  fieldPostUrl: byId('field-postUrl'),
  fieldNotes: byId('field-notes'),
  errorTitle: byId('error-title'),
  errorPlatform: byId('error-platform'),
  errorFormat: byId('error-format'),
  errorStatus: byId('error-status'),
  errorTargetDate: byId('error-targetDate'),
  errorHook: byId('error-hook'),
  errorAudience: byId('error-audience'),
  errorPostUrl: byId('error-postUrl'),
  errorNotes: byId('error-notes'),
  hookCounter: byId('hook-counter'),

  detailDialog: byId('detail-dialog'),
  detailBody: byId('detail-body'),
  detailEditBtn: byId('detail-edit-btn'),
  detailArchiveBtn: byId('detail-archive-btn'),

  confirmDialog: byId('confirm-dialog'),
  confirmDesc: byId('confirm-dialog-desc'),
  confirmItemTitle: byId('confirm-item-title'),
  confirmDeleteBtn: byId('confirm-delete-btn'),
};

const FORM_FIELDS = [
  { name: 'title', input: els.fieldTitle, error: els.errorTitle },
  { name: 'platform', input: els.fieldPlatform, error: els.errorPlatform },
  { name: 'format', input: els.fieldFormat, error: els.errorFormat },
  { name: 'status', input: els.fieldStatus, error: els.errorStatus },
  { name: 'targetDate', input: els.fieldTargetDate, error: els.errorTargetDate },
  { name: 'hook', input: els.fieldHook, error: els.errorHook },
  { name: 'audience', input: els.fieldAudience, error: els.errorAudience },
  { name: 'postUrl', input: els.fieldPostUrl, error: els.errorPostUrl },
  { name: 'notes', input: els.fieldNotes, error: els.errorNotes },
];

/* ------------------------------------------------------------- utilities */

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) {
      continue;
    }

    if (key === 'class') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = String(value);
    } else if (key === 'dataset') {
      Object.assign(node.dataset, value);
    } else if (key === 'style') {
      Object.assign(node.style, value);
    } else if (key === 'checked' || key === 'disabled' || key === 'hidden' || key === 'required' || key === 'selected') {
      node[key] = Boolean(value);
    } else {
      node.setAttribute(key, String(value));
    }
  }

  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) {
      continue;
    }

    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  return node;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function createId(prefix) {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return `${prefix}-${globalThis.crypto.randomUUID()}`;
    }
  } catch {
    // Lanjut ke fallback di bawah.
  }

  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function domSafeId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '-');
}

function shorten(text, maxLength) {
  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function formatLongDate(isoDate) {
  if (!isValidDateString(isoDate)) {
    return '';
  }

  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${DAYS_SHORT[date.getUTCDay()]}, ${pad2(day)} ${MONTHS_SHORT[month - 1]} ${year}`;
}

function formatIssueDate(date) {
  return `EDISI ${pad2(date.getDate())} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

function formatCreatedAt(isoTimestamp) {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }

  return `${pad2(date.getDate())} ${MONTHS_TITLE[date.getMonth()]} ${date.getFullYear()}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatArchiveDate(isoTimestamp) {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }

  return `${pad2(date.getDate())} ${MONTHS_TITLE[date.getMonth()]} ${date.getFullYear()}`;
}

function formatShortDate(isoDate) {
  if (!isValidDateString(isoDate)) {
    return '-';
  }

  const [year, month, day] = isoDate.split('-').map(Number);
  return `${pad2(day)} ${MONTHS_TITLE[month - 1]} ${year}`;
}

function getTodayLocalDate() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Input angka manual: hanya digit (bilangan bulat >= 0). Mengembalikan NaN
 * untuk teks kosong, negatif, desimal, atau bukan angka.
 */
function parseWholeNumberInput(raw) {
  const text = String(raw ?? '').trim();
  if (!/^\d+$/.test(text)) {
    return Number.NaN;
  }

  return Number(text);
}

function getArchiveSession(isoTimestamp) {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return { key: 'unknown', label: 'Sesi Arsip // Tanpa Tanggal' };
  }

  const year = date.getFullYear();
  const month = date.getMonth();
  return {
    key: `${year}-${pad2(month + 1)}`,
    label: `Sesi Arsip // ${MONTHS_FULL[month]} ${year}`,
  };
}

/* ------------------------------------------------------- zine hidup (v0.5) */

const sfxEngine = createSfxEngine();
const SPARKLE_COLORS = ['var(--yellow)', 'var(--sky)', 'var(--mint)', 'var(--coral)', 'var(--lavender)'];
const SPARKLE_COUNT = 8;

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Animasi tambahan hanya boleh saat pengguna menyalakannya & sistem mengizinkan. */
function motionAllowed() {
  return state.motion === true && !prefersReducedMotion();
}

function playSfx(name) {
  if (!state.sfx) {
    return false;
  }
  return sfxEngine.play(name);
}

function getElementCenter(target) {
  if (!(target instanceof Element)) {
    return null;
  }
  const rect = target.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * Memutar animasi masuk pada elemen (panel/area) saat Animasi Zine Hidup
 * aktif. Kelas dilepas otomatis setelah animasi selesai.
 */
function pulseFx(node, className = 'is-fx-enter') {
  if (!motionAllowed() || !(node instanceof Element)) {
    return false;
  }

  node.classList.remove(className);
  // Paksa reflow supaya animasi CSS yang sama bisa diputar ulang.
  void node.offsetWidth;
  node.classList.add(className);

  const onAnimationEnd = (event) => {
    if (event.target !== node) {
      return;
    }
    node.classList.remove(className);
    node.removeEventListener('animationend', onAnimationEnd);
  };
  node.addEventListener('animationend', onAnimationEnd);
  window.setTimeout(() => {
    node.removeEventListener('animationend', onAnimationEnd);
    node.classList.remove(className);
  }, 700);
  return true;
}

/**
 * Percikan kertas kecil (dekoratif, aria-hidden) di sekitar titik asal aksi.
 * `origin` boleh berupa elemen atau titik `{ x, y }`. Tidak melakukan apa pun
 * bila Animasi mati / prefers-reduced-motion aktif.
 */
function spawnSparkles(origin = null) {
  if (!motionAllowed()) {
    return false;
  }

  const existing = document.querySelectorAll('.fx-sparkles');
  if (existing.length >= 2) {
    existing[0].remove();
  }

  const layer = document.createElement('div');
  layer.className = 'fx-sparkles';
  layer.setAttribute('aria-hidden', 'true');

  const point = origin instanceof Element ? getElementCenter(origin) : origin;
  let x = window.innerWidth / 2;
  let y = Math.min(window.innerHeight * 0.32, 260);
  if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
    x = point.x;
    y = point.y;
  }
  x = Math.max(26, Math.min(window.innerWidth - 26, x));
  y = Math.max(26, Math.min(window.innerHeight - 26, y));

  for (let index = 0; index < SPARKLE_COUNT; index += 1) {
    const angle = (Math.PI * 2 * index) / SPARKLE_COUNT + (index % 2 === 0 ? 0.22 : -0.28);
    const distance = 44 + (index % 3) * 18;
    const shape = index % 3 === 0 ? 'bar' : index % 3 === 1 ? 'dot' : 'bit';
    const piece = document.createElement('span');
    piece.className = `fx-sparkle fx-sparkle-${shape}`;
    piece.style.setProperty('--fx-x', `${Math.round(x)}px`);
    piece.style.setProperty('--fx-y', `${Math.round(y)}px`);
    piece.style.setProperty('--fx-dx', `${Math.round(Math.cos(angle) * distance)}px`);
    piece.style.setProperty('--fx-dy', `${Math.round(Math.sin(angle) * distance - 16)}px`);
    piece.style.setProperty('--fx-rot', `${((index * 53) % 240) - 120}deg`);
    piece.style.setProperty('--fx-color', SPARKLE_COLORS[index % SPARKLE_COLORS.length]);
    piece.style.setProperty('--fx-delay', `${(index % 3) * 16}ms`);
    layer.append(piece);
  }

  // Dialog modal berada di top layer; tempelkan percikan ke dialog terbuka
  // supaya tidak tertutup backdrop.
  const openDialog = document.querySelector('dialog[open]');
  (openDialog || document.body).append(layer);
  window.setTimeout(() => layer.remove(), 780);
  return true;
}

function getActiveWorkspacePanel() {
  if (state.page === 'archive') {
    return els.archiveView;
  }
  if (state.page === 'laporan') {
    return els.reportView;
  }
  return els.studioView;
}

function syncFxControls() {
  document.documentElement.classList.toggle('zine-alive', state.motion === true);
  for (const button of els.fxButtons) {
    const key = button.dataset.fxToggle;
    const isOn = key === 'sfx' ? state.sfx === true : state.motion === true;
    button.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    const stateNode = button.querySelector('.fx-toggle-state');
    if (stateNode) {
      stateNode.textContent = isOn ? 'ON' : 'OFF';
    }
  }
}

function enqueueCloudWrite(task) {
  const run = cloudWriteChain.then(task, task);
  cloudWriteChain = run.catch(() => {});
  return run;
}

function persistPreferences() {
  if (!supabase || !state.user) {
    return Promise.resolve(false);
  }
  const userId = state.user.id;
  const snapshot = { view: state.view, sfx: state.sfx, motion: state.motion };
  return enqueueCloudWrite(() => savePreferencesCloud(supabase, userId, snapshot))
    .then(() => true)
    .catch((error) => {
      showToast(`Preferensi gagal disimpan ke cloud: ${error.message}`, 'error', 6500);
      return false;
    });
}

function toggleSfxPreference(origin = null) {
  const next = !state.sfx;

  if (!next) {
    // Masih aktif saat dipanggil supaya terdengar konfirmasi "mati".
    playSfx('toggleOff');
  }

  state.sfx = next;
  persistPreferences();
  syncFxControls();

  if (next) {
    playSfx('toggleOn');
    spawnSparkles(origin);
    showToast('SFX Zine Hidup diaktifkan. Suara kecil akan menemani aksi di studio.', 'success');
  } else {
    showToast('SFX Zine Hidup dimatikan.', 'info');
  }
}

function toggleMotionPreference(origin = null) {
  const next = !state.motion;
  state.motion = next;
  persistPreferences();

  if (!next) {
    document.querySelectorAll('.fx-sparkles').forEach((node) => node.remove());
  }

  syncFxControls();
  playSfx('click');

  if (next) {
    spawnSparkles(origin);
    showToast(
      prefersReducedMotion()
        ? 'Animasi Zine Hidup diaktifkan, tapi preferensi sistem "kurangi gerakan" tetap dihormati.'
        : 'Animasi Zine Hidup diaktifkan. Kartu dan panel kini bergerak lebih hidup.',
      'success',
    );
  } else {
    showToast('Animasi Zine Hidup dimatikan.', 'info');
  }
}

function showToast(message, type = 'info', duration = 4800) {
  if (type === 'error') {
    playSfx('error');
  }

  const toast = el(
    'div',
    { class: `toast toast-${type}`, role: type === 'error' ? 'alert' : 'status' },
  );
  let timeoutId = null;

  const dismiss = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    toast.remove();
  };

  const closeButton = el(
    'button',
    { type: 'button', class: 'toast-close', 'aria-label': 'Tutup notifikasi' },
    '×',
  );
  closeButton.addEventListener('click', dismiss);

  toast.append(
    el('span', { class: 'toast-message' }, message),
    closeButton,
  );
  els.toastRegion.append(toast);

  while (els.toastRegion.children.length > 3) {
    els.toastRegion.firstElementChild.remove();
  }

  const timeout = type === 'error' ? Math.max(duration, 6500) : duration;
  timeoutId = setTimeout(dismiss, timeout);
}

/* -------------------------------------------------------- filter helpers */

function hasActiveFilters() {
  return Boolean(
    state.filters.status ||
      state.filters.platform ||
      state.filters.format ||
      state.filters.search.trim() ||
      state.filters.clashOnly,
  );
}

function syncFilterControls() {
  els.filterSearch.value = state.filters.search;
  els.filterStatus.value = state.filters.status;
  els.filterPlatform.value = state.filters.platform;
  els.filterFormat.value = state.filters.format;
  els.filterClash.checked = state.filters.clashOnly;
  updateFilterUi();
}

function updateFilterUi() {
  els.filterReset.disabled = !hasActiveFilters();
}

function resetFilters({ focusSearch = true } = {}) {
  state.filters = { ...DEFAULT_FILTERS };
  syncFilterControls();
  renderAll();

  if (focusSearch) {
    els.filterSearch.focus();
  }
}

function hasActiveArchiveFilters() {
  return Boolean(
    state.archiveFilters.platform ||
      state.archiveFilters.format ||
      state.archiveFilters.search.trim(),
  );
}

function syncArchiveFilterControls() {
  els.archiveSearch.value = state.archiveFilters.search;
  els.archivePlatform.value = state.archiveFilters.platform;
  els.archiveFormat.value = state.archiveFilters.format;
  els.archiveReset.disabled = !hasActiveArchiveFilters();
}

function resetArchiveFilters({ focusSearch = true } = {}) {
  state.archiveFilters = { ...DEFAULT_ARCHIVE_FILTERS };
  syncArchiveFilterControls();
  renderArchive();

  if (focusSearch) {
    els.archiveSearch.focus();
  }
}

function populateSelects() {
  for (const status of STATUSES) {
    els.filterStatus.append(new Option(STATUS_LABELS[status], status));
    els.fieldStatus.append(new Option(STATUS_LABELS[status], status));
  }

  for (const platform of PLATFORMS) {
    els.filterPlatform.append(new Option(platform, platform));
    els.fieldPlatform.append(new Option(platform, platform));
    els.archivePlatform.append(new Option(platform, platform));
  }

  for (const format of FORMATS) {
    els.filterFormat.append(new Option(format, format));
    els.fieldFormat.append(new Option(format, format));
    els.archiveFormat.append(new Option(format, format));
  }
}

/* ------------------------------------------------------------- rendering */

function renderSummary() {
  const summary = getStudioSummary(state.items);

  for (const status of STATUSES) {
    const card = els.summaryGrid.querySelector(`.summary-card[data-summary="${status}"]`);
    if (!card) {
      continue;
    }

    card.setAttribute('aria-pressed', state.filters.status === status ? 'true' : 'false');
    const countNode = card.querySelector('[data-summary-count]');
    if (countNode) {
      countNode.textContent = String(summary.statusCounts[status] ?? 0);
    }
  }

  const clashCard = els.summaryGrid.querySelector('.summary-card[data-summary="clash"]');
  if (clashCard) {
    clashCard.setAttribute('aria-pressed', state.filters.clashOnly ? 'true' : 'false');
    const countNode = clashCard.querySelector('[data-summary-count]');
    if (countNode) {
      countNode.textContent = String(summary.clashDateCount);
    }

    // Stempel hidup: "AMAN" saat belum ada tanggal bentrok, "PADAT!" saat ada.
    const stampNode = clashCard.querySelector('[data-clash-stamp]');
    if (stampNode) {
      const hasClash = summary.clashDateCount > 0;
      stampNode.textContent = hasClash ? 'PADAT!' : 'AMAN';
      stampNode.classList.toggle('is-hot', hasClash);
    }
  }
}

/**
 * Tampilan efektif per halaman. Studio punya 4 mode; Arsip memakai mode yang
 * sama (berkesinambungan) kecuali Papan — di Arsip Papan jatuh ke Tabel.
 */
function getEffectiveView(page = state.page) {
  if (page === 'archive' && state.view === 'papan') {
    return 'tabel';
  }
  return state.view;
}

function renderViewSwitch() {
  for (const button of els.viewButtons) {
    const group = button.closest('[data-view-switch]');
    const pageKind = group && group.dataset.viewSwitch === 'archive' ? 'archive' : 'studio';
    button.setAttribute(
      'aria-pressed',
      button.dataset.view === getEffectiveView(pageKind) ? 'true' : 'false',
    );
  }
}

function buildEmptyState({ filtered }) {
  const sticker = filtered
    ? 'Tidak ada hasil // coba longgarkan filter'
    : 'Zine studio // edisi kosong';
  const title = filtered
    ? 'Tidak ada yang cocok.'
    : 'Studio masih kosong. Saatnya bikin edisi pertama.';
  const copy = filtered
    ? 'Coba ganti kata kunci atau longgarkan filter. Mungkin kontennya ada di tahap lain.'
    : 'Mulai dari satu ide mentah. Tulis judulnya, simpan, lalu pecah jadi checklist produksi dan jadwal tayang.';

  const button = filtered
    ? el('button', { type: 'button', class: 'btn', dataset: { action: 'empty-reset' } }, 'Reset Filter')
    : el(
        'button',
        { type: 'button', class: 'btn btn-ink', dataset: { action: 'empty-add' } },
        el('span', { 'aria-hidden': 'true' }, '+'),
        'Tulis Ide Pertama',
      );

  return el(
    'div',
    { class: `empty-state${filtered ? ' is-filtered' : ''}` },
    el('span', { class: 'empty-sticker' }, sticker),
    el('h3', { class: 'empty-title' }, title),
    el('p', { class: 'empty-copy' }, copy),
    button,
  );
}

function buildProgressTrack(progress, label) {
  return el(
    'div',
    {
      class: 'progress-track',
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(progress.percent),
      'aria-valuetext': `${progress.doneCount} dari ${progress.totalCount} langkah selesai (${progress.percent}%)`,
    },
    el('div', { class: 'progress-fill', style: { width: `${progress.percent}%` } }),
  );
}

/**
 * Strip metrik ringkas untuk kartu Fokus/Galeri (Studio & Arsip).
 * Tidak dirender sama sekali bila konten belum punya snapshot maupun pendapatan.
 */
function buildMetricStrip(item) {
  const summary = getItemMetricSummary(item);
  const latest = summary.latest;

  if (!latest && summary.revenue <= 0) {
    return null;
  }

  const strip = el('div', { class: 'metric-strip', 'aria-label': 'Ringkasan metrik terbaru' });

  if (latest) {
    strip.append(
      el('span', { class: 'metric-chip' }, el('strong', {}, formatMetricNumber(latest.views)), ' views'),
      el('span', { class: 'metric-chip' }, el('strong', {}, formatMetricNumber(latest.likes)), ' likes'),
      el('span', { class: 'metric-chip' }, el('strong', {}, formatMetricNumber(latest.comments)), ' komentar'),
      el('span', { class: 'metric-chip metric-chip-date' }, formatShortDate(latest.date)),
    );
  } else {
    strip.append(el('span', { class: 'metric-chip metric-chip-muted' }, 'Belum ada metrik'));
  }

  if (summary.revenue > 0) {
    strip.append(
      el('span', { class: 'metric-chip metric-chip-revenue' }, formatRupiah(summary.revenue)),
    );
  }

  return strip;
}

function buildChecklistPanel(item) {
  const panel = el('div', {
    class: 'checklist-panel',
    id: `checklist-${domSafeId(item.id)}`,
  });

  if (item.checklist.length === 0) {
    panel.append(
      el('p', { class: 'checklist-empty' }, 'Belum ada langkah. Tambah langkah pertama di bawah.'),
    );
  } else {
    const list = el('ul', { class: 'checklist-list' });

    for (const step of item.checklist) {
      const checkboxId = `step-${domSafeId(item.id)}-${domSafeId(step.id)}`;

      const checkbox = el('input', {
        type: 'checkbox',
        class: 'checklist-checkbox',
        id: checkboxId,
        dataset: { action: 'check', id: item.id, checklistId: step.id },
        checked: step.isDone,
      });

      const label = el(
        'label',
        { class: 'checklist-label', for: checkboxId },
        checkbox,
        el('span', {}, step.label),
      );

      const removeButton = el(
        'button',
        {
          type: 'button',
          class: 'checklist-delete',
          dataset: { action: 'remove-checklist', id: item.id, checklistId: step.id },
          'aria-label': `Hapus langkah: ${step.label}`,
          title: 'Hapus langkah',
        },
        '×',
      );

      list.append(
        el(
          'li',
          { class: `checklist-item${step.isDone ? ' is-done' : ''}` },
          label,
          removeButton,
        ),
      );
    }

    panel.append(list);
  }

  const inputId = `new-step-${domSafeId(item.id)}`;
  const form = el(
    'form',
    { class: 'checklist-add-form', dataset: { action: 'add-checklist', id: item.id }, novalidate: '' },
    el('label', { class: 'sr-only', for: inputId }, `Tambah langkah checklist untuk ${item.title}`),
    el('input', {
      type: 'text',
      id: inputId,
      name: 'label',
      maxlength: String(MAX_CHECKLIST_LABEL),
      placeholder: 'Tambah langkah...',
      autocomplete: 'off',
    }),
    el('button', { type: 'submit', class: 'btn btn-small checklist-add-btn' }, '+ Tambah'),
  );

  panel.append(form);
  return panel;
}

function buildCard(item, clashMap, variant = 'focus') {
  const compact = variant === 'board';
  const variantClass =
    variant === 'focus' ? 'card-focus' : compact ? 'card-compact' : 'card-gallery';
  const progress = getProgress(item.checklist);
  const clashCount = isClashing(item, clashMap) ? clashMap[item.targetDate] : 0;
  const isExpanded = state.expanded.has(item.id);
  const hasDate = isValidDateString(item.targetDate);
  const archiveSuggested = shouldSuggestArchive(item);

  const top = el('div', { class: 'card-top' });
  top.append(
    el('span', { class: 'tag tag-platform' }, item.platform),
    el('span', { class: `tag tag-status status-${item.status}` }, STATUS_LABELS[item.status]),
  );

  if (clashCount >= 2) {
    top.append(
      el(
        'span',
        {
          class: 'tag tag-clash',
          title: `${clashCount} konten aktif dijadwalkan di tanggal yang sama`,
        },
        `PADAT! ${clashCount}`,
      ),
    );
  }

  if (archiveSuggested) {
    top.append(
      el(
        'span',
        {
          class: 'tag tag-archive-suggest',
          title: `Sudah ${ARCHIVE_SUGGEST_AFTER_DAYS}+ hari sejak tanggal tayang — siap dievaluasi lalu diarsipkan.`,
        },
        'Siap diarsipkan',
      ),
    );
  }

  const titleButton = el(
    'button',
    {
      type: 'button',
      class: 'card-title',
      dataset: { action: 'detail', id: item.id },
      'aria-label': `Lihat detail: ${item.title}`,
    },
    item.title,
  );

  const dateNode = el(
    'span',
    {
      class: `card-date${hasDate ? '' : ' is-empty'}${clashCount >= 2 ? ' is-clash' : ''}`,
    },
    hasDate ? formatLongDate(item.targetDate) : 'Belum dijadwalkan',
  );

  const metaLine = el(
    'div',
    { class: 'card-meta-line' },
    el('span', { class: 'card-format' }, item.format),
    el('span', { 'aria-hidden': 'true' }, '•'),
    dateNode,
  );

  const children = [top, titleButton, metaLine];

  if (!compact && typeof item.hook === 'string' && item.hook.trim() !== '') {
    children.push(el('p', { class: 'card-hook' }, `“${item.hook}”`));
  }

  children.push(
    el(
      'div',
      { class: 'card-progress' },
      el(
        'div',
        { class: 'progress-meta' },
        el('span', {}, 'Checklist'),
        el('span', {}, `${progress.doneCount}/${progress.totalCount} · ${progress.percent}%`),
      ),
      buildProgressTrack(progress, `Progres checklist ${item.title}`),
    ),
  );

  // Strip metrik hanya di Fokus & Galeri (Papan tetap ringkas).
  if (!compact) {
    const metricStrip = buildMetricStrip(item);
    if (metricStrip) {
      children.push(metricStrip);
    }
  }

  // Checklist inline hanya di Fokus; Galeri/Papan mengandalkan dialog Detail.
  if (variant === 'focus') {
    children.push(
      el(
        'button',
        {
          type: 'button',
          class: 'checklist-toggle',
          dataset: { action: 'toggle-checklist', id: item.id },
          'aria-expanded': isExpanded ? 'true' : 'false',
          'aria-controls': `checklist-${domSafeId(item.id)}`,
        },
        el('span', {}, isExpanded ? 'Tutup checklist' : 'Checklist produksi'),
        el('span', { 'aria-hidden': 'true' }, isExpanded ? '▴' : '▾'),
      ),
    );

    if (isExpanded) {
      children.push(buildChecklistPanel(item));
    }
  }

  const nextStatus = STATUSES[STATUSES.indexOf(item.status) + 1] || null;
  const actions = el('div', { class: 'card-actions' });

  if (nextStatus) {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-advance',
          dataset: { action: 'advance', id: item.id },
          title: `Pindahkan ke ${STATUS_LABELS[nextStatus]}`,
        },
        `Lanjut ke ${STATUS_LABELS[nextStatus]} →`,
      ),
    );
  }

  if (item.status === 'published') {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-archive',
          dataset: { action: 'archive', id: item.id },
          'aria-label': `Arsipkan konten: ${item.title}`,
          title: 'Pindahkan ke Arsip',
        },
        'Arsipkan',
      ),
    );
  }

  actions.append(
    el(
      'button',
      { type: 'button', class: 'btn btn-small', dataset: { action: 'detail', id: item.id } },
      'Detail',
    ),
  );

  if (variant === 'focus') {
    actions.append(
      el(
        'button',
        { type: 'button', class: 'btn btn-small', dataset: { action: 'edit', id: item.id } },
        'Edit',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-danger',
          dataset: { action: 'delete', id: item.id },
        },
        'Hapus',
      ),
    );
  }

  children.push(actions);

  return el(
    'article',
    {
      class: `content-card ${variantClass} status-${item.status}`,
      dataset: { id: item.id, variant },
    },
    children,
  );
}

function buildGallery(items, clashMap) {
  return el(
    'div',
    { class: 'content-gallery' },
    items.map((item) => buildCard(item, clashMap, 'galeri')),
  );
}

function buildTableActions(item) {
  const nextStatus = STATUSES[STATUSES.indexOf(item.status) + 1] || null;
  const actions = el('div', { class: 'table-actions' });

  if (nextStatus) {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-advance',
          dataset: { action: 'advance', id: item.id },
          title: `Pindahkan ke ${STATUS_LABELS[nextStatus]}`,
          'aria-label': `Lanjutkan ${item.title} ke ${STATUS_LABELS[nextStatus]}`,
        },
        `Lanjut ke ${STATUS_LABELS[nextStatus]} →`,
      ),
    );
  }

  if (item.status === 'published') {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-archive',
          dataset: { action: 'archive', id: item.id },
          'aria-label': `Arsipkan konten: ${item.title}`,
          title: 'Pindahkan ke Arsip',
        },
        'Arsipkan',
      ),
    );
  }

  actions.append(
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-small',
        dataset: { action: 'detail', id: item.id },
        'aria-label': `Lihat detail: ${item.title}`,
      },
      'Detail',
    ),
  );

  return actions;
}

function buildMetricTableCell(item) {
  const summary = getItemMetricSummary(item);
  const latest = summary.latest;
  let content;

  if (latest) {
    content = [
      el(
        'span',
        { class: 'metric-line metric-line-main' },
        el('strong', {}, formatMetricNumber(latest.views)),
        ' views',
      ),
      el(
        'span',
        { class: 'metric-line metric-line-sub' },
        `${formatMetricNumber(latest.likes)} likes · ${formatMetricNumber(latest.comments)} komentar`,
      ),
      el(
        'span',
        { class: 'metric-line metric-line-date' },
        `Snapshot ${formatShortDate(latest.date)}`,
      ),
    ];
  } else {
    content = el('span', { class: 'metric-empty' }, 'Belum ada metrik');
  }

  return el(
    'td',
    { dataset: { label: 'Metrik' } },
    el('div', { class: 'table-cell table-metric' }, content),
  );
}

function buildRevenueTableCell(item) {
  const revenue = getItemMetricSummary(item).revenue;

  return el(
    'td',
    { dataset: { label: 'Pendapatan' } },
    el(
      'div',
      { class: 'table-cell table-revenue' },
      el(
        'span',
        { class: `revenue-value${revenue > 0 ? '' : ' is-empty'}` },
        revenue > 0 ? formatRupiah(revenue) : '—',
      ),
    ),
  );
}

function buildTable(items, clashMap) {
  const table = el('table', { class: 'content-table content-table-studio' });
  table.append(el('caption', { class: 'sr-only' }, 'Tabel konten studio'));

  const headRow = el('tr');
  const columns = [
    ['Judul konten', 'col-title'],
    ['Status', 'col-status'],
    ['Tanggal', 'col-date'],
    ['Progres', 'col-progress'],
    ['Metrik', 'col-metric'],
    ['Pendapatan', 'col-revenue'],
    ['Aksi', 'col-actions'],
  ];
  for (const [label, className] of columns) {
    headRow.append(el('th', { scope: 'col', class: className }, label));
  }
  table.append(el('thead', {}, headRow));

  const tbody = el('tbody');
  for (const item of items) {
    const clashCount = isClashing(item, clashMap) ? clashMap[item.targetDate] : 0;
    const progress = getProgress(item.checklist);
    const hasDate = isValidDateString(item.targetDate);
    const archiveSuggested = shouldSuggestArchive(item);

    const row = el('tr', {
      class: `content-row status-${item.status}`,
      dataset: { id: item.id },
    });

    const titleCell = el('th', {
      scope: 'row',
      class: 'table-title-cell',
    });
    titleCell.append(
      el(
        'button',
        {
          type: 'button',
          class: 'card-title table-title',
          dataset: { action: 'detail', id: item.id },
          'aria-label': `Lihat detail: ${item.title}`,
        },
        item.title,
      ),
      el('span', { class: 'table-sub' }, `${item.platform} · ${item.format}`),
    );

    const flags = el('span', { class: 'table-flags' });
    if (clashCount >= 2) {
      flags.append(
        el(
          'span',
          {
            class: 'tag tag-clash',
            title: `${clashCount} konten aktif dijadwalkan di tanggal yang sama`,
          },
          `PADAT! ${clashCount}`,
        ),
      );
    }
    if (archiveSuggested) {
      flags.append(
        el(
          'span',
          {
            class: 'tag tag-archive-suggest',
            title: `Sudah ${ARCHIVE_SUGGEST_AFTER_DAYS}+ hari sejak tanggal tayang — siap dievaluasi lalu diarsipkan.`,
          },
          'Siap diarsipkan',
        ),
      );
    }
    if (flags.childElementCount > 0) {
      titleCell.append(flags);
    }
    row.append(titleCell);

    row.append(
      el(
        'td',
        { dataset: { label: 'Status' } },
        el(
          'div',
          { class: 'table-cell' },
          el(
            'span',
            { class: `tag tag-status status-${item.status}` },
            STATUS_LABELS[item.status],
          ),
        ),
      ),
    );

    row.append(
      el(
        'td',
        { dataset: { label: 'Tanggal' } },
        el(
          'div',
          { class: 'table-cell' },
          el(
            'span',
            {
              class: `tag table-date-tag${hasDate ? '' : ' is-empty'}${clashCount >= 2 ? ' is-clash' : ''}`,
            },
            hasDate ? formatLongDate(item.targetDate) : 'Belum dijadwalkan',
          ),
        ),
      ),
    );

    row.append(
      el(
        'td',
        { dataset: { label: 'Progres' } },
        el(
          'div',
          { class: 'table-cell table-progress' },
          el(
            'div',
            { class: 'progress-meta' },
            el('span', {}, 'Checklist'),
            el('span', {}, `${progress.doneCount}/${progress.totalCount} · ${progress.percent}%`),
          ),
          buildProgressTrack(progress, `Progres checklist ${item.title}`),
        ),
      ),
    );

    row.append(buildMetricTableCell(item), buildRevenueTableCell(item));

    row.append(
      el(
        'td',
        { dataset: { label: 'Aksi' } },
        el('div', { class: 'table-cell' }, buildTableActions(item)),
      ),
    );

    tbody.append(row);
  }

  table.append(tbody);
  return el('div', { class: 'table-shell' }, table);
}

function buildBoard(visibleItems, clashMap, isFiltering) {
  const board = el('div', { class: 'board' });

  for (const status of STATUSES) {
    const columnItems = visibleItems.filter((item) => item.status === status);
    const body = el('div', { class: 'column-body' });

    if (columnItems.length === 0) {
      body.append(
        el(
          'p',
          { class: 'column-empty' },
          isFiltering
            ? 'Tidak ada yang cocok di tahap ini.'
            : 'Belum ada konten di tahap ini.',
        ),
      );
    } else {
      const showAll = state.filters.status === status;
      const shownItems = showAll
        ? columnItems
        : columnItems.slice(0, COLUMN_PREVIEW_LIMIT);

      for (const item of shownItems) {
        body.append(buildCard(item, clashMap, 'board'));
      }

      if (shownItems.length < columnItems.length) {
        const remaining = columnItems.length - shownItems.length;
        body.append(
          el(
            'button',
            {
              type: 'button',
              class: 'column-more',
              dataset: { action: 'show-all-column', status },
              'aria-label': `Tampilkan ${remaining} konten ${STATUS_LABELS[status]} lainnya`,
            },
            `+${remaining} lainnya`,
          ),
        );
      }
    }

    const addButton = el(
      'button',
      {
        type: 'button',
        class: 'column-add',
        dataset: { action: 'add', status },
        'aria-label': `Tambah konten di tahap ${STATUS_LABELS[status]}`,
        title: `Tambah konten di tahap ${STATUS_LABELS[status]}`,
      },
      '+',
    );

    const header = el(
      'div',
      { class: 'column-head' },
      el(
        'div',
        { class: 'column-heading' },
        el('h3', { class: 'column-title' }, STATUS_LABELS[status]),
        el('p', { class: 'column-desc' }, STATUS_DESCRIPTIONS[status]),
      ),
      el(
        'div',
        { class: 'column-tools' },
        el(
          'span',
          {
            class: 'column-count',
            'aria-label': `${columnItems.length} konten ditampilkan di tahap ${STATUS_LABELS[status]}`,
          },
          String(columnItems.length),
        ),
        addButton,
      ),
    );

    board.append(
      el(
        'section',
        {
          class: 'column',
          dataset: { status },
          'aria-label': `Tahap ${STATUS_LABELS[status]}`,
        },
        header,
        body,
      ),
    );
  }

  const hint = el(
    'p',
    { class: 'board-swipe-hint' },
    'Geser papan ke kiri/kanan untuk lihat semua tahap →',
  );

  return [hint, el('div', { class: 'board-scroll' }, board)];
}

function updateBoardHint() {
  const scroll = els.contentArea.querySelector('.board-scroll');
  const hint = els.contentArea.querySelector('.board-swipe-hint');
  if (!scroll || !hint) {
    return;
  }

  hint.hidden = scroll.scrollWidth <= scroll.clientWidth + 1;
}

function renderWorkspace() {
  const { active, archived } = splitItemsByArchive(state.items);
  els.navStudioCount.textContent = String(active.length);
  els.navArchiveCount.textContent = String(archived.length);
  els.navReportCount.textContent = String(getReportSummary(state.items).trackedCount);

  els.studioView.hidden = state.page !== 'studio';
  els.archiveView.hidden = state.page !== 'archive';
  els.reportView.hidden = state.page !== 'laporan';

  for (const tab of els.workspaceTabs) {
    tab.setAttribute('aria-pressed', tab.dataset.page === state.page ? 'true' : 'false');
  }
}

function renderContent() {
  const previousBoard = els.contentArea.querySelector('.board-scroll');
  const previousScrollLeft = previousBoard ? previousBoard.scrollLeft : 0;

  const { active: activeItems } = splitItemsByArchive(state.items);
  const total = activeItems.length;
  const visibleItems = getFilteredItems(activeItems, state.filters);
  const filtering = hasActiveFilters();

  if (total === 0) {
    els.resultCount.textContent = 'Belum ada konten di studio';
  } else if (filtering) {
    els.resultCount.textContent = `Menampilkan ${visibleItems.length} dari ${total} konten`;
  } else {
    els.resultCount.textContent = `${total} konten di studio`;
  }

  if (total === 0) {
    els.contentArea.replaceChildren(buildEmptyState({ filtered: false }));
    return;
  }

  if (visibleItems.length === 0) {
    els.contentArea.replaceChildren(buildEmptyState({ filtered: true }));
    return;
  }

  const clashMap = getClashMap(activeItems);
  const effectiveView = getEffectiveView('studio');

  if (effectiveView === 'papan') {
    const nodes = buildBoard(visibleItems, clashMap, filtering);
    els.contentArea.replaceChildren(...nodes);
    const nextBoard = els.contentArea.querySelector('.board-scroll');
    if (nextBoard && previousBoard) {
      nextBoard.scrollLeft = previousScrollLeft;
    }
    updateBoardHint();
  } else if (effectiveView === 'tabel') {
    els.contentArea.replaceChildren(buildTable(visibleItems, clashMap));
  } else if (effectiveView === 'galeri') {
    els.contentArea.replaceChildren(buildGallery(visibleItems, clashMap));
  } else {
    const list = el(
      'div',
      { class: 'content-list' },
      visibleItems.map((item) => buildCard(item, clashMap, 'focus')),
    );
    els.contentArea.replaceChildren(list);
  }
}

function buildArchiveEmpty({ filtered }) {
  const sticker = filtered
    ? 'Lemari arsip // filter terlalu ketat'
    : 'Lemari arsip // masih rapi kosong';
  const title = filtered ? 'Tidak ada arsip yang cocok.' : 'Arsip masih kosong.';
  const copy = filtered
    ? 'Coba longgarkan pencarian atau filter platform/format di atas.'
    : 'Konten Published yang sudah selesai dipantau bisa dipindahkan ke sini supaya Papan Studio tetap lega.';

  const actions = el('div', { class: 'empty-actions' });

  if (filtered) {
    actions.append(
      el(
        'button',
        { type: 'button', class: 'btn', dataset: { action: 'archive-empty-reset' } },
        'Reset Filter Arsip',
      ),
    );
  } else {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-ink',
          dataset: { action: 'archive-empty-published' },
        },
        'Lihat Konten Published',
      ),
    );
  }

  return el(
    'div',
    { class: `empty-state archive-empty${filtered ? ' is-filtered' : ''}` },
    el('span', { class: 'empty-sticker' }, sticker),
    el('h3', { class: 'empty-title' }, title),
    el('p', { class: 'empty-copy' }, copy),
    actions,
  );
}

function buildArchiveCard(item, variant = 'focus') {
  const progress = getProgress(item.checklist);
  const hasDate = isValidDateString(item.targetDate);

  const top = el(
    'div',
    { class: 'card-top archive-card-top' },
    el('span', { class: 'tag tag-platform' }, item.platform),
    el('span', { class: 'tag' }, item.format),
    el('span', { class: 'tag tag-archived' }, 'Arsip'),
  );

  const titleButton = el(
    'button',
    {
      type: 'button',
      class: 'card-title archive-title',
      dataset: { action: 'detail', id: item.id },
      'aria-label': `Lihat detail: ${item.title}`,
    },
    item.title,
  );

  const meta = el(
    'div',
    { class: 'archive-meta' },
    el(
      'span',
      { class: 'archive-meta-item' },
      el('strong', {}, 'Terbit'),
      ` ${hasDate ? formatLongDate(item.targetDate) : '-'}`,
    ),
    el(
      'span',
      { class: 'archive-meta-item' },
      el('strong', {}, 'Diarsipkan'),
      ` ${formatArchiveDate(item.archivedAt)}`,
    ),
    el(
      'span',
      { class: 'archive-meta-item' },
      el('strong', {}, 'Checklist'),
      ` ${progress.doneCount}/${progress.totalCount} · ${progress.percent}%`,
    ),
  );

  const children = [top, titleButton, meta];

  if (typeof item.hook === 'string' && item.hook.trim() !== '') {
    children.push(el('p', { class: 'archive-hook' }, `“${item.hook}”`));
  }

  const metricStrip = buildMetricStrip(item);
  if (metricStrip) {
    children.push(metricStrip);
  }

  children.push(
    el(
      'div',
      { class: 'archive-actions' },
      el(
        'button',
        { type: 'button', class: 'btn btn-small', dataset: { action: 'detail', id: item.id } },
        'Detail',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-ink',
          dataset: { action: 'restore', id: item.id },
          'aria-label': `Kembalikan ke Studio: ${item.title}`,
        },
        'Kembalikan ke Studio',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-danger',
          dataset: { action: 'delete', id: item.id },
          'aria-label': `Hapus dari arsip: ${item.title}`,
        },
        'Hapus',
      ),
    ),
  );

  return el(
    'article',
    {
      class: `archive-card${variant === 'galeri' ? ' is-galeri' : ''}`,
      dataset: { id: item.id, variant },
    },
    children,
  );
}

function buildArchiveTableActions(item) {
  const actions = el('div', { class: 'table-actions' });
  actions.append(
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-small',
        dataset: { action: 'detail', id: item.id },
        'aria-label': `Lihat detail: ${item.title}`,
      },
      'Detail',
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-small btn-ink',
        dataset: { action: 'restore', id: item.id },
        'aria-label': `Kembalikan ke Studio: ${item.title}`,
      },
      'Kembalikan ke Studio',
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'btn btn-small btn-danger',
        dataset: { action: 'delete', id: item.id },
        'aria-label': `Hapus dari arsip: ${item.title}`,
      },
      'Hapus',
    ),
  );
  return actions;
}

function buildArchiveTable(items) {
  const table = el('table', { class: 'content-table content-table-archive' });
  table.append(el('caption', { class: 'sr-only' }, 'Tabel konten arsip'));

  const headRow = el('tr');
  const columns = [
    ['Judul konten', 'col-title'],
    ['Diarsipkan', 'col-archived'],
    ['Terbit', 'col-published'],
    ['Progres', 'col-progress'],
    ['Metrik', 'col-metric'],
    ['Pendapatan', 'col-revenue'],
    ['Aksi', 'col-actions'],
  ];
  for (const [label, className] of columns) {
    headRow.append(el('th', { scope: 'col', class: className }, label));
  }
  table.append(el('thead', {}, headRow));

  const tbody = el('tbody');
  for (const item of items) {
    const progress = getProgress(item.checklist);
    const hasDate = isValidDateString(item.targetDate);
    const hook = typeof item.hook === 'string' ? item.hook.trim() : '';

    const row = el('tr', {
      class: 'content-row archive-row status-published',
      dataset: { id: item.id },
    });

    const titleCell = el('th', { scope: 'row', class: 'table-title-cell' });
    titleCell.append(
      el(
        'button',
        {
          type: 'button',
          class: 'card-title table-title',
          dataset: { action: 'detail', id: item.id },
          'aria-label': `Lihat detail: ${item.title}`,
        },
        item.title,
      ),
      el('span', { class: 'table-sub' }, `${item.platform} · ${item.format}`),
    );
    if (hook !== '') {
      titleCell.append(el('span', { class: 'table-hook' }, `“${hook}”`));
    }
    titleCell.append(
      el(
        'span',
        { class: 'table-flags' },
        el('span', { class: 'tag tag-archived' }, 'Arsip'),
      ),
    );
    row.append(titleCell);

    row.append(
      el(
        'td',
        { dataset: { label: 'Diarsipkan' } },
        el(
          'div',
          { class: 'table-cell table-date-text' },
          formatArchiveDate(item.archivedAt),
        ),
      ),
    );

    row.append(
      el(
        'td',
        { dataset: { label: 'Terbit' } },
        el(
          'div',
          { class: 'table-cell' },
          el(
            'span',
            { class: `tag table-date-tag${hasDate ? '' : ' is-empty'}` },
            hasDate ? formatLongDate(item.targetDate) : 'Belum dijadwalkan',
          ),
        ),
      ),
    );

    row.append(
      el(
        'td',
        { dataset: { label: 'Progres' } },
        el(
          'div',
          { class: 'table-cell table-progress' },
          el(
            'div',
            { class: 'progress-meta' },
            el('span', {}, 'Checklist'),
            el('span', {}, `${progress.doneCount}/${progress.totalCount} · ${progress.percent}%`),
          ),
          buildProgressTrack(progress, `Progres checklist ${item.title}`),
        ),
      ),
    );

    row.append(buildMetricTableCell(item), buildRevenueTableCell(item));

    row.append(
      el(
        'td',
        { dataset: { label: 'Aksi' } },
        el('div', { class: 'table-cell' }, buildArchiveTableActions(item)),
      ),
    );

    tbody.append(row);
  }

  table.append(tbody);
  return el('div', { class: 'table-shell' }, table);
}

function buildArchiveSessions(archivedItems, view = 'focus') {
  const groups = new Map();

  for (const item of archivedItems) {
    const session = getArchiveSession(item.archivedAt);
    if (!groups.has(session.key)) {
      groups.set(session.key, { key: session.key, label: session.label, items: [] });
    }
    groups.get(session.key).items.push(item);
  }

  const container = el('div', { class: 'archive-sessions' });

  for (const group of groups.values()) {
    const headingId = `archive-session-${domSafeId(group.key)}`;
    container.append(
      el(
        'section',
        { class: 'archive-session', 'aria-labelledby': headingId },
        el(
          'header',
          { class: 'archive-session-head' },
          el(
            'div',
            { class: 'archive-session-heading' },
            el('span', { class: 'archive-session-kicker' }, 'LEMARI EDISI'),
            el('h3', { class: 'archive-session-title', id: headingId }, group.label),
          ),
          el(
            'span',
            { class: 'archive-session-count' },
            `${group.items.length} konten`,
          ),
        ),
        view === 'tabel'
          ? el(
              'div',
              { class: 'archive-session-table' },
              buildArchiveTable(group.items),
            )
          : el(
              'div',
              { class: `archive-session-list${view === 'galeri' ? ' is-galeri' : ''}` },
              group.items.map((item) => buildArchiveCard(item, view)),
            ),
      ),
    );
  }

  return container;
}

function renderArchive() {
  const { archived } = splitItemsByArchive(state.items);
  const filtered = getFilteredArchiveItems(state.items, state.archiveFilters);
  const filtering = hasActiveArchiveFilters();
  const sessionCount = new Set(
    archived.map((item) => getArchiveSession(item.archivedAt).key),
  ).size;

  els.archiveTotalCount.textContent = String(archived.length);
  els.archiveSessionCount.textContent = String(sessionCount);
  els.archiveReset.disabled = !filtering;

  if (archived.length === 0) {
    els.archiveResultCount.textContent = 'Belum ada arsip';
    els.archiveContent.replaceChildren(buildArchiveEmpty({ filtered: false }));
    return;
  }

  els.archiveResultCount.textContent = filtering
    ? `Menampilkan ${filtered.length} dari ${archived.length} arsip`
    : `${archived.length} arsip tersimpan`;

  if (filtered.length === 0) {
    els.archiveContent.replaceChildren(buildArchiveEmpty({ filtered: true }));
    return;
  }

  els.archiveContent.replaceChildren(
    buildArchiveSessions(filtered, getEffectiveView('archive')),
  );
}

/* ------------------------------------------------ laporan & evaluasi (v0.4) */

function buildReportStat(label, value, modifier = '') {
  return el(
    'div',
    { class: `report-stat${modifier ? ` ${modifier}` : ''}` },
    el('span', { class: 'report-stat-label' }, label),
    el('strong', { class: 'report-stat-value' }, value),
  );
}

function buildPlatformReportTable(summary, rows) {
  const table = el('table', { class: 'content-table report-table report-table-platform' });
  table.append(el('caption', { class: 'sr-only' }, 'Rapor metrik per platform'));

  const headRow = el('tr');
  for (const [label, className] of [
    ['Platform', 'col-platform'],
    ['Konten terukur', 'col-count'],
    ['Views', 'col-views'],
    ['Likes', 'col-likes'],
    ['Komentar', 'col-comments'],
    ['Interaksi', 'col-rate'],
    ['Pendapatan', 'col-revenue'],
  ]) {
    headRow.append(el('th', { scope: 'col', class: className }, label));
  }
  table.append(el('thead', {}, headRow));

  const tbody = el('tbody');
  for (const row of rows) {
    const tr = el('tr', { class: 'report-row' });
    tr.append(
      el(
        'th',
        { scope: 'row', class: 'report-row-title' },
        el('span', { class: 'tag tag-platform' }, row.platform),
      ),
      el(
        'td',
        { dataset: { label: 'Konten' } },
        el('span', { class: 'report-cell-value' }, `${row.trackedCount}/${row.count}`),
      ),
      el(
        'td',
        { dataset: { label: 'Views' } },
        el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(row.views)),
      ),
      el(
        'td',
        { dataset: { label: 'Likes' } },
        el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(row.likes)),
      ),
      el(
        'td',
        { dataset: { label: 'Komentar' } },
        el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(row.comments)),
      ),
      el(
        'td',
        { dataset: { label: 'Interaksi' } },
        el('span', { class: 'report-cell-value report-num' }, formatEngagementRate(row.engagementRate)),
      ),
      el(
        'td',
        { dataset: { label: 'Pendapatan' } },
        el('span', { class: 'report-cell-value report-num' }, formatRupiah(row.revenue)),
      ),
    );
    tbody.append(tr);
  }
  table.append(tbody);

  const totalRow = el('tr', { class: 'report-total-row' });
  totalRow.append(
    el('th', { scope: 'row', class: 'report-row-title' }, 'Total'),
    el(
      'td',
      { dataset: { label: 'Konten' } },
      el('span', { class: 'report-cell-value' }, `${summary.trackedCount}/${summary.totalItems}`),
    ),
    el(
      'td',
      { dataset: { label: 'Views' } },
      el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(summary.views)),
    ),
    el(
      'td',
      { dataset: { label: 'Likes' } },
      el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(summary.likes)),
    ),
    el(
      'td',
      { dataset: { label: 'Komentar' } },
      el('span', { class: 'report-cell-value report-num' }, formatMetricNumber(summary.comments)),
    ),
    el(
      'td',
      { dataset: { label: 'Interaksi' } },
      el('span', { class: 'report-cell-value report-num' }, formatEngagementRate(summary.engagementRate)),
    ),
    el(
      'td',
      { dataset: { label: 'Pendapatan' } },
      el('span', { class: 'report-cell-value report-num' }, formatRupiah(summary.revenue)),
    ),
  );
  table.append(el('tfoot', {}, totalRow));

  return el('div', { class: 'table-shell report-table-shell' }, table);
}

function buildContentReportTable(items) {
  const table = el('table', { class: 'content-table report-table report-table-content' });
  table.append(el('caption', { class: 'sr-only' }, 'Rapor metrik per konten'));

  const headRow = el('tr');
  for (const [label, className] of [
    ['Judul konten', 'col-title'],
    ['Snapshot', 'col-snapshot'],
    ['Views', 'col-views'],
    ['Likes', 'col-likes'],
    ['Komentar', 'col-comments'],
    ['Interaksi', 'col-rate'],
    ['Pendapatan', 'col-revenue'],
    ['Evaluasi', 'col-evaluation'],
  ]) {
    headRow.append(el('th', { scope: 'col', class: className }, label));
  }
  table.append(el('thead', {}, headRow));

  const tbody = el('tbody');
  for (const item of sortReportItems(items)) {
    const summary = getItemMetricSummary(item);
    const latest = summary.latest;
    const archived = isArchivedItem(item);
    const evaluation = typeof item.evaluation === 'string' ? item.evaluation.trim() : '';

    const row = el('tr', { class: `report-row status-${item.status}` });

    const titleCell = el('th', { scope: 'row', class: 'table-title-cell report-title-cell' });
    titleCell.append(
      el(
        'button',
        {
          type: 'button',
          class: 'card-title table-title',
          dataset: { action: 'detail', id: item.id },
          'aria-label': `Lihat detail: ${item.title}`,
        },
        item.title,
      ),
      el('span', { class: 'table-sub' }, `${item.platform} · ${item.format}`),
      el(
        'span',
        { class: 'table-flags' },
        el('span', { class: `tag tag-status status-${item.status}` }, STATUS_LABELS[item.status]),
        archived ? el('span', { class: 'tag tag-archived' }, 'Arsip') : null,
      ),
    );
    row.append(titleCell);

    const buildCell = (label, value, extraClass = '') =>
      el(
        'td',
        { dataset: { label } },
        el(
          'span',
          { class: `report-cell-value${extraClass ? ` ${extraClass}` : ''}` },
          value,
        ),
      );

    const evaluationCell = buildCell(
      'Evaluasi',
      evaluation === '' ? '—' : shorten(evaluation, 90),
      evaluation === '' ? 'report-evaluation is-empty' : 'report-evaluation',
    );
    if (evaluation !== '') {
      evaluationCell.title = evaluation;
    }

    row.append(
      buildCell('Snapshot', latest ? formatShortDate(latest.date) : 'Belum ada'),
      buildCell('Views', latest ? formatMetricNumber(latest.views) : '—', 'report-num'),
      buildCell('Likes', latest ? formatMetricNumber(latest.likes) : '—', 'report-num'),
      buildCell('Komentar', latest ? formatMetricNumber(latest.comments) : '—', 'report-num'),
      buildCell('Interaksi', latest ? formatEngagementRate(summary.rate) : '—', 'report-num'),
      buildCell(
        'Pendapatan',
        summary.revenue > 0 ? formatRupiah(summary.revenue) : '—',
        'report-num',
      ),
      evaluationCell,
    );
    tbody.append(row);
  }
  table.append(tbody);

  return el('div', { class: 'table-shell report-table-shell' }, table);
}

function buildReport() {
  const items = state.items;
  const summary = getReportSummary(items);

  if (items.length === 0) {
    return el(
      'div',
      { class: 'empty-state report-empty' },
      el('span', { class: 'empty-sticker' }, 'Rapor kosong'),
      el('h3', { class: 'empty-title' }, 'Belum Ada Konten untuk Dilaporkan'),
      el(
        'p',
        { class: 'empty-copy' },
        'Tambahkan konten pertamamu di Studio, lalu catat snapshot metrik lewat tombol Detail untuk mengisi laporan ini.',
      ),
      el(
        'button',
        { type: 'button', class: 'btn btn-ink', dataset: { action: 'report-add' } },
        '+ Tambah Konten Baru',
      ),
    );
  }

  const stats = el(
    'div',
    { class: 'report-stats' },
    buildReportStat('Total views', formatMetricNumber(summary.views), 'report-stat-views'),
    buildReportStat('Total likes', formatMetricNumber(summary.likes), 'report-stat-likes'),
    buildReportStat('Total komentar', formatMetricNumber(summary.comments), 'report-stat-comments'),
    buildReportStat('Tingkat interaksi', formatEngagementRate(summary.engagementRate), 'report-stat-rate'),
    buildReportStat('Total pendapatan', formatRupiah(summary.revenue), 'report-stat-revenue'),
    buildReportStat('Konten terukur', `${summary.trackedCount}/${summary.totalItems}`, 'report-stat-tracked'),
  );

  const note = el(
    'p',
    { class: 'report-note' },
    summary.snapshotCount === 0
      ? 'Belum ada snapshot metrik. Buka Detail konten di Studio atau Arsip untuk mencatat snapshot pertama.'
      : `${summary.snapshotCount} snapshot tercatat di ${summary.trackedCount} konten · ${summary.monetizedCount} konten punya pendapatan · semua angka memakai snapshot terbaru tiap konten.`,
  );

  const platformBlock = el(
    'section',
    { class: 'report-block', 'aria-labelledby': 'report-platform-title' },
    el(
      'div',
      { class: 'report-block-head' },
      el('h3', { id: 'report-platform-title' }, 'Rapor per Platform'),
      el('p', { class: 'report-block-note' }, 'Diurutkan dari views terbesar'),
    ),
    buildPlatformReportTable(summary, getPlatformReport(items)),
  );

  const contentBlock = el(
    'section',
    { class: 'report-block', 'aria-labelledby': 'report-content-title' },
    el(
      'div',
      { class: 'report-block-head' },
      el('h3', { id: 'report-content-title' }, 'Rapor per Konten'),
      el('p', { class: 'report-block-note' }, 'Klik judul untuk membuka Detail & tracker'),
    ),
    buildContentReportTable(items),
  );

  return el('div', { class: 'report-body' }, stats, note, platformBlock, contentBlock);
}

function renderReport() {
  renderSyncPanel();
  if (!els.reportContent) {
    return;
  }

  els.reportContent.replaceChildren(buildReport());
}

function updateFloatingTop() {
  if (!els.floatingTop || !els.siteFooter) {
    return;
  }

  const footerRect = els.siteFooter.getBoundingClientRect();
  const footerInView = footerRect.top < window.innerHeight - 4 && footerRect.bottom > 0;
  const show = window.scrollY > 640 && !footerInView;
  els.floatingTop.hidden = !show;
}

function renderAll() {
  renderWorkspace();
  renderSummary();
  renderViewSwitch();
  renderContent();
  renderArchive();
  renderReport();
  updateFilterUi();
  updateFloatingTop();
}

function setWorkspacePage(page) {
  const nextPage =
    page === 'archive' || page === 'laporan' ? page : 'studio';
  if (state.page === nextPage) {
    return;
  }

  state.page = nextPage;
  renderAll();
  playSfx('open');
  pulseFx(getActiveWorkspacePanel());
}

/* --------------------------------------------------------------- toasts */

function commitItems(nextItems, { successMessage = null, sound = 'success' } = {}) {
  const previousItems = state.items;
  const user = state.user;

  if (!supabase || !user) {
    showToast('Sesi cloud belum siap. Tunggu sebentar atau muat ulang halaman.', 'error');
    return false;
  }

  // Optimistis: UI langsung memakai state baru, lalu selisihnya disimpan
  // berurutan ke Supabase. Kegagalan jaringan tidak menghilangkan data di layar.
  state.items = nextItems;
  renderAll();

  enqueueCloudWrite(() => saveItemsDiff(supabase, user.id, previousItems, nextItems)).catch((error) => {
    showToast(
      `Perubahan ada di memori, tapi gagal disimpan ke cloud: ${error.message}`,
      'error',
      7500,
    );
  });

  if (successMessage) {
    showToast(successMessage, 'success');
    playSfx(sound);
    if (sound !== 'delete') {
      spawnSparkles();
    }
  }

  return true;
}

/* --------------------------------------------------------------- modals */

function syncBodyModalState() {
  const anyOpen = Array.from(document.querySelectorAll('dialog[open]')).length > 0;
  document.body.classList.toggle('modal-open', anyOpen);
}

function showDialog(dialog, opener = null) {
  dialog._returnFocus = opener instanceof HTMLElement ? opener : null;
  if (!dialog.open) {
    dialog.showModal();
  }
  syncBodyModalState();
  playSfx('open');
}

function closeDialog(dialog) {
  if (dialog.open) {
    dialog.close();
  }
  // Event `close` native berjalan asinkron; sinkronkan kelas body langsung
  // supaya scroll halaman tidak terkunci lebih lama dari seharusnya.
  syncBodyModalState();
}

/**
 * Mengembalikan fokus ke pemicu dialog saat dialog ditutup lewat Esc, tombol
 * tutup, atau backdrop. Tidak dilakukan bila alur lain sudah memindahkan fokus
 * (mis. simpan konten, arsipkan, atau lanjut ke dialog Edit).
 */
function restoreDialogFocus(dialog) {
  const target = dialog._returnFocus;
  dialog._returnFocus = null;

  const active = document.activeElement;
  const focusIsIdle = !active || active === document.body || active === document.documentElement;

  if (focusIsIdle && target instanceof HTMLElement && target.isConnected) {
    target.focus({ preventScroll: true });
  }
}

function clearFieldError(name) {
  const field = FORM_FIELDS.find((entry) => entry.name === name);
  if (!field) {
    return;
  }

  field.error.textContent = '';
  field.error.hidden = true;
  field.input.removeAttribute('aria-invalid');
  els.formGeneralError.hidden = true;
}

function clearFormErrors() {
  for (const field of FORM_FIELDS) {
    field.error.textContent = '';
    field.error.hidden = true;
    field.input.removeAttribute('aria-invalid');
  }

  els.formGeneralError.textContent = '';
  els.formGeneralError.hidden = true;
}

function showFormErrors(errors) {
  const errorKeys = Object.keys(errors);
  const knownNames = new Set(FORM_FIELDS.map((field) => field.name));

  for (const field of FORM_FIELDS) {
    const message = errors[field.name];
    if (message) {
      field.error.textContent = message;
      field.error.hidden = false;
      field.input.setAttribute('aria-invalid', 'true');
    } else {
      field.error.textContent = '';
      field.error.hidden = true;
      field.input.removeAttribute('aria-invalid');
    }
  }

  if (errorKeys.length === 0) {
    els.formGeneralError.hidden = true;
    return;
  }

  const extraMessages = errorKeys
    .filter((key) => !knownNames.has(key))
    .map((key) => errors[key]);

  if (extraMessages.length > 0) {
    els.formGeneralError.textContent = extraMessages.join(' ');
  } else {
    els.formGeneralError.textContent =
      'Ada isian yang belum tepat. Periksa pesan di bawah kolom yang ditandai.';
  }
  els.formGeneralError.hidden = false;

  const firstInvalid = FORM_FIELDS.find((field) => errors[field.name]);
  if (firstInvalid) {
    firstInvalid.input.focus();
  }
}

function updateHookCounter() {
  const length = els.fieldHook.value.length;
  els.hookCounter.textContent = `${length}/${HOOK_MAX_LENGTH}`;
  els.hookCounter.classList.toggle('is-limit', length >= HOOK_MAX_LENGTH);
}

function openFormDialog(itemId = null, presetStatus = null, opener = null) {
  const existing = itemId ? state.items.find((item) => item.id === itemId) : null;

  if (itemId && !existing) {
    showToast('Konten yang mau diedit tidak ditemukan.', 'error');
    renderAll();
    return;
  }

  if (existing && isArchivedItem(existing)) {
    showToast('Konten arsip harus dikembalikan ke Studio dulu sebelum diedit.', 'error');
    return;
  }

  state.editingId = existing ? existing.id : null;
  clearFormErrors();
  els.contentForm.reset();

  if (existing) {
    els.fieldTitle.value = existing.title;
    els.fieldPlatform.value = existing.platform;
    els.fieldFormat.value = existing.format;
    els.fieldStatus.value = existing.status;
    els.fieldTargetDate.value = existing.targetDate || '';
    els.fieldHook.value = existing.hook || '';
    els.fieldAudience.value = existing.audience || '';
    els.fieldPostUrl.value = existing.postUrl || '';
    els.fieldNotes.value = existing.notes || '';
    els.contentDialogKicker.textContent = 'FORM // EDIT KONTEN';
    els.contentDialogTitle.textContent = 'Edit Konten';
    els.contentSubmitLabel.textContent = 'Simpan Perubahan';
  } else {
    const initialStatus = STATUSES.includes(presetStatus) ? presetStatus : 'idea';
    els.fieldTitle.value = '';
    els.fieldPlatform.value = 'YouTube';
    els.fieldFormat.value = 'Video Pendek';
    els.fieldStatus.value = initialStatus;
    els.fieldTargetDate.value = '';
    els.fieldHook.value = '';
    els.fieldAudience.value = '';
    els.fieldPostUrl.value = '';
    els.fieldNotes.value = '';
    els.contentDialogKicker.textContent = 'FORM // KONTEN BARU';
    els.contentDialogTitle.textContent = 'Tulis Konten';
    els.contentSubmitLabel.textContent = 'Simpan Konten';
  }

  updateHookCounter();
  showDialog(els.contentDialog, opener || els.btnAdd);

  const scrollBody = els.contentDialog.querySelector('.modal-body');
  if (scrollBody) {
    scrollBody.scrollTop = 0;
  }
  els.fieldTitle.focus();
}

function handleFormFieldChange(event) {
  const name = event.target && event.target.name;
  if (!name) {
    return;
  }

  if (name === 'hook') {
    updateHookCounter();
  }

  clearFieldError(name);
}

function handleFormSubmit(event) {
  event.preventDefault();

  const existing = state.editingId
    ? state.items.find((item) => item.id === state.editingId)
    : null;

  if (state.editingId && !existing) {
    closeDialog(els.contentDialog);
    showToast('Konten yang mau diedit sudah tidak ada.', 'error');
    renderAll();
    return;
  }

  const candidate = {
    id: existing ? existing.id : createId('content'),
    title: els.fieldTitle.value.trim(),
    platform: els.fieldPlatform.value,
    format: els.fieldFormat.value,
    status: els.fieldStatus.value,
    targetDate: els.fieldTargetDate.value.trim(),
    hook: els.fieldHook.value.trim(),
    audience: els.fieldAudience.value.trim(),
    postUrl: els.fieldPostUrl.value.trim(),
    checklist: existing ? existing.checklist.map((step) => ({ ...step })) : [],
    notes: els.fieldNotes.value.trim(),
    createdAt: existing ? existing.createdAt : new Date().toISOString(),
    archivedAt: existing ? existing.archivedAt ?? null : null,
    metricSnapshots: existing
      ? (existing.metricSnapshots ?? []).map((snapshot) => ({ ...snapshot }))
      : [],
    evaluation: existing ? existing.evaluation ?? '' : '',
    revenue: existing ? existing.revenue ?? 0 : 0,
    revenueNote: existing ? existing.revenueNote ?? '' : '',
  };

  const validation = validateContentItem(candidate);
  if (!validation.valid) {
    showFormErrors(validation.errors);
    playSfx('error');
    return;
  }

  const statusCheck = validateStatusChange(candidate, candidate.status);
  if (!statusCheck.valid) {
    showFormErrors({ targetDate: statusCheck.error });
    playSfx('error');
    return;
  }

  const isEdit = Boolean(existing);
  const nextItems = isEdit
    ? state.items.map((item) => (item.id === candidate.id ? candidate : item))
    : [...state.items, candidate];

  closeDialog(els.contentDialog);
  commitItems(nextItems, {
    successMessage: isEdit ? 'Perubahan konten disimpan.' : 'Konten baru masuk ke studio.',
  });

  const focused = focusContentControl('detail', candidate.id);
  if (!focused) {
    // Konten bisa saja tidak lolos filter aktif setelah disimpan.
    els.studioBoard.focus({ preventScroll: true });
  }
}

function renderDetailSection(label, text, isEmpty) {
  return el(
    'section',
    { class: 'detail-section' },
    el('h3', {}, label),
    el('p', { class: `detail-text${isEmpty ? ' is-empty' : ''}` }, isEmpty ? 'Belum diisi.' : text),
  );
}

function showTrackerError(errorNode, message, invalidFields = []) {
  errorNode.textContent = message;
  errorNode.hidden = false;
  playSfx('error');
  for (const field of invalidFields) {
    if (field) {
      field.setAttribute('aria-invalid', 'true');
    }
  }
}

/**
 * Panel "Tracker & Evaluasi" di dialog Detail: ringkasan metrik terbaru,
 * form snapshot manual, daftar snapshot, catatan evaluasi, dan monetisasi.
 */
function buildTrackerSection(item) {
  const safeId = domSafeId(item.id);
  const summary = getItemMetricSummary(item);
  const latest = summary.latest;
  const snapshotsDesc = [...getSortedSnapshots(item)].reverse();
  const section = el('section', {
    class: 'detail-section tracker-section',
    'aria-labelledby': `tracker-title-${safeId}`,
  });

  section.append(
    el('h3', { id: `tracker-title-${safeId}` }, 'Tracker & Evaluasi'),
    el(
      'p',
      { class: 'tracker-intro' },
      'Catat metrik manual tiap kali cek performa. Angka snapshot terbaru dipakai untuk kartu, tabel, dan Laporan.',
    ),
  );

  const stats = el('div', { class: 'tracker-stats' });
  for (const [label, value] of [
    ['Views terbaru', latest ? formatMetricNumber(latest.views) : '—'],
    ['Likes', latest ? formatMetricNumber(latest.likes) : '—'],
    ['Komentar', latest ? formatMetricNumber(latest.comments) : '—'],
    ['Interaksi', latest ? formatEngagementRate(summary.rate) : '—'],
  ]) {
    stats.append(
      el(
        'div',
        { class: 'tracker-stat' },
        el('span', { class: 'tracker-stat-label' }, label),
        el('strong', { class: 'tracker-stat-value' }, value),
      ),
    );
  }
  section.append(stats);

  if (latest) {
    const delta = summary.delta;
    section.append(
      el(
        'p',
        { class: 'tracker-delta' },
        delta
          ? `Snapshot terakhir ${formatShortDate(latest.date)}. Perubahan dari snapshot sebelumnya: ${formatSignedMetric(delta.views)} views · ${formatSignedMetric(delta.likes)} likes · ${formatSignedMetric(delta.comments)} komentar.`
          : `Snapshot terakhir ${formatShortDate(latest.date)}. Baru ada satu snapshot — tambah snapshot berikutnya untuk melihat tren.`,
      ),
    );
  } else {
    section.append(
      el('p', { class: 'tracker-delta' }, 'Belum ada snapshot metrik untuk konten ini.'),
    );
  }

  // --- Form tambah snapshot
  const snapshotErrorId = `tracker-snapshot-error-${safeId}`;
  const snapshotError = el('p', {
    class: 'field-error tracker-form-error',
    id: snapshotErrorId,
    role: 'alert',
    hidden: true,
  });
  const dateInput = el('input', {
    type: 'date',
    id: `metric-date-${safeId}`,
    name: 'date',
    'aria-describedby': snapshotErrorId,
  });
  dateInput.value = getTodayLocalDate();
  const viewsInput = el('input', {
    type: 'number',
    id: `metric-views-${safeId}`,
    name: 'views',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    placeholder: '0',
    'aria-describedby': snapshotErrorId,
  });
  const likesInput = el('input', {
    type: 'number',
    id: `metric-likes-${safeId}`,
    name: 'likes',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    'aria-describedby': snapshotErrorId,
  });
  likesInput.value = '0';
  const commentsInput = el('input', {
    type: 'number',
    id: `metric-comments-${safeId}`,
    name: 'comments',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    'aria-describedby': snapshotErrorId,
  });
  commentsInput.value = '0';

  const fieldWrap = (labelText, input, forId, extraClass = '') =>
    el(
      'div',
      { class: `field tracker-field${extraClass ? ` ${extraClass}` : ''}` },
      el('label', { for: forId }, labelText),
      input,
    );

  const snapshotForm = el('form', {
    class: 'tracker-form tracker-snapshot-form',
    'data-tracker-form': 'snapshot',
    novalidate: '',
  });
  snapshotForm.append(
    el('h4', { class: 'tracker-subtitle' }, 'Catat snapshot metrik'),
    el(
      'div',
      { class: 'tracker-form-grid' },
      fieldWrap('Tanggal snapshot', dateInput, `metric-date-${safeId}`),
      fieldWrap('Views', viewsInput, `metric-views-${safeId}`),
      fieldWrap('Likes', likesInput, `metric-likes-${safeId}`),
      fieldWrap('Komentar', commentsInput, `metric-comments-${safeId}`),
    ),
    snapshotError,
    el(
      'div',
      { class: 'tracker-form-actions' },
      el('button', { type: 'submit', class: 'btn btn-small btn-ink' }, 'Catat Snapshot'),
    ),
  );

  snapshotForm.addEventListener('submit', (event) => {
    event.preventDefault();
    snapshotError.hidden = true;
    snapshotError.textContent = '';
    for (const input of [dateInput, viewsInput, likesInput, commentsInput]) {
      input.removeAttribute('aria-invalid');
    }

    const rawLikes = likesInput.value.trim();
    const rawComments = commentsInput.value.trim();
    const candidate = {
      id: createId('metric'),
      date: dateInput.value.trim(),
      views: parseWholeNumberInput(viewsInput.value),
      likes: rawLikes === '' ? 0 : parseWholeNumberInput(rawLikes),
      comments: rawComments === '' ? 0 : parseWholeNumberInput(rawComments),
      source: 'manual',
      fetchedAt: null,
    };
    const validation = validateMetricSnapshot(candidate);
    const inputByField = {
      date: dateInput,
      views: viewsInput,
      likes: likesInput,
      comments: commentsInput,
    };

    if (!validation.valid) {
      const firstKey = Object.keys(validation.errors)[0];
      const invalidFields = Object.keys(inputByField)
        .filter((key) => validation.errors[key])
        .map((key) => inputByField[key]);
      showTrackerError(snapshotError, validation.errors[firstKey], invalidFields);
      (inputByField[firstKey] || dateInput).focus();
      return;
    }

    if (snapshotsDesc.some((entry) => entry.date === candidate.date)) {
      showTrackerError(
        snapshotError,
        `Sudah ada snapshot untuk tanggal ${formatShortDate(candidate.date)}. Pilih tanggal lain.`,
        [dateInput],
      );
      dateInput.focus();
      return;
    }

    if (addMetricSnapshot(item.id, candidate)) {
      refreshDetailTracker(item.id, '[data-tracker-form="snapshot"] input[name="date"]');
    }
  });
  section.append(snapshotForm);

  // --- Daftar snapshot
  const listWrap = el('div', { class: 'tracker-snapshots' });
  listWrap.append(
    el('h4', { class: 'tracker-subtitle' }, `Snapshot tercatat (${snapshotsDesc.length})`),
  );
  if (snapshotsDesc.length === 0) {
    listWrap.append(
      el(
        'p',
        { class: 'detail-empty' },
        'Belum ada snapshot. Isi form di atas untuk mencatat metrik pertama.',
      ),
    );
  } else {
    const list = el('ul', { class: 'metric-snapshot-list' });
    for (const snapshot of snapshotsDesc) {
      const isLatest = latest !== null && snapshot.id === latest.id;
      const row = el('li', { class: `metric-snapshot${isLatest ? ' is-latest' : ''}` });
      const head = el(
        'div',
        { class: 'metric-snapshot-head' },
        el('strong', { class: 'metric-snapshot-date' }, formatShortDate(snapshot.date)),
      );
      if (isLatest) {
        head.append(el('span', { class: 'tag tag-latest' }, 'Terbaru'));
      }
      const sourceKey = snapshot.source === 'auto' ? 'auto' : snapshot.source === 'import' ? 'import' : 'manual';
      const sourceLabel = sourceKey === 'auto' ? 'Otomatis' : sourceKey === 'import' ? 'Impor' : 'Manual';
      head.append(el('span', { class: `tag tag-source tag-source-${sourceKey}` }, sourceLabel));
      row.append(
        head,
        el(
          'div',
          { class: 'metric-snapshot-values' },
          el('span', {}, el('strong', {}, formatMetricNumber(snapshot.views)), ' views'),
          el('span', {}, el('strong', {}, formatMetricNumber(snapshot.likes)), ' likes'),
          el('span', {}, el('strong', {}, formatMetricNumber(snapshot.comments)), ' komentar'),
          el('span', {}, el('strong', {}, formatEngagementRate(getEngagementRate(snapshot))), ' interaksi'),
        ),
      );
      const removeButton = el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-danger metric-snapshot-delete',
          'aria-label': `Hapus snapshot ${formatShortDate(snapshot.date)}`,
        },
        'Hapus',
      );
      removeButton.addEventListener('click', () => {
        if (deleteMetricSnapshot(item.id, snapshot.id)) {
          refreshDetailTracker(item.id, '[data-tracker-form="snapshot"] input[name="date"]');
        }
      });
      row.append(removeButton);
      list.append(row);
    }
    listWrap.append(
      el(
        'p',
        { class: 'tracker-hint' },
        'Urutan dari yang terbaru. Interaksi = (likes + komentar) ÷ views.',
      ),
      list,
    );
  }
  section.append(listWrap);

  // --- Form evaluasi
  const evaluationId = `tracker-evaluation-${safeId}`;
  const evaluationErrorId = `tracker-evaluation-error-${safeId}`;
  const evaluationValue = typeof item.evaluation === 'string' ? item.evaluation : '';
  const evaluationInput = el('textarea', {
    id: evaluationId,
    name: 'evaluation',
    rows: '3',
    maxlength: String(EVALUATION_MAX_LENGTH),
    placeholder: 'Apa yang berhasil? Apa yang mau diperbaiki di konten berikutnya?',
    'aria-describedby': evaluationErrorId,
  });
  evaluationInput.value = evaluationValue;
  const evaluationCounter = el(
    'span',
    { class: 'char-count' },
    `${evaluationValue.length}/${EVALUATION_MAX_LENGTH}`,
  );
  evaluationInput.addEventListener('input', () => {
    evaluationCounter.textContent = `${evaluationInput.value.length}/${EVALUATION_MAX_LENGTH}`;
  });
  const evaluationError = el('p', {
    class: 'field-error tracker-form-error',
    id: evaluationErrorId,
    role: 'alert',
    hidden: true,
  });
  const evaluationForm = el('form', {
    class: 'tracker-form',
    'data-tracker-form': 'evaluation',
    novalidate: '',
  });
  evaluationForm.append(
    el('h4', { class: 'tracker-subtitle' }, 'Evaluasi konten'),
    el(
      'div',
      { class: 'field tracker-field tracker-field-wide' },
      el(
        'div',
        { class: 'label-row' },
        el('label', { for: evaluationId }, 'Catatan evaluasi'),
        evaluationCounter,
      ),
      evaluationInput,
      evaluationError,
    ),
    el(
      'div',
      { class: 'tracker-form-actions' },
      el('button', { type: 'submit', class: 'btn btn-small btn-ink' }, 'Simpan Evaluasi'),
    ),
  );
  evaluationForm.addEventListener('submit', (event) => {
    event.preventDefault();
    evaluationError.hidden = true;
    evaluationError.textContent = '';
    evaluationInput.removeAttribute('aria-invalid');

    const value = evaluationInput.value.trim();
    if (value.length > EVALUATION_MAX_LENGTH) {
      showTrackerError(
        evaluationError,
        `Catatan evaluasi maksimal ${EVALUATION_MAX_LENGTH} karakter.`,
        [evaluationInput],
      );
      evaluationInput.focus();
      return;
    }

    if (saveEvaluation(item.id, value)) {
      refreshDetailTracker(item.id, '[data-tracker-form="evaluation"] textarea');
    }
  });
  section.append(evaluationForm);

  // --- Form monetisasi
  const revenueId = `tracker-revenue-${safeId}`;
  const revenueNoteId = `tracker-revenue-note-${safeId}`;
  const moneyErrorId = `tracker-money-error-${safeId}`;
  const revenueInput = el('input', {
    type: 'number',
    id: revenueId,
    name: 'revenue',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    placeholder: '0',
    'aria-describedby': moneyErrorId,
  });
  revenueInput.value = String(summary.revenue);
  const revenueNoteInput = el('input', {
    type: 'text',
    id: revenueNoteId,
    name: 'revenueNote',
    maxlength: String(REVENUE_NOTE_MAX_LENGTH),
    placeholder: 'Mis. monetisasi YouTube, sponsor, affiliate...',
    autocomplete: 'off',
    'aria-describedby': moneyErrorId,
  });
  revenueNoteInput.value = typeof item.revenueNote === 'string' ? item.revenueNote : '';
  const moneyError = el('p', {
    class: 'field-error tracker-form-error',
    id: moneyErrorId,
    role: 'alert',
    hidden: true,
  });
  const moneyForm = el('form', {
    class: 'tracker-form tracker-money-form',
    'data-tracker-form': 'monetization',
    novalidate: '',
  });
  moneyForm.append(
    el('h4', { class: 'tracker-subtitle' }, 'Monetisasi manual'),
    el(
      'div',
      { class: 'tracker-form-grid tracker-form-grid-money' },
      fieldWrap('Pendapatan (Rp)', revenueInput, revenueId),
      fieldWrap(
        'Catatan pendapatan',
        revenueNoteInput,
        revenueNoteId,
        'tracker-field-wide',
      ),
    ),
    moneyError,
    el(
      'div',
      { class: 'tracker-form-actions' },
      el('button', { type: 'submit', class: 'btn btn-small btn-ink' }, 'Simpan Monetisasi'),
    ),
  );
  moneyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    moneyError.hidden = true;
    moneyError.textContent = '';
    revenueInput.removeAttribute('aria-invalid');
    revenueNoteInput.removeAttribute('aria-invalid');

    const rawRevenue = revenueInput.value.trim();
    const revenue = rawRevenue === '' ? 0 : parseWholeNumberInput(rawRevenue);
    if (!Number.isInteger(revenue) || revenue < 0 || revenue > MAX_REVENUE) {
      showTrackerError(
        moneyError,
        `Pendapatan harus bilangan bulat 0 sampai ${formatRupiah(MAX_REVENUE)}.`,
        [revenueInput],
      );
      revenueInput.focus();
      return;
    }

    const revenueNote = revenueNoteInput.value.trim();
    if (revenueNote.length > REVENUE_NOTE_MAX_LENGTH) {
      showTrackerError(
        moneyError,
        `Catatan pendapatan maksimal ${REVENUE_NOTE_MAX_LENGTH} karakter.`,
        [revenueNoteInput],
      );
      revenueNoteInput.focus();
      return;
    }

    if (saveMonetization(item.id, revenue, revenueNote)) {
      refreshDetailTracker(item.id, '[data-tracker-form="monetization"] input[name="revenue"]');
    }
  });
  section.append(moneyForm);

  return section;
}

function renderDetailBody(item) {
  const archived = isArchivedItem(item);
  const archiveSuggested = shouldSuggestArchive(item);
  const clashMap = getClashMap(state.items);
  const clashCount = isClashing(item, clashMap) ? clashMap[item.targetDate] : 0;
  const progress = getProgress(item.checklist);
  const hasDate = isValidDateString(item.targetDate);
  const nodes = [];

  const top = el('div', { class: 'detail-top' });
  top.append(
    el('span', { class: 'tag tag-platform' }, item.platform),
    el('span', { class: 'tag' }, item.format),
    el('span', { class: `tag tag-status status-${item.status}` }, STATUS_LABELS[item.status]),
  );
  if (archived) {
    top.append(el('span', { class: 'tag tag-archived' }, 'Arsip'));
  }
  if (clashCount >= 2) {
    top.append(el('span', { class: 'tag tag-clash' }, `PADAT! ${clashCount}`));
  }
  const postUrl = typeof item.postUrl === 'string' ? item.postUrl.trim() : '';
  if (postUrl && PLATFORM_TO_PROVIDER[item.platform]) {
    top.append(el('span', { class: 'tag tag-sync' }, 'Sync siap'));
  }
  nodes.push(top);

  nodes.push(el('h3', { class: 'detail-title' }, item.title));

  if (archived) {
    nodes.push(
      el(
        'p',
        { class: 'detail-archive-banner' },
        `Diarsipkan pada ${formatArchiveDate(item.archivedAt)}. Konten arsip tidak dihitung di Ringkasan Studio maupun detektor jadwal padat.`,
      ),
    );
  } else if (clashCount >= 2) {
    nodes.push(
      el(
        'p',
        { class: 'detail-clash-banner' },
        `PADAT! ${clashCount} konten aktif dijadwalkan di tanggal yang sama. Geser salah satu jadwal kalau mau lebih lega.`,
      ),
    );
  }

  if (!archived && archiveSuggested) {
    nodes.push(
      el(
        'p',
        { class: 'detail-archive-suggest' },
        `Sudah ${ARCHIVE_SUGGEST_AFTER_DAYS}+ hari sejak tanggal tayang. Saatnya evaluasi, lalu arsipkan kalau sudah selesai dipantau.`,
      ),
    );
  }

  const metaItems = [
    el(
      'div',
      { class: 'detail-meta-item' },
      el('dt', { class: 'detail-meta-label' }, 'Tanggal target'),
      el(
        'dd',
        { class: 'detail-meta-value' },
        hasDate ? formatLongDate(item.targetDate) : 'Belum dijadwalkan',
      ),
    ),
    el(
      'div',
      { class: 'detail-meta-item' },
      el('dt', { class: 'detail-meta-label' }, 'Dibuat'),
      el('dd', { class: 'detail-meta-value' }, formatCreatedAt(item.createdAt)),
    ),
  ];

  if (postUrl) {
    let hostLabel = postUrl;
    try {
      hostLabel = new URL(postUrl).hostname.replace(/^www\./, '');
    } catch {
      hostLabel = postUrl;
    }
    metaItems.push(
      el(
        'div',
        { class: 'detail-meta-item' },
        el('dt', { class: 'detail-meta-label' }, 'URL postingan'),
        el(
          'dd',
          { class: 'detail-meta-value' },
          el(
            'a',
            {
              class: 'detail-post-link',
              href: postUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            hostLabel,
          ),
        ),
      ),
    );
  }

  if (archived) {
    metaItems.push(
      el(
        'div',
        { class: 'detail-meta-item' },
        el('dt', { class: 'detail-meta-label' }, 'Diarsipkan'),
        el('dd', { class: 'detail-meta-value' }, formatCreatedAt(item.archivedAt)),
      ),
    );
  }

  nodes.push(el('dl', { class: 'detail-meta' }, metaItems));

  const hook = typeof item.hook === 'string' ? item.hook : '';
  const audience = typeof item.audience === 'string' ? item.audience : '';
  const notes = typeof item.notes === 'string' ? item.notes : '';

  nodes.push(renderDetailSection('Hook pembuka', hook, hook.trim() === ''));
  nodes.push(renderDetailSection('Target audiens', audience, audience.trim() === ''));
  nodes.push(renderDetailSection('Catatan produksi', notes, notes.trim() === ''));

  const checklistChildren = [
    el(
      'div',
      { class: 'progress-meta' },
      el('span', {}, 'Progres checklist'),
      el('span', {}, `${progress.doneCount}/${progress.totalCount} · ${progress.percent}%`),
    ),
    buildProgressTrack(progress, `Progres checklist ${item.title}`),
  ];

  if (item.checklist.length === 0) {
    checklistChildren.push(
      el('p', { class: 'detail-empty' }, 'Belum ada langkah checklist (0/0 · 0%).'),
    );
  } else {
    const list = el('ul', { class: 'detail-checklist-list' });

    for (const step of item.checklist) {
      list.append(
        el(
          'li',
          { class: `detail-checklist-item${step.isDone ? ' is-done' : ''}` },
          el('span', { class: 'detail-check-mark', 'aria-hidden': 'true' }, step.isDone ? '✓' : ''),
          el(
            'span',
            { class: 'detail-check-text' },
            el('span', { class: 'sr-only' }, step.isDone ? 'Selesai: ' : 'Belum selesai: '),
            step.label,
          ),
        ),
      );
    }

    checklistChildren.push(list);
  }

  nodes.push(
    el(
      'section',
      { class: 'detail-section' },
      el('h3', {}, 'Checklist produksi'),
      el('div', { class: `detail-checklist status-${item.status}` }, checklistChildren),
      el(
        'p',
        { class: 'detail-checklist-note' },
        archived
          ? 'Checklist produksi terkunci di arsip. Kembalikan ke Studio untuk mengubahnya.'
          : 'Centang, tambah, atau hapus langkah lewat tombol Checklist di kartu konten.',
      ),
    ),
  );

  nodes.push(buildTrackerSection(item));

  els.detailBody.replaceChildren(...nodes);
  els.detailBody.scrollTop = 0;
}

function configureDetailActions(item) {
  const archived = isArchivedItem(item);
  els.detailEditBtn.hidden = archived;
  els.detailArchiveBtn.hidden = !(archived || item.status === 'published');

  if (archived) {
    els.detailArchiveBtn.textContent = 'Kembalikan ke Studio';
    els.detailArchiveBtn.className = 'btn btn-ink';
  } else {
    els.detailArchiveBtn.textContent = 'Arsipkan';
    els.detailArchiveBtn.className = 'btn';
  }
}

function openDetailDialog(itemId, opener = null) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return;
  }

  state.detailId = item.id;
  renderDetailBody(item);
  configureDetailActions(item);
  showDialog(els.detailDialog, opener);

  const closeButton = els.detailDialog.querySelector('.modal-close');
  if (closeButton) {
    closeButton.focus();
  }
}

function openDeleteDialog(itemId, opener = null) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten yang mau dihapus tidak ditemukan.', 'error');
    renderAll();
    return;
  }

  state.deletingId = item.id;
  els.confirmDesc.textContent = isArchivedItem(item)
    ? 'Konten ini akan dihapus permanen dari arsip cloud-mu.'
    : 'Konten ini akan dihapus permanen dari studio cloud-mu.';
  els.confirmItemTitle.textContent = item.title;
  showDialog(els.confirmDialog, opener);

  const cancelButton = els.confirmDialog.querySelector('.modal-actions [data-close-dialog]');
  if (cancelButton) {
    cancelButton.focus();
  }
}

function focusPageTab(page) {
  const tab = els.workspaceTabs.find((entry) => entry.dataset.page === page);
  if (tab) {
    tab.focus({ preventScroll: true });
  }
}

function handleConfirmDelete() {
  const item = state.items.find((entry) => entry.id === state.deletingId);

  closeDialog(els.confirmDialog);

  if (!item) {
    showToast('Konten sudah tidak ada.', 'error');
    renderAll();
    return;
  }

  const wasArchived = isArchivedItem(item);
  state.expanded.delete(item.id);
  const nextItems = state.items.filter((entry) => entry.id !== item.id);
  commitItems(nextItems, {
    successMessage: wasArchived
      ? `“${shorten(item.title, 44)}” dihapus dari arsip.`
      : `“${shorten(item.title, 44)}” dihapus dari studio.`,
    sound: 'delete',
  });

  if (wasArchived) {
    focusPageTab('archive');
  } else {
    els.studioBoard.focus({ preventScroll: true });
  }
}

function archiveItem(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten yang mau diarsipkan tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  if (isArchivedItem(item)) {
    showToast('Konten ini sudah ada di Arsip.', 'info');
    return false;
  }

  if (item.status !== 'published') {
    showToast('Hanya konten Published yang bisa dipindahkan ke Arsip.', 'error');
    return false;
  }

  const updated = { ...item, archivedAt: new Date().toISOString() };
  const nextItems = state.items.map((entry) => (entry.id === itemId ? updated : entry));
  state.expanded.delete(itemId);

  return commitItems(nextItems, {
    successMessage: `“${shorten(item.title, 42)}” dipindahkan ke Arsip.`,
    sound: 'archive',
  });
}

function restoreItem(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten yang mau dikembalikan tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  if (!isArchivedItem(item)) {
    showToast('Konten ini sudah ada di Studio.', 'info');
    return false;
  }

  const updated = { ...item, archivedAt: null };
  const nextItems = state.items.map((entry) => (entry.id === itemId ? updated : entry));

  return commitItems(nextItems, {
    successMessage: `“${shorten(item.title, 42)}” dikembalikan ke Studio.`,
    sound: 'restore',
  });
}

/* ------------------------------------------------- tracker & evaluasi (v0.4) */

function addMetricSnapshot(itemId, snapshot) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  const current = Array.isArray(item.metricSnapshots) ? item.metricSnapshots : [];
  const normalizedSnapshot = {
    ...snapshot,
    source: ['manual', 'import', 'auto'].includes(snapshot.source) ? snapshot.source : 'manual',
    fetchedAt: snapshot.fetchedAt ?? null,
  };
  const nextItems = state.items.map((entry) =>
    entry.id === itemId
      ? {
          ...entry,
          metricSnapshots: [
            ...current.map((existing) => ({ ...existing })),
            normalizedSnapshot,
          ],
        }
      : entry,
  );

  return commitItems(nextItems, {
    successMessage: `Snapshot metrik ${formatShortDate(snapshot.date)} dicatat.`,
    sound: 'snapshot',
  });
}

function deleteMetricSnapshot(itemId, snapshotId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  const current = Array.isArray(item.metricSnapshots) ? item.metricSnapshots : [];
  const target = current.find((entry) => entry.id === snapshotId);
  if (!target) {
    showToast('Snapshot metrik sudah tidak ada.', 'error');
    return false;
  }

  const nextItems = state.items.map((entry) =>
    entry.id === itemId
      ? { ...entry, metricSnapshots: current.filter((existing) => existing.id !== snapshotId) }
      : entry,
  );

  return commitItems(nextItems, {
    successMessage: `Snapshot metrik ${formatShortDate(target.date)} dihapus.`,
    sound: 'delete',
  });
}

function saveEvaluation(itemId, rawValue) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  const evaluation = String(rawValue ?? '').trim();
  if (evaluation.length > EVALUATION_MAX_LENGTH) {
    showToast(`Catatan evaluasi maksimal ${EVALUATION_MAX_LENGTH} karakter.`, 'error');
    return false;
  }

  const nextItems = state.items.map((entry) =>
    entry.id === itemId ? { ...entry, evaluation } : entry,
  );

  return commitItems(nextItems, {
    successMessage:
      evaluation === '' ? 'Catatan evaluasi dikosongkan.' : 'Catatan evaluasi disimpan.',
  });
}

function saveMonetization(itemId, revenue, revenueNote) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return false;
  }

  const nextItems = state.items.map((entry) =>
    entry.id === itemId ? { ...entry, revenue, revenueNote } : entry,
  );

  return commitItems(nextItems, { successMessage: 'Data monetisasi disimpan.' });
}

/**
 * Segarkan isi dialog Detail yang sedang terbuka setelah data tracker
 * berubah, tanpa menutup dialog atau melompatkan posisi scroll.
 */
function refreshDetailTracker(itemId, focusSelector = null) {
  if (state.detailId !== itemId || !els.detailDialog.open) {
    return;
  }

  const updated = state.items.find((entry) => entry.id === itemId);
  if (!updated) {
    return;
  }

  const scrollTop = els.detailBody.scrollTop;
  renderDetailBody(updated);
  els.detailBody.scrollTop = scrollTop;

  if (focusSelector) {
    const target = els.detailBody.querySelector(focusSelector);
    if (target) {
      target.focus({ preventScroll: true });
    }
  }
}

/* ------------------------------------------------- ekspor & impor (v0.4) */

function buildBackupFilename(now = new Date()) {
  return `content-creator-manager-backup-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}.json`;
}

function exportJsonBackup() {
  try {
    const payload = buildExportPayload(state.items);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: buildBackupFilename() });
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Cadangan JSON diunduh (${payload.items.length} konten).`, 'success');
    playSfx('success');
  } catch {
    showToast('Gagal membuat cadangan JSON. Coba lagi.', 'error');
  }
}

async function handleImportFile(event) {
  const input = event.target;
  const file = input.files && input.files[0];
  input.value = '';

  if (!file) {
    return;
  }

  let text;
  try {
    text = await file.text();
  } catch {
    showToast('File cadangan tidak bisa dibaca. Coba pilih ulang.', 'error', 6000);
    return;
  }

  const result = parseImportPayload(text);
  if (!result.ok) {
    showToast(result.error, 'error', 6500);
    return;
  }

  state.pendingImport = { items: result.items, migrated: result.migrated };
  els.importSummary.textContent =
    `${result.items.length} konten dari “${file.name}” akan menggantikan ${state.items.length} konten saat ini.` +
    (result.migrated ? ' Cadangan versi lama akan dimigrasikan ke format v1.0.' : '');
  showDialog(els.importDialog, els.btnImportJson);

  const cancelButton = els.importDialog.querySelector('.modal-actions [data-close-dialog]');
  if (cancelButton) {
    cancelButton.focus();
  }
}

function handleConfirmImport() {
  const pending = state.pendingImport;
  state.pendingImport = null;
  state.legacyLocal = null;
  closeDialog(els.importDialog);

  if (!pending) {
    return;
  }

  state.expanded.clear();
  state.detailId = null;
  state.editingId = null;
  state.deletingId = null;

  const message = pending.migrated
    ? `Cadangan versi lama dimigrasikan ke format v1.0: ${pending.items.length} konten dimuat.`
    : `Cadangan berhasil diimpor: ${pending.items.length} konten dimuat.`;
  commitItems(pending.items, { successMessage: message });

  const reportTab = els.workspaceTabs.find((tab) => tab.dataset.page === 'laporan');
  if (reportTab) {
    reportTab.focus({ preventScroll: true });
  }
}

/* ------------------------------------------------------------ item logic */

function focusContentControl(action, id, checklistId = null) {
  const candidates = els.contentArea.querySelectorAll(`[data-action="${action}"]`);

  for (const node of candidates) {
    if (node.dataset.id !== id) {
      continue;
    }
    if (checklistId !== null && node.dataset.checklistId !== checklistId) {
      continue;
    }

    node.focus();
    return true;
  }

  return false;
}

function focusChecklistInput(itemId) {
  const forms = els.contentArea.querySelectorAll('form[data-action="add-checklist"]');

  for (const form of forms) {
    if (form.dataset.id !== itemId) {
      continue;
    }

    const input = form.querySelector('input[name="label"]');
    if (input) {
      input.focus();
      return true;
    }
  }

  return false;
}

function advanceItem(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    showToast('Konten tidak ditemukan.', 'error');
    renderAll();
    return;
  }

  const nextStatus = STATUSES[STATUSES.indexOf(item.status) + 1];
  if (!nextStatus) {
    return;
  }

  const statusCheck = validateStatusChange(item, nextStatus);
  if (!statusCheck.valid) {
    showToast(statusCheck.error, 'error', 7000);
    return;
  }

  const updated = { ...item, status: nextStatus };
  const nextItems = state.items.map((entry) => (entry.id === itemId ? updated : entry));
  const saved = commitItems(nextItems, {
    successMessage: `“${shorten(item.title, 36)}” pindah ke ${STATUS_LABELS[nextStatus]}.`,
  });

  if (saved) {
    const focused = focusContentControl(
      nextStatus === 'published' ? 'detail' : 'advance',
      itemId,
    );
    if (!focused) {
      // Kartu keluar dari tampilan yang sedang difilter setelah pindah tahap.
      els.studioBoard.focus({ preventScroll: true });
    }
  }
}

function toggleChecklistStep(itemId, checklistId, isDone) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    return;
  }

  const nextChecklist = item.checklist.map((step) =>
    step.id === checklistId ? { ...step, isDone: Boolean(isDone) } : step,
  );
  const nextItems = state.items.map((entry) =>
    entry.id === itemId ? { ...item, checklist: nextChecklist } : entry,
  );

  commitItems(nextItems);
  playSfx(isDone ? 'check' : 'uncheck');
  focusContentControl('check', itemId, checklistId);
}

function removeChecklistStep(itemId, checklistId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    return;
  }

  const nextChecklist = item.checklist.filter((step) => step.id !== checklistId);
  if (nextChecklist.length === item.checklist.length) {
    return;
  }

  const nextItems = state.items.map((entry) =>
    entry.id === itemId ? { ...item, checklist: nextChecklist } : entry,
  );

  commitItems(nextItems);
  playSfx('click');
  focusContentControl('toggle-checklist', itemId);
}

function addChecklistStep(itemId, form) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) {
    return;
  }

  const input = form.querySelector('input[name="label"]');
  if (!input) {
    return;
  }

  const label = input.value.trim();

  if (label === '') {
    showToast('Tulis nama langkah checklist dulu.', 'error');
    input.focus();
    return;
  }

  if (label.length > MAX_CHECKLIST_LABEL) {
    showToast(`Langkah checklist maksimal ${MAX_CHECKLIST_LABEL} karakter.`, 'error');
    input.focus();
    return;
  }

  const newStep = { id: createId('step'), label, isDone: false };
  const nextItems = state.items.map((entry) =>
    entry.id === itemId
      ? { ...entry, checklist: [...entry.checklist, newStep] }
      : entry,
  );

  commitItems(nextItems);
  playSfx('click');
  focusChecklistInput(itemId);
}

/* --------------------------------------------------------------- events */

function handleContentClick(event) {
  const trigger = event.target.closest('[data-action]');
  if (
    !trigger ||
    (!els.contentArea.contains(trigger) &&
      !els.archiveContent.contains(trigger) &&
      !els.reportContent.contains(trigger))
  ) {
    return;
  }

  const action = trigger.dataset.action;
  const itemId = trigger.dataset.id;

  switch (action) {
    case 'add':
      openFormDialog(null, trigger.dataset.status, trigger);
      break;

    case 'empty-add':
    case 'report-add':
      openFormDialog(null, 'idea', trigger);
      break;

    case 'empty-reset':
      resetFilters();
      break;

    case 'archive-empty-reset':
      resetArchiveFilters();
      break;

    case 'archive-empty-published': {
      state.page = 'studio';
      state.filters = { ...DEFAULT_FILTERS, status: 'published' };
      syncFilterControls();
      renderAll();
      const firstPublishedTitle = els.contentArea.querySelector('.card-title');
      if (firstPublishedTitle) {
        firstPublishedTitle.focus();
      } else {
        els.studioBoard.focus({ preventScroll: true });
      }
      break;
    }

    case 'show-all-column': {
      state.filters.status = trigger.dataset.status || '';
      syncFilterControls();
      renderAll();
      const firstTitle = els.contentArea.querySelector('.card-title');
      if (firstTitle) {
        firstTitle.focus();
      } else {
        els.studioBoard.focus({ preventScroll: true });
      }
      break;
    }

    case 'toggle-checklist': {
      if (state.expanded.has(itemId)) {
        state.expanded.delete(itemId);
      } else {
        state.expanded.add(itemId);
      }
      renderContent();
      playSfx('click');
      focusContentControl('toggle-checklist', itemId);
      break;
    }

    case 'detail':
      openDetailDialog(itemId, trigger);
      break;

    case 'edit':
      openFormDialog(itemId, null, trigger);
      break;

    case 'delete':
      openDeleteDialog(itemId, trigger);
      break;

    case 'advance':
      advanceItem(itemId);
      break;

    case 'archive': {
      const saved = archiveItem(itemId);
      if (saved) {
        focusPageTab('studio');
      }
      break;
    }

    case 'restore': {
      const saved = restoreItem(itemId);
      if (saved) {
        focusPageTab('archive');
      }
      break;
    }

    case 'remove-checklist':
      removeChecklistStep(itemId, trigger.dataset.checklistId);
      break;

    default:
      break;
  }
}

function handleContentChange(event) {
  const checkbox = event.target.closest('input[data-action="check"]');
  if (!checkbox || !els.contentArea.contains(checkbox)) {
    return;
  }

  toggleChecklistStep(checkbox.dataset.id, checkbox.dataset.checklistId, checkbox.checked);
}

function handleContentSubmit(event) {
  const form = event.target.closest('form[data-action="add-checklist"]');
  if (!form || !els.contentArea.contains(form)) {
    return;
  }

  event.preventDefault();
  addChecklistStep(form.dataset.id, form);
}

/* ------------------------------------------------- auth & cloud sync (v1.0) */

const AUTH_RESEND_COOLDOWN_SECONDS = 30;
const DEFAULT_AUTH_LABEL = 'Kirim Tautan Masuk';
let authCooldownTimer = null;

const PROVIDER_COPY = Object.freeze({
  youtube: {
    hint: 'Tempel URL video YouTube (watch, shorts, atau youtu.be) di konten untuk menarik views, likes, dan komentar.',
    need: 'Google Cloud project + YouTube Data API v3',
  },
  instagram: {
    hint: 'Tempel URL postingan Instagram (/p/ atau /reel/) dari akun Business/Creator yang terhubung ke Facebook Page.',
    need: 'Akun IG Business/Creator + Facebook Page + Meta app',
  },
  tiktok: {
    hint: 'Tempel URL video TikTok (format /video/…) untuk menarik views, likes, dan komentar lewat TikTok Display API.',
    need: 'TikTok for Developers + scope video.list',
  },
});

function setAuthStatus(message, type = 'info') {
  if (!els.authStatus) {
    return;
  }
  els.authStatus.textContent = message || '';
  els.authStatus.dataset.type = type;
  els.authStatus.hidden = !message;
}

function setAuthConfigError(message) {
  if (!els.authConfigError) {
    return;
  }
  els.authConfigError.textContent = message || '';
  els.authConfigError.hidden = !message;
}

function setAuthBusy(busy, label = null) {
  state.authBusy = Boolean(busy);
  if (els.authSubmit) {
    els.authSubmit.disabled = Boolean(busy);
    els.authSubmit.textContent = label || DEFAULT_AUTH_LABEL;
  }
  if (els.authEmail) {
    els.authEmail.disabled = Boolean(busy);
  }
}

function stopAuthCooldown({ resetLabel = true } = {}) {
  if (authCooldownTimer) {
    clearInterval(authCooldownTimer);
    authCooldownTimer = null;
  }
  if (resetLabel) {
    setAuthBusy(false, DEFAULT_AUTH_LABEL);
  }
}

function startAuthCooldown(seconds) {
  if (authCooldownTimer) {
    clearInterval(authCooldownTimer);
  }
  let remaining = seconds;
  const paint = () => {
    if (remaining <= 0) {
      authCooldownTimer = null;
      setAuthBusy(false, 'Kirim Ulang Tautan');
      return;
    }
    setAuthBusy(true, `Tunggu ${remaining} dtk`);
    remaining -= 1;
  };
  paint();
  authCooldownTimer = setInterval(paint, 1000);
}

function showAuthGate(message = '', type = 'info') {
  document.body.classList.add('auth-locked');
  document.body.classList.remove('auth-loading');
  if (els.authGate) {
    els.authGate.hidden = false;
  }
  if (message) {
    setAuthStatus(message, type);
  }
}

function showApp() {
  if (els.authGate) {
    els.authGate.hidden = true;
  }
  document.body.classList.remove('auth-locked', 'auth-loading');
}

function readAuthUrlError() {
  const parts = [window.location.hash, window.location.search];
  for (const part of parts) {
    if (!part) {
      continue;
    }
    const params = new URLSearchParams(part.replace(/^[?#]/, ''));
    const error = params.get('error');
    if (error) {
      return (
        params.get('error_description') ||
        params.get('error_code') ||
        error
      ).replace(/\+/g, ' ');
    }
  }
  return '';
}

function stripAuthErrorFromUrl() {
  try {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
    for (const key of ['error', 'error_code', 'error_description']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
      }
      if (hashParams.has(key)) {
        hashParams.delete(key);
      }
    }
    const hashString = hashParams.toString();
    const next =
      url.pathname + (url.search || '') + (hashString ? `#${hashString}` : '');
    window.history.replaceState({}, '', next);
  } catch {
    // abaikan; URL tidak diubah bila gagal di-parse.
  }
}

function resetAppState() {
  state.items = [];
  state.user = null;
  state.connections = [];
  state.syncLogs = [];
  state.syncBusy = false;
  state.legacyLocal = null;
  state.disconnectArmed = null;
  state.appStarted = false;
  state.appLoading = false;
  state.expanded.clear();
  state.editingId = null;
  state.detailId = null;
  state.deletingId = null;
  state.pendingImport = null;
  state.page = 'studio';
  state.filters = { ...DEFAULT_FILTERS };
  state.archiveFilters = { ...DEFAULT_ARCHIVE_FILTERS };
  cloudWriteChain = Promise.resolve();
}

async function loadCloudData(userId) {
  const [preferences, items, connections, logs] = await Promise.all([
    fetchPreferences(supabase, userId),
    fetchItems(supabase, userId),
    fetchConnections(supabase),
    fetchSyncLogs(supabase, userId),
  ]);
  return { preferences, items, connections, logs };
}

async function startApp(user) {
  if (!supabase || !user) {
    return;
  }
  state.user = user;
  state.appLoading = true;
  state.appStarted = false;
  state.disconnectArmed = null;

  if (els.authUserEmail) {
    els.authUserEmail.textContent = user.email || 'Akun terhubung';
  }
  document.body.classList.add('auth-loading');
  if (els.authGate) {
    els.authGate.hidden = false;
  }
  setAuthConfigError('');
  setAuthBusy(true, 'Memuat studio...');
  setAuthStatus('Menyiapkan studio dari cloud...', 'info');

  try {
    const data = await loadCloudData(user.id);
    if (!state.user || state.user.id !== user.id) {
      return;
    }
    state.view = data.preferences.view;
    state.sfx = data.preferences.sfx;
    state.motion = data.preferences.motion;
    state.items = data.items;
    state.connections = data.connections;
    state.syncLogs = data.logs;
    state.legacyLocal = data.items.length === 0 ? readLegacyLocalData() : null;
    state.filters = { ...DEFAULT_FILTERS };
    state.archiveFilters = { ...DEFAULT_ARCHIVE_FILTERS };
    state.expanded.clear();
    state.page = 'studio';
    state.appStarted = true;
    state.appLoading = false;

    stopAuthCooldown();
    syncFxControls();
    els.issueDate.textContent = formatIssueDate(new Date());
    syncFilterControls();
    syncArchiveFilterControls();
    showApp();
    setAuthStatus('', 'info');
    renderAll();
    handleUrlResult();

    if (state.legacyLocal && state.legacyLocal.items.length > 0) {
      showToast(
        `Data lokal lama ditemukan (${state.legacyLocal.items.length} konten). Buka tab Laporan untuk mengimpornya ke cloud.`,
        'info',
        7000,
      );
    }
  } catch (error) {
    if (!state.user || state.user.id !== user.id) {
      return;
    }
    state.appLoading = false;
    state.appStarted = false;
    showAuthGate();
    setAuthBusy(false, 'Coba Muat Ulang');
    setAuthStatus(`Gagal memuat data cloud: ${error.message}`, 'error');
  }
}

function handleUrlResult() {
  const params = new URLSearchParams(window.location.search);
  const connected = (params.get('connected') || '').toLowerCase();
  const oauthError = params.get('oauth');
  if (!connected && !oauthError) {
    return;
  }

  if (connected && SYNC_PROVIDERS.includes(connected)) {
    showToast(
      `Akun ${PROVIDER_LABELS[connected]} berhasil terhubung. Klik Sinkronkan untuk mengambil metrik.`,
      'success',
      7000,
    );
  } else if (oauthError === 'error') {
    showToast(
      `Koneksi platform gagal: ${params.get('message') || 'coba lagi.'}`,
      'error',
      8500,
    );
  }

  params.delete('connected');
  params.delete('oauth');
  params.delete('message');
  params.delete('platform');
  const query = params.toString();
  window.history.replaceState(
    {},
    '',
    `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
  );
}

function handleSession(session) {
  if (!supabase) {
    return;
  }
  const user = session && session.user ? session.user : null;
  if (user) {
    if (state.user && state.user.id === user.id && (state.appStarted || state.appLoading)) {
      return;
    }
    if (state.user && state.user.id !== user.id) {
      resetAppState();
      renderAll();
    }
    startApp(user);
    return;
  }

  if (state.user || state.appStarted) {
    resetAppState();
    renderAll();
  }
  showAuthGate();
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!supabase) {
    return;
  }
  if (state.authBusy) {
    return;
  }

  // Gagal memuat data cloud sebelumnya: tombol berubah jadi "Coba Muat Ulang".
  if (state.user && !state.appStarted) {
    startApp(state.user);
    return;
  }

  const email = (els.authEmail.value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    setAuthStatus('Masukkan alamat email yang valid, mis. nama@email.com.', 'error');
    els.authEmail.focus();
    return;
  }

  setAuthConfigError('');
  setAuthStatus('Mengirim tautan masuk ke email kamu...', 'info');
  setAuthBusy(true, 'Mengirim...');

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        shouldCreateUser: true,
      },
    });
    if (error) {
      const message = String(error.message || '');
      let friendly = message || 'Gagal mengirim tautan masuk.';
      if (/rate|limit|security/i.test(message)) {
        friendly = `Terlalu cepat atau terlalu banyak permintaan. Tunggu sebentar lalu coba lagi. (${message})`;
      } else if (/redirect|url/i.test(message)) {
        friendly = `URL aplikasi belum diizinkan di pengaturan Redirect URLs Supabase Auth. (${message})`;
      }
      setAuthBusy(false, DEFAULT_AUTH_LABEL);
      setAuthStatus(friendly, 'error');
      return;
    }

    setAuthStatus(
      `Tautan masuk sudah dikirim ke ${email}. Buka email itu di perangkat ini untuk masuk. Tidak ketemu? Cek folder spam atau promosi.`,
      'success',
    );
    startAuthCooldown(AUTH_RESEND_COOLDOWN_SECONDS);
  } catch (error) {
    setAuthBusy(false, DEFAULT_AUTH_LABEL);
    setAuthStatus(
      `Gagal mengirim tautan masuk: ${error && error.message ? error.message : 'periksa koneksi internet.'}`,
      'error',
    );
  }
}

function closeAllDialogs() {
  for (const dialog of document.querySelectorAll('dialog[open]')) {
    try {
      closeDialog(dialog);
    } catch {
      // abaikan dialog yang tidak bisa ditutup
    }
  }
}

async function handleLogout() {
  if (!supabase) {
    return;
  }
  if (state.authBusy && state.appLoading) {
    return;
  }
  stopAuthCooldown();
  try {
    await cloudWriteChain;
  } catch {
    // antrean yang gagal tidak boleh menghalangi logout
  }
  try {
    await supabase.auth.signOut();
  } catch {
    // sesi lokal tetap dibersihkan di bawah
  }
  closeAllDialogs();
  resetAppState();
  renderAll();
  if (els.authEmail) {
    els.authEmail.value = '';
  }
  if (els.authUserEmail) {
    els.authUserEmail.textContent = '';
  }
  setAuthBusy(false, DEFAULT_AUTH_LABEL);
  showAuthGate('Kamu sudah keluar dari Studio. Masuk lagi kapan saja lewat tautan email.', 'info');
}

/* --------------------------------------------- sync panel & legacy import */

function formatSyncTime(value) {
  if (!value) {
    return 'Belum pernah';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  try {
    return date.toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString();
  }
}

function syncStatusFor(connection) {
  if (!connection) {
    return { text: 'Belum terhubung', tone: 'off' };
  }
  if (connection.status === 'error') {
    return { text: 'Perlu dihubungkan ulang', tone: 'error' };
  }
  if (connection.last_sync_status === 'success') {
    return { text: 'Sinkron berhasil', tone: 'ok' };
  }
  if (connection.last_sync_status === 'partial') {
    return { text: 'Sinkron sebagian', tone: 'warn' };
  }
  if (connection.last_sync_status === 'error') {
    return { text: 'Sinkron gagal', tone: 'error' };
  }
  return { text: 'Terhubung', tone: 'ok' };
}

function buildSyncCard(provider, connection) {
  const copy = PROVIDER_COPY[provider];
  const status = syncStatusFor(connection);
  const label = PROVIDER_LABELS[provider] || provider;
  const card = el('article', {
    class: `sync-card sync-card-${provider}${connection ? ' is-connected' : ''}`,
    dataset: { provider },
  });

  const head = el(
    'div',
    { class: 'sync-card-head' },
    el(
      'div',
      { class: 'sync-card-tags' },
      el('span', { class: 'sync-provider' }, label),
      el('span', { class: `sync-status sync-status-${status.tone}` }, status.text),
    ),
  );
  if (connection && connection.platform_username) {
    head.append(el('span', { class: 'sync-account' }, connection.platform_username));
  }
  card.append(head);

  card.append(el('p', { class: 'sync-card-hint' }, copy.hint));

  if (connection) {
    card.append(
      el(
        'p',
        { class: 'sync-card-meta' },
        `Terhubung ${formatSyncTime(connection.connected_at)} · Sinkron terakhir ${formatSyncTime(connection.last_sync_at)}`,
      ),
    );
    if (connection.last_sync_message) {
      card.append(el('p', { class: 'sync-card-message' }, connection.last_sync_message));
    }
  } else {
    card.append(el('p', { class: 'sync-card-meta' }, `Butuh: ${copy.need}.`));
  }

  const actions = el('div', { class: 'sync-card-actions' });
  if (connection) {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-ink',
          dataset: { syncAction: 'run', platform: provider },
          disabled: state.syncBusy,
        },
        `Sinkronkan ${label}`,
      ),
      el(
        'button',
        {
          type: 'button',
          class:
            state.disconnectArmed === provider
              ? 'btn btn-small btn-danger-solid'
              : 'btn btn-small btn-danger',
          dataset: { syncAction: 'disconnect', platform: provider },
          disabled: state.syncBusy,
        },
        state.disconnectArmed === provider ? 'Yakin? Putuskan' : 'Putuskan',
      ),
    );
  } else {
    actions.append(
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-small btn-ink',
          dataset: { syncAction: 'connect', platform: provider },
          disabled: state.syncBusy,
        },
        `Hubungkan ${label}`,
      ),
    );
  }
  card.append(actions);
  return card;
}

function renderSyncPanel() {
  const container = els.syncPanel;
  if (!container) {
    return;
  }
  container.replaceChildren();
  if (!state.user || !state.appStarted) {
    return;
  }

  const byProvider = new Map(
    (state.connections || []).map((connection) => [connection.platform, connection]),
  );
  const connectedCount = SYNC_PROVIDERS.filter((provider) => byProvider.has(provider)).length;

  const head = el(
    'div',
    { class: 'sync-head' },
    el(
      'div',
      { class: 'sync-head-copy' },
      el('p', { class: 'sync-kicker' }, 'KONEKSI & SINKRONISASI'),
      el('h3', { class: 'sync-title' }, 'Metrik Otomatis dari Platform'),
      el(
        'p',
        { class: 'sync-note' },
        'Hubungkan akun YouTube, Instagram, atau TikTok. Token disimpan terenkripsi di server dan tidak pernah dikirim ke browser. Sinkron otomatis berjalan tiap hari pukul 03.00 WIB; tombol di bawah untuk sinkron sekarang.',
      ),
    ),
    el(
      'div',
      { class: 'sync-head-actions' },
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-ink',
          dataset: { syncAction: 'run-all' },
          disabled: state.syncBusy || connectedCount === 0,
        },
        state.syncBusy ? 'Menyinkronkan...' : 'Sinkronkan Semua',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn',
          dataset: { syncAction: 'refresh' },
          disabled: state.syncBusy,
        },
        'Muat Ulang Data',
      ),
    ),
  );
  container.append(head);

  if (state.legacyLocal && state.legacyLocal.items.length > 0) {
    container.append(
      el(
        'div',
        { class: 'sync-legacy' },
        el(
          'div',
          { class: 'sync-legacy-copy' },
          el(
            'strong',
            {},
            `Data lokal lama ditemukan: ${state.legacyLocal.items.length} konten`,
          ),
          el(
            'p',
            {},
            'Versi sebelumnya menyimpan data di browser ini. Impor ke akun cloud agar bisa diakses dari perangkat lain dan ikut tersinkron.',
          ),
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-ink',
            dataset: { syncAction: 'import-legacy' },
            disabled: state.syncBusy,
          },
          'Impor ke Cloud',
        ),
      ),
    );
  }

  const grid = el('div', { class: 'sync-grid' });
  for (const provider of SYNC_PROVIDERS) {
    grid.append(buildSyncCard(provider, byProvider.get(provider) || null));
  }
  container.append(grid);

  const logRows = Array.isArray(state.syncLogs) ? state.syncLogs.slice(0, 8) : [];
  const logSection = el(
    'div',
    { class: 'sync-logs' },
    el('h4', { class: 'sync-logs-title' }, 'Riwayat Sinkronisasi'),
  );
  if (logRows.length === 0) {
    logSection.append(
      el('p', { class: 'sync-empty-note' }, 'Belum ada riwayat sinkronisasi. Jalankan sinkron setelah akun terhubung.'),
    );
  } else {
    const list = el('ul', { class: 'sync-log-list' });
    for (const log of logRows) {
      const statusLabel =
        log.status === 'success' ? 'Berhasil' : log.status === 'partial' ? 'Sebagian' : 'Gagal';
      list.append(
        el(
          'li',
          { class: `sync-log sync-log-${log.status}` },
          el('span', { class: 'sync-log-time' }, formatSyncTime(log.created_at)),
          el('span', { class: 'sync-log-platform' }, PROVIDER_LABELS[log.platform] || log.platform),
          el('span', { class: `sync-log-status sync-log-status-${log.status}` }, statusLabel),
          el('span', { class: 'sync-log-msg' }, log.message || '—'),
        ),
      );
    }
    logSection.append(list);
  }
  container.append(logSection);
}

function focusSyncControl(action, platform = null) {
  if (!els.syncPanel) {
    return;
  }
  const selector = platform
    ? `button[data-sync-action="${action}"][data-platform="${platform}"]`
    : `button[data-sync-action="${action}"]`;
  const target = els.syncPanel.querySelector(selector);
  if (target) {
    target.focus({ preventScroll: true });
  }
}

async function refreshCloudData({ silent = false } = {}) {
  if (!supabase || !state.user) {
    return false;
  }
  const userId = state.user.id;
  try {
    const data = await enqueueCloudWrite(() => loadCloudData(userId));
    if (!state.user || state.user.id !== userId) {
      return false;
    }
    state.view = data.preferences.view;
    state.sfx = data.preferences.sfx;
    state.motion = data.preferences.motion;
    state.items = data.items;
    state.connections = data.connections;
    state.syncLogs = data.logs;
    if (data.items.length > 0) {
      state.legacyLocal = null;
    }
    state.disconnectArmed = null;
    syncFxControls();
    renderAll();
    if (state.detailId) {
      refreshDetailTracker(state.detailId);
    }
    if (!silent) {
      showToast('Data cloud dimuat ulang.', 'success');
    }
    return true;
  } catch (error) {
    if (!silent) {
      showToast(`Gagal memuat ulang data: ${error.message}`, 'error', 6500);
    }
    return false;
  }
}

async function runMetricSync(platform = null) {
  if (!supabase || !state.user || state.syncBusy) {
    return;
  }
  state.syncBusy = true;
  state.disconnectArmed = null;
  renderSyncPanel();

  try {
    const result = await requestMetricSync(supabase, platform);
    const results = Array.isArray(result.results) ? result.results : [];
    if (results.length === 0) {
      showToast(
        result.message || 'Belum ada akun platform yang terhubung untuk disinkronkan.',
        'info',
        6000,
      );
    } else {
      const ok = results.filter((entry) => entry.status === 'success').length;
      const partial = results.filter((entry) => entry.status === 'partial').length;
      const failed = results.filter((entry) => entry.status === 'error');
      const details = results
        .map(
          (entry) =>
            `${PROVIDER_LABELS[entry.platform] || entry.platform}: ${entry.snapshotsCreated || 0} baru, ${entry.snapshotsUpdated || 0} diperbarui`,
        )
        .join(' · ');
      const tone = failed.length > 0 ? 'error' : partial > 0 ? 'info' : 'success';
      const headline =
        failed.length > 0
          ? `${ok + partial} dari ${results.length} platform tersinkron.`
          : `Sinkron selesai untuk ${results.length} platform.`;
      const firstError = failed.length > 0 ? ` ${failed[0].message}` : '';
      showToast(`${headline} ${details}.${firstError}`, tone, 8500);
      if (tone === 'success') {
        playSfx('success');
      }
    }
    await refreshCloudData({ silent: true });
  } catch (error) {
    showToast(`Sinkronisasi gagal: ${error.message}`, 'error', 7500);
  } finally {
    state.syncBusy = false;
    renderSyncPanel();
  }
}

async function connectPlatform(platform) {
  if (!supabase || !state.user || state.syncBusy) {
    return;
  }
  state.syncBusy = true;
  state.disconnectArmed = null;
  renderSyncPanel();

  try {
    const url = await startPlatformOAuth(supabase, platform);
    showToast(`Mengarahkan ke halaman izin ${PROVIDER_LABELS[platform]}...`, 'info', 4000);
    window.location.assign(url);
  } catch (error) {
    showToast(
      `Tidak bisa memulai koneksi ${PROVIDER_LABELS[platform]}: ${error.message}`,
      'error',
      8000,
    );
    state.syncBusy = false;
    renderSyncPanel();
    focusSyncControl('connect', platform);
  }
}

async function disconnectPlatformAndRefresh(platform) {
  if (!supabase || !state.user || state.syncBusy) {
    return;
  }
  state.syncBusy = true;
  renderSyncPanel();

  try {
    const removed = await disconnectPlatform(supabase, platform);
    state.disconnectArmed = null;
    state.connections = (state.connections || []).filter(
      (connection) => connection.platform !== platform,
    );
    try {
      state.syncLogs = await fetchSyncLogs(supabase, state.user.id);
    } catch {
      // riwayat log gagal dimuat tidak membatalkan pemutusan koneksi
    }
    showToast(
      removed
        ? `Koneksi ${PROVIDER_LABELS[platform]} diputus. Snapshot yang sudah tercatat tetap tersimpan.`
        : `Tidak ada koneksi ${PROVIDER_LABELS[platform]} yang aktif.`,
      removed ? 'success' : 'info',
      6000,
    );
  } catch (error) {
    showToast(`Gagal memutus koneksi: ${error.message}`, 'error', 7000);
  } finally {
    state.syncBusy = false;
    renderSyncPanel();
  }
}

function importLegacyLocal() {
  const legacy = state.legacyLocal;
  if (!legacy || !Array.isArray(legacy.items) || legacy.items.length === 0) {
    return;
  }
  if (legacy.items.length > 0 && state.items.length > 0) {
    state.legacyLocal = null;
    renderSyncPanel();
    return;
  }
  const imported = legacy.items.map((item) => normalizeImportedItem(item));
  const ok = commitItems(imported, {
    successMessage: `Data lokal berhasil diimpor ke cloud: ${imported.length} konten.`,
  });
  if (!ok) {
    return;
  }
  state.legacyLocal = null;
  if (legacy.preferences) {
    state.view = legacy.preferences.view;
    state.sfx = legacy.preferences.sfx;
    state.motion = legacy.preferences.motion;
    syncFxControls();
    persistPreferences();
    // renderAll agar tampilan (fokus/galeri/tabel/papan) ikut mengikuti preferensi lama.
    renderAll();
  }
  renderSyncPanel();
}

function normalizeImportedItem(item) {
  return {
    ...item,
    metricSnapshots: Array.isArray(item.metricSnapshots)
      ? item.metricSnapshots.map((snapshot) => ({
          ...snapshot,
          source: ['manual', 'import', 'auto'].includes(snapshot.source)
            ? snapshot.source
            : 'import',
          fetchedAt: snapshot.fetchedAt ?? null,
        }))
      : [],
  };
}

function handleSyncPanelClick(event) {
  const trigger = event.target.closest('button[data-sync-action]');
  if (!trigger || !els.syncPanel.contains(trigger)) {
    return;
  }
  const action = trigger.dataset.syncAction;
  const platform = trigger.dataset.platform || null;

  if (action === 'refresh') {
    refreshCloudData();
    return;
  }
  if (action === 'run-all') {
    runMetricSync(null);
    return;
  }
  if (action === 'run' && platform) {
    runMetricSync(platform);
    return;
  }
  if (action === 'connect' && platform) {
    connectPlatform(platform);
    return;
  }
  if (action === 'disconnect' && platform) {
    if (state.disconnectArmed === platform) {
      disconnectPlatformAndRefresh(platform);
    } else {
      state.disconnectArmed = platform;
      renderSyncPanel();
      focusSyncControl('disconnect', platform);
    }
    return;
  }
  if (action === 'import-legacy') {
    state.disconnectArmed = null;
    importLegacyLocal();
  }
}

function bindAuthEvents() {
  if (els.authForm) {
    els.authForm.addEventListener('submit', handleAuthSubmit);
  }
  if (els.authEmail) {
    els.authEmail.addEventListener('input', () => {
      if (els.authStatus && els.authStatus.dataset.type === 'error') {
        setAuthStatus('', 'info');
      }
    });
  }
  if (els.btnLogout) {
    els.btnLogout.addEventListener('click', handleLogout);
  }
  if (els.syncPanel) {
    els.syncPanel.addEventListener('click', handleSyncPanelClick);
  }
}

function bindEvents() {
  els.btnAdd.addEventListener('click', () => openFormDialog(null, 'idea', els.btnAdd));

  els.contentArea.addEventListener('click', handleContentClick);
  els.archiveContent.addEventListener('click', handleContentClick);
  els.reportContent.addEventListener('click', handleContentClick);
  els.contentArea.addEventListener('change', handleContentChange);
  els.contentArea.addEventListener('submit', handleContentSubmit);

  els.btnExportJson.addEventListener('click', exportJsonBackup);
  els.btnImportJson.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', handleImportFile);
  els.confirmImportBtn.addEventListener('click', handleConfirmImport);

  for (const tab of els.workspaceTabs) {
    tab.addEventListener('click', () => {
      setWorkspacePage(tab.dataset.page);
    });
  }

  els.archiveSearch.addEventListener('input', () => {
    state.archiveFilters.search = els.archiveSearch.value;
    renderArchive();
  });

  const onArchiveSelectChange = () => {
    state.archiveFilters.platform = els.archivePlatform.value;
    state.archiveFilters.format = els.archiveFormat.value;
    renderArchive();
  };

  els.archivePlatform.addEventListener('change', onArchiveSelectChange);
  els.archiveFormat.addEventListener('change', onArchiveSelectChange);

  els.archiveFilterForm.addEventListener('submit', (event) => {
    event.preventDefault();
  });

  els.archiveFilterForm.addEventListener('reset', (event) => {
    event.preventDefault();
    resetArchiveFilters();
  });

  window.addEventListener('scroll', updateFloatingTop, { passive: true });
  window.addEventListener('resize', () => {
    updateBoardHint();
    updateFloatingTop();
  });

  els.filterSearch.addEventListener('input', () => {
    state.filters.search = els.filterSearch.value;
    renderAll();
  });

  const onSelectFilterChange = () => {
    state.filters.status = els.filterStatus.value;
    state.filters.platform = els.filterPlatform.value;
    state.filters.format = els.filterFormat.value;
    renderAll();
  };

  els.filterStatus.addEventListener('change', onSelectFilterChange);
  els.filterPlatform.addEventListener('change', onSelectFilterChange);
  els.filterFormat.addEventListener('change', onSelectFilterChange);

  els.filterClash.addEventListener('change', () => {
    state.filters.clashOnly = els.filterClash.checked;
    renderAll();
  });

  els.filterForm.addEventListener('submit', (event) => {
    event.preventDefault();
  });

  els.filterForm.addEventListener('reset', (event) => {
    event.preventDefault();
    resetFilters();
  });

  els.summaryGrid.addEventListener('click', (event) => {
    const card = event.target.closest('button[data-summary]');
    if (!card) {
      return;
    }

    const key = card.dataset.summary;

    if (key === 'clash') {
      state.filters.clashOnly = !state.filters.clashOnly;
    } else if (STATUSES.includes(key)) {
      state.filters.status = state.filters.status === key ? '' : key;
    }

    syncFilterControls();
    renderAll();
  });

  for (const button of els.viewButtons) {
    button.addEventListener('click', () => {
      const nextView = button.dataset.view;
      if (!VIEW_MODES.includes(nextView)) {
        return;
      }
      if (state.view === nextView) {
        return;
      }

      state.view = nextView;
      persistPreferences();
      renderViewSwitch();
      playSfx('click');
      if (state.page === 'archive') {
        renderArchive();
        pulseFx(els.archiveView);
      } else {
        renderContent();
        pulseFx(els.studioView);
      }
    });
  }

  for (const button of els.fxButtons) {
    button.addEventListener('click', () => {
      if (button.dataset.fxToggle === 'sfx') {
        toggleSfxPreference(button);
      } else if (button.dataset.fxToggle === 'motion') {
        toggleMotionPreference(button);
      }
    });
  }

  els.contentForm.addEventListener('input', handleFormFieldChange);
  els.contentForm.addEventListener('change', handleFormFieldChange);
  els.contentForm.addEventListener('submit', handleFormSubmit);

  els.detailEditBtn.addEventListener('click', () => {
    const itemId = state.detailId;
    if (!itemId) {
      return;
    }

    const opener = els.detailDialog._returnFocus || els.btnAdd;
    closeDialog(els.detailDialog);
    openFormDialog(itemId, null, opener);
  });

  els.detailArchiveBtn.addEventListener('click', () => {
    const item = state.items.find((entry) => entry.id === state.detailId);
    if (!item) {
      return;
    }

    const wasArchived = isArchivedItem(item);
    closeDialog(els.detailDialog);
    const saved = wasArchived ? restoreItem(item.id) : archiveItem(item.id);
    if (saved) {
      focusPageTab(wasArchived ? 'archive' : 'studio');
    }
  });

  els.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);

  document.addEventListener('click', (event) => {
    const closeTrigger = event.target.closest('[data-close-dialog]');
    if (!closeTrigger) {
      return;
    }

    const dialog = closeTrigger.closest('dialog');
    if (dialog) {
      closeDialog(dialog);
    }
  });

  for (const dialog of [els.contentDialog, els.detailDialog, els.confirmDialog, els.importDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });
  }

  // Event `close` native dikirim asinkron. Bila dialog yang sama sudah dibuka
  // lagi sebelum event itu tiba, jangan hapus state milik pembukaan yang baru.
  els.importDialog.addEventListener('close', () => {
    if (els.importDialog.open) {
      return;
    }
    state.pendingImport = null;
    syncBodyModalState();
    restoreDialogFocus(els.importDialog);
  });

  els.contentDialog.addEventListener('close', () => {
    if (els.contentDialog.open) {
      return;
    }
    state.editingId = null;
    clearFormErrors();
    syncBodyModalState();
    restoreDialogFocus(els.contentDialog);
  });

  els.detailDialog.addEventListener('close', () => {
    if (els.detailDialog.open) {
      return;
    }
    state.detailId = null;
    syncBodyModalState();
    restoreDialogFocus(els.detailDialog);
  });

  els.confirmDialog.addEventListener('close', () => {
    if (els.confirmDialog.open) {
      return;
    }
    state.deletingId = null;
    syncBodyModalState();
    restoreDialogFocus(els.confirmDialog);
  });
}

function init() {
  populateSelects();

  // v1.0: default Fokus, SFX & Animasi Zine Hidup opt-in (dimuat dari cloud).
  state.view = 'focus';
  state.sfx = false;
  state.motion = false;
  state.page = 'studio';
  syncFxControls();

  bindEvents();
  bindAuthEvents();

  els.issueDate.textContent = formatIssueDate(new Date());
  syncFilterControls();
  syncArchiveFilterControls();
  renderAll();

  // Event `pageshow` dari bfcache (mis. kembali dari halaman OAuth) mereset
  // status sibuk agar tombol koneksi tidak terkunci.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      state.syncBusy = false;
      state.authBusy = false;
      if (state.appStarted) {
        renderAll();
      }
    }
  });

  if (!isSupabaseConfigured || !supabase) {
    showAuthGate();
    setAuthConfigError(
      'Konfigurasi cloud belum lengkap. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di environment Vercel (atau file .env lokal), lalu build ulang aplikasi.',
    );
    setAuthStatus('', 'info');
    if (els.authSubmit) els.authSubmit.disabled = true;
    if (els.authEmail) els.authEmail.disabled = true;
    return;
  }

  const urlError = readAuthUrlError();
  if (urlError) {
    setAuthStatus(
      `Tautan masuk tidak valid atau sudah kedaluwarsa: ${urlError}. Minta tautan baru di bawah.`,
      'error',
    );
    stripAuthErrorFromUrl();
  }

  supabase.auth.onAuthStateChange((event, session) => {
    // Panggilan Supabase di dalam callback sinkron bisa mengunci client;
    // jadwalkan ke task berikutnya.
    setTimeout(() => handleSession(session), 0);
  });

  // Tautan PKCE yang gagal ditukar tetap menyisakan ?code=... di URL tanpa sesi.
  setTimeout(() => {
    if (state.user || state.appStarted) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('code')) {
      params.delete('code');
      const query = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
      );
      setAuthStatus(
        'Tautan masuk sudah kedaluwarsa atau pernah dipakai. Minta tautan baru di bawah.',
        'error',
      );
    }
  }, 4000);
}

init();
