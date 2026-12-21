/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-bearing.js — how far each beam end sits on its wall, column or girder (the Design checks group "Beam bearing").
 * DOM-free and host-free: plain data in (beam-bearing-read.js makes it from a model), ends and findings out.
 * Node: tools/bimcraft-test/beam-bearing-test.mjs. Lengths in mm, plan x/y in one world frame, z = model height.
 *
 *   beams    = [{ guid, name, storey, material ('concrete' | 'steel' | 'timber'), path: [[x, y]] (center line a → b, more points on a
 *                 curved beam), z0, z1 (underside and top), cutFrom?, cutTo? (a straight beam cut back: mm from a) }]
 *   supports = [{ guid, kind ('wall' | 'column' | 'beam'), storey, poly: [[x, y]], z0, z1, a?, b? (a beam's center line), width? }]
 *
 *   cleanBearing(raw, imperial) → { values, from: { field: 'yours' | 'start' }, off, problems }
 *   beamSeats(beams, supports) → [{ beam, end ('a' | 'b'), support, supportKind, seat, free, inner, span, point: [x, y], out: [x, y] }]
 *   bearingFindings({ beams, supports }, clean) → { findings, free: [{ beam, name, end, out, storey }], counted }
 *
 * The starting figures: concrete = clear span / 180, at least 75 mm (3 in), the figures commonly published for precast members;
 * steel 100 mm (4 in) and timber 40 mm (1 1/2 in) are starting figures of ours. Nothing here is a code check or a strength check.
 */
export const BEARING_START = { concreteDiv: 180, concreteMin: 75, steelMin: 100, timberMin: 40 };
/** The starting figures of a project drawn in feet or inches: the same figures as they are said there (3 in, 4 in, 1 1/2 in). */
export const BEARING_START_INCH = { concreteDiv: 180, concreteMin: 76.2, steelMin: 101.6, timberMin: 38.1 };
export const BEARING_FIELDS = Object.keys(BEARING_START);
export const BEARING_LIMITS = { concreteDiv: [50, 500], concreteMin: [10, 1000], steelMin: [10, 1000], timberMin: [10, 1000] };
export const HEIGHT_TOL = 25;   // a support's top within this of the beam's underside: the beam sits on it
export const TOUCH = 5;         // an end within this of a support reaches it
export const AHEAD = 500;       // an end with a support this close beyond it stopped short of it (farther: a free end)
export const UNDER = 1000;      // a wall or column topped this far under the end was meant to carry it, so the end is not a free one

/** The figures a person typed over the starting ones. A value out of its limits (or not a number) reads as the start. Never throws. */
export function cleanBearing(raw = {}, imperial = false) {
  const src = raw && typeof raw === 'object' ? raw : {}, start = imperial ? BEARING_START_INCH : BEARING_START;
  const values = {}, from = {}, problems = [];
  for (const k of BEARING_FIELDS) {
    const v = src[k], n = Number(v), [lo, hi] = BEARING_LIMITS[k];
    const blank = v === undefined || v === null || v === '' || n === 0;
    if (!blank && Number.isFinite(n) && n >= lo - 1e-6 && n <= hi + 1e-6) { values[k] = n; from[k] = 'yours'; continue; }
    values[k] = start[k]; from[k] = 'start';
    if (!blank) problems.push({ field: k, lo, hi });
  }
  return { values, from, off: src.off === true, problems };
}

function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** The stretches [s0, s1] of the line E + s · d (d a unit vector) that lie inside the outline. */
export function insideStretches(E, d, poly) {
  const cuts = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const rx = a[0] - E[0], ry = a[1] - E[1], s = (rx * ey - ry * ex) / den, u = (rx * d[1] - ry * d[0]) / den;
    if (u >= -1e-9 && u <= 1 + 1e-9) cuts.push(s);
  }
  cuts.sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s0 = cuts[i], s1 = cuts[i + 1];
    if (s1 - s0 < 1e-6) continue;
    const m = (s0 + s1) / 2;
    if (!inPoly([E[0] + d[0] * m, E[1] + d[1] * m], poly)) continue;
    if (out.length && s0 - out[out.length - 1][1] < 1e-6) out[out.length - 1][1] = s1; else out.push([s0, s1]);
  }
  return out;
}

const pathLength = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const unit = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return l > 0 ? [(q[0] - p[0]) / l, (q[1] - p[1]) / l] : [1, 0]; };
/** → the two ends of a beam as { end, point, out (unit, outward) } and its length, or null for a beam with no length. */
function endsOf(beam) {
  const p = beam.path || [], n = p.length;
  if (n < 2) return null;
  let len = pathLength(p);
  if (!(len > 1)) return null;
  const straight = n === 2;
  let A = p[0], B = p[n - 1];
  const uA = unit(p[1], p[0]), uB = unit(p[n - 2], p[n - 1]);
  if (straight && beam.cutTo > (beam.cutFrom || 0)) {
    const d = unit(p[0], p[1]), from = beam.cutFrom || 0;
    A = [p[0][0] + d[0] * from, p[0][1] + d[1] * from]; B = [p[0][0] + d[0] * beam.cutTo, p[0][1] + d[1] * beam.cutTo];
    len = beam.cutTo - from;
  }
  return { len, ends: [{ end: 'a', point: A, out: uA }, { end: 'b', point: B, out: uB }] };
}

/** Is a support at the height to carry this beam: under it, or with the beam's whole depth inside its own height. */
export function carriesAt(s, beam) {
  return Math.abs(s.z1 - beam.z0) <= HEIGHT_TOL || (s.z0 <= beam.z0 + HEIGHT_TOL && s.z1 >= beam.z1 - HEIGHT_TOL);
}
/** A beam carries another only where the other meets its side: at an angle to it, and not at its own tip. */
function sideOf(s, E, u) {
  if (!s.a || !s.b) return true;
  const d = unit(s.a, s.b), L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), den = u[0] * d[1] - u[1] * d[0];
  if (Math.abs(den) < 0.34) return false;   // in line or nearly (under 20°): it does not carry it from the side
  const t = (u[0] * (E[1] - s.a[1]) - u[1] * (E[0] - s.a[0])) / den;   // where the two center lines cross, mm along the other
  return t > TOUCH && t < L - TOUCH;
}

export function beamSeats(beams, supports) {
  const out = [];
  for (const beam of beams || []) {
    const E = endsOf(beam);
    if (!E) continue;
    const rows = E.ends.map(({ end, point, out: u }) => {
      const hb = beam.endZ?.[end] ? { ...beam, ...beam.endZ[end] } : beam;   // MW.1083: a sloped beam sits at its own height at each end
      const near = (supports || []).filter((s) => s.guid !== beam.guid && carriesAt(s, hb));
      const d = [-u[0], -u[1]];   // s runs from the end inward
      let best = null, ahead = false, inward = false;
      for (const s of supports || []) {   // a wall or column that stops short of the underside, at this end
        if (s.kind === 'beam' || s.z1 >= hb.z0 - HEIGHT_TOL || s.z1 < hb.z0 - UNDER) continue;
        if (insideStretches(point, d, s.poly).some(([s0, s1]) => s0 <= TOUCH && s1 >= -AHEAD)) ahead = true;
      }
      for (const s of near) {
        if (s.kind === 'beam' && !sideOf(s, point, u)) continue;
        for (const [s0, s1] of insideStretches(point, d, s.poly)) {
          if (s0 <= TOUCH && s1 >= -TOUCH) {
            const seat = Math.max(0, Math.min(s1, E.len) - Math.max(s0, 0));
            if (!best || seat > best.seat) best = { seat, support: s.guid, supportKind: s.kind, inner: Math.max(0, Math.min(s1, E.len)) };
          } else if (s1 < -TOUCH && s1 >= -AHEAD) ahead = true;
          else if (s0 > TOUCH && s0 < E.len) inward = true;
        }
      }
      return { beam: beam.guid, end, point, out: u, support: best?.support ?? null, supportKind: best?.supportKind ?? null, seat: best?.seat ?? 0, inner: best?.inner ?? 0, free: !best && !ahead && inward };
    });
    const span = rows[0].support && rows[1].support ? Math.max(0, E.len - rows[0].inner - rows[1].inner) : E.len;
    for (const r of rows) out.push({ ...r, span });
  }
  return out;
}

const minOf = (material) => (material === 'steel' ? 'steelMin' : material === 'timber' ? 'timberMin' : 'concreteMin');
/** The seat a beam end of this material wants over this clear span. */
export function seatNeeded(material, span, v) {
  return material === 'steel' || material === 'timber' ? v[minOf(material)] : Math.max(span / v.concreteDiv, v.concreteMin);
}
function basisFor(material, clean) {
  const yours = clean.from[minOf(material)] === 'yours';
  if (material === 'steel' || material === 'timber') return { kind: 'ours', yours };
  return yours || clean.from.concreteDiv === 'yours' ? { kind: 'ours', yours: true } : { kind: 'method', method: 'precast' };
}

const mm = (id, value) => ({ id, value, unit: 'mm' });
export function bearingFindings({ beams = [], supports = [] } = {}, clean = cleanBearing()) {
  if (clean.off) return { findings: [], free: [], counted: 0 };
  const rows = beamSeats(beams, supports), byGuid = new Map(beams.map((b) => [b.guid, b])), findings = [], free = [];
  // a level with no wall or column and no beam carrying another: one note for the level, not a line for every end
  const levels = new Map();
  for (const r of rows) { const k = byGuid.get(r.beam).storey ?? null; if (!levels.has(k)) levels.set(k, []); levels.get(k).push(r); }
  const bare = new Set();
  for (const [storey, list] of levels) {
    const mine = beams.filter((b) => (b.storey ?? null) === storey);
    const has = list.some((r) => r.support) || supports.some((s) => s.kind !== 'beam' && ((s.storey ?? null) === storey || mine.some((b) => carriesAt(s, b))));
    if (!has) {
      bare.add(storey);
      const ids = [...new Set(list.map((r) => r.beam))];
      findings.push({ id: 'bearing-level:' + storey, group: 'bearing', kind: 'bearing-level', level: 'look', vars: { n: ids.length, level: byGuid.get(ids[0]).levelName || '' }, figures: [], guids: ids.slice(0, 50), storey, basis: { kind: 'method', method: 'geometry' } });
    }
  }
  for (const r of rows) {
    const b = byGuid.get(r.beam), storey = b.storey ?? null;
    if (bare.has(storey)) continue;
    if (r.free) { free.push({ beam: r.beam, name: b.name || '', end: r.end, out: r.out, storey }); continue; }
    const need = seatNeeded(b.material, r.span, clean.values);
    const at = { zoomAt: [r.point[0], r.point[1], b.z0], out: r.out };
    if (!r.support) findings.push({ id: 'bearing-none:' + r.beam + ':' + r.end, group: 'bearing', kind: 'bearing-none', level: 'look', vars: { name: b.name || '' }, figures: [mm('seat', 0), mm('need', need)], guids: [r.beam], storey, basis: { kind: 'method', method: 'geometry' }, ...at });
    else if (r.seat < need - 0.5) findings.push({ id: 'bearing-short:' + r.beam + ':' + r.end, group: 'bearing', kind: 'bearing-short', level: 'act', vars: { name: b.name || '', seat: r.seat, need, on: r.supportKind }, figures: [mm('seat', r.seat), mm('need', need), mm('span', r.span)], guids: [r.beam, r.support], storey, basis: basisFor(b.material, clean), ...at });
  }
  return { findings, free, counted: new Set(rows.map((r) => r.beam)).size };
}
