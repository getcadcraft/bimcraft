/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc.js (cc-curves): what a round IFC element really measures, from its own profile, while cc-ifc draws it faceted. DOM-free.
 * Canonical in lib/curves; hosts that have cc-ifc carry a copy in dev/curves/ (node tools/curves/sync.mjs).
 *
 *   exactRound(geo, productId) → { volume (m³), plan (m², null unless the section lies flat) } | null      geo = api.geometry(mid)
 *
 * By formula for ONE straight extrusion (IfcExtrudedAreaSolid, directly or through IfcMappedItem) of a circle or hollow circle
 * profile, or of an outline with straight sides and full circles (round holes), and for IfcRightCircularCylinder. Anything that changes
 * the shape afterwards (an opening, a boolean, a taper, a second solid) goes to geo.trueVolume (the shape built with finer circles),
 * which answers null when nothing is curved: the caller keeps the mesh's number.
 * A file's own quantities come first: that is the caller's rule.
 */
// no imports: a host may be handed another app's cc-ifc (SuperCad reads with BimCraft's), so everything comes through `geo`
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => { const r = i % 4, c = i - r; return a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3]; });
const det3 = (m) => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);

/** The corners of a polyline, or of an indexed poly curve with straight segments only. */
function corners(g, id) {
  if (g.t(id) === 'IFCPOLYLINE') return g.refs(g.a(id, 'Points')).map((p) => g.point(p));
  const list = g.a(g.ref(g.a(id, 'Points')), 'CoordList'), seg = g.a(id, 'Segments');
  if (!Array.isArray(list)) return [];
  const pts = list.map((p) => [g.num(p[0], 0), g.num(p[1], 0)]);
  if (!Array.isArray(seg) || !seg.length) return pts;
  return seg.flatMap((s) => (s.value || []).map((v) => pts[g.num(v, 1) - 1]).filter(Boolean));
}

const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const related = (geo, id, rel, attr) => (geo.f.inverse(rel, attr).get(id) || []).length > 0;   // the file keeps the index, rebuilt after an edit

/** The area inside one profile curve: a full circle, or straight sides only. null = some other curve. */
function loopArea(g, id) {
  const t = g.t(id);
  if (t === 'IFCCIRCLE') { const r = g.num(g.a(id, 'Radius'), 0); return r > 0 ? { area: Math.PI * r * r, round: true } : null; }
  if (t === 'IFCINDEXEDPOLYCURVE') {
    const seg = g.a(id, 'Segments');
    if (Array.isArray(seg) && seg.some((s) => s?.typed !== 'IFCLINEINDEX')) return null;
  } else if (t !== 'IFCPOLYLINE') return null;
  const P = corners(g, id);
  let a = 0;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return P.length >= 3 ? { area: Math.abs(a) / 2, round: false } : null;
}

/** A profile's true area in file units², only when a circle is part of it (else the mesh is already exact). */
function profileArea(g, id) {
  const t = g.t(id);
  if (t === 'IFCCIRCLEPROFILEDEF') { const r = g.num(g.a(id, 'Radius'), 0); return r > 0 ? Math.PI * r * r : null; }
  if (t === 'IFCCIRCLEHOLLOWPROFILEDEF') {
    const r = g.num(g.a(id, 'Radius'), 0), w = g.num(g.a(id, 'WallThickness'), 0);
    return r > 0 && w > 0 && w < r ? Math.PI * (r * r - (r - w) * (r - w)) : null;
  }
  if (t !== 'IFCARBITRARYCLOSEDPROFILEDEF' && t !== 'IFCARBITRARYPROFILEDEFWITHVOIDS') return null;
  const outer = loopArea(g, g.ref(g.a(id, 'OuterCurve')));
  if (!outer) return null;
  let area = outer.area, round = outer.round;
  for (const c of g.refs(g.a(id, 'InnerCurves'))) {
    const h = loopArea(g, c);
    if (!h) return null;
    area -= h.area; round = round || h.round;
  }
  return round && area > 0 ? area : null;
}

export function exactRound(geo, productId) {
  const plain = fromProfile(geo, productId);
  if (plain) return plain;
  // openings, clippings, booleans, revolves, spheres: the shape built finer and finer (cc-ifc geometry.js)
  try { const volume = geo.trueVolume?.(productId); return volume > 0 ? { volume, plan: null } : null; } catch { return null; }
}

/** One straight extrusion of a circle (or a circular cylinder): the closed formula. */
function fromProfile(geo, productId) {
  const g = geo.g;
  try {
    if (related(geo, productId, 'IFCRELVOIDSELEMENT', 'RelatingBuildingElement')) return null;
    if (related(geo, productId, 'IFCRELPROJECTSELEMENT', 'RelatingElement')) return null;
    const reps = geo.bodyReps(productId);
    const items = reps.flatMap((r) => g.refs(g.a(r, 'Items')));
    if (items.length !== 1) return null;
    let id = items[0], m = I4();
    for (let depth = 0; g.t(id) === 'IFCMAPPEDITEM'; depth++) {
      if (depth > 8) return null;
      const src = g.ref(g.a(id, 'MappingSource')), origin = g.ref(g.a(src, 'MappingOrigin'));
      const om = g.t(origin)?.startsWith('IFCCARTESIANTRANSFORMATIONOPERATOR') ? g.operator(origin) : g.axis2(origin);
      m = mul(m, mul(g.operator(g.ref(g.a(id, 'MappingTarget'))), om));
      const inner = g.refs(g.a(g.ref(g.a(src, 'MappedRepresentation')), 'Items'));
      if (inner.length !== 1) return null;
      id = inner[0];
    }
    const unit = g.lengthUnit || 1, k = Math.abs(det3(m)) * unit * unit * unit;
    const t = g.t(id);
    if (t === 'IFCRIGHTCIRCULARCYLINDER') {
      const r = g.num(g.a(id, 'Radius'), 0), h = g.num(g.a(id, 'Height'), 0);
      return r > 0 && h > 0 ? { volume: Math.PI * r * r * h * k, plan: null } : null;
    }
    if (t !== 'IFCEXTRUDEDAREASOLID') return null;
    const area = profileArea(g, g.ref(g.a(id, 'SweptArea'))), depth = g.num(g.a(id, 'Depth'), 0);
    if (area === null || !(depth > 0)) return null;
    const dir = g.dir(g.ref(g.a(id, 'ExtrudedDirection')), [0, 0, 1]);
    const lean = Math.abs(dir[2]) / (Math.hypot(dir[0], dir[1], dir[2]) || 1);
    // plan area: the section's own true area, when it lies flat in the world and nothing stretched it
    const W = mul(g.placement(g.ref(g.a(productId, 'ObjectPlacement'))), mul(m, g.axis2(g.ref(g.a(id, 'Position')))));
    const s = Math.cbrt(Math.abs(det3(m)));
    const rigid = [0, 4, 8].every((c) => Math.abs(Math.hypot(m[c], m[c + 1], m[c + 2]) - s) <= 1e-9 * s);
    const flat = rigid && Math.abs(W[10]) / (Math.hypot(W[8], W[9], W[10]) || 1) > 1 - 1e-9;
    return { volume: area * depth * lean * k, plan: flat ? area * s * s * unit * unit : null };
  } catch { return null; }
}
