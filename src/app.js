import {
  PLATFORMS,
  FORMATS,
  STATUSES,
  HOOK_MAX_LENGTH,
  isValidDateString,
  validateContentItem,
  validateStatusChange,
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
} from './content-engine.js';
import {
  VIEW_MODES,
  loadContent,
  loadViewPreference,
  saveContent,
  saveViewPreference,
} from './storage.js';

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
  expanded: new Set(),
  editingId: null,
  detailId: null,
  deletingId: null,
};

let idCounter = 0;

function byId(id) {
  return document.getElementById(id);
}

const els = {
  issueDate: byId('issue-date'),
  mainContent: byId('main-content'),
  workspaceTabs: Array.from(document.querySelectorAll('.workspace-tab')),
  navStudioCount: byId('nav-studio-count'),
  navArchiveCount: byId('nav-archive-count'),
  studioView: byId('studio-view'),
  archiveView: byId('archive-view'),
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

  archiveTotalCount: byId('archive-total-count'),
  archiveSessionCount: byId('archive-session-count'),
  archiveResultCount: byId('archive-result-count'),
  archiveContent: byId('archive-content'),
  archiveFilterForm: byId('archive-filter-form'),
  archiveSearch: byId('archive-search'),
  archivePlatform: byId('archive-platform'),
  archiveFormat: byId('archive-format'),
  archiveReset: byId('archive-reset'),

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
  fieldNotes: byId('field-notes'),
  errorTitle: byId('error-title'),
  errorPlatform: byId('error-platform'),
  errorFormat: byId('error-format'),
  errorStatus: byId('error-status'),
  errorTargetDate: byId('error-targetDate'),
  errorHook: byId('error-hook'),
  errorAudience: byId('error-audience'),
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

function showToast(message, type = 'info', duration = 4800) {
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

function buildTable(items, clashMap) {
  const table = el('table', { class: 'content-table content-table-studio' });
  table.append(el('caption', { class: 'sr-only' }, 'Tabel konten studio'));

  const headRow = el('tr');
  const columns = [
    ['Judul konten', 'col-title'],
    ['Status', 'col-status'],
    ['Tanggal', 'col-date'],
    ['Progres', 'col-progress'],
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

  const onArchive = state.page === 'archive';
  els.studioView.hidden = onArchive;
  els.archiveView.hidden = !onArchive;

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
  updateFilterUi();
  updateFloatingTop();
}

function setWorkspacePage(page) {
  const nextPage = page === 'archive' ? 'archive' : 'studio';
  if (state.page === nextPage) {
    return;
  }

  state.page = nextPage;
  renderAll();
}

/* --------------------------------------------------------------- toasts */

function commitItems(nextItems, { successMessage = null } = {}) {
  state.items = nextItems;
  const saved = saveContent(nextItems);
  renderAll();

  if (!saved) {
    showToast(
      'Perubahan ada di memori, tapi gagal ditulis ke penyimpanan lokal. Cek izin atau kuota browser.',
      'error',
    );
    return false;
  }

  if (successMessage) {
    showToast(successMessage, 'success');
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
    checklist: existing ? existing.checklist.map((step) => ({ ...step })) : [],
    notes: els.fieldNotes.value.trim(),
    createdAt: existing ? existing.createdAt : new Date().toISOString(),
    archivedAt: existing ? existing.archivedAt ?? null : null,
  };

  const validation = validateContentItem(candidate);
  if (!validation.valid) {
    showFormErrors(validation.errors);
    return;
  }

  const statusCheck = validateStatusChange(candidate, candidate.status);
  if (!statusCheck.valid) {
    showFormErrors({ targetDate: statusCheck.error });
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
    ? 'Konten ini akan dihapus permanen dari arsip lokalmu.'
    : 'Konten ini akan dihapus permanen dari studio lokalmu.';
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
  });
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
  focusChecklistInput(itemId);
}

/* --------------------------------------------------------------- events */

function handleContentClick(event) {
  const trigger = event.target.closest('[data-action]');
  if (
    !trigger ||
    (!els.contentArea.contains(trigger) && !els.archiveContent.contains(trigger))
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

function bindEvents() {
  els.btnAdd.addEventListener('click', () => openFormDialog(null, 'idea', els.btnAdd));

  els.contentArea.addEventListener('click', handleContentClick);
  els.archiveContent.addEventListener('click', handleContentClick);
  els.contentArea.addEventListener('change', handleContentChange);
  els.contentArea.addEventListener('submit', handleContentSubmit);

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
      saveViewPreference(nextView);
      renderViewSwitch();
      if (state.page === 'archive') {
        renderArchive();
      } else {
        renderContent();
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

  for (const dialog of [els.contentDialog, els.detailDialog, els.confirmDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });
  }

  els.contentDialog.addEventListener('close', () => {
    state.editingId = null;
    clearFormErrors();
    syncBodyModalState();
    restoreDialogFocus(els.contentDialog);
  });

  els.detailDialog.addEventListener('close', () => {
    state.detailId = null;
    syncBodyModalState();
    restoreDialogFocus(els.detailDialog);
  });

  els.confirmDialog.addEventListener('close', () => {
    state.deletingId = null;
    syncBodyModalState();
    restoreDialogFocus(els.confirmDialog);
  });
}

function init() {
  populateSelects();

  // v0.4: Fokus jadi tampilan default; preferensi terakhir diingat lintas reload.
  state.view = loadViewPreference();
  state.page = 'studio';

  bindEvents();

  const loaded = loadContent();
  state.items = loaded.items;
  state.filters = { ...DEFAULT_FILTERS };
  state.archiveFilters = { ...DEFAULT_ARCHIVE_FILTERS };

  els.issueDate.textContent = formatIssueDate(new Date());
  syncFilterControls();
  syncArchiveFilterControls();
  renderAll();

  if (loaded.source === 'recovered') {
    showToast(
      'Data lokal rusak atau versinya tidak cocok. Studio dikembalikan ke contoh awal yang aman.',
      'warning',
      7500,
    );
  } else if (loaded.source === 'migrated') {
    showToast(
      'Data lokal diperbarui ke format v0.3. Semua konten tetap aman.',
      'info',
      5600,
    );
  }

  if (!loaded.saved) {
    showToast(
      'Penyimpanan lokal tidak tersedia. Perubahan hanya bertahan selama tab ini terbuka.',
      'error',
      8000,
    );
  }
}

init();
