/* SPDX-License-Identifier: Apache-2.0 */
/**
 * precast-shapes.js — MW.1081: ready precast concrete sections made from typed sizes, as ordinary profiles (profiles.js).
 * No DOM, no IFC; tools/bimcraft-test/precast-shapes-test.mjs runs it in Node. Millimetres.
 *
 *   PRECAST_KINDS → ['doubletee', 'singletee', 'hollowcore', 'invertedtee', 'ledger', 'igirder']
 *   precastFields(kind) → [{ id, min, max, start }…] the size fields of the kind (ids are also the lang key tail: sweep.precast.f.<id>)
 *   precastLoops(kind, sizes) → { loops, errors: [code…] }  codes: range, size, points, stems, cores, ledge, depth, web
 *   precastProfile(kind, sizes, name) → a profile ready for cleanProfile (insert [0, 0], face 'top', note = kind and sizes) | null
 *   precastArea(kind, sizes) → the hand-sum area in mm² (the test checks the outline against it)
 *
 * The section hangs from its top: y = 0 is the top face, the shape goes down (y < 0), x = 0 is the center line, so a 4000 mm wide
 * unit fits profiles.js MAX_SIZE (no coordinate beyond ±2000 mm). The outline runs counter-clockwise, y up; round cores are holes.
 * A core is a 32-point polygon (fewer when many cores would pass MAX_POINTS) whose corners sit on a circle a hair wider than the
 * typed diameter, so that its AREA is exactly that of the typed circle (arcs of a drawn profile are cut into 10° chords, which
 * would take half a percent off the area).
 * The start values are OUR OWN round numbers chosen to look like common units: starting values to type over, not a table of any
 * maker or standard. There is no table of named sizes here.
 */
import { MAX_POINTS, MAX_SIZE } from './profiles.js';

export const PRECAST_KINDS = ['doubletee', 'singletee', 'hollowcore', 'invertedtee', 'ledger', 'igirder'];
export const MIN_GAP = 25;   // mm of concrete left between cores, and between a core and a face
const F = (id, min, max, start) => ({ id, min, max, start });
const FIELDS = {
  doubletee: [F('width', 600, 8000, 2400), F('depth', 200, 2000, 600), F('flange', 30, 300, 50), F('stemfoot', 40, 600, 120), F('stemtop', 40, 800, 200), F('spacing', 200, 6000, 1200)],
  singletee: [F('width', 400, 4000, 1200), F('depth', 200, 2000, 600), F('flange', 30, 300, 50), F('stemfoot', 40, 600, 120), F('stemtop', 40, 800, 200)],
  hollowcore: [F('width', 300, 4000, 1200), F('depth', 100, 600, 200), F('cores', 1, 20, 6), F('core', 30, 400, 150), F('key', 0, 40, 0)],
  invertedtee: [F('stem', 100, 1000, 300), F('depth', 200, 2000, 600), F('ledgew', 20, 500, 150), F('ledged', 50, 1000, 200)],
  ledger: [F('stem', 100, 1000, 300), F('depth', 200, 2000, 600), F('ledgew', 20, 500, 150), F('ledged', 50, 1000, 200)],
  igirder: [F('depth', 400, 2000, 1200), F('topw', 100, 2000, 600), F('topt', 40, 400, 150), F('botw', 100, 2000, 700), F('bott', 40, 400, 200), F('web', 60, 600, 180), F('tophaunch', 0, 400, 80), F('bothaunch', 0, 400, 150)],
};
export const precastFields = (kind) => (FIELDS[kind] || []).map((f) => ({ ...f }));
export const precastStart = (kind) => Object.fromEntries(precastFields(kind).map((f) => [f.id, f.start]));

const P = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
const circle = (cx, cy, d, n) => {   // area-equal polygon, clockwise (a hole)
  const r = (d / 2) * Math.sqrt(Math.PI / ((n / 2) * Math.sin(2 * Math.PI / n)));
  return Array.from({ length: n }, (_, i) => { const a = -2 * Math.PI * i / n; return P(cx + r * Math.cos(a), cy + r * Math.sin(a)); });
};

/** Sizes read and range-checked; returns { s, errors }. */
function readSizes(kind, sizes) {
  const s = {}, errors = [];
  for (const f of FIELDS[kind] || []) {
    const v = Number(sizes?.[f.id]);
    if (!Number.isFinite(v) || v < f.min || v > f.max || (f.id === 'cores' && !Number.isInteger(v))) errors.push('range'); else s[f.id] = v;
  }
  return { s, errors: [...new Set(errors)] };
}

export function precastLoops(kind, sizes) {
  if (!FIELDS[kind]) return { loops: [], errors: ['range'] };
  const { s, errors } = readSizes(kind, sizes);
  if (errors.length) return { loops: [], errors };
  const fail = (code) => ({ loops: [], errors: [code] });
  let outline = [], holes = [];
  if (kind === 'doubletee' || kind === 'singletee') {
    const W = s.width, D = s.depth, t = s.flange, f = s.stemfoot, tp = s.stemtop, two = kind === 'doubletee', c = two ? s.spacing : 0;
    if (W > 2 * MAX_SIZE) return fail('size');
    if (t >= D - 50) return fail('depth');
    if (tp < f) return fail('stems');
    if (two ? (tp >= c || c + tp > W) : tp > W) return fail('stems');
    const stems = two ? [-c / 2, c / 2] : [0];
    // underside, left to right: each stem's foot, up its right side, across to the next stem
    const pts = [];
    pts.push(P(-W / 2, -t));
    stems.forEach((x, i) => { pts.push(P(x - tp / 2, -t), P(x - f / 2, -D), P(x + f / 2, -D), P(x + tp / 2, -t)); });
    pts.push(P(W / 2, -t), P(W / 2, 0), P(-W / 2, 0));
    outline = pts;
  } else if (kind === 'hollowcore') {
    const W = s.width, D = s.depth, n = s.cores, d = s.core, k = s.key;
    if (W > 2 * MAX_SIZE) return fail('size');
    const sides = k > 0 ? 3 : 0, per = Math.min(32, Math.floor((MAX_POINTS - 8 - 2 * sides) / n));
    if (per < 8) return fail('points');
    const pitch = W / n;
    if (d > D - 2 * MIN_GAP || pitch - d < MIN_GAP || pitch / 2 - d / 2 - k < MIN_GAP) return fail('cores');
    if (k * 2 > D / 2) return fail('cores');
    outline = [P(-W / 2, -D), P(W / 2, -D)];
    if (k > 0) outline.push(P(W / 2, -D / 2 - k), P(W / 2 - k, -D / 2), P(W / 2, -D / 2 + k));
    outline.push(P(W / 2, 0), P(-W / 2, 0));
    if (k > 0) outline.push(P(-W / 2, -D / 2 + k), P(-W / 2 + k, -D / 2), P(-W / 2, -D / 2 - k));
    for (let i = 0; i < n; i++) holes.push(circle(-W / 2 + pitch * (i + 0.5), -D / 2, d, per));
  } else if (kind === 'invertedtee' || kind === 'ledger') {
    const sw = s.stem, D = s.depth, lw = s.ledgew, ld = s.ledged, both = kind === 'invertedtee', B = sw + (both ? 2 * lw : lw);
    if (B > 2 * MAX_SIZE) return fail('size');
    if (ld > D - 50) return fail('ledge');
    const x0 = -B / 2, xs = x0 + (both ? lw : 0), xe = xs + sw, x1 = B / 2;
    outline = [P(x0, -D), P(x1, -D), P(x1, -D + ld), P(xe, -D + ld), P(xe, 0), P(xs, 0), P(xs, -D + ld), P(x0, -D + ld)];
    if (!both) outline = [P(x0, -D), P(x1, -D), P(x1, -D + ld), P(xe, -D + ld), P(xe, 0), P(x0, 0)];
  } else if (kind === 'igirder') {
    const D = s.depth, bt = s.topw, tt = s.topt, bb = s.botw, tb = s.bott, w = s.web, ht = s.tophaunch, hb = s.bothaunch;
    if (Math.max(bt, bb) > 2 * MAX_SIZE) return fail('size');
    if (D - tt - tb - ht - hb < 50) return fail('depth');
    if (bt < w || bb < w) return fail('web');
    outline = [P(-bb / 2, -D), P(bb / 2, -D), P(bb / 2, -D + tb), P(w / 2, -D + tb + hb), P(w / 2, -tt - ht), P(bt / 2, -tt), P(bt / 2, 0), P(-bt / 2, 0), P(-bt / 2, -tt), P(-w / 2, -tt - ht), P(-w / 2, -D + tb + hb), P(-bb / 2, -D + tb)];
  }
  // drop points that repeat the one before (a zero haunch)
  const clean = (l) => l.filter((q, i) => { const p = l[(i + l.length - 1) % l.length]; return !(p.x === q.x && p.y === q.y); });
  const loops = [clean(outline), ...holes];
  if (loops.flat().length > MAX_POINTS) return fail('points');
  return { loops, errors: [] };
}

export function precastArea(kind, z) {
  const { depth: D, flange: t } = z;
  if (kind === 'doubletee') return z.width * t + 2 * (z.stemfoot + z.stemtop) / 2 * (D - t);
  if (kind === 'singletee') return z.width * t + (z.stemfoot + z.stemtop) / 2 * (D - t);
  if (kind === 'hollowcore') return z.width * D - z.key * z.key * 2 - z.cores * Math.PI * z.core * z.core / 4;
  if (kind === 'invertedtee') return (z.stem + 2 * z.ledgew) * z.ledged + z.stem * (D - z.ledged);
  if (kind === 'ledger') return (z.stem + z.ledgew) * z.ledged + z.stem * (D - z.ledged);
  return z.topw * z.topt + z.botw * z.bott + z.web * (D - z.topt - z.bott - z.tophaunch - z.bothaunch) + (z.web + z.topw) / 2 * z.tophaunch + (z.web + z.botw) / 2 * z.bothaunch;
}

const num = (v) => String(Math.round(v * 100) / 100);
export function precastProfile(kind, sizes, name) {
  const r = precastLoops(kind, sizes);
  if (r.errors.length) return null;
  const note = kind + ': ' + precastFields(kind).map((f) => f.id + ' ' + num(Number(sizes[f.id]))).join(', ');
  return { id: '', name: String(name || '').trim(), loops: r.loops, insert: [0, 0], face: 'top', note };
}
