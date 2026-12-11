/* SPDX-License-Identifier: Apache-2.0 */
/**
 * niche-recess.js — MW.46: a recess another program wrote (an IfcOpeningElement typed as a recess, without CadCraft_Niche) read
 * as a niche when its body is ONE box square to the wall's face. Read only; no DOM.
 *   boxCorners(w, line) → the 8 corners of the opening's single extruded rectangle in its own axes (file units), or null
 *   nicheOfBox(corners, wall, tol) → { offset, width, height, sill, depth, face } (mm; corners in the wall's axes, mm) or null
 *   foreignNiche(w, line, wall) → the same from the line, or null: anything else (two bodies, a clipped or slanted solid, a turned
 *     box, a box through the whole wall or outside it, a filled opening is the caller's test) stays what it was.
 */
import { val } from './ifc-util.js';

const typeIs = (w, id, name) => w.api.GetLineType(w.mid, id) === w.api.GetTypeCodeFromName(name);
const line = (w, h) => (h && val(h) ? w.api.GetLine(w.mid, val(h), false) : null);
const nums = (list) => (list || []).map((v) => Number(val(v)));
const unit = (v) => { const L = Math.hypot(v[0], v[1], v[2]); return L > 1e-12 ? [v[0] / L, v[1] / L, v[2] / L] : null; };

/** The recess typing: IFC4's PredefinedType RECESS, or (IFC2X3 has none) the ObjectType word. */
export function isRecess(l) {
  return String(val(l.PredefinedType) || '').toUpperCase() === 'RECESS' || /^recess$/i.test(String(val(l.ObjectType) || ''));   // i18n-ignore: IFC values
}

/** The four corners of a rectangle profile (2D, file units), or null for any other outline. */
function rectOutline(w, id) {
  const p = w.api.GetLine(w.mid, id, false);
  if (typeIs(w, id, 'IFCRECTANGLEPROFILEDEF')) {
    const at = line(w, p.Position), o = at ? nums(line(w, at.Location)?.Coordinates) : [0, 0];
    const rd = at && line(w, at.RefDirection), d = rd ? nums(rd.DirectionRatios) : [1, 0];
    const L = Math.hypot(d[0], d[1]) || 1, x = [d[0] / L, d[1] / L], y = [-x[1], x[0]];
    const a = Number(val(p.XDim)) / 2, b = Number(val(p.YDim)) / 2;
    return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [(o[0] || 0) + x[0] * u + y[0] * v, (o[1] || 0) + x[1] * u + y[1] * v]);
  }
  if (!typeIs(w, id, 'IFCARBITRARYCLOSEDPROFILEDEF')) return null;
  const curve = val(p.OuterCurve);
  let pts = null;
  if (curve && typeIs(w, curve, 'IFCPOLYLINE')) pts = (w.api.GetLine(w.mid, curve, false).Points || []).map((h) => nums(line(w, h)?.Coordinates));
  else if (curve && typeIs(w, curve, 'IFCINDEXEDPOLYCURVE')) {
    const c = w.api.GetLine(w.mid, curve, false);
    const list = (line(w, c.Points)?.CoordList || []).map((r) => nums(r));
    const index = [];
    for (const s of c.Segments || []) {
      if (!/LINEINDEX/i.test(String(s?.name || s?.constructor?.name || ''))) return null;   // an arc, or a form this cannot read
      index.push(...nums(Array.isArray(s.value) ? s.value : [s.value]));
    }
    pts = index.length ? index.filter((v, i) => i === 0 || v !== index[i - 1]).map((i) => list[i - 1]) : list;
  }
  if (!pts || pts.some((q) => !q || q.length < 2)) return null;
  const out = pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 1e-9);
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-9) out.pop();
  return out.length === 4 ? out : null;
}

export function boxCorners(w, l) {
  const shape = line(w, l.Representation);
  let reps = (shape?.Representations || []).map((h) => line(w, h)).filter(Boolean);
  if (reps.length > 1) reps = reps.filter((r) => String(val(r.RepresentationIdentifier)) === 'Body');
  if (reps.length !== 1 || (reps[0].Items || []).length !== 1) return null;
  const id = val(reps[0].Items[0]);
  if (!typeIs(w, id, 'IFCEXTRUDEDAREASOLID')) return null;
  const solid = w.api.GetLine(w.mid, id, false);
  const outline = rectOutline(w, val(solid.SweptArea));
  if (!outline) return null;
  const pos = line(w, solid.Position);
  const O = pos ? nums(line(w, pos.Location)?.Coordinates) : [0, 0, 0];
  const Z = unit(pos && line(w, pos.Axis) ? nums(line(w, pos.Axis).DirectionRatios) : [0, 0, 1]);
  const R = pos && line(w, pos.RefDirection) ? nums(line(w, pos.RefDirection).DirectionRatios) : [1, 0, 0];
  if (!Z) return null;
  const k = R[0] * Z[0] + R[1] * Z[1] + R[2] * Z[2];
  const X = unit([R[0] - k * Z[0], R[1] - k * Z[1], R[2] - k * Z[2]]);
  if (!X) return null;
  const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
  const to = (v) => [0, 1, 2].map((i) => X[i] * v[0] + Y[i] * v[1] + Z[i] * v[2]);
  const dir = unit(nums(line(w, solid.ExtrudedDirection)?.DirectionRatios));
  const depth = Number(val(solid.Depth));
  if (!dir || !(depth > 0)) return null;
  const E = to(dir);
  const base = outline.map(([u, v]) => { const q = to([u, v, 0]); return [0, 1, 2].map((i) => (O[i] || 0) + q[i]); });
  return [...base, ...base.map((p) => [0, 1, 2].map((i) => p[i] + E[i] * depth))];
}

export function nicheOfBox(corners, wall, tol = 0.5) {
  const lo = [0, 1, 2].map((i) => Math.min(...corners.map((c) => c[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...corners.map((c) => c[i])));
  const seen = new Set();
  for (const c of corners) {
    let key = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(c[i] - hi[i]) <= tol) key |= 1 << i;
      else if (Math.abs(c[i] - lo[i]) > tol) return null;   // turned or sheared: not square to the face
    }
    seen.add(key);
  }
  if (seen.size !== 8) return null;
  const t = wall.t, left = hi[1] >= t / 2 - tol, right = lo[1] <= -t / 2 + tol;
  if (left === right) return null;   // through the whole wall (a hole), or buried inside it
  const depth = left ? t / 2 - lo[1] : hi[1] + t / 2;
  const width = hi[0] - lo[0], height = hi[2] - lo[2];
  if (!(depth > tol && depth < t - tol && width > tol && height > tol)) return null;
  if (lo[0] < -tol || hi[0] > wall.len + tol || lo[2] < -tol || hi[2] > wall.height + tol) return null;
  return { offset: lo[0], width, height, sill: lo[2] + (wall.baseOffset || 0), depth, face: left ? 'left' : 'right' };
}

export function foreignNiche(w, l, wall) {
  if (!isRecess(l) || wall.bulge || !val(l.ObjectPlacement)) return null;
  const local = boxCorners(w, l);
  if (!local) return null;
  const M = w.relMatrix(wall.lp, val(l.ObjectPlacement)), u = w.unitMm;
  const corners = local.map(([x, y, z]) => [0, 1, 2].map((i) => (M[i] * x + M[4 + i] * y + M[8 + i] * z) * u + M[12 + i]));
  return nicheOfBox(corners, wall);
}
