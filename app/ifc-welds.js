/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-welds.js — weld markers (0.14 CVT.2). A weld in an IFC file is often an IfcFastener with only its line (a curve, no body), so
 * the geometry pass draws nothing for it. This makes a MARKER for each: a plain six-sided rod along the file's weld line, thick
 * enough to see and pick, sized from the stated weld size. It is NOT the bead's shape (which side a weld faces is not known here).
 * Markers are kept apart from the model's own meshes (`model.markers`, not `model.batches`): quantities, volumes, clashes, renders
 * and every export read `batches` and never see them. Nothing is written into the file. No DOM, no three.js.
 *
 *   await weldMarkers(api, mid, { keyBase, drawn, storeyOf, recentre }) → { batches, ids, noLine }
 *       drawn: Map/Set of expressIDs that already have a mesh (a weld with a body of its own is left as the file has it)
 *       ids: welds given a marker · noLine: welds with no usable line (nothing is drawn for them)
 *       batches: viewer batch shape (positions, normals, indices, triIds, elems, color, storey) + `marker: 'weld'` and
 *       `lines`: { positions (segment pairs), ids, s0, sn } the weld lines themselves (keys = keyBase + expressID)
 *   weldJoins(api, mid, id) → expressIDs of the parts the file says this weld joins (IfcRelConnectsWithRealizingElements)
 *   isWeld(api, mid, id)
 */
import { curvePoints } from './ifc/geo-curve.js';
import { mul, I4 } from './ifc/geo-math.js';

export const WELD_COLOR = [0.91, 0.35, 0.05, 1];
const SIDES = 6;
const CURVES = new Set(['IFCPOLYLINE', 'IFCINDEXEDPOLYCURVE', 'IFCCOMPOSITECURVE', 'IFCCOMPOSITECURVEONSURFACE', 'IFCTRIMMEDCURVE', 'IFCCIRCLE', 'IFCELLIPSE',
  'IFCBSPLINECURVEWITHKNOTS', 'IFCRATIONALBSPLINECURVEWITHKNOTS', 'IFCSURFACECURVE', 'IFCINTERSECTIONCURVE', 'IFCSEAMCURVE', 'IFCOFFSETCURVE2D']);

/** Marker radius in metres for a stated weld size in metres (0 = none stated): 3/4 of the size, kept between 3 and 25 mm. */
export const markerRadius = (size) => (size > 0 ? Math.min(0.025, Math.max(0.003, size * 0.75)) : 0.004);

function weldTest(g, id) {
  const f = g.f;
  const named = (x) => ['Name', 'ObjectType', 'Description', 'ElementType'].some((a) => /\bweld/i.test(g.str(g.a(x, a)) || ''));
  const pt = g.enm(g.a(id, 'PredefinedType'));
  if (pt === 'WELD') return true;
  if (pt === 'GLUE' || pt === 'MORTAR') return false;
  if (named(id)) return true;
  for (const rel of f.inverse('IFCRELDEFINESBYTYPE', 'RelatedObjects').get(id) || []) {
    const ty = g.ref(g.a(rel, 'RelatingType'));
    if (ty !== null && (g.enm(g.a(ty, 'PredefinedType')) === 'WELD' || named(ty))) return true;
  }
  return false;
}

/** The largest weld size the file states for this weld, in file units (0 = none): both sides of "Weld Properties", or Pset_FastenerWeld. */
function statedSize(g, id, cache) {
  let best = 0;
  for (const rel of g.f.inverse('IFCRELDEFINESBYPROPERTIES', 'RelatedObjects').get(id) || []) {
    const ps = g.ref(g.a(rel, 'RelatingPropertyDefinition'));
    if (ps === null) continue;
    let v = cache.get(ps);
    if (v === undefined) {
      v = 0;
      const name = String(g.str(g.a(ps, 'Name')) || '');
      const want = /^weld properties$/i.test(name) ? /^size (above|below) line$/i : /^pset_fastenerweld$/i.test(name) ? /^(z|a|s)$/i : null;
      if (want) {
        for (const p of g.refs(g.a(ps, 'HasProperties'))) {
          if (!want.test(g.str(g.a(p, 'Name')) || '')) continue;
          const n = g.num(g.a(p, 'NominalValue'), 0);
          if (n > v) v = n;
        }
      }
      cache.set(ps, v);
    }
    if (v > best) best = v;
  }
  return best;
}

/** The weld's lines in its own placement's coordinates: every curve of every representation (mapped items and curve sets followed). */
function linesOf(g, id) {
  const out = [];
  const shape = g.ref(g.a(id, 'Representation'));
  if (shape === null) return out;
  const item = (it, m, depth) => {
    const t = g.t(it);
    if (!t || depth > 8) return;
    if (t === 'IFCMAPPEDITEM') {
      const src = g.ref(g.a(it, 'MappingSource')), origin = g.ref(g.a(src, 'MappingOrigin'));
      const om = g.t(origin)?.startsWith('IFCCARTESIANTRANSFORMATIONOPERATOR') ? g.operator(origin) : g.axis2(origin);
      const tm = mul(m, mul(g.operator(g.ref(g.a(it, 'MappingTarget'))), om));
      for (const x of g.refs(g.a(g.ref(g.a(src, 'MappedRepresentation')), 'Items'))) item(x, tm, depth + 1);
    } else if (t === 'IFCGEOMETRICCURVESET' || t === 'IFCGEOMETRICSET') {
      for (const x of g.refs(g.a(it, 'Elements'))) item(x, m, depth + 1);
    } else if (CURVES.has(t)) {
      const pts = curvePoints(g, it);
      if (pts.length > 1) out.push({ pts, m });
    }
  };
  for (const rep of g.refs(g.a(shape, 'Representations'))) for (const it of g.refs(g.a(rep, 'Items'))) item(it, I4(), 0);
  return out;
}

const apply = (m, p) => { const x = p[0], y = p[1], z = p[2] || 0; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };

/** One straight piece of a marker: a six-sided rod from a to b appended to the batch arrays. Its ends are left open (12 triangles a piece,
 *  not 20: thousands of welds, and an end is a few pixels). */
function rod(b, a, c, r, key) {
  let dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 1e-5)) return;
  dx /= len; dy /= len; dz /= len;   // the unit direction
  // two unit vectors square to the line
  let ux = Math.abs(dy) < 0.9 ? -dz : 0, uy = Math.abs(dy) < 0.9 ? 0 : dz, uz = Math.abs(dy) < 0.9 ? dx : -dy;
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
  const ring = [];
  for (let i = 0; i < SIDES; i++) {
    const t = i * 2 * Math.PI / SIDES, co = Math.cos(t), si = Math.sin(t);
    ring.push([ux * co + vx * si, uy * co + vy * si, uz * co + vz * si]);
  }
  const P = b.pos, N = b.nrm, I = b.idx;
  const base = P.length / 3;
  for (const end of [a, c]) for (const n of ring) { P.push(end[0] + n[0] * r, end[1] + n[1] * r, end[2] + n[2] * r); N.push(n[0], n[1], n[2]); }
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES;
    I.push(base + i, base + j, base + SIDES + j, base + i, base + SIDES + j, base + SIDES + i);
  }
}

export function isWeld(api, mid, id) {
  const g = api.geometry(mid).g;
  return g.t(id) === 'IFCFASTENER' && weldTest(g, id);
}

export function weldJoins(api, mid, id) {
  const g = api.geometry(mid).g, out = [];
  for (const rel of g.f.inverse('IFCRELCONNECTSWITHREALIZINGELEMENTS', 'RealizingElements').get(id) || []) {
    for (const a of ['RelatingElement', 'RelatedElement']) { const x = g.ref(g.a(rel, a)); if (x !== null && !out.includes(x)) out.push(x); }
  }
  return out;
}

export async function weldMarkers(api, mid, { keyBase = 0, drawn = new Set(), storeyOf = new Map(), recentre = false, sliceMs = 12 } = {}) {
  const f = api.file(mid);
  const fasteners = f.ofType('IFCFASTENER');
  const out = { batches: [], ids: [], noLine: [] };
  if (!fasteners.length) return out;
  const g = api.geometry(mid).g;
  const sizes = new Map(), byStorey = new Map();
  let C = null, t0 = Date.now();
  for (const id of fasteners) {
    if (Date.now() - t0 >= sliceMs) { await new Promise((r) => setTimeout(r, 0)); t0 = Date.now(); }
    if (drawn.has(id)) continue;
    try {
      if (!weldTest(g, id)) continue;
      const lines = linesOf(g, id);
      if (!lines.length) { out.noLine.push(id); continue; }
      const world = g.placement(g.ref(g.a(id, 'ObjectPlacement')));
      if (!C) {
        // a file with nothing but welds has no mesh to centre on: centre on its first weld (as the engine does on its first element)
        if (recentre) {
          const p = apply(api.toYupMetres(mid, mul(world, lines[0].m)), lines[0].pts[0]);
          api.SetCoordinationMatrix(mid, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1]);
        }
        C = api.GetCoordinationMatrix(mid);
      }
      const r = markerRadius(statedSize(g, id, sizes) * g.lengthUnit);
      const storey = storeyOf.get(id) ?? -1;
      let b = byStorey.get(storey);
      if (!b) byStorey.set(storey, (b = { storey, pos: [], nrm: [], idx: [], triIds: [], ids: [], t0: [], tn: [], v0: [], vn: [], line: [], s0: [], sn: [], lids: [] }));
      const key = keyBase + id, tri = b.idx.length / 3, vert = b.pos.length / 3, seg = b.line.length / 6;
      for (const l of lines) {
        const M = mul(C, api.toYupMetres(mid, mul(world, l.m)));
        const pts = l.pts.map((p) => apply(M, p));
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], c = pts[i + 1];
          if (!(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) > 1e-5)) continue;
          rod(b, a, c, r, key);
          b.line.push(a[0], a[1], a[2], c[0], c[1], c[2]);
        }
      }
      const tn = b.idx.length / 3 - tri;
      if (!tn) { out.noLine.push(id); continue; }
      b.ids.push(key); b.t0.push(tri); b.tn.push(tn); b.v0.push(vert); b.vn.push(b.pos.length / 3 - vert);
      for (let i = 0; i < tn; i++) b.triIds.push(key);
      b.lids.push(key); b.s0.push(seg); b.sn.push(b.line.length / 6 - seg);
      out.ids.push(id);
    } catch (e) { out.noLine.push(id); }
  }
  const u32 = (a) => Uint32Array.from(a);
  out.batches = [...byStorey.values()].filter((b) => b.ids.length).map((b) => ({
    storey: b.storey, space: false, marker: 'weld', color: WELD_COLOR,
    positions: Float32Array.from(b.pos), normals: Float32Array.from(b.nrm), indices: u32(b.idx), triIds: u32(b.triIds),
    elems: { ids: u32(b.ids), t0: u32(b.t0), tn: u32(b.tn), v0: u32(b.v0), vn: u32(b.vn) },
    lines: { positions: Float32Array.from(b.line), ids: u32(b.lids), s0: u32(b.s0), sn: u32(b.sn) },
  }));
  return out;
}
