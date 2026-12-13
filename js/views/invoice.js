// Invoice forms. One data model covers all four invoice types:
//   individual (one person) · evenly split · different amounts · split + individual amounts.
// Single-person invoices use the simple form, everything else the shared form.
import { t, getLocale } from '../i18n.js';
import { parseAmount, formatInput, currencyDigits, currencySymbol, invoiceShares, invoiceTotal, invoiceKind } from '../money.js';
import * as db from '../db.js';
import { el, icon, toast, confirmDialog, nextId } from '../ui.js';
import { back } from '../nav.js';
import { attachmentEditor } from '../attachments.js';
import { page, money, iconButton, invoiceTitle, eventPath } from './common.js';

export async function viewNewIndividual({ eid, pid }) {
  const event = await db.getEvent(eid);
  if (!event) return { redirect: '/', notFound: true };
  const person = event.people.find((p) => p.id === pid);
  if (!person) return { redirect: eventPath(event), notFound: true };
  return invoiceForm(event, null, { mode: 'individual', person });
}

export async function viewNewShared({ eid }) {
  const event = await db.getEvent(eid);
  if (!event) return { redirect: '/', notFound: true };
  if (!event.people.length) return { redirect: eventPath(event) };
  return invoiceForm(event, null, { mode: 'shared' });
}

export async function viewEditInvoice({ eid, iid }) {
  const [event, invoice] = await Promise.all([db.getEvent(eid), db.getInvoice(iid)]);
  if (!event) return { redirect: '/', notFound: true };
  if (!invoice || invoice.eventId !== eid) return { redirect: eventPath(event), notFound: true };
  if (invoiceKind(invoice) === 'individual') {
    const pid = Object.keys(invoice.amounts).find((id) => invoice.amounts[id] > 0);
    const person = event.people.find((p) => p.id === pid);
    if (person) return invoiceForm(event, invoice, { mode: 'individual', person });
  }
  return invoiceForm(event, invoice, { mode: 'shared' });
}

/** Text input for an amount with live validation. */
function amountField({ id, label, value, digits, symbol, large = false, onInput, describedBy }) {
  const errId = `${id}-err`;
  const input = el('input', {
    id, type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next',
    class: `input amount-input${large ? ' amount-large' : ''}`,
    value: formatInput(value || 0, digits, getLocale()),
    placeholder: new Intl.NumberFormat(getLocale(), { minimumFractionDigits: digits }).format(0),
    'aria-describedby': [describedBy, errId].filter(Boolean).join(' '),
    oninput: () => { validate(); onInput?.(); },
  });
  const error = el('p', { id: errId, class: 'field-error', role: 'alert' });
  const wrap = el('div', { class: `amount-wrap${large ? ' amount-wrap-large' : ''}` },
    el('span', { class: 'currency-tag', 'aria-hidden': 'true' }, symbol), input);
  function validate() {
    const v = parseAmount(input.value, digits);
    const bad = v === null;
    input.setAttribute('aria-invalid', bad ? 'true' : 'false');
    error.textContent = bad ? t('amount_invalid') : '';
    return v;
  }
  return { input, wrap, error, label, value: () => parseAmount(input.value, digits), validate };
}

function invoiceForm(event, invoice, { mode, person }) {
  const isNew = !invoice;
  const cur = event.currency;
  const digits = currencyDigits(cur);
  const symbol = currencySymbol(cur, getLocale());
  const order = event.people.map((p) => p.id);
  const inv = invoice
    ? structuredClone(invoice)
    : { id: db.uid(), eventId: event.id, description: '', shared: 0, splitAmong: [...order], amounts: {}, attachments: [] };

  const descId = nextId('f');
  const descInput = el('input', {
    id: descId, type: 'text', class: 'input', value: inv.description, autocomplete: 'off', enterkeyhint: 'next',
    placeholder: t(mode === 'individual' ? 'description_placeholder_individual' : 'description_placeholder_shared'),
  });
  // Who paid: the invoice's payer, or the event's default for new invoices.
  const knownPayer = (id) => (event.people.some((p) => p.id === id) ? id : '');
  const payerId = nextId('f');
  const payerSelect = el('select', { id: payerId, class: 'input' },
    el('option', { value: '' }, t('payer_none')),
    event.people.map((p) => el('option', { value: p.id }, p.name)));
  payerSelect.value = knownPayer(isNew ? event.defaultPayer : inv.paidBy);
  const files = attachmentEditor(inv.attachments || []);
  const formError = el('p', { class: 'field-error', role: 'alert' });
  let fields; // amount fields
  let collect; // () => invoice data or null
  let content;
  let footer;
  let saved = false;

  if (mode === 'individual') {
    const amount = amountField({ id: nextId('f'), label: t('amount'), value: inv.amounts[person.id], digits, symbol, large: true });
    fields = [amount];
    content = el('div', { class: 'field' },
      el('label', { for: amount.input.id, class: 'label' }, t('amount')), amount.wrap, amount.error);
    collect = () => {
      const v = amount.validate();
      if (v === null) { amount.input.focus(); return null; }
      if (!v) { formError.textContent = t('amount_required'); amount.input.focus(); return null; }
      return { shared: 0, splitAmong: [], amounts: { [person.id]: v } };
    };
    footer = el('button', { type: 'submit', form: 'invoice-form', class: 'btn btn-primary btn-block' }, icon('check'), t('save'));
  } else {
    // --- evenly split part
    const among = new Set(inv.splitAmong || []);
    const sharedHint = nextId('h');
    const shared = amountField({ id: nextId('f'), label: t('split_evenly'), value: inv.shared, digits, symbol, describedBy: sharedHint, onInput: update });
    const chips = event.people.map((p) => {
      const cb = el('input', { type: 'checkbox', class: 'chip-input', checked: among.has(p.id), onchange: update, value: p.id });
      return { id: p.id, cb, node: el('label', { class: 'chip' }, cb, el('span', { class: 'chip-label' }, icon('check', 'chip-check'), p.name)) };
    });
    const splitErr = el('p', { class: 'field-error', role: 'alert' });

    // --- individual amounts
    const rows = event.people.map((p) => {
      const outId = nextId('o');
      const f = amountField({ id: nextId('f'), label: p.name, value: inv.amounts[p.id], digits, symbol, onInput: update, describedBy: outId });
      const out = el('output', { id: outId, class: 'person-share', for: f.input.id });
      return { person: p, field: f, out };
    });
    fields = [shared, ...rows.map((r) => r.field)];

    const sumOut = el('output', { class: 'footer-sum-amount', 'aria-live': 'polite' });

    function current() {
      const draft = {
        shared: shared.value() || 0,
        splitAmong: chips.filter((c) => c.cb.checked).map((c) => c.id),
        amounts: Object.fromEntries(rows.map((r) => [r.person.id, r.field.value() || 0]).filter(([, v]) => v > 0)),
      };
      return draft;
    }
    function update() {
      const draft = current();
      const shares = invoiceShares(draft, order);
      for (const r of rows) r.out.textContent = t('person_total', { amount: money(shares[r.person.id] || 0, cur) });
      sumOut.textContent = money(invoiceTotal(draft), cur);
      if (draft.splitAmong.length || !draft.shared) splitErr.textContent = '';
      formError.textContent = '';
    }
    update();

    content = [
      el('fieldset', { class: 'card field-card' },
        el('legend', { class: 'card-legend' }, t('split_evenly')),
        el('p', { id: sharedHint, class: 'muted small' }, t('split_evenly_hint')),
        el('label', { for: shared.input.id, class: 'sr-only' }, t('split_evenly')),
        shared.wrap, shared.error,
        el('fieldset', { class: 'chips' },
          el('legend', { class: 'label small' }, t('split_between')),
          el('div', { class: 'chip-row' }, chips.map((c) => c.node))),
        splitErr),
      el('fieldset', { class: 'card field-card' },
        el('legend', { class: 'card-legend' }, t('individual_amounts')),
        el('p', { class: 'muted small' }, t('individual_amounts_hint')),
        el('ul', { class: 'amount-rows' }, rows.map((r) => el('li', { class: 'amount-row' },
          el('label', { for: r.field.input.id, class: 'amount-row-name' }, r.person.name),
          r.field.wrap,
          r.out,
          r.field.error)))),
    ];
    collect = () => {
      for (const f of fields) {
        if (f.validate() === null) { f.input.focus(); return null; }
      }
      const draft = current();
      if (draft.shared > 0 && !draft.splitAmong.length) {
        splitErr.textContent = t('select_split_people');
        chips[0]?.cb.focus();
        return null;
      }
      if (invoiceTotal(draft) <= 0) {
        formError.textContent = t('invoice_empty');
        shared.input.focus();
        return null;
      }
      return draft;
    };
    footer = [
      el('div', { class: 'footer-sum' }, el('span', { class: 'footer-sum-label' }, t('sum')), sumOut),
      el('button', { type: 'submit', form: 'invoice-form', class: 'btn btn-primary' }, icon('check'), t('save')),
    ];
  }

  const snapshot = () => JSON.stringify([descInput.value, payerSelect.value, fields.map((f) => f.input.value),
    [...form.querySelectorAll('.chip-input')].map((c) => c.checked)]);

  async function save() {
    formError.textContent = '';
    const data = collect();
    if (!data) return;
    const { attachments, addFiles, removeFileIds } = files.result();
    const toSave = { ...inv, ...data, description: descInput.value.trim(), paidBy: payerSelect.value || null, attachments };
    try {
      await db.saveInvoice(toSave, { addFiles, removeFileIds });
    } catch (err) {
      console.error(err);
      toast(t('storage_error'));
      return;
    }
    saved = true;
    toast(t('saved'));
    back(mode === 'individual' ? `${eventPath(event)}/p/${encodeURIComponent(person.id)}` : `${eventPath(event)}/invoices`, { force: true });
  }

  async function remove() {
    if (!(await confirmDialog(t('delete_invoice_confirm', { name: invoiceTitle(inv) }), { ok: t('delete'), danger: true }))) return;
    await db.deleteInvoice(inv);
    saved = true;
    toast(t('invoice_deleted'));
    back(`${eventPath(event)}/invoices`, { force: true });
  }

  const form = el('form', {
    id: 'invoice-form', class: 'form', novalidate: true,
    onsubmit: (e) => { e.preventDefault(); save(); },
  },
  el('div', { class: 'field' }, el('label', { for: descId, class: 'label' }, t('description')), descInput),
  el('div', { class: 'field' }, el('label', { for: payerId, class: 'label' }, t('who_paid')), payerSelect),
  content,
  formError,
  files.node);

  // Enter in a text field moves to the next field instead of submitting.
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
    e.preventDefault();
    const inputs = [...form.querySelectorAll('input[type="text"]')];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus(); else save();
  });

  const title = isNew ? (mode === 'individual' ? t('new_invoice') : t('new_shared_invoice')) : t('edit_invoice');
  const node = page({
    title,
    subtitle: mode === 'individual' ? t('for_person', { name: person.name }) : event.name,
    backTo: mode === 'individual' ? `${eventPath(event)}/p/${encodeURIComponent(person.id)}` : eventPath(event),
    actions: isNew ? [] : [iconButton('trash', t('delete_invoice'), remove)],
    body: form,
    footer,
  });
  const initial = snapshot();

  return {
    title,
    node,
    isDirty: () => !saved && (snapshot() !== initial || files.isDirty()),
    cleanup: files.cleanup,
  };
}
