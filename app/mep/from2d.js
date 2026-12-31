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
 *   readBuilt(w, storeyGuid) → what earlier builds placed on the level · matchBuilt(plan, built, drawingName, update?) → the plan with
 *     each piece 'new', 'changed', 'same' or 'held' against it, and `changes` = { place, update, same, held, gone, known, others }.
 *     known: most of what matches is as the drawing had it, so it is the same drawing and not only one of the same name; `update`
 *     true / false says that it is (or is not) whatever `known` is
 *   buildFrom2d(plan, storeyGuid, drawingName) → op   in ONE undo step: new pieces placed, changed ones updated in place (same
 *     GlobalId), the rest left as they are; no piece is removed, and a run keeps the valves set on it in the model
 *   MAP_EQ · SERVICE_SYSTEM
 */
import './hvac.js';   // registers fan coil and the chillers; equip-more.js (radiators, wall-hung boiler, manifold) comes with mep-ui.js, imported here too
import './equip-more.js';
import { EQUIPMENT, equipmentDefaults, portsAt, placeEquipment, changeEquipment, readEquipment } from './equipment.js';
import { runDefaults, planLayout, placeRun, changeRun, readRuns, runVertices, sectionOf, DUCT_SYSTEMS, PIPE_SYSTEMS } from '../mep-model.js';
import { op } from '../model-ops.js';
import { sizesFor, pipeSize } from './pipes.js';
import { inlineLength } from './inline.js';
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
function pipeSizeFor(label, system) {
  const d = runDefaults('pipe', system), sizes = sizesFor(d.mat, d.cls);
  const s = String(label ?? '').trim().replace(/[”"]/g, '').replace(/\s*in\.?$/i, '').replace(/^(\d+)\s+(\d+\/\d+)$/, '$1-$2');
  if (sizes.includes(s)) return { ...d, size: s };
  const dn = /^dn\s*(\d+)$/i.exec(s);
  if (dn) { const hit = sizes.find((x) => pipeSize(d.mat, d.cls, x)?.dn === Number(dn[1])); if (hit) return { ...d, size: hit }; }
  const od = /^(?:ø|Ø|od)\s*(\d+(?:\.\d+)?)\s*(?:mm)?$/i.exec(s) || /^(\d+(?:\.\d+)?)\s*mm$/i.exec(s);
  if (od) {
    const want = Number(od[1]);
    const best = sizes.reduce((b, x) => (Math.abs((pipeSize(d.mat, d.cls, x)?.od || 0) * IN - want) < Math.abs((pipeSize(d.mat, d.cls, b)?.od || 0) * IN - want) ? x : b), sizes[0]);
    if (Math.abs((pipeSize(d.mat, d.cls, best)?.od || 0) * IN - want) <= 3) return { ...d, size: best };
  }
  return { ...d, size: null };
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
      const spec = { kind: map.kind, values: { ...equipmentDefaults(map.kind), ...values }, x, y, rot: rot * R2D + (map.turn || 0), z: Number.isFinite(Number(m.z)) && m.z !== '' && m.z !== null ? Number(m.z) : (zEquip[m.eq] ?? EQUIPMENT[map.kind].z ?? MOUNT[m.eq] ?? 0), tag: String(m.tag || '').slice(0, 40), ...(String(m.ref ?? '').trim() ? { ref: String(m.ref).trim() } : {}), guid: ifcGuid(), drawn: values, ...(e.handle ? { handle: String(e.handle) } : {}), ...(m.uid ?? m.id ?? m.u ? { uid: String(m.uid ?? m.id ?? m.u) } : {}), eq2d: m.eq, map, c2d: [num(e.x) * k, num(e.y) * k], rot2d: rot, ab: [a, b] };
      if (!(spec.kind in EQUIPMENT)) { skip(m.eq, 'mep.f2d.why.nokind'); continue; }
      try { spec.ports = portsAt(spec); } catch (x) { skip(m.eq, 'mep.f2d.why.size'); continue; }
      equipment.push(spec);
      for (const key of [m.uid, m.id, m.u, e.id, e.key, e.handle]) if (key !== undefined && key !== null && key !== '') byUid.set(String(key), spec);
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
    const z = Number.isFinite(Number(m.z)) && m.z !== '' && m.z !== null ? Number(m.z) : isDuct ? zDuct : zPipe;
    const spec = { kind: isDuct ? 'duct' : 'pipe', system, points: p2.map((q) => [q[0], q[1], z]), ends: [null, null], joined: [false, false], r2d: id, syms };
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
      let eq = rec?.eq !== undefined && rec?.eq !== null ? byUid.get(String(rec.eq)) : null, port = null;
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
    runs.push(spec);
  }
  // each run, with the jog to its ports, must lay out: else the jog goes and the run stays where it was drawn (not joined)
  const withJog = (r) => {
    const pts = r.points.map((q) => q.slice());
    if (r.portAt?.[0]) pts.unshift(r.portAt[0].slice());
    if (r.portAt?.[1]) pts.push(r.portAt[1].slice());
    return pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], q[2] - pts[i - 1][2]) > 2);
  };
  // a run that starts or ends right under / over its port (a ceiling diffuser) takes the port as its end point instead of a short vertical jog
  const snapEnds = (r) => {
    const pts = r.points.map((q) => q.slice());
    if (r.portAt?.[0] && Math.hypot(pts[0][0] - r.portAt[0][0], pts[0][1] - r.portAt[0][1]) < 5) pts[0] = r.portAt[0].slice();
    const n = pts.length - 1;
    if (r.portAt?.[1] && Math.hypot(pts[n][0] - r.portAt[1][0], pts[n][1] - r.portAt[1][1]) < 5) pts[n] = r.portAt[1].slice();
    return pts;
  };
  const final = [];
  for (const r of runs) {
    const plain = { ...r, points: r.points };
    const jog = { ...r, points: withJog(r) };
    let use = null, why = null;
    const snap = { ...r, points: snapEnds(r) };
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
    runs: all.map(({ r2d, syms, joined: j, valves, ...s }) => ({ ...s, valves: valves.map(({ at, ...v }) => v), symAt: valves.map((v) => v.at), ...(r2d ? { run: r2d } : {}), joined: j })),
    summary: { equipment: equipment.length, runs: all.length, joined, valves: all.reduce((n, r) => n + r.valves.length, 0), flex: all.filter((r) => r.flex).length, pipes: all.filter((r) => r.kind === 'pipe').length, ducts: all.filter((r) => r.kind === 'duct').length, skipped: [...skipped.values()].reduce((n, x) => n + x.n, 0) },
  };
}

// ---- building again from the same drawing ----
/** What a build notes on each piece, so that the next one from the same drawing changes only what the drawing changed. */
export const FROM_PSET = 'CadCraft_FromDrawing';
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
/** What the drawing says of a piece, as text: the same text next time means the drawing has not changed it. */
const saysEquipment = (e) => JSON.stringify([e.kind, r1(e.x), r1(e.y), r1(e.z), r1(((e.rot % 360) + 360) % 360) % 360, e.drawn || e.values, e.tag || '', e.ref || '']);
const saysRun = (r, keyOf) => JSON.stringify([r.system, r.mat || '', r.cls || '', r.size || '', r.shape || '', r1(r.w), r1(r.h), !!r.flex, r.points.map((q) => q.map(r1)),
  (r.valves || []).map((v) => [v.kind, r1(v.s)]), (r.ends || []).map((en) => (en ? [keyOf.get(en.eq) || '', en.port] : null))]);

/** A run's noted valves: [kind, s in the model (-1: not there), the symbol's x, y]; untrusted JSON, checked. */
function notedValves(text) {
  let v;
  try { v = JSON.parse(String(text || '')); } catch (e) { return []; }
  return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && x.slice(1, 4).every(Number.isFinite)) : [];
}

/** The pieces on a level that an earlier build from a drawing placed. */
export function readBuilt(w, storeyGuid) {
  const level = w.byGuid(storeyGuid);
  const read = (list, what) => list.filter((x) => x.storey === level).flatMap((x) => {
    const p = w.readPset(x.id, FROM_PSET);
    return p ? [{ what, guid: x.guid, kind: x.kind, drawing: String(p.Drawing || ''), source: String(p.Source || ''), handle: String(p.Handle || ''), uid: String(p.Uid || ''), run: String(p.Run || ''), says: String(p.Says || ''), valves: notedValves(p.Valves), now: x }] : [];
  });
  return [...read(readEquipment(w), 'equipment'), ...read(readRuns(w), 'run')];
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
  const find = (what, kind, test) => mine.find((b) => !used.has(b) && b.what === what && b.kind === kind && test(b));
  const take = (e, b) => { if (b) { used.add(b); found.set(e, b); } };
  const once = (list, uid) => list.filter((o) => o.uid === uid).length === 1;
  for (const e of equipment) if (e.uid && once(equipment, e.uid) && once(mine, e.uid)) take(e, find('equipment', e.kind, (b) => b.uid === e.uid));
  for (const e of equipment) if (!found.has(e) && e.handle) take(e, find('equipment', e.kind, (b) => b.handle === e.handle));
  const keyOf = new Map(), guidOf = new Map(), fresh = new Set();
  for (const e of equipment) {
    const b = found.get(e), key = e.uid && once(equipment, e.uid) ? e.uid : e.handle || '';
    if (b) { guidOf.set(e.guid, b.guid); e.guid = b.guid; } else fresh.add(e.guid);
    keyOf.set(e.guid, key);
    e.says = saysEquipment(e);
    e.state = !b ? 'new' : b.says === e.says ? 'same' : 'changed';
    if (b) tally(b, e.says, b.now.x - e.x, b.now.y - e.y);
  }
  const runs = plan.runs.map((r0) => {
    const r = { ...r0, ends: (r0.ends || [null, null]).map((en) => (en ? { ...en, eq: guidOf.get(en.eq) || en.eq } : null)) };
    r.says = saysRun(r, keyOf);
    const b = r.run ? find('run', r.kind, (x) => x.run === r.run) : null;
    if (!b) return { ...r, guid: ifcGuid(), state: 'new' };
    used.add(b);
    tally(b, r.says, b.now.points[0][0] - r.points[0][0], b.now.points[0][1] - r.points[0][1]);
    const rejoin = r.ends.some((en) => en && fresh.has(en.eq));   // its equipment is being placed again: join it again
    return b.says === r.says && !rejoin ? { ...r, guid: b.guid, state: 'same' } : { ...r, guid: b.guid, state: 'changed', was: b };
  });
  return { source, mine, equipment, runs, used, same, matched: used.size, off: used.size ? off / used.size : 0 };
}

/** What the drawing gives of a run built before; insulation, slope, flow and the rest set in the model stay. */
const changeOf = (run) => Object.fromEntries((run.kind === 'duct' ? ['system', 'points', 'ends', 'shape', 'w', 'h', 'flex'] : ['system', 'points', 'ends', 'mat', 'cls', 'size'])
  .filter((key) => run[key] !== undefined).map((key) => [key, run[key]]));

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
 * the model stays so, at its place. `was` = the drawing's as last noted, `now` = the run in the model, `run` = what the drawing gives.
 * → { valves, noted }, or null where they do not all fit on the new line.
 */
function mergeValves(was, now, run) {
  const next = { ...now, ...changeOf(run) }, from = runVertices(now), to = runVertices(next);
  const byHand = now.valves.slice();
  const old = was.map(([kind, s, x, y]) => {
    const i = byHand.findIndex((v) => v.kind === kind && Math.abs(v.s - s) < 1);
    return { kind, x, y, v: i < 0 ? null : byHand.splice(i, 1)[0] };   // no v: no longer as the drawing put it
  });
  // which of the drawing's was which: the symbol in the same place, else (the drawing moved it) another of its kind: in their order
  // along the run where as many are left on each side, else the nearest, so that one taken out does not stand for one moved
  const drawn = (run.valves || []).map((v, i) => ({ ...v, at: run.symAt[i] })), before = new Map(), taken = new Set();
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
    const o = before.get(d);
    let s = -1;
    // left out: one the model no longer has as the drawing put it, and a new one already put there by hand
    if (o ? o.v : !own.some((v) => v.kind === d.kind && Math.abs(v.s - d.s) < inlineLength(d.kind, sectionOf(next)))) {
      const got = seat(next, valves, { ...o?.v, kind: d.kind }, d.s);
      if (!got) return null;
      ({ valves, s } = got);
    }
    noted.push([d.kind, s, r1(d.at[0]), r1(d.at[1])]);
  }
  return { valves, noted };
}

/**
 * The plan set against what was built before from the drawing of this name. A name, object handles and run numbers do not make it the
 * same drawing (unrelated ones can share all three), so it is set against an earlier build only when most of what matches is as that
 * drawing had it, or when `update` says it is the same one. A run whose valves do not fit its new line is 'held': not updated (it still
 * follows the equipment it is joined to, as on any move).
 */
export function matchBuilt(plan, built, drawing = '', update) {
  const named = built.filter((b) => b.drawing === drawing);
  const best = [...new Set(named.map((b) => b.source))].map((source) => against(plan, named.filter((b) => b.source === source), source))
    .sort((a, b) => b.same - a.same || b.matched - a.matched || a.off - b.off)[0];
  const known = !!best && best.same * 2 > best.matched;
  const to = best && (update ?? known) ? best : against(plan, [], ifcGuid());
  const runs = to.runs.map(({ was, ...r }) => {
    if (!was) return r;
    const got = mergeValves(was.valves, was.now, r);
    return got ? { ...r, merged: got.valves, noted: got.noted } : { ...r, state: 'held' };
  });
  const n = (state) => [...to.equipment, ...runs].filter((x) => x.state === state).length;
  const others = [...new Set(built.filter((b) => b.drawing !== drawing).map((b) => b.drawing))];
  return { ...plan, equipment: to.equipment, runs, source: to.source, changes: { place: n('new'), update: n('changed'), same: n('same'), held: n('held'), gone: to.mine.length - to.used.size, known, others } };
}

/** The plan as ONE undo step: the equipment first (their GlobalIds fixed in the plan), then the runs fixed to their ports. */
export function buildFrom2d(plan, storey, drawing = '') {
  const p = plan.changes ? plan : matchBuilt(plan, [], drawing);
  const ops = [], notes = [];
  const note = (guid, rows, ref) => notes.push({ guid, ref, rows: [['Drawing', 'IFCLABEL', drawing.slice(0, 255)], ['Source', 'IFCLABEL', p.source], ...rows] });
  for (const e of p.equipment) {
    if (e.state === 'same') continue;
    if (e.state === 'changed') ops.push(changeEquipment(e.guid, { x: e.x, y: e.y, z: e.z, rot: e.rot, values: e.drawn || e.values, ...(e.tag ? { tag: e.tag } : {}) }));
    else ops.push(placeEquipment({ storey, kind: e.kind, values: e.values, x: e.x, y: e.y, z: e.z, rot: e.rot, tag: e.tag, ref: e.ref, guid: e.guid }));
    note(e.guid, [['Handle', 'IFCLABEL', e.handle || ''], ['Uid', 'IFCLABEL', e.uid || ''], ['Says', 'IFCTEXT', e.says]], e.state === 'changed' ? e.ref : undefined);
  }
  for (const r of p.runs) {
    const { joined, says, state, merged, noted, symAt, run, ...spec } = r;
    if (state === 'same' || state === 'held') continue;
    if (state === 'changed') ops.push(changeRun(spec.guid, { ...changeOf(spec), valves: merged }));
    else ops.push(placeRun({ ...spec, storey, flow: spec.flow || 0, ends: spec.ends, valves: spec.valves || [] }));
    if (!run) continue;
    const valves = noted || (spec.valves || []).map((v, i) => [v.kind, v.s, r1(symAt[i][0]), r1(symAt[i][1])]);   // the drawing's, as placed
    note(spec.guid, [['Run', 'IFCLABEL', run], ['Says', 'IFCTEXT', says], ['Valves', 'IFCTEXT', JSON.stringify(valves)]]);
  }
  if (notes.length) ops.push(op((w) => {
    for (const x of notes) {
      const id = w.productByGuid(x.guid);
      if (id === null || id === undefined) continue;
      w.upsertPset(id, FROM_PSET, x.rows);
      if (x.ref) w.upsertPset(id, 'Pset_ManufacturerTypeInformation', [['ModelReference', 'IFCLABEL', String(x.ref).slice(0, 255)]]);
    }
    return { id: null, ids: [] };
  }));
  return (ed) => {
    let r = null;
    for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, id: r2.id ?? r.id, ids: [...r.ids, ...(r2.ids || [])], made: new Map([...(r.made || []), ...(r2.made || [])]), journal: mergeJournals(r.journal, r2.journal) } : r2; }
    return r || { id: null, ids: [] };
  };
}
