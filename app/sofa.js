/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sofa.js — MW.878: a sofa made of modules, a row or an L, as ONE placed family (family-starters.js `fam-sofa-modular`). No DOM: bin/test-bimcraft.mjs --families.
 *
 * Module kinds: seat, corner (the seat that ends a row at an L), chaise (in front of the corner), ottoman (in front of the first seat), arm left, arm right.
 * Seats / Corner / Chaise / Ottoman / ArmL / ArmR are the sofa's own values (a placed element keeps them; changing them reshapes it, one undo step);
 * the module size (width, depth, seat height, arm, chaise reach) is the family's size and can be changed in the Families editor.
 *
 *   SOFA_KEY · MODULE_KINDS · MAX_SEATS
 *   sofaValues({ shape: 'row' | 'L', seats, armL?, armR?, ottoman? }) → instance values (an L has a corner and a chaise; refused: seats outside 1–8 → sofa.err.seats)
 *   modulesOf(values) → { seat, corner, chaise, ottoman, armL, armR, total }
 *   shapeOf(values) → 'L' | 'row' · sofaSize(values, sizeValues?) → { w, d } the footprint in mm
 *   placeSofa({ storey, x, y, rot, shape, seats, … }) → op · changeSofa(guids, spec) → op
 *   readSofas(w) → [{ id, guid, storey, x, y, rot, values, modules, shape, w, d }] · sofaRows(w) → [{ kind, count }] module counts for a schedule
 */
import { placeFamily, setFamilyInstance, readFamilyElements } from './family-ops.js';

export const SOFA_KEY = 'fam-sofa-modular';
export const MODULE_KINDS = ['seat', 'corner', 'chaise', 'ottoman', 'armL', 'armR'];
export const MAX_SEATS = 8;
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };
const yn = (v, d) => (v === undefined || v === null ? d : v === false || v === 0 || v === '0' ? 0 : 1);

export function sofaValues(spec = {}) {
  const seats = Math.round(Number(spec.seats ?? 3));
  if (!(seats >= 1 && seats <= MAX_SEATS)) refuse('sofa.err.seats', { max: MAX_SEATS });
  const L = spec.shape === 'L';
  const corner = L ? 1 : yn(spec.corner, 0);   // a chaise needs the corner it sits in front of
  return { Seats: seats, Corner: corner, Chaise: corner ? (L ? 1 : yn(spec.chaise, 0)) : 0, Ottoman: yn(spec.ottoman, 0), ArmL: yn(spec.armL, 1), ArmR: yn(spec.armR, 1) };
}
export function modulesOf(v = {}) {
  const m = { seat: Math.round(Number(v.Seats) || 0), corner: v.Corner ? 1 : 0, chaise: v.Chaise ? 1 : 0, ottoman: v.Ottoman ? 1 : 0, armL: v.ArmL ? 1 : 0, armR: v.ArmR ? 1 : 0 };
  return { ...m, total: m.seat + m.corner + m.chaise + m.ottoman + m.armL + m.armR };
}
export const shapeOf = (v) => (v?.Chaise ? 'L' : 'row');
/** Footprint in mm, from the module size (defaults: the family's own). */
export function sofaSize(v, s = {}) {
  const M = s.Module ?? 800, D = s.Depth ?? 900, A = s.Arm ?? 180, R = s.Reach ?? 1000;
  const off = Math.max(v.Chaise ? R : 0, v.Ottoman ? 550 : 0);
  return { w: (v.ArmL ? A : 0) + ((Number(v.Seats) || 0) + (v.Corner ? 1 : 0)) * M + (v.ArmR ? A : 0), d: off + D };
}
export function placeSofa(spec = {}) {
  return placeFamily({ storey: spec.storey, family: SOFA_KEY, instance: sofaValues(spec), x: spec.x || 0, y: spec.y || 0, rot: spec.rot || 0 });
}
export function changeSofa(guids, spec = {}) {
  return setFamilyInstance(guids, sofaValues(spec));
}
export function readSofas(w) {
  return readFamilyElements(w).filter((e) => e.family === SOFA_KEY).map((e) => ({ id: e.id, guid: e.guid, storey: e.storey, x: e.x, y: e.y, rot: e.rot, values: e.instance, modules: modulesOf(e.instance), shape: shapeOf(e.instance), ...sofaSize(e.instance, e.values || {}) }));
}
/** Module counts over every sofa in the file: [{ kind, count }] (only kinds that occur). */
export function sofaRows(w) {
  const tot = Object.fromEntries(MODULE_KINDS.map((k) => [k, 0]));
  for (const s of readSofas(w)) for (const k of MODULE_KINDS) tot[k] += s.modules[k];
  return MODULE_KINDS.filter((k) => tot[k] > 0).map((k) => ({ kind: k, count: tot[k] }));
}
