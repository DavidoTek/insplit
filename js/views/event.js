// Event page, person page (invoices of one person) and list of all invoices.
import { t, formatDate } from '../i18n.js';
import { invoiceTotal, personTotals, invoiceShares, invoiceKind, involvedPeople } from '../money.js';
import * as db from '../db.js';
import { el, icon, toast, promptDialog, openDialog, truncate, downloadBlob, slugify } from '../ui.js';
import { refresh } from '../nav.js';
import { page, emptyState, money, iconLink, iconButton, invoiceTitle, personName, eventPath } from './common.js';

const DESC_MAX = 40; // characters of the description shown in invoice lists

async function loadEvent(eid) {
  const event = await db.getEvent(eid);
  if (!event) return null;
  const invoices = await db.listInvoices(eid);
  return { event, invoices };
}

function nameValidator(event, exceptId) {
  return (name) => {
    if (!name) return t('name_required');
    const dup = event.people.some((p) => p.id !== exceptId && p.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    return dup ? t('duplicate_person', { name }) : '';
  };
}

// ---------------------------------------------------------------- event page

export async function viewEvent({ eid }) {
  const data = await loadEvent(eid);
  if (!data) return { redirect: '/', notFound: true };
  const { event, invoices } = data;
  const base = '#' + eventPath(event);
  const totals = personTotals(event.people, invoices);
  const total = invoices.reduce((s, inv) => s + invoiceTotal(inv), 0);
  const hasPeople = event.people.length > 0;

  async function addPerson() {
    const name = await promptDialog({ title: t('add_person'), label: t('person_placeholder'), ok: t('add_person'), validate: nameValidator(event) });
    if (!name) return;
    event.people.push({ id: db.uid(), name });
    await db.putEvent(event);
    refresh();
  }

  const actions = el('nav', { class: 'action-grid', 'aria-label': event.name },
    hasPeople
      ? el('a', { class: 'btn btn-primary action-main', href: `${base}/shared` }, icon('split'), t('shared_invoice'))
      : el('button', { type: 'button', class: 'btn btn-primary action-main', onclick: () => toast(t('invoice_needs_people')) }, icon('split'), t('shared_invoice')),
    el('a', { class: 'btn btn-tonal', href: `${base}/invoices` }, icon('list'), t('all_invoices')),
    el('button', { type: 'button', class: 'btn btn-tonal', onclick: () => openReport(event, invoices) }, icon('report'), t('report_pdf')));

  const summary = el('div', { class: 'summary' },
    el('span', { class: 'summary-label' }, t('total')),
    el('span', { class: 'summary-amount' }, money(total, event.currency)),
    el('span', { class: 'summary-meta' }, `${t('persons_count', { n: event.people.length })} · ${t('invoices_count', { n: invoices.length })}`));

  const people = hasPeople
    ? el('ul', { class: 'person-list', 'aria-label': t('people') }, event.people.map((p) =>
      el('li', { class: 'person-row' },
        el('a', { class: 'person-link', href: `${base}/p/${encodeURIComponent(p.id)}`, 'aria-label': `${p.name}, ${money(totals[p.id], event.currency)}. ${t('invoices_of', { name: p.name })}` },
          el('span', { class: 'person-name' }, p.name),
          el('span', { class: 'person-sum' }, money(totals[p.id], event.currency))),
        el('a', { class: 'icon-btn add-btn', href: `${base}/p/${encodeURIComponent(p.id)}/new`, 'aria-label': t('add_invoice_for', { name: p.name }), title: t('add_invoice_for', { name: p.name }) }, icon('plus')))))
    : emptyState(t('no_people'), t('no_people_hint'));

  return {
    title: event.name,
    node: page({
      title: event.name,
      subtitle: event.description || null,
      backTo: '/',
      actions: [iconLink(`${base}/edit`, 'edit', t('edit_event'))],
      body: [
        actions,
        summary,
        el('h2', { class: 'section-title' }, t('people')),
        people,
        el('button', { type: 'button', class: 'btn btn-secondary btn-block', onclick: addPerson }, icon('userPlus'), t('add_person')),
      ],
    }),
  };
}

// ---------------------------------------------------------------- invoice rows

function invoiceRow(event, inv, { amount, meta }) {
  const hasFiles = inv.attachments?.length > 0;
  return el('li', {},
    el('a', { class: 'invoice-row', href: `#${eventPath(event)}/i/${encodeURIComponent(inv.id)}` },
      el('span', { class: 'invoice-main' },
        el('span', { class: 'invoice-title' }, truncate(invoiceTitle(inv), DESC_MAX)),
        el('span', { class: 'invoice-meta' }, meta,
          hasFiles ? el('span', { class: 'clip' }, icon('clip'), el('span', { class: 'sr-only' }, t('has_attachment'))) : null)),
      el('span', { class: 'invoice-amount' }, money(amount, event.currency))));
}

const newestFirst = (a, b) => b.createdAt - a.createdAt;

// ---------------------------------------------------------------- person page

export async function viewPerson({ eid, pid }) {
  const data = await loadEvent(eid);
  if (!data) return { redirect: '/', notFound: true };
  const { event, invoices } = data;
  const person = event.people.find((p) => p.id === pid);
  if (!person) return { redirect: eventPath(event), notFound: true };
  const order = event.people.map((p) => p.id);
  const base = `#${eventPath(event)}/p/${encodeURIComponent(pid)}`;

  const mine = invoices
    .map((inv) => ({ inv, share: invoiceShares(inv, order)[pid] || 0 }))
    .filter((x) => x.share > 0)
    .sort((a, b) => newestFirst(a.inv, b.inv));
  const total = mine.reduce((s, x) => s + x.share, 0);

  async function rename() {
    const name = await promptDialog({ title: t('rename_person'), label: t('person_placeholder'), value: person.name, validate: nameValidator(event, pid) });
    if (!name) return;
    person.name = name;
    await db.putEvent(event);
    refresh();
  }

  return {
    title: person.name,
    node: page({
      title: person.name,
      subtitle: event.name,
      backTo: eventPath(event),
      actions: [iconButton('edit', t('rename_person'), rename)],
      body: [
        el('div', { class: 'summary' },
          el('span', { class: 'summary-label' }, t('total')),
          el('span', { class: 'summary-amount' }, money(total, event.currency)),
          el('span', { class: 'summary-meta' }, t('invoices_count', { n: mine.length }))),
        el('a', { class: 'btn btn-primary btn-block', href: `${base}/new` }, icon('plus'), t('add_invoice_for', { name: person.name })),
        el('h2', { class: 'section-title' }, t('invoices_of', { name: person.name })),
        mine.length
          ? el('ul', { class: 'invoice-list' }, mine.map(({ inv, share }) => invoiceRow(event, inv, {
            amount: share,
            meta: [
              invoiceKind(inv) === 'individual' ? t('kind_individual') : t('kind_shared', { amount: money(invoiceTotal(inv), event.currency) }),
              ' · ', formatDate(inv.createdAt),
            ],
          })))
          : emptyState(t('no_invoices_person', { name: person.name })),
      ],
    }),
  };
}

// ---------------------------------------------------------------- all invoices

export async function viewInvoices({ eid }) {
  const data = await loadEvent(eid);
  if (!data) return { redirect: '/', notFound: true };
  const { event, invoices } = data;
  const order = event.people.map((p) => p.id);
  const total = invoices.reduce((s, inv) => s + invoiceTotal(inv), 0);
  const sorted = [...invoices].sort(newestFirst);

  return {
    title: t('all_invoices'),
    node: page({
      title: t('all_invoices'),
      subtitle: event.name,
      backTo: eventPath(event),
      body: [
        el('div', { class: 'summary' },
          el('span', { class: 'summary-label' }, t('total')),
          el('span', { class: 'summary-amount' }, money(total, event.currency)),
          el('span', { class: 'summary-meta' }, t('invoices_count', { n: invoices.length }))),
        sorted.length
          ? el('ul', { class: 'invoice-list', 'aria-label': t('all_invoices') }, sorted.map((inv) => invoiceRow(event, inv, {
            amount: invoiceTotal(inv),
            meta: involvedPeople(inv, order).map((id) => personName(event, id)).join(', '),
          })))
          : emptyState(t('no_invoices'), t('no_invoices_hint')),
      ],
    }),
  };
}

// ---------------------------------------------------------------- report

async function openReport(event, invoices) {
  const status = el('p', { role: 'status', class: 'report-status' }, el('span', { class: 'spinner', 'aria-hidden': 'true' }), t('report_creating'));
  const buttons = el('div', { class: 'stack' });
  let dlg;
  openDialog({
    title: t('report_pdf'),
    content: [status, buttons],
    buttons: [{ label: t('close'), value: 'close' }],
    onOpen: (d) => { dlg = d; },
  });

  let file;
  try {
    const { createReport } = await import('../report.js');
    const bytes = await createReport(event, invoices);
    const filename = `insplit-${slugify(event.name)}-${new Date().toISOString().slice(0, 10)}.pdf`;
    file = new File([bytes], filename, { type: 'application/pdf' });
  } catch (err) {
    console.error(err);
    status.textContent = t('report_failed');
    return;
  }
  if (!dlg.open) return;

  status.textContent = t('report_ready');
  // Sharing needs a fresh user gesture, so it gets its own button after the PDF is ready.
  if (navigator.canShare?.({ files: [file] })) {
    buttons.append(el('button', {
      type: 'button', class: 'btn btn-primary',
      onclick: () => navigator.share({ files: [file], title: event.name }).catch((err) => {
        if (err.name !== 'AbortError') downloadBlob(file, file.name);
      }),
    }, icon('share'), t('share')));
  }
  buttons.append(el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => downloadBlob(file, file.name) }, icon('download'), t('download')));
  buttons.querySelector('button').focus();
}
