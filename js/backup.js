// Backup export/import as a single JSON file (attachments embedded as base64).
import { t } from './i18n.js';
import * as db from './db.js';
import { toast, downloadBlob, confirmDialog } from './ui.js';

const FORMAT = 'insplit-backup';
const VERSION = 1;

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function exportBackup() {
  const data = await db.exportData();
  const files = [];
  for (const f of data.files) {
    const { blob, ...meta } = f;
    files.push({ ...meta, data: await blobToBase64(blob) });
  }
  const json = JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), events: data.events, invoices: data.invoices, files });
  downloadBlob(new Blob([json], { type: 'application/json' }), `insplit-backup-${new Date().toISOString().slice(0, 10)}.json`);
}

function validate(data) {
  if (data?.format !== FORMAT || !Array.isArray(data.events) || !Array.isArray(data.invoices) || !Array.isArray(data.files)) return false;
  const ids = new Set();
  for (const ev of data.events) {
    if (typeof ev.id !== 'string' || typeof ev.name !== 'string' || !Array.isArray(ev.people) || typeof ev.currency !== 'string') return false;
    ids.add(ev.id);
  }
  for (const inv of data.invoices) {
    if (typeof inv.id !== 'string' || !ids.has(inv.eventId) || typeof inv.amounts !== 'object' || !Number.isSafeInteger(inv.shared ?? 0)) return false;
    if (inv.paidBy != null && typeof inv.paidBy !== 'string') return false;
  }
  return data.files.every((f) => typeof f.id === 'string' && ids.has(f.eventId) && typeof f.data === 'string');
}

/** Imports a backup file. Returns true if something was imported. */
export async function importBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  if (!validate(data)) {
    toast(t('import_failed'));
    return false;
  }
  const existing = new Set((await db.listEvents()).map((e) => e.id));
  if (data.events.some((e) => existing.has(e.id)) && !(await confirmDialog(t('import_overwrite'), { ok: t('import_backup') }))) return false;
  try {
    const files = data.files.map(({ data: b64, ...meta }) => ({ ...meta, blob: base64ToBlob(b64, meta.type) }));
    await db.importData({ events: data.events, invoices: data.invoices, files });
  } catch (err) {
    console.error(err);
    toast(t('import_failed'));
    return false;
  }
  toast(t('import_done', { n: data.events.length }));
  return true;
}
