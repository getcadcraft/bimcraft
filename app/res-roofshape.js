/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-roofshape.js — the plan of a barrel roof and of a mansard roof over a building's outline (MW.367), in the same shape
 * res-roofplan.js roofGeometry gives, so every consumer of a roof's plan (heightAt for walls that attach, the plan drawing,
 * the quantities, the openings) keeps working. No DOM, no IFC. Plan millimetres; heights are the underside, z = plate on the
 * wall lines (like the pitched roof).
 *
 *   readShape(raw) → { kind: 'barrel' | 'mansard', rise, springs, lower, upper, brk, barsAlong, barsAcross, barW, barD } | null
 *   shapedGeometry(outline, kinds, shape, { thickness, plate, overhang }) → plan | { error }
 *     plan.under(p) is the underside's height over p (null outside); plan.shape / plan.barrel / plan.mansard carry the maths.
 *
 * Barrel: over a rectangle the arch spans the short side and
 * (FX.1113: any other outline takes the arch over its smallest enclosing rectangle and is cut to the outline: no overhang there, the end walls rise to the curve). The arch spans the short side and
 * runs along the long one (springs 'long'), or the other way ('short'). The overhang is at the two ends and, for a plain barrel, along both eaves; the arch goes on past
 * the wall tops along its tangent by the same overhang (a glazed barrel has the end overhang only). Mansard: a convex outline; each pitched wall gets two slopes, a lower (steep) one up to
 * the break height and an upper one above it; a gable or "none" wall gets no slope and is filled up to the roof.
 */
import { barrelRoof, profileRoof, isRectangle, glazedPanes } from './res-roofcurved.js';

const D2R = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

/** The shape settings as stored (numbers in mm / degrees), or null for an ordinary pitched roof. */
export function readShape(raw) {
  if (!raw || (raw.kind !== 'barrel' && raw.kind !== 'mansard' && raw.kind !== 'profile')) return null;
  const n = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? Number(v) : d);
  const out = {
    kind: raw.kind, rise: n(raw.rise, 1500), springs: raw.springs === 'short' ? 'short' : 'long',
    lower: n(raw.lower, 70), upper: n(raw.upper, 20), brk: n(raw.brk, 2400),
    barsAlong: n(raw.barsAlong, 0), barsAcross: n(raw.barsAcross, 0), barW: n(raw.barW, 50), barD: n(raw.barD, 80),
  };
  if (raw.kind === 'profile') {   // MW.1054: a roof from a drawn profile: its id, the upper line (t 0..1, z mm), the width it was drawn at
    out.profile = String(raw.profile || ''); out.flip = raw.flip === true || /^(\.?T\.?|true)$/i.test(String(raw.flip ?? ''));
    const sec = typeof raw.section === 'string' ? (() => { try { return JSON.parse(raw.section); } catch (e) { return null; } })() : raw.section;
    const pts = Array.isArray(sec) ? sec : Array.isArray(sec?.p) ? sec.p : null;
    out.section = pts && pts.length >= 2 && pts.every((q) => Array.isArray(q) && Number.isFinite(Number(q[0])) && Number.isFinite(Number(q[1]))) ? pts.map((q) => [Number(q[0]), Number(q[1])]) : null;
    out.width = n(raw.width ?? sec?.w, 0);
    if (raw.gone) out.gone = true;
    if (out.section) out.rise = Math.max(...out.section.map((q) => q[1]));
  }
  return out;
}
export const shapeText = (s) => (s ? JSON.stringify([s.kind, s.rise, s.springs, s.lower, s.upper, s.brk, s.barsAlong, s.barsAcross, s.barW, s.barD, ...(s.kind === 'profile' ? [s.profile, s.flip, s.section] : [])]) : '');

export function shapedGeometry(outline, kinds, shape, { thickness = 200, plate = 0, overhang = 0, fascia = 0, soffit = false } = {}) {
  if (!shape) return { error: 'model.err.roofshape' };
  return boardsAndSoffit(shapedPlan(outline, kinds, shape, thickness, plate, overhang), outline, fascia, soffit);
}
function shapedPlan(outline, kinds, shape, thickness, plate, overhang) {
  if (shape.kind === 'profile') return profileGeometry(outline, kinds, shape, thickness, plate, overhang);
  return shape.kind === 'barrel' ? barrelGeometry(outline, kinds, shape, thickness, plate, overhang) : mansardGeometry(outline, kinds, shape, thickness, plate, overhang);
}

/**
 * MW.1708: a fascia board on every level eave run of a shaped roof and, where the eave stands out past the wall (5 mm or more, as on a
 * hip roof), a level soffit back to the wall: no higher than the underside at the eave, at the board's bottom when the board reaches below
 * it. Ends that are gables (rakes) get no soffit. A run's `a`, `b` are on the roof's top at the eave, `tv` the roof's depth there.
 */
function boardsAndSoffit(plan, outline, fascia, soffit) {
  if (plan.error) return plan;
  const n = outline.length;
  for (const run of plan.fascia) {
    const tv = run.tv ?? plan.thickness;
    run.board = fascia > 0 && !run.noBoard;
    if (!soffit || run.noBoard) continue;
    const p = outline[run.edge], q = outline[(run.edge + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    if (Math.abs((q[0] - p[0]) * (run.a[1] - p[1]) - (q[1] - p[1]) * (run.a[0] - p[0])) / L < 5) continue;
    const poly = [p, q, [run.b[0], run.b[1]], [run.a[0], run.a[1]]];
    if (areaOf(poly) < 1e4) continue;
    plan.soffit.push({ edge: run.edge, poly, z: Math.min(run.a[2] - tv, fascia > 0 ? run.a[2] - fascia : run.a[2] - tv) });
  }
  return plan;
}

const base = (outline, kinds, shape, thickness, plate) => ({ eave: outline, kinds, plate, thickness, lines: [], ridge: [], gables: [], fascia: [], soffit: [], shape, lengths: { ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0 } });
const perim = (P) => P.reduce((s, p, i) => s + Math.hypot(P[(i + 1) % P.length][0] - p[0], P[(i + 1) % P.length][1] - p[1]), 0);
function areaOf(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - p[1] * q[0]; } return Math.abs(a / 2); }

/** FX.1113: the smallest rectangle (any edge's direction) round an outline, as four anticlockwise points, edge 0 along u. */
export function enclosingRect(P) {
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of P) { const x = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], y = (p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const A = (x1 - x0) * (y1 - y0);
    if (!best || A < best.A - 1e-6) best = { A, a, u, v, x0, x1, y0, y1 };
  }
  if (!best || !(best.A > 1)) return null;
  const { a, u, v, x0, x1, y0, y1 } = best, pt = (x, y) => [a[0] + u[0] * x + v[0] * y, a[1] + u[1] * x + v[1] * y];
  return [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)];
}
/** An outline cut to the band lo <= f(p) <= hi (Sutherland-Hodgman against two lines); f gives the coordinate. */
export function clipBand(P, f, lo, hi) {
  const half = (poly, keep) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], fa = keep(a), fb = keep(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
    }
    return out;
  };
  return half(half(P, (p) => f(p) - lo), (p) => hi - f(p));
}
export const polyArea = (P) => (P.length < 3 ? 0 : areaOf(P));

function barrelGeometry(P0, kinds, shape, thickness, plate, ov) {
  const cut = !isRectangle(P0);   // FX.1113: an outline that is not a rectangle: the arch over its enclosing rectangle, cut to the outline
  const P = cut ? enclosingRect(P0) : P0;
  if (!P) return { error: 'res.err.barrelrect' };
  if (cut) ov = 0;
  const o = P[0];
  let u = [P[1][0] - o[0], P[1][1] - o[1]];
  const Lu = Math.hypot(u[0], u[1]);
  u = [u[0] / Lu, u[1] / Lu];
  const v = [-u[1], u[0]];   // outline is anticlockwise: v points into the building
  const loc = (p) => [dot([p[0] - o[0], p[1] - o[1]], u), dot([p[0] - o[0], p[1] - o[1]], v)];
  const glz = shape.barsAlong > 0 && shape.barsAcross > 0;
  const Q = P.map(loc);
  const W = Math.abs(Q[1][0] - Q[0][0]) || Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), H = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
  const longX = W >= H;
  const runX = shape.springs === 'short' ? !longX : longX;   // the direction the barrel runs along
  // glazed: one facet to a pane across the arch, so each pane is flat between its bars
  let curves = 16, glass = null;
  const length = runX ? W : H, span = runX ? H : W;
  const ext = Math.max(0, ov);
  const b0 = barrelRoof(Q, { rise: shape.rise, along: runX ? 'x' : 'y', thickness, curves, eave: ext });   // MW.613: the arc runs on past the eaves by the overhang (glazed too: two flat panes along the tangent)
  if (b0.error) return b0;
  if (glz) {
    glass = glazedPanes({ length, width: b0.arcLength, alongSpacing: shape.barsAlong, acrossSpacing: shape.barsAcross, barWidth: shape.barW });
    if (glass.error) return glass;
    if (glass.count > 400 || (b0.eave > 0 && glass.cols * (glass.rows + 2) > 400)) return { error: 'res.err.glazedmany' };
    curves = glass.rows;
  }
  const b = glz ? barrelRoof(Q, { rise: shape.rise, along: runX ? 'x' : 'y', thickness, curves, eave: ext }) : b0;
  if (glass && b.eave > 0) glass.eaveRows = 2;   // an eave pane each side, flat along the tangent
  const spanAll = span + 2 * b.eaveRun, lengthAll = length + 2 * ext, area = (b.arcLength + 2 * b.eave) * lengthAll;
  // the eave outline: the outline pushed out by the overhang at the two ends
  const along = runX ? u : v, across = runX ? v : u;
  const mid = [o[0] + (u[0] * W + v[0] * H) / 2, o[1] + (u[1] * W + v[1] * H) / 2];
  const corner = (la, ac) => [mid[0] + along[0] * la + across[0] * ac, mid[1] + along[1] * la + across[1] * ac];
  const eave = [corner(-lengthAll / 2, -spanAll / 2), corner(lengthAll / 2, -spanAll / 2), corner(lengthAll / 2, spanAll / 2), corner(-lengthAll / 2, spanAll / 2)];
  // wind them anticlockwise as the plan expects
  if (((eave[1][0] - eave[0][0]) * (eave[2][1] - eave[1][1]) - (eave[1][1] - eave[0][1]) * (eave[2][0] - eave[1][0])) < 0) eave.reverse();
  const plan = base(P0, kinds, shape, thickness, plate);
  plan.kind = 'barrel';
  plan.eave = eave;
  plan.barrel = { ...b, runX, frame: { o, u, v }, length: lengthAll, wallLength: length, mid, along, across, glass };
  plan.faces = [{ poly: eave, edge: -1, o: eave[0], u: along, n: across, c: 0, start: plate, slope: 0, pitch: Math.acos(Math.min(1, spanAll / (b.arcLength + 2 * b.eave))) / D2R }];
  plan.projected = spanAll * lengthAll;
  plan.area = area;
  plan.top = plate + b.rise + thickness;
  plan.under = (p) => { const z = b.underside(loc(p)); return z === null ? null : plate + z; };
  // the two end walls rise to the curve: gable ends on the edges that run across the barrel
  const endEdges = runX ? [1, 3] : [0, 2];
  plan.gables = endEdges.map((i) => ({ edge: i, a: P[i], b: P[(i + 1) % 4] }));
  // the crown line, for the plan
  plan.ridge = [[corner(-lengthAll / 2, 0)[0], corner(-lengthAll / 2, 0)[1], corner(lengthAll / 2, 0)[0], corner(lengthAll / 2, 0)[1]]];
  plan.lengths = { ridge: lengthAll, hip: 0, valley: 0, eave: 2 * lengthAll, rake: 0 };
  // strips across the arch, one per facet: a wall that attaches to the roof breaks its top where it crosses each strip's edge
  plan.polys = b.section.slice(0, -1).map((q, i) => { const q2 = b.section[i + 1]; return [corner(-lengthAll / 2, q[0]), corner(lengthAll / 2, q[0]), corner(lengthAll / 2, q2[0]), corner(-lengthAll / 2, q2[0])]; });
  // MW.613: the two long eaves, level runs the gutters follow (no board: board false). `edge` is the outline edge of the same side, so a picked edge means the same wall
  const tv = thickness / Math.max(0.2, Math.cos(b.halfAngle * D2R)), zEave = plate + b.zEdge - b.eaveDrop + tv;
  for (let i = 0; i < 4; i++) {
    const p = eave[i], q = eave[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), uu = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    if (Math.abs(uu[0] * along[0] + uu[1] * along[1]) < 0.999) continue;
    const mid2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let best = 0, bd = Infinity;
    P.forEach((a, k) => { const c = P[(k + 1) % 4], d = Math.hypot((a[0] + c[0]) / 2 - mid2[0], (a[1] + c[1]) / 2 - mid2[1]); if (Math.abs((c[0] - a[0]) * along[1] - (c[1] - a[1]) * along[0]) < 1e-6 * Math.hypot(c[0] - a[0], c[1] - a[1]) && d < bd) { bd = d; best = k; } });
    plan.fascia.push({ kind: 'eave', edge: best, a: [p[0], p[1], zEave], b: [q[0], q[1], zEave], n: [-uu[1], uu[0]], len: L, tv, noBoard: b.halfAngle > 89 });   // a half round meets the wall upright: no eave to board
  }
  plan.arcLength = b.arcLength;
  plan.glazedArea = glass ? glass.area + (b.eave > 0 ? 2 * b.eave * lengthAll : 0) : 0;
  if (cut) cutToOutline(plan, P0, { b, glass, along, across, mid, runX, plate, thickness, endEdges, ratio: null });
  return plan;
}

/**
 * FX.1113: a barrel over an outline that is not a rectangle. The arch is the one over the enclosing rectangle (maths above); what the roof is over is the outline:
 * the plan the others read (faces, strips, crown line, eaves, end walls) and the areas are the outline's, cut strip by strip (each facet of the arch is flat, so a strip's
 * area is its plan area over the cosine of its slope). plan.barrel.clip is the outline in the barrel's own measures (along the run, across it, from its middle) for the writer.
 */
function cutToOutline(plan, P, { b, glass, along, across, mid, runX, plate }) {
  const rot = [-along[1], along[0]];
  const loc = (p) => [(p[0] - mid[0]) * along[0] + (p[1] - mid[1]) * along[1], (p[0] - mid[0]) * rot[0] + (p[1] - mid[1]) * rot[1]];
  const back = (la, ac) => [mid[0] + along[0] * la + rot[0] * ac, mid[1] + along[1] * la + rot[1] * ac];
  const acr = (p) => (p[0] - mid[0]) * rot[0] + (p[1] - mid[1]) * rot[1];
  const sec = b.section;
  let area = 0, glazed = 0;
  plan.polys = [];
  for (let i = 0; i < sec.length - 1; i++) {
    const x0 = Math.min(sec[i][0], sec[i + 1][0]), x1 = Math.max(sec[i][0], sec[i + 1][0]);
    const strip = clipBand(P, acr, x0 - (i === 0 ? 1e9 : 0), x1 + (i === sec.length - 2 ? 1e9 : 0));
    const dx = sec[i + 1][0] - sec[i][0], dz = sec[i + 1][1] - sec[i][1], cos = Math.abs(dx) / (Math.hypot(dx, dz) || 1);
    const a = polyArea(strip);
    if (a > 1) { plan.polys.push(strip); area += a / Math.max(0.05, cos); }
  }
  plan.projected = polyArea(P);
  plan.area = area;
  plan.glazedArea = glass ? area : 0;
  plan.eave = P;
  plan.faces = [{ ...plan.faces[0], poly: P }];
  plan.barrel.clip = P.map(loc);
  plan.barrel.cut = true;
  // end walls: every edge that does not run along the barrel rises to the curve; an edge along it is an eave
  const gables = [], fascia = [];
  P.forEach((a, i) => {
    const c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, uu = [(c[0] - a[0]) / L, (c[1] - a[1]) / L];
    if (Math.abs(uu[0] * along[0] + uu[1] * along[1]) >= 0.999) fascia.push({ kind: 'eave', edge: i, a: [a[0], a[1], plate + b.zEdge + plan.thickness], b: [c[0], c[1], plate + b.zEdge + plan.thickness], n: [-uu[1], uu[0]], len: L, tv: plan.thickness });
    else gables.push({ edge: i, a, b: c });
  });
  plan.gables = gables; plan.fascia = fascia;
  // the crown line over the outline: where the line across = 0 is inside it
  const hit = [];
  for (let i = 0; i < P.length; i++) {
    const a = loc(P[i]), c = loc(P[(i + 1) % P.length]);
    if ((a[1] > 0) !== (c[1] > 0)) hit.push(a[0] + (c[0] - a[0]) * (0 - a[1]) / (c[1] - a[1]));
  }
  hit.sort((x, y) => x - y);
  plan.ridge = []; let ridge = 0;
  for (let i = 0; i + 1 < hit.length; i += 2) { const p = back(hit[i], 0), q = back(hit[i + 1], 0); plan.ridge.push([p[0], p[1], q[0], q[1]]); ridge += hit[i + 1] - hit[i]; }
  plan.lengths = { ridge, hip: 0, valley: 0, eave: fascia.reduce((s, f) => s + f.len, 0), rake: 0 };
}

// ------------------------------------------------------------------------------------------------------------ profile (MW.1054)
function profileGeometry(P, kinds, shape, thickness, plate, ov) {
  if (!isRectangle(P)) return { error: 'res.err.profilerect' };
  if (!shape.section) return { error: 'res.err.profilegone' };
  const o = P[0];
  let u = [P[1][0] - o[0], P[1][1] - o[1]];
  const Lu = Math.hypot(u[0], u[1]);
  u = [u[0] / Lu, u[1] / Lu];
  const v = [-u[1], u[0]];   // outline is anticlockwise: v points into the building
  const loc = (p) => [dot([p[0] - o[0], p[1] - o[1]], u), dot([p[0] - o[0], p[1] - o[1]], v)];
  const Q = P.map(loc);
  const W = Math.abs(Q[1][0] - Q[0][0]) || Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), H = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
  const longX = W >= H;
  const runX = shape.springs === 'short' ? !longX : longX;
  const length = runX ? W : H;
  const ext = Math.max(0, ov);
  const b = profileRoof(Q, { section: shape.section, along: runX ? 'x' : 'y', thickness, eave: ext, flip: shape.flip });
  if (b.error) return b;
  const [e0, e1] = b.eaves;
  const spanAll = b.span + e0.run + e1.run, lengthAll = length + 2 * ext, area = (b.arcLength + e0.len + e1.len) * lengthAll;
  const along = runX ? u : v, across = runX ? v : u;
  const mid = [o[0] + (u[0] * W + v[0] * H) / 2, o[1] + (u[1] * W + v[1] * H) / 2];
  const corner = (la, ac) => [mid[0] + along[0] * la + across[0] * ac, mid[1] + along[1] * la + across[1] * ac];
  const eave = [corner(-lengthAll / 2, -b.span / 2 - e0.run), corner(lengthAll / 2, -b.span / 2 - e0.run), corner(lengthAll / 2, b.span / 2 + e1.run), corner(-lengthAll / 2, b.span / 2 + e1.run)];
  if (((eave[1][0] - eave[0][0]) * (eave[2][1] - eave[1][1]) - (eave[1][1] - eave[0][1]) * (eave[2][0] - eave[1][0])) < 0) eave.reverse();
  const plan = base(P, kinds, shape, thickness, plate);
  plan.kind = 'profile';
  plan.eave = eave;
  plan.profile = { ...b, runX, frame: { o, u, v }, length: lengthAll, wallLength: length, mid, along, across };
  plan.faces = [{ poly: eave, edge: -1, o: eave[0], u: along, n: across, c: 0, start: plate, slope: 0, pitch: Math.acos(Math.min(1, spanAll / (b.arcLength + e0.len + e1.len))) / D2R }];
  plan.projected = spanAll * lengthAll;
  plan.area = area;
  plan.top = plate + b.rise + thickness;
  plan.under = (p) => { const z = b.underside(loc(p)); return z === null ? null : plate + z; };
  const endEdges = runX ? [1, 3] : [0, 2];
  plan.gables = endEdges.map((i) => ({ edge: i, a: P[i], b: P[(i + 1) % 4] }));
  // the high point of the line, for the plan
  const hi = b.section.reduce((m, q) => (q[1] > m[1] ? q : m), b.section[0]);
  plan.ridge = [[corner(-lengthAll / 2, hi[0])[0], corner(-lengthAll / 2, hi[0])[1], corner(lengthAll / 2, hi[0])[0], corner(lengthAll / 2, hi[0])[1]]];
  plan.lengths = { ridge: lengthAll, hip: 0, valley: 0, eave: 2 * lengthAll, rake: 0 };
  plan.polys = b.section.slice(0, -1).map((q, i) => { const q2 = b.section[i + 1]; return [corner(-lengthAll / 2, q[0]), corner(lengthAll / 2, q[0]), corner(lengthAll / 2, q2[0]), corner(-lengthAll / 2, q2[0])]; });
  // the two long eaves at their own heights (gutters follow them)
  for (let i = 0; i < 4; i++) {
    const p = eave[i], q = eave[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), uu = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    if (Math.abs(uu[0] * along[0] + uu[1] * along[1]) < 0.999) continue;
    const mid2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const side = dot([mid2[0] - mid[0], mid2[1] - mid[1]], across) < 0 ? e0 : e1;
    let best = 0, bd = Infinity;
    P.forEach((a, k) => { const c = P[(k + 1) % 4], d = Math.hypot((a[0] + c[0]) / 2 - mid2[0], (a[1] + c[1]) / 2 - mid2[1]); if (Math.abs((c[0] - a[0]) * along[1] - (c[1] - a[1]) * along[0]) < 1e-6 * Math.hypot(c[0] - a[0], c[1] - a[1]) && d < bd) { bd = d; best = k; } });
    const zE = plate + side.z + thickness;
    plan.fascia.push({ kind: 'eave', edge: best, a: [p[0], p[1], zE], b: [q[0], q[1], zE], n: [-uu[1], uu[0]], len: L, tv: thickness });
  }
  plan.arcLength = b.arcLength;
  plan.glazedArea = 0;
  return plan;
}

// ----------------------------------------------------------------------------------------------------------- mansard
function clipHalf(poly, nx, ny, c) {
  const out = [], f = (p) => nx * p[0] + ny * p[1] - c;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function inConvex(p, P) {
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < -1e-6) return false; }
  return true;
}
function isConvex(P) {
  let sign = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length];
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-6) continue;
    if (!sign) sign = Math.sign(z); else if (Math.sign(z) !== sign) return false;
  }
  return true;
}

function mansardGeometry(P, kinds, shape, thickness, plate, ov = 0) {
  const { lower, upper, brk } = shape;
  if (!(lower > 1 && lower < 89.5) || !(upper > 1 && upper < 89.5)) return { error: 'model.err.pitch' };
  if (!(upper < lower)) return { error: 'res.err.mansardpitch' };
  if (!(brk > 0)) return { error: 'res.err.mansardbreak' };
  if (!isConvex(P)) return { error: 'res.err.mansardconvex' };
  const n = P.length, tl = Math.tan(lower * D2R), tu = Math.tan(upper * D2R);
  const run1 = brk / tl;
  const E = P.map((a, i) => { const b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), uu = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, u: uu, n: [-uu[1], uu[0]] }; });
  const pitched = E.map((_, i) => i).filter((i) => kinds[i]?.kind === 'pitch');
  if (!pitched.length) return { error: 'res.err.nopitch' };
  // the break must sit below where the lower slopes would meet: tested against the widest point of the outline
  let inner = 0;
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), G = 40;
  for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
    const p = [x0 + (x1 - x0) * i / G, y0 + (y1 - y0) * j / G];
    if (!inConvex(p, P)) continue;
    const d = Math.min(...pitched.map((k) => dot([p[0] - E[k].a[0], p[1] - E[k].a[1]], E[k].n)));
    if (d > inner) inner = d;
  }
  if (!(run1 < inner * 0.999)) return { error: 'res.err.mansardbreak' };
  // every plane: z = g·p + h (g = slope · inward normal); the roof is the lowest of them all (the profile is concave)
  const planes = [];
  for (const i of pitched) {
    const e = E[i], off = dot(e.n, e.a);
    planes.push({ edge: i, seg: 0, s: tl, pitch: lower, g: [tl * e.n[0], tl * e.n[1]], h: -tl * off });
    planes.push({ edge: i, seg: 1, s: tu, pitch: upper, g: [tu * e.n[0], tu * e.n[1]], h: brk - run1 * tu - tu * off });
  }
  // MW.613: the eave overhang: the outline pushed out by `ov` on every pitched wall (gable and flush walls stay), and the lower slope runs on down past the wall line
  let Po = P;
  if (ov > 0) {
    const bx = [Math.min(...xs) - ov - 1, Math.min(...ys) - ov - 1, Math.max(...xs) + ov + 1, Math.max(...ys) + ov + 1];
    Po = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]];
    for (let i = 0; i < n; i++) { const e = E[i], off = kinds[i]?.kind === 'pitch' ? ov : 0; Po = clipHalf(Po, -e.n[0], -e.n[1], -dot(e.n, e.a) + off); }
  }
  const faces = [];
  for (const a of planes) {
    let poly = Po.slice();
    for (const b of planes) {
      if (b === a) continue;
      poly = clipHalf(poly, a.g[0] - b.g[0], a.g[1] - b.g[1], b.h - a.h);
      if (poly.length < 3) break;
    }
    if (poly.length < 3 || areaOf(poly) < 1) continue;
    const e = E[a.edge];
    faces.push({ edge: a.edge, seg: a.seg, poly, o: e.a, u: e.u, n: e.n, c: 0, start: plate + (a.seg === 0 ? 0 : brk - run1 * tu), slope: a.s, pitch: a.pitch });
  }
  if (!faces.length) return { error: 'model.err.roofshape' };
  const plan = base(P, kinds, shape, thickness, plate);
  plan.kind = 'mansard';
  plan.faces = faces;
  plan.mansard = { run1, brk, lower, upper };
  plan.projected = areaOf(Po);
  plan.eave = Po;
  plan.area = faces.reduce((s, f) => s + areaOf(f.poly) / Math.cos(f.pitch * D2R), 0);
  plan.under = (p) => { if (!inConvex(p, Po)) return null; const z = Math.min(...planes.map((q) => q.g[0] * p[0] + q.g[1] * p[1] + q.h)); return plate + (inConvex(p, P) ? Math.max(0, z) : z); };   // past the wall line the eave drops below the plate
  plan.top = plate + Math.max(...P.map((p) => plan.under(p) || 0).concat([0])) + thickness;
  let top = 0;
  for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) { const p = [x0 + (x1 - x0) * i / G, y0 + (y1 - y0) * j / G]; const z = plan.under(p); if (z !== null && z - plate > top) top = z - plate; }
  plan.top = plate + top + thickness;
  plan.gables = E.map((e, i) => ({ e, i })).filter(({ i }) => kinds[i]?.kind !== 'pitch').map(({ e, i }) => ({ edge: i, a: e.a, b: e.b }));
  // ridge / break lines are where two faces of the same slope set meet
  const seen = new Map();
  for (const f of faces) for (let i = 0; i < f.poly.length; i++) {
    const a = f.poly[i], b = f.poly[(i + 1) % f.poly.length], k = [a, b].map((p) => Math.round(p[0]) + ',' + Math.round(p[1])).sort().join('|');
    seen.set(k, [(seen.get(k) || [0])[0] + 1, [a[0], a[1], b[0], b[1]]]);
  }
  plan.ridge = [...seen.values()].filter(([c]) => c === 2).map(([, l]) => l);
  // MW.613: the foot of each lower slope is a level eave run the gutters follow (a face's edge on the outline pushed out by the overhang)
  for (const f of faces) {
    if (f.seg !== 0) continue;
    const e = E[f.edge], want = dot(e.n, e.a) - (kinds[f.edge]?.kind === 'pitch' ? ov : 0);
    for (let i = 0; i < f.poly.length; i++) {
      const p = f.poly[i], q = f.poly[(i + 1) % f.poly.length];
      if (Math.abs(dot(e.n, p) - want) > 1 || Math.abs(dot(e.n, q) - want) > 1) continue;
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 1) continue;
      const zf = (r) => plate + tl * (dot(e.n, r) - dot(e.n, e.a)) + thickness / Math.cos(lower * D2R);
      const fwd = (q[0] - p[0]) * e.u[0] + (q[1] - p[1]) * e.u[1] >= 0, [a, b] = fwd ? [p, q] : [q, p];
      plan.fascia.push({ kind: 'eave', edge: f.edge, a: [a[0], a[1], zf(a)], b: [b[0], b[1], zf(b)], n: e.n, len: L, tv: thickness / Math.cos(lower * D2R) });
    }
  }
  plan.lengths = { ridge: 0, hip: 0, valley: 0, eave: pitched.reduce((s, i) => s + E[i].L, 0), rake: 0 };
  return plan;
}
