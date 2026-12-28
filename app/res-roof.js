/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-roof.js — automatic roofs from the walls (0.5 part 4, RC.1): a pitch per wall (pitched / gable / none), shed and
 * hip presets, overhangs, the plate height, ridges / hips / valleys on any outline, fascia and soffit. No DOM:
 * bin/test-bimcraft.mjs --res runs it in Node. Plan millimetres; heights above the walls' level.
 *
 *   edgeWalls(outline, walls) → [guid | null]   the drawn wall under each edge of the building's outline
 *   edgeKinds(outline, walls, roof) → [{ kind: 'pitch'|'gable'|'none', pitch, overhang, wall }]   from the roof's settings
 *   roofGeometry(outline, kinds, { thickness, plate, fascia, fasciaT }) → { faces, eave, gables, lines, ridge, fascia,
 *     soffit, area, projected, top } | { error }
 *   heightAt(plan, p) → the underside's height over p (null outside)
 *   parseEdges(text) / formatEdges(map)   the roof's per-wall settings as stored (CadCraft_Roof.Edges)
 *   presetEdges(outline, walls, preset, at) → map   hip | gable-short | gable-long | shed (low side nearest `at`)
 *   writeRoofParts(w, r, ctx)   the IFC writer model-slabs.js calls: slabs per face, gable walls, fascia, soffit
 *
 * Every plane passes through the outer face of its wall at the plate height (z = plate there): pitch per wall changes
 * where hips and valleys fall, never the plate. A gable or "none" edge doesn't move (res-skeleton.js speed 0): a gable
 * gets a wall up to the roof and a rake overhang; "none" stops flush (a roof against a taller wall). The skeleton runs on
 * the eave line (outline pushed out by each edge's overhang, less the fascia board), each edge starting at the height
 * its plane has there, so eaves of different pitches drop to different heights, as framed.
 */
import { skeleton, faceZ, polyArea } from './res-skeleton.js';
import { ids, inv4, mul4, apply4, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { ROOF_DEFAULTS, segDist, roofGeometry as baseRoofGeometry, heightAt as baseHeightAt } from './res-roofplan.js';   // the pure part (TrussCraft shares it)
import { readLevels } from './model-levels.js';
import { cleanGutters, writeGutters } from './res-gutters.js';   // 0.15 MW.613
import { cleanGlazing, glazePlane } from './res-roofcurved.js';   // MW.613: glazing on pitched planes
import { readShape, shapedGeometry, clipBand, polyArea as polyAreaOf } from './res-roofshape.js';   // MW.367: barrel and mansard roofs
import { t as tr } from './i18n.js';
import { cross2 as cross, cross3 as X3, dot2 as dot, sub2 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

const D2R = Math.PI / 180;
const IN = 25.4;
export { ROOF_DEFAULTS, segDist };   // re-exported: every importer of res-roof.js keeps working
export { readShape };
/** The roof over an outline. kinds.shape (set by edgeKinds from the roof's settings) turns it into a barrel or a mansard (MW.367). */
export function roofGeometry(outline, kinds, opts = {}) {
  if (kinds && kinds.shape) return shapedGeometry(outline, kinds, kinds.shape, { thickness: opts.thickness, plate: opts.plate || 0, overhang: kinds.shapeOverhang || 0, fascia: opts.fascia, soffit: opts.soffit });   // MW.1708: boards and soffits
  return baseRoofGeometry(outline, kinds, opts);
}
/** The underside's height over p (null outside). */
export function heightAt(plan, p) { return plan.under ? plan.under(p) : baseHeightAt(plan, p); }

// ---------------------------------------------------------------------------------------------------- edges and walls
export function edgeWalls(outline, walls) {
  return outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) return null;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let best = null;
    for (const w of walls) {
      const wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      if (wl < 1) continue;
      const wu = [(w.b[0] - w.a[0]) / wl, (w.b[1] - w.a[1]) / wl];
      if (Math.abs(cross(u, wu)) > 1e-4) continue;
      const d = Math.abs(cross(wu, sub(m, w.a)));
      if (Math.abs(d - w.t / 2) > 2) continue;
      const s = dot(wu, sub(m, w.a));
      if (s < -w.t || s > wl + w.t) continue;
      const score = Math.abs(d - w.t / 2) + Math.max(0, -s, s - wl);
      if (!best || score < best.score) best = { guid: w.guid, score };
    }
    return best ? best.guid : null;
  });
}
/** "guid=p:35:450;guid=g;guid=n" ↔ Map(key → { kind, pitch?, overhang? }) (a key is a wall's GlobalId, or "@i" for an edge
 *  with no drawn wall). */
export function parseEdges(text) {
  const m = new Map();
  for (const part of String(text || '').split(';')) {
    const [k, v] = part.split('=');
    if (!k || !v) continue;
    const [c, p, o] = v.split(':');
    const kind = c === 'g' ? 'gable' : c === 'n' ? 'none' : c === 'p' ? 'pitch' : null;
    if (!kind) continue;
    const e = { kind };
    if (kind === 'pitch' && p !== undefined && p !== '' && Number.isFinite(Number(p))) e.pitch = Number(p);
    if (o !== undefined && o !== '' && Number.isFinite(Number(o))) e.overhang = Number(o);
    m.set(k.trim(), e);
  }
  return m;
}
export function formatEdges(map) {
  const out = [];
  for (const [k, e] of map) {
    if (!e || !e.kind) continue;
    const c = e.kind === 'gable' ? 'g' : e.kind === 'none' ? 'n' : 'p';
    const tail = [c === 'p' && Number.isFinite(e.pitch) ? round(e.pitch, 4) : '', Number.isFinite(e.overhang) ? round(e.overhang, 2) : ''];
    while (tail.length && tail[tail.length - 1] === '') tail.pop();
    out.push(k + '=' + [c, ...tail].join(':'));
  }
  return out.join(';');
}
const keyOf = (guids, i) => guids[i] || '@' + i;

/** One wall's stored setting after a change in Properties: what it had (`cur`, else a plain row of `kind`) merged with
 *  `patch`. A pitch is kept only on a pitched row that differs from the roof's; a typed overhang is always kept, whatever
 *  the kind. → the entry, or null for a plain pitched row (nothing to store). */
export function edgeEntry(cur, kind, patch, roofPitch) {
  const e = { ...(cur || { kind }), ...patch };
  const out = { kind: e.kind };
  if (e.kind === 'pitch' && Number.isFinite(e.pitch) && Math.abs(e.pitch - roofPitch) >= 1e-6) out.pitch = e.pitch;
  if (Number.isFinite(e.overhang)) out.overhang = e.overhang;
  return out.kind === 'pitch' && out.pitch === undefined && out.overhang === undefined ? null : out;
}

/** A preset rebuilds the per-wall map: carry each wall's typed overhang from `prev` into `next`, unless the wall's new kind
 *  takes none. */
export function keepOverhangs(next, prev) {
  for (const [k, e] of prev) {
    if (!Number.isFinite(e.overhang)) continue;
    const n = next.get(k) || { kind: 'pitch' };
    if (n.kind !== 'none') next.set(k, { ...n, overhang: e.overhang });
  }
  return next;
}

/** Each outline edge's kind, pitch and overhang from the roof's settings (per-wall Edges, else the old Gables list). */
export function edgeKinds(outline, walls, roof) {
  const guids = edgeWalls(outline, walls);
  const map = roof.edges instanceof Map ? roof.edges : parseEdges(roof.edges);
  const gables = new Set(roof.gables || []);
  const own = roof.points?.length >= 3;   // MW.1654: its own outline: settings by edge number; the wall under an edge still gives a gable its thickness
  const kinds = outline.map((_, i) => {
    const e = map.get(keyOf(own ? [] : guids, i)) || (gables.has(i) && !map.size ? { kind: 'gable' } : { kind: 'pitch' });
    const pitch = e.kind === 'pitch' ? (Number.isFinite(e.pitch) ? e.pitch : roof.pitch) : null;
    const overhang = e.kind === 'none' ? 0 : Number.isFinite(e.overhang) ? e.overhang : e.kind === 'gable' ? (Number.isFinite(roof.rake) ? roof.rake : roof.overhang) : roof.overhang;
    return { kind: e.kind, pitch, overhang, wall: guids[i] };
  });
  const shape = readShape(roof.shape);   // MW.367: a barrel or mansard roof carries its settings on the list
  if (shape) { kinds.shape = shape; kinds.shapeOverhang = Number.isFinite(roof.overhang) ? roof.overhang : 0; for (const k of kinds) if (shape.kind === 'mansard' && k.kind === 'pitch') k.pitch = shape.lower; }
  return kinds;
}

/** Per-wall settings for a preset over an outline: hip (all pitched), gables on the short / long sides (four-sided only),
 *  shed (the edge nearest `at` is the low eave, the rest gable). → Map | null (can't). */
export function presetEdges(outline, walls, preset, at = null) {
  const guids = edgeWalls(outline, walls), m = new Map(), n = outline.length;
  const len = outline.map((p, i) => Math.hypot(outline[(i + 1) % n][0] - p[0], outline[(i + 1) % n][1] - p[1]));
  if (preset === 'hip') return m;
  if (preset === 'gable-short' || preset === 'gable-long') {
    if (n !== 4) return null;
    const short = len[0] + len[2] <= len[1] + len[3] ? [0, 2] : [1, 3];
    for (const i of preset === 'gable-short' ? short : short.map((x) => x + 1)) m.set(keyOf(guids, i), { kind: 'gable' });
    return m;
  }
  if (preset === 'shed') {
    let low = 0;
    if (at) {
      let best = Infinity;
      outline.forEach((a, i) => { const b = outline[(i + 1) % n], d = segDist(at, a, b); if (d < best) { best = d; low = i; } });
    } else low = len.indexOf(Math.max(...len));
    for (let i = 0; i < n; i++) if (i !== low) m.set(keyOf(guids, i), { kind: 'gable' });
    return m;
  }
  return null;
}

// ------------------------------------------------------------------------------------------------------------ writing
/**
 * Make a roof's parts again: { slabs per face, gable walls, one fascia member, one soffit covering } aggregated by the
 * roof. r = model-slabs.js readDerived roof (+ edges, plate, rake, fascia, soffit); ctx = { levels, L (storeyLoops),
 * outline, wallsLv, top, shapeKey }. → { parts, plan } | null (the outline can't be roofed: the old parts stay).
 */
export function writeRoofParts(w, r, { wallsLv, L, outline, top }) {
  const kinds = edgeKinds(outline.poly, L.walls, r);
  const plate = Number.isFinite(r.plate) && r.plate > 0 ? r.plate : top;
  const fascia = Number.isFinite(r.fascia) ? r.fascia : ROOF_DEFAULTS.fascia;
  const plan = roofGeometry(outline.poly, kinds, { thickness: r.thickness, plate, fascia, fasciaT: ROOF_DEFAULTS.fasciaT, soffit: r.soffit !== false });
  if (plan.error) return null;
  const host = w.api.GetLine(w.mid, r.storey, false);
  const M = mul4(inv4(w.storeyWorld(r.storey)), w.storeyWorld(wallsLv.id));
  const P = (x, y, z) => apply4(M, x, y, z), D = (x, y, z) => { const a = apply4(M, x, y, z), o = apply4(M, 0, 0, 0); return [a[0] - o[0], a[1] - o[1], a[2] - o[2]]; };
  const painted = keptPaint(w, r.parts);   // FX.1183: the old parts' painted materials go onto the new ones
  if (r.parts.length) w.dropProduct(r.parts);
  const parts = [];
  const place = () => w.placeAt(host.ObjectPlacement.value, 0, 0, 0, 0);
  // faces: each in its own sloped plane, swept straight up so neighbours meet on the vertical plane of their ridge / hip
  const slabName = w.L(tr('model.roof.slab'));
  const roofing = w.surfaceStyle(tr('model.style.roofing'), [0.42, 0.33, 0.3], 0);
  const glazing = plan.kind === 'barrel' || plan.kind === 'profile' ? null : cleanGlazing(r.glazing);
  if (plan.kind === 'barrel') parts.push(...writeBarrel(w, plan, { P, D, place, roofing, slabName, thickness: r.thickness, fascia }));
  else if (plan.kind === 'profile') parts.push(...writeProfileRoof(w, plan, { P, D, place, roofing, slabName, thickness: r.thickness }));   // MW.1054
  else for (const f of plan.faces) {
    const cos = Math.cos(f.pitch * D2R), sin = Math.sin(f.pitch * D2R);
    const o = f.o || [f.n[0] * f.c, f.n[1] * f.c];   // on the face's eave line, where z = f.start (a mansard face: the wall corner it starts at)
    const o3 = P(o[0], o[1], f.start);
    const X = D(f.u[0], f.u[1], 0), Y = D(f.n[0] * cos, f.n[1] * cos, sin), Z = X3(X, Y);
    const prof = f.poly.map((p) => [(p[0] - o[0]) * f.u[0] + (p[1] - o[1]) * f.u[1], ((p[0] - o[0]) * f.n[0] + (p[1] - o[1]) * f.n[1]) / cos]);
    const gz = glazing && (glazing.edges === 'all' || glazing.edges.includes(f.edge)) ? glazePlane(prof, glazing) : null;
    if (gz && !gz.error && gz.panes.length) {   // MW.613: this plane is panes between bars (the others stay tiled)
      const frame = w.axisFrame(o3, Z, X), glassT = Math.min(20, glazing.barD, r.thickness), barD = Math.min(glazing.barD, r.thickness);
      const glassStyle = w.surfaceStyle(tr('res.style.glass'), [0.62, 0.8, 0.88], 0.65), barStyle = w.surfaceStyle(tr('res.style.bars'), [0.78, 0.78, 0.8], 0);
      const paneName = w.L(tr('res.roof.pane'));
      for (const pp of gz.panes) {
        const pid = w.make('IFCPLATE', w.guid(), w.ownerHistory(), paneName, null, paneName, w.H(place()), null, null, ...(w.v4 ? ['SHEET'] : []));
        const solid = w.extrudeAt(w.profile(pp), frame, glassT / cos, [0, sin, cos]);
        w.styleItem(solid, glassStyle);
        w.setShape(pid, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
        w.upsertPset(pid, 'CadCraft_RoofPane', [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(gz.paneW))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(gz.paneH))], ['Edge', 'IFCINTEGER', f.edge]]);
        parts.push(pid);
      }
      if (gz.bars.length) {
        const items = gz.bars.map((bp) => { const it = w.extrudeAt(w.profile(bp), frame, barD / cos, [0, sin, cos]); w.styleItem(it, barStyle); return it; });
        const mid = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), w.L(tr('res.roof.bars')), null, w.L('Glazing bars'), w.H(place()), null, null, ...(w.v4 ? ['MULLION'] : []));   // i18n-ignore: IFC ObjectType
        w.setShape(mid, [w.rep('body', 'Body', 'SweptSolid', items)]);
        w.upsertPset(mid, 'CadCraft_GlazingBars', [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(glazing.barW))], ['Depth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(barD))], ['Panes', 'IFCINTEGER', gz.panes.length], ['Edge', 'IFCINTEGER', f.edge]]);
        parts.push(mid);
      }
      continue;
    }
    const sid = w.make('IFCSLAB', w.guid(), w.ownerHistory(), slabName, null, slabName, w.H(place()), null, null, 'ROOF');
    const solid = w.extrudeAt(w.profile(prof), w.axisFrame(o3, Z, X), r.thickness / cos, [0, sin, cos]);
    w.styleItem(solid, roofing);
    w.setShape(sid, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
    w.upsertPset(sid, 'CadCraft_RoofFace', [['PitchDegrees', 'IFCREAL', round(f.pitch, 4)], ['Edge', 'IFCINTEGER', f.edge]]);
    parts.push(sid);
  }
  // gable ends: from the top of the wall below up to the roof's underside, as thick as that wall
  const gableName = w.L(tr('model.roof.gable'));
  for (const gb of plan.gables) {
    const a = gb.a, b = gb.b, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-u[1], u[0]];
    const wall = L.walls.find((x) => x.guid === kinds[gb.edge].wall) || nearestWall(L.walls, a, b);
    const base = wall ? wall.baseOffset + wall.height : top;
    const pts = [];
    for (let k = 0; k <= 64; k++) {
      const tt = k / 64, q = [a[0] + (b[0] - a[0]) * tt + n[0], a[1] + (b[1] - a[1]) * tt + n[1]];
      const z = heightAt(plan, q);
      if (z !== null && z > base + 1) pts.push([tt * len, z - base]);
    }
    if (pts.length < 2) continue;
    const prof0 = [[pts[0][0], 0], [pts[pts.length - 1][0], 0], ...pts.reverse()];
    const prof = prof0.filter((p, i) => i < 2 || i === prof0.length - 1 || Math.abs((prof0[i + 1][1] - p[1]) * (p[0] - prof0[i - 1][0]) - (p[1] - prof0[i - 1][1]) * (prof0[i + 1][0] - p[0])) > 1e-3);
    const th = wall ? wall.t : 6 * IN;
    const Xd = D(u[0], u[1], 0), Zd = D(n[0], n[1], 0), Yd = X3(Zd, Xd), flip = Yd[2] < 0;
    const gid = w.make('IFCWALL', w.guid(), w.ownerHistory(), gableName, null, gableName, w.H(place()), null, null, ...(w.v4 ? ['STANDARD'] : []));
    w.setShape(gid, [w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(w.profile(flip ? prof.map(([x, y]) => [x, -y]) : prof), w.axisFrame(P(a[0], a[1], base), Zd, Xd), th)])]);
    parts.push(gid);
  }
  // fascia: one member, a board per run (outward from the roof's edge, its top flush with the roof's top)
  const boards = plan.fascia.filter((x) => x.board !== false && fascia > 0);
  if (boards.length) {
    const trim = w.surfaceStyle(tr('res.style.trim'), [0.93, 0.92, 0.88], 0);
    const items = [];
    for (const fb of boards) {
      const L2 = Math.hypot(fb.b[0] - fb.a[0], fb.b[1] - fb.a[1]), u = [(fb.b[0] - fb.a[0]) / L2, (fb.b[1] - fb.a[1]) / L2];
      const out = [-fb.n[0], -fb.n[1]];   // outward
      const Xd = D(u[0], u[1], 0), Zd = D(out[0], out[1], 0), Yd = X3(Zd, Xd), flip = Yd[2] < 0;
      const prof = [[0, -fascia], [L2, fb.b[2] - fb.a[2] - fascia], [L2, fb.b[2] - fb.a[2]], [0, 0]];
      const solid = w.extrudeAt(w.profile(flip ? prof.map(([x, y]) => [x, -y]).reverse() : prof), w.axisFrame(P(fb.a[0], fb.a[1], fb.a[2]), Zd, Xd), ROOF_DEFAULTS.fasciaT);
      w.styleItem(solid, trim);
      items.push(solid);
    }
    const nm = w.L(tr('res.roof.fascia'));
    const mid = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), nm, null, w.L('Fascia'), w.H(place()), null, null, ...(w.v4 ? ['USERDEFINED'] : []));   // i18n-ignore: IFC ObjectType
    w.setShape(mid, [w.rep('body', 'Body', 'SweptSolid', items)]);
    w.upsertQto(mid, 'Qto_MemberBaseQuantities', [['Length', 'length', boards.reduce((s, x) => s + x.len, 0)]]);
    w.upsertPset(mid, 'CadCraft_Fascia', [['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(fascia))], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(ROOF_DEFAULTS.fasciaT))], ['EaveLength', 'IFCLENGTHMEASURE', round(w.u(plan.lengths.eave))], ['RakeLength', 'IFCLENGTHMEASURE', round(w.u(plan.lengths.rake))]]);
    parts.push(mid);
  }
  // 0.15 MW.613: gutters along the eaves and a downpipe from each outlet (res-gutters.js), parts of the roof like the fascia
  const gset = cleanGutters(r.gutters);
  let gutterInfo = null;
  if (gset) {
    const lvs = readLevels(w), groundZ = Math.min(...lvs.map((l) => l.elevation)) - wallsLv.elevation;
    gutterInfo = writeGutters(w, plan, gset, { P, D, place, fasciaT: ROOF_DEFAULTS.fasciaT, fascia, groundZ, levels: lvs, wallsLv });
    parts.push(...gutterInfo.parts);
  }
  if (gset || w.defNamed(r.id, 'CadCraft_RoofGutters')) {
    const gl = gutterInfo?.lengths || { gutter: 0, downpipe: 0, outlets: 0, pipes: 0 };
    w.upsertPset(r.id, 'CadCraft_RoofGutters', [['GutterLength', 'IFCLENGTHMEASURE', round(w.u(gl.gutter))], ['Outlets', 'IFCINTEGER', gl.outlets], ['DownpipeLength', 'IFCLENGTHMEASURE', round(w.u(gl.downpipe))], ['Downpipes', 'IFCINTEGER', gl.pipes]]);
  }
  // soffit: one covering, a level panel per eave
  if (plan.soffit.length) {
    const items = [];
    let area = 0;
    for (const s of plan.soffit) {
      // the panel in the walls' plan axes, placed through the walls' storey → the roof's storey
      items.push(w.extrudeAt(w.profile(s.poly), w.axisFrame(P(0, 0, s.z - ROOF_DEFAULTS.soffitT), D(0, 0, 1), D(1, 0, 0)), ROOF_DEFAULTS.soffitT));
      area += Math.abs(polyArea(s.poly));
    }
    const sty = w.surfaceStyle(tr('res.style.trim'), [0.93, 0.92, 0.88], 0);
    for (const it of items) w.styleItem(it, sty);
    const nm = w.L(tr('res.roof.soffit'));
    const cid = w.make('IFCCOVERING', w.guid(), w.ownerHistory(), nm, null, w.L('Soffit'), w.H(place()), null, null, 'CEILING');   // i18n-ignore: IFC ObjectType
    w.setShape(cid, [w.rep('body', 'Body', 'SweptSolid', items)]);
    w.upsertPset(cid, 'Pset_CoveringCommon', [['IsExternal', 'IFCBOOLEAN', true]]);
    w.upsertQto(cid, 'Qto_CoveringBaseQuantities', [['Width', 'length', ROOF_DEFAULTS.soffitT], ['GrossArea', 'area', area], ['NetArea', 'area', area]]);
    parts.push(cid);
  }
  if (painted) for (const pid of parts) paintAgain(w, pid, painted);
  // the roof aggregates its parts
  let rel = null;
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const x = w.api.GetLine(w.mid, rid, false); if (x.RelatingObject?.value === r.id) { rel = rid; break; } }
  if (rel) { const x = w.touch(rel); x.RelatedObjects = parts.map((p) => w.H(p)); w.write(x); }
  else if (parts.length) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(r.id), parts.map((p) => w.H(p)));
  w.upsertQto(r.id, 'Qto_RoofBaseQuantities', [['GrossArea', 'area', plan.area], ['NetArea', 'area', plan.area], ['ProjectedArea', 'area', plan.projected]]);
  const Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  w.upsertPset(r.id, 'CadCraft_RoofLines', [Lm('RidgeLength', plan.lengths.ridge), Lm('HipLength', plan.lengths.hip), Lm('ValleyLength', plan.lengths.valley), Lm('EaveLength', plan.lengths.eave), Lm('RakeLength', plan.lengths.rake)]);
  if (w.v4) { const l = w.touch(r.id); l.PredefinedType = plan.shape ? (plan.shape.kind === 'barrel' ? 'BARREL_ROOF' : plan.shape.kind === 'profile' ? 'FREEFORM' : 'MANSARD_ROOF') : roofTypeOf(kinds); w.write(l); }
  return { parts, plan };
}
// ------------------------------------------------------------------------------------------ painted parts (FX.1183)
// A roof is made again with new parts (new ids) whenever a setting changes (gutters, boxed eaves, pitch …). A material
// painted on its parts (paint-bim.js: the CadCraft_Render set and a "<material> (CadCraft)" style on the body) lived on the
// old parts only, so the roof lost its shingles and came back plain "Roofing" brown. The paint is read off the old parts
// by what each part is (a face by its eave edge, the fascia, the soffit, a gable, a gutter, a downpipe …) and put on the
// new part of the same kind; a face whose edge had no face before takes the paint most of the faces had.
const RENDER_PSET = 'CadCraft_Render';   // paint-bim.js PSET (not imported: paint-bim.js pulls in the material library)
function partRole(w, id) {
  const line = w.api.GetLine(w.mid, id, false);
  if (!line) return null;
  const cls = String(line.constructor?.name || '').toUpperCase(), pt = String(line.PredefinedType?.value || '');
  if (cls === 'IFCSLAB') { const f = w.readPset(id, 'CadCraft_RoofFace'); return { kind: 'face', edge: f && Number.isFinite(Number(f.Edge)) ? Number(f.Edge) : null }; }
  if (cls === 'IFCMEMBER') return { kind: w.defNamed(id, 'CadCraft_GlazingBars') ? 'bars' : 'fascia' };
  if (cls === 'IFCPLATE') return { kind: 'pane' };
  if (cls === 'IFCCOVERING') return { kind: 'soffit' };
  if (cls === 'IFCWALL' || cls === 'IFCWALLSTANDARDCASE') return { kind: 'gable' };
  if (cls === 'IFCPIPESEGMENT') return { kind: pt === 'GUTTER' ? 'gutter' : 'pipe' };
  return { kind: cls.toLowerCase() };
}
/** What the old parts were painted with: { byKind: Map(kind → paint), faces: Map(edge → paint) } | null (nothing painted). */
function keptPaint(w, oldParts) {
  const byKind = new Map(), faces = new Map(), count = new Map();
  let any = false;
  for (const id of oldParts || []) {
    const set = w.readPset(id, RENDER_PSET), style = w.paintStyleOf(id);
    const rows = set ? Object.entries(set).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([n, v]) => [n, 'IFCLABEL', String(v)]) : [];
    if (!rows.length && !style) continue;
    const role = partRole(w, id);
    if (!role) continue;
    const paint = { rows, style };
    any = true;
    if (role.kind === 'face') {
      if (role.edge !== null && !faces.has(role.edge)) faces.set(role.edge, paint);
      const k = JSON.stringify(rows) + '|' + (style || '');
      const c = count.get(k) || { n: 0, paint };
      c.n += 1; count.set(k, c);
    } else if (!byKind.has(role.kind)) byKind.set(role.kind, paint);
  }
  if (!any) return null;
  const most = [...count.values()].sort((a, b) => b.n - a.n)[0];
  if (most) byKind.set('face', most.paint);
  return { byKind, faces };
}
function paintAgain(w, pid, painted) {
  const role = partRole(w, pid);
  if (!role) return;
  const paint = (role.kind === 'face' && role.edge !== null && painted.faces.get(role.edge)) || painted.byKind.get(role.kind);
  if (!paint) return;
  if (paint.rows.length) w.upsertPset(pid, RENDER_PSET, paint.rows);
  if (paint.style && w.api.GetLine(w.mid, paint.style, false)) {
    for (const item of w.bodyItemsOf(pid)) {
      for (const st of w.styledOf(item)) if (w.api.GetLine(w.mid, st, false)) { w.touch(st); deleteLine(w.api, w.mid, st); }   // the plain style it was made with
      w._styled?.delete(item);
      w.styleItem(item, paint.style);
    }
  }
}

/** IfcRoofTypeEnum from the edges: one pitched side = shed, gables = gable, else hip. */
export function roofTypeOf(kinds) {
  const p = kinds.filter((k) => k.kind === 'pitch').length;
  if (p === 1) return 'SHED_ROOF';
  if (kinds.some((k) => k.kind === 'gable')) return 'GABLE_ROOF';
  return 'HIP_ROOF';
}
function nearestWall(walls, a, b) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return walls.map((x) => ({ x, d: segDist(m, x.a, x.b) })).sort((p, q) => p.d - q.d)[0]?.x || null;
}

/**
 * MW.1054: a roof from a drawn profile: the line (and its run-outs past the eaves) and the same line raised by the thickness, joined into
 * one closed profile and swept once along the length. The section's across axis is the plan's `across`, so a flip or a different spring wall just turns it.
 */
function writeProfileRoof(w, plan, { P, D, place, roofing, slabName, thickness }) {
  const b = plan.profile, plate = plan.plate;
  const along = b.along, rot = [-along[1], along[0]];
  const sgn = rot[0] * b.across[0] + rot[1] * b.across[1] >= 0 ? 1 : -1;
  const startAt = (la) => [b.mid[0] + along[0] * la, b.mid[1] + along[1] * la];
  const Xd = D(rot[0], rot[1], 0), Zd = D(along[0], along[1], 0);
  const line = b.section.map((q) => [q[0], q[1]]);
  const [e0, e1] = b.eaves;
  if (e0.run > 0) line.unshift([line[0][0] - e0.run, e0.z]);
  if (e1.run > 0) line.push([line[line.length - 1][0] + e1.run, e1.z]);
  const inner = line.map((q) => [sgn * q[0], q[1]]), outer = line.map((q) => [sgn * q[0], q[1] + thickness]);
  const prof = [...inner, ...outer.reverse()];
  const s0 = startAt(-b.length / 2);
  const sid = w.make('IFCSLAB', w.guid(), w.ownerHistory(), slabName, null, slabName, w.H(place()), null, null, 'ROOF');
  const solid = w.extrudeAt(w.profile(prof), w.axisFrame(P(s0[0], s0[1], plate), Zd, Xd), b.length);
  w.styleItem(solid, roofing);
  w.setShape(sid, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
  w.upsertPset(sid, 'CadCraft_RoofFace', [['PitchDegrees', 'IFCREAL', round(plan.faces[0].pitch, 4)], ['Edge', 'IFCINTEGER', -1]]);
  return [sid];
}

const clipBandLocal = (poly, axis, lo, hi) => clipBand(poly, (p) => p[axis], lo, hi);   // FX.1113

/**
 * MW.367: the parts of a barrel roof: one IfcSlab .ROOF. swept along the length (the arch faceted at the Curves of the shape), or,
 * when glazed, a plate for every pane and one member holding every bar (bars follow the arc; each pane is flat between its bars).
 * ctx = { P, D (point / direction through the storeys), place, roofing, slabName, thickness }. → the new product ids.
 */
function writeBarrel(w, plan, { P, D, place, roofing, slabName, thickness, fascia = 0 }) {
  const b = plan.barrel, plate = plan.plate, out = [];
  const along = b.along, across = b.across;
  const rot = [-along[1], along[0]];   // across the barrel so that along x rot points up: the profile's X
  const startAt = (la) => [b.mid[0] + along[0] * la, b.mid[1] + along[1] * la];
  const Xd = D(rot[0], rot[1], 0), Zd = D(along[0], along[1], 0);
  const cz = -(b.radius - b.rise);   // the circle's centre below the springing line
  const arcPt = (a, rad) => [rad * Math.sin(a), cz + rad * Math.cos(a)];
  const half = b.halfAngle * D2R;
  const frameAt = (la, y0 = 0) => { const s0 = startAt(la); return w.axisFrame(P(s0[0], s0[1], plate + y0), Zd, Xd); };
  const style = roofing;
  // FX.1113: over an outline that is not a rectangle every solid is cut to the outline: INTERSECTION with the outline stood up as a prism (CSG). A part wholly inside it stays a plain solid.
  const clip = b.clip || null, mid0 = b.mid;
  const cl = (la0, la1, x0, x1) => {   // the part of the outline inside a box (along la0..la1, across x0..x1 from the middle): 0 outside, 1 whole box inside, else 2
    if (!clip) return 1;
    const a = clipBandLocal(clip, 0, la0, la1), c = clipBandLocal(a, 1, x0, x1), box = (la1 - la0) * (x1 - x0), ar = Math.abs(polyAreaOf(c));
    return ar < Math.max(1, box * 1e-4) ? 0 : ar > box * 0.9999 ? 1 : 2;
  };
  let prism = null;
  const cut = (solid) => {
    if (!clip) return solid;
    prism ||= w.extrudeAt(w.profile(clip.map(([la, ac]) => [mid0[0] + along[0] * la + rot[0] * ac, mid0[1] + along[1] * la + rot[1] * ac])), w.axisFrame(P(0, 0, plate - 600), D(0, 0, 1), D(1, 0, 0)), b.rise + thickness + 2400);
    return w.make('IFCBOOLEANRESULT', w.E('INTERSECTION'), w.H(solid), w.H(prism));
  };
  const repOf = (items) => w.rep('body', 'Body', clip ? 'CSG' : 'SweptSolid', items);
  if (!b.glass) {
    const n = b.facets, inner = [], outer = [];
    for (let i = 0; i <= n; i++) { const a = -half + 2 * half * i / n; inner.push(arcPt(a, b.radius)); outer.push(arcPt(a, b.radius + thickness)); }
    if (b.eave > 0) {   // MW.613: the eave overhang: both faces go on past the springing along the tangent
      const tx = Math.cos(half) * b.eave, tz = Math.sin(half) * b.eave;
      inner.unshift([inner[0][0] - tx, inner[0][1] - tz]); inner.push([inner[inner.length - 1][0] + tx, inner[inner.length - 1][1] - tz]);
      outer.unshift([outer[0][0] - tx, outer[0][1] - tz]); outer.push([outer[outer.length - 1][0] + tx, outer[outer.length - 1][1] - tz]);
    }
    let prof = [...inner, ...outer.reverse()];
    // MW.1708: with a fascia board the eave is cut plumb, so the board closes the roof's end (the arc's own end is square to its slope)
    if (fascia > 0 && b.eave > 0) prof = clipBand(prof, (p) => p[0], -(b.span / 2 + b.eaveRun), b.span / 2 + b.eaveRun);
    const sid = w.make('IFCSLAB', w.guid(), w.ownerHistory(), slabName, null, slabName, w.H(place()), null, null, 'ROOF');
    const solid = cut(w.extrudeAt(w.profile(prof), frameAt(-b.length / 2), b.length));
    w.styleItem(solid, style);
    w.setShape(sid, [repOf([solid])]);
    w.upsertPset(sid, 'CadCraft_RoofFace', [['PitchDegrees', 'IFCREAL', round(plan.faces[0].pitch, 4)], ['Edge', 'IFCINTEGER', -1]]);
    out.push(sid);
    return out;
  }
  // glazed
  const g = b.glass, n = b.facets, bw = plan.shape.barW, bd = plan.shape.barD, glassT = Math.min(20, bd);
  const glassStyle = w.surfaceStyle(tr('res.style.glass'), [0.62, 0.8, 0.88], 0.65), barStyle = w.surfaceStyle(tr('res.style.bars'), [0.78, 0.78, 0.8], 0);
  const vert = []; for (let i = 0; i <= n; i++) { const a = -half + 2 * half * i / n; vert.push({ a, p: arcPt(a, b.radius) }); }
  if (b.eave > 0) {   // the eave overhang: one flat pane each side, along the tangent (same direction as the plain barrel's slab)
    const tx = Math.cos(half) * b.eave, tz = Math.sin(half) * b.eave, f = vert[0], l = vert[vert.length - 1];
    vert.unshift({ a: -half, p: [f.p[0] - tx, f.p[1] - tz] }); vert.push({ a: half, p: [l.p[0] + tx, l.p[1] - tz] });
  }
  const N = vert.length - 1;
  const lenAll = b.length, paneL = g.paneW, step = paneL + bw;
  const paneName = w.L(tr('res.roof.pane'));
  let count = 0;
  for (let i = 0; i < N; i++) {
    const A = vert[i], B = vert[i + 1];
    // the chord of one arc facet, shrunk by half a bar each side, glass thickness down from the top face
    const dx = B.p[0] - A.p[0], dy = B.p[1] - A.p[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;   // n points outward (up)
    const inset = i === 0 ? 0 : bw / 2, inset2 = i === N - 1 ? 0 : bw / 2;
    const a = [A.p[0] + ux * inset, A.p[1] + uy * inset], c = [B.p[0] - ux * inset2, B.p[1] - uy * inset2];
    const prof = [a, c, [c[0] - nx * glassT, c[1] - ny * glassT], [a[0] - nx * glassT, a[1] - ny * glassT]];
    for (let j = 0; j < g.cols; j++) {
      const la = -lenAll / 2 + (b.length - b.wallLength) / 2 + j * step;
      const hitP = cl(la, la + paneL, Math.min(a[0], c[0]) - 1, Math.max(a[0], c[0]) + 1);
      if (!hitP) continue;   // a pane wholly outside the outline is not made
      const pid = w.make('IFCPLATE', w.guid(), w.ownerHistory(), paneName, null, paneName, w.H(place()), null, null, ...(w.v4 ? ['SHEET'] : []));
      const solid = hitP === 1 ? w.extrudeAt(w.profile(prof), frameAt(la), paneL) : cut(w.extrudeAt(w.profile(prof), frameAt(la), paneL));
      w.styleItem(solid, glassStyle);
      w.setShape(pid, [repOf([solid])]);
      w.upsertPset(pid, 'CadCraft_RoofPane', [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(paneL))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(Math.hypot(c[0] - a[0], c[1] - a[1])))]]);
      out.push(pid); count++;
    }
  }
  // bars: one along the length at each facet corner between panes, one ring across at each gap between pane columns
  const items = [];
  for (let i = 1; i < N; i++) {
    const p = vert[i].p, nx = Math.sin(vert[i].a), ny = Math.cos(vert[i].a), tx = ny, ty = -nx;
    const prof = [[p[0] - tx * bw / 2, p[1] - ty * bw / 2], [p[0] + tx * bw / 2, p[1] + ty * bw / 2], [p[0] + tx * bw / 2 - nx * bd, p[1] + ty * bw / 2 - ny * bd], [p[0] - tx * bw / 2 - nx * bd, p[1] - ty * bw / 2 - ny * bd]];
    if (clip && !cl(-b.wallLength / 2, b.wallLength / 2, p[0] - bw, p[0] + bw)) continue;
    const it = cut(w.extrudeAt(w.profile(prof), frameAt(-b.length / 2 + (b.length - b.wallLength) / 2), b.wallLength)); w.styleItem(it, barStyle); items.push(it);
  }
  const inner = [], outer = [];
  for (let i = 0; i <= N; i++) { const q = vert[i].p, nx = Math.sin(vert[i].a), ny = Math.cos(vert[i].a); inner.push([q[0] - nx * bd, q[1] - ny * bd]); outer.push(q); }
  for (let j = 1; j < g.cols; j++) {
    const la = -b.length / 2 + (b.length - b.wallLength) / 2 + j * step - bw;
    if (clip && !cl(la, la + bw, -1e5, 1e5)) continue;
    const it = cut(w.extrudeAt(w.profile([...inner, ...outer.slice().reverse()]), frameAt(la), bw)); w.styleItem(it, barStyle); items.push(it);
  }
  if (items.length) {
    const nm = w.L(tr('res.roof.bars'));
    const mid = w.make('IFCMEMBER', w.guid(), w.ownerHistory(), nm, null, w.L('Glazing bars'), w.H(place()), null, null, ...(w.v4 ? ['MULLION'] : []));   // i18n-ignore: IFC ObjectType
    w.setShape(mid, [repOf(items)]);
    w.upsertPset(mid, 'CadCraft_GlazingBars', [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(bw))], ['Depth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(bd))], ['Panes', 'IFCINTEGER', count]]);
    out.push(mid);
  }
  return out;
}
