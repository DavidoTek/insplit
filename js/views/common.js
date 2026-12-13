// Shared building blocks for all pages.
import { t, getLocale } from '../i18n.js';
import { formatMoney } from '../money.js';
import { el, icon } from '../ui.js';
import { back } from '../nav.js';

export const money = (minor, currency) => formatMoney(minor || 0, currency, getLocale());

/**
 * Page layout: top app bar (back button, title, actions), scrollable body, optional sticky footer.
 * backTo: fallback path for the back button (omit for the start page).
 */
export function page({ title, subtitle, backTo, actions = [], body, footer, logo = false }) {
  return el('div', { class: 'page' + (footer ? ' has-footer' : '') },
    el('header', { class: 'appbar' },
      backTo != null
        ? el('button', { type: 'button', class: 'icon-btn', 'aria-label': t('back'), onclick: () => back(backTo) }, icon('back'))
        : logo ? el('img', { src: 'icons/icon.svg', alt: '', class: 'appbar-logo', width: 32, height: 32 }) : null,
      el('div', { class: 'appbar-titles' },
        el('h1', { tabindex: '-1' }, title),
        subtitle ? el('p', { class: 'appbar-sub' }, subtitle) : null),
      el('div', { class: 'appbar-actions' }, actions)),
    el('main', { class: 'page-body' }, body),
    footer ? el('footer', { class: 'bottombar' }, el('div', { class: 'bottombar-inner' }, footer)) : null);
}

export function emptyState(title, hint, action) {
  return el('div', { class: 'empty' },
    el('p', { class: 'empty-title' }, title),
    hint ? el('p', { class: 'muted' }, hint) : null,
    action || null);
}

export function iconLink(href, iconName, label) {
  return el('a', { class: 'icon-btn', href, 'aria-label': label, title: label }, icon(iconName));
}

export function iconButton(iconName, label, onclick, cls = '') {
  return el('button', { type: 'button', class: `icon-btn ${cls}`.trim(), 'aria-label': label, title: label, onclick }, icon(iconName));
}

export const invoiceTitle = (inv) => inv.description?.trim() || t('untitled_invoice');

export function personName(event, id) {
  return event.people.find((p) => p.id === id)?.name ?? '?';
}

export const eventPath = (event) => `/e/${encodeURIComponent(event.id)}`;
