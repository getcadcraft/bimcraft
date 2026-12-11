/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-block.js — a beam-and-block floor, laid out and counted (0.13 MW.108). No DOM, millimetres, plan in the storey's own axes:
 * tools/bimcraft-test/beam-block-test.mjs runs it in Node.
 *
 * A third construction of a floor next to a concrete slab and a framed one (floor-frame.js): precast beams side by side, infill blocks
 * between them, a topping poured over. Its total thickness (the floor's Thickness, so every schedule, section and clearance that reads it
 * stays right) is TOPPING + max(beamDepth, blockDepth).
 *
 * Every starting figure is OURS: "not from a maker or a standard". The person types over each one or loads a catalogue file. This counts
 * and draws. It does not check span, load or deflection: the beam maker's tables do that.
 *
 *   BB_DEFAULTS(metric) → { beamWidth, beamDepth, bearing, blockLength, blockWidth, blockDepth, topping, minGap, lengthStep, densities }
 *   cleanBB(f) → settings | null      direction (degrees: the way the beams RUN), start (first beam's centre from the low edge; default half a beam)
 *   bbLayout(poly, holes, f) → { beams: [{ a, b, length, orderLength }], bays: [{ poly, clear, kind }], beamCount, beamLengths, blocksWhole,
 *       blocksCut, toppingVolume, area, weightPerM2, capped, error }
 *   parseCatalogue(csvText) → { rows, errors }
 *   bodyItems(w, poly, holes, { offset, thickness, frame }) → solids: the topping, and the beam-and-block zone (or each beam)
 *
 * Rules: beams lie at centres beamWidth + blockLength, the first at `start`, the last whose far side is inside the outline. Each centre line
 * is clipped to the outline and cut at holes. A beam is ordered at its clipped length + 2 x bearing, rounded UP to lengthStep. Between
 * two neighbouring beams, over the stretch where both exist, blocks = ceil(stretch / blockWidth): whole = floor, one cut for the rest (if over
 * 1 mm). The strip between the last beam (or the edge and the first) and the edge: clear >= minGap and under blockLength: cut blocks, all
 * counted cut; clear < minGap: filled with topping to the full depth (counted in toppingVolume). The strip is measured to the outline's box
 * edge. A beam's section is taken as beamWidth x beamDepth for the weight: an upper figure; a cut block is counted as a whole one.
 */
import { clipLine, shortSideDirection } from './floor-frame.js';

const IN = 25.4;
export const BB_DEFAULTS = (metric = true) => (metric
  ? { beamWidth: 125, beamDepth: 150, bearing: 100, blockLength: 440, blockWidth: 215, blockDepth: 100, topping: 50, minGap: 50, lengthStep: 50, beamDensity: 2400, blockDensity: 1400, toppingDensity: 2300 }
  : { beamWidth: 5 * IN, beamDepth: 6 * IN, bearing: 4 * IN, blockLength: 17 * IN, blockWidth: 8 * IN, blockDepth: 4 * IN, topping: 2 * IN, minGap: 2 * IN, lengthStep: 2 * IN, beamDensity: 2400, blockDensity: 1400, toppingDensity: 2300 });
export const BB_PSET_KEYS = ['beamWidth', 'beamDepth', 'bearing', 'blockLength', 'blockWidth', 'blockDepth', 'topping', 'minGap', 'lengthStep', 'beamDensity', 'blockDensity', 'toppingDensity'];
const MAX_BEAMS = 600, EPS = 1e-6;

const pos = (v, d) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
/** The settings (every figure positive, else the starting one) or null when this is not a beam-and-block floor. */
export function cleanBB(f) {
  if (!f || f.construction !== 'beamblock') return null;
  const d = BB_DEFAULTS(true), o = { construction: 'beamblock' };
  for (const k of BB_PSET_KEYS) o[k] = pos(f[k], d[k]);
  o.direction = ((Number(f.direction) || 0) % 180 + 180) % 180;
  const st = f.start === '' || f.start === null || f.start === undefined ? NaN : Number(f.start);
  o.start = Number.isFinite(st) && st >= 0 ? st : o.beamWidth / 2;
  o.beams3d = !!f.beams3d;
  o.catalogue = typeof f.catalogue === 'string' ? f.catalogue.slice(0, 80) : '';
  o.maxSpan = pos(f.maxSpan, 0);
  return o;
}
export const bbThickness = (f) => f.topping + Math.max(f.beamDepth, f.blockDepth);
const ring = (r) => Math.abs(r.reduce((m, p, i) => { const q = r[(i + 1) % r.length]; return m + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const orderOf = (len, f) => Math.ceil((len + 2 * f.bearing) / f.lengthStep - EPS) * f.lengthStep;

export function bbLayout(poly, holes, frame) {
  const f = cleanBB(frame);
  const none = { beams: [], bays: [], beamCount: 0, beamLengths: [], beamLength: 0, blocksWhole: 0, blocksCut: 0, toppingVolume: 0, area: 0, weightPerM2: 0, capped: false, overSpan: 0, error: '' };
  if (!f) return { ...none, error: 'construction' };
  if (!poly || poly.length < 3) return { ...none, error: 'outline' };
  const area = ring(poly) - (holes || []).reduce((m, h) => m + ring(h), 0);
  if (!(area > 1)) return { ...none, error: 'outline' };
  const a = (f.direction * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), rings = [poly, ...(holes || [])];
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const u = -s * p[0] + c * p[1]; lo = Math.min(lo, u); hi = Math.max(hi, u); }
  const pitch = f.beamWidth + f.blockLength, hw = f.beamWidth / 2;
  const offs = [];
  for (let u = lo + f.start; u + hw <= hi + EPS && offs.length < MAX_BEAMS; u += pitch) offs.push(u);
  const at = (u) => [-s * u, c * u];
  const pt = (u, t) => { const o = at(u); return [o[0] + c * t, o[1] + s * t]; };
  const beams = [], runs = [];   // runs[i] = the pieces [t0, t1] of beam i
  let capped = false;
  offs.forEach((u, i) => {
    runs[i] = clipLine(at(u), c, s, rings);
    for (const [t0, t1] of runs[i]) {
      if (beams.length >= MAX_BEAMS) { capped = true; break; }
      const length = t1 - t0;
      beams.push({ a: pt(u, t0), b: pt(u, t1), length, orderLength: orderOf(length, f), index: i });
    }
  });
  const bays = [];
  let whole = 0, cut = 0, fillVol = 0;
  const blocksIn = (len) => { const w = Math.floor(len / f.blockWidth + EPS), rest = len - w * f.blockWidth; return [w, rest > 1 ? 1 : 0]; };
  const bay = (u0, u1, t0, t1, kind, beam = '') => { bays.push({ poly: [pt(u0, t0), pt(u0, t1), pt(u1, t1), pt(u1, t0)], clear: u1 - u0, length: t1 - t0, kind, beam }); };   // beam: an edge strip's one beam side, 'low' (u0) or 'high' (u1)
  for (let i = 0; i + 1 < offs.length; i++) {
    for (const [a0, a1] of runs[i]) for (const [b0, b1] of runs[i + 1]) {
      const t0 = Math.max(a0, b0), t1 = Math.min(a1, b1);
      if (t1 - t0 <= 1) continue;
      const [w, r] = blocksIn(t1 - t0);
      whole += w; cut += r;
      bay(offs[i] + hw, offs[i + 1] - hw, t0, t1, r ? 'cut' : 'block');
    }
  }
  const strip = (u0, u1, beam) => {   // a strip between a beam's side (or nothing) and the outline's box edge
    const clear = u1 - u0;
    if (!(clear > 1)) return;
    for (const [t0, t1] of clipLine(at((u0 + u1) / 2), c, s, rings)) {
      if (clear >= f.minGap && clear < f.blockLength) { const [w, r] = blocksIn(t1 - t0); cut += w + r; bay(u0, u1, t0, t1, 'cut', beam); }
      else if (clear < f.minGap) { fillVol += clear * (t1 - t0) * f.blockDepth; bay(u0, u1, t0, t1, 'fill', beam); }
      else { const [w, r] = blocksIn(t1 - t0); whole += w; cut += r; bay(u0, u1, t0, t1, r ? 'cut' : 'block', beam); }   // a wide strip (a start well in): blocks as in a bay
    }
  };
  if (offs.length) { strip(lo, offs[0] - hw, 'high'); strip(offs[offs.length - 1] + hw, hi, 'low'); }
  const by = new Map();
  for (const b of beams) by.set(b.orderLength, (by.get(b.orderLength) || 0) + 1);
  const beamLengths = [...by.entries()].sort((p, q) => p[0] - q[0]).map(([orderLength, count]) => ({ orderLength, count }));
  const beamLength = beams.reduce((m, b) => m + b.length, 0);
  const toppingVolume = area * f.topping + fillVol;
  const mm3 = beamLength * f.beamWidth * f.beamDepth * f.beamDensity + (whole + cut) * f.blockLength * f.blockWidth * f.blockDepth * f.blockDensity + toppingVolume * f.toppingDensity;
  const overSpan = f.maxSpan ? beams.filter((b) => b.length > f.maxSpan).length : 0;
  return { beams, bays, beamCount: beams.length, beamLengths, beamLength, blocksWhole: whole, blocksCut: cut, toppingVolume, area, weightPerM2: mm3 / 1e9 / (area / 1e6), capped, overSpan, error: '' };
}

/** A catalogue file: a header line with the names (any order, any case, ; or , between), then a row a line, millimetres. */
export function parseCatalogue(text) {
  const need = ['name', 'beamwidth', 'beamdepth', 'blocklength', 'blockwidth', 'blockdepth'], out = { rows: [], errors: [] };
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
  let head = null, hl = 0;
  const split = (l) => l.split(l.includes(';') ? ';' : ',').map((x) => x.trim().replace(/^"|"$/g, ''));
  for (let i = 0; i < lines.length; i++) { if (lines[i].trim()) { head = split(lines[i]).map((x) => x.toLowerCase().replace(/[\s_-]/g, '')); hl = i + 1; break; } }
  if (!head) { out.errors.push({ line: 0, why: 'empty' }); return out; }
  const miss = need.filter((k) => !head.includes(k));
  if (miss.length) { out.errors.push({ line: hl, why: 'header', names: miss }); return out; }
  const ix = (k) => head.indexOf(k);
  for (let i = hl; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    if (out.rows.length >= 500) { out.errors.push({ line: i + 1, why: 'many' }); break; }
    const p = split(lines[i]), name = p[ix('name')] || '', num = (k) => { const v = p[ix(k)]; return v !== undefined && v !== '' && /^[+-]?\d+([.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : NaN; };
    const r = { name, beamWidth: num('beamwidth'), beamDepth: num('beamdepth'), blockLength: num('blocklength'), blockWidth: num('blockwidth'), blockDepth: num('blockdepth') };
    if (ix('maxspan') >= 0 && p[ix('maxspan')] !== undefined && p[ix('maxspan')] !== '') r.maxSpan = num('maxspan');
    const bad = !name || ['beamWidth', 'beamDepth', 'blockLength', 'blockWidth', 'blockDepth'].some((k) => !(r[k] > 0 && r[k] <= 5000)) || ('maxSpan' in r && !(r.maxSpan > 0 && r.maxSpan <= 50000));
    if (bad) { out.errors.push({ line: i + 1, why: 'row', name }); continue; }
    out.rows.push(r);
  }
  return out;
}

const rectOf = (b, w) => {
  const dx = b.b[0] - b.a[0], dy = b.b[1] - b.a[1], d = Math.hypot(dx, dy) || 1, nx = (-dy / d) * (w / 2), ny = (dx / d) * (w / 2);
  return [[b.a[0] + nx, b.a[1] + ny], [b.b[0] + nx, b.b[1] + ny], [b.b[0] - nx, b.b[1] - ny], [b.a[0] - nx, b.a[1] - ny]];
};
/** The solids of the body: the topping on top, the zone below (one block, or every beam its own solid). */
export function bodyItems(w, poly, holes, { offset, thickness, frame }) {
  const f = cleanBB(frame);
  const tp = Math.min(f.topping, thickness * 0.9), depth = thickness - tp;
  const items = [w.extrude(w.profileVoids(poly, holes || []), offset - tp, tp)];
  if (!f.beams3d) { items.push(w.extrude(w.profileVoids(poly, holes || []), offset - thickness, depth)); return items; }
  for (const b of bbLayout(poly, holes, f).beams) items.push(w.extrude(w.profile(rectOf(b, f.beamWidth)), offset - thickness, depth));
  return items;
}
export { shortSideDirection };
