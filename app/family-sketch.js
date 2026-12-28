/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-sketch.js — relations and dimensions on a family's sketch (MW.1536). No DOM: bin/test-bimcraft.mjs --famsketch runs it.
 *
 * An extrusion or revolve may hold, beside its profile (whose typed numbers are the last solved ones):
 *   guides: [[u0, v0, u1, v1]…]   construction lines: not part of the solid, relations may use them
 *   cons:   [{ id, t, r: [ref…], val?: number | formula, locked?, show?: true (shows only), sign?, dirs?, dir? }]
 *           t = dist | radius | angle | align | eqspace | equal | horizontal | vertical | parallel | perpendicular | coincident | tangent
 *           ref = 'v3' (point) · 's2' (the edge after point 2) · 'g0' (guide line) · 'g0a' / 'g0b' (its ends) · 'pl:Name'
 *                 (reference plane) · 'au' / 'av' (the lines through the origin: u = 0 upright, v = 0 level)
 * A point typed as a formula is held by it. Values are mm and degrees. The solver is gsolve.js (shared with CadCraft).
 *
 *   state = { pts: [[u, v, bulge]], lit: [[bool, bool]], planes: [{ name, axis, at }], env: { name → number } }
 *   solve(solid, state) → { ok, pts, guides, failed: [con id] }
 */
import { solveSystem, analyze, refKind } from './gsolve.js';
import { parse, evaluate } from './expr.js';
import { t as tr } from './i18n.js';

export const PLANE_UV = { xy: ['x', 'y'], xz: ['x', 'z'], yz: ['y', 'z'] };
export const CON_TYPES = ['dist', 'radius', 'angle', 'align', 'eqspace', 'equal', 'horizontal', 'vertical', 'parallel', 'perpendicular', 'coincident', 'tangent'];
export const VALUED = ['dist', 'radius', 'angle'];
export const SK_LIMITS = { cons: 200, guides: 40, refs: 40 };
const REF_RE = /^(?:[vs]\d{1,3}|g\d{1,2}[ab]?|au|av|pl:[A-Za-z_][A-Za-z0-9_]{0,39})$/;
const ID_RE = /^c\d{1,5}$/;
const copy = (x) => JSON.parse(JSON.stringify(x));
const clean = (x) => { const r = Math.round(x * 1e6) / 1e6; return Object.is(r, -0) ? 0 : r; };   // to a nanometre: past the solver's tolerance

export const hasSketch = (s) => !!((s.cons && s.cons.length) || (s.guides && s.guides.length));

/** The relations and guides of a recipe solid as untrusted data: what reads is kept. */
export function readSketch(s) {
  const out = {};
  const guides = (Array.isArray(s.guides) ? s.guides : []).slice(0, SK_LIMITS.guides).filter((g) => Array.isArray(g) && g.length === 4 && g.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e7)).map((g) => g.slice());
  if (guides.length) out.guides = guides;
  const cons = [], seen = new Set();
  for (const c of (Array.isArray(s.cons) ? s.cons : []).slice(0, SK_LIMITS.cons)) {
    if (!c || typeof c !== 'object' || !CON_TYPES.includes(c.t) || typeof c.id !== 'string' || !ID_RE.test(c.id) || seen.has(c.id)) continue;
    if (!Array.isArray(c.r) || !c.r.length || c.r.length > SK_LIMITS.refs || !c.r.every((q) => typeof q === 'string' && REF_RE.test(q))) continue;
    seen.add(c.id);
    const k = { id: c.id, t: c.t, r: c.r.slice() };
    if (VALUED.includes(c.t)) {
      if (typeof c.val === 'number' && Number.isFinite(c.val) && Math.abs(c.val) <= 1e7) k.val = c.val;
      else if (typeof c.val === 'string' && c.val.trim() && c.val.length <= 200) k.val = c.val.trim();
      else if (!c.show) continue;
    }
    if (c.locked === true) k.locked = true;
    if (c.show === true && VALUED.includes(c.t)) k.show = true;
    if (c.sign === -1 || c.sign === 1) k.sign = c.sign;
    if (Array.isArray(c.dirs) && c.dirs.length === 2 && c.dirs.every((d) => d === 1 || d === -1)) k.dirs = c.dirs.slice();
    if (Array.isArray(c.dir) && c.dir.length === 2 && c.dir.every(Number.isFinite)) k.dir = c.dir.slice();
    cons.push(k);
  }
  if (cons.length) out.cons = cons;
  return out;
}

/** The planes that show as lines in a sketch on this profile plane: axis 'u' is an upright line u = at, 'v' a level one. */
export function planeLines(solid, planes) {
  const [au, av] = PLANE_UV[solid.plane] || PLANE_UV.xy;
  return (planes || []).filter((p) => p.axis === au || p.axis === av).map((p) => ({ name: p.name, axis: p.axis === au ? 'u' : 'v', at: p.at }));
}

/** A ref string → the solver's { e, k }. */
function fix(q) {
  if (q[0] === 'v' || q[0] === 's') return { e: 'p', k: q };
  if (q === 'au' || q === 'av' || q.startsWith('pl:')) return { e: q, k: 'L' };
  const m = /^g(\d+)([ab]?)$/.exec(q);
  return { e: 'g' + m[1], k: m[2] === 'a' ? 'p1' : m[2] === 'b' ? 'p2' : 'L' };
}
export const vref = (i) => 'v' + i;
export const vindex = (q) => (/^v\d+$/.test(q) ? Number(q.slice(1)) : -1);
export const sindex = (q) => (/^s\d+$/.test(q) ? Number(q.slice(1)) : -1);

function ents(solid, state) {
  const bvar = new Set();
  const segs = state.pts.length;
  for (const c of solid.cons || []) {
    if (c.show || (c.t !== 'radius' && c.t !== 'equal' && c.t !== 'tangent')) continue;   // these may need the arc's bulge to move
    for (const q of c.r) { const i = sindex(q); if (i >= 0 && i < segs && state.pts[i][2]) bvar.add(i); }
  }
  const map = new Map();
  map.set('p', { id: 'p', type: 'poly', closed: !solid.thin, pts: state.pts.map((p) => ({ x: p[0], y: p[1], b: p[2] || 0 })), ...(bvar.size ? { bvar: [...bvar] } : {}) });
  (solid.guides || []).forEach((g, i) => map.set('g' + i, { id: 'g' + i, type: 'line', x1: g[0], y1: g[1], x2: g[2], y2: g[3] }));
  const span = 1000;
  const line = (id, axis, at) => map.set(id, axis === 'u' ? { id, type: 'line', x1: at, y1: -span, x2: at, y2: span } : { id, type: 'line', x1: -span, y1: at, x2: span, y2: at });
  line('au', 'u', 0); line('av', 'v', 0);
  for (const p of planeLines(solid, state.planes)) line('pl:' + p.name, p.axis, p.at);
  return map;
}
/** Fields no solve may move: planes, the origin lines, points held by a formula. */
function pins(map, state) {
  const out = new Set();
  for (const [id] of map) if (id === 'au' || id === 'av' || id.startsWith('pl:')) for (const f of ['x1', 'y1', 'x2', 'y2']) out.add(id + '|' + f);
  (state.lit || []).forEach(([u, v], i) => { if (!u) out.add('p|' + i + 'x'); if (!v) out.add('p|' + i + 'y'); });
  return out;
}

/** A relation's value as a number (throws on a formula that does not read). */
export function valueOf(c, env) {
  if (typeof c.val === 'number') return c.val;
  const p = parse(c.val, null);
  if (!p.ok) throw new Error(p.error);
  return evaluate(p.ast, env, {});
}

const mapKind = (map, q) => { const s = fix(q), e = map.get(s.e); return e ? refKind(e, s.k) : null; };
/** 'P' point · 'L' straight line · 'R' arc, or null when the ref names nothing. */
export const kindOfRef = (solid, state, q) => mapKind(ents(solid, state), q);

/** One stored relation → the solver's constraint, or null when a ref it names is gone. */
function toSolver(c, map, state, override) {
  const kinds = c.r.map((q) => mapKind(map, q));
  if (kinds.some((k) => !k)) return null;
  const refs = c.r.map(fix);
  const base = { id: c.id, locked: !!c.locked, sign: c.sign || 1 };
  const ends = (q) => {
    const i = sindex(q);
    if (i >= 0) return [{ e: 'p', k: 'v' + i }, { e: 'p', k: 'v' + ((i + 1) % state.pts.length) }];
    const s = fix(q);
    return [{ e: s.e, k: 'p1' }, { e: s.e, k: 'p2' }];
  };
  let value;
  if (VALUED.includes(c.t)) {
    value = override && override.has(c.id) ? override.get(c.id) : valueOf(c, state.env);
    if (!Number.isFinite(value) || (c.t !== 'angle' && !(value >= 0)) || (c.t === 'radius' && !(value > 0))) return { bad: true, id: c.id };
  }
  switch (c.t) {
    case 'dist':
      if (refs.length === 1) return { ...base, type: 'dist', refs: ends(c.r[0]), value };
      if (kinds[0] === 'L' && kinds[1] === 'P') return { ...base, type: 'dist', refs: [refs[1], refs[0]], value };
      return { ...base, type: 'dist', refs, value };
    case 'radius': return { ...base, type: 'radius', refs: [refs[0]], value };
    case 'angle': return { ...base, type: 'angle', refs, value, dirs: c.dirs || [1, 1] };
    case 'align':
      // r = [what is aligned, what it is aligned to]
      if (kinds[0] === 'P') return { ...base, type: 'coincident', refs };
      return { ...base, type: 'collinear', refs: [refs[1], refs[0]] };
    case 'eqspace': return { ...base, type: 'eqspace', refs, dir: c.dir || [1, 0] };
    case 'coincident': return { ...base, type: 'coincident', refs: kinds[0] === 'P' ? refs : [refs[1], refs[0]] };
    case 'tangent': {
      const l = kinds[0] === 'L' ? 0 : 1, line = c.r[l], arc = c.r[1 - l], i = sindex(line), j = sindex(arc), n = state.pts.length;
      let joint = null;
      const open = map.get('p')?.closed === false;   // MW.1802: an open line's ends do not join
      if (i >= 0 && j >= 0) joint = (i + 1) % n === j && !(open && j === 0) ? j : (j + 1) % n === i && !(open && i === 0) ? i : null;
      return { ...base, type: 'tangent', refs: [refs[l], refs[1 - l], ...(joint === null ? [] : [{ e: 'p', k: 'v' + joint }])] };
    }
    default: return { ...base, type: c.t, refs };
  }
}

function system(solid, state, override) {
  const map = ents(solid, state), cons = [], failed = [];
  for (const c of solid.cons || []) {
    if (c.show) continue;
    let k = null;
    try { k = toSolver(c, map, state, override); } catch (e) { failed.push(c.id); continue; }
    if (!k) continue;
    if (k.bad) failed.push(k.id); else cons.push(k);
  }
  return { map, cons, failed, pinned: pins(map, state) };
}

const ptsOf = (e, state) => e.pts.map((p, i) => [clean(p.x), clean(p.y), e.pts[i].b ? Math.round(p.b * 1e12) / 1e12 : 0]);
function solveOnce(solid, state, override, extraPins) {
  const S = system(solid, state, override);
  if (S.failed.length) return { ok: false, failed: S.failed };
  if (extraPins) for (const p of extraPins) S.pinned.add(p);
  const r = solveSystem(S.cons, (id) => S.map.get(id), { pinned: S.pinned, maxIter: 80 });
  if (!r.ok) return { ok: false, failed: r.worst };
  const get = (id) => r.updates.get(id) || S.map.get(id);
  const poly = get('p');
  const pts = ptsOf(poly, state);
  if (pts.some((p, i) => (p[2] === 0) !== !(state.pts[i][2]) || Math.abs(p[2]) > 10)) return { ok: false, failed: S.cons.filter((c) => c.type === 'radius').map((c) => c.id) };
  const guides = (solid.guides || []).map((g, i) => { const e = get('g' + i); return [clean(e.x1), clean(e.y1), clean(e.x2), clean(e.y2)]; });
  return { ok: true, pts, guides, failed: [] };
}

/** Solve from the last solved points. A jump too far for one go is walked to in steps from the values measured now. */
export function solve(solid, state, { extraPins = null } = {}) {
  const first = solveOnce(solid, state, null, extraPins);
  if (first.ok) return first;
  const live = (solid.cons || []).filter((c) => VALUED.includes(c.t) && !c.show);
  if (!live.length) return first;
  let target;
  try { target = new Map(live.map((c) => [c.id, valueOf(c, state.env)])); } catch (e) { return first; }
  const from = new Map(live.map((c) => [c.id, measure(solid, state, c) ?? target.get(c.id)]));
  let cur = { ...state }, s = { ...solid };
  for (let k = 1; k <= 12; k++) {
    const step = new Map(live.map((c) => [c.id, from.get(c.id) + (target.get(c.id) - from.get(c.id)) * (k / 12)]));
    const r = solveOnce(s, cur, step, extraPins);
    if (!r.ok) return first;
    cur = { ...cur, pts: r.pts }; s = { ...s, guides: r.guides };
    if (k === 12) return r;
  }
  return first;
}

/** What a dimension measures on the points as they are (mm or degrees), or null. */
export function measure(solid, state, c) {
  const map = ents(solid, state);
  const at = (q) => {
    const s = fix(q), e = map.get(s.e);
    if (!e) return null;
    if (e.type === 'line') {
      const a = [e.x1, e.y1], b = [e.x2, e.y2];
      return s.k === 'p1' ? { p: a } : s.k === 'p2' ? { p: b } : { l: [a, b] };
    }
    const i = Number(s.k.slice(1)), n = e.pts.length, A = e.pts[i], B = e.pts[(i + 1) % n];
    if (!A) return null;
    if (s.k[0] === 'v') return { p: [A.x, A.y] };
    return { l: [[A.x, A.y], [B.x, B.y]], b: A.b || 0 };
  };
  const g = c.r.map(at);
  if (g.some((x) => !x)) return null;
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const sd = (p, [a, b]) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / (len(a, b) || 1);
  if (c.t === 'radius') {
    if (!g[0].b) return null;
    return Math.abs(len(...g[0].l) / (2 * Math.sin(2 * Math.atan(g[0].b))));
  }
  if (c.t === 'angle') {
    if (!g[0].l || !g[1].l) return null;
    const [s1, s2] = c.dirs || [1, 1];
    const u = [(g[0].l[1][0] - g[0].l[0][0]) * s1, (g[0].l[1][1] - g[0].l[0][1]) * s1], v = [(g[1].l[1][0] - g[1].l[0][0]) * s2, (g[1].l[1][1] - g[1].l[0][1]) * s2];
    return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI;
  }
  if (g.length === 1) return g[0].l ? len(...g[0].l) : null;
  if (g[0].p && g[1].p) return len(g[0].p, g[1].p);
  if (g[0].p) return Math.abs(sd(g[0].p, g[1].l));
  if (g[1].p) return Math.abs(sd(g[1].p, g[0].l));
  return Math.abs(sd(g[1].l[0], g[0].l));
}

// ======================================================================================================== words
/** A relation in words: "dimension W (600)", "angle 60°", "equal spacing". */
export function conName(c, env = null) {
  const type = tr('fam.sk.t.' + c.t);
  if (!VALUED.includes(c.t) || c.val === undefined) return type;
  const unit = c.t === 'angle' ? '°' : '';
  if (typeof c.val === 'number') return type + ' ' + clean(c.val) + unit;
  let now = null;
  try { now = env ? clean(valueOf(c, env)) : null; } catch (e) { now = null; }
  return type + ' ' + c.val + (now === null ? '' : ' (' + now + unit + ')');
}
export const conNames = (cons, ids, env) => (ids || []).map((id) => cons.find((c) => c.id === id)).filter(Boolean).map((c) => conName(c, env)).join(', ');

// ======================================================================================================== editing
const freeId = (solid) => { const have = new Set((solid.cons || []).map((c) => c.id)); for (let i = 1; ; i++) if (!have.has('c' + i)) return 'c' + i; };

/** Level and upright edges and guides are kept so from the first relation of a sketch on. */
export function levelCons(solid, state) {
  if ((solid.cons || []).length) return [];
  const out = [];
  let n = 1;
  const add = (ref, du, dv) => {
    if (Math.abs(dv) < 1e-9 && Math.abs(du) > 1e-9) out.push({ id: 'c' + n++, t: 'horizontal', r: [ref] });
    else if (Math.abs(du) < 1e-9 && Math.abs(dv) > 1e-9) out.push({ id: 'c' + n++, t: 'vertical', r: [ref] });
  };
  state.pts.forEach((p, i) => { const q = state.pts[(i + 1) % state.pts.length]; if (!p[2] && !(solid.thin && i === state.pts.length - 1)) add('s' + i, q[0] - p[0], q[1] - p[1]); });
  (solid.guides || []).forEach((g, i) => add('g' + i, g[2] - g[0], g[3] - g[1]));
  return out;
}

/** The parts of a new relation that come from the picks as they stand now (signs, directions, the measured value). */
export function makeCon(solid, state, t, refs) {
  const map = ents(solid, state), kinds = refs.map((q) => mapKind(map, q));
  if (!CON_TYPES.includes(t) || kinds.some((k) => !k) || new Set(refs).size !== refs.length) return null;
  const n = kinds.length, is = (...w) => n === w.length && w.every((k, i) => kinds[i] === k);
  const isRef = (q) => q === 'au' || q === 'av' || q.startsWith('pl:');
  let r = refs.slice();
  const c = { id: '', t, r };
  if (t === 'dist' && is('L', 'L')) {   // the gap between two edges is only one number when they run the same way
    const dir = (q) => { const x = fix(q), e = map.get(x.e); if (e.type === 'line') return [e.x2 - e.x1, e.y2 - e.y1]; const i = Number(x.k.slice(1)), A = e.pts[i], B = e.pts[(i + 1) % e.pts.length]; return [B.x - A.x, B.y - A.y]; };
    const u = dir(refs[0]), v = dir(refs[1]);
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-6 * Math.hypot(...u) * Math.hypot(...v)) return null;
  }
  const okay = {
    dist: is('L') || is('P', 'P') || is('P', 'L') || is('L', 'P') || is('L', 'L'),
    radius: is('R'),
    angle: is('L', 'L'),
    align: is('P', 'L') || is('L', 'P') || is('L', 'L'),
    eqspace: n >= 3 && kinds.every((k) => k === 'P' || k === 'L'),
    equal: is('L', 'L') || is('R', 'R'),
    horizontal: is('L') || is('P', 'P'), vertical: is('L') || is('P', 'P'),
    parallel: is('L', 'L'), perpendicular: is('L', 'L'),
    coincident: is('P', 'P') || is('P', 'L') || is('L', 'P') || is('P', 'R') || is('R', 'P'),
    tangent: is('L', 'R') || is('R', 'L'),
  }[t];
  if (!okay) return null;
  const seg = (q) => {
    const s = fix(q), e = map.get(s.e);
    if (e.type === 'line') return [[e.x1, e.y1], [e.x2, e.y2]];
    const i = Number(s.k.slice(1)), B = e.pts[(i + 1) % e.pts.length];
    return [[e.pts[i].x, e.pts[i].y], [B.x, B.y]];
  };
  const pt = (q) => { const s = fix(q), e = map.get(s.e); if (e.type === 'line') return s.k === 'p2' ? [e.x2, e.y2] : [e.x1, e.y1]; const p = e.pts[Number(s.k.slice(1))]; return [p.x, p.y]; };
  const side = (p, [a, b]) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0 ? -1 : 1);
  if (t === 'align') {
    // the reference (plane, origin line) is what the other is moved onto; between two edges the first pick is the one that stays
    if (kinds[0] === 'P') { /* point, line */ } else if (kinds[1] === 'P') r = [r[1], r[0]];
    else if (isRef(r[0]) || !isRef(r[1])) r = [r[1], r[0]];
    c.r = r;
  }
  if (t === 'dist') {
    if (is('L', 'P')) r = [r[1], r[0]];
    if (is('L', 'L') && isRef(r[1]) && !isRef(r[0])) r = [r[1], r[0]];
    c.r = r;
    if (r.length === 2) {
      const k = r.map((q) => mapKind(map, q));
      if (k[0] === 'P' && k[1] === 'L') c.sign = side(pt(r[0]), seg(r[1]));
      else if (k[0] === 'L') c.sign = side(seg(r[1])[0], seg(r[0]));
    }
  }
  if (t === 'angle') {
    const a = seg(r[0]), b = seg(r[1]);
    // both edges are read away from the end they share (or are nearest at)
    let best = null;
    for (const i of [0, 1]) for (const j of [0, 1]) { const d = Math.hypot(a[i][0] - b[j][0], a[i][1] - b[j][1]); if (!best || d < best.d - 1e-9) best = { d, i, j }; }
    c.dirs = [best.i ? -1 : 1, best.j ? -1 : 1];
    const u = [(a[1][0] - a[0][0]) * c.dirs[0], (a[1][1] - a[0][1]) * c.dirs[0]], v = [(b[1][0] - b[0][0]) * c.dirs[1], (b[1][1] - b[0][1]) * c.dirs[1]];
    c.sign = u[0] * v[1] - u[1] * v[0] < 0 ? -1 : 1;
  }
  if (t === 'eqspace') {
    const mid = (q, k) => (k === 'P' ? pt(q) : seg(q)[0].map((x, i) => (x + seg(q)[1][i]) / 2));
    const li = kinds.indexOf('L');
    let d;
    if (li >= 0) { const [a, b] = seg(r[li]); d = [-(b[1] - a[1]), b[0] - a[0]]; }
    else { const a = pt(r[0]), far = r.map((q) => pt(q)).reduce((m, p) => (Math.hypot(p[0] - a[0], p[1] - a[1]) > Math.hypot(m[0] - a[0], m[1] - a[1]) ? p : m), a); d = [far[0] - a[0], far[1] - a[1]]; }
    const l = Math.hypot(d[0], d[1]) || 1;
    c.dir = [Math.abs(d[0]) >= Math.abs(d[1]) ? d[0] / l * Math.sign(d[0] || 1) : d[0] / l * Math.sign(d[1] || 1), Math.abs(d[0]) >= Math.abs(d[1]) ? d[1] / l * Math.sign(d[0] || 1) : d[1] / l * Math.sign(d[1] || 1)].map(clean);
    const pos = (q) => { const m = mid(q, mapKind(map, q)); return m[0] * c.dir[0] + m[1] * c.dir[1]; };
    c.r = r.slice().sort((a, b) => pos(a) - pos(b));   // in order along the way they are spaced
  }
  if (VALUED.includes(t)) {
    const m = measure(solid, state, c);
    if (m === null) return null;
    c.val = clean(m);
  }
  return c;
}

/** analyze with what is pinned held: a fix per pinned entity or point. */
export function info(solid, state) {
  const S = system(solid, state, null);
  const held = [];
  for (const [id, e] of S.map) {
    const fixed = {};
    if (e.type === 'line') for (const f of ['x1', 'y1', 'x2', 'y2']) if (S.pinned.has(id + '|' + f)) fixed[f] = e[f];
    if (Object.keys(fixed).length) held.push({ id: '!' + id, type: 'fix', refs: [{ e: id, k: '*' }], fixed, locked: true });
  }
  (state.lit || []).forEach(([u, v], i) => {
    const fixed = {};
    if (!u) fixed[i + 'x'] = state.pts[i][0];
    if (!v) fixed[i + 'y'] = state.pts[i][1];
    if (Object.keys(fixed).length) held.push({ id: '!v' + i, type: 'fix', refs: [{ e: 'p', k: '*' }], fixed, locked: true });
  });
  const a = analyze([...held, ...S.cons], (id) => S.map.get(id));
  return { dof: a.dof, fixed: a.fixed, independent: a.independent, conflicts: a.conflicts.filter((x) => x[0] !== '!'), bad: S.failed };
}

/**
 * A new (or changed) relation tried on the sketch: { ok, solid, state } with the solved points, or
 * { ok: false, why: 'implied' | 'conflict', with: [con id] } naming the ones it cannot live beside.
 */
export function tryCon(solid, state, con, { replace = null } = {}) {
  const autos = levelCons(solid, state);
  let base = [...(solid.cons || []), ...autos];
  const c = { ...con, id: replace || freeId({ cons: base }) };
  const cons = replace ? base.map((x) => (x.id === replace ? c : x)) : [...base, c];
  if (cons.length > SK_LIMITS.cons) return { ok: false, why: 'many', with: [] };
  const s = { ...solid, cons };
  if (c.show) return { ok: true, solid: s, state, id: c.id };
  const attempt = (list) => {
    const cand = { ...solid, cons: list };
    const r = solve(cand, state);
    if (!r.ok) return { ok: false, why: 'conflict' };
    const next = { ...state, pts: r.pts };
    // the new one last: implied when none of its equations adds anything
    const order = [...list.filter((x) => x.id !== c.id), list.find((x) => x.id === c.id)];
    const j = info({ ...cand, cons: order.map((x) => ({ ...x, locked: x.id === c.id ? false : x.locked })), guides: r.guides }, next);
    if (!j.independent.has(c.id)) return { ok: false, why: 'implied' };
    return { ok: true, r, next };
  };
  const got = attempt(cons);
  if (got.ok) return { ok: true, solid: { ...solid, cons, ...(got.r.guides.length ? { guides: got.r.guides } : {}) }, state: got.next, id: c.id };
  const against = cons.filter((x) => x.id !== c.id && !x.show && attempt(cons.filter((y) => y.id !== x.id)).ok);
  const named = against.filter((x) => VALUED.includes(x.t));
  return { ok: false, why: got.why, with: (named.length ? named : against).map((x) => x.id), cons: base, con: c };
}

/** Why a point will not drag: the locked dimensions on it, else (when nothing is free) the relations on it. */
export function holders(solid, state, ref) {
  const i = vindex(ref), n = state.pts.length;
  const touches = (c) => c.r.some((q) => q === ref || (i >= 0 && (sindex(q) === i || sindex(q) === (i - 1 + n) % n)));
  const mine = (solid.cons || []).filter((c) => !c.show && touches(c));
  const locked = mine.filter((c) => c.locked && c.t === 'dist');
  if (locked.length) return locked.map((c) => c.id);
  const g = /^g(\d+)([ab])$/.exec(ref);
  const inf = info(solid, state);
  const keys = g ? (g[2] === 'a' ? ['g' + g[1] + '|x1', 'g' + g[1] + '|y1'] : ['g' + g[1] + '|x2', 'g' + g[1] + '|y2']) : ['p|' + i + 'x', 'p|' + i + 'y'];
  if (keys.every((k) => inf.fixed.has(k))) {
    const lk = mine.filter((c) => c.locked);
    const list = lk.length ? lk : mine.filter((c) => VALUED.includes(c.t) || c.t === 'align');
    return (list.length ? list : (solid.cons || []).filter((c) => c.locked || VALUED.includes(c.t) || c.t === 'align')).map((c) => c.id);
  }
  return null;
}

/** A point dragged to (u, v): what the relations allow. { ok, pts, guides } | { ok: false, held: [con id] }. */
export function drag(solid, state, ref, to) {
  const held = holders(solid, state, ref);
  if (held) return { ok: false, held };
  const g = /^g(\d+)([ab])$/.exec(ref), i = vindex(ref);
  let s = solid, next = state, keys;
  if (g) {
    const gi = Number(g[1]), o = g[2] === 'a' ? 0 : 2;
    const guides = copy(solid.guides); guides[gi][o] = to[0]; guides[gi][o + 1] = to[1];
    s = { ...solid, guides };
    keys = ['g' + gi + '|x' + (o / 2 + 1), 'g' + gi + '|y' + (o / 2 + 1)];
  } else {
    const [lu, lv] = state.lit?.[i] || [true, true];
    next = { ...state, pts: state.pts.map((p, k) => (k === i ? [lu ? to[0] : p[0], lv ? to[1] : p[1], p[2]] : p)) };
    keys = ['p|' + i + 'x', 'p|' + i + 'y'];
  }
  let r = solveOnce(s, next, null, keys);
  if (!r.ok) r = solveOnce(s, next, null, null);
  return r.ok ? r : { ok: false, held: (solid.cons || []).filter((c) => VALUED.includes(c.t) || c.t === 'align').map((c) => c.id) };
}

// ======================================================================================================== the points change
/** Point put after point i (n points before): refs move along; a length on the split edge becomes the two ends' distance. */
export function remapInsert(cons, i, n, open = false) {   // open (MW.1802): a line has no segment from its last point back
  const out = [];
  const shift = (q) => {
    const v = vindex(q), s = sindex(q);
    if (v >= 0) return vref(v > i ? v + 1 : v);
    if (s >= 0) return 's' + (s > i ? s + 1 : s);
    return q;
  };
  for (const c of cons) {
    if (c.t === 'dist' && c.r.length === 1 && sindex(c.r[0]) === i) { out.push({ ...c, r: [vref(i), vref(!open && i + 2 > n ? 0 : i + 2)] }); continue; }
    out.push({ ...c, r: c.r.map(shift) });
  }
  return out;
}
/** Point i taken out (n points before): the relations on it, and on the two edges that met there, go. */
export function remapRemove(cons, i, n, open = false) {
  const before = open ? i - 1 : (i - 1 + n) % n;
  const out = [], gone = [];
  for (const c of cons) {
    if (c.r.some((q) => vindex(q) === i || sindex(q) === i || (before >= 0 && sindex(q) === before))) { gone.push(c); continue; }
    out.push({ ...c, r: c.r.map((q) => { const v = vindex(q), s = sindex(q); return v > i ? vref(v - 1) : s > i ? 's' + (s - 1) : q; }) });
  }
  return { cons: out, gone };
}
/** A guide taken out: its relations go, later guides move down. */
export function removeGuide(solid, g) {
  const re = /^g(\d+)([ab]?)$/;
  const cons = [], gone = [];
  for (const c of solid.cons || []) {
    if (c.r.some((q) => Number(re.exec(q)?.[1] ?? -1) === g)) { gone.push(c); continue; }
    cons.push({ ...c, r: c.r.map((q) => { const m = re.exec(q); return m && Number(m[1]) > g ? 'g' + (Number(m[1]) - 1) + m[2] : q; }) });
  }
  return { guides: (solid.guides || []).filter((x, i) => i !== g), cons, gone };
}
