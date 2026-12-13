// End-to-end test in headless Chromium (optional, needs: npm i -D playwright-core).
// Run: npm run test:e2e   (set CHROMIUM_PATH if Playwright's own Chromium isn't installed)
// Screenshots and the generated PDFs are written to a temp folder that is printed at the end.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { PDFDocument, StandardFonts, degrees, rgb } from '../js/vendor/pdf-lib.esm.min.js';

const ROOT = new URL('..', import.meta.url).pathname;
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'insplit-e2e-')) + '/';
fs.mkdirSync(SP + 'shots');

// Static server for the app
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// Fixture: a 2-page PDF invoice, the second page rotated
{
  const doc = await PDFDocument.create();
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([400, 600]);
  p1.drawText('HOTEL INVOICE page 1', { x: 30, y: 550, size: 16, font: f });
  p1.drawRectangle({ x: 30, y: 30, width: 340, height: 500, borderColor: rgb(1, 0, 0), borderWidth: 3 });
  const p2 = doc.addPage([400, 600]);
  p2.setRotation(degrees(90));
  p2.drawText('page 2 (rotated 90)', { x: 30, y: 550, size: 16, font: f });
  fs.writeFileSync(SP + 'hotel.pdf', await doc.save());
}
const PHOTO = path.join(ROOT, 'icons/icon-512.png');

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const problems = [];
async function newPage(locale, scheme = 'light') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale, acceptDownloads: true, hasTouch: true, isMobile: true, colorScheme: scheme });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`[${locale}] console.${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${locale}] pageerror: ${e.message}`));
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${SP}shots/${name}.png`, fullPage: false });
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\s+/g, ' ').trim();
const sums = async (page) => Object.fromEntries(await page.locator('.person-row').evaluateAll((rows) => rows.map((r) => [r.querySelector('.person-name').textContent, r.querySelector('.person-sum').textContent])));
const selected = (page, label) => page.getByLabel(label, { exact: true }).evaluate((s) => s.selectedOptions[0].textContent);
const save = async (page) => { await page.locator('.bottombar').getByRole('button', { name: 'Save' }).click(); };

// ---------------- English flow
const page = await newPage('en-US');
await page.goto(BASE);
await page.getByText('No events yet').waitFor();
await shot(page, '01-empty');

await page.getByRole('link', { name: 'New event' }).click();
await page.getByLabel('Name', { exact: true }).fill('Ski trip 2027');
await page.getByLabel('Description (optional)').fill('Zermatt, 3–10 January');
await page.getByRole('textbox', { name: 'Person 1', exact: true }).fill('Anna');
await page.getByRole('textbox', { name: 'Person 2', exact: true }).fill('Ben');
await page.getByRole('textbox', { name: 'Person 2', exact: true }).press('Enter');
await page.getByRole('textbox', { name: 'Person 3', exact: true }).fill('Carl');
// default payer: options follow the typed names
assert.deepEqual(await page.getByLabel('Who usually pays?').evaluate((s) => [...s.options].map((o) => o.textContent)), ['Not specified', 'Anna', 'Ben', 'Carl']);
await page.getByLabel('Who usually pays?').selectOption({ label: 'Anna' });
await page.getByRole('textbox', { name: 'Person 1', exact: true }).fill('');
assert.equal(await selected(page, 'Who usually pays?'), 'Not specified');
await page.getByRole('textbox', { name: 'Person 1', exact: true }).fill('Anna');
assert.equal(await selected(page, 'Who usually pays?'), 'Anna'); // choice survives editing the name
await shot(page, '02-new-event');
await save(page);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
await shot(page, '03-event-empty');

// individual invoice with photo
await page.getByRole('link', { name: 'Add invoice for Anna' }).click();
await page.locator('h1', { hasText: 'New invoice' }).waitFor();
await page.getByLabel('Description').fill('Museum ticket');
await page.getByLabel('Amount').fill('12,50');
assert.equal(await selected(page, 'Who paid?'), 'Anna');
await page.locator('input[type=file][multiple]').setInputFiles(PHOTO);
await page.locator('.attachment').waitFor();
await shot(page, '04-individual');
await save(page);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();

// shared invoice: split + individual + pdf
await page.getByRole('link', { name: 'Shared invoice' }).click();
await page.locator('h1', { hasText: 'New shared invoice' }).waitFor();
await page.getByLabel('Description').fill('Dinner at Luigi’s & Co — Ünïcödé ✓ 🍕');
await page.getByRole('textbox', { name: 'Split evenly' }).fill('30');
await page.getByRole('textbox', { name: 'Anna' }).fill('10');
await page.getByRole('textbox', { name: 'Ben' }).fill('15,00');
assert.equal(await selected(page, 'Who paid?'), 'Anna');
await page.getByLabel('Who paid?').selectOption({ label: 'Ben' });
await page.locator('input[type=file][multiple]').setInputFiles(SP + 'hotel.pdf');
await page.locator('.attachment').waitFor();
assert.equal(await text(page, '.footer-sum-amount'), '$55.00');
await shot(page, '05-shared');
await page.screenshot({ path: `${SP}shots/05b-shared-full.png`, fullPage: true });
await save(page);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();

// shared invoice only between Anna & Ben, invalid input check
await page.getByRole('link', { name: 'Shared invoice' }).click();
await page.getByLabel('Description').fill('Taxi');
await page.getByRole('textbox', { name: 'Split evenly' }).fill('abc');
assert.equal(await page.getByRole('textbox', { name: 'Split evenly' }).getAttribute('aria-invalid'), 'true');
await page.getByRole('textbox', { name: 'Split evenly' }).fill('10');
await page.locator('.chip', { hasText: 'Carl' }).click();
await save(page);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
assert.deepEqual(await sums(page), { Anna: '$37.50', Ben: '$30.00', Carl: '$10.00' });
assert.equal(await text(page, '.summary-amount'), '$77.50');
await shot(page, '06-event');

// empty shared invoice must not save
await page.getByRole('link', { name: 'Shared invoice' }).click();
await save(page);
assert.equal(await text(page, '.form > .field-error'), 'Please enter at least one amount.');
// dirty check: type, press back, cancel, then discard
await page.getByLabel('Description').fill('draft');
await page.getByRole('button', { name: 'Back' }).click();
await page.getByRole('dialog').waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
assert.equal(await page.getByLabel('Description').inputValue(), 'draft');
await page.goBack(); // browser/Android back
await page.getByRole('dialog').waitFor();
await shot(page, '07-discard-dialog');
await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();

// all invoices + edit
await page.getByRole('link', { name: 'All invoices' }).click();
await page.locator('h1', { hasText: 'All invoices' }).waitFor();
assert.equal(await page.locator('.invoice-row').count(), 3);
await shot(page, '08-all-invoices');
await page.locator('.invoice-row', { hasText: 'Taxi' }).click();
await page.locator('h1', { hasText: 'Edit invoice' }).waitFor();
assert.equal(await page.getByRole('textbox', { name: 'Split evenly' }).inputValue(), '10.00');
await page.getByRole('textbox', { name: 'Split evenly' }).fill('11');
await save(page);
await page.locator('h1', { hasText: 'All invoices' }).waitFor();
assert.ok((await text(page, '.summary-amount')) === '$78.50');

// delete an invoice
await page.locator('.invoice-row', { hasText: 'Taxi' }).click();
await page.getByRole('button', { name: 'Delete invoice' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
await page.locator('h1', { hasText: 'All invoices' }).waitFor();
assert.equal(await page.locator('.invoice-row').count(), 2);
await page.getByRole('button', { name: 'Back' }).click();
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
assert.deepEqual(await sums(page), { Anna: '$32.50', Ben: '$25.00', Carl: '$10.00' });
// who paid: Anna paid the museum (12.50), Ben the dinner (55)
assert.deepEqual(await page.locator('.person-balance').allInnerTexts(), [
  'paid $12.50 · owes $20.00', 'paid $55.00 · gets back $30.00', 'paid $0.00 · owes $10.00']);
assert.deepEqual(await page.locator('.settle-row .sr-only').allInnerTexts(), ['Anna pays Ben $20.00', 'Carl pays Ben $10.00']);
await page.locator('.settle-card').scrollIntoViewIfNeeded();
await shot(page, '06b-settle-up');

// person page + editing individual invoice
await page.locator('.person-link', { hasText: 'Anna' }).click();
await page.locator('h1', { hasText: 'Anna' }).waitFor();
assert.equal(await page.locator('.invoice-row').count(), 2);
await shot(page, '09-person');
await page.locator('.invoice-row', { hasText: 'Museum' }).click();
await page.locator('h1', { hasText: 'Edit invoice' }).waitFor();
assert.equal(await page.getByLabel('Amount').inputValue(), '12.50');
await page.getByRole('button', { name: 'Back' }).click();
await page.locator('h1', { hasText: 'Anna' }).waitFor();
await page.getByRole('button', { name: 'Back' }).click();

// add a person, try to remove a person with invoices in edit
await page.getByRole('button', { name: 'Add person' }).click();
await page.getByRole('dialog').getByRole('textbox').fill('anna');
await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
assert.match(await text(page, 'dialog .field-error'), /used twice/);
await page.getByRole('dialog').getByRole('textbox').fill('Dora');
await page.getByRole('dialog').getByRole('button', { name: 'Add person' }).click();
await page.locator('.person-row', { hasText: 'Dora' }).waitFor();

// report
await page.getByRole('button', { name: 'Report (PDF)' }).click();
await page.getByText('Your report is ready.').waitFor({ timeout: 20000 });
await shot(page, '10-report-dialog');
const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
await download.saveAs(SP + 'report.pdf');
console.log('report filename', download.suggestedFilename());
await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

// edit event: remove locked person is refused, remove Dora works
await page.getByRole('link', { name: 'Edit event' }).click();
await page.getByRole('button', { name: 'Remove Anna' }).click();
await page.getByText('Anna is part of invoices').waitFor();
assert.equal(await selected(page, 'Who usually pays?'), 'Anna');
await page.getByRole('button', { name: 'Remove Dora' }).click();
await shot(page, '11-edit-event');
await save(page);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
assert.equal(await page.locator('.person-row').count(), 3);

// reopen app → last event is opened, back → list
await page.goto(BASE);
await page.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
await page.getByRole('button', { name: 'Back' }).click();
await page.locator('.card-link').waitFor();
await shot(page, '12-list');
await page.goto(BASE); // list was last → list stays
await page.locator('.card-link').waitFor();

// settings: export backup
await page.getByRole('button', { name: 'Settings' }).click();
await page.getByRole('dialog').waitFor();
await shot(page, '13-settings');
const [bk] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
await bk.saveAs(SP + 'backup.json');
// switch language to German via settings
await page.getByLabel('Language').selectOption('de');
await page.getByRole('link', { name: 'Neues Event' }).waitFor();
assert.equal(await page.evaluate(() => document.documentElement.lang), 'de');
await page.getByRole('button', { name: 'Einstellungen' }).click();
await page.getByLabel('Sprache').selectOption('auto');
await page.getByRole('link', { name: 'New event' }).waitFor();
assert.equal(await page.locator('.currency-tag').count(), 0);

// ---------------- German + dark
const de = await newPage('de-DE', 'dark');
await de.goto(BASE);
await de.getByText('Noch keine Events').waitFor();
await de.getByRole('link', { name: 'Neues Event' }).click();
await de.getByLabel('Name', { exact: true }).fill('Abendessen');
await de.getByRole('textbox', { name: 'Person 1', exact: true }).fill('Jörg');
await de.getByRole('textbox', { name: 'Person 2', exact: true }).fill('Özlem');
await de.locator('.bottombar').getByRole('button', { name: 'Speichern' }).click();
await de.getByRole('link', { name: 'Geteilte Rechnung' }).click();
await de.getByRole('textbox', { name: 'Gleichmäßig aufteilen' }).fill('10');
await de.getByRole('textbox', { name: 'Jörg' }).fill('1.234,5');
assert.equal((await text(de, '.footer-sum-amount')).replace(/\s/g, ' '), '1.244,50 €');
await shot(de, '20-de-shared');
await de.locator('.bottombar').getByRole('button', { name: 'Speichern' }).click();
await de.locator('h1', { hasText: 'Abendessen' }).waitFor();
await shot(de, '21-de-event');
assert.deepEqual(Object.fromEntries(Object.entries(await sums(de)).map(([k, v]) => [k, v.replace(/\s/g, ' ')])), { 'Jörg': '1.239,50 €', 'Özlem': '5,00 €' });
await de.getByRole('button', { name: 'Bericht (PDF)' }).click();
await de.getByText('Dein Bericht ist fertig.').waitFor({ timeout: 20000 });
const [dl2] = await Promise.all([de.waitForEvent('download'), de.getByRole('button', { name: 'Herunterladen' }).click()]);
await dl2.saveAs(SP + 'report-de.pdf');
await de.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();

// import the English backup into the German profile
await de.getByRole('button', { name: 'Zurück' }).click();
await de.getByRole('button', { name: 'Einstellungen' }).click();
await de.locator('dialog input[type=file]').setInputFiles(SP + 'backup.json');
await de.getByText('1 Event importiert').waitFor();
assert.equal(await de.locator('.card-link').count(), 2);
await de.locator('.card-link', { hasText: 'Ski trip 2027' }).click();
await de.locator('h1', { hasText: 'Ski trip 2027' }).waitFor();
assert.deepEqual(Object.keys(await sums(de)), ['Anna', 'Ben', 'Carl']);
assert.deepEqual((await de.locator('.settle-row .sr-only').allInnerTexts()).map((x) => x.replace(/\s/g, ' ')), ['Anna zahlt Ben 20,00 $', 'Carl zahlt Ben 10,00 $']);
await de.locator('.settle-card').scrollIntoViewIfNeeded();
await shot(de, '22b-de-settle-up');
await de.getByRole('link', { name: 'Alle Rechnungen' }).click();
await de.locator('.invoice-row', { hasText: 'Dinner' }).click();
await de.locator('.attachment').waitFor();
assert.equal(await de.locator('.currency-tag').first().innerText(), '$');
await shot(de, '22-de-imported-invoice');

// a second import of the same backup asks before replacing
await de.getByRole('button', { name: 'Zurück' }).click();
await de.getByRole('button', { name: 'Zurück' }).click();
await de.getByRole('button', { name: 'Zurück' }).click();
await de.getByRole('button', { name: 'Einstellungen' }).click();
await de.locator('dialog input[type=file]').setInputFiles(SP + 'backup.json');
await de.getByRole('dialog').getByRole('button', { name: 'Sicherung importieren' }).click();
await de.getByText('1 Event importiert').waitFor();
assert.equal(await de.locator('.card-link').count(), 2);
await shot(de, '23-de-list');

await browser.close();
server.close();
assert.deepEqual(problems, [], 'console errors/warnings');
console.log(`E2E OK – screenshots and PDFs in ${SP}`);
