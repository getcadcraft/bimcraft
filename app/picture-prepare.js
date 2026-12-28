/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words; the refusals are pic.* keys. */
/**
 * picture-prepare.js — a picture as it is kept (moved out of picture-ui.js for MW.1607 so the dialog and the assistant's tool do the same):
 * a PNG, JPEG or WebP over LIMITS.maxSide pixels or LIMITS.keepBytes is drawn again smaller. Needs a browser (createImageBitmap, canvas);
 * a picture that needs no shrinking passes without one.
 *   preparePicture(bytes) → Promise<{ bytes, reduced? } | { error: 'pic.err.type' | 'pic.err.big' }>
 */
import { sniff, shrink, LIMITS } from './picture.js';

export async function preparePicture(input) {
  let bytes = input;
  const info = sniff(bytes);
  if (!info) return { error: 'pic.err.type' };
  const sz = shrink(info.w, info.h);
  if (sz.k < 1 || bytes.length > LIMITS.keepBytes) {
    const bmp = await createImageBitmap(new Blob([bytes], { type: info.mime }));
    let k = Math.min(sz.k, 1), best = null;
    for (let i = 0; i < 4 && (!best || best.length > LIMITS.keepBytes); i++, k *= 0.7) {
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(info.w * k)); c.height = Math.max(1, Math.round(info.h * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const mime = info.kind === 'png' && i === 0 ? 'image/png' : 'image/jpeg';
      const blob = await new Promise((r) => c.toBlob(r, mime, 0.88));
      best = new Uint8Array(await blob.arrayBuffer());
    }
    if (!best || best.length > LIMITS.keepBytes) return { error: 'pic.err.big' };
    bytes = best;
    return { bytes, reduced: true };
  }
  return { bytes };
}
