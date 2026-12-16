/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-looks.js: the look a view shows (MW.63, finish run). DOM-free; node bin/test-bimcraft.mjs --color.
 * A view keeps its own look in the model, beside its pens: the project's CadCraft_ViewLooks, one IfcText per view key,
 * JSON { format: 'cadcraft-viewlook', version: 1, look: 'off' | 'white' | 'pastel', keepGlass, scheme? }.
 *   keys   '3d' (the 3D view), 'plan:<level GlobalId>', 'rcp:<...>', 'section:<GlobalId>', 'elevation:<side>', 'callout:<id>' (a view copy)
 *   no entry   the view follows the 3D look (what plans did before views had their own)
 *   'off'      this view shows the model's own colours, whatever the 3D view shows
 *   scheme     the colours the person changed (looks.js lookSchemeOf), kept with the look
 * An older build does not know this set and ignores it.
 *
 *   readViewLooks(w) → Map(view key → spec)       cleanSpec(o) → spec | null
 *   setViewLook(key, spec | null) → op (one undo step; null removes the entry)
 *   setLookIn(w, key, spec | null)                 inside another op
 *   copyViewLookIn(w, from, to) → 1 | 0            a duplicated view takes the look along (view-copies.js)
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { LOOKS, readLookScheme } from './looks.js';
import { followedAll, sets } from './kind-template-store.js';   // MW.289: a followed template's look

export const LOOKS_PSET = 'CadCraft_ViewLooks';
export const VIEW_LOOK_VALUES = ['off', ...LOOKS];
const KEY = /^3d$|^(plan|rcp|section):[0-9A-Za-z_$]{22}$|^callout:callout-\d+$|^elevation:(north|east|south|west)$/;
export const isLookViewKey = (k) => KEY.test(String(k || ''));
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

/** A spec as kept: the look, Keep glass and (for a white or pastel look) the changed colours; anything else is dropped. */
export function cleanSpec(o) {
  if (!o || typeof o !== 'object' || !VIEW_LOOK_VALUES.includes(o.look)) return null;
  const s = { look: o.look, keepGlass: o.look === 'white' ? o.keepGlass !== false : false };
  if (o.look !== 'off' && o.scheme && typeof o.scheme === 'object' && o.scheme.look === o.look) {
    const r = readLookScheme(o.scheme);
    if (r.ok) s.scheme = r.scheme;
  }
  return s;
}
const text = (s) => JSON.stringify({ format: 'cadcraft-viewlook', version: 1, look: s.look, keepGlass: s.keepGlass, ...(s.scheme ? { scheme: s.scheme } : {}) });

/** The look each view shows: its own, or the one of the template it follows (MW.289). */
export function readViewLooks(w) {
  const out = readOwnViewLooks(w);
  for (const [k, t] of followedAll(w)) if (sets(t, 'look') && isLookViewKey(k)) out.set(k, t.settings.look);
  return out;
}
export function readOwnViewLooks(w) {
  const out = new Map(), pj = project(w), ps = pj === undefined ? null : w.readPset(pj, LOOKS_PSET);
  for (const [k, v] of Object.entries(ps || {})) {
    if (!isLookViewKey(k) || !v) continue;
    let o = null;
    try { o = JSON.parse(v); } catch (e) { o = null; }
    if (!o || o.format !== 'cadcraft-viewlook') continue;
    const s = cleanSpec(o);
    if (s) out.set(k, s);
  }
  return out;
}
export function setLookIn(w, key, spec) {
  if (!isLookViewKey(key)) throw Object.assign(new Error('model.err.look.view'), { key: 'model.err.look.view' });
  const s = spec ? cleanSpec(spec) : null;
  if (spec && !s) throw Object.assign(new Error('model.err.look.value'), { key: 'model.err.look.value' });
  w.upsertPset(project(w), LOOKS_PSET, [[key, 'IFCTEXT', s ? text(s) : '']]);
}
export function setViewLook(key, spec) {
  return op((w) => { setLookIn(w, key, spec); return { id: project(w), ids: [] }; });
}
export function copyViewLookIn(w, from, to) {
  const s = readViewLooks(w).get(from);
  if (!s || !isLookViewKey(to)) return 0;
  w.upsertPset(project(w), LOOKS_PSET, [[to, 'IFCTEXT', text(s)]]);
  return 1;
}
