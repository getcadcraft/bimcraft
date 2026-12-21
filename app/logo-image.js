/* SPDX-License-Identifier: Apache-2.0 */
// logo-image.js — a title block logo as a PDF image (MW.1029). The sheet's SVG draws the logo from its data URL; the PDF writer (res-sheets.js setPdf) is synchronous,
// so the pictures are decoded here beforehand (prepareSheetLogos, in the page: a canvas) and looked up by address (logoImageFor). A JPEG goes in as it is.
// No decoding happens when a title block is drawn: titleBlockItems only has the stored pixel sizes.
import { jpegInfo, directJpeg } from './picture-pdf.js';
import { fromBase64 } from './picture.js';
const CACHE = new Map();   // data URL → image for picture-pdf.js imageObjects ({ kind: 'jpeg' | 'flate' }) | null (could not be read)
export const logoImageFor = (href) => CACHE.get(href) || null;
/** For a test or a host that decodes by itself. */
export const setLogoImage = (href, image) => { CACHE.set(href, image); };
const flate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
async function decode(href) {
  const mime = /^data:(image\/(?:png|jpeg));base64,/.exec(href)?.[1];
  if (!mime) return null;
  const bytes = fromBase64(href.slice(href.indexOf(',') + 1));
  if (mime === 'image/jpeg') {
    const jd = directJpeg(bytes);
    if (jd) return { kind: 'jpeg', bytes, w: jd.w, h: jd.h, comps: jd.comps };
  }
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const bmp = await createImageBitmap(new Blob([bytes], { type: mime })), w = bmp.width, h = bmp.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, n = w * h, rgb = new Uint8Array(n * 3), al = new Uint8Array(n);
  let seeThrough = false;
  for (let i = 0, j = 0; i < n; i++) { rgb[j++] = px[i * 4]; rgb[j++] = px[i * 4 + 1]; rgb[j++] = px[i * 4 + 2]; al[i] = px[i * 4 + 3]; if (al[i] !== 255) seeThrough = true; }
  c.width = c.height = 0;
  return { kind: 'flate', w, h, rgb: await flate(rgb), alpha: seeThrough ? await flate(al) : null };
}
/** Decode every logo the sheets draw (once per picture) so setPdf can embed them. Call before writing a PDF. */
export async function prepareSheetLogos(sheets) {
  const want = new Set();
  for (const s of sheets || []) for (const it of s.items || []) if (it.t === 'image' && it.logo && it.href && !CACHE.has(it.href)) want.add(it.href);
  for (const href of want) { try { CACHE.set(href, await decode(href)); } catch (e) { CACHE.set(href, null); } }
}
export { jpegInfo };
