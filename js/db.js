// IndexedDB persistence. IndexedDB (unlike LocalStorage) can hold hundreds of MB
// and stores Blobs directly, which we need for invoice photos and PDFs.
//
// Stores:
//   events   {id, name, description, currency, people:[{id,name}], createdAt, updatedAt}
//   invoices {id, eventId, description, shared, splitAmong:[personId], amounts:{personId:minor},
//             attachments:[{id,name,type,size}], createdAt, updatedAt}
//   files    {id, eventId, invoiceId, name, type, blob}

const DB_NAME = 'insplit';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('invoices')) {
          db.createObjectStore('invoices', { keyPath: 'id' }).createIndex('eventId', 'eventId');
        }
        if (!db.objectStoreNames.contains('files')) {
          const files = db.createObjectStore('files', { keyPath: 'id' });
          files.createIndex('eventId', 'eventId');
          files.createIndex('invoiceId', 'invoiceId');
        }
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('Database is blocked by another tab'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

/** Runs fn inside one transaction; resolves with fn's result once the transaction committed. */
async function tx(storeNames, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeNames, mode);
    const stores = Object.fromEntries([].concat(storeNames).map((n) => [n, t.objectStore(n)]));
    let result;
    let pending;
    try {
      pending = Promise.resolve(fn(stores, t)); // called synchronously while the transaction is active
    } catch (err) {
      pending = Promise.reject(err);
    }
    pending.then((r) => { result = r; }, (err) => { try { t.abort(); } catch { /* already done */ } reject(err); });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaction aborted'));
  });
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  // Fallback for insecure contexts (e.g. testing via LAN IP over http)
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---- events ----

export const listEvents = () => tx('events', 'readonly', (s) => req(s.events.getAll()));
export const getEvent = (id) => tx('events', 'readonly', (s) => req(s.events.get(id)));

export function putEvent(event) {
  event.updatedAt = Date.now();
  return tx('events', 'readwrite', (s) => req(s.events.put(event)));
}

export function deleteEvent(id) {
  return tx(['events', 'invoices', 'files'], 'readwrite', async (s) => {
    s.events.delete(id);
    for (const key of await req(s.invoices.index('eventId').getAllKeys(id))) s.invoices.delete(key);
    for (const key of await req(s.files.index('eventId').getAllKeys(id))) s.files.delete(key);
  });
}

// ---- invoices ----

export const listAllInvoices = () => tx('invoices', 'readonly', (s) => req(s.invoices.getAll()));

export async function listInvoices(eventId) {
  const list = await tx('invoices', 'readonly', (s) => req(s.invoices.index('eventId').getAll(eventId)));
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export const getInvoice = (id) => tx('invoices', 'readonly', (s) => req(s.invoices.get(id)));

/**
 * Saves an invoice together with its attachment changes in one transaction.
 * addFiles: [{id, name, type, blob}], removeFileIds: [id]
 */
export function saveInvoice(invoice, { addFiles = [], removeFileIds = [] } = {}) {
  const now = Date.now();
  invoice.updatedAt = now;
  if (!invoice.createdAt) invoice.createdAt = now;
  return tx(['events', 'invoices', 'files'], 'readwrite', async (s) => {
    for (const id of removeFileIds) s.files.delete(id);
    for (const f of addFiles) {
      s.files.put({ id: f.id, eventId: invoice.eventId, invoiceId: invoice.id, name: f.name, type: f.type, blob: f.blob });
    }
    s.invoices.put(invoice);
    const event = await req(s.events.get(invoice.eventId));
    if (event) { event.updatedAt = now; s.events.put(event); }
  });
}

export function deleteInvoice(invoice) {
  return tx(['events', 'invoices', 'files'], 'readwrite', async (s) => {
    s.invoices.delete(invoice.id);
    for (const key of await req(s.files.index('invoiceId').getAllKeys(invoice.id))) s.files.delete(key);
    const event = await req(s.events.get(invoice.eventId));
    if (event) { event.updatedAt = Date.now(); s.events.put(event); }
  });
}

/** Updates the event and rewrites invoices (e.g. after removing a person) atomically. */
export function saveEventWithInvoices(event, invoices) {
  event.updatedAt = Date.now();
  return tx(['events', 'invoices'], 'readwrite', (s) => {
    s.events.put(event);
    for (const inv of invoices) s.invoices.put(inv);
  });
}

// ---- files ----

export const getFile = (id) => tx('files', 'readonly', (s) => req(s.files.get(id)));
export const listFiles = (eventId) => tx('files', 'readonly', (s) => req(s.files.index('eventId').getAll(eventId)));

// ---- backup ----

export async function exportData() {
  return tx(['events', 'invoices', 'files'], 'readonly', async (s) => ({
    events: await req(s.events.getAll()),
    invoices: await req(s.invoices.getAll()),
    files: await req(s.files.getAll()),
  }));
}

/** Replaces the given events (and their invoices/files) with the imported data. */
export function importData({ events, invoices, files }) {
  return tx(['events', 'invoices', 'files'], 'readwrite', async (s) => {
    for (const ev of events) {
      for (const key of await req(s.invoices.index('eventId').getAllKeys(ev.id))) s.invoices.delete(key);
      for (const key of await req(s.files.index('eventId').getAllKeys(ev.id))) s.files.delete(key);
      s.events.put(ev);
    }
    for (const inv of invoices) s.invoices.put(inv);
    for (const f of files) s.files.put(f);
  });
}
