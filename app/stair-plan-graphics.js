/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stair-plan-graphics.js — how a stair is drawn in one plan view (MW.81). DOM-free.
 *
 *   STAIR_DETAILS = ['outline', 'simple', 'full', 'scale']
 *   STAIR_SETTINGS                       the start value of a view's `stairs`: by scale, no numbers, break line, the part above
 *   cleanStairSettings(s)                any record (old file, copy, template) → a full, valid one ('scale' when it has none)
 *   stairDetailFor(view)                 'outline' | 'simple' | 'full' | 'scale-now' for a view's settings and print scale
 *   stairPlanGraphics(stair, opts)       → { detail, noTreadData, rows: [{ kind: 'cut' | 'below' | 'above', segs }], labels: [{ p, text, rot, h }] }
 *
 * By scale (one place for the thresholds): outline from 1:200 and smaller, simple from 1:75 up to 1:200, full below 1:75. A
 * view with no scale of its own prints at the drawing scale (1:50): "scale-now" there keeps the drawing the model's own
 * geometry gives, so a sheet made before this change does not change unasked. Choosing Full yourself draws from the tread data.
 *
 * `stair` is { layout, spec? }: layout = res-stair.js stairLayout() (pieces with treads {poly, z, i}, outline, sides, walk).
 * With no layout (a stair read from another program as one solid) the result is the footprint if it has one, else nothing
 * and `noTreadData: true`; the caller keeps the model's own lines then, whatever detail was asked.
 * Segments are flat [x0, y0, x1, y1, ...] in plan mm, the shape scene.cut / scene.below / scene.above already use.
 */
export const STAIR_DETAILS = ['outline', 'simple', 'full', 'scale'];
export const STAIR_NUMBERS = ['none', 'all', 'fifth', 'ends'];
export const STAIR_SETTINGS = { detail: 'scale', text: false, numbers: 'none', breakLine: true, above: true };
/** Print scale (the ratio N of 1:N) from which a stair is drawn simple / outline. */
export const STAIR_SCALE_SIMPLE = 75, STAIR_SCALE_OUTLINE = 200, STAIR_SCALE_DRAWING = 50;

export function cleanStairSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  return {
    detail: STAIR_DETAILS.includes(o.detail) ? o.detail : 'scale', text: o.text === true,
    numbers: STAIR_NUMBERS.includes(o.numbers) ? o.numbers : 'none', breakLine: o.breakLine !== false, above: o.above !== false,
  };
}
export const sameStairSettings = (a, b) => { const x = cleanStairSettings(a), y = cleanStairSettings(b); return Object.keys(x).every((k) => x[k] === y[k]); };

/** What a view draws: its chosen detail, or by scale. { stairs, scale } → 'outline' | 'simple' | 'full' | 'scale-now'. */
export function stairDetailFor(view) {
  const d = cleanStairSettings(view?.stairs).detail;
  if (d !== 'scale') return d;
  const ratio = Number(view?.scale) > 0 ? Number(view.scale) : STAIR_SCALE_DRAWING;
  if (ratio >= STAIR_SCALE_OUTLINE) return 'outline';
  if (ratio >= STAIR_SCALE_SIMPLE) return 'simple';
  return view?.scale > 0 ? 'full' : 'scale-now';
}

const EPS = 1e-6, NOSING = 25, STRINGER = 50, ARROW = 250;
const edges = (poly) => { const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; o.push(a[0], a[1], b[0], b[1]); } return o; };
const centroid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

function arrowSegs(walk) {
  if (!walk || walk.length < 2) return [];
  const segs = [];
  for (let i = 0; i + 1 < walk.length; i++) segs.push(walk[i][0], walk[i][1], walk[i + 1][0], walk[i + 1][1]);
  const a = walk[walk.length - 2], b = walk[walk.length - 1], u = unit([b[0] - a[0], b[1] - a[1]]), n = [-u[1], u[0]];
  const base = [b[0] - u[0] * ARROW, b[1] - u[1] * ARROW];
  segs.push(b[0], b[1], base[0] + n[0] * ARROW / 3, base[1] + n[1] * ARROW / 3, b[0], b[1], base[0] - n[0] * ARROW / 3, base[1] - n[1] * ARROW / 3);
  return segs;
}
/** Treads of the layout, flat, in walking order, with their piece and where each stands against the cut. */
function treadList(layout, cutZ) {
  const out = [];
  for (const pc of layout.pieces || []) {
    if (pc.kind === 'landing') { out.push({ poly: pc.poly, z: pc.z, landing: true, pc, i: -1 }); continue; }
    pc.treads.forEach((t, k) => out.push({ poly: t.poly, z: t.z, i: t.i, k, pc, landing: false, winder: pc.kind === 'winders', spiral: !!(pc.spiral || pc.curved) }));
  }
  const r = layout.riser;
  for (const t of out) t.at = t.z <= cutZ + EPS ? 'below' : t.z - r < cutZ - EPS ? 'cut' : 'above';
  return out;
}
/** Nosing line of a straight tread: its front edge moved a little into the tread (the edge facing the tread before it). */
function nosing(t, flight) {
  if (t.poly.length !== 4 || t.winder || t.spiral || flight.length < 2) return null;
  const k = t.k, c = centroid(t.poly);
  const nb = k + 1 < flight.length ? centroid(flight[k + 1].poly) : null, pv = k > 0 ? centroid(flight[k - 1].poly) : null;
  const dir = unit(nb ? [nb[0] - c[0], nb[1] - c[1]] : [c[0] - pv[0], c[1] - pv[1]]);
  let best = null, bd = Infinity;
  for (let i = 0; i < 4; i++) {
    const a = t.poly[i], b = t.poly[(i + 1) % 4], d = ((a[0] + b[0]) / 2 - c[0]) * dir[0] + ((a[1] + b[1]) / 2 - c[1]) * dir[1];
    if (d < bd) { bd = d; best = [a, b]; }
  }
  return [best[0][0] + dir[0] * NOSING, best[0][1] + dir[1] * NOSING, best[1][0] + dir[0] * NOSING, best[1][1] + dir[1] * NOSING];
}
/** The two stringer lines of a straight flight: its long edges moved in by a stringer's thickness. */
function stringers(flight, th = STRINGER) {
  if (flight.length < 2 || flight.some((t) => t.winder || t.spiral || t.poly.length !== 4)) return [];
  const c0 = centroid(flight[0].poly), c1 = centroid(flight[flight.length - 1].poly), u = unit([c1[0] - c0[0], c1[1] - c0[1]]), n = [-u[1], u[0]];
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
  for (const t of flight) for (const p of t.poly) {
    const s = p[0] * u[0] + p[1] * u[1], l = p[0] * n[0] + p[1] * n[1];
    s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, l); t1 = Math.max(t1, l);
  }
  if (t1 - t0 < 3 * th) return [];
  const P = (s, l) => [u[0] * s + n[0] * l, u[1] * s + n[1] * l];
  return [[t0 + th, t1 - th].flatMap((l) => [...P(s0, l), ...P(s1, l)])];
}
/** The break line: a Z across the flight where the cut passes through a tread. */
function breakLine(t, flight) {
  if (!t || t.landing || t.poly.length < 3) return [];
  const c = centroid(t.poly);
  let u;
  if (flight.length > 1) { const k = t.k, nb = k + 1 < flight.length ? centroid(flight[k + 1].poly) : null, pv = k > 0 ? centroid(flight[k - 1].poly) : null; u = unit(nb ? [nb[0] - c[0], nb[1] - c[1]] : [c[0] - pv[0], c[1] - pv[1]]); } else u = unit([t.poly[1][0] - t.poly[0][0], t.poly[1][1] - t.poly[0][1]]);
  const n = [-u[1], u[0]];
  let lo = Infinity, hi = -Infinity;
  for (const p of t.poly) { const l = (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1]; lo = Math.min(lo, l); hi = Math.max(hi, l); }
  const at = (l, s = 0) => [c[0] + n[0] * l + u[0] * s, c[1] + n[1] * l + u[1] * s], j = Math.max(30, (hi - lo) * 0.08);
  const pts = [at(lo - 100), at(lo + (hi - lo) * 0.4), at(lo + (hi - lo) * 0.45, j), at(lo + (hi - lo) * 0.55, -j), at(lo + (hi - lo) * 0.6), at(hi + 100)];
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) segs.push(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  return segs;
}

/**
 * opts: { detail: 'outline' | 'simple' | 'full', cutZ, upText, show: { text, numbers, breakLine, above } }
 * cutZ is the cut height above the stair's own base (the floor it starts on).
 */
export function stairPlanGraphics(stair, opts = {}) {
  const layout = stair?.layout;
  const show = { ...STAIR_SETTINGS, ...(opts.show || {}) };
  const cutZ = Number.isFinite(opts.cutZ) ? opts.cutZ : 1200;
  const foot = stair?.outline || layout?.outline;
  if (!layout || layout.error || !layout.pieces?.length) {
    return { detail: 'outline', noTreadData: true, rows: foot?.length ? [{ kind: 'cut', segs: foot.flatMap(edges) }] : [], labels: [] };
  }
  const detail = ['outline', 'simple', 'full'].includes(opts.detail) ? opts.detail : 'full';
  const rows = [], labels = [], list = treadList(layout, cutZ);
  const draw = (kind, segs) => { if (segs.length) rows.push({ kind, segs }); };
  // the footprint, always, heavy
  draw('cut', (layout.outline || []).flatMap(edges));
  const arrow = arrowSegs(layout.walk);
  if (detail === 'outline') {
    draw('below', arrow);
  } else {
    for (const t of list) {
      const e = edges(t.poly);
      if (t.at === 'cut') draw('cut', e);
      else if (t.at === 'below') draw('below', e);
      else if (show.above) draw('above', e);
    }
    draw('below', arrow);
    const flights = new Map();
    for (const t of list) if (!t.landing) { if (!flights.has(t.pc)) flights.set(t.pc, []); flights.get(t.pc).push(t); }
    if (show.breakLine) { const ct = list.find((t) => t.at === 'cut' && !t.landing); if (ct) draw('cut', breakLine(ct, flights.get(ct.pc) || [ct])); }
    if (detail === 'full') {
      for (const f of flights.values()) {
        for (const t of f) { const ns = nosing(t, f); if (ns) draw(t.at === 'above' ? 'above' : 'below', ns); }
        draw('below', stringers(f, layout.built?.mode === 'stringers' ? layout.built.plate : STRINGER).flat());   // MW.877: the board's own thickness
      }
      for (const s of layout.sides || []) {   // railing, seen from above
        const segs = [];
        for (let i = 0; i + 1 < s.length; i++) segs.push(s[i][0], s[i][1], s[i + 1][0], s[i + 1][1]);
        draw('below', segs);
      }
    }
    // numbers on the treads
    if (show.numbers !== 'none') {
      const walkTreads = list.filter((t) => !t.landing).sort((a, b) => a.i - b.i), last = walkTreads.length;
      walkTreads.forEach((t, idx) => {
        const n = idx + 1;
        const on = show.numbers === 'all' || (show.numbers === 'fifth' && n % 5 === 0) || (show.numbers === 'ends' && (n === 1 || n === last));
        if (on) labels.push({ p: centroid(t.poly), text: String(n), rot: 0, h: 80 });
      });
    }
  }
  if (show.text && layout.walk?.length) {   // the word beside the arrow's start
    const a = layout.walk[0], b = layout.walk[1] || a, u = unit([b[0] - a[0], b[1] - a[1]]);
    labels.push({ p: [a[0] + u[0] * 150 - u[1] * 180, a[1] + u[1] * 150 + u[0] * 180], text: String(opts.upText || 'UP'), along: true, rot: Math.atan2(u[1], u[0]) * 180 / Math.PI, h: 90 });
  }
  return { detail, noTreadData: false, rows, labels };
}
