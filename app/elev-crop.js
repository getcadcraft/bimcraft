/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-crop.js — the crop frame of an open elevation or section (MW.1043). No DOM: node bin/test-bimcraft.mjs --elev-crop runs it.
 * Everything is in view mm (x along the view's right axis, y up), the frame the view's record uses.
 *   dragEdge(crop, handle, to, { min, snap })  the new [x0, y0, x1, y1] when a handle ('l' 'r' 't' 'b' 'tl' 'tr' 'bl' 'br') is dragged to a view point
 *   startFrame(crop, bounds)                   the crop, or the bounds of the whole drawing ({ x0, y0, x1, y1 }) when there is none
 *   cropOwner(settings, key, copy)             who decides the crop: { kind: 'own' | 'box' | 'template' | 'dependent' | 'linked', name }
 */
const snapTo = (v, s) => (s > 0 ? Math.round(v / s) * s : v);
export const HANDLES = ['tl', 't', 'tr', 'r', 'br', 'b', 'bl', 'l'];

export function dragEdge(crop, handle, to, { min = 100, snap = 10 } = {}) {
  let [x0, y0, x1, y1] = crop;
  const h = String(handle), px = snapTo(to[0], snap), py = snapTo(to[1], snap);
  if (h.includes('l')) x0 = Math.min(px, x1 - min);
  if (h.includes('r')) x1 = Math.max(px, x0 + min);
  if (h.includes('b')) y0 = Math.min(py, y1 - min);
  if (h.includes('t')) y1 = Math.max(py, y0 + min);
  return [x0, y0, x1, y1];
}

export function startFrame(crop, bounds) {
  if (Array.isArray(crop) && crop.length === 4 && crop.every(Number.isFinite)) return [...crop];
  if (!bounds) return null;
  return [snapTo(bounds.x0, 10), snapTo(bounds.y0, 10), snapTo(bounds.x1, 10), snapTo(bounds.y1, 10)];
}

/** settings = scope-views.js viewSettings (+ box id), template = { name } when a template sets the crop, copy = { mode } of a callout. */
export function cropOwner(settings, key, { template = null, copy = null } = {}) {
  if (template) return { kind: 'template', name: template.name || '' };
  if (copy?.mode === 'linked') return { kind: 'linked', name: copy.name || '' };
  if (settings?.box) return { kind: 'box', name: settings.boxName || '' };
  if (copy?.mode === 'dependent' || String(key).startsWith('callout:')) return { kind: 'dependent', name: copy?.name || '' };
  return { kind: 'own', name: '' };
}
