// PDF report, generated fully on the device with pdf-lib (loaded only when needed).
// Contents: event name/description, totals per person, every invoice with its split
// details, and an appendix with all invoice photos and PDF pages.
import { PDFDocument, StandardFonts, rgb, degrees } from './vendor/pdf-lib.esm.min.js';
import { t, formatDate, getLang, getLocale } from './i18n.js';
import { invoiceShares, invoiceTotal, invoiceKind, splitEven, involvedPeople, formatMoney, balances, settle } from './money.js';
import { getFile } from './db.js';
import { invoiceTitle, personName } from './views/common.js';

// Letters that don't decompose into ASCII + accent via NFD.
const TRANSLIT = { 'ł': 'l', 'Ł': 'L', 'ı': 'i', 'đ': 'd', 'Đ': 'D', 'ħ': 'h', 'Ħ': 'H', 'ŧ': 't', 'Ŧ': 'T', 'ŋ': 'n', 'Ŋ': 'N', 'ĸ': 'k', 'ſ': 's' };

const W = 595.28; // A4 in points
const H = 841.89;
const M = 48; // margin
const CW = W - 2 * M;
const FOOTER = 28;

const C = {
  text: rgb(0.11, 0.13, 0.16),
  muted: rgb(0.42, 0.45, 0.5),
  primary: rgb(0.06, 0.46, 0.43),
  rule: rgb(0.85, 0.87, 0.89),
  band: rgb(0.94, 0.97, 0.96),
  minus: rgb(0.7, 0.14, 0.09),
};

class Writer {
  constructor(doc, regular, bold) {
    this.doc = doc;
    this.regular = regular;
    this.bold = bold;
    // Standard PDF fonts only cover WinAnsi (Latin-1 + a few extras); everything else is transliterated.
    this.charset = new Set(regular.getCharacterSet());
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.y = H - M;
  }

  ensure(height) {
    if (this.y - height < M + FOOTER) this.newPage();
  }

  clean(text) {
    let out = '';
    const src = String(text ?? '').replace(/[\u00a0\u202f\u2009\u2007]/g, ' ').replace(/\u2212/g, '-');
    for (const ch of src) {
      if (this.charset.has(ch.codePointAt(0))) { out += ch; continue; }
      // Emoji and other symbols can't be shown with the standard PDF fonts: leave them out.
      if (/[\p{Extended_Pictographic}\p{So}\p{M}\u200d]/u.test(ch)) continue;
      const stripped = TRANSLIT[ch] ?? ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out += stripped && [...stripped].every((c) => this.charset.has(c.codePointAt(0))) ? stripped : '?';
    }
    return out;
  }


  width(text, size, bold = false) {
    return (bold ? this.bold : this.regular).widthOfTextAtSize(text, size);
  }

  /** Breaks text into lines that fit maxWidth (long words are broken by character). */
  wrap(text, size, maxWidth, bold = false) {
    const lines = [];
    for (const para of this.clean(text).split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(/ +/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (this.width(candidate, size, bold) <= maxWidth) { line = candidate; continue; }
        if (line) lines.push(line);
        line = '';
        let rest = word;
        while (this.width(rest, size, bold) > maxWidth) {
          let i = rest.length - 1;
          while (i > 1 && this.width(rest.slice(0, i), size, bold) > maxWidth) i--;
          lines.push(rest.slice(0, i));
          rest = rest.slice(i);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }

  /** Shortens text with an ellipsis to fit maxWidth. */
  fit(text, size, maxWidth, bold = false) {
    let s = this.clean(text);
    if (this.width(s, size, bold) <= maxWidth) return s;
    while (s.length > 1 && this.width(s + '...', size, bold) > maxWidth) s = s.slice(0, -1);
    return s + '...';
  }

  draw(text, x, y, { size = 10, bold = false, color = C.text, align = 'left', page = this.page } = {}) {
    const s = this.clean(text);
    const dx = align === 'right' ? -this.width(s, size, bold) : align === 'center' ? -this.width(s, size, bold) / 2 : 0;
    page.drawText(s, { x: x + dx, y, size, font: bold ? this.bold : this.regular, color });
  }

  paragraph(text, { size = 10, bold = false, color = C.text, x = M, maxWidth = CW, gap = 1.35 } = {}) {
    for (const line of this.wrap(text, size, maxWidth, bold)) {
      this.ensure(size * gap);
      this.y -= size;
      this.draw(line, x, this.y, { size, bold, color });
      this.y -= size * (gap - 1);
    }
  }

  heading(text) {
    this.ensure(60);
    this.y -= 14;
    this.paragraph(text, { size: 14, bold: true, color: C.primary });
    this.y -= 4;
    this.rule();
  }

  rule(color = C.rule, thickness = 0.75) {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness, color });
    this.y -= 6;
  }

  /** One table row. cols: [{text, x, width, align, bold, color}] */
  row(cols, { size = 10, height = size * 1.6 } = {}) {
    this.ensure(height);
    this.y -= size * 1.2;
    for (const c of cols) {
      const s = this.fit(c.text, size, c.width, c.bold);
      this.draw(s, c.align === 'right' ? c.x + c.width : c.x, this.y, { size, bold: c.bold, color: c.color || C.text, align: c.align });
    }
    this.y -= height - size * 1.2;
  }
}

async function blobBytes(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

async function toJpeg(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return blobBytes(await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85)));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function embedImage(doc, file) {
  try {
    if (file.type === 'image/png') return await doc.embedPng(await blobBytes(file.blob));
    if (file.type === 'image/jpeg') return await doc.embedJpg(await blobBytes(file.blob));
  } catch { /* fall through to conversion */ }
  return doc.embedJpg(await toJpeg(file.blob));
}

/** Draws an embedded PDF page scaled into the box, honouring the source page's /Rotate. */
function drawPdfPage(page, embedded, angle, box) {
  const rotated = angle === 90 || angle === 270;
  const srcW = rotated ? embedded.height : embedded.width;
  const srcH = rotated ? embedded.width : embedded.height;
  const scale = Math.min(box.w / srcW, box.h / srcH, 1.5);
  const w = embedded.width * scale; // unrotated drawing size
  const h = embedded.height * scale;
  const dispW = srcW * scale;
  const dispH = srcH * scale;
  const X = box.x + (box.w - dispW) / 2;
  const Y = box.y + box.h - dispH;
  const at = {
    0: { x: X, y: Y, r: 0 },
    90: { x: X, y: Y + w, r: -90 },
    180: { x: X + w, y: Y + h, r: 180 },
    270: { x: X + h, y: Y, r: 90 },
  }[angle] || { x: X, y: Y, r: 0 };
  page.drawPage(embedded, { x: at.x, y: at.y, width: w, height: h, rotate: degrees(at.r) });
  page.drawRectangle({ x: X, y: Y, width: dispW, height: dispH, borderColor: C.rule, borderWidth: 0.75 });
}

export async function createReport(event, invoices) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(event.name);
  doc.setSubject(t('report_pdf'));
  doc.setCreator('insplit');
  doc.setProducer('insplit');
  doc.setLanguage(getLang());

  const w = new Writer(doc, regular, bold);
  const cur = event.currency;
  // Symbols like ₹ or ₺ are missing in the standard fonts → use the ISO code (INR 12.00) instead.
  const display = w.clean(formatMoney(0, cur, getLocale())).includes('?') ? 'code' : 'symbol';
  const money = (minor) => formatMoney(minor || 0, cur, getLocale(), display);
  const order = event.people.map((p) => p.id);
  const list = [...invoices].sort((a, b) => a.createdAt - b.createdAt);

  // Number all attachments A1, A2, … in invoice order.
  const refs = [];
  list.forEach((inv, i) => {
    for (const a of inv.attachments || []) refs.push({ label: `A${refs.length + 1}`, inv, nr: i + 1, meta: a });
  });

  // ---- title
  w.paragraph(event.name, { size: 22, bold: true, color: C.primary, gap: 1.2 });
  if (event.description) { w.y -= 4; w.paragraph(event.description, { size: 11, color: C.text }); }
  w.y -= 2;
  w.paragraph([
    t('report_generated', { date: formatDate(Date.now(), { dateStyle: 'long' }) }),
    t('persons_count', { n: event.people.length }),
    t('invoices_count', { n: list.length }),
    cur,
  ].join('  ·  '), { size: 9, color: C.muted });

  // ---- summary
  const totals = Object.fromEntries(order.map((id) => [id, 0]));
  for (const inv of list) for (const [id, v] of Object.entries(invoiceShares(inv, order))) totals[id] = (totals[id] || 0) + v;
  const grand = list.reduce((s, inv) => s + invoiceTotal(inv), 0);

  const bal = balances(event.people, list);
  const withPayers = list.some((inv) => order.includes(inv.paidBy));
  const signed = (v) => (v > 0 ? `+${money(v)}` : v < 0 ? `-${money(-v)}` : money(0));

  w.heading(t('report_summary'));
  if (!withPayers) {
    const amountCol = { x: W - M - 140, width: 140, align: 'right' };
    w.row([{ text: t('report_person'), x: M, width: CW - 150, color: C.muted, bold: true }, { ...amountCol, text: t('report_share'), color: C.muted, bold: true }], { size: 9 });
    for (const p of event.people) {
      w.row([{ text: p.name, x: M, width: CW - 150 }, { ...amountCol, text: money(totals[p.id]) }], { size: 11 });
    }
    w.y -= 2;
    w.rule(C.text, 1);
    w.row([{ text: t('total'), x: M, width: CW - 150, bold: true }, { ...amountCol, text: money(grand), bold: true }], { size: 12 });
  } else {
    // Person | Share | Paid | Balance
    const col = (i) => ({ x: W - M - (3 - i) * 110 + 6, width: 104, align: 'right' }); // right edges at W - M
    const nameCol = { x: M, width: CW - 3 * 110 - 8 };
    w.row([
      { ...nameCol, text: t('report_person'), color: C.muted, bold: true },
      { ...col(0), text: t('report_share'), color: C.muted, bold: true },
      { ...col(1), text: t('report_paid'), color: C.muted, bold: true },
      { ...col(2), text: t('report_balance'), color: C.muted, bold: true },
    ], { size: 9 });
    for (const p of event.people) {
      const b = bal.balance[p.id];
      w.row([
        { ...nameCol, text: p.name },
        { ...col(0), text: money(totals[p.id]) },
        { ...col(1), text: money(bal.paid[p.id]) },
        { ...col(2), text: signed(b), bold: true, color: b < 0 ? C.minus : b > 0 ? C.primary : C.text },
      ], { size: 11 });
    }
    w.y -= 2;
    w.rule(C.text, 1);
    w.row([
      { ...nameCol, text: t('total'), bold: true },
      { ...col(0), text: money(grand), bold: true },
      { ...col(1), text: money(Object.values(bal.paid).reduce((a, v) => a + v, 0)), bold: true },
    ], { size: 12 });

    // ---- settle up
    const transfers = settle(bal.balance, order);
    w.heading(t('settle_up'));
    if (transfers.length) {
      for (const tr of transfers) {
        w.row([
          { x: M, width: 130, text: personName(event, tr.from), bold: true },
          { x: M + 136, width: 56, text: t('report_settle_pays'), color: C.muted },
          { x: M + 198, width: CW - 198 - 116, text: personName(event, tr.to), bold: true },
          { ...col(2), text: money(tr.amount), bold: true },
        ], { size: 11 });
      }
    } else {
      w.paragraph(t('settle_none'), { size: 11 });
    }
    if (bal.unpaid) { w.y -= 4; w.paragraph(t('unpaid_hint', { n: bal.unpaid }), { size: 9, color: C.muted }); }
  }

  // ---- invoices
  if (list.length) {
    w.heading(t('report_invoices'));
    const cols = [
      { x: M + 12, width: CW - 12 - 3 * 92 - 8 }, // person
      { x: W - M - 3 * 92 - 4, width: 88, align: 'right' }, // individual
      { x: W - M - 2 * 92 - 4, width: 88, align: 'right' }, // split
      { x: W - M - 92, width: 92, align: 'right' }, // total
    ];
    list.forEach((inv, i) => {
      const kind = invoiceKind(inv);
      const shares = invoiceShares(inv, order);
      const people = involvedPeople(inv, order);
      const myRefs = refs.filter((r) => r.inv === inv).map((r) => r.label);
      w.ensure(kind === 'individual' ? 50 : 70 + people.length * 14);

      // title line + total
      const titleLines = w.wrap(`#${i + 1}  ${invoiceTitle(inv)}`, 11, CW - 130, true);
      w.y -= 11;
      w.draw(money(invoiceTotal(inv)), W - M, w.y, { size: 11, bold: true, align: 'right' });
      titleLines.forEach((line, li) => {
        if (li) w.y -= 14;
        w.draw(line, M, w.y, { size: 11, bold: true });
      });
      w.y -= 4;
      const meta = [formatDate(inv.createdAt)];
      if (order.includes(inv.paidBy)) meta.push(t('report_paid_by', { name: personName(event, inv.paidBy) }));
      if (kind === 'individual') meta.push(t('report_individual_for', { name: personName(event, people[0]) }));
      if (myRefs.length) meta.push(t('report_attachment_ref', { refs: myRefs.join(', ') }));
      w.paragraph(meta.join('  ·  '), { size: 9, color: C.muted });

      if (kind !== 'individual') {
        if (inv.shared > 0) {
          const among = order.filter((id) => (inv.splitAmong || []).includes(id));
          w.paragraph(t('report_split_line', {
            amount: money(inv.shared),
            names: among.map((id) => personName(event, id)).join(', '),
          }), { size: 9, color: C.muted });
        }
        const even = inv.shared > 0 ? splitEven(inv.shared, order.filter((id) => (inv.splitAmong || []).includes(id))) : {};
        w.y -= 2;
        w.row([
          { ...cols[0], text: t('report_person'), color: C.muted },
          { ...cols[1], text: t('report_individual'), color: C.muted },
          { ...cols[2], text: t('report_split_share'), color: C.muted },
          { ...cols[3], text: t('total'), color: C.muted },
        ], { size: 8.5, height: 13 });
        for (const id of people) {
          w.row([
            { ...cols[0], text: personName(event, id) },
            { ...cols[1], text: inv.amounts?.[id] ? money(inv.amounts[id]) : '–' },
            { ...cols[2], text: even[id] ? money(even[id]) : '–' },
            { ...cols[3], text: money(shares[id]), bold: true },
          ], { size: 9.5, height: 14 });
        }
      }
      w.y -= 6;
      w.rule();
    });
  }

  // ---- attachments
  for (const ref of refs) {
    const header = `${ref.label}  ·  #${ref.nr} ${invoiceTitle(ref.inv)}  ·  ${ref.meta.name}`;
    const startPage = () => {
      w.newPage();
      w.paragraph(header, { size: 10, bold: true, color: C.primary });
      w.y -= 8;
      return { x: M, y: M + FOOTER, w: CW, h: w.y - (M + FOOTER) };
    };
    try {
      const file = await getFile(ref.meta.id);
      if (!file?.blob) throw new Error('missing file');
      if (file.type === 'application/pdf') {
        const src = await PDFDocument.load(await blobBytes(file.blob), { ignoreEncryption: true, updateMetadata: false });
        const srcPages = src.getPages();
        const embedded = await doc.embedPdf(src, srcPages.map((_, i) => i));
        embedded.forEach((emb, i) => {
          const box = startPage();
          if (srcPages.length > 1) {
            w.draw(t('report_page_of', { n: i + 1, total: srcPages.length }), W - M, H - M - 10, { size: 9, color: C.muted, align: 'right' });
          }
          const angle = ((srcPages[i].getRotation().angle % 360) + 360) % 360;
          drawPdfPage(w.page, emb, angle, box);
        });
      } else {
        const img = await embedImage(doc, file);
        const box = startPage();
        const scale = Math.min(box.w / img.width, box.h / img.height, 1);
        const iw = img.width * scale;
        const ih = img.height * scale;
        const x = box.x + (box.w - iw) / 2;
        const y = box.y + box.h - ih;
        w.page.drawImage(img, { x, y, width: iw, height: ih });
        w.page.drawRectangle({ x, y, width: iw, height: ih, borderColor: C.rule, borderWidth: 0.75 });
      }
    } catch (err) {
      console.warn('Attachment not embedded', ref.meta.name, err);
      startPage();
      w.paragraph(t('report_attachment_failed'), { size: 10, color: C.muted });
    }
  }

  // ---- footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 4 }, end: { x: W - M, y: M + 4 }, thickness: 0.5, color: C.rule });
    w.draw(w.fit(`insplit  ·  ${event.name}`, 8, CW - 120), M, M - 8, { size: 8, color: C.muted, page: p });
    w.draw(t('report_page', { n: i + 1, total: pages.length }), W - M, M - 8, { size: 8, color: C.muted, align: 'right', page: p });
  });

  return doc.save();
}
