/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hanger-geom.js — where a shared hanger stands and what it is made of (FX.855). DOM-free (tested in Node).
 *
 * A hanger is one station across one or more pipe and duct runs of one level: a point O on its anchor run, the services' direction d there, and
 * n = d turned a quarter turn left. Local axes: x along the services, y = v across them, z up with 0 at the TOP of the channel.
 *
 *   ARRANGEMENTS = rod (one rod and a clamp) · trapeze (two rods) · wall (a cantilever) · floor (two posts)
 *   cleanDef(raw) · crossing(run, O, d) → { s, v, z } | null
 *   build(def, runs: Map(guid → run), others: all runs) → { ok, error, O, d, angle, zTop, services[], missing[], channel, rods[], posts[], wallV }
 *   meshes(geom, def) → [{ role, mesh: { positions, indices } }]
 *   partsOf(geom, def) → [{ key, part, size, qty, length (mm), mass (kg | null), note }]
 *   signature(geom, def) · marksFor(list) · stationsFor(runs, opts) → [{ run, s, runs: [guid] }]
 */
import { t } from './core.js';
import { atS, runLength, meshOf } from './supports.js';
import { legs } from './support-place.js';
import { channelProps } from './hanger-calc.js';

export const ARRANGEMENTS = ['rod', 'trapeze', 'wall', 'floor'];
/** Starting dimensions only: they are drawing sizes for the person to replace with their own parts, not any maker's. */
export const DEFAULT_PARTS = {
  channel: { name: '', h: 41, b: 41, c: 10, t: 2.5, I: '', W: '', kgm: '' },
  rod: { size: 'M10', cls: '4.6', cut: true, As: '', fub: '' },
  clear: 50, inset: 50, plateA: 150, plateN: 1, anchors: 1,
};
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v, d, lo = -1e9, hi = 1e9) => { const n = Number(v); return v !== '' && v !== null && v !== undefined && fin(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const text = (v, n = 40) => (typeof v === 'string' ? v.slice(0, n) : '');
const opt = (v) => { const n = Number(v); return v !== '' && v !== null && v !== undefined && fin(n) && n > 0 ? n : ''; };

/** A hanger definition as the model keeps it: cleaned, never throws. */
export function cleanDef(r) {
  if (!r || !ARRANGEMENTS.includes(r.arr)) return null;
  const c = r.channel || {}, q = r.rod || {}, D = DEFAULT_PARTS;
  return {
    arr: r.arr, run: text(r.run), s: num(r.s, 0, 0), runs: [...new Set((Array.isArray(r.runs) ? r.runs : []).map((g) => text(g)).filter(Boolean))].slice(0, 40),
    top: num(r.top, 3500), floor: num(r.floor, 0), wallV: num(r.wallV, 0),
    clear: num(r.clear, D.clear, 0, 1000), inset: num(r.inset, D.inset, 0, 1000), plateA: num(r.plateA, D.plateA, 40, 1000), plateN: Math.round(num(r.plateN, D.plateN, 1, 4)), anchors: Math.round(num(r.anchors, D.anchors, 1, 8)),
    channel: { name: text(c.name), h: num(c.h, D.channel.h, 10, 500), b: num(c.b, D.channel.b, 10, 500), c: num(c.c, D.channel.c, 0, 250), t: num(c.t, D.channel.t, 0.5, 20), I: opt(c.I), W: opt(c.W), kgm: opt(c.kgm) },
    rod: { size: text(q.size, 8) || D.rod.size, cls: text(q.cls, 4) || D.rod.cls, cut: q.cut !== false, As: opt(q.As), fub: opt(q.fub) },
    mark: text(r.mark, 12),
  };
}

/** Half sizes of a service's section with its insulation (mm). */
export function halves(run) {
  const ti = Math.max(0, Number(run.insulation) || 0);
  if (run.kind === 'pipe') return { hw: run.od / 2 + ti, hh: run.od / 2 + ti };
  const h = run.shape === 'round' ? run.w : run.h;
  return { hw: run.w / 2 + ti, hh: h / 2 + ti };
}

/** Where a run crosses the plane through O square to d, on a level leg that runs the same way (within about 15 degrees): the nearest to O. */
export function crossing(run, O, d, reach = 6000) {
  const n = [-d[1], d[0]];
  let best = null;
  for (const l of legs(run.points)) {
    if (!l.horizontal) continue;
    const h = Math.hypot(l.d[0], l.d[1]);
    if (Math.abs(l.d[0] * d[0] + l.d[1] * d[1]) / h < 0.966) continue;
    const ua = (l.a[0] - O[0]) * d[0] + (l.a[1] - O[1]) * d[1], ub = (l.b[0] - O[0]) * d[0] + (l.b[1] - O[1]) * d[1];
    if (Math.min(ua, ub) > 0.5 || Math.max(ua, ub) < -0.5 || Math.abs(ub - ua) < 1e-6) continue;
    const f = Math.min(1, Math.max(0, -ua / (ub - ua)));
    const p = [0, 1, 2].map((i) => (l.a[i] || 0) + f * ((l.b[i] || 0) - (l.a[i] || 0)));
    const v = (p[0] - O[0]) * n[0] + (p[1] - O[1]) * n[1];
    if (Math.abs(v) <= reach && (!best || Math.abs(v) < Math.abs(best.v))) best = { s: l.s0 + f * (l.s1 - l.s0), v, z: p[2] };
  }
  return best;
}

const fail = (error, extra = {}) => ({ ok: false, error, ...extra, services: extra.services || [], missing: extra.missing || [], rods: [], posts: [] });

export function build(def, runs) {
  const anchor = runs.get(def.run);
  if (!anchor) return fail('norun');
  const L = runLength(anchor.points);
  if (def.s > L + 1) return fail('past');
  const at = atS(anchor.points, def.s), hd = Math.hypot(at.d[0], at.d[1]);
  if (hd < 0.87) return fail('riser');
  const d = [at.d[0] / hd, at.d[1] / hd], O = [at.p[0], at.p[1], at.p[2]];
  const services = [], missing = [];
  for (const g of def.runs.includes(def.run) ? def.runs : [def.run, ...def.runs]) {
    const run = runs.get(g);
    const x = run && run.storey === anchor.storey ? (g === def.run ? { s: def.s, v: 0, z: at.p[2] } : crossing(run, O, d)) : null;
    if (!x) { missing.push(g); continue; }
    services.push({ guid: g, run, s: x.s, v: x.v, z: x.z, ...halves(run) });
  }
  services.sort((a, b) => a.v - b.v);
  const base = { O, d, angle: (Math.atan2(d[1], d[0]) * 180) / Math.PI, services, missing, storey: anchor.storey };
  const ch = def.channel, zTop = Math.min(...services.map((s) => s.z - s.hh)), top = Math.max(...services.map((s) => s.z + s.hh));
  const lo = Math.min(...services.map((s) => s.v - s.hw)), hi = Math.max(...services.map((s) => s.v + s.hw));
  const out = { ok: true, error: '', ...base, zTop, channel: null, rods: [], posts: [] };
  if (def.arr === 'rod') {
    if (services.length !== 1 || (services[0].run.kind === 'duct' && services[0].run.shape !== 'round')) return fail('rodone', base);
    const sv = services[0];
    if (def.top <= sv.z + sv.hh) return fail('top', base);
    out.rods = [{ v: sv.v, z0: sv.z + sv.hh, z1: def.top }];
    return out;
  }
  if (def.arr === 'wall') {
    const W = def.wallV, left = W <= lo + 0.5, right = W >= hi - 0.5;
    if (!left && !right) return fail('wall', base);
    out.channel = left ? { v0: W, v1: hi + def.inset } : { v0: lo - def.inset, v1: W };
    out.wallV = W; out.dir = left ? 1 : -1;
    return out;
  }
  const a = lo - def.clear, b = hi + def.clear;
  out.channel = { v0: a - def.inset, v1: b + def.inset };
  if (def.arr === 'trapeze') {
    if (def.top <= top) return fail('top', base);
    out.rods = [a, b].map((v) => ({ v, z0: zTop - ch.h, z1: def.top }));
  } else {
    if (zTop - ch.h <= def.floor) return fail('floor', base);
    out.posts = [a, b].map((v) => ({ v, z0: def.floor, z1: zTop - ch.h }));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- bodies
/** A flat band around a circle in the v-z plane, `wid` along x: a pipe clamp. */
function ring(cv, cz, r0, r1, wid, sides = 16) {
  const positions = [], indices = [];
  for (const x of [-wid / 2, wid / 2]) for (const r of [r0, r1]) for (let i = 0; i < sides; i++) { const a = (i / sides) * 2 * Math.PI; positions.push(x, cv + r * Math.cos(a), cz + r * Math.sin(a)); }
  const id = (x, r, i) => (x * 2 + r) * sides + (i % sides);
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  for (let i = 0; i < sides; i++) {
    quad(id(0, 1, i), id(0, 1, i + 1), id(1, 1, i + 1), id(1, 1, i));
    quad(id(0, 0, i), id(1, 0, i), id(1, 0, i + 1), id(0, 0, i + 1));
    quad(id(0, 0, i), id(0, 0, i + 1), id(0, 1, i + 1), id(0, 1, i));
    quad(id(1, 0, i), id(1, 1, i), id(1, 1, i + 1), id(1, 0, i + 1));
  }
  return { positions, indices };
}
const rodD = (rod) => Number(String(rod.size).replace(/^M/, '')) || 10;

/** One mesh per physical part, in the station's local axes (x along the services, y across, z from the channel's top). */
export function meshes(g, def) {
  const out = [], z = (v) => v - g.zTop, ch = def.channel, d = rodD(def.rod), add = (role, boxes) => out.push({ role, mesh: meshOf(boxes) });
  if (g.channel) {
    const { v0, v1 } = g.channel, hb = ch.b / 2, t = ch.t, h = ch.h, c = Math.max(t, ch.c);
    add('channel', [[-hb, v0, -h, hb, v1, -h + t], [-hb, v0, -h + t, -hb + t, v1, 0], [hb - t, v0, -h + t, hb, v1, 0], [-hb + t, v0, -t, -hb + c, v1, 0], [hb - c, v0, -t, hb - t, v1, 0]]);
  }
  for (const r of g.rods) {
    const a = z(r.z0), b = z(r.z1), nut = [-0.8 * d, r.v - 0.8 * d, 0, 0.8 * d, r.v + 0.8 * d, 0.8 * d];
    add('rod', [[-d / 2, r.v - d / 2, def.arr === 'trapeze' ? a - 25 : a, d / 2, r.v + d / 2, b]]);
    for (let i = 0; i < def.anchors; i++) { const x = (i - (def.anchors - 1) / 2) * 25; add('anchor', [[x - d / 2, r.v - d / 2, b, x + d / 2, r.v + d / 2, b + 60]]); }   // into the structure above
    if (def.arr === 'trapeze') add('nut', [[nut[0], nut[1], 0, nut[3], nut[4], 0.8 * d], [nut[0], nut[1], a - 0.8 * d, nut[3], nut[4], a]]);
  }
  for (const p of g.posts) {
    const hb = ch.b / 2, a = z(p.z0), b = z(p.z1);
    add('post', [[-hb, p.v - ch.h / 2, a + 8, hb, p.v + ch.h / 2, b]]);
    add('plate', [[-70, p.v - 70, a, 70, p.v + 70, a + 8]]);
    for (let i = 0; i < def.anchors; i++) { const x = -55 + (i % 2) * 110, y = p.v - 55 + Math.floor(i / 2) * 37; add('anchor', [[x - 6, y - 6, a - 60, x + 6, y + 6, a + 20]]); }
  }
  if (def.arr === 'wall') {
    const W = g.wallV, dir = g.dir, mid = -ch.h / 2, hz = def.plateA / 2 + 30, y0 = Math.min(W, W + dir * 8), y1 = Math.max(W, W + dir * 8);
    add('plate', [[-60, y0, mid - hz, 60, y1, mid + hz]]);
    for (const row of [-1, 1]) for (let i = 0; i < def.plateN; i++) { const x = def.plateN === 1 ? 0 : -40 + (80 * i) / (def.plateN - 1), az = mid + row * def.plateA / 2; add('anchor', [[x - 6, Math.min(W - dir * 60, W + dir * 20), az - 6, x + 6, Math.max(W - dir * 60, W + dir * 20), az + 6]]); }
  }
  for (const s of g.services) {
    const run = s.run, cz = z(s.z), bottom = cz - s.hh;
    if (def.arr === 'rod') { out.push({ role: 'clamp', mesh: ring(s.v, cz, s.hw, s.hw + 4, 30) }); continue; }
    if (run.kind === 'pipe' || run.shape === 'round') out.push({ role: 'clamp', mesh: ring(s.v, cz, s.hw, s.hw + 4, Math.min(30, ch.b)) });
    else add('clip', [-1, 1].map((e) => [-15, s.v + e * s.hw - (e > 0 ? 0 : 4), bottom, 15, s.v + e * s.hw + (e > 0 ? 4 : 0), bottom + 40]));
    if (bottom > 1) add('spacer', [[-15, s.v - 20, 0, 15, s.v + 20, bottom]]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- parts
const r0 = (v) => Math.round(v);
export const channelName = (ch) => ch.name || `C ${ch.h} x ${ch.b} x ${ch.t}`;   // i18n-ignore: section designation, a drawing size code

export function partsOf(g, def) {
  const out = [], ch = def.channel, props = channelProps(ch), rod = def.rod;
  const add = (key, size, qty, length = 0, mass = null, note = '') => out.push({ key, part: t('hg.part.' + key), size, qty, length, mass, note });
  const kg = (len) => (props.kgm * len) / 1000;
  if (g.channel) { const len = r0(g.channel.v1 - g.channel.v0); add('channel', channelName(ch), 1, len, kg(len)); }
  if (g.rods.length) {
    const len = r0(Math.max(...g.rods.map((r) => r.z1 - r.z0)));
    add('rod', `${rod.size} ${rod.cls}`, g.rods.length, len, null, t('hg.part.note.rod'));
    add('nut', rod.size, def.arr === 'trapeze' ? g.rods.length * 3 : g.rods.length * 2);
    if (def.arr === 'trapeze') add('washer', rod.size, g.rods.length * 2);
    add('anchor', t('hg.part.size.typed'), g.rods.length * def.anchors, 0, null, t('hg.part.note.anchor.top'));
  }
  if (g.posts.length) {
    const len = r0(Math.max(...g.posts.map((p) => p.z1 - p.z0)));
    add('post', channelName(ch), 2, len, kg(len));
    add('plate', '140 x 140 x 8', 2);   // i18n-ignore: plate designation
    add('anchor', t('hg.part.size.typed'), 2 * def.anchors, 0, null, t('hg.part.note.anchor.floor'));
  }
  if (def.arr === 'wall') {
    add('plate', `120 x ${r0(def.plateA + 60)} x 8`, 1);   // i18n-ignore: plate designation
    add('anchor', t('hg.part.size.typed'), 2 * def.plateN, 0, null, t('hg.part.note.anchor.wall', { a: r0(def.plateA) }));
  }
  for (const s of g.services) {
    const run = s.run;
    if (run.kind === 'pipe') add('clamp', t('hg.part.size.od', { od: r0(2 * s.hw) }), 1);
    else if (run.shape === 'round') add('band', t('hg.part.size.od', { od: r0(2 * s.hw) }), 1);
    else add('clip', `${r0(run.w)} x ${r0(run.h)}`, 2);
    const stand = s.z - s.hh - g.zTop;
    if (g.channel && stand > 1) add('spacer', t('hg.part.size.mm', { n: r0(stand) }), 1);
  }
  return out;
}

/** Hangers that would be made alike share a mark. */
export function signature(g, def) {
  const q = (v) => Math.round(v / 10) * 10;
  return JSON.stringify([def.arr, def.channel, def.rod, def.anchors, def.plateA, def.plateN, partsOf(g, def).map((p) => [p.key, p.size, p.qty, q(p.length)]), g.services.map((s) => [q(s.v - (g.channel ? g.channel.v0 : s.v)), q(s.z - g.zTop)])]);
}
export function marksFor(list) {
  const seen = new Map();
  return list.map((x) => { if (!seen.has(x.sig)) seen.set(x.sig, 'H' + (seen.size + 1)); return { ...x, mark: seen.get(x.sig) }; });
}

// ---------------------------------------------------------------------------------------------- automatic placement
/**
 * Stations along bundles of level, parallel runs of one level. runs: the chosen runs; spanOf(run) → the longest spacing it allows (mm) or null.
 * Legs belong to one bundle when they run the same way, lie within `width` across and `rise` in height of the first, and overlap along the way.
 * Each leg gets a station near both of its ends, then enough between that no gap is over the closest spacing of the legs there.
 * → { stations: [{ run, s, runs: [guid] }], skipped: [guid] (no spacing known) }
 */
export function stationsFor(runs, { spanOf, width = 2000, rise = 800, end = 300 } = {}) {
  const skipped = [], all = [];
  for (const run of runs) {
    const span = spanOf(run);
    if (!(span > 0)) { skipped.push(run.guid); continue; }
    for (const l of legs(run.points)) if (l.horizontal && Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) > 50) all.push({ run, l, span });
  }
  all.sort((x, y) => (y.l.s1 - y.l.s0) - (x.l.s1 - x.l.s0));
  const done = new Set(), stations = [];
  for (const first of all) {
    if (done.has(first)) continue;
    const h = Math.hypot(first.l.d[0], first.l.d[1]);
    let d = [first.l.d[0] / h, first.l.d[1] / h];
    if (d[0] < -1e-9 || (Math.abs(d[0]) <= 1e-9 && d[1] < 0)) d = [-d[0], -d[1]];
    const n = [-d[1], d[0]], O = first.l.a;
    const uv = (p) => [(p[0] - O[0]) * d[0] + (p[1] - O[1]) * d[1], (p[0] - O[0]) * n[0] + (p[1] - O[1]) * n[1]];
    const range = (x) => { const a = uv(x.l.a)[0], b = uv(x.l.b)[0]; return [Math.min(a, b), Math.max(a, b)]; };
    const group = [{ ...first, key: first, u: range(first), v: uv(first.l.a)[1] }];
    done.add(first);
    for (let grew = true; grew;) {
      grew = false;
      for (const x of all) {
        if (done.has(x) || x.run.storey !== first.run.storey) continue;
        const k = Math.hypot(x.l.d[0], x.l.d[1]);
        if (Math.abs(x.l.d[0] * d[0] + x.l.d[1] * d[1]) / k < 0.999) continue;
        const v = uv(x.l.a)[1], u = range(x), vs = [...group.map((g) => g.v), v];
        if (Math.max(...vs) - Math.min(...vs) > width || Math.abs((x.l.a[2] || 0) - (first.l.a[2] || 0)) > rise) continue;
        if (!group.some((g) => Math.min(g.u[1], u[1]) - Math.max(g.u[0], u[0]) > 0)) continue;
        group.push({ ...x, key: x, u, v }); done.add(x); grew = true;
      }
    }
    // stations the legs need near their ends, then the gaps filled
    const need = [];
    for (const g of group) { const e = Math.min(end, g.span / 4, (g.u[1] - g.u[0]) / 2); need.push({ lo: g.u[0], hi: g.u[0] + e, u: g.u[0] + e }, { lo: g.u[1] - e, hi: g.u[1], u: g.u[1] - e }); }
    need.sort((a, b) => a.u - b.u);
    const at = [];
    for (const q of need) { const last = at[at.length - 1]; if (last !== undefined && q.u - last <= 2 * end) continue; at.push(q.u); }
    const fill = [...at];
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i], here = group.filter((g) => g.u[0] < b - 1 && g.u[1] > a + 1);
      if (!here.length) continue;
      const span = Math.min(...here.map((g) => g.span)), k = Math.ceil((b - a) / span - 1e-9);
      for (let j = 1; j < k; j++) fill.push(a + ((b - a) * j) / k);
    }
    for (const u of fill.sort((a, b) => a - b)) {
      const here = group.filter((g) => u >= g.u[0] - 0.5 && u <= g.u[1] + 0.5).sort((a, b) => a.v - b.v);
      if (!here.length) continue;
      const a = here[0], ua = uv(a.l.a)[0], ub = uv(a.l.b)[0], f = Math.min(1, Math.max(0, (u - ua) / (ub - ua)));
      stations.push({ run: a.run.guid, s: a.l.s0 + f * (a.l.s1 - a.l.s0), runs: [...new Set(here.map((g) => g.run.guid))] });
    }
  }
  return { stations, skipped };
}
