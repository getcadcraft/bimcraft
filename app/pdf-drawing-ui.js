/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — selectors and DOM code; the words are in the language file (pic.pdf.*). */
/**
 * pdf-drawing-ui.js — the page chooser of Insert picture when the file is a PDF (MW.450). One dialog (the app's .bc-dialog): the pages with small
 * previews, what the chosen page holds (its line work, counted against the segment limit; or "no lines, a picture"), and the two ways in:
 * Place as drawing (lines you can snap to) or Place as picture (the page drawn at the chosen resolution). The reading is pdfhost.js (pdf.js,
 * eval and scripting off) and pdf-drawing.js; nothing here is uploaded.
 *
 *   choosePdfPage({ t, bytes, name, root }) → Promise<null | { kind: 'drawing', drawing, page } | { kind: 'picture', file: File, page }>
 */
import { configurePdf, pdfInfo, pageVector, renderRegion } from './pdfhost.js';
import { drawingFromPage, LIMIT_SEGS } from './pdf-drawing.js';
import { el } from './ui-util.js';

const MAX_PREVIEWS = 12, DPIS = [100, 150, 200, 300], MAX_SIDE = 4096;

export async function choosePdfPage({ t, bytes, name, root = null }) {
  if (root) configurePdf({ root });
  const rec = { name, bytes };
  const info = await pdfInfo(rec);
  return new Promise((done) => {
    let page = 1, drawing = null, reading = 0;
    const status = el('p', { className: 'bc-muted', role: 'status', 'data-pdfd-status': '' });
    const dpi = el('select', { className: 'bc-mb-select field-cc', 'data-pdfd-dpi': '', 'aria-label': t('pic.pdf.dpi') }, ...DPIS.map((d) => el('option', { value: String(d) }, d + ' dpi')));
    dpi.value = '150';
    const asDrawing = el('button', { type: 'submit', value: 'drawing', className: 'btn-plot btn-sm-cc', 'data-pdfd-drawing': '', disabled: true }, t('pic.pdf.asdrawing'));
    const asPicture = el('button', { type: 'submit', value: 'picture', className: 'btn-line btn-sm-cc', 'data-pdfd-picture': '' }, t('pic.pdf.aspicture'));
    const pages = el('div', { className: 'bc-pdfd-pages', style: 'display:flex;flex-wrap:wrap;gap:.5rem;max-height:14rem;overflow:auto', role: 'radiogroup', 'aria-label': t('pic.pdf.pages') });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-pdfd-h', 'data-pdfd-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-pdfd-h' }, t('pic.pdf.title', { name })),
        el('p', {}, t('pic.pdf.intro', { n: info.pages })),
        pages, status,
        el('p', { className: 'bc-lib-actions' }, asDrawing, asPicture, el('label', {}, el('span', { className: 'visually-hidden' }, t('pic.pdf.dpi')), dpi), el('button', { type: 'submit', value: 'cancel', className: 'btn-line btn-sm-cc', 'data-pdfd-cancel': '' }, t('dialog.cancel')))));
    const choose = async (n) => {
      page = n; drawing = null; asDrawing.disabled = true;
      const mine = ++reading;
      status.textContent = t('pic.pdf.reading', { n });
      try {
        const vec = await pageVector(rec, n);
        if (mine !== reading) return;
        const d = drawingFromPage(vec, { down: true });
        if (d.over) status.textContent = t('pic.pdf.over', { n: d.n, max: LIMIT_SEGS });
        else if (!d.n) status.textContent = t('pic.pdf.nolines', { pics: vec.images || 0 });
        else { drawing = d; asDrawing.disabled = false; status.textContent = t('pic.pdf.lines', { n: d.n, groups: d.layers.length, max: LIMIT_SEGS }); }
      } catch (e) { if (mine === reading) status.textContent = t('pic.pdf.err.read'); }
    };
    for (let i = 1; i <= info.pages; i++) {
      const [w, h] = info.sizes[i - 1] || [100, 100];
      const radio = el('input', { type: 'radio', name: 'pdfd-page', value: String(i), 'data-pdfd-page': String(i) });
      if (i === 1) radio.checked = true;
      const box = el('div', { style: 'width:5.5rem;height:' + (5.5 * h / w).toFixed(2) + 'rem;max-height:8rem;background:#fff;border:1px solid var(--line,#ccc);overflow:hidden' });
      const lab = el('label', { className: 'bc-pdfd-page', style: 'display:flex;flex-direction:column;align-items:center;gap:.2rem;font-size:.75rem' }, box, el('span', {}, radio, ' ', t('pic.pdf.page', { n: i })));
      radio.addEventListener('change', () => choose(i));
      pages.append(lab);
      if (i <= MAX_PREVIEWS) {
        renderRegion(rec, i, { scale: Math.min(0.25, 88 / w), x0: 0, y0: 0, w, h }).then((c) => {
          const cv = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(c, 0, 0);
          cv.style.cssText = 'width:100%;height:100%;display:block'; box.append(cv);
        }).catch(() => { /* no preview: the page is still chosen by its number */ });
      }
    }
    dlg.addEventListener('close', async () => {
      const how = dlg.returnValue || 'cancel', n = page, d = drawing, res = Number(dpi.value) || 150;
      dlg.remove();
      if (how === 'drawing' && d) { done({ kind: 'drawing', drawing: d, page: n }); return; }
      if (how !== 'picture') { done(null); return; }
      try {
        const [w, h] = info.sizes[n - 1] || [100, 100];
        const scale = Math.min(res / 72, MAX_SIDE / Math.max(w, h));
        const c = await renderRegion(rec, n, { scale, x0: 0, y0: 0, w, h });
        const cv = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(c, 0, 0);
        const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
        done({ kind: 'picture', page: n, dpi: Math.round(scale * 72), file: new File([blob], String(name).replace(/\.pdf$/i, '') + '-p' + n + '.png', { type: 'image/png' }) });
      } catch (e) { done(null); }
    });
    document.body.append(dlg); dlg.showModal();
    choose(1);
  });
}
