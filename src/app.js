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
  getProgress,
  getClashMap,
  isClashing,
  getFilteredItems,
  getStudioSummary,
} from './content-engine.js';
import { loadContent, saveContent } from './storage.js';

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

const MAX_CHECKLIST_LABEL = 120;

const DAYS_SHORT = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const MONTHS_TITLE = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const state = {
  items: [],
  filters: { ...DEFAULT_FILTERS },
  view: 'board',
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
  btnAdd: byId('btn-add-content'),
  toastRegion: byId('toast-region'),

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

  confirmDialog: byId('confirm-dialog'),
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

function populateSelects() {
  for (const status of STATUSES) {
    els.filterStatus.append(new Option(STATUS_LABELS[status], status));
    els.fieldStatus.append(new Option(STATUS_LABELS[status], status));
  }

  for (const platform of PLATFORMS) {
    els.filterPlatform.append(new Option(platform, platform));
    els.fieldPlatform.append(new Option(platform, platform));
  }

  for (const format of FORMATS) {
    els.filterFormat.append(new Option(format, format));
    els.fieldFormat.append(new Option(format, format));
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

function renderViewSwitch() {
  for (const button of els.viewButtons) {
    button.setAttribute('aria-pressed', button.dataset.view === state.view ? 'true' : 'false');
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

function buildCard(item, clashMap) {
  const progress = getProgress(item.checklist);
  const clashCount = isClashing(item, clashMap) ? clashMap[item.targetDate] : 0;
  const isExpanded = state.expanded.has(item.id);
  const hasDate = isValidDateString(item.targetDate);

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

  if (typeof item.hook === 'string' && item.hook.trim() !== '') {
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

  actions.append(
    el(
      'button',
      { type: 'button', class: 'btn btn-small', dataset: { action: 'detail', id: item.id } },
      'Detail',
    ),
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

  children.push(actions);

  return el(
    'article',
    { class: `content-card status-${item.status}`, dataset: { id: item.id } },
    children,
  );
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
      for (const item of columnItems) {
        body.append(buildCard(item, clashMap));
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

function renderContent() {
  const previousBoard = els.contentArea.querySelector('.board-scroll');
  const previousScrollLeft = previousBoard ? previousBoard.scrollLeft : 0;

  const total = state.items.length;
  const visibleItems = getFilteredItems(state.items, state.filters);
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

  const clashMap = getClashMap(state.items);

  if (state.view === 'board') {
    const nodes = buildBoard(visibleItems, clashMap, filtering);
    els.contentArea.replaceChildren(...nodes);
  } else {
    const list = el(
      'div',
      { class: 'content-list' },
      visibleItems.map((item) => buildCard(item, clashMap)),
    );
    els.contentArea.replaceChildren(list);
  }

  const nextBoard = els.contentArea.querySelector('.board-scroll');
  if (nextBoard && previousBoard) {
    nextBoard.scrollLeft = previousScrollLeft;
  }
}

function renderAll() {
  renderSummary();
  renderViewSwitch();
  renderContent();
  updateFilterUi();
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
  if (clashCount >= 2) {
    top.append(el('span', { class: 'tag tag-clash' }, `PADAT! ${clashCount}`));
  }
  nodes.push(top);

  nodes.push(el('h3', { class: 'detail-title' }, item.title));

  if (clashCount >= 2) {
    nodes.push(
      el(
        'p',
        { class: 'detail-clash-banner' },
        `PADAT! ${clashCount} konten aktif dijadwalkan di tanggal yang sama. Geser salah satu jadwal kalau mau lebih lega.`,
      ),
    );
  }

  nodes.push(
    el(
      'dl',
      { class: 'detail-meta' },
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
    ),
  );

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
        'Centang, tambah, atau hapus langkah lewat tombol Checklist di kartu konten.',
      ),
    ),
  );

  els.detailBody.replaceChildren(...nodes);
  els.detailBody.scrollTop = 0;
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
  els.confirmItemTitle.textContent = item.title;
  showDialog(els.confirmDialog, opener);

  const cancelButton = els.confirmDialog.querySelector('.modal-actions [data-close-dialog]');
  if (cancelButton) {
    cancelButton.focus();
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

  state.expanded.delete(item.id);
  const nextItems = state.items.filter((entry) => entry.id !== item.id);
  commitItems(nextItems, {
    successMessage: `“${shorten(item.title, 44)}” dihapus dari studio.`,
  });
  els.studioBoard.focus({ preventScroll: true });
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
  if (!trigger || !els.contentArea.contains(trigger)) {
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
  els.contentArea.addEventListener('change', handleContentChange);
  els.contentArea.addEventListener('submit', handleContentSubmit);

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
      if (nextView !== 'board' && nextView !== 'list') {
        return;
      }
      if (state.view === nextView) {
        return;
      }

      state.view = nextView;
      renderViewSwitch();
      renderContent();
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
  });

  els.detailDialog.addEventListener('close', () => {
    state.detailId = null;
    syncBodyModalState();
  });

  els.confirmDialog.addEventListener('close', () => {
    state.deletingId = null;
    syncBodyModalState();
  });
}

function init() {
  populateSelects();

  const narrowScreen =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 760px)').matches;
  state.view = narrowScreen ? 'list' : 'board';

  bindEvents();

  const loaded = loadContent();
  state.items = loaded.items;
  state.filters = { ...DEFAULT_FILTERS };

  els.issueDate.textContent = formatIssueDate(new Date());
  syncFilterControls();
  renderAll();

  if (loaded.source === 'recovered') {
    showToast(
      'Data lokal rusak atau versinya tidak cocok. Studio dikembalikan ke contoh awal yang aman.',
      'warning',
      7500,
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
