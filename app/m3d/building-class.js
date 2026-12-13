/* SPDX-License-Identifier: Apache-2.0 */
/**
 * building-class.js: a building class and a status on groups and components (0.14 MW.313). DOM-free. A placement (a group or component
 * as placed) carries `ifcClass` (one of CLASSES) and `ifcStatus` (one of STATUSES); both are optional, saved with the placement in the
 * model file (an older file has neither and opens as it did), and cleaned when a file is read. The IFC writer (io.js) turns the class
 * into the matching element instead of a generic one, puts the status into the element's common property set and the measured
 * quantities into a quantity set.
 *
 *   CLASSES, STATUSES, IFC[class] = {entity, pset, tail(dims)}   the words of the file format for each class
 *   cleanClass(v), cleanStatus(v) → the id or null
 *   setBuildingClass(def, iids, {cls, status})   set (a value) or clear (null) on those placements; undefined leaves it. Inside the caller's one model.change.
 *   quantitiesOf(model, inst, ifcClass) → {area, volume | null, length?, thickness?, height?}  measured honestly: a quantity the shape does
 *       not make plain is left out (never guessed)
 *   countsByClass(model) → Map class → how many placements carry it
 */
import { figuresOf } from './model-report.js';
import { det3 } from './vec.js';

export const CLASSES = ['wall', 'slab', 'roof', 'column', 'beam', 'stair', 'ramp', 'railing', 'door', 'window', 'covering', 'furniture', 'footing'];
export const STATUSES = ['new', 'existing', 'demolish'];
const TAIL = '$,.NOTDEFINED.';   // Tag, PredefinedType
// i18n-ignore-next: the attribute list of an IFC line, not words
const dimTail = (d) => `$,${d && d.height ? real(d.height) : '$'},${d && d.width ? real(d.width) : '$'},.NOTDEFINED.,.NOTDEFINED.,$`;   // Tag, OverallHeight, OverallWidth, PredefinedType, OperationType | PartitioningType, UserDefinedType
const real = (x) => { let v = +(+x).toFixed(9); if (Object.is(v, -0) || Math.abs(v) < 1e-12) v = 0; let s = String(v); if (s.includes('e')) s = (+x).toExponential(9).replace('e', 'E'); if (!/[.E]/.test(s)) s += '.'; return s; };
/** IFC4 entity, the common property set the Status goes in, and the attributes after the placement and shape. */
export const IFC = {
  wall: { entity: 'IFCWALL', pset: 'Pset_WallCommon', tail: () => TAIL },
  slab: { entity: 'IFCSLAB', pset: 'Pset_SlabCommon', tail: () => TAIL },
  roof: { entity: 'IFCROOF', pset: 'Pset_RoofCommon', tail: () => TAIL },
  column: { entity: 'IFCCOLUMN', pset: 'Pset_ColumnCommon', tail: () => TAIL },
  beam: { entity: 'IFCBEAM', pset: 'Pset_BeamCommon', tail: () => TAIL },
  stair: { entity: 'IFCSTAIR', pset: 'Pset_StairCommon', tail: () => TAIL },
  ramp: { entity: 'IFCRAMP', pset: 'Pset_RampCommon', tail: () => TAIL },
  railing: { entity: 'IFCRAILING', pset: 'Pset_RailingCommon', tail: () => TAIL },
  door: { entity: 'IFCDOOR', pset: 'Pset_DoorCommon', tail: dimTail },
  window: { entity: 'IFCWINDOW', pset: 'Pset_WindowCommon', tail: dimTail },
  covering: { entity: 'IFCCOVERING', pset: 'Pset_CoveringCommon', tail: () => TAIL },
  furniture: { entity: 'IFCFURNITURE', pset: null, tail: () => TAIL },
  footing: { entity: 'IFCFOOTING', pset: 'Pset_FootingCommon', tail: () => TAIL },
};
export const PLAIN = { entity: 'IFCBUILDINGELEMENTPROXY', pset: null, tail: () => TAIL };
export const STATUS_WORD = { new: 'NEW', existing: 'EXISTING', demolish: 'DEMOLISH' };

export const cleanClass = (v) => (typeof v === 'string' && CLASSES.includes(v) ? v : null);
export const cleanStatus = (v) => (typeof v === 'string' && STATUSES.includes(v) ? v : null);

export function setBuildingClass(def, iids, { cls, status } = {}) {
  let n = 0;
  for (const id of iids) {
    const inst = def.insts.get(id);
    if (!inst) continue;
    if (cls !== undefined) { const c = cleanClass(cls); if (c) inst.ifcClass = c; else delete inst.ifcClass; }
    if (status !== undefined) { const s = cleanStatus(status); if (s) inst.ifcStatus = s; else delete inst.ifcStatus; }
    n++;
  }
  return n;
}

export function countsByClass(model) {
  const out = new Map();
  for (const d of model.defs.values()) for (const i of d.insts.values()) if (cleanClass(i.ifcClass)) out.set(i.ifcClass, (out.get(i.ifcClass) || 0) + 1);
  return out;
}

const SIN1 = Math.sin(Math.PI / 180);
/** The box of the points a placement's shapes use, in its definition's own axes; null with no faces. */
function localBox(model, def, depth = 0) {
  let b = null;
  const grow = (p) => { if (!b) b = { min: p.slice(), max: p.slice() }; for (let k = 0; k < 3; k++) { if (p[k] < b.min[k]) b.min[k] = p[k]; if (p[k] > b.max[k]) b.max[k] = p[k]; } };
  const walk = (d, m, dd) => {
    for (const f of d.faces.values()) for (const l of f.loops) for (const v of l) { const p = d.verts.get(v); grow(m ? [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]] : p); }
    if (dd < 12) for (const i of d.insts.values()) { const c = model.def(i.def); if (c) walk(c, m ? mul4(m, i.m) : i.m, dd + 1); }
  };
  walk(def, null, depth);
  return b;
}
const mul4 = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k]; return r; };

export function quantitiesOf(model, inst, cls) {
  const def = model.def(inst.def);
  if (!def) return null;
  const fig = figuresOf(model, def, inst.m);
  const out = { area: fig.area, volume: fig.volume };
  if (!(fig.volume > 0)) return out;
  // lengths only where the shape is plainly a block along its own axes, standing upright: it fills its box, its axes are square to each
  // other and level (the third one upright)
  const m = inst.m, col = (c) => [m[4 * c], m[4 * c + 1], m[4 * c + 2]], s = [0, 1, 2].map((c) => Math.hypot(...col(c)));
  if (s.some((v) => !(v > 1e-9))) return out;
  const dotc = (a, b) => col(a)[0] * col(b)[0] + col(a)[1] * col(b)[1] + col(a)[2] * col(b)[2];
  const square = [[0, 1], [0, 2], [1, 2]].every(([a, b]) => Math.abs(dotc(a, b)) <= 1e-6 * s[a] * s[b]);
  const upright = Math.abs(col(2)[2]) >= s[2] * (1 - 1e-6) && Math.abs(col(0)[2]) <= SIN1 * s[0] && Math.abs(col(1)[2]) <= SIN1 * s[1];
  if (!square || !upright || det3(m) === 0) return out;
  const b = localBox(model, def);
  if (!b) return out;
  const L = [0, 1, 2].map((k) => (b.max[k] - b.min[k]) * s[k]);
  const boxVol = L[0] * L[1] * L[2];
  if (!(boxVol > 0) || fig.volume / boxVol < 0.9) return out;
  const long = Math.max(L[0], L[1]), short = Math.min(L[0], L[1]), tall = L[2];
  if (cls === 'wall' || cls === 'railing') { out.length = long; out.thickness = short; out.height = tall; }
  else if (cls === 'slab' || cls === 'covering' || cls === 'roof') { out.length = long; if (tall <= short) out.thickness = tall; }
  else if (cls === 'footing' || cls === 'beam') { out.length = long; out.height = tall; }
  else if (cls === 'column') out.height = tall;
  else if (cls === 'door' || cls === 'window') { out.length = long; out.thickness = short; out.height = tall; }
  return out;
}
