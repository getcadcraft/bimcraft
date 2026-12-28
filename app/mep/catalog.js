/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/catalog.js — FX.1395 (suggestions #3106, #3108): what BimCraft's visual MEP catalog shows and places. No DOM:
 * tools/bimcraft-test/catalog-test.mjs runs it in Node. Our own generic shapes only: no maker's data. A maker is only ever one
 * a person typed on a family they brought in (mep/oem-families.js).
 *
 *   catalogItems(families) → [{ id, group, type, kind?, fam?, maker, generic }]
 *       type  'equipment' (mep/equipment.js and its packs; a person's equipment family) · 'inline' (a valve, strainer, damper or
 *             family cut into a run) · 'run' (a pipe or duct run started here) · 'fitting' (elbow, tee, reducer on a run)
 *   fieldsOf(item) → [[key, type, default]] · defaultsOf(item) → values
 *   preview(item, values) → { mesh: { positions, indices }, ports: [{ at, axis, kind, system, direction, name }], w, d, h } | null
 *   sizesOf(item, values) → ['p:2' (pipe NPS) | 'd:200' (round duct mm)] · withSize(item, values, size) → values | null
 *   capacitiesOf(item) → ['3.5', …] (kW)
 *   mate(item, values, target, rot) → { x, y, z, rot, values, port } | null   the piece turned and moved so one of its ports
 *       meets `target` { at: [x, y, z above the level], axis, kind, system, size, nominal?, direction } (compatible kinds only)
 *   splitRun(run, s) → { a, b } | null   the two runs a run makes when cut `s` mm along it (for a reducer)
 *   elbowPoints(run, end, angle, sign, len) → points | null   a new leg off an open end (the layout puts the elbow there)
 */
import { EQUIPMENT, EQUIPMENT_KINDS, equipmentDefaults, equipmentItem, buildEquipment, npsOd } from './equipment.js';
import './equip-more.js';
import './hvac.js';
import { INLINE, INLINE_KINDS, inlineLength } from './inline.js';
import { systemsFit, joinAny } from './system-fit.js';
import { meshBox } from './oem-families.js';
import { STEEL } from './tables.js';
import { runVertices } from '../mep-model.js';

const D2R = Math.PI / 180;
const AIR = new Set(['diffuser', 'grille', 'diffuser_round', 'air_valve', 'grille_filter', 'register_wall', 'wall_cap', 'terminal']);
export const GROUPS = ['equipment', 'air', 'pipes', 'ducts', 'valves', 'fittings', 'mine'];
export const NPS_CHOICES = Object.keys(STEEL);
export const DUCT_SIZES = [100, 125, 160, 200, 250, 315, 355, 400, 450, 500, 630];
const RUNS = { pipe: { group: 'pipes', kind: 'pipe' }, 'duct-round': { group: 'ducts', kind: 'duct', shape: 'round' }, 'duct-rect': { group: 'ducts', kind: 'duct', shape: 'rect' }, 'duct-flex': { group: 'ducts', kind: 'duct', shape: 'round', flex: true } };
export const FITTINGS = ['elbow90', 'elbow45', 'tee', 'reducer'];
export const runOf = (item) => RUNS[item.kind] || null;

export function catalogItems(families = []) {
  const items = [];
  for (const k of EQUIPMENT_KINDS) if (k !== 'oem') items.push({ id: 'eq:' + k, group: AIR.has(k) ? 'air' : 'equipment', type: 'equipment', kind: k, maker: '', generic: true });
  for (const k of Object.keys(RUNS)) items.push({ id: 'run:' + k, group: RUNS[k].group, type: 'run', kind: k, maker: '', generic: true });
  for (const k of INLINE_KINDS) items.push({ id: 'inline:' + k, group: 'valves', type: 'inline', kind: k, maker: '', generic: true });
  for (const k of FITTINGS) items.push({ id: 'fit:' + k, group: 'fittings', type: 'fitting', kind: k, maker: '', generic: true });
  for (const f of families) items.push({ id: 'oem:' + f.id, group: 'mine', type: f.role === 'inline' ? 'inline' : 'equipment', kind: 'oem', fam: f, maker: f.maker || '', generic: false });
  return items;
}

export function fieldsOf(item) {
  if (item.type === 'equipment' && !item.fam) return EQUIPMENT[item.kind].fields;
  if (item.type === 'run') {
    const r = RUNS[item.kind];
    if (r.kind === 'pipe') return [['size', 'nps', '2'], ['system', 'sys:pipe', 'chw']];
    return r.shape === 'round' ? [['w', 'len', 250], ['system', 'sys:duct', 'supply']] : [['w', 'len', 400], ['h', 'len', 250], ['system', 'sys:duct', 'supply']];
  }
  if (item.type === 'fitting' && item.kind === 'reducer') return [['to', 'nps', '1-1/2'], ['ductto', 'len', 200]];
  return [];
}
export function defaultsOf(item) {
  if (item.type === 'equipment' && !item.fam) return equipmentDefaults(item.kind);
  if (item.fam) return item.type === 'equipment' ? { family: item.fam.id } : {};
  return Object.fromEntries(fieldsOf(item).map(([k, , d]) => [k, d]));
}

// ---- shapes ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function Mesh() {
  const P = [], I = [];
  const v = (q) => { P.push(q[0], q[1], q[2]); return P.length / 3 - 1; };
  const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  /** A tube along the points `path`, radius r(i) at point i; ends closed. */
  const tube = (path, rad, n = 16, cap = true) => {
    const rings = path.map((p, i) => {
      const d = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
      const u = norm(Math.abs(d[2]) < 0.9 ? cross([0, 0, 1], d) : cross([1, 0, 0], d)), w = cross(d, u), r = typeof rad === 'function' ? rad(i) : rad;
      return Array.from({ length: n }, (_, k) => { const a = 2 * Math.PI * k / n; return v(add(p, add(mul(u, r * Math.cos(a)), mul(w, r * Math.sin(a))))); });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) quad(rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]);
    if (cap) for (const [ring, p, flip] of [[rings[0], path[0], true], [rings.at(-1), path.at(-1), false]]) { const c = v(p); for (let k = 0; k < n; k++) I.push(c, ring[flip ? (k + 1) % n : k], ring[flip ? k : (k + 1) % n]); }
  };
  const cyl = (p0, p1, r, r1 = r, n = 16) => tube([p0, p1], (i) => (i ? r1 : r), n);
  const box = (x0, y0, z0, x1, y1, z1) => {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map(v);
    for (const [a, b, cc, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) quad(c[a], c[b], c[cc], c[d]);
  };
  return { tube, cyl, box, done: () => ({ positions: P, indices: I }) };
}
const port = (name, kind, system, direction, at, axis) => ({ name, kind, system, direction, at, axis });
const extent = (mesh) => { const b = meshBox(mesh); return { w: b.max[0] - b.min[0], d: b.max[1] - b.min[1], h: b.max[2] - b.min[2] }; };

/** A run's valve or damper as mep-model.js draws it (schematic), along +X from 0, on a 2" pipe or a 400 × 300 duct. */
function inlineShape(kind) {
  const d = INLINE[kind], m = Mesh();
  if (d.on === 'duct') {
    const w = 400, h = 300, L = inlineLength(kind, { w });
    m.box(-L / 2 - 250, -w / 2, -h / 2, -L / 2, w / 2, h / 2); m.box(L / 2, -w / 2, -h / 2, L / 2 + 250, w / 2, h / 2);
    m.box(-L / 2, -w / 2 - 25, -h / 2 - 25, L / 2, w / 2 + 25, h / 2 + 25);
    const b = kind === 'damper-fire' ? [L * 0.6, 80, 120] : [L * 0.4, 40, 80];
    m.box(-b[0] / 2, w / 2 + 25, -b[2] / 2, b[0] / 2, w / 2 + 25 + b[1], b[2] / 2);
    return { mesh: m.done(), ports: [port('a', 'duct', 'supply', 'both', [-L / 2 - 250, 0, 0], [-1, 0, 0]), port('b', 'duct', 'supply', 'both', [L / 2 + 250, 0, 0], [1, 0, 0])] };
  }
  const od = npsOd('2'), r = od / 2 * 1.25, L = inlineLength(kind, { od });
  const x = (u) => -L / 2 + u;
  const prof = kind === 'ball' ? [[0, r * 0.8], [L * 0.2, r * 0.8], [L * 0.5, r * 1.15], [L * 0.8, r * 0.8], [L, r * 0.8]]
    : kind === 'butterfly' ? [[0, r * 1.3], [L, r * 1.3]]
      : kind === 'strainer' ? [[0, r], [L * 0.15, r], [L * 0.151, r * 0.85], [L * 0.85, r * 0.85], [L * 0.851, r], [L, r]]
        : [[0, r], [L / 2, r * 0.35], [L, r]];
  m.tube(prof.map((p) => [x(p[0]), 0, 0]), (i) => prof[i][1], 18);
  m.cyl([x(0) - 120, 0, 0], [x(0), 0, 0], od / 2); m.cyl([x(L), 0, 0], [x(L) + 120, 0, 0], od / 2);
  if (kind === 'strainer') m.cyl([0, 0, 0], mul(norm([1, 0, -1]), r * 2.4), r * 0.6);
  else if (kind !== 'check') {
    m.cyl([0, 0, 0], [0, 0, r * 1.6], r * 0.15);
    const t = r * 1.6;
    if (kind === 'ball' || kind === 'butterfly') m.box(-r * 0.12, -r * 0.12, t, Math.max(L, 2 * r) * 1.1, r * 0.12, t + r * 0.15);
    else if (kind === 'control') m.box(-r * 0.8, -r * 0.8, t, r * 0.8, r * 0.8, t + r * 1.8);
    else if (kind === 'trv') m.cyl([0, 0, t], [0, 0, t + r * 2.6], r * 0.9);
    else if (kind === 'lockshield') m.cyl([0, 0, t], [0, 0, t + r * 0.9], r * 0.55);
    else m.cyl([0, 0, t], [0, 0, t + Math.max(6, r * 0.15)], r * (kind === 'balancing' ? 0.6 : 0.9));
  }
  return { mesh: m.done(), ports: [port('a', 'pipe', 'chw', 'both', [x(0) - 120, 0, 0], [-1, 0, 0]), port('b', 'pipe', 'chw', 'both', [x(L) + 120, 0, 0], [1, 0, 0])] };
}

function runShape(item, v) {
  const r = RUNS[item.kind], m = Mesh();
  if (r.kind === 'pipe') {
    const od = npsOd(v.size) || 60, L = od * 7;
    m.cyl([-L / 2, 0, 0], [L / 2, 0, 0], od / 2);
    return { mesh: m.done(), ports: [port('a', 'pipe', v.system, 'both', [-L / 2, 0, 0], [-1, 0, 0]), port('b', 'pipe', v.system, 'both', [L / 2, 0, 0], [1, 0, 0])] };
  }
  const w = Number(v.w) || 300, h = r.shape === 'round' ? w : Number(v.h) || 200, L = w * 3;
  if (r.shape !== 'round') m.box(-L / 2, -w / 2, -h / 2, L / 2, w / 2, h / 2);
  else if (r.flex) m.tube(Array.from({ length: 41 }, (_, i) => [-L / 2 + L * i / 40, 0, Math.sin(i / 40 * Math.PI) * w * 0.35]), (i) => w / 2 * (i % 2 ? 1.08 : 0.92));
  else m.cyl([-L / 2, 0, 0], [L / 2, 0, 0], w / 2);
  return { mesh: m.done(), ports: [port('a', 'duct', v.system, 'both', [-L / 2, 0, 0], [-1, 0, 0]), port('b', 'duct', v.system, 'both', [L / 2, 0, 0], [1, 0, 0])] };
}

function fittingShape(kind, v) {
  const m = Mesh(), od = npsOd('2'), R = od * 1.5, pp = (name, at, axis) => port(name, 'pipe', 'chw', 'both', at, axis);
  if (kind === 'elbow90' || kind === 'elbow45') {
    const th = (kind === 'elbow90' ? 90 : 45) * D2R, n = 14, path = [[-R, 0, 0]];
    for (let i = 0; i <= n; i++) { const a = th * i / n; path.push([R * Math.sin(a), R * (1 - Math.cos(a)), 0]); }
    const end = path.at(-1), dir = [Math.cos(th), Math.sin(th), 0];
    path.push(add(end, mul(dir, R)));
    m.tube(path, od / 2, 18);
    return { mesh: m.done(), ports: [pp('a', path[0], [-1, 0, 0]), pp('b', path.at(-1), dir)] };
  }
  if (kind === 'tee') {
    m.cyl([-R * 1.6, 0, 0], [R * 1.6, 0, 0], od / 2); m.cyl([0, 0, 0], [0, R * 1.6, 0], od / 2);
    return { mesh: m.done(), ports: [pp('a', [-R * 1.6, 0, 0], [-1, 0, 0]), pp('b', [R * 1.6, 0, 0], [1, 0, 0]), pp('branch', [0, R * 1.6, 0], [0, 1, 0])] };
  }
  const small = (npsOd(v.to) || od * 0.75) / 2, big = Math.max(od / 2, small * 1.3), L = od * 1.6;
  m.cyl([-L, 0, 0], [-L / 2, 0, 0], big); m.cyl([-L / 2, 0, 0], [L / 2, 0, 0], big, small); m.cyl([L / 2, 0, 0], [L, 0, 0], small);
  return { mesh: m.done(), ports: [pp('a', [-L, 0, 0], [-1, 0, 0]), pp('b', [L, 0, 0], [1, 0, 0])] };
}

/** What an item with these values looks like, or null when the values do not fit. */
export function preview(item, values) {
  try {
    if (item.type === 'equipment') {
      const kind = item.fam ? 'oem' : item.kind, v = values || defaultsOf(item);
      const { built } = buildEquipment(kind, v), mesh = item.fam ? item.fam.body : equipmentItem(kind, v).body;
      return { mesh, ports: built.ports.map((p) => ({ ...p, at: p.at.slice(), axis: p.axis.slice() })), w: built.w, d: built.d, h: built.h };
    }
    if (item.fam) return { mesh: item.fam.body, ports: item.fam.ports.map((p) => ({ name: p.name, kind: p.kind, system: p.system, direction: p.direction, at: [p.x, p.y, p.z], axis: p.axis.slice() })), ...extent(item.fam.body) };
    const s = item.type === 'inline' ? inlineShape(item.kind) : item.type === 'run' ? runShape(item, values || defaultsOf(item)) : fittingShape(item.kind, values || defaultsOf(item));
    return { ...s, ...extent(s.mesh) };
  } catch (e) { return null; }
}

// ---- size and capacity ----
const REFRIGERANT = new Set(['refl', 'refg', 'refs', 'refd', 'refh']);
function builtOf(item, values) { try { return buildEquipment(item.fam ? 'oem' : item.kind, values).built; } catch (e) { return null; } }
const portSize = (p) => (REFRIGERANT.has(p.system) ? null : p.kind === 'pipe' ? (p.nominal ? 'p:' + p.nominal : null) : p.shape === 'round' ? 'd:' + Math.round(p.size) : null);
export function sizesOf(item, values = defaultsOf(item)) {
  if (item.type === 'equipment') return [...new Set((builtOf(item, values)?.ports || []).map(portSize).filter(Boolean))];
  if (item.fam) return [...new Set(item.fam.ports.map((p) => (p.kind === 'pipe' ? (p.nominal ? 'p:' + p.nominal : null) : p.shape === 'round' ? 'd:' + Math.round(p.size) : null)).filter(Boolean))];
  if (item.type === 'run') return item.kind === 'pipe' ? ['p:' + values.size] : item.kind === 'duct-rect' ? [] : ['d:' + values.w];
  return [];
}
/** The values that give the item a connection of this size, or null when it has none. Valves and fittings take the run's size: every size. */
export function withSize(item, values, size) {
  if (!size) return values;
  if (item.type === 'inline' && !item.fam) return size[0] === (INLINE[item.kind].on === 'duct' ? 'd' : 'p') ? values : null;
  if (item.type === 'fitting') return values;
  if (sizesOf(item, values).includes(size)) return values;
  if (item.fam) return null;
  const [k, n] = size.split(':');
  if (item.type === 'run') return item.kind === 'pipe' && k === 'p' ? { ...values, size: n } : item.kind !== 'pipe' && item.kind !== 'duct-rect' && k === 'd' ? { ...values, w: Number(n) } : null;
  const keys = fieldsOf(item).filter(([key, type]) => (k === 'p' ? type === 'nps' : type === 'len' && ['neck', 'inlet', 'diameter'].includes(key))).map(([key]) => key);
  const order = ['size', 'coil', 'main', 'heat', 'dhw', 'neck', 'inlet', 'diameter'];
  keys.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  for (const key of keys) {
    const v = { ...values, [key]: k === 'p' ? n : Number(n) };
    if (sizesOf(item, v).includes(size)) return v;
  }
  return null;
}
const capKey = (item) => fieldsOf(item).find(([k, t]) => (k === 'capacity' || k === 'load') && t.startsWith('choice:'));
export function capacitiesOf(item) { const f = capKey(item); return f ? f[1].slice(7).split(',') : []; }
export const withCapacity = (item, values, kw) => (!kw ? values : capacitiesOf(item).includes(kw) ? { ...values, [capKey(item)[0]]: kw } : null);

// ---- snapping a piece to a port ----
const opposed = (a, b) => !(a === 'in' && b === 'in') && !(a === 'out' && b === 'out');
export function mate(item, values, target, rot0 = 0) {
  if (item.type !== 'equipment') return null;
  const want = target.kind === 'pipe' ? (target.nominal ? 'p:' + target.nominal : null) : 'd:' + Math.round(target.size);
  let v = (want && withSize(item, values, want)) || values;
  const vertical = Math.abs(target.axis[2]) > 0.5;
  const pick = (vals) => {
    const built = builtOf(item, vals);
    if (!built) return null;
    const c = built.ports.filter((p) => p.kind === target.kind && (joinAny() || systemsFit(target.kind, p.system, target.system)) && opposed(p.direction, target.direction)
      && (vertical ? p.axis[2] * target.axis[2] < -0.5 : Math.abs(p.axis[2]) < 0.5));
    c.sort((a, b) => Math.abs(a.size - target.size) - Math.abs(b.size - target.size));
    return c[0] || null;
  };
  let p = pick(v);
  // a piece that can be set to the port's service (a pump, a radiator, a diffuser) takes it
  if (!p && target.system && !item.fam) {
    const f = fieldsOf(item).find(([, t]) => t === 'sys:' + target.kind);
    if (f) { const v2 = { ...v, [f[0]]: target.system }; p = pick(v2); if (p) v = v2; }
  }
  if (!p) return null;
  const rot = vertical ? rot0 : (((Math.atan2(-target.axis[1], -target.axis[0]) - Math.atan2(p.axis[1], p.axis[0])) / D2R) % 360 + 360) % 360;
  const c = Math.cos(rot * D2R), s = Math.sin(rot * D2R), r3 = (x) => Math.round(x * 1000) / 1000;
  return { x: r3(target.at[0] - (p.at[0] * c - p.at[1] * s)), y: r3(target.at[1] - (p.at[0] * s + p.at[1] * c)), z: r3(target.at[2] - p.at[2]), rot: r3(rot), values: v, port: p.name };
}

// ---- runs ----
export function splitRun(run, s) {
  const V = runVertices(run), P = run.points;
  if (V.length !== P.length) return null;
  let at = 0, plan = 0;
  for (let i = 0; i + 1 < V.length; i++) {
    const a = V[i], b = V[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (s > at + L) { at += L; plan += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); continue; }
    const t = L ? (s - at) / L : 0;
    if (s <= 1 || (i === V.length - 2 && t > 0.999)) return null;
    const q = [0, 1, 2].map((k) => P[i][k] + (P[i + 1][k] - P[i][k]) * t);
    // the far part falls from the cut on, so it starts where the fall has brought the pipe
    const fall = (run.slope || 0) * (plan + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]));
    const down = (p) => [p[0], p[1], p[2] - fall];
    return {
      a: { points: [...P.slice(0, i + 1), q], valves: (run.valves || []).filter((x) => x.s < s), ends: [run.ends?.[0] || null, null] },
      b: { points: [down(q), ...P.slice(i + 1).map(down)], valves: (run.valves || []).filter((x) => x.s >= s).map((x) => ({ ...x, s: x.s - s })), ends: [null, run.ends?.[1] || null] },
    };
  }
  return null;
}
export function elbowPoints(run, end, angle, sign, len) {
  const P = run.points, p = end ? P.at(-1) : P[0], prev = end ? P.at(-2) : P[1];
  if (!prev) return null;
  const dx = p[0] - prev[0], dy = p[1] - prev[1], l = Math.hypot(dx, dy);
  if (l < 1) return null;   // a riser: there is no side to turn to on the plan
  const a = Math.atan2(dy, dx) + sign * angle * D2R;
  const q = [Math.round(p[0] + Math.cos(a) * len), Math.round(p[1] + Math.sin(a) * len), p[2]];
  return end ? [...P, q] : [q, ...P];
}
