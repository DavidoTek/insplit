// Tiny i18n: English and German, detected from the system language.
// Plural entries are objects keyed by Intl.PluralRules categories.

const dict = {
  en: {
    app_tagline: 'Split invoices fairly',
    back: 'Back',
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    ok: 'OK',
    discard: 'Discard',
    rename: 'Rename',
    share: 'Share',
    download: 'Download',
    update: 'Update',
    total: 'Total',
    sum: 'Sum',

    events: 'Events',
    new_event: 'New event',
    edit_event: 'Edit event',
    no_events: 'No events yet',
    no_events_hint: 'Create an event for a trip, a dinner or anything else you want to split.',
    create_event: 'Create event',
    persons_count: { one: '{n} person', other: '{n} people' },
    invoices_count: { one: '{n} invoice', other: '{n} invoices' },
    event_name: 'Name',
    event_name_placeholder: 'e.g. Ski trip 2027',
    event_description: 'Description (optional)',
    event_description_placeholder: 'e.g. dates, place, notes',
    currency: 'Currency',
    currency_locked: 'The currency can no longer be changed because invoices exist.',
    people: 'People',
    person_n: 'Person {n}',
    person_placeholder: 'Name',
    add_person: 'Add person',
    remove_person: 'Remove {name}',
    person_has_invoices: '{name} is part of invoices and can’t be removed.',
    delete_event: 'Delete event',
    delete_event_confirm: 'Delete “{name}” including all invoices and attachments? This can’t be undone.',
    event_deleted: 'Event deleted',
    name_required: 'Please enter a name.',
    duplicate_person: 'The name “{name}” is used twice.',
    saved: 'Saved',
    not_found: 'This item no longer exists.',

    shared_invoice: 'Shared invoice',
    new_shared_invoice: 'New shared invoice',
    all_invoices: 'All invoices',
    report_pdf: 'Report (PDF)',
    add_invoice_for: 'Add invoice for {name}',
    invoices_of: 'Invoices of {name}',
    no_people: 'No people yet',
    no_people_hint: 'Add the people who share the costs.',
    rename_person: 'Rename person',
    edit_name: 'Edit name',

    new_invoice: 'New invoice',
    edit_invoice: 'Edit invoice',
    for_person: 'for {name}',
    description: 'Description',
    description_placeholder_individual: 'e.g. Museum ticket',
    description_placeholder_shared: 'e.g. Dinner at the restaurant',
    amount: 'Amount',
    amount_invalid: 'Please enter a valid amount, e.g. 12.50',
    amount_required: 'Please enter an amount.',
    amount_for: 'Amount for {name}',
    split_evenly: 'Split evenly',
    split_evenly_hint: 'e.g. a tip or shared dishes',
    split_between: 'Split between',
    individual_amounts: 'Individual amounts',
    individual_amounts_hint: 'What each person had.',
    person_total: 'Total {amount}',
    select_split_people: 'Select at least one person for the even split.',
    invoice_empty: 'Please enter at least one amount.',
    invoice_needs_people: 'Add people to the event first.',
    attachments: 'Photo or PDF (optional)',
    take_photo: 'Take photo',
    choose_file: 'Choose file',
    remove_attachment: 'Remove {name}',
    open_attachment: 'Open {name}',
    file_unsupported: 'Only images and PDF files are supported.',
    file_too_large: 'The file is too large (max. {size} MB).',
    file_read_error: 'The image could not be read.',
    delete_invoice: 'Delete invoice',
    delete_invoice_confirm: 'Delete “{name}”?',
    invoice_deleted: 'Invoice deleted',
    untitled_invoice: 'Untitled invoice',
    discard_changes: 'Discard unsaved changes?',
    no_invoices: 'No invoices yet',
    no_invoices_hint: 'Add a shared invoice or tap + next to a person.',
    no_invoices_person: 'No invoices for {name} yet.',
    kind_individual: 'Individual',
    kind_shared: 'Shared · total {amount}',
    has_attachment: 'with attachment',

    who_paid: 'Who paid?',
    payer_none: 'Not specified',
    default_payer: 'Who usually pays?',
    default_payer_hint: 'Preselected in “Who paid?” for new invoices. Can be changed for each invoice.',
    paid_by: 'paid by {name}',
    paid_amount: 'paid {amount}',
    balance_gets: 'gets back {amount}',
    balance_owes: 'owes {amount}',
    balance_even: 'settled',
    settle_up: 'Settle up',
    settle_hint: 'These payments settle all debts:',
    settle_transfer: '{from} → {to}',
    settle_transfer_label: '{from} pays {to} {amount}',
    settle_none: 'Everyone is settled.',
    unpaid_hint: { one: '{n} invoice without payer is not included.', other: '{n} invoices without payer are not included.' },
    report_share: 'Share',
    report_paid: 'Paid',
    report_balance: 'Balance',
    report_paid_by: 'Paid by {name}',
    report_settle_pays: 'pays',

    settings: 'Settings',
    language: 'Language',
    lang_auto: 'Automatic (system)',
    backup: 'Backup',
    backup_hint: 'All data is stored only on this device. Export a backup to keep it safe or to move it to another device.',
    export_backup: 'Export backup',
    import_backup: 'Import backup',
    import_done: { one: '{n} event imported', other: '{n} events imported' },
    import_failed: 'This file is not a valid insplit backup.',
    import_overwrite: 'Some events of this backup already exist on this device and will be replaced. Continue?',
    storage_used: 'Storage used: {size}',

    report_creating: 'Creating PDF…',
    report_ready: 'Your report is ready.',
    report_failed: 'The PDF could not be created.',
    report_summary: 'Summary',
    report_invoices: 'Invoices',
    report_attachments: 'Attachments',
    report_generated: 'Report created on {date}',
    report_page: 'Page {n} of {total}',
    report_person: 'Person',
    report_individual: 'Individual',
    report_split_share: 'Split share',
    report_split_line: '{amount} split evenly between {names}',
    report_attachment_ref: 'Attachment {refs}',
    report_attachment_failed: 'This attachment could not be embedded.',
    report_page_of: 'page {n}/{total}',
    report_individual_for: 'Individual invoice for {name}',

    update_available: 'A new version is available.',
    error_generic: 'Something went wrong.',
    storage_error: 'Could not save. The device storage may be full.',
  },

  de: {
    app_tagline: 'Rechnungen fair aufteilen',
    back: 'Zurück',
    close: 'Schließen',
    cancel: 'Abbrechen',
    save: 'Speichern',
    delete: 'Löschen',
    ok: 'OK',
    discard: 'Verwerfen',
    rename: 'Umbenennen',
    share: 'Teilen',
    download: 'Herunterladen',
    update: 'Aktualisieren',
    total: 'Gesamt',
    sum: 'Summe',

    events: 'Events',
    new_event: 'Neues Event',
    edit_event: 'Event bearbeiten',
    no_events: 'Noch keine Events',
    no_events_hint: 'Lege ein Event für eine Reise, ein Abendessen oder alles andere an, das ihr aufteilen wollt.',
    create_event: 'Event erstellen',
    persons_count: { one: '{n} Person', other: '{n} Personen' },
    invoices_count: { one: '{n} Rechnung', other: '{n} Rechnungen' },
    event_name: 'Name',
    event_name_placeholder: 'z. B. Skiurlaub 2027',
    event_description: 'Beschreibung (optional)',
    event_description_placeholder: 'z. B. Zeitraum, Ort, Notizen',
    currency: 'Währung',
    currency_locked: 'Die Währung kann nicht mehr geändert werden, da Rechnungen vorhanden sind.',
    people: 'Personen',
    person_n: 'Person {n}',
    person_placeholder: 'Name',
    add_person: 'Person hinzufügen',
    remove_person: '{name} entfernen',
    person_has_invoices: '{name} ist an Rechnungen beteiligt und kann nicht entfernt werden.',
    delete_event: 'Event löschen',
    delete_event_confirm: '„{name}“ inklusive aller Rechnungen und Anhänge löschen? Das kann nicht rückgängig gemacht werden.',
    event_deleted: 'Event gelöscht',
    name_required: 'Bitte einen Namen eingeben.',
    duplicate_person: 'Der Name „{name}“ kommt doppelt vor.',
    saved: 'Gespeichert',
    not_found: 'Dieser Eintrag existiert nicht mehr.',

    shared_invoice: 'Geteilte Rechnung',
    new_shared_invoice: 'Neue geteilte Rechnung',
    all_invoices: 'Alle Rechnungen',
    report_pdf: 'Bericht (PDF)',
    add_invoice_for: 'Rechnung für {name} hinzufügen',
    invoices_of: 'Rechnungen von {name}',
    no_people: 'Noch keine Personen',
    no_people_hint: 'Füge die Personen hinzu, die sich die Kosten teilen.',
    rename_person: 'Person umbenennen',
    edit_name: 'Name bearbeiten',

    new_invoice: 'Neue Rechnung',
    edit_invoice: 'Rechnung bearbeiten',
    for_person: 'für {name}',
    description: 'Beschreibung',
    description_placeholder_individual: 'z. B. Museumseintritt',
    description_placeholder_shared: 'z. B. Abendessen im Restaurant',
    amount: 'Betrag',
    amount_invalid: 'Bitte einen gültigen Betrag eingeben, z. B. 12,50',
    amount_required: 'Bitte einen Betrag eingeben.',
    amount_for: 'Betrag für {name}',
    split_evenly: 'Gleichmäßig aufteilen',
    split_evenly_hint: 'z. B. Trinkgeld oder gemeinsame Gerichte',
    split_between: 'Aufteilen auf',
    individual_amounts: 'Einzelbeträge',
    individual_amounts_hint: 'Was jede Person hatte.',
    person_total: 'Gesamt {amount}',
    select_split_people: 'Wähle mindestens eine Person für die gleichmäßige Aufteilung.',
    invoice_empty: 'Bitte mindestens einen Betrag eingeben.',
    invoice_needs_people: 'Füge dem Event zuerst Personen hinzu.',
    attachments: 'Foto oder PDF (optional)',
    take_photo: 'Foto aufnehmen',
    choose_file: 'Datei wählen',
    remove_attachment: '{name} entfernen',
    open_attachment: '{name} öffnen',
    file_unsupported: 'Nur Bilder und PDF-Dateien werden unterstützt.',
    file_too_large: 'Die Datei ist zu groß (max. {size} MB).',
    file_read_error: 'Das Bild konnte nicht gelesen werden.',
    delete_invoice: 'Rechnung löschen',
    delete_invoice_confirm: '„{name}“ löschen?',
    invoice_deleted: 'Rechnung gelöscht',
    untitled_invoice: 'Rechnung ohne Titel',
    discard_changes: 'Ungespeicherte Änderungen verwerfen?',
    no_invoices: 'Noch keine Rechnungen',
    no_invoices_hint: 'Füge eine geteilte Rechnung hinzu oder tippe auf + neben einer Person.',
    no_invoices_person: 'Noch keine Rechnungen für {name}.',
    kind_individual: 'Einzeln',
    kind_shared: 'Geteilt · gesamt {amount}',
    has_attachment: 'mit Anhang',

    who_paid: 'Wer hat bezahlt?',
    payer_none: 'Nicht angegeben',
    default_payer: 'Wer zahlt meistens?',
    default_payer_hint: 'Wird bei neuen Rechnungen unter „Wer hat bezahlt?“ vorausgewählt und kann pro Rechnung geändert werden.',
    paid_by: 'bezahlt von {name}',
    paid_amount: 'bezahlt {amount}',
    balance_gets: 'bekommt {amount}',
    balance_owes: 'schuldet {amount}',
    balance_even: 'ausgeglichen',
    settle_up: 'Ausgleich',
    settle_hint: 'Mit diesen Zahlungen sind alle Schulden beglichen:',
    settle_transfer: '{from} → {to}',
    settle_transfer_label: '{from} zahlt {to} {amount}',
    settle_none: 'Alle sind ausgeglichen.',
    unpaid_hint: { one: '{n} Rechnung ohne Zahler ist nicht berücksichtigt.', other: '{n} Rechnungen ohne Zahler sind nicht berücksichtigt.' },
    report_share: 'Anteil',
    report_paid: 'Bezahlt',
    report_balance: 'Saldo',
    report_paid_by: 'Bezahlt von {name}',
    report_settle_pays: 'zahlt an',

    settings: 'Einstellungen',
    language: 'Sprache',
    lang_auto: 'Automatisch (System)',
    backup: 'Datensicherung',
    backup_hint: 'Alle Daten werden nur auf diesem Gerät gespeichert. Exportiere eine Sicherung, um sie aufzubewahren oder auf ein anderes Gerät zu übertragen.',
    export_backup: 'Sicherung exportieren',
    import_backup: 'Sicherung importieren',
    import_done: { one: '{n} Event importiert', other: '{n} Events importiert' },
    import_failed: 'Diese Datei ist keine gültige insplit-Sicherung.',
    import_overwrite: 'Einige Events dieser Sicherung sind bereits auf diesem Gerät vorhanden und werden ersetzt. Fortfahren?',
    storage_used: 'Belegter Speicher: {size}',

    report_creating: 'PDF wird erstellt…',
    report_ready: 'Dein Bericht ist fertig.',
    report_failed: 'Das PDF konnte nicht erstellt werden.',
    report_summary: 'Übersicht',
    report_invoices: 'Rechnungen',
    report_attachments: 'Anhänge',
    report_generated: 'Bericht erstellt am {date}',
    report_page: 'Seite {n} von {total}',
    report_person: 'Person',
    report_individual: 'Einzeln',
    report_split_share: 'Anteil geteilt',
    report_split_line: '{amount} gleichmäßig aufgeteilt auf {names}',
    report_attachment_ref: 'Anhang {refs}',
    report_attachment_failed: 'Dieser Anhang konnte nicht eingebettet werden.',
    report_page_of: 'Seite {n}/{total}',
    report_individual_for: 'Einzelrechnung für {name}',

    update_available: 'Eine neue Version ist verfügbar.',
    error_generic: 'Etwas ist schiefgelaufen.',
    storage_error: 'Speichern fehlgeschlagen. Möglicherweise ist der Gerätespeicher voll.',
  },
};

export const LANGUAGES = { en: 'English', de: 'Deutsch' };
const PREF_KEY = 'insplit.lang';

let lang = 'en';
let locale = 'en-US';
let plural = new Intl.PluralRules('en');

function systemLang() {
  for (const l of navigator.languages || [navigator.language]) {
    const code = String(l || '').slice(0, 2).toLowerCase();
    if (code in dict) return code;
  }
  return 'en';
}

export function getLangPref() {
  const p = localStorage.getItem(PREF_KEY);
  return p in dict ? p : 'auto';
}

export function setLangPref(pref) {
  if (pref in dict) localStorage.setItem(PREF_KEY, pref);
  else localStorage.removeItem(PREF_KEY);
  initI18n();
}

export function initI18n() {
  const pref = getLangPref();
  lang = pref === 'auto' ? systemLang() : pref;
  // Keep regional formats (e.g. de-AT, en-GB) when they match the language.
  const sys = (navigator.languages || [navigator.language]).find((l) => String(l).toLowerCase().startsWith(lang));
  locale = sys || (lang === 'de' ? 'de-DE' : 'en-US');
  plural = new Intl.PluralRules(lang);
  document.documentElement.lang = lang;
}

export const getLang = () => lang;
export const getLocale = () => locale;

export function t(key, params = {}) {
  let s = dict[lang][key] ?? dict.en[key];
  if (s == null) {
    console.warn('Missing translation', key);
    return key;
  }
  if (typeof s === 'object') s = s[plural.select(params.n)] ?? s.other;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

export function formatDate(ts, options = { dateStyle: 'medium' }) {
  return new Intl.DateTimeFormat(locale, options).format(new Date(ts));
}

/** Exposed for the test that checks every used key exists in both languages. */
export const _dict = dict;
