/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-taper.js — a wall whose thickness differs at its two ends (FX.1069, message s-2668: a surveyed wall whose inside face leans).
 * No DOM, no model: pure helpers shared by the outline (model-walls.js), the graphics, the schedules and the tools.
 *
 * The rule. A tapered wall keeps its stored centre line a-b and its one legacy number `t`, which is the MEAN of the thickness at the start
 * (`ts`) and at the end (`te`): for a straight taper the plan area is exactly mean x length, so everything that multiplies `t` by a
 * length (areas, volumes, the quantity sets) stays exact. One face is STRAIGHT and stays in place (`fix` = 'left' | 'right', seen from the
 * wall's start); the other face runs straight from ts to te. Seen from the centre line, the straight face sits at +-t/2 and the free face
 * at (t/2 - ts) at the start and (t/2 - te) at the end, so the centre line is the middle of the straight face and the MEAN free face.
 * A uniform wall (no ts / te) is the one-thickness wall of every older file.
 *
 *   taperOf(row)                       { ts, te, fix } of a wall that varies, else null (tolerant of any junk)
 *   cleanTaper(raw, layers)            the values to keep ({ ts, te, fix } or null) or { error: key } (untrusted file data and typed entry)
 *   taperFaces(row)                    { yl0, yl1, yr0, yr1 }: the left and right face's offset from the centre line at the start and end
 *   thicknessAt(row, s)                the wall's thickness at s mm along it (the mean of an untapered wall: its own t)
 *   facesAt(row, s)                    { yl, yr } at s
 *   fixedSideFor(just, extSide)        the face that holds when a wall is first tapered (the location line's face; the outside for a centre line)
 *   thicknessText(row, fmt)            "300" or "300 to 450" for anything a person reads
 *   layersAtEnds(layers, ts, te)       the layers' thickness at each end: finishes keep theirs, the core takes the variation
 *   minThickness(layers)               the smallest end thickness a type's layers can take
 */
export const TAPER_MIN = 20;       // mm: the smallest thickness at either end
export const TAPER_MAX = 2000;     // mm: the largest (as a wall's own thickness today)
export const MIN_CORE = 10;        // mm: the core layer never gets thinner than this at an end
const EPS = 1e-6;

/** The layer that takes the variation: the thickest layer marked core, else the thickest layer. -1 when there are none. */
export function variableLayer(layers) {
  const ls = Array.isArray(layers) ? layers : [];
  let best = -1;
  ls.forEach((l, i) => { if (l.core && (best < 0 || l.t > ls[best].t)) best = i; });
  if (best >= 0) return best;
  ls.forEach((l, i) => { if (best < 0 || l.t > ls[best].t) best = i; });
  return best;
}
/** The thickness of everything but the variable layer. */
export const fixedLayersThickness = (layers) => { const v = variableLayer(layers); return (layers || []).reduce((s, l, i) => s + (i === v ? 0 : l.t), 0); };
/** The smallest end thickness the layers allow: the finishes alone plus a thin core (no layers: the plain minimum). */
export const minThickness = (layers) => (layers && layers.length ? Math.max(TAPER_MIN, fixedLayersThickness(layers) + MIN_CORE) : TAPER_MIN);

/** The taper a plan-wall row carries, or null (the row has no ts / te, the values are junk, or they are equal). */
export function taperOf(x) {
  if (!x) return null;
  const ts = Number(x.ts), te = Number(x.te);
  if (!(Number.isFinite(ts) && Number.isFinite(te) && ts > 0 && te > 0) || Math.abs(ts - te) < EPS) return null;
  return { ts, te, fix: x.fix === 'right' ? 'right' : 'left' };
}
/** The mean of the two ends (the wall's own t when it is tapered). */
export const meanThickness = (ts, te) => (ts + te) / 2;

/**
 * Clean a taper from a file or from typed entry. raw: { ts, te, fix }; layers: the wall type's layers (checked when given).
 * → { ts, te, fix } (rounded to 0.1 mm; equal values = no taper → null) or { error: 'wall.taper.err.…' } with the reason.
 */
export function cleanTaper(raw, layers = null) {
  const ts = Number(raw?.ts), te = Number(raw?.te);
  if (raw?.ts == null && raw?.te == null) return null;
  if (!Number.isFinite(ts) || !Number.isFinite(te)) return { error: 'wall.taper.err.number' };
  const r = (v) => Math.round(v * 10) / 10;
  const a = r(ts), b = r(te);
  if (a > TAPER_MAX || b > TAPER_MAX) return { error: 'wall.taper.err.max' };
  if (a < TAPER_MIN || b < TAPER_MIN) return { error: 'wall.taper.err.min' };
  if (layers && layers.length && Math.min(a, b) < minThickness(layers)) return { error: 'wall.taper.err.layers' };
  if (Math.abs(a - b) < 0.05) return null;
  return { ts: a, te: b, fix: raw.fix === 'right' ? 'right' : 'left' };
}

/** Where each face stands from the centre line, at the start and the end: { yl0, yl1, yr0, yr1 } (left face yl, right face yr, yl > yr). */
export function taperFaces(x) {
  const tp = taperOf(x);
  if (!tp) return null;
  const tm = meanThickness(tp.ts, tp.te);
  if (tp.fix === 'left') return { yl0: tm / 2, yl1: tm / 2, yr0: tm / 2 - tp.ts, yr1: tm / 2 - tp.te };
  return { yl0: tp.ts - tm / 2, yl1: tp.te - tm / 2, yr0: -tm / 2, yr1: -tm / 2 };
}
/** The faces at s mm along the wall (clamped to the wall): { yl, yr }. */
export function facesAt(x, s, L = null) {
  const f = taperFaces(x);
  const len = L ?? (x.len || Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1);
  if (!f) { const h = (x.t || 0) / 2; return { yl: h, yr: -h }; }
  const k = Math.max(0, Math.min(1, s / len));
  return { yl: f.yl0 + (f.yl1 - f.yl0) * k, yr: f.yr0 + (f.yr1 - f.yr0) * k };
}
/** The wall's thickness at s mm along it: the answer for a door, a window, an opening or a cap (the one place they stand). */
export function thicknessAt(x, s, L = null) {
  const tp = taperOf(x);
  if (!tp) return x.t || 0;
  const len = L ?? (x.len || Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1);
  const k = Math.max(0, Math.min(1, s / len));
  return tp.ts + (tp.te - tp.ts) * k;
}
/** The face that holds when a wall is first tapered: from the location line (the wall's outside for a centre line). */
export function fixedSideFor(just, extSide) {
  const ext = extSide === 'right' ? 'right' : 'left', other = ext === 'left' ? 'right' : 'left';
  return just === 'left' ? 'left' : just === 'right' ? 'right' : just === 'interior' ? other : ext;
}
/** Where the centre line must move when the wall's mean thickness goes from t0 to t1 and its straight face stays: the shift to the left (mm). */
export const centreShift = (fix, t0, t1) => (fix === 'right' ? -1 : 1) * (t0 - t1) / 2;

/** What a person reads for the thickness: "300" for a uniform wall, "300 to 450" (start to end) for a tapered one. */
export function thicknessText(x, fmt = (v) => String(Math.round(v * 10) / 10)) {
  const tp = taperOf(x);
  return tp ? fmt(tp.ts) + ' to ' + fmt(tp.te) : fmt(x.t || 0);
}
/** A short key for grouping schedule lines: tapered walls never fall in the same group as a uniform wall of the same mean. */
export const thicknessKey = (x) => { const tp = taperOf(x); return tp ? Math.round(tp.ts * 10) / 10 + '~' + Math.round(tp.te * 10) / 10 : String(Math.round((x.t || 0) * 10) / 10); };

/**
 * The type's layers at the start and at the end of a tapered wall: the finishes keep their thickness, the variable (core) layer takes the
 * difference. → { a: layers, b: layers } (copies with `t`), or null when a layer cannot absorb it. No taper: both are the layers as they are.
 */
export function layersAtEnds(layers, ts = null, te = null) {
  const ls = (layers || []).map((l) => ({ ...l }));
  if (!(ts > 0) || !(te > 0)) return { a: ls, b: ls.map((l) => ({ ...l })) };
  const v = variableLayer(ls);
  if (v < 0) return { a: ls, b: ls.map((l) => ({ ...l })) };
  const rest = fixedLayersThickness(ls);
  if (ts - rest < MIN_CORE - EPS || te - rest < MIN_CORE - EPS) return null;
  const a = ls.map((l, i) => (i === v ? { ...l, t: ts - rest } : { ...l })), b = ls.map((l, i) => (i === v ? { ...l, t: te - rest } : { ...l }));
  return { a, b };
}

// ------------------------------------------------------------------------------------------------------ the plan grips
const unitOf = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
/** The face that holds for a wall: the stored one when it varies, else the one its location line gives (what a first taper keeps). */
export const fixedFaceOf = (wall) => taperOf(wall)?.fix || fixedSideFor(wall.justification, wall.extSide);
/** The two ends of the FREE face (where the grips stand), in plan points: { a, b, fix }. A one-thickness wall's free face is the face opposite the held one. */
export function freeFacePoints(wall) {
  const fix = fixedFaceOf(wall), tm = wall.t, ts = taperOf(wall)?.ts ?? tm, te = taperOf(wall)?.te ?? tm, u = unitOf(wall.a, wall.b), n = [-u[1], u[0]];
  const y0 = fix === 'left' ? tm / 2 - ts : ts - tm / 2, y1 = fix === 'left' ? tm / 2 - te : te - tm / 2;
  return { a: [wall.a[0] + n[0] * y0, wall.a[1] + n[1] * y0], b: [wall.b[0] + n[0] * y1, wall.b[1] + n[1] * y1], fix };
}
/** Where the normal to the wall through the held face at an end starts and which way the thickness grows: { o: point on the held face, d: unit vector toward the free side }. */
export function normalAtEnd(wall, end) {
  const fix = fixedFaceOf(wall), u = unitOf(wall.a, wall.b), n = [-u[1], u[0]], base = end === 'a' ? wall.a : wall.b, yf = fix === 'left' ? wall.t / 2 : -wall.t / 2;
  const sg = fix === 'left' ? -1 : 1;
  return { o: [base[0] + n[0] * yf, base[1] + n[1] * yf], d: [n[0] * sg, n[1] * sg], fix };
}
/** The thickness at an end that puts the free face on plan point p (square to the wall: p is projected on the normal). */
export function thicknessFor(wall, end, p) {
  const N = normalAtEnd(wall, end);
  return (p[0] - N.o[0]) * N.d[0] + (p[1] - N.o[1]) * N.d[1];
}
/** The wall as it will be when its ends are made ts and te (mean thickness, straight face held): { ...wall, a, b, t, ts, te, fix } for the preview and the outline. */
export function taperedRow(wall, ts, te) {
  const fix = fixedFaceOf(wall), tm = (ts + te) / 2, sh = centreShift(fix, wall.t, tm), u = unitOf(wall.a, wall.b), n = [-u[1], u[0]];
  return { ...wall, a: [wall.a[0] + n[0] * sh, wall.a[1] + n[1] * sh], b: [wall.b[0] + n[0] * sh, wall.b[1] + n[1] * sh], t: tm, ts, te, fix };
}
