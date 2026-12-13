// DOM helpers, icons, dialogs and toasts.
// User content is always inserted as text (never innerHTML) to avoid XSS.
import { t } from './i18n.js';

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'multiple', 'required', 'readOnly']);

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (PROPS.has(k)) node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(node, c);
    else node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// Icons (24×24, stroke based). Static, trusted markup.
const ICONS = {
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" stroke-width="3"/>',
  report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  receipt: '<path d="M5 3h14v18l-2.33-1.5L14.33 21 12 19.5 9.67 21l-2.34-1.5L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  split: '<circle cx="9" cy="7" r="3.5"/><path d="M2 21v-1.5A4.5 4.5 0 0 1 6.5 15h5a4.5 4.5 0 0 1 4.5 4.5V21"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7M19 15a4.5 4.5 0 0 1 3 4.2V21"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  clip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  chevron: '<path d="M9 18l6-6-6-6"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = `icon ${cls}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICONS[name]}</svg>`;
  return span;
}

export function truncate(text, max) {
  const chars = [...(text || '')];
  return chars.length > max ? chars.slice(0, max - 1).join('').trimEnd() + '…' : text;
}

let idCounter = 0;
export const nextId = (prefix = 'id') => `${prefix}-${++idCounter}`;

// ---- dialogs ----

/**
 * Opens a modal <dialog>. buttons: [{label, value, class, primary}]
 * Resolves with the value of the clicked button ('' when dismissed with Escape).
 */
export function openDialog({ title, content, buttons = [], onOpen, validate }) {
  return new Promise((resolve) => {
    const titleId = nextId('dlg');
    const dlg = el('dialog', { class: 'dialog', 'aria-labelledby': titleId });
    const form = el('form', { method: 'dialog', novalidate: true },
      el('h2', { id: titleId, class: 'dialog-title' }, title),
      el('div', { class: 'dialog-body' }, content),
      el('div', { class: 'dialog-actions' }, buttons.map((b) => el('button', {
        type: b.primary ? 'submit' : 'button',
        class: `btn ${b.class || (b.primary ? 'btn-primary' : 'btn-secondary')}`,
        value: b.value,
        onclick: b.primary ? null : () => dlg.close(b.value),
      }, b.icon ? icon(b.icon) : null, b.label))));
    form.addEventListener('submit', (e) => {
      if (validate && !validate()) e.preventDefault();
    });
    dlg.append(form);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue);
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
    onOpen?.(dlg);
  });
}

export async function confirmDialog(message, { ok = t('ok'), danger = false, title = '' } = {}) {
  const value = await openDialog({
    title: title || message,
    content: title ? el('p', {}, message) : null,
    buttons: [
      { label: t('cancel'), value: 'cancel' },
      { label: ok, value: 'ok', primary: true, class: danger ? 'btn-danger' : 'btn-primary' },
    ],
  });
  return value === 'ok';
}

export async function promptDialog({ title, label, value = '', ok = t('save'), validate }) {
  const inputId = nextId('prompt');
  const errorId = nextId('err');
  const input = el('input', { id: inputId, type: 'text', class: 'input', value, autocomplete: 'off', 'aria-describedby': errorId });
  const error = el('p', { id: errorId, class: 'field-error', role: 'alert' });
  const result = await openDialog({
    title,
    content: el('div', { class: 'field' }, el('label', { for: inputId, class: 'label' }, label), input, error),
    buttons: [
      { label: t('cancel'), value: 'cancel' },
      { label: ok, value: 'ok', primary: true },
    ],
    onOpen: () => { input.focus(); input.select(); },
    validate: () => {
      const msg = validate ? validate(input.value.trim()) : (input.value.trim() ? '' : t('name_required'));
      error.textContent = msg || '';
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg) input.focus();
      return !msg;
    },
  });
  return result === 'ok' ? input.value.trim() : null;
}

// ---- toast ----

let toastTimer = null;
export function toast(message, { action, onAction, duration = 3500 } = {}) {
  const region = document.getElementById('toast');
  clearTimeout(toastTimer);
  region.replaceChildren(el('div', { class: 'toast' },
    el('span', {}, message),
    action ? el('button', { class: 'toast-action', type: 'button', onclick: () => { region.replaceChildren(); onAction?.(); } }, action) : null));
  if (duration) toastTimer = setTimeout(() => region.replaceChildren(), duration);
}

// ---- misc ----

export function formatBytes(bytes, locale) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: i ? 1 : 0 }).format(v)} ${units[i]}`;
}

/** Saves a Blob as a file via a temporary download link. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function slugify(text) {
  return (text || 'event').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'event';
}
