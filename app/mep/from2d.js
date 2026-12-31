/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/from2d.js — Build 3D from a CadCraft MEP drawing (sg-2461, suggestion "select in 2d, generate schematics or 3d model"). No DOM:
 * bin/test-bimcraft.mjs --mep runs it in Node. A drawing made with CadCraft's MEP drafting add-on (`mepdraft`, library `lib/mep2d`)
 * keeps a small record on each object, `e.mep`; this reads those records and places 3D equipment and runs on a level.
 *
 * Input: a list of NORMALISED 2D objects, each with its record:
 *   { type: 'insert', x, y, rot (radians), mep: { role: 'equip', eq, p: { a, b }, svc, size, [z], [uid], [ref] } }   equipment (ref: product reference)
 *   { type: 'poly', pts: [{ x, y, b? }] | [[x, y, b?]…], mep: { role: 'cl', r, k, mode, svc, size, [kind], [z], [ends] } }  a run drawn single-line or flexible
 *   { type: 'line', x1, y1, x2, y2, mep: { role: 'edge', o: ±1, w, r, k, mode: 'double', svc, size, … } }                  a double-line run's edges
 *   { type: 'insert', x, y, mep: { role: 'sym', sym, r (its run), gap, svc, size } }                                  an in-line symbol on a run
 * (arcs and joints of a double-line run and flow arrows are not read: the run is rebuilt from its straight edges.)
 * Valve symbols BimCraft has a kind for (SYM_VALVE: radiator valves TRV and lockshield, the other pipe valves, the strainer, volume and
 * fire dampers) become in-line components of their run, where they are drawn; one that does not fit there is slid along the pipe to
 * the nearest place that does. A run a symbol cut in two is joined again first.
 * `entitiesFromModel(model)` makes that list from a DXF read by dxf-model.js (the add-on's record is the xdata of the object under
 * the application name MEPDRAFT: its 1000 strings joined are the record's JSON; also read when it already sits as `e.mep` or as
 * `e.xd.mepdraft = { data }`), `entitiesFromJson(text)` from a JSON list of the form above ({ entities: [...] } or a bare list).
 * Checked against a DXF written by the add-on (tools/bimcraft-test/browser-mep-from-cad.mjs); format note docs/apps/mepdraft-format.md.
 *
 *   planFrom2d(entities, { unitsMm = 1, zDuct = 2700, zPipe = 300, zEquip = {} }) → { equipment: [spec], runs: [spec], skipped: [{ what, why, n }], summary }
 *     equipment spec = placeEquipment's, plus `tag2d`, `eq2d`; run spec = placeRun's (without `storey`), `joined` = [bool, bool]
 *     z: the record's own `z` (mm) when it has one, else zDuct / zPipe for runs and each kind's usual height for equipment
 *     (wall-hung boiler 1200, radiator 150, manifold 1200 here, ceiling terminals 2700, grille / register 2100, fan coil 2400).
 *   readBuilt(w, storeyGuid) → what earlier builds placed on the level (`.runs`: every run of it; `.here`: every piece of equipment
 *     in the model) · matchBuilt(plan, built, drawingName,
 *     update?) → the plan with each piece 'new', 'changed', 'same' or 'held' against it, and `changes` = { place, update, same, held,
 *     gone, loose, known, others }. A 'changed' piece carries `change`: only what the drawing says otherwise than when the piece was
 *     last built from it, so a value set in the model, and one that comes from a default (the dialog's heights, a pipe's material and
 *     class), is never written over. 'held' where the change does not fit what is set on the piece in the model (a size, a shape, a rise
 *     or a drop, another kind of equipment, valves), and, marked `cut`, where the model has since cut a run (a pump, a reducer), joined it
 *     to another part, carried it on or given it corners: no piece of it, nor equipment it is on, is moved or written, and no new run
 *     is placed to that equipment or over a run no build noted. loose: runs joined
 *     to one the drawing routes elsewhere that would no longer be. known: most of what matches is as the drawing had it, so it is the
 *     same drawing and not only one of the same name; `update` true / false says that it is (or is not) whatever `known` is
 *   buildFrom2d(plan, storeyGuid, drawingName) → op   in ONE undo step: new pieces placed, changed ones updated in place (same
 *     GlobalId), the rest left as they are; no piece is removed, and a run keeps the valves set on it in the model and a name given to it
 *     there. The op's result carries `left`, the runs it did leave unconnected
 *   MAP_EQ · SERVICE_SYSTEM
 */
import './hvac.js';   // registers fan coil and the chillers; equip-more.js (radiators, wall-hung boiler, manifold) comes with mep-ui.js, imported here too
import './equip-more.js';
import { EQUIPMENT, equipmentDefaults, buildEquipment, portsAt, placeEquipment, changeEquipment, readEquipment, unsetRows } from './equipment.js';
import { runDefaults, planLayout, placeRun, changeRun, readRuns, runVertices, sectionOf, systemLabel, runWordKey, DUCT_SYSTEMS, PIPE_SYSTEMS } from '../mep-model.js';
import { t as tr } from '../i18n.js';
import { op } from '../model-ops.js';
import { ModelWriter } from '../model-write.js';
import { PSETS } from '../ifc-place.js';
import { sizesFor, pipeSize } from './pipes.js';
import { inlineLength } from './inline.js';
import { unitFrame } from './place-inline.js';
import { mergeJournals } from '../model-ui.js';

const IN = 25.4, R2D = 180 / Math.PI;

/** CadCraft's service tags (lib/mep2d/services.js) → BimCraft systems. Refrigerant has no one system (liquid or gas line), so it is skipped. */
export const SERVICE_SYSTEM = { HF: 'hhw', HR: 'hhw', CHF: 'chw', CHR: 'chw', DCW: 'cw', DHW: 'hw', DHC: 'hwr', W: 'san', S: 'san', G: 'gas', F: 'fire', CD: 'cond', SA: 'supply', RA: 'return', EA: 'exhaust' };
/** Height of the underside above the floor when the record has no z (CadCraft's equipMount, lib/mep2d/equipment.js). */
const MOUNT = { boiler_wall: 1200, radiator: 150, manifold: 1200, diffuser: 2700, diffuser_round: 2700, linear: 2700, register: 2100, grille: 2100, fancoil: 2400 };

/** CadCraft's in-line symbol keys (lib/mep2d/symbols.js) → BimCraft's in-line components (mep/inline.js). The others are left out. */
export const SYM_VALVE = { trv: 'trv', lockshield: 'lockshield', gate: 'gate', ball: 'ball', globe: 'globe', butterfly: 'butterfly', check: 'check', balancing: 'balancing', control: 'control', strainer: 'strainer', damper: 'damper-volume', firedamper: 'damper-fire' };
/**
 * The 2D key → BimCraft kind, its values from the 2D sizes (a, b in mm), where the 3D origin sits against the 2D insert point, and the
 * 2D port names → BimCraft port names. `at` = [local x, local y] of the 3D origin in the 2D symbol's frame; `turn` = extra degrees.
 */
export const MAP_EQ = {
  radiator: { kind: 'radiator', values: (a, b) => ({ length: a, depth: b }), ports: { flow: 'flow', return: 'return' }, half: (a, b) => [a / 2, 0, b] },
  boiler: { kind: 'boiler', values: (a, b) => ({ length: a, width: b }), ports: { flow: 'supply', return: 'return' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  // the wall is the top (+y) edge of the 2D outline: the 3D back (y = 0) goes there, so the body turns 180 degrees
  boiler_wall: { kind: 'boiler_wall', values: (a, b) => ({ width: a, depth: b }), at: (a, b) => [0, b / 2], turn: 180, ports: { flow: 'flow', return: 'return', gas: 'gas', cold: 'dhw-cold', hot: 'dhw-hot' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  manifold: { kind: 'manifold', values: (n) => ({ outlets: String(Math.max(2, Math.min(12, Math.round(n)))), pitch: 100 }), at: () => [0, -100 + 0], ports: 'manifold', half: (n) => [(n * 100 + 140) / 2, -80, 60] },
  fancoil: { kind: 'fancoil', values: (a, b) => ({ length: a, width: b }), ports: { flow: 'coil-in', return: 'coil-out', air: 'supply' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  // i18n-ignore: 2D add-on port names, matched against the drawn file's text
  ahu: { kind: 'ahu', values: (a, b) => ({ length: a, width: b }), ports: { 'air in': 'return', 'air out': 'supply', 'coil flow': 'coil-in', 'coil return': 'coil-out' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  chiller: { kind: 'chiller-air', values: (a, b) => ({ length: a, width: b }), ports: { flow: 'chw-out', return: 'chw-in' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  tank: { kind: 'tank', values: (a) => ({ diameter: a }), ports: { a: 'inlet', b: 'outlet', c: 'inlet', d: 'outlet' }, half: (a) => [a / 2, -a / 2, a / 2] },
  diffuser: { kind: 'diffuser', values: (a) => ({ face: a, neck: Math.max(100, Math.min(Math.round(a * 0.45), a - 60)) }), ports: { neck: 'neck', side: 'neck' }, half: (a) => [a / 2, -a / 2, a / 2] },
  diffuser_round: { kind: 'diffuser_round', values: (a) => ({ diameter: a, neck: Math.max(100, Math.min(Math.round(a * 0.6), a - 60)) }), ports: { neck: 'neck', side: 'neck' }, half: (a) => [a / 2, -a / 2, a / 2] },
  linear: { kind: 'grille', values: (a, b) => ({ faceW: a, faceH: b, neckW: Math.max(50, a - 100), neckH: Math.max(50, b - 40) }), ports: { neck: 'neck', side: 'neck' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  grille: { kind: 'grille', values: (a, b) => ({ faceW: a, faceH: b, neckW: Math.max(50, a - 100), neckH: Math.max(50, b - 100) }), ports: { neck: 'neck', side: 'neck' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
  register: { kind: 'grille', values: (a, b) => ({ faceW: a, faceH: b, neckW: Math.max(50, a - 100), neckH: Math.max(50, b - 100) }), ports: { neck: 'neck', side: 'neck' }, half: (a, b) => [a / 2, -b / 2, b / 2] },
};
// the 2D manifold's port names: 'flow in', 'return out', 'flow 3', 'return 3'
// i18n-ignore: 2D add-on port names, matched against the drawn file's text
const manifoldPort = (n) => { const s = String(n); if (s === 'flow in') return 'main-flow'; if (s === 'return out') return 'main-return'; const m = /^(flow|return) (\d+)$/.exec(s); return m ? m[1] + '-' + m[2] : null; };
const portName = (map, n) => (map.ports === 'manifold' ? manifoldPort(n) : map.ports[n] ?? null);

// ---- reading a file ----
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
/** The add-on's record on a DXF object: xdata under MEPDRAFT (strings joined = JSON), `xd.mepdraft.data`, or `mep` itself. */
export function recordOf(e) {
  if (e.mep && typeof e.mep === 'object') return e.mep;
  const app = (o) => (o && typeof o === 'object' ? Object.entries(o).find(([k]) => /^(cc_)?mepdraft$/i.test(k)) : null);
  const xd = app(e.xd);
  if (xd && xd[1] && typeof xd[1] === 'object' && !Array.isArray(xd[1])) return xd[1].data && typeof xd[1].data === 'object' ? xd[1].data : null;
  const items = Array.isArray(xd?.[1]) ? xd[1] : app(e.xdata)?.[1];
  if (!Array.isArray(items)) return null;
  // what CadCraft writes: application CC_MEPDRAFT = 1000 "CCDATA", 1070 kind, 1070 data version, then the record's JSON as 1000 strings (cut at 250 characters)
  const text = items.filter(([c, v]) => c === 1000 && v !== 'CCDATA').map(([, v]) => String(v)).join('');
  try { const d = JSON.parse(text); return d && typeof d === 'object' && typeof d.role === 'string' ? d : null; } catch (x) { return null; }
}
/** A DXF model (dxf-model.js readDxfModel) → the normalised list; `unitsMm` from $INSUNITS. */
export function entitiesFromModel(model) {
  const ms = (model.blocks || []).find((b) => b.name === '*Model_Space');
  const out = [];
  for (const e of ms?.entities || []) {
    const mep = recordOf(e);
    if (!mep) continue;
    // the object's handle, only when the file gives one (DXF R12 has none; dxf-model.js then numbers them in reading order)
    const handle = /^[0-9A-F]+$/.test(e.handle || '') ? e.handle : '';
    if (e.type === 'LINE') out.push({ type: 'line', x1: e.start.x, y1: e.start.y, x2: e.end.x, y2: e.end.y, mep });
    else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE_2D' || e.type === 'POLYLINE_3D') out.push({ type: 'poly', pts: (e.vertices || []).map((v) => ({ x: v.x ?? 0, y: v.y ?? 0, b: v.bulge || 0 })), mep });
    else if (e.type === 'INSERT') out.push({ type: 'insert', x: e.insert.x, y: e.insert.y, rot: e.rotation || 0, ...(handle ? { handle } : {}), mep });
  }
  return out;
}
export const unitsMmOf = (model) => ({ 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[model?.header?.INSUNITS | 0] ?? 1);
export function entitiesFromJson(text) {
  let v;
  try { v = JSON.parse(String(text || '')); } catch (e) { return null; }
  const list = Array.isArray(v) ? v : Array.isArray(v?.entities) ? v.entities : null;
  if (!list) return null;
  return list.filter((e) => e && typeof e === 'object').map((e) => ({ ...e, mep: recordOf(e) })).filter((e) => e.mep);
}

// ---- geometry ----
const ptsOf = (pts) => (pts || []).map((q) => (Array.isArray(q) ? [num(q[0]), num(q[1])] : [num(q?.x), num(q?.y)]));
const dedupe = (p) => p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 1e-6);
/** Drop vertices that lie on the line between their neighbours (a flexible duct's sampled path, a double run's tangent joins). */
function simplify(p, tol = 0.5) {
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const a = out[out.length - 1], b = p[i], c = p[i + 1];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    if (Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L > tol) out.push(b);
  }
  out.push(p[p.length - 1]);
  return out;
}
/** The centre line of a double-line run from its straight edges on the +1 side, in drawing order (the engine writes them along the run). */
function centreFromEdges(lines, w) {
  const segs = lines.map((l) => {
    const dx = l.x2 - l.x1, dy = l.y2 - l.y1, L = Math.hypot(dx, dy);
    if (!(L > 1e-9)) return null;
    const d = [dx / L, dy / L], n = [-d[1], d[0]];   // the edge was drawn at +w along the left normal: the centre is w to its right
    return { a: [l.x1 - n[0] * w, l.y1 - n[1] * w], b: [l.x2 - n[0] * w, l.y2 - n[1] * w], d };
  }).filter(Boolean);
  if (!segs.length) return null;
  const pts = [segs[0].a];
  for (let i = 0; i + 1 < segs.length; i++) {
    const s = segs[i], t = segs[i + 1], den = s.d[0] * t.d[1] - s.d[1] * t.d[0];
    if (Math.abs(den) < 1e-9) { pts.push(s.b, t.a); continue; }   // straight on, or doubled back: both ends stay
    const k = ((t.a[0] - s.a[0]) * t.d[1] - (t.a[1] - s.a[1]) * t.d[0]) / den;
    pts.push([s.a[0] + s.d[0] * k, s.a[1] + s.d[1] * k]);
  }
  pts.push(segs[segs.length - 1].b);
  return pts;
}

/** The pieces of one run's centre line (cut apart by symbols) joined end to end; a piece farther than `gap` from the rest is left out. */
function joinPieces(pieces, gap) {
  let line = pieces[0];
  const rest = pieces.slice(1), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  while (rest.length) {
    let best = null;
    rest.forEach((q, i) => {
      for (const [dist, join] of [[d(line[line.length - 1], q[0]), () => [...line, ...q]], [d(line[line.length - 1], q[q.length - 1]), () => [...line, ...q.slice().reverse()]], [d(line[0], q[q.length - 1]), () => [...q, ...line]], [d(line[0], q[0]), () => [...q.slice().reverse(), ...line]]]) {
        if (dist <= gap && (!best || dist < best.dist)) best = { dist, join, i };
      }
    });
    if (!best) break;
    line = best.join();
    rest.splice(best.i, 1);
  }
  return line;
}
/** A double-line run's edges in drawing order again (a cut adds its two halves at the end of the drawing). Directions are kept. */
function inOrder(lines) {
  const d = (a, b) => Math.hypot(a.x2 - b.x1, a.y2 - b.y1);
  const rest = lines.slice();
  const lead = (l) => Math.min(...lines.filter((o) => o !== l).map((o) => d(o, l)), Infinity);   // how near another edge ends to this one's start
  rest.sort((a, b) => lead(b) - lead(a));
  const out = [rest.shift()];
  while (rest.length) { const last = out[out.length - 1]; let j = 0; for (let i = 1; i < rest.length; i++) if (d(last, rest[i]) < d(last, rest[j])) j = i; out.push(...rest.splice(j, 1)); }
  return out;
}
/** Distance along a run (mm) of the point of its non-upright legs nearest a plan point, or null. */
function alongRun(points, at) {
  let best = null, s = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, L = Math.hypot(dx, dy, b[2] - a[2]);
    if (L2 > 1) {
      const t = Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / L2)), off = Math.hypot(a[0] + dx * t - at[0], a[1] + dy * t - at[1]);
      if (!best || off < best.off) best = { off, s: s + t * L };
    }
    s += L;
  }
  return best ? best.s : null;
}
/**
 * The ways a run can go at height z along its drawn path (plan mm) to the ports it joins: with a jog to each port, else ending on a
 * port right under / over it (a ceiling diffuser) instead of a short vertical jog, else as drawn. → [jog, snap, plain] point lists.
 */
function routesOf(path, z, portAt) {
  const plain = path.map((q) => [q[0], q[1], z]);
  const jog = [...(portAt[0] ? [portAt[0].slice()] : []), ...plain, ...(portAt[1] ? [portAt[1].slice()] : [])]
    .filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1], q[2] - all[i - 1][2]) > 2);
  const snap = plain.map((q, i) => { const at = i === 0 ? portAt[0] : i === plain.length - 1 ? portAt[1] : null; return at && Math.hypot(q[0] - at[0], q[1] - at[1]) < 5 ? at.slice() : q; });
  return [jog, snap, plain];
}
/** Valves of one run must not lie in one another. */
const apart = (valves, run) => valves.every((v, i) => !i || v.s - valves[i - 1].s >= (inlineLength(v.kind, sectionOf(run)) + inlineLength(valves[i - 1].kind, sectionOf(run))) / 2);
/** A run lays out on its own, with its valves: true, or why not. */
const okAlone = (r) => { try { planLayout([{ ...r, guid: 'x', valves: r.valves || [] }]); return true; } catch (e) { return e.key || String(e.message); } };
/** `valves` and one more, `v`, at `s0` (mm along the run) or the nearest place within 1.5 m where it fits: { valves, s }, or null. */
function seat(run, valves, v, s0) {
  for (let d = 0; d <= 1500 && s0 !== null; d += 25) {
    for (const s of d ? [s0 - d, s0 + d] : [s0]) {
      if (s <= 0) continue;
      const one = { ...v, s: Math.round(s * 1000) / 1000 }, next = [...valves, one].sort((a, b) => a.s - b.s);
      if (apart(next, run) && okAlone({ ...run, valves: next }) === true) return { valves: next, s: one.s };
    }
  }
  return null;
}

// ---- sizes ----
/** A drawing's pipe size label, written one way. */
const sizeText = (label) => String(label ?? '').trim().replace(/[”"]/g, '').replace(/\s*in\.?$/i, '').replace(/^(\d+)\s+(\d+\/\d+)$/, '$1-$2');
/** The size of a pipe material and class that a drawing's label means, or null. */
function sizeIn(label, mat, cls) {
  const sizes = sizesFor(mat, cls), s = sizeText(label);
  if (sizes.includes(s)) return s;
  const dn = /^dn\s*(\d+)$/i.exec(s);
  if (dn) { const hit = sizes.find((x) => pipeSize(mat, cls, x)?.dn === Number(dn[1])); if (hit) return hit; }
  const od = /^(?:ø|Ø|od)\s*(\d+(?:\.\d+)?)\s*(?:mm)?$/i.exec(s) || /^(\d+(?:\.\d+)?)\s*mm$/i.exec(s);
  if (od && sizes.length) {
    const want = Number(od[1]);
    const best = sizes.reduce((b, x) => (Math.abs((pipeSize(mat, cls, x)?.od || 0) * IN - want) < Math.abs((pipeSize(mat, cls, b)?.od || 0) * IN - want) ? x : b), sizes[0]);
    if (Math.abs((pipeSize(mat, cls, best)?.od || 0) * IN - want) <= 3) return best;
  }
  return null;
}
function pipeSizeFor(label, system) {
  const d = runDefaults('pipe', system);
  return { ...d, size: sizeIn(label, d.mat, d.cls) };
}
function ductSizeFor(rec) {
  const s = String(rec.size ?? '').trim().replace(/\s*(mm|in|")$/i, '');
  const rect = /^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)$/i.exec(s);
  const round = /^(?:ø|Ø|d|dia\.?)?\s*(\d+(?:\.\d+)?)$/i.exec(s);
  const kind = rec.kind || (rec.mode === 'flex' ? 'flex' : rect ? 'rect' : 'round');
  if (kind === 'rect') return rect ? { shape: 'rect', flex: false, w: Number(rect[1]), h: Number(rect[2]) } : null;
  const d = round ? Number(round[1]) : rect ? null : null;
  return d ? { shape: 'round', flex: kind === 'flex', w: d, h: d } : null;
}

// ---- the plan ----
const ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** A fresh IFC GlobalId (22 characters). */
export function ifcGuid() {
  const b = new Uint8Array(16);
  (globalThis.crypto || { getRandomValues: (a) => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  let s = '';
  for (let i = 0; i < 22; i++) { s = ALPHA[Number(n & 63n)] + s; n >>= 6n; }
  return (Number(ALPHA.indexOf(s[0])) > 3 ? ALPHA[ALPHA.indexOf(s[0]) & 3] : s[0]) + s.slice(1);
}

export function planFrom2d(entities, o = {}) {
  const k = num(o.unitsMm, 1) || 1, zDuct = num(o.zDuct, 2700), zPipe = num(o.zPipe, 300), zEquip = o.zEquip || {};
  const skipped = new Map();
  const skip = (what, why) => { const key = what + '|' + why; if (!skipped.has(key)) skipped.set(key, { what, why, n: 0 }); skipped.get(key).n++; };
  const equipment = [], byUid = new Map(), runsIn = new Map(), symsIn = new Map();
  for (const e of entities || []) {
    const m = e.mep;
    if (!m) continue;
    if (m.role === 'equip') {
      const map = MAP_EQ[m.eq];
      if (!map) { skip(String(m.eq || '?'), 'mep.f2d.why.nokind'); continue; }
      const a = num(m.p?.a ?? m.params?.length ?? m.params?.width ?? m.params?.outlets ?? m.params?.diameter), b = num(m.p?.b ?? m.params?.depth ?? m.params?.width);
      let values;
      try { values = map.values(a, b); } catch (x) { skip(m.eq, 'mep.f2d.why.size'); continue; }
      const rot = num(e.rot), c = Math.cos(rot), s = Math.sin(rot);
      const at = map.at ? map.at(a, b) : [0, 0];
      const x = num(e.x) * k + (at[0] * c - at[1] * s), y = num(e.y) * k + (at[0] * s + at[1] * c);
      const spec = { at2d: [num(e.x) * k, num(e.y) * k], zOwn: Number.isFinite(Number(m.z)) && m.z !== '' && m.z !== null ? Number(m.z) : null, kind: map.kind, values: { ...equipmentDefaults(map.kind), ...values }, x, y, rot: rot * R2D + (map.turn || 0), z: Number.isFinite(Number(m.z)) && m.z !== '' && m.z !== null ? Number(m.z) : (zEquip[m.eq] ?? EQUIPMENT[map.kind].z ?? MOUNT[m.eq] ?? 0), tag: String(m.tag || '').slice(0, 40), ...(String(m.ref ?? '').trim() ? { ref: String(m.ref).trim() } : {}), guid: ifcGuid(), drawn: values, ...(e.handle ? { handle: String(e.handle) } : {}), ...(m.uid ?? m.id ?? m.u ? { uid: String(m.uid ?? m.id ?? m.u) } : {}), eq2d: m.eq, map, c2d: [num(e.x) * k, num(e.y) * k], rot2d: rot, ab: [a, b] };
      if (!(spec.kind in EQUIPMENT)) { skip(m.eq, 'mep.f2d.why.nokind'); continue; }
      try { spec.ports = portsAt(spec); } catch (x) { skip(m.eq, 'mep.f2d.why.size'); continue; }
      equipment.push(spec);
      for (const key of [m.uid, m.id, m.u, e.id, e.key, e.handle]) if (key !== undefined && key !== null && key !== '') byUid.set(String(key), [...(byUid.get(String(key)) || []), spec]);
    } else if (m.role === 'cl' || m.role === 'edge') {
      const id = String(m.r ?? '');
      if (!runsIn.has(id)) runsIn.set(id, { rec: m, cls: [], edges: [] });
      const g = runsIn.get(id);
      if (m.role === 'cl') g.cls.push(e); else if (e.type === 'line' && m.o > 0) g.edges.push(e);
    } else if (m.role === 'sym') {
      const kind = SYM_VALVE[m.sym], id = String(m.r ?? '');
      if (!kind) { skip(String(m.sym || 'symbol'), 'mep.f2d.why.sym'); continue; }
      if (!id) { skip(m.sym, 'mep.f2d.why.symfree'); continue; }
      if (!symsIn.has(id)) symsIn.set(id, []);
      symsIn.get(id).push({ sym: m.sym, kind, at: [num(e.x) * k, num(e.y) * k], gap: num(m.gap) });
    }
    // elbows, joints, run ends, flow arrows, tags: part of how a run is drawn, not read
  }

  // 2D footprint test: is a point (mm, drawing) on or beside this piece of equipment?
  const near = (q, eq) => {
    const dx = q[0] - eq.c2d[0], dy = q[1] - eq.c2d[1], c = Math.cos(-eq.rot2d), s = Math.sin(-eq.rot2d), lx = dx * c - dy * s, ly = dx * s + dy * c;
    const [hx, y0, y1] = eq.map.half(eq.ab[0], eq.ab[1]);
    return Math.abs(lx) <= hx + 130 && ly >= Math.min(y0, y1) - 130 && ly <= Math.max(y0, y1) + 130;
  };
  const taken = new Set();
  const runs = [];
  for (const [id, g] of runsIn) {
    const m = g.rec, isDuct = m.k === 'duct', label = isDuct ? 'duct' : 'pipe';
    let p2 = null;
    const syms = symsIn.get(id) || [];
    const pieces = g.cls.map((c) => (c.type === 'poly' ? ptsOf(c.pts) : [[num(c.x1), num(c.y1)], [num(c.x2), num(c.y2)]])).filter((q) => q.length >= 2);
    if (pieces.length) p2 = joinPieces(pieces, syms.length ? Math.max(...syms.map((s) => s.gap)) * 1.5 + 2 : 2);
    else if (g.edges.length) p2 = centreFromEdges(syms.length ? inOrder(g.edges) : g.edges, num(m.w) * 1);
    p2 = p2 ? dedupe(p2) : null;
    if (!p2 || p2.length < 2) { skip(label + ' ' + (m.svc || ''), 'mep.f2d.why.geometry'); continue; }
    p2 = simplify(p2).map((q) => [q[0] * k, q[1] * k]);
    const system = SERVICE_SYSTEM[String(m.svc || '').toUpperCase()];
    if (!system || (isDuct ? !DUCT_SYSTEMS[system] : !PIPE_SYSTEMS[system])) { skip(label + ' ' + (m.svc || '?'), 'mep.f2d.why.service'); continue; }
    const zOwn = Number.isFinite(Number(m.z)) && m.z !== '' && m.z !== null ? Number(m.z) : null, z = zOwn ?? (isDuct ? zDuct : zPipe);
    const spec = { kind: isDuct ? 'duct' : 'pipe', system, points: p2.map((q) => [q[0], q[1], z]), ends: [null, null], joined: [false, false], r2d: id, syms, drawn: { path: p2, z: zOwn, planZ: z, size: isDuct ? '' : sizeText(m.size) } };
    // MW.1587: HF / CHF is the flow pipe, HR / CHR the return (the systems stay hhw and chw)
    if (!isDuct && (system === 'hhw' || system === 'chw')) { const svc = String(m.svc || '').toUpperCase(); spec.leg = svc === 'HR' || svc === 'CHR' ? 'return' : 'flow'; }
    if (isDuct) {
      const ds = ductSizeFor(m);
      if (!ds || ds.w < 50 || ds.h < 50) { skip('duct ' + (m.size || ''), 'mep.f2d.why.size'); continue; }
      Object.assign(spec, ds, { flow: 0 });
    } else {
      const d = pipeSizeFor(m.size, system);
      if (!d.size) { skip('pipe ' + (m.size || ''), 'mep.f2d.why.size'); continue; }
      Object.assign(spec, { mat: d.mat, cls: d.cls, size: d.size, slope: d.slope || 0 });
    }
    // joined to the equipment port it ended on: the port the record names, else the nearest free one of the right kind within the piece
    for (const e of [0, 1]) {
      const rec = Array.isArray(m.ends) ? m.ends[e] : null, P = e === 0 ? p2[0] : p2[p2.length - 1];
      // an object copied in the drawing takes its original's id: the end is on the one it stands at
      const off = (x) => Math.hypot(x.at2d[0] - P[0], x.at2d[1] - P[1]);
      let eq = rec?.eq !== undefined && rec?.eq !== null ? [...(byUid.get(String(rec.eq)) || [])].sort((a, b) => off(a) - off(b))[0] : null, port = null;
      if (eq && rec.port) { const nm = portName(eq.map, rec.port); port = eq.ports.find((q) => q.name === nm) || null; }
      if (!port) {
        if (!eq || !port) eq = equipment.find((x) => near(P, x) && x.ports.some((q) => q.kind === spec.kind && !taken.has(x.guid + '#' + q.name))) || null;
        if (eq) {
          const prefer = (q) => (q.system === system ? 0 : 1);
          const cand = eq.ports.filter((q) => q.kind === spec.kind && !taken.has(eq.guid + '#' + q.name)).sort((a, b) => prefer(a) - prefer(b) || Math.hypot(a.at[0] - P[0], a.at[1] - P[1]) - Math.hypot(b.at[0] - P[0], b.at[1] - P[1]));
          port = cand[0] || null;
        }
      }
      if (eq && port && port.kind === spec.kind) { spec.ends[e] = { eq: eq.guid, port: port.name }; spec.joined[e] = true; taken.add(eq.guid + '#' + port.name); spec.portAt ??= []; spec.portAt[e] = port.at.slice(); }
    }
    Object.assign(spec.drawn, { ends: spec.ends.slice(), portAt: [spec.portAt?.[0] || null, spec.portAt?.[1] || null] });
    runs.push(spec);
  }
  // each run, with the jog to its ports, must lay out: else the jog goes and the run stays where it was drawn (not joined)
  const final = [];
  for (const r of runs) {
    const [jog, snap, plain] = routesOf(r.drawn.path, r.points[0][2], r.drawn.portAt).map((points) => ({ ...r, points }));
    let use = null, why = null;
    if (jog.points.length >= 2 && okAlone(jog) === true) use = jog;
    else if (okAlone(snap) === true) use = snap;
    else if (okAlone(plain) === true) { why = 'jog'; use = { ...plain, ends: [null, null], joined: [false, false] }; }
    if (!use) { skip((r.kind === 'duct' ? 'duct ' : 'pipe ') + r.system, 'mep.f2d.why.layout'); continue; }
    if (why) skip((r.kind === 'duct' ? 'duct ' : 'pipe ') + r.system, 'mep.f2d.why.notjoined');
    delete use.portAt;
    // the run's valves, each where its symbol was drawn, else the nearest place along the pipe where it fits
    use = { ...use, valves: [] };
    for (const v of use.syms) {
      const got = seat(use, use.valves, { kind: v.kind, at: v.at }, alongRun(use.points, v.at));
      if (got) use.valves = got.valves; else skip(v.sym, 'mep.f2d.why.valvefit');
    }
    final.push(use);
  }
  for (const [id, list] of symsIn) if (!final.some((r) => r.r2d === id)) for (const v of list) skip(v.sym, 'mep.f2d.why.valvefit');
  // all together: a run that makes the whole fail goes (one at a time, at most the number of runs)
  let all = final.slice();
  for (let i = 0; i < final.length && all.length; i++) {
    try { planLayout(all.map((r) => ({ ...r, guid: r.r2d }))); break; } catch (e) {
      const bad = e.detail?.run ? all.find((r) => r.r2d === e.detail.run) : null;
      if (bad && bad.valves.length) { for (const v of bad.valves) skip(v.kind, 'mep.f2d.why.valvefit'); bad.valves = []; i--; continue; }   // its valves go before the run does
      if (!bad) { skip('runs', 'mep.f2d.why.layout'); all = []; break; }
      all = all.filter((r) => r !== bad); skip((bad.kind === 'duct' ? 'duct ' : 'pipe ') + bad.system, 'mep.f2d.why.layout');
    }
  }
  // a terminal's round neck takes the size of the duct run that ends on it (the diffuser's neck follows the drawing's duct)
  for (const e of equipment) {
    if (e.kind !== 'diffuser_round' && e.kind !== 'diffuser') continue;
    const r = all.find((x) => x.kind === 'duct' && x.shape === 'round' && x.ends.some((en) => en && en.eq === e.guid && en.port === 'neck'));
    const lim = e.kind === 'diffuser' ? e.values.face : e.values.diameter;
    if (r && r.w + 50 <= lim) { e.values = { ...e.values, neck: r.w }; e.drawn = { ...e.drawn, neck: r.w }; }
  }
  const joined = all.reduce((n, r) => n + r.joined.filter(Boolean).length, 0);
  return {
    equipment: equipment.map(({ map, c2d, rot2d, ab, ports, ...s }) => s), skipped: [...skipped.values()],
    // symAt: where each valve's symbol stands in the drawing, so that the next build knows it again
    runs: all.map(({ r2d, syms, joined: j, valves, drawn, ...s }) => ({ ...s, valves: valves.map(({ at, ...v }) => v), symAt: valves.map((v) => v.at), drawn: { ...drawn, symbols: syms.map((x) => ({ kind: x.kind, at: x.at, fitted: valves.some((v) => v.at === x.at) })) }, ...(r2d ? { run: r2d } : {}), joined: j })),
    summary: { equipment: equipment.length, runs: all.length, joined, valves: all.reduce((n, r) => n + r.valves.length, 0), flex: all.filter((r) => r.flex).length, pipes: all.filter((r) => r.kind === 'pipe').length, ducts: all.filter((r) => r.kind === 'duct').length, skipped: [...skipped.values()].reduce((n, x) => n + x.n, 0) },
  };
}

// ---- building again from the same drawing ----
/** What a build notes on each piece, so that the next one from the same drawing changes only what the drawing changed. */
export const FROM_PSET = 'CadCraft_FromDrawing';
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
const at1 = (q) => (q ? q.map(r1) : null);
const differ = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
/**
 * What the drawing says of a piece, value by value: next time, only a value it says otherwise is written over the model's. A default is
 * not something the drawing says (no height of its own: z null; a pipe's material and class: not here at all).
 */
const saysEquipment = (e) => ({ kind: e.kind, at: at1(e.at2d), off: [r1(e.x - e.at2d[0]), r1(e.y - e.at2d[1])], rot: r1(((e.rot % 360) + 360) % 360) % 360, z: e.zOwn === null ? null : r1(e.zOwn),
  values: Object.fromEntries(Object.entries(e.drawn || e.values).map(([k, v]) => [k, typeof v === 'number' ? r1(v) : v])), tag: e.tag || '', ref: e.ref || '' });
const saysRun = (r, keyOf) => ({ system: r.system, leg: r.leg || '', size: r.drawn.size, shape: r.shape || '', w: r1(r.w), h: r1(r.h), flex: !!r.flex, path: r.drawn.path.map(at1), z: r.drawn.z === null ? null : r1(r.drawn.z),
  ends: r.drawn.ends.map((en) => (en ? [keyOf.get(en.eq) || '', en.port] : null)), ports: r.drawn.portAt.map(at1),
  valves: r.drawn.symbols.map((v) => [v.kind, r1(v.at[0]), r1(v.at[1])]).sort((a, b) => a[1] - b[1] || a[2] - b[2] || (a[0] < b[0] ? -1 : 1)) });
/** A noted `Says` (untrusted JSON) with these lists, or null: then nothing is known to have changed, and nothing is written over. */
function notedSays(text, lists) {
  let v;
  try { v = JSON.parse(String(text || '')); } catch (e) { return null; }
  return v && lists.every((k) => Array.isArray(v[k])) ? v : null;
}

const MAKER_PSET = 'Pset_ManufacturerTypeInformation';
/** The runs of one level. */
const levelRuns = (w, storeyGuid) => { const level = w.byGuid(storeyGuid); return readRuns(w).filter((x) => x.storey === level); };
/** A run's noted valves: [kind, s in the model (-1: not there), the symbol's x, y]; untrusted JSON, checked. */
function notedValves(text) {
  let v;
  try { v = JSON.parse(String(text || '')); } catch (e) { return []; }
  return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && x.slice(1, 4).every(Number.isFinite)) : [];
}

/** The equipment each end of a run was joined to by the last build (GlobalIds; untrusted JSON). */
const notedJoined = (text) => { try { const v = JSON.parse(String(text || '')); return Array.isArray(v) ? v : []; } catch (e) { return []; } };

/**
 * The pieces on a level that an earlier build from a drawing placed; `.runs` = every run of the level, those drawn in the model too,
 * `.here` = the GlobalIds of all the model's equipment. `drawn`: the kind the drawing had, which the model's may no longer be.
 */
export function readBuilt(w, storeyGuid) {
  const level = w.byGuid(storeyGuid), runs = levelRuns(w, storeyGuid), equipment = readEquipment(w);
  const read = (list, what) => list.flatMap((x) => {
    const p = w.readPset(x.id, FROM_PSET);
    return p ? [{ what, guid: x.guid, kind: x.kind, drawing: String(p.Drawing || ''), source: String(p.Source || ''), handle: String(p.Handle || ''), uid: String(p.Uid || ''), run: String(p.Run || ''), says: String(p.Says || ''), valves: notedValves(p.Valves), ...(what === 'equipment' ? { ref: String(w.readPset(x.id, MAKER_PSET)?.ModelReference || ''), drawn: notedSays(p.Says, ['at'])?.kind || x.kind } : { joined: notedJoined(p.Joined) }), now: x }] : [];
  });
  return Object.assign([...read(equipment.filter((x) => x.storey === level), 'equipment'), ...read(runs, 'run')], { runs, eqs: equipment, here: new Set(equipment.map((x) => x.guid)) });
}

/**
 * The plan set against the pieces of one earlier build (`mine`): each piece gets `state` 'new', 'changed' or 'same', and a matched one
 * takes the built piece's GlobalId. Equipment is known by its record's id where only one piece has it, else by its object's DXF handle
 * (a copy takes its original's id, not its handle); a run by its run number. Also how much of what matched is as it was, and how far
 * off it is.
 */
function against(plan, mine, source) {
  const used = new Set(), found = new Map();
  let same = 0, off = 0;
  const tally = (b, says, x, y) => { if (b.says === says) same++; off += Math.hypot(x, y) || 0; };
  const equipment = plan.equipment.map((e) => ({ ...e }));
  const find = (what, kind, test) => mine.find((b) => !used.has(b) && b.what === what && (b.drawn ?? b.kind) === kind && test(b));
  const take = (e, b) => { if (b) { used.add(b); found.set(e, b); } };
  const once = (list, uid) => list.filter((o) => o.uid === uid).length === 1;
  for (const e of equipment) if (e.uid && once(equipment, e.uid) && once(mine, e.uid)) take(e, find('equipment', e.kind, (b) => b.uid === e.uid));
  for (const e of equipment) if (!found.has(e) && e.handle) take(e, find('equipment', e.kind, (b) => b.handle === e.handle));
  const keyOf = new Map(), guidOf = new Map(), fresh = new Set();
  for (const e of equipment) {
    const b = found.get(e), key = e.uid && once(equipment, e.uid) ? e.uid : e.handle || '';
    if (b) { guidOf.set(e.guid, b.guid); e.guid = b.guid; } else fresh.add(e.guid);
    keyOf.set(e.guid, key);
    e.says = JSON.stringify(saysEquipment(e));
    e.state = !b ? 'new' : b.says === e.says ? 'same' : 'changed';
    if (b) tally(b, e.says, b.now.x - e.x, b.now.y - e.y);
    if (e.state === 'changed') e.was = b;
  }
  const mapped = (ends) => ends.map((en) => (en ? { eq: guidOf.get(en.eq) || en.eq, port: en.port } : null));
  const runs = plan.runs.map((r0) => {
    const r = { ...r0, ends: mapped(r0.ends || [null, null]), drawn: { ...r0.drawn, ends: mapped(r0.drawn.ends) } };
    r.says = JSON.stringify(saysRun(r, keyOf));
    const b = r.run ? find('run', r.kind, (x) => x.run === r.run) : null;
    if (!b) return { ...r, guid: ifcGuid(), state: 'new' };
    used.add(b);
    tally(b, r.says, b.now.points[0][0] - r.points[0][0], b.now.points[0][1] - r.points[0][1]);
    const rejoin = r.drawn.ends.map((en) => !!en && fresh.has(en.eq));   // its equipment is being placed again: join it again
    return b.says === r.says && !rejoin.some(Boolean) ? { ...r, guid: b.guid, state: 'same' } : { ...r, guid: b.guid, state: 'changed', was: b, rejoin };
  });
  return { source, mine, equipment, runs, used, same, matched: used.size, off: used.size ? off / used.size : 0 };
}

/** The point `s` mm along a line; upright legs count. */
function pointAt(line, s) {
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (s <= L || i + 2 === line.length) return a.map((v, k) => v + (b[k] - v) * (L ? s / L : 0));
    s -= L;
  }
  return line[0];
}
/** How far along a line (mm) its point nearest to `q` is. */
function nearestS(line, q) {
  let best = null, s0 = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], d = line[i + 1].map((v, k) => v - a[k]), L = Math.hypot(...d);
    const t = L ? Math.max(0, Math.min(1, d.reduce((n, v, k) => n + v * (q[k] - a[k]), 0) / (L * L))) : 0;
    const off = Math.hypot(...d.map((v, k) => a[k] + v * t - q[k]));
    if (!best || off < best.off) best = { off, s: s0 + t * L };
    s0 += L;
  }
  return best ? best.s : null;
}

/**
 * The valves and dampers of a run the drawing changed. The drawing's own follow the drawing; one added, moved, replaced or removed in
 * the model stays so, at its place. `was` = the drawing's as last noted, `now` = the run in the model, `next` = the run as it will be,
 * `drawn` = the drawing's in-line symbols, `rerouted` = it takes another route. → { valves, noted }, or null where they do not all
 * fit on it.
 */
function mergeValves(was, now, next, drawn, rerouted) {
  const from = runVertices(now), to = runVertices(next);
  const byHand = now.valves.slice();
  const old = was.map(([kind, s, x, y]) => {
    const i = byHand.findIndex((v) => v.kind === kind && Math.abs(v.s - s) < 1);
    return { kind, x, y, v: i < 0 ? null : byHand.splice(i, 1)[0] };   // no v: no longer as the drawing put it
  });
  // which of the drawing's was which: the symbol in the same place, else (the drawing moved it) another of its kind: in their order
  // along the run where as many are left on each side, else the nearest, so that one taken out does not stand for one moved
  const before = new Map(), taken = new Set();
  const gap = (o, d) => Math.hypot(o.x - d.at[0], o.y - d.at[1]);
  const pair = (d, o) => { if (o && !before.has(d) && !taken.has(o)) { before.set(d, o); taken.add(o); } };
  for (const d of drawn) pair(d, old.find((o) => !taken.has(o) && o.kind === d.kind && gap(o, d) < 1));
  for (const kind of new Set(drawn.map((d) => d.kind))) {
    const ds = drawn.filter((d) => d.kind === kind && !before.has(d)), os = old.filter((o) => o.kind === kind && !taken.has(o));
    if (ds.length === os.length) ds.forEach((d, i) => pair(d, os[i]));
    else ds.flatMap((d) => os.map((o) => [gap(o, d), d, o])).sort((a, b) => a[0] - b[0]).forEach(([, d, o]) => pair(d, o));
  }
  let valves = [];
  for (const v of byHand) {
    const got = seat(next, valves, v, nearestS(to, pointAt(from, v.s)));
    if (!got) return null;
    valves = got.valves;
  }
  const own = valves, noted = [];
  for (const d of drawn) {
    const o = before.get(d), xy = [r1(d.at[0]), r1(d.at[1])];
    // where the model has it, while the drawing moves neither it nor the run; else where its symbol is drawn
    const s0 = o?.v && !rerouted && gap(o, d) < 1 ? o.v.s : alongRun(next.points, d.at);
    // left out: one the model no longer has as the drawing put it, and a new one already put there by hand
    if (o ? !o.v : own.some((v) => v.kind === d.kind && Math.abs(v.s - s0) < inlineLength(d.kind, sectionOf(next)))) { noted.push([d.kind, -1, ...xy]); continue; }
    const got = seat(next, valves, { ...o?.v, kind: d.kind }, s0);
    if (!got) { if (!o && !d.fitted) continue; return null; }   // a symbol that never fitted is still only left out
    valves = got.valves;
    noted.push([d.kind, got.s, ...xy]);
  }
  return { valves, noted };
}

/**
 * A piece of equipment built before, against the drawing now: what to write is only what the drawing says otherwise than when it was
 * last built. → the plan's fields: state, `change` (changeEquipment's), `ref` (the product reference; '' takes it off).
 */
function equipmentUpdate(b, e) {
  const was = notedSays(b.says, ['at', 'off']), says = JSON.parse(e.says), cur = b.now, change = {};
  if (!was) return { state: 'same' };
  if (cur.kind !== e.kind) return { state: 'held' };   // replaced in the model by another kind: the drawing's values are not that kind's
  if (differ(was.at, says.at)) Object.assign(change, { x: e.x, y: e.y });   // moved in the drawing: where the drawing has it
  else if (differ(was.off, says.off) && was.off.every(Number.isFinite)) Object.assign(change, { x: cur.x + says.off[0] - was.off[0], y: cur.y + says.off[1] - was.off[1] });   // turned or resized about its insert point (a wall boiler's back stays on the wall)
  if (differ(was.rot, says.rot)) change.rot = e.rot;
  if (says.z !== null && differ(was.z, says.z)) change.z = e.z;   // a height the drawing no longer gives: the model's stays
  for (const k of ['x', 'y', 'z', 'rot']) if (k in change && r1(change[k]) === r1(cur[k])) delete change[k];
  const values = Object.fromEntries(Object.entries(e.drawn || e.values).filter(([k, v]) => differ(was.values?.[k], says.values[k]) && differ(cur.values[k], v)));
  if (Object.keys(values).length) {
    try { buildEquipment(e.kind, { ...cur.values, ...values }); } catch (x) { return { state: 'held' }; }   // does not go with what is set in the model
    change.values = values;
  }
  // a tag or a reference taken out of the drawing goes only where the model still has what the drawing gave
  if (differ(was.tag, says.tag) && (says.tag || cur.tag === was.tag) && cur.tag !== says.tag) change.tag = says.tag;
  const had = String(was.ref || '').slice(0, 255), want = says.ref.slice(0, 255);
  const ref = differ(was.ref, says.ref) && (want || b.ref === had) && b.ref !== want ? want : undefined;
  if (!Object.keys(change).length && ref === undefined) return { state: 'same', renote: true };
  return { state: 'changed', change, ref };   // ref always set: the plan's own must not be written again
}

/**
 * The height a run has in the model: that of its longest level leg; with none, that between the jogs to its ports, or of an end that
 * is on no port. A straight run from port to port has none of its own: `planZ`, the plan's.
 */
function heightOf(r, planZ) {
  let best = null;
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1], b = r.points[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (Math.abs(b[2] - a[2]) < 1 && (!best || L > best.L)) best = { L, z: a[2] };
  }
  if (best) return best.z;
  if (r.points.length > 2) return r.points[1][2];
  return !r.ends[0] ? r.points[0][2] : !r.ends[1] ? r.points[1][2] : planZ;
}
/** The route in the model has heights that a drawing in plan does not give: level legs at two heights, or an end on nothing that rises or drops. */
function stepped(run) {
  const p = run.points, flat = (i) => Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const level = p.flatMap((q, i) => (i && flat(i) > 1 && Math.abs(q[2] - p[i - 1][2]) < 1 ? [q[2]] : []));
  const rises = (k) => { const i = k ? p.length - 1 : 1; return !run.ends[k] && Math.abs(p[i][2] - p[i - 1][2]) > 2; };
  return level.some((z) => Math.abs(z - level[0]) > 2) || rises(0) || rises(1);
}
/** The run's route in the model is still the one built from what was noted (`was`, a run's `Says`). */
const asBuilt = (run, was, planZ) => routesOf(was.path, was.z ?? heightOf(run, planZ), was.ports).some((p) => p.length === run.points.length && p.every((q, i) => Math.hypot(q[0] - run.points[i][0], q[1] - run.points[i][1], q[2] - run.points[i][2]) < 1));
/** End k of a run (0: its start), and the way it points out of the run. */
function tip(run, k) {
  const v = runVertices(run), p = v[k ? v.length - 1 : 0], q = v[k ? v.length - 2 : 1] || p, d = p.map((x, i) => x - q[i]), L = Math.hypot(...d) || 1;
  return { p, d: d.map((x) => x / L) };
}
/** b carries a straight on: they meet end to end in one line, as the two sides of a reducer do. `axes` 2: in plan, at any height. */
const carriesOn = (a, b, axes = 3) => [0, 1].some((k) => [0, 1].some((j) => {
  const x = tip(a, k), y = tip(b, j);
  return Math.hypot(...x.p.slice(0, axes).map((v, i) => v - y.p[i])) < 5 && x.d.reduce((n, v, i) => n + v * y.d[i], 0) < -0.999;
}));
/** A level leg of the run lies along one of these routes, as a piece cut from it does, with the part still there or taken out. */
function liesAlong(run, routes, slope) {
  const v = runVertices(run);
  return routes.some((line) => line.some((b, i) => {
    const a = line[i - 1], L = i ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
    if (L < 1) return false;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = (q) => (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1];
    const on = (q) => Math.abs((q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]) < 5 && Math.abs(q[2] - a[2]) < 5 + (slope || 0) * L;
    return v.some((q, j) => j && on(q) && on(v[j - 1]) && Math.min(L, Math.max(s(q), s(v[j - 1]))) - Math.max(0, Math.min(s(q), s(v[j - 1]))) > 5);
  }));
}
/**
 * A built run that is no longer one run between what the drawing gives it: an in-line part or a reducer has cut it (the note stays on the
 * first piece only), a run drawn in the model carries it on, or an end is on another part. → the equipment its pieces are on; null where
 * it is whole. `r` = the run as drawn now, if it still is; `unnoted` = the level's runs no build noted; `eqs` = the model's equipment.
 */
function cutUp(b, r, unnoted, eqs) {
  const cur = b.now, was = notedSays(b.says, ['path', 'ports']);
  if (!was) return null;
  const given = new Set([...b.joined, ...(r?.drawn.ends || []).map((en) => en?.eq)]);
  const routes = routesOf(was.path, heightOf(cur, r?.drawn.planZ ?? cur.points[0][2]), was.ports);
  const part = (guid) => eqs.find((x) => x.guid === guid);
  // two pieces at the two ports of a part that sits in line, or did: a part taken out leaves both ends naming it
  const inline = (guid) => { const e = part(guid); return !e || unitFrame(e.kind, e.values).ok; };
  const through = (p, o) => p.ends.some((f) => f && !given.has(f.eq) && o.ends.some((g) => g?.eq === f.eq && g.port !== f.port) && inline(f.eq));
  const pieces = [cur];
  let rest = unnoted.filter((o) => o.kind === cur.kind), more;
  // lies on the route; or meets a piece; or, a reducer side whose height was typed since, is in line with one in plan and still on the route
  const piece = (o) => liesAlong(o, routes, cur.slope) || pieces.some((p) => carriesOn(p, o) || through(p, o)) || (liesAlong(o, routes, Infinity) && pieces.some((p) => carriesOn(p, o, 2)));
  do {
    more = rest.filter(piece);
    pieces.push(...more);
    rest = rest.filter((o) => !more.includes(o));
  } while (more.length);
  if (pieces.length === 1 && cur.ends.every((f) => !f || given.has(f.eq) || !part(f.eq))) return null;
  return new Set(pieces.flatMap((p) => p.ends.flatMap((f) => (f ? [f.eq] : []))));
}
/** Corners were added to the run in the model, and an end that is on no port carried away with them. */
function grown(run, was, planZ) {
  const routes = routesOf(was.path, heightOf(run, planZ), was.ports), n = run.points.length - 1;
  const away = (p, k) => { const a = p[k ? p.length - 1 : 0], q = run.points[k ? n : 0]; return Math.hypot(a[0] - q[0], a[1] - q[1]) > 5; };
  return routes.every((p) => p.length <= n) && [0, 1].some((k) => !run.ends[k] && routes.every((p) => away(p, k)));
}
/**
 * A run built before, against the drawing now: what to write is only what the drawing says otherwise than when it was last built
 * (insulation, slope, flow, material, class and the rest set in the model stay). → the plan's fields: state, `change` (changeRun's),
 * `noted` (the drawing's valves as they now stand). 'held' where the change does not fit what is set on the run in the model.
 * `here` = the equipment the model holds; `cut` = the model has made more than one run of it, or joined it to another part (cutUp);
 * `kept` = equipment left where it is for a cut run.
 */
function runUpdate(b, r, here, cut, kept) {
  const was = notedSays(b.says, ['path', 'ends', 'ports', 'valves']), says = JSON.parse(r.says), cur = b.now, change = {};
  if (!was) return { state: 'same' };
  const changed = (k) => differ(was[k], says[k]);
  // an end the drawing joins elsewhere. One only named otherwise is not (copying an object in the drawing leaves its id naming two)
  const joinedAnew = [0, 1].map((k) => differ(was.ends[k], says.ends[k]) && !(was.ends[k] && says.ends[k] && was.ends[k][1] === says.ends[k][1] && b.joined[k] === r.drawn.ends[k].eq));
  if (cut) {
    // whatever the drawing says otherwise now would reach one piece of it only. A joint or a size written another way is not that
    const size = r.kind === 'pipe' && sizeIn(says.size, cur.mat, cur.cls), sameSize = !!size && size === sizeIn(was.size, cur.mat, cur.cls);
    const otherwise = (k) => k !== 'ends' && changed(k) && !(k === 'size' && sameSize) && !(k === 'z' && says.z === null);
    return joinedAnew.some(Boolean) || Object.keys(says).some(otherwise) ? { state: 'held', cut: true } : { state: 'same', renote: true, noted: b.valves };
  }
  if (changed('system')) change.system = r.system;
  if (changed('leg')) change.leg = says.leg;
  if (r.kind === 'pipe') {
    if (changed('size')) {
      const size = sizeIn(r.drawn.size, cur.mat, cur.cls);   // the drawn size, in the material the pipe has in the model
      if (!size) return { state: 'held' };
      if (size !== sizeIn(was.size, cur.mat, cur.cls)) change.size = size;   // not merely written another way (DN20, 3/4")
    }
  } else {
    // a duct's width and height one by one while the shape is the same; else the whole section. The drawing's new width or height
    // does not go on a shape chosen in the model
    const whole = changed('shape') || changed('flex');
    if (!whole && (changed('w') || changed('h')) && cur.shape !== r.shape) return { state: 'held' };
    for (const k of ['shape', 'w', 'h', 'flex']) if (whole || changed(k)) change[k] = r[k];
  }
  for (const k of Object.keys(change)) if (change[k] === cur[k]) delete change[k];
  // what each end is joined to stays as the model has it, unless the drawing joins it elsewhere, or its equipment is placed again
  // and the model has not since joined the end to another piece
  let ends = [0, 1].map((k) => (joinedAnew[k] ? r.drawn.ends[k] : r.rejoin[k] && !here.has(cur.ends[k]?.eq) ? r.ends[k] : cur.ends[k]));
  // the route is the drawing's again when it draws it elsewhere, at another height of its own, or to another port. Where only the port
  // moved (its equipment moved or resized), one edited in the model is left to follow the port, as on any move
  const newZ = says.z !== null && changed('z'), built = () => asBuilt(cur, was, r.drawn.planZ);
  if (changed('path') || joinedAnew.some(Boolean) || newZ || (changed('ports') && built())) {
    // a rise or a drop made in the model is not flattened by the drawing's new route (a new height of the drawing's own is taken)
    if (!newZ && stepped(cur) && !built()) return { state: 'held' };
    const routes = routesOf(r.drawn.path, newZ ? r.drawn.z : heightOf(cur, r.drawn.planZ), r.drawn.portAt);
    const points = routes.find((p) => p.length >= 2 && okAlone({ ...cur, ...change, points: p, valves: [] }) === true);
    if (!points) return { state: 'held' };
    if (points === routes[2]) ends = ends.map((f, k) => (r.drawn.portAt[k] ? null : f));   // no room for the jog to the port: not joined
    if (differ(points.map(at1), cur.points.map(at1))) change.points = points;
  }
  if (differ(ends, cur.ends)) change.ends = ends;
  // instruments and field welds stand by their distance from the start: on a new route they stay where they are, as the valves do
  if (change.points) {
    const from = runVertices(cur), to = runVertices({ ...cur, ...change });
    const put = (s) => Math.round(nearestS(to, pointAt(from, s)) * 1000) / 1000;
    const instruments = cur.instruments.map((v) => ({ ...v, s: put(v.s) })), fieldWelds = cur.fieldWelds.map(put);
    if (differ(instruments, cur.instruments)) change.instruments = instruments;
    if (differ(fieldWelds, cur.fieldWelds)) change.fieldWelds = fieldWelds;
  }
  let noted = b.valves;
  if (change.points || changed('valves') || ['size', 'shape', 'w', 'h', 'flex'].some((k) => k in change)) {
    const got = mergeValves(b.valves, cur, { ...cur, ...change }, r.drawn.symbols, !!change.points);
    if (!got) return { state: 'held' };
    noted = got.noted;
    const stand = (list) => list.map((v) => [v.kind, r1(v.s)]);
    if (differ(stand(got.valves), stand(cur.valves))) change.valves = got.valves;
  }
  if (!Object.keys(change).length) return { state: 'same', renote: true, noted };
  // a run given corners in the model would lose them; one that goes to equipment left for a cut run would be routed away from it
  const onKept = () => (change.points || change.ends) && [...cur.ends, ...r.drawn.ends].some((f) => kept.has(f?.eq));
  if (grown(cur, was, r.drawn.planZ) || onKept()) return { state: 'held', cut: true };
  if (okAlone({ ...cur, ...change }) !== true) return { state: 'held' };
  return { state: 'changed', change, noted };
}

/** How end k of run a is joined to run b, as the layout joins them: end to end, on its line (a tee), or not (null). */
function joinOf(a, k, b) {
  if (a.kind !== b.kind || a.ends?.[k]) return null;
  const va = runVertices(a), vb = runVertices(b), P = va[k ? va.length - 1 : 0], sec = sectionOf(b), tol = Math.max(5, sec ? Math.max(sec.w, sec.h) / 2 + 1 : 0);
  const near = (q) => Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]) <= tol;
  if (near(vb[0]) || near(vb[vb.length - 1])) return 'end';
  const s = nearestS(vb, P);
  return s !== null && near(pointAt(vb, s)) ? 'line' : null;
}
/**
 * How many runs are left behind, from a level's runs `before` and `after`: joined to one that goes elsewhere (the drawing routes it,
 * or it follows its equipment) and no longer joined to it that way. Two runs the drawing routes itself (`drawn`, GlobalIds) may part:
 * that is what it draws.
 */
function unjoined(before, after, drawn) {
  const now = new Map(after.map((r) => [r.guid, r])), left = new Set();
  const went = new Set(before.filter((r) => differ(r.points, now.get(r.guid)?.points ?? r.points)).map((r) => r.guid));
  if (!went.size) return 0;
  for (const a of before) for (const b of before) {
    if (a === b || !(went.has(a.guid) || went.has(b.guid)) || (drawn.has(a.guid) && drawn.has(b.guid))) continue;
    for (const k of [0, 1]) {
      const was = joinOf(a, k, b);
      if (was && joinOf(now.get(a.guid) || a, k, now.get(b.guid) || b) !== was) left.add(drawn.has(a.guid) ? b.guid : a.guid);
    }
  }
  return left.size;
}

/** The runs whose name is not one the app gave them (`noted`: the last build's): named in the model. A change to a run names it anew. */
function namedByHand(w, runs) {
  return runs.flatMap((r) => {
    const name = String(w.api.GetLine(w.mid, r.id, false).Name?.value || ''), noted = String(w.readPset(r.id, FROM_PSET)?.Named || '');
    const given = [systemLabel(r.kind, r.system), tr('mep.sys.' + r.system)].map((s) => tr(runWordKey(r)) + ' ' + (sectionOf(r)?.label || '') + ' ' + s);
    return name && name !== noted && !given.includes(name) ? [[r.guid, name]] : [];
  });
}

/**
 * The plan set against what was built before from the drawing of this name. A name, object handles and run numbers do not make it the
 * same drawing (unrelated ones can share all three), so it is set against an earlier build only when most of what matches is as that
 * drawing had it, or when `update` says it is the same one. A piece the change does not fit is 'held': not updated (a run still
 * follows the equipment it is joined to, as on any move).
 */
export function matchBuilt(plan, built, drawing = '', update) {
  const named = built.filter((b) => b.drawing === drawing);
  const best = [...new Set(named.map((b) => b.source))].map((source) => against(plan, named.filter((b) => b.source === source), source))
    .sort((a, b) => b.same - a.same || b.matched - a.matched || a.off - b.off)[0];
  const known = !!best && best.same * 2 > best.matched;
  const to = best && (update ?? known) ? best : against(plan, [], ifcGuid());
  const noted = new Set(built.filter((b) => b.what === 'run').map((b) => b.guid));
  const unnoted = (built.runs || []).filter((x) => !noted.has(x.guid));
  // the runs the model has cut or joined otherwise, and the equipment their pieces are on: none of it is moved
  const cut = new Set(), under = new Set();
  for (const b of to.mine.filter((x) => x.what === 'run')) {   // those the drawing no longer has too
    const on = cutUp(b, to.runs.find((r) => r.guid === b.guid), unnoted, built.eqs);
    if (on) { cut.add(b.guid); for (const guid of on) under.add(guid); }
  }
  const equipment = to.equipment.map(({ was, ...e }) => {
    const u = was ? equipmentUpdate(was, e) : {};
    // to move or resize it would send a piece of a cut run after it; a tag or a reference is its own
    return under.has(e.guid) && Object.keys(u.change || {}).some((k) => k !== 'tag') ? { ...e, state: 'held', cut: true } : { ...e, ...u };
  });
  const kept = new Set(equipment.filter((e) => e.cut).map((e) => e.guid));
  // a new run is not placed to such equipment (it would be pulled to where that stands), nor, building again, over a run no build
  // noted: what is left of a cut run whose noted piece was deleted, or that the drawing now draws as another run
  const inTheWay = (r) => r.ends.some((f) => kept.has(f?.eq))
    || (to.mine.length > 0 && unnoted.some((o) => o.kind === r.kind && liesAlong(o, routesOf(r.drawn.path, r.drawn.planZ, r.drawn.portAt), r.slope)));
  const runs = to.runs.map(({ was, rejoin, ...r }) => {
    if (was) return { ...r, ...runUpdate(was, { ...r, rejoin }, built.here, cut.has(r.guid), kept) };
    return r.state === 'new' && inTheWay(r) ? { ...r, state: 'held', cut: true } : r;
  });
  const n = (state) => [...equipment, ...runs].filter((x) => x.state === state).length;
  const others = [...new Set(built.filter((b) => b.drawing !== drawing).map((b) => b.drawing))];
  const routes = new Map(runs.filter((r) => r.change?.points).map((r) => [r.guid, r.change])), all = built.runs || [];
  const loose = unjoined(all, all.map((x) => ({ ...x, ...routes.get(x.guid) })), new Set(routes.keys()));
  return { ...plan, equipment, runs, source: to.source, changes: { place: n('new'), update: n('changed'), same: n('same'), held: n('held'), gone: to.mine.length - to.used.size, loose, known, others } };
}

/** The rows of its own set a person may have typed into, which writing a piece again would blank. */
function typedOn(w, guids) {
  return guids.flatMap((guid) => {
    const id = w.productByGuid(guid), set = id === null || id === undefined ? null : w.readPset(id, PSETS.equipment);
    const rows = ['Maker', 'Model'].filter((k) => set?.[k]).map((k) => [k, 'IFCLABEL', String(set[k])]);
    return rows.length ? [[guid, rows]] : [];
  });
}

/**
 * A duct routed again to follow its equipment leaves out the dampers it has no place for. `before` = the level's runs as they were,
 * `planned` = the drawing's changes (GlobalId → changeRun's), `after` = the runs as they are now. → [[GlobalId, valves]] with those put
 * back, each at the nearest place to where it was. Throws where one has no place: then nothing is built.
 */
function valvesBack(before, planned, after) {
  const placed = (r) => { const v = runVertices(r); return r.valves.map((x) => ({ run: r.guid, v: x, at: pointAt(v, x.s) })); };
  const want = before.flatMap((r) => placed({ ...r, ...planned.get(r.guid) })), have = after.flatMap(placed);
  const apartBy = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
  const found = new Set();   // a reroute may hand a damper to another run of the network: each is looked for on all of them
  for (const [w, h] of want.flatMap((w) => have.filter((h) => h.v.kind === w.v.kind).map((h) => [w, h])).sort((a, b) => apartBy(...a) - apartBy(...b))) {
    if (!found.has(w) && !found.has(h)) found.add(w).add(h);
  }
  const short = (kind) => want.filter((x) => x.v.kind === kind).length - have.filter((x) => x.v.kind === kind).length;
  const back = new Map(), owed = new Map();
  for (const w of want) {
    if (found.has(w) || (owed.get(w.v.kind) ?? short(w.v.kind)) < 1) continue;
    const run = back.get(w.run) || after.find((r) => r.guid === w.run);
    const got = run && seat(run, run.valves, w.v, nearestS(runVertices(run), w.at));
    if (!got) throw Object.assign(new Error('mep.err.f2d.valves'), { key: 'mep.err.f2d.valves' });
    back.set(w.run, { ...run, valves: got.valves });
    owed.set(w.v.kind, (owed.get(w.v.kind) ?? short(w.v.kind)) - 1);
  }
  return [...back].map(([guid, r]) => [guid, r.valves]);
}

/** The plan as ONE undo step: the equipment first (their GlobalIds fixed in the plan), then the runs fixed to their ports. */
export function buildFrom2d(plan, storey, drawing = '') {
  const p = plan.changes ? plan : matchBuilt(plan, [], drawing);
  const ops = [], notes = [];
  const note = (guid, rows, ref, named) => notes.push({ guid, ref, named, rows: [['Drawing', 'IFCLABEL', drawing.slice(0, 255)], ['Source', 'IFCLABEL', p.source], ...rows] });
  // `renote`: the drawing says something new that the model already has; noted, so that it is not later written over a change there
  for (const e of p.equipment) {
    if (e.state === 'held' || (e.state === 'same' && !e.renote)) continue;
    if (e.state === 'new') ops.push(placeEquipment({ storey, kind: e.kind, values: e.values, x: e.x, y: e.y, z: e.z, rot: e.rot, tag: e.tag, ref: e.ref, guid: e.guid }));
    else if (e.state === 'changed' && Object.keys(e.change).length) ops.push(changeEquipment(e.guid, e.change));
    note(e.guid, [['Handle', 'IFCLABEL', e.handle || ''], ['Uid', 'IFCLABEL', e.uid || ''], ['Says', 'IFCTEXT', e.says]], e.state === 'changed' ? e.ref : undefined);
  }
  for (const r of p.runs) {
    const { joined, says, state, change, noted, renote, symAt, drawn, run, ...spec } = r;
    if (state === 'held' || (state === 'same' && !renote)) continue;
    if (state === 'new') ops.push(placeRun({ ...spec, storey, flow: spec.flow || 0, ends: spec.ends, valves: spec.valves || [] }));
    else if (state === 'changed') ops.push(changeRun(spec.guid, change));
    if (!run) continue;
    const valves = noted || (spec.valves || []).map((v, i) => [v.kind, v.s, r1(symAt[i][0]), r1(symAt[i][1])]);   // the drawing's, as placed
    note(spec.guid, [['Run', 'IFCLABEL', run], ['Says', 'IFCTEXT', says], ['Valves', 'IFCTEXT', JSON.stringify(valves)], ['Joined', 'IFCTEXT', JSON.stringify(drawn.ends.map((en) => en?.eq || ''))]], undefined, state !== 'same');
  }
  if (notes.length) ops.push(op((w) => {
    for (const x of notes) {
      const id = w.productByGuid(x.guid);
      if (id === null || id === undefined) continue;
      // the name a run was just given, so that another one is known to be the person's
      w.upsertPset(id, FROM_PSET, x.named ? [...x.rows, ['Named', 'IFCLABEL', String(w.api.GetLine(w.mid, id, false).Name?.value || '')]] : x.rows);
      if (x.ref) w.upsertPset(id, MAKER_PSET, [['ModelReference', 'IFCLABEL', x.ref]]);
      else if (x.ref === '') unsetRows(w, id, MAKER_PSET, 'HasProperties', ['ModelReference']);
    }
    return { id: null, ids: [] };
  }));
  const planned = new Map(p.runs.filter((r) => r.state === 'changed').map((r) => [r.guid, r.change]));
  const drawn = new Set([...planned].filter(([, change]) => change.points).map(([guid]) => guid));
  const fresh = new Set(p.runs.filter((r) => r.state === 'new').map((r) => r.guid));   // their valves are not the old ones
  return (ed) => {
    const now = () => new ModelWriter(ed.W, ed.api, ed.mid);
    const before = levelRuns(now(), storey), names = namedByHand(now(), before);
    const typed = typedOn(now(), p.equipment.filter((e) => e.state === 'changed').map((e) => e.guid));
    let r = null;
    const apply = (o) => { const r2 = o(ed); r = r ? { ...r2, id: r2.id ?? r.id, ids: [...r.ids, ...(r2.ids || [])], made: new Map([...(r.made || []), ...(r2.made || [])]), journal: mergeJournals(r.journal, r2.journal) } : r2; };
    ops.forEach(apply);
    for (const [guid, valves] of valvesBack(before, planned, levelRuns(now(), storey).filter((x) => !fresh.has(x.guid)))) apply(changeRun(guid, { valves }));
    // a run named in the model keeps its name over the one a change to it gives; equipment keeps the maker and model typed on it
    if (ops.length && (names.length || typed.length)) apply(op((w) => {
      for (const [guid, name] of names) {
        const id = w.productByGuid(guid);
        // a run nothing renamed is not written again (Live: an edit never writes over what someone else drew)
        if (id === null || id === undefined || String(w.api.GetLine(w.mid, id, false).Name?.value || '') === name) continue;
        const line = w.touch(id);
        line.Name = w.L(name);
        w.write(line);
      }
      for (const [guid, rows] of typed) {
        const id = w.productByGuid(guid);
        if (id !== null && id !== undefined) w.upsertPset(id, PSETS.equipment, rows);
      }
      return { id: null, ids: [] };
    }));
    return { ...(r || { id: null, ids: [] }), left: unjoined(before, levelRuns(now(), storey), drawn) };
  };
}
