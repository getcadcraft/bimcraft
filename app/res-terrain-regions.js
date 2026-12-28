/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-regions.js: sub-regions of the terrain (0.13 FX.719 P2, SITE-SPEC 2.2). A region is a named area of the ground (lawn,
 * gravel, planting, a topsoil strip, ...) with its own material, drawn by its corners on the ground level like paving. Its area, its area
 * on the slope and its volume are written for schedules. No DOM: bin/test-bimcraft.mjs --res.
 *
 *   readRegions(w) → [{ id, guid, name, kind, depth (mm), colour (hex), points: [[x, y]] (world mm), source, linkId }]
 *   placeRegion({ points, kind, depth, name, colour, source, linkId, guid }) → op      points are world (site) mm, the ground level's plan
 *   changeRegion(guid, { kind, depth, name, colour, points }) → op
 *   removeRegions([guid]) → op
 *   writeRegion(w, rg, finished)   the body again: the finished ground clipped to the outline, + 3 mm, `depth` thick (res-terrain.js
 *                                  calls it for every region after the pads whenever the grade changes, so a region follows the ground)
 *
 * IFC: IfcGeographicElement .USERDEFINED. ObjectType "Terrain region" in the IfcSite, pset CadCraft_TerrainRegion (Points 'x,y;…' in the
 * file's unit, Kind, Depth, Colour, Source 'bim' | 'link', LinkId) and Qto_TerrainRegionQuantities (GrossArea, SurfaceArea, Volume = GrossArea × Depth).
 */
import { round } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { pointInRing as inPoly } from './geom2d.js';
import { t as tr } from './i18n.js';
import { readTerrain, finishedSurface, groundEdgesIn, closedBody, siteMap, siteOf, buildSurfaceFor, op, fail, keepFaces, clearShape, rewriteTerrain } from './res-terrain.js';

export const REGION_PSET = 'CadCraft_TerrainRegion', REGION_QTO = 'Qto_TerrainRegionQuantities';
export const REGION_KINDS = ['lawn', 'gravel', 'planting', 'topsoil', 'paving-base', 'other'];
export const REGION_DEFAULTS = { kind: 'lawn', depth: 150 };
/** Colour of each kind (hex) and the plan token its outline is drawn with. */
export const REGION_COLOURS = { lawn: '#59a047', gravel: '#9e9a8f', planting: '#487333', topsoil: '#614530', 'paving-base': '#80808a', other: '#9999b3' };
export const REGION_TOKENS = { lawn: '--layer-green', gravel: '--layer-ochre', planting: '--layer-cyan', topsoil: '--layer-orange', 'paving-base': '--layer-violet', other: '--layer-blue' };
const LIFT = 3;   // mm: unless typed otherwise, the top sits this far over the ground so it shows over it
export const LIFT_RANGE = [-5000, 5000];
const hexToRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : null; };

export function readRegions(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCGEOGRAPHICELEMENT'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, REGION_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    const points = String(ps.Points || '').split(';').map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite)).map(([x, y]) => [x * w.unitMm, y * w.unitMm]);
    const kind = REGION_KINDS.includes(ps.Kind) ? ps.Kind : 'other';
    out.push({ id, guid: val(l.GlobalId), name: val(l.Name) || '', kind, depth: Number(ps.Depth) * w.unitMm, colour: ps.Color || ps.Colour || REGION_COLOURS[kind],   // either spelling (files were written Color and read Colour)
      lift: ps.Height === undefined || ps.Height === '' ? LIFT : Number(ps.Height) * w.unitMm, material: String(ps.Material || ''), points, source: ps.Source === 'link' ? 'link' : 'bim', linkId: ps.LinkId || '' });
  }
  return out;
}
const packPoints = (w, pts) => pts.map((p) => round(w.u(p[0]), 3) + ',' + round(w.u(p[1]), 3)).join(';');

/** The body and quantities of one region on the finished ground. → false when the outline holds no ground */
export function writeRegion(w, rg, finished) {
  if (!finished || rg.points.length < 3) return false;
  const world = rg.points;
  const zAt = (x, y) => finished.elevationAt(x, y);
  const pts = [];
  for (const [x, y] of world) { const z = zAt(x, y); if (z !== null) pts.push({ x, y, z }); }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of world) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const step = Math.max(500, Math.sqrt((x1 - x0) * (y1 - y0) / 2000));
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inPoly(x, y, world)) { const z = zAt(x, y); if (z !== null) pts.push({ x, y, z }); }
  const r = buildSurfaceFor({ points: pts, breaklines: groundEdgesIn(finished, world, [x0, y0, x1, y1]), boundary: world.map(([x, y]) => ({ x, y })) });
  const cut = r.surface && finished.clipped ? keepFaces(r.surface, (x, y) => zAt(x, y) !== null) : r.surface;
  if (!cut) { if (finished.clipped) clearShape(w, rg.id); return !!finished.clipped; }   // MW.1535: outside the boundary: kept, not drawn
  r.surface = cut;
  const body = closedBody(w, r.surface, 0, rg.lift ?? LIFT, rg.depth);
  const own = hexToRgb(rg.colour) && rg.colour !== REGION_COLOURS[rg.kind] ? ' ' + rg.colour : '';   // a style of its own for a color of its own
  w.styleItem(body, w.surfaceStyle(tr('res.rg.style.' + rg.kind) + own, hexToRgb(rg.colour) || hexToRgb(REGION_COLOURS[rg.kind]) || [0.6, 0.6, 0.6], 0));
  w.setShape(rg.id, [w.rep('body', 'Body', 'Tessellation', [body])]);
  const st = r.surface.stats();
  w.upsertQto(rg.id, REGION_QTO, [['GrossArea', 'area', st.area2d], ['SurfaceArea', 'area', st.area3d], ['Volume', 'volume', st.area2d * rg.depth]]);
  return true;
}

/** A region's quantities as the schedule reads them: { area (m², plan), area3d (m², on the slope), volume (m³) } from its Qto set (the hand figure where there is none yet). */
export function rgQuantities(w, rg) {
  const q = { area: null, area3d: null, volume: null };
  try {
    const d = w?.defNamed?.(rg.id, REGION_QTO);
    for (const h of d?.line?.Quantities || []) {
      const p = w.api.GetLine(w.mid, h.value, false), n = val(p.Name);
      const v = Number(val(p.AreaValue ?? p.VolumeValue));
      if (n === 'GrossArea') q.area = v; else if (n === 'SurfaceArea') q.area3d = v; else if (n === 'Volume') q.volume = v;
    }
  } catch (e) { /* no quantities yet */ }
  let a = 0; const P = rg.points; for (let i = 0; i < P.length; i++) { const b = P[(i + 1) % P.length]; a += P[i][0] * b[1] - b[0] * P[i][1]; }
  const plan = Math.abs(a) / 2 / 1e6;
  return { area: q.area ?? plan, area3d: q.area3d, volume: q.volume ?? plan * rg.depth / 1000 };
}
/** The region's IFC material, one of the project's by name. */
function setMaterial(w, id, name) {
  const rel = w.materialRel(id);
  if (!rel) { w.associateMaterial(id, w.material(name)); return; }
  const r = w.touch(rel.rel);
  r.RelatingMaterial = w.H(w.material(name));
  w.write(r);
}
export function placeRegion(spec) {
  const s = { ...REGION_DEFAULTS, ...spec, points: (spec.points || []).map((p) => [p[0], p[1]]) };
  return op((w) => placeRegionIn(w, s));
}
/** The writer-level body of placeRegion. */
export function placeRegionIn(w, s) {
  if (s.points.length < 3) fail('res.err.region');
  if (!REGION_KINDS.includes(s.kind)) s.kind = 'other';
  if (!(s.depth > 0)) fail('res.err.regiondepth');
  const trn = readTerrain(w);
  if (!trn) fail('res.err.noterrain');
  if (!s.guid) s.guid = val(w.guid());
  const site = siteOf(w), sl = w.api.GetLine(w.mid, site, false);
  const nm = w.L(s.name || tr('res.rg.name.' + s.kind));
  const id = w.make('IFCGEOGRAPHICELEMENT', s.guid, w.ownerHistory(), nm, null, w.L('Terrain region'), w.H(w.placeAt(sl.ObjectPlacement?.value ?? null, 0, 0, 0, 0)), null, null, 'USERDEFINED');   // i18n-ignore: IFC ObjectType
  w.noteGuid(s.guid, id);
  w.contain(id, site);
  w.upsertPset(id, REGION_PSET, [['Points', 'IFCTEXT', packPoints(w, s.points)], ['Kind', 'IFCLABEL', s.kind], ['Depth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(s.depth))], ['Color', 'IFCLABEL', s.colour || REGION_COLOURS[s.kind]], ['Source', 'IFCLABEL', s.source === 'link' ? 'link' : 'bim'], ['LinkId', 'IFCLABEL', s.linkId || ''], ...(Number.isFinite(s.lift) ? [['Height', 'IFCLENGTHMEASURE', round(w.u(s.lift))]] : []), ...(s.material ? [['Material', 'IFCLABEL', s.material]] : [])]);
  if (s.material) setMaterial(w, id, s.material);
  if (!writeRegion(w, { id, points: s.points, kind: s.kind, depth: s.depth, lift: Number.isFinite(s.lift) ? s.lift : LIFT, colour: s.colour || REGION_COLOURS[s.kind] }, finishedSurface(w, trn))) fail('res.err.regionoff');
  rewriteTerrain(w);
  return { id, ids: [id], made: new Map([[s.guid, id]]) };
}
export function changeRegion(guid, ch) {
  return op((w) => {
    const rg = readRegions(w).find((x) => x.guid === guid);
    if (!rg) fail('model.err.gone');
    const rows = [];
    if (REGION_KINDS.includes(ch.kind) && ch.kind !== rg.kind) { rg.kind = ch.kind; rows.push(['Kind', 'IFCLABEL', ch.kind]); if (ch.colour === undefined) { rg.colour = REGION_COLOURS[ch.kind]; rows.push(['Color', 'IFCLABEL', rg.colour]); } }
    if (ch.depth !== undefined) { if (!(ch.depth > 0)) fail('res.err.regiondepth'); rg.depth = ch.depth; rows.push(['Depth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(ch.depth))]); }
    if (Number.isFinite(ch.lift)) { if (ch.lift < LIFT_RANGE[0] || ch.lift > LIFT_RANGE[1]) fail('res.err.regiondepth'); rg.lift = ch.lift; rows.push(['Height', 'IFCLENGTHMEASURE', round(w.u(ch.lift))]); }
    if (typeof ch.material === 'string') { rg.material = ch.material; rows.push(['Material', 'IFCLABEL', ch.material]); setMaterial(w, rg.id, ch.material || tr('res.rg.kind.' + rg.kind)); }
    if (typeof ch.colour === 'string' && hexToRgb(ch.colour)) { rg.colour = ch.colour; rows.push(['Color', 'IFCLABEL', ch.colour]); }
    if (Array.isArray(ch.points)) { if (ch.points.length < 3) fail('res.err.region'); rg.points = ch.points.map((p) => [p[0], p[1]]); rows.push(['Points', 'IFCTEXT', packPoints(w, rg.points)]); }
    if (typeof ch.name === 'string' && ch.name.trim()) { const l = w.touch(rg.id); l.Name = w.L(ch.name.trim()); w.write(l); }
    if (rows.length) w.upsertPset(rg.id, REGION_PSET, rows);
    const trn = readTerrain(w);
    if (!trn || !writeRegion(w, rg, finishedSurface(w, trn))) fail('res.err.regionoff');
    rewriteTerrain(w);
    return { id: rg.id, ids: [rg.id] };
  });
}
export function removeRegions(guids) {
  return op((w) => {
    const list = readRegions(w).filter((x) => guids.includes(x.guid));
    if (list.length) { w.dropProduct(list.map((x) => x.id)); rewriteTerrain(w); }
    return { id: null, ids: [] };
  });
}

