// Invoice attachments: photos are downscaled and re-encoded as JPEG (saves storage,
// fixes EXIF rotation and makes them embeddable in the PDF report); PDFs are kept as-is.
import { t, getLocale } from './i18n.js';
import { el, icon, toast, openDialog, formatBytes } from './ui.js';
import { getFile, uid } from './db.js';

export const MAX_PDF_MB = 20;
const MAX_IMAGE_DIM = 2000;
const JPEG_QUALITY = 0.82;

const isPdf = (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
const isImage = (file) => (file.type || '').startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || '');

export async function prepareFile(file) {
  if (isPdf(file)) {
    if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(t('file_too_large', { size: MAX_PDF_MB }));
    return { id: uid(), name: file.name || 'invoice.pdf', type: 'application/pdf', size: file.size, blob: file };
  }
  if (!isImage(file)) throw new Error(t('file_unsupported'));
  const blob = await compressImage(file);
  const base = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
  return { id: uid(), name: `${base}.jpg`, type: 'image/jpeg', size: blob.size, blob };
}

async function compressImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    // <img> applies the EXIF orientation, so the re-encoded JPEG is upright.
    await img.decode().catch(() => { throw new Error(t('file_read_error')); });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) throw new Error(t('file_read_error'));
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // transparent PNGs → white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new Error(t('file_read_error'));
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Shows an image in a full screen dialog, or opens a PDF in a new tab. */
export function openAttachment(file) {
  const url = URL.createObjectURL(file.blob);
  if (file.type === 'application/pdf') {
    const a = el('a', { href: url, target: '_blank', rel: 'noopener', hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  openDialog({
    title: file.name,
    content: el('img', { src: url, alt: file.name, class: 'viewer-img' }),
    buttons: [{ label: t('close'), value: 'close', primary: true }],
  }).then(() => URL.revokeObjectURL(url));
}

/**
 * Attachment editor used in the invoice forms.
 * existing: attachment metadata [{id,name,type,size}] of the invoice being edited.
 */
export function attachmentEditor(existing = []) {
  const items = existing.map((a) => ({ ...a, isNew: false }));
  const removed = [];
  const urls = new Set();
  const list = el('ul', { class: 'attachments', 'aria-live': 'polite' });
  const busy = el('p', { class: 'muted small', hidden: true, role: 'status' });

  const cameraInput = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: onFiles });
  const fileInput = el('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: true, hidden: true, onchange: onFiles });

  async function onFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    busy.hidden = false;
    busy.textContent = '…';
    for (const f of files) {
      try {
        items.push({ ...(await prepareFile(f)), isNew: true });
      } catch (err) {
        toast(err.message || t('file_read_error'));
      }
    }
    busy.hidden = true;
    renderList();
  }

  async function blobOf(item) {
    if (item.blob) return item.blob;
    const f = await getFile(item.id);
    item.blob = f?.blob;
    return item.blob;
  }

  function renderList() {
    list.replaceChildren(...items.map((item) => {
      const thumb = el('span', { class: 'thumb' }, icon(item.type === 'application/pdf' ? 'file' : 'clip'));
      if (item.type.startsWith('image/')) {
        blobOf(item).then((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          urls.add(url);
          thumb.replaceChildren(el('img', { src: url, alt: '' }));
        });
      }
      return el('li', { class: 'attachment' },
        el('button', {
          type: 'button',
          class: 'attachment-open',
          'aria-label': t('open_attachment', { name: item.name }),
          onclick: async () => { const blob = await blobOf(item); if (blob) openAttachment({ ...item, blob }); },
        }, thumb, el('span', { class: 'attachment-name' }, item.name,
          el('span', { class: 'muted small' }, formatBytes(item.size || item.blob?.size || 0, getLocale())))),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          'aria-label': t('remove_attachment', { name: item.name }),
          onclick: () => {
            items.splice(items.indexOf(item), 1);
            if (!item.isNew) removed.push(item.id);
            renderList();
          },
        }, icon('trash')));
    }));
  }
  renderList();

  const node = el('section', { class: 'field' },
    el('h2', { class: 'label' }, t('attachments')),
    list,
    busy,
    el('div', { class: 'attach-buttons' },
      el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => cameraInput.click() }, icon('camera'), t('take_photo')),
      el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileInput.click() }, icon('clip'), t('choose_file'))),
    cameraInput, fileInput);

  return {
    node,
    isDirty: () => removed.length > 0 || items.some((i) => i.isNew),
    /** Metadata to store on the invoice, plus the file changes for db.saveInvoice. */
    result: () => ({
      attachments: items.map(({ id, name, type, size }) => ({ id, name, type, size })),
      addFiles: items.filter((i) => i.isNew),
      removeFileIds: [...removed],
    }),
    cleanup: () => urls.forEach((u) => URL.revokeObjectURL(u)),
  };
}
