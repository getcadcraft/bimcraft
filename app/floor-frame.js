/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-frame.js — how a floor is built: a concrete slab, or framed with joists (0.12 DOME.30, lane draw). No DOM, millimetres, plan in the
 * storey's own axes: bin/test-dome-draw.mjs runs it in Node.
 *
 * A framed floor is the same IfcSlab as any floor; what changes is what is under its top face. Its total thickness (the floor's Thickness,
 * so every schedule, section and clearance that already reads it stays right) is the SHEATHING on top and the JOISTS below it:
 *   joist depth = thickness − sheathing.
 * The property set CadCraft_FloorFrame on the slab holds Construction (framed | concrete), JoistDepth (kept so any reader sees it),
 * JoistSpacing (centre to centre), JoistDirection (degrees from +x, anticlockwise: the way the joists RUN), SheathingThickness, JoistWidth,
 * Joists3D (true = every joist is its own solid in the body; false = the joist zone is one block) and the counted figures JoistCount,
 * JoistLength (all joists, centre lines), written again with every change. The same figures are in the element quantity set
 * CadCraft_FloorFrameQuantities (JoistCount, JoistLength, SheathingArea, JoistVolume).
 *
 * The starting figures (16 in / 400 mm spacing, 1.5 in joist width, sheathing, depth) are OURS: "not from a standard". The person types over
 * every one of them. Nothing here checks span or strength.
 *
 *   FRAME_DEFAULTS(metric) → { spacing, width, sheathing, depth }       starting figures
 *   cleanFrame(f) → { construction, spacing, direction, sheathing, width, joists3d } | null  (null = not framed)
 *   shortSideDirection(poly) → degrees        the joists run across the shorter side of the outline's box
 *   layout(poly, holes, f) → { joists: [{ a, b }], count, length, sheathingArea }      centre lines clipped to the outline, cut at holes
 *   bodyItems(w, poly, holes, { offset, thickness, frame }) → [IfcExtrudedAreaSolid]   the sheathing and the joist zone (or the joists)
 *   readFrame(w, id) → frame | null            from the slab's pset
 *   writeFrame(w, id, poly, holes, { offset, thickness, frame }) → figures             the pset and the quantities
 */
import { round } from './model-write.js';
import { cleanBB, bbLayout, bodyItems as bbItems, BB_PSET_KEYS, BB_DEFAULTS, bbThickness } from './beam-block.js';   // 0.13 MW.108: the third construction (a cycle of imports that only meets inside functions)

const IN = 25.4;
export const FRAME_DEFAULTS = (metric = false) => (metric
  ? { spacing: 400, width: 38, sheathing: 18, depth: 235 }
  : { spacing: 16 * IN, width: 1.5 * IN, sheathing: 0.75 * IN, depth: 9.25 * IN });
export const FRAME_PSET = 'CadCraft_FloorFrame', FRAME_QTO = 'CadCraft_FloorFrameQuantities';
const MIN_SPACING = 100, MAX_JOISTS = 600;

/** 0.13 MW.108: the constructions a floor can have, in the order every list shows them ([value, language key]): the Floor tool and Properties both read this. */
export const CONSTRUCTIONS = [['slab', 'floorframe.cons.slab'], ['framed', 'floorframe.cons.framed'], ['beamblock', 'floorframe.cons.beamblock']];
export const constructionOf = (frame) => (frame?.construction === 'framed' || frame?.construction === 'beamblock' ? frame.construction : 'slab');
/** What a floor starts with when this construction is chosen: { frame, thickness, kind }; a slab is { frame: null }. `poly` turns the joists or beams across the shorter side. */
export function startFloor(cons, metric, poly = null) {
  const direction = poly ? shortSideDirection(poly) : 0;
  if (cons === 'framed') { const d = FRAME_DEFAULTS(metric); return { kind: 'wood', thickness: d.depth + d.sheathing, frame: { construction: 'framed', spacing: d.spacing, direction, sheathing: d.sheathing, width: d.width, joists3d: false } }; }
  if (cons === 'beamblock') { const b = BB_DEFAULTS(metric); return { kind: 'concrete', thickness: bbThickness(b), frame: { construction: 'beamblock', ...b, direction } }; }
  return { frame: null };
}

const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? Number(v) : d);
export function cleanFrame(f) {
  if (f && f.construction === 'beamblock') return cleanBB(f);   // 0.13 MW.108: beam and block (beam-block.js); an older build has no such branch and reads the floor as concrete
  if (!f || f.construction !== 'framed') return null;
  const d = FRAME_DEFAULTS(false);
  const spacing = num(f.spacing, d.spacing), sheathing = num(f.sheathing, d.sheathing), width = num(f.width, d.width);
  return {
    construction: 'framed',
    spacing: spacing >= MIN_SPACING ? spacing : d.spacing,
    direction: ((num(f.direction, 0) % 180) + 180) % 180,
    sheathing: sheathing > 0 ? sheathing : d.sheathing,
    width: width > 0 ? width : d.width,
    joists3d: !!f.joists3d,
  };
}
export function shortSideDirection(poly) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return x1 - x0 <= y1 - y0 ? 0 : 90;   // joists run across the shorter way
}
/** The pieces of the line through point `o` with direction (c, s) that lie inside `rings` (an even-odd fill: the outer ring and its holes). [[t0, t1]…] along the line. */
export function clipLine(o, c, s, rings) {
  const ts = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1];
      const da = -s * ax + c * ay, db = -s * bx + c * by;   // signed distance of each corner from the line
      if ((da > 0) === (db > 0)) continue;   // half-open: a corner exactly on the line counts as below it, so it is counted once
      const k = da / (da - db);
      ts.push(c * (ax + k * (bx - ax)) + s * (ay + k * (by - ay)));
    }
  }
  ts.sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 1) out.push([ts[i], ts[i + 1]]);
  return out;
}
/** Joists: centre lines at `spacing`, the first along the low edge (its side against the edge) and one more against the far edge; each cut at the outline and at holes. */
export function layout(poly, holes, frame) {
  const f = cleanFrame(frame);
  if (!f || !poly || poly.length < 3) return { joists: [], count: 0, length: 0, sheathingArea: 0, capped: false };
  const a = (f.direction * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);   // joists run along (c, s); they are stacked along the normal (-s, c)
  const rings = [poly, ...(holes || [])];
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const u = -s * p[0] + c * p[1]; lo = Math.min(lo, u); hi = Math.max(hi, u); }
  const half = f.width / 2, first = lo + half, last = hi - half;
  const offs = [];
  if (last >= first) { for (let u = first; u <= last + 1e-6; u += f.spacing) offs.push(u); if (last - offs[offs.length - 1] > 1) offs.push(last); } else offs.push((lo + hi) / 2);
  const joists = [];
  let capped = false;
  for (const u of offs) {
    const o = [-s * u, c * u];
    for (const [t0, t1] of clipLine(o, c, s, rings)) {
      if (joists.length >= MAX_JOISTS) { capped = true; break; }
      joists.push({ a: [o[0] + c * t0, o[1] + s * t0], b: [o[0] + c * t1, o[1] + s * t1] });
    }
    if (capped) break;
  }
  const length = joists.reduce((m, j) => m + Math.hypot(j.b[0] - j.a[0], j.b[1] - j.a[1]), 0);
  const ring = (r) => Math.abs(r.reduce((m, p, i) => { const q = r[(i + 1) % r.length]; return m + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  return { joists, count: joists.length, length, sheathingArea: ring(poly) - (holes || []).reduce((m, h) => m + ring(h), 0), capped };
}
const rect = (j, w) => {
  const dx = j.b[0] - j.a[0], dy = j.b[1] - j.a[1], d = Math.hypot(dx, dy) || 1, nx = (-dy / d) * (w / 2), ny = (dx / d) * (w / 2);
  return [[j.a[0] + nx, j.a[1] + ny], [j.b[0] + nx, j.b[1] + ny], [j.b[0] - nx, j.b[1] - ny], [j.a[0] - nx, j.a[1] - ny]];
};
/** The solids of the body: the sheathing on top, the joist zone below (every joist, or one block). z from the level; `offset` = the floor's top. */
export function bodyItems(w, poly, holes, { offset, thickness, frame }) {
  const f = cleanFrame(frame);
  if (f.construction === 'beamblock') return bbItems(w, poly, holes, { offset, thickness, frame: f });
  const sh = Math.min(f.sheathing, thickness * 0.9), depth = thickness - sh;
  const items = [w.extrude(w.profileVoids(poly, holes || []), offset - sh, sh)];
  if (!f.joists3d) { items.push(w.extrude(w.profileVoids(poly, holes || []), offset - thickness, depth)); return items; }
  const L = layout(poly, holes, f);
  for (const j of L.joists) items.push(w.extrude(w.profile(rect(j, f.width)), offset - thickness, depth));
  return items;
}
export function readFrame(w, id) {
  const p = w.readPset(id, FRAME_PSET);
  if (p && p.Construction === 'beamblock') return readBB(w, p);
  if (!p || p.Construction !== 'framed') return null;
  const mm = (k) => num(p[k], NaN) * w.unitMm;
  return cleanFrame({ construction: 'framed', spacing: mm('JoistSpacing'), direction: num(p.JoistDirection, 0), sheathing: mm('SheathingThickness'), width: mm('JoistWidth'),
    joists3d: p.Joists3D === true || /^(\.?T\.?|true)$/i.test(String(p.Joists3D ?? '')) });
}
/** The pset and the quantities for one floor; with no frame the pset says concrete (or is left alone when there never was one). */
export function writeFrame(w, id, poly, holes, { offset, thickness, frame }) {
  const f = cleanFrame(frame);
  if (f && f.construction === 'beamblock') return writeBB(w, id, poly, holes, { offset, thickness, frame: f });
  if (!f) {
    if (w.readPset(id, FRAME_PSET)) w.upsertPset(id, FRAME_PSET, [['Construction', 'IFCLABEL', 'concrete']]);
    return null;
  }
  const L = layout(poly, holes, f), sh = Math.min(f.sheathing, thickness * 0.9), depth = thickness - sh;
  w.upsertPset(id, FRAME_PSET, [['Construction', 'IFCLABEL', 'framed'], ['JoistDepth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(depth))], ['JoistSpacing', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.spacing))],
    ['JoistDirection', 'IFCREAL', round(f.direction, 4)], ['SheathingThickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(sh))], ['JoistWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(f.width))],
    ['Joists3D', 'IFCBOOLEAN', f.joists3d], ['JoistCount', 'IFCCOUNTMEASURE', L.count], ['JoistLength', 'IFCLENGTHMEASURE', round(w.u(L.length))]]);
  w.upsertQto(id, FRAME_QTO, [['JoistCount', 'count', L.count], ['JoistLength', 'length', L.length], ['SheathingArea', 'area', L.sheathingArea], ['JoistVolume', 'volume', L.length * f.width * depth]]);
  return { ...L, depth, sheathing: sh };
}

// ---- 0.13 MW.108: beam and block in the same property set (Construction = beamblock; settings in the file's units, the counted figures beside them)
const BB_NAMES = { beamWidth: 'BeamWidth', beamDepth: 'BeamDepth', bearing: 'Bearing', blockLength: 'BlockLength', blockWidth: 'BlockWidth', blockDepth: 'BlockDepth', topping: 'ToppingThickness', minGap: 'MinGap', lengthStep: 'LengthStep' };
const BB_DENS = { beamDensity: 'BeamDensity', blockDensity: 'BlockDensity', toppingDensity: 'ToppingDensity' };
function readBB(w, p) {
  const o = { construction: 'beamblock', direction: num(p.BeamDirection, 0), start: p.BeamStart === undefined ? undefined : num(p.BeamStart, NaN) * w.unitMm, maxSpan: num(p.MaxSpan, 0) * w.unitMm,
    beams3d: p.Beams3D === true || /^(\.?T\.?|true)$/i.test(String(p.Beams3D ?? '')), catalogue: p.CatalogueRow ? String(p.CatalogueRow) : '' };
  for (const [k, n] of Object.entries(BB_NAMES)) o[k] = num(p[n], NaN) * w.unitMm;
  for (const [k, n] of Object.entries(BB_DENS)) o[k] = num(p[n], NaN);
  return cleanBB(o);
}
/** The settings rows of a beam-and-block floor (derived floors write these first; writeFloor then adds the counted figures). */
export function bbSettingRows(w, f) {
  const rows = [['Construction', 'IFCLABEL', 'beamblock']];
  for (const [k, n] of Object.entries(BB_NAMES)) rows.push([n, 'IFCPOSITIVELENGTHMEASURE', round(w.u(f[k]))]);
  for (const [k, n] of Object.entries(BB_DENS)) rows.push([n, 'IFCREAL', f[k]]);
  rows.push(['BeamDirection', 'IFCREAL', round(f.direction, 4)], ['BeamStart', 'IFCLENGTHMEASURE', round(w.u(f.start))], ['Beams3D', 'IFCBOOLEAN', f.beams3d], ['CatalogueRow', 'IFCLABEL', f.catalogue || ''],
    ['MaxSpan', 'IFCLENGTHMEASURE', round(w.u(f.maxSpan || 0))]);
  return rows;
}
function writeBB(w, id, poly, holes, { offset, thickness, frame }) {
  const f = cleanBB(frame), L = bbLayout(poly, holes, f);
  const rows = bbSettingRows(w, f);
  rows.push(['BeamCount', 'IFCCOUNTMEASURE', L.beamCount], ['BeamLength', 'IFCLENGTHMEASURE', round(w.u(L.beamLength))], ['BlocksWhole', 'IFCCOUNTMEASURE', L.blocksWhole], ['BlocksCut', 'IFCCOUNTMEASURE', L.blocksCut],
    ['ToppingVolume', 'IFCVOLUMEMEASURE', round(L.toppingVolume / 1e9, 6)]);
  w.upsertPset(id, FRAME_PSET, rows);
  w.upsertQto(id, FRAME_QTO, [['BeamCount', 'count', L.beamCount], ['BeamLength', 'length', L.beamLength], ['BlocksWhole', 'count', L.blocksWhole], ['BlocksCut', 'count', L.blocksCut], ['ToppingVolume', 'volume', L.toppingVolume],
    ['BeamVolume', 'volume', L.beamLength * f.beamWidth * f.beamDepth]]);
  return { ...L, depth: thickness - Math.min(f.topping, thickness * 0.9), sheathing: Math.min(f.topping, thickness * 0.9) };
}
