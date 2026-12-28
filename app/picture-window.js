/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — the refusals are an assistant tool's own words. */
/**
 * picture-window.js — what picture_place (picture-agents.js) needs that only a window has (MW.1607): the shrinking the dialog does, and a PDF
 * page drawn on a canvas. Imported by agents.js only; pdf.js loads when a PDF is asked for. No canvas: the headless path passes none of this.
 */
import { preparePicture } from './picture-prepare.js';
import { LIMITS } from './picture.js';

export async function renderPdfPage(bytes, n, root = null) {
  const { configurePdf, pdfInfo, renderRegion } = await import('./pdfhost.js');
  if (root) configurePdf({ root });
  const rec = { name: 'page.pdf', bytes };
  const info = await pdfInfo(rec);
  if (!Number.isInteger(n) || n < 1 || n > info.pages) throw new Error('This PDF has ' + info.pages + ' page' + (info.pages > 1 ? 's' : '') + '; there is no page ' + n + '.');
  const [w, h] = info.sizes[n - 1];
  const scale = Math.min(150 / 72, LIMITS.maxSide / Math.max(w, h));   // the dialog's 150 dpi, within the picture limit
  const c = await renderRegion(rec, n, { scale, x0: 0, y0: 0, w, h });
  const cv = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(c, 0, 0);
  const png = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const kept = await preparePicture(new Uint8Array(await png.arrayBuffer()));
  if (kept.error) throw new Error('This PDF page is too detailed to keep as a picture.');
  return { bytes: kept.bytes, pageW: w, pageH: h, pages: info.pages };
}
export { preparePicture };
