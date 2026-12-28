/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-drawn.js: the views a sheet draws from plain numbers (MW.1507): the site plan, the roof plan and a build-up detail. No DOM, no IFC
 * (tools/bimcraft-test/sheet-drawn-test.mjs runs it in Node). composeSheet (res-sheets.js) draws such a view through
 *   { ref, title, scales: [ratios, largest drawing first], boundsAt(ratio) → { x0, y0, x1, y1 } mm, items(P, k) → sheet items, label?(ratio) }
 * P maps the view's millimetres to sheet millimetres, k = 1 / ratio. Data is read from the model by sheet-drawn-data.js.
 */
import { northArrow } from './plan-turn.js';
import { dashFor } from './dim-ends.js';   // MW.1687

const PT = 25.4 / 72;   // a point in sheet millimetres
const SCALES = { site: [[100, 200, 500, 1000], [120, 240, 480, 1200]], roof: [[50, 100, 200, 500], [48, 96, 192, 384]], buildup: [[5, 10, 20], [4, 8, 16]] };
const US_LABEL = { 4: '3" = 1\'-0"', 8: '1 1/2" = 1\'-0"', 16: '3/4" = 1\'-0"' };   // i18n-ignore: drawing scales
export const scalesOf = (kind, metric) => SCALES[kind][metric ? 0 : 1];

function grow(b, pts) { for (const [x, y] of pts) { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; } return b; }
const empty = () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
const padBy = (b, p) => ({ x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p });
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const along = (a, b) => { let d = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (d > 90.01) d -= 180; if (d <= -89.99) d += 180; return d; };
const line = (out, P, pts, w = 0.25, more = {}) => out.push({ t: 'line', pts: pts.map(P), w, g: 0, ...more });
const ring = (out, P, poly, w, more) => line(out, P, [...poly, poly[0]], w, more);
const text = (out, at, s, size = 7, more = {}) => out.push({ t: 'text', s, x: at[0], y: at[1], size, align: 'center', ...more });
const centre = (poly) => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);

/** A north mark at sheet point `at`. */
function north(out, at, dir) {
  const A = northArrow(dir), R = 5, q = ([x, y]) => [at[0] + x * R, at[1] + y * R];
  out.push({ t: 'line', pts: A.shaft.map(q), w: 0.35, g: 0 }, { t: 'fill', polys: [A.head.map(q)], g: 0 });
  text(out, [q(A.letter)[0], q(A.letter)[1] - 1], 'N', 8, { bold: true });   // i18n-ignore: the north mark of a drawing
}
/** A scale bar with its left end at sheet point `at`: four equal parts of a round length. */
export function barLength(ratio, metric) {
  const want = 40 * ratio, unit = metric ? 1000 : 304.8, steps = [1, 2, 4, 8, 10, 20, 40, 80, 100, 200, 400];   // about 40 mm on paper
  let n = steps[0];
  for (const s of steps) if (s * unit <= want * 1.25) n = s;
  return { mm: n * unit, n, unit: metric ? 'm' : 'ft' };
}
function scaleBar(out, at, k, metric) {
  const b = barLength(1 / k, metric), w = b.mm * k, [x, y] = at;
  for (let i = 0; i < 4; i++) {
    const a = x + (w * i) / 4, c = x + (w * (i + 1)) / 4;
    out.push({ t: 'line', pts: [[a, y], [c, y], [c, y + 1.6], [a, y + 1.6], [a, y]], w: 0.18, g: 0 });
    if (i % 2 === 0) out.push({ t: 'fill', polys: [[[a, y], [c, y], [c, y + 1.6], [a, y + 1.6]]], g: 0 });
  }
  text(out, [x, y + 2.6], '0', 6);
  text(out, [x + w, y + 2.6], b.n + ' ' + b.unit, 6);
}

// ------------------------------------------------------------------------------------------------------------ the site plan
/** d: { ref, title, outline: [[x, y]], footprint: [poly], eaves: [poly], lines: [{ pts, closed, dashed, label }], setbacks: [mm per outline side],
 *  north: [x, y], metric }. words: { len(mm), setback(text) }. Its bounds are its own: everything drawn, dashed lines too. */
export function siteView(d, words) {
  const all = empty();
  grow(all, d.outline);
  for (const p of [...d.footprint, ...d.eaves]) grow(all, p);
  for (const l of d.lines) grow(all, l.pts);
  const scales = scalesOf('site', d.metric);
  return {
    ref: d.ref, title: d.title, kind: 'site', scales,
    boundsAt: (r) => { const b = padBy(all, 8 * r); return { x0: b.x0, y0: b.y0 - 8 * r, x1: b.x1 + 12 * r, y1: b.y1 }; },
    items(P, k) {
      const out = [], o = d.outline, c = centre(o), mm = 1 / k;
      ring(out, P, o, 0.6, { dash: dashFor('property', [8, 1.5, 1, 1.5]), lk: 'property' });
      const inward = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; const m = mid(a, b); if (n[0] * (c[0] - m[0]) + n[1] * (c[1] - m[1]) < 0) n = [-n[0], -n[1]]; return n; };
      o.forEach((a, i) => {
        const b = o[(i + 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = mid(a, b), n = inward(a, b), rot = along(a, b);
        text(out, P([m[0] - n[0] * 3.5 * mm, m[1] - n[1] * 3.5 * mm]), words.len(L), 7, { rot });
        const s = d.setbacks[i];
        if (s > 0) {   // the distance from this side to the building line, drawn and written (off the middle, where the side's length is)
          const m = [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3];
          const to = [m[0] + n[0] * s, m[1] + n[1] * s], t = [(b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1)];
          line(out, P, [m, to], 0.18);
          for (const p of [m, to]) line(out, P, [[p[0] - (t[0] + n[0]) * mm, p[1] - (t[1] + n[1]) * mm], [p[0] + (t[0] + n[0]) * mm, p[1] + (t[1] + n[1]) * mm]], 0.35);
          text(out, P([m[0] + n[0] * s / 2 + t[0] * 2 * mm, m[1] + n[1] * s / 2 + t[1] * 2 * mm]), words.setback(words.len(s)), 6, { align: 'left' });
        }
      });
      for (const l of d.lines) {
        line(out, P, l.closed ? [...l.pts, l.pts[0]] : l.pts, 0.25, { dash: l.dashed ? dashFor('site', [3, 1.5]) : [0.6, 1], lk: 'site' });
        if (!l.label) continue;
        let best = 0, len = 0;
        for (let i = 0; i + 1 < l.pts.length; i++) { const x = Math.hypot(l.pts[i + 1][0] - l.pts[i][0], l.pts[i + 1][1] - l.pts[i][1]); if (x > len) { len = x; best = i; } }
        const a = l.pts[best], b = l.pts[best + 1];
        if (!b) continue;
        const q = [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3];
        text(out, P([q[0], q[1] + 1.2 * mm]), l.label, 6, { rot: along(a, b) });
      }
      for (const p of d.eaves) ring(out, P, p, 0.18, { dash: dashFor('eaves', [2, 1.2]), lk: 'eaves' });
      for (const p of d.footprint) { out.push({ t: 'fill', polys: [p.map(P)], g: 0.82, lh: { g: 0, key: 'sd|footprint', nameKey: 'fill.footprint', gray: 0.82, k } }); ring(out, P, p, 0.5, { lk: 'cut-wall' }); }
      const b = this.boundsAt(mm), tr = P([b.x1, b.y1]), bl = P([all.x0, b.y0]);
      north(out, [tr[0] - 6, tr[1] - 8], d.north);
      scaleBar(out, [bl[0], bl[1] + 1], k, d.metric);
      return out;
    },
  };
}

// ------------------------------------------------------------------------------------------------------------ the roof plan
/** d: { ref, title, metric, roofs: [{ eave, faces: [{ poly, down: [x, y], slope: text }], lines: [{ kind, a, b }], walls: [poly], openings: [poly] }] } */
export function roofView(d, words) {
  const all = empty();
  for (const r of d.roofs) { grow(all, r.eave); for (const w of r.walls) grow(all, w); }
  return {
    ref: d.ref, title: d.title, kind: 'roof', scales: scalesOf('roof', d.metric),
    boundsAt: (r) => padBy(all, 6 * r),
    items(P, k) {
      const out = [], mm = 1 / k;
      for (const r of d.roofs) {
        for (const w of r.walls) ring(out, P, w, 0.25, { dash: [2, 1.2] });
        for (const f of r.faces) {
          ring(out, P, f.poly, 0.25);
          if (!f.down) continue;   // a flat face: its outline and what is written on it
          const c = f.at || centre(f.poly), u = f.down, n = [-u[1], u[0]];
          let room = 0;
          for (const p of f.poly) room = Math.max(room, (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1]);
          const L = Math.min(9 * mm, Math.max(3 * mm, room * 0.7));
          const a = [c[0] - u[0] * L / 2, c[1] - u[1] * L / 2], b = [c[0] + u[0] * L / 2, c[1] + u[1] * L / 2];
          line(out, P, [a, b], 0.25);
          out.push({ t: 'fill', polys: [[b, [b[0] - u[0] * 2.4 * mm + n[0] * mm, b[1] - u[1] * 2.4 * mm + n[1] * mm], [b[0] - u[0] * 2.4 * mm - n[0] * mm, b[1] - u[1] * 2.4 * mm - n[1] * mm]].map(P)], g: 0 });
          text(out, P([c[0] + n[0] * 2.4 * mm, c[1] + n[1] * 2.4 * mm]), f.slope, 7, { rot: along(a, b) });
        }
        for (const l of r.lines) {
          line(out, P, [l.a, l.b], l.kind === 'ridge' ? 0.6 : 0.4);
          const m = mid(l.a, l.b);
          if (Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) * k > 12) text(out, P([m[0], m[1] + 0.8 * mm]), words.line(l.kind), 5.5, { rot: along(l.a, l.b) });
        }
        ring(out, P, r.eave, 0.6);
        for (const o of r.openings) { ring(out, P, o, 0.35); line(out, P, [o[0], o[2] || o[o.length - 1]], 0.13); }
      }
      const q = d.segs || [];   // chimneys, seen from above
      for (let i = 0; i + 3 < q.length; i += 4) line(out, P, [[q[i], q[i + 1]], [q[i + 2], q[i + 3]]], 0.35);
      return out;
    },
  };
}

// ------------------------------------------------------------------------------------------------------------ a build-up
/** d: { ref: '<kind>:<id>', title, kind: 'wall' | 'floor' | 'roof' | 'ceiling', metric, layers: [{ name, t, function }] outside (or top) first }.
 *  words: { len(mm), total(text), side(key) }. A wall is cut across (layers side by side); the others lie flat (layers one under another). */
export function buildupView(d, words) {
  const wall = d.kind === 'wall', total = d.layers.reduce((s, l) => s + Math.max(0, l.t), 0);
  const labels = d.layers.map((l) => l.name + ' · ' + words.len(l.t));
  const ROW = 4.6, LABEL = Math.min(90, Math.max(30, ...labels.map((s) => s.length * 6.5 * PT * 0.52)));   // sheet mm
  const scales = scalesOf('buildup', d.metric);
  const size = (r) => (wall ? { w: total, h: Math.max(90 * r, total * 1.4) } : { w: 70 * r, h: total });
  return {
    ref: d.ref, title: d.title, kind: 'buildup', scales,
    label: (r) => (!d.metric && US_LABEL[r]) || '',
    boundsAt(r) {
      const s = size(r), rows = d.layers.length * ROW * r;
      return { x0: -10 * r, y0: Math.min(0, s.h - rows) - 11 * r, x1: s.w + (LABEL + 14) * r, y1: Math.max(s.h, rows) + 8 * r };
    },
    items(P, k) {
      const out = [], mm = 1 / k, s = size(mm);
      let at = 0;
      const rects = d.layers.map((l) => {
        const t = Math.max(0, l.t), box = wall ? [at, 0, at + t, s.h] : [0, s.h - at - t, s.w, s.h - at];
        at += t;
        return box;
      });
      rects.forEach(([x0, y0, x1, y1], i) => {
        const l = d.layers[i], fn = l.function, poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const n0 = out.length, name = String(l.name || '');
        if (fn === 'finish') out.push({ t: 'fill', polys: [poly.map(P)], g: 0.82 });
        else if (fn === 'substrate') out.push({ t: 'fill', polys: [poly.map(P)], g: 0.92 });
        if (fn === 'structure') hatch(out, P, [x0, y0, x1, y1], 2.2 * mm);
        else if (fn === 'insulation') zigzag(out, P, [x0, y0, x1, y1], wall);
        if (out.length > n0) out[n0].lh = { g: 0, key: 'sd|' + name + '|' + fn, name, nameKey: 'fill.wall', k, ...(fn === 'finish' ? { gray: 0.82 } : fn === 'substrate' ? { gray: 0.92 } : {}), ...(fn === 'structure' ? { pat: { pattern: 'diagonal', s: 2.2 * mm * Math.SQRT1_2 / 150 } } : {}), ...(fn === 'insulation' ? { zig: true } : {}) };
        ring(out, P, poly, 0.3);
        if (fn === 'membrane') line(out, P, wall ? [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]] : [[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]], 0.6);
      });
      // a name and thickness for each layer on a leader, in the order of the layers from the top of the column
      const top = Math.max(s.h, d.layers.length * ROW * mm), lx = s.w + 10 * mm;
      rects.forEach(([x0, y0, x1, y1], i) => {
        const y = top - (i + 0.5) * ROW * mm;
        const from = wall ? [(x0 + x1) / 2, Math.min(s.h - 2 * mm, Math.max(2 * mm, y))] : [s.w - (rects.length - i) * 4 * mm, (y0 + y1) / 2];
        const elbow = wall ? [s.w + 4 * mm, from[1]] : [from[0], (y0 + y1) / 2];
        line(out, P, wall ? [from, elbow, [lx - mm, y]] : [from, [s.w + 4 * mm, from[1]], [lx - mm, y]], 0.13);
        const q = P(from);
        out.push({ t: 'fill', polys: [[[q[0] - 0.4, q[1]], [q[0], q[1] + 0.4], [q[0] + 0.4, q[1]], [q[0], q[1] - 0.4]]], g: 0 });
        text(out, P([lx, y - mm]), labels[i], 6.5, { align: 'left' });
      });
      // the two sides and the total
      if (wall) {
        text(out, P([0, s.h + 3 * mm]), words.side('outside'), 7, { align: 'right', bold: true });
        text(out, P([s.w, s.h + 3 * mm]), words.side('inside'), 7, { align: 'left', bold: true });
        dim(out, P, [0, -4 * mm], [total, -4 * mm], [0, mm], words.total(words.len(total)), 0);
      } else {
        text(out, P([0, s.h + 2.5 * mm]), words.side('top'), 7, { align: 'left', bold: true });
        text(out, P([0, -4 * mm]), words.side('bottom'), 7, { align: 'left', bold: true });
        dim(out, P, [-4 * mm, 0], [-4 * mm, total], [mm, 0], words.total(words.len(total)), 90);
      }
      return out;
    },
  };
}
function dim(out, P, a, b, tick, label, rot) {
  line(out, P, [a, b], 0.18);
  for (const p of [a, b]) line(out, P, [[p[0] - tick[0], p[1] - tick[1]], [p[0] + tick[0], p[1] + tick[1]]], 0.35);
  const q = P(mid(a, b));
  text(out, rot ? [q[0] - 1.5, q[1]] : [q[0], q[1] - 3], label, 6.5, { rot });
}
/** 45 degree lines inside a box. */
export function hatch(out, P, [x0, y0, x1, y1], step) {
  for (let c = x0 - (y1 - y0) + step; c < x1; c += step) {
    const a = Math.max(x0, c), b = Math.min(x1, c + (y1 - y0));
    if (b > a) line(out, P, [[a, y0 + (a - c)], [b, y0 + (b - c)]], 0.13);
  }
}
/** The insulation's zigzag along the layer's length. */
export function zigzag(out, P, [x0, y0, x1, y1], upright) {
  const t = upright ? x1 - x0 : y1 - y0, L = upright ? y1 - y0 : x1 - x0;
  if (!(t > 0)) return;
  const n = Math.min(400, Math.max(2, Math.round(L / (t * 0.5)))), pts = [];
  for (let i = 0; i <= n; i++) pts.push(upright ? [i % 2 ? x1 : x0, y0 + (L * i) / n] : [x0 + (L * i) / n, i % 2 ? y1 : y0]);
  line(out, P, pts, 0.13);
}
