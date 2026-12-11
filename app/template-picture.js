/* SPDX-License-Identifier: Apache-2.0 */
/**
 * template-picture.js — the small picture kept with a template (MW.303, 0.14): the current 3D view, at most 480 px wide, as a JPEG data URL
 * under 60 KB (the template store keeps it beside the file's bytes). Browser side (canvas); a failure gives null and the template
 * simply has no picture: the New building dialog then draws the level diagram (template-preview.js).
 *   await smallPicture(srcDataUrl, { maxW = 480, maxBytes = 60000 }) → data URL | null
 */
export async function smallPicture(src, { maxW = 480, maxBytes = 60000 } = {}) {
  try {
    if (!src || typeof document === 'undefined') return null;
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; });
    if (!img.width || !img.height) return null;
    const k = Math.min(1, maxW / img.width), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    // a view with nothing drawn (a hidden or empty 3D view) gives a flat picture: no picture, the diagram is shown instead of an empty box
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, diff = 0;
    const bg = [d[0], d[1], d[2]];
    for (let i = 0; i < d.length; i += 16) { n++; if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 40) diff++; }
    if (diff < n * 0.03) return null;   // under 3% of it differs from the background: nothing drawn
    for (const q of [0.8, 0.65, 0.5, 0.35]) { const u = c.toDataURL('image/jpeg', q); if (u.length * 0.75 <= maxBytes) return u; }
    return null;
  } catch (e) { return null; }
}
