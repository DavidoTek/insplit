// Start page (list of events), event create/edit form and settings dialog.
import { t, getLocale, getLangPref, setLangPref, LANGUAGES } from '../i18n.js';
import { invoiceTotal, invoiceShares } from '../money.js';
import * as db from '../db.js';
import { el, icon, toast, confirmDialog, openDialog, nextId, formatBytes } from '../ui.js';
import { go, back, refresh, resetTo } from '../nav.js';
import { page, emptyState, money, iconButton, eventPath } from './common.js';

// ---------------------------------------------------------------- events list

export async function viewHome() {
  const [events, invoices] = await Promise.all([db.listEvents(), db.listAllInvoices()]);
  events.sort((a, b) => b.updatedAt - a.updatedAt);
  const byEvent = new Map();
  for (const inv of invoices) {
    if (!byEvent.has(inv.eventId)) byEvent.set(inv.eventId, []);
    byEvent.get(inv.eventId).push(inv);
  }

  const newBtn = el('a', { class: 'btn btn-primary btn-block', href: '#/new' }, icon('plus'), t('new_event'));

  const body = events.length
    ? el('ul', { class: 'card-list', 'aria-label': t('events') }, events.map((ev) => {
      const list = byEvent.get(ev.id) || [];
      const total = list.reduce((s, inv) => s + invoiceTotal(inv), 0);
      return el('li', {},
        el('a', { class: 'card card-link', href: '#' + eventPath(ev) },
          el('span', { class: 'card-main' },
            el('span', { class: 'card-title' }, ev.name),
            ev.description ? el('span', { class: 'card-desc' }, ev.description) : null,
            el('span', { class: 'card-meta' },
              `${t('persons_count', { n: ev.people.length })} · ${t('invoices_count', { n: list.length })}`)),
          el('span', { class: 'card-amount' }, money(total, ev.currency)),
          icon('chevron', 'chevron')));
    }))
    : emptyState(t('no_events'), t('no_events_hint'));

  return {
    title: t('events'),
    node: page({
      title: 'insplit',
      subtitle: t('app_tagline'),
      logo: true,
      actions: [iconButton('settings', t('settings'), openSettings)],
      body: [el('h2', { class: 'section-title' }, t('events')), body],
      footer: newBtn,
    }),
  };
}

// ---------------------------------------------------------------- event form

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'AUD', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'HUF', 'INR', 'ISK',
  'JPY', 'MXN', 'NOK', 'NZD', 'PLN', 'RON', 'SEK', 'THB', 'TRY', 'ZAR'];
const LAST_CURRENCY_KEY = 'insplit.lastCurrency';

function defaultCurrency() {
  const last = localStorage.getItem(LAST_CURRENCY_KEY);
  if (last) return last;
  const region = (navigator.language || '').split('-')[1]?.toUpperCase();
  return { US: 'USD', GB: 'GBP', CH: 'CHF', CA: 'CAD', AU: 'AUD' }[region] || 'EUR';
}

function currencyLabel(code) {
  try {
    return `${code} – ${new Intl.DisplayNames([getLocale()], { type: 'currency' }).of(code)}`;
  } catch {
    return code;
  }
}

export async function viewEventForm({ eid }) {
  const isNew = !eid;
  let event;
  let invoices = [];
  if (isNew) {
    event = { id: db.uid(), name: '', description: '', currency: defaultCurrency(), people: [], defaultPayer: '', createdAt: Date.now() };
  } else {
    event = await db.getEvent(eid);
    if (!event) return { redirect: '/', notFound: true };
    invoices = await db.listInvoices(eid);
  }

  // People who paid an invoice or have a share in one can't be removed.
  const order = event.people.map((p) => p.id);
  const locked = new Set();
  for (const inv of invoices) {
    for (const [id, v] of Object.entries(invoiceShares(inv, order))) if (v > 0) locked.add(id);
    if (inv.paidBy) locked.add(inv.paidBy);
  }

  const nameId = nextId('f');
  const nameErr = nextId('e');
  const nameInput = el('input', {
    id: nameId, class: 'input', type: 'text', value: event.name, required: true, autocomplete: 'off',
    placeholder: t('event_name_placeholder'), 'aria-describedby': nameErr, enterkeyhint: 'next',
  });
  const descId = nextId('f');
  const descInput = el('textarea', { id: descId, class: 'input', rows: 2, placeholder: t('event_description_placeholder') });
  descInput.value = event.description || '';
  const curId = nextId('f');
  const codes = CURRENCIES.includes(event.currency) ? CURRENCIES : [event.currency, ...CURRENCIES];
  const currencySelect = el('select', { id: curId, class: 'input', disabled: invoices.length > 0, 'aria-describedby': invoices.length ? curId + '-hint' : null },
    codes.map((c) => el('option', { value: c, selected: c === event.currency }, currencyLabel(c))));

  // People rows
  const rows = event.people.map((p) => ({ id: p.id, name: p.name }));
  if (isNew) rows.push({ id: db.uid(), name: '' }, { id: db.uid(), name: '' });
  const peopleList = el('ol', { class: 'people-inputs' });
  const peopleErr = el('p', { class: 'field-error', role: 'alert' });

  // Default for "Who paid?": options follow the names typed above.
  const payerId = nextId('f');
  let payerValue = event.defaultPayer || '';
  const payerSelect = el('select', {
    id: payerId, class: 'input', 'aria-describedby': `${payerId}-hint`,
    onchange: () => { payerValue = payerSelect.value; },
  });
  function renderPayerOptions() {
    const named = rows.filter((r) => r.name.trim());
    payerSelect.replaceChildren(
      el('option', { value: '' }, t('payer_none')),
      ...named.map((r) => el('option', { value: r.id }, r.name.trim())));
    // Keep the choice even while its name is briefly empty during editing.
    payerSelect.value = named.some((r) => r.id === payerValue) ? payerValue : '';
  }

  function renderRows(focusIndex = -1) {
    peopleList.replaceChildren(...rows.map((row, i) => {
      const labelOf = () => row.name.trim() || t('person_n', { n: i + 1 });
      const removeBtn = iconButton('trash', t('remove_person', { name: labelOf() }), () => {
        if (locked.has(row.id)) { toast(t('person_has_invoices', { name: labelOf() })); return; }
        rows.splice(i, 1);
        renderRows(Math.min(i, rows.length - 1));
      }, locked.has(row.id) ? 'is-locked' : '');
      const input = el('input', {
        class: 'input', type: 'text', value: row.name, autocomplete: 'off', placeholder: t('person_placeholder'),
        'aria-label': t('person_n', { n: i + 1 }), enterkeyhint: i === rows.length - 1 ? 'done' : 'next',
        oninput: (e) => {
          row.name = e.target.value;
          renderPayerOptions();
          const label = t('remove_person', { name: labelOf() });
          removeBtn.setAttribute('aria-label', label);
          removeBtn.title = label;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (i === rows.length - 1) { if (row.name.trim()) addRow(); } else peopleList.querySelectorAll('input')[i + 1].focus();
          }
        },
      });
      return el('li', { class: 'person-input-row' }, input, removeBtn);
    }));
    if (focusIndex >= 0) peopleList.querySelectorAll('input')[focusIndex]?.focus();
    renderPayerOptions();
  }
  function addRow() {
    rows.push({ id: db.uid(), name: '' });
    renderRows(rows.length - 1);
  }
  renderRows();

  const snapshot = () => JSON.stringify([nameInput.value, descInput.value, currencySelect.value, payerValue, rows.map((r) => [r.id, r.name])]);
  const initial = snapshot();
  let saved = false;

  async function save() {
    const name = nameInput.value.trim();
    nameInput.setAttribute('aria-invalid', name ? 'false' : 'true');
    document.getElementById(nameErr).textContent = name ? '' : t('name_required');
    if (!name) { nameInput.focus(); return; }

    const people = [];
    const seen = new Set();
    for (const row of rows) {
      const pname = row.name.trim().replace(/\s+/g, ' ');
      if (!pname) {
        if (locked.has(row.id)) { peopleErr.textContent = t('name_required'); return; }
        continue;
      }
      const key = pname.toLocaleLowerCase();
      if (seen.has(key)) { peopleErr.textContent = t('duplicate_person', { name: pname }); return; }
      seen.add(key);
      people.push({ id: row.id, name: pname });
    }
    peopleErr.textContent = '';

    // Clean up removed people (who have no shares) from existing invoices.
    const keep = new Set(people.map((p) => p.id));
    const changed = [];
    for (const inv of invoices) {
      const splitAmong = (inv.splitAmong || []).filter((id) => keep.has(id));
      const amounts = Object.fromEntries(Object.entries(inv.amounts || {}).filter(([id]) => keep.has(id)));
      if (splitAmong.length !== (inv.splitAmong || []).length || Object.keys(amounts).length !== Object.keys(inv.amounts || {}).length) {
        changed.push({ ...inv, splitAmong, amounts });
      }
    }

    const defaultPayer = people.some((p) => p.id === payerValue) ? payerValue : '';
    Object.assign(event, { name, description: descInput.value.trim(), currency: currencySelect.value, people, defaultPayer });
    try {
      await db.saveEventWithInvoices(event, changed);
    } catch (err) {
      console.error(err);
      toast(t('storage_error'));
      return;
    }
    localStorage.setItem(LAST_CURRENCY_KEY, event.currency);
    navigator.storage?.persist?.().catch(() => {});
    saved = true;
    if (isNew) go(eventPath(event), { replace: true, force: true });
    else { toast(t('saved')); back(eventPath(event), { force: true }); }
  }

  async function remove() {
    if (!(await confirmDialog(t('delete_event_confirm', { name: event.name }), { ok: t('delete'), danger: true }))) return;
    await db.deleteEvent(event.id);
    saved = true;
    toast(t('event_deleted'));
    resetTo('/');
  }

  const form = el('form', { class: 'form', novalidate: true, onsubmit: (e) => { e.preventDefault(); save(); } },
    el('div', { class: 'field' },
      el('label', { for: nameId, class: 'label' }, t('event_name')),
      nameInput,
      el('p', { id: nameErr, class: 'field-error', role: 'alert' })),
    el('div', { class: 'field' },
      el('label', { for: descId, class: 'label' }, t('event_description')),
      descInput),
    el('div', { class: 'field' },
      el('label', { for: curId, class: 'label' }, t('currency')),
      currencySelect,
      invoices.length ? el('p', { id: curId + '-hint', class: 'muted small' }, t('currency_locked')) : null),
    el('fieldset', { class: 'field' },
      el('legend', { class: 'label' }, t('people')),
      peopleList,
      peopleErr,
      el('button', { type: 'button', class: 'btn btn-secondary', onclick: addRow }, icon('userPlus'), t('add_person'))),
    el('div', { class: 'field' },
      el('label', { for: payerId, class: 'label' }, t('default_payer')),
      payerSelect,
      el('p', { id: `${payerId}-hint`, class: 'muted small' }, t('default_payer_hint'))),
    isNew ? null : el('div', { class: 'danger-zone' },
      el('button', { type: 'button', class: 'btn btn-danger-outline', onclick: remove }, icon('trash'), t('delete_event'))),
    // Hidden submit so "Enter" in the name field saves.
    el('button', { type: 'submit', hidden: true, tabindex: '-1' }));

  return {
    title: isNew ? t('new_event') : t('edit_event'),
    node: page({
      title: isNew ? t('new_event') : t('edit_event'),
      subtitle: isNew ? null : event.name,
      backTo: isNew ? '/' : eventPath(event),
      body: form,
      footer: el('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: save }, icon('check'), t('save')),
    }),
    isDirty: () => !saved && snapshot() !== initial,
    ...(isNew ? { focus: nameInput } : {}),
  };
}

// ---------------------------------------------------------------- settings

async function openSettings() {
  const langId = nextId('f');
  const pref = getLangPref();
  const select = el('select', { id: langId, class: 'input' },
    el('option', { value: 'auto', selected: pref === 'auto' }, t('lang_auto')),
    Object.entries(LANGUAGES).map(([code, label]) => el('option', { value: code, selected: pref === code, lang: code }, label)));
  const usage = el('p', { class: 'muted small' });
  navigator.storage?.estimate?.().then(({ usage: u }) => {
    if (u != null) usage.textContent = t('storage_used', { size: formatBytes(u, getLocale()) });
  });
  const importInput = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });

  let dlg;
  const result = openDialog({
    title: t('settings'),
    content: [
      el('div', { class: 'field' }, el('label', { for: langId, class: 'label' }, t('language')), select),
      el('section', { class: 'field' },
        el('h3', { class: 'label' }, t('backup')),
        el('p', { class: 'muted small' }, t('backup_hint')),
        el('div', { class: 'stack' },
          el('button', {
            type: 'button', class: 'btn btn-secondary',
            onclick: async () => { const { exportBackup } = await import('../backup.js'); exportBackup(); },
          }, icon('download'), t('export_backup')),
          el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => importInput.click() }, icon('share'), t('import_backup'))),
        usage),
      importInput,
    ],
    buttons: [{ label: t('close'), value: 'close', primary: true }],
    onOpen: (d) => { dlg = d; },
  });

  select.addEventListener('change', () => {
    setLangPref(select.value);
    dlg.close('lang');
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    if (!file) return;
    dlg.close('import');
    const { importBackup } = await import('../backup.js');
    if (await importBackup(file)) refresh();
  });

  if ((await result) === 'lang') refresh();
}
