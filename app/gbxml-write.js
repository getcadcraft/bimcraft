/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: gbXML element names and values; the words a person reads come from lang/en.json (gbxmlout.*). */
/**
 * gbxml-write.js — the building as a gbXML file (Green Building XML, the open schema at gbxml.org, version 6.01) for energy programs
 * (MW.1360). Written from the public schema. DOM-free; test: node bin/test-bimcraft.mjs --gbxmlout.
 *
 *   gbxmlFromModel(W, api, mid, { lambdas, name, date, version, onProgress }) → { ok, text, report } | { ok: false, key }
 *
 * Rooms and their surfaces are the ones the heating and cooling loads use (daylight-bim.js gatherRooms, energy-bim.js gatherEnergy and
 * uValues) and the faces the EnergyPlus file writer cuts them into (energy-ep.js planes: one face per plane of the room's own shell).
 * Where the face of one room looks at the face of another (up to PAIR_WALL m through a wall, PAIR_FLOOR m through a floor) the common
 * part is ONE Surface with two AdjacentSpaceId, drawn on the first room's face; what is left of a face is outdoors or ground.
 * Coordinates are metres, turned so that +y is true north. Ids come from the elements' GlobalIds and the room numbers, so two saves of
 * an unchanged model give the same ids.
 *
 * report = { spaces, surfaces: { type: n }, openings, skipped: [room name…], unplaced: [window or door name…], unroomed: n,
 *            noConstruction: n, typical: n, curved: n }
 */
import { gatherRooms, facing } from './daylight-bim.js';
import { gatherEnergy, uValues, rayTris } from './energy-bim.js';
import { tri, dot, cross, unit, axes, to2, to3, areaOf, ccw, EVERYTHING, facesOf, pointIn } from './energy-shell.js';
import { booleanPieces, inOutline, area as area2 } from './plan-regions.js';
import { siteOf } from './daylight-bim-sky.js';
import { ModelWriter } from './model-write.js';
import { ids, val, lengthUnitMm } from './ifc-util.js';

export const GBXML_NS = 'http://www.gbxml.org/schema';
const PAIR_WALL = 1.0, PAIR_FLOOR = 1.5;
const BUILDING_TYPES = ['AutomotiveFacility', 'ConventionCenter', 'Courthouse', 'DataCenter', 'DiningBarLoungeOrLeisure', 'DiningCafeteriaFastFood', 'DiningFamily', 'Dormitory', 'ExerciseCenter', 'FireStation', 'Gymnasium', 'HospitalOrHealthcare', 'Hotel', 'Library', 'Manufacturing', 'Motel', 'MotionPictureTheatre', 'MultiFamily', 'Museum', 'Office', 'ParkingGarage', 'Penitentiary', 'PerformingArtsTheater', 'PoliceStation', 'PostOffice', 'ReligiousBuilding', 'Retail', 'SchoolOrUniversity', 'SingleFamily', 'SportsArena', 'TownHall', 'Transportation', 'Warehouse', 'Workshop'];

const num = (x, d = 4) => { const v = Math.round(x * 10 ** d) / 10 ** d; return Number.isFinite(v) ? String(Object.is(v, -0) ? 0 : v) : '0'; };
const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\ud800-\udfff]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** An XML id (NCName) from any text. */
const idPart = (s) => String(s ?? '').replace(/\$/g, '.').replace(/[^A-Za-z0-9_.-]/g, '-');
const el = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== '') });
function xml(n, pad = '') {
  const a = Object.entries(n.attrs).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
  if (!n.kids.length) return pad + '<' + n.tag + a + '/>\n';
  if (typeof n.kids[0] !== 'object') return pad + '<' + n.tag + a + '>' + esc(n.kids.join('')) + '</' + n.tag + '>\n';
  return pad + '<' + n.tag + a + '>\n' + n.kids.map((k) => xml(k, pad + '  ')).join('') + pad + '</' + n.tag + '>\n';
}
/** Closed: every edge is walked once each way (vertices joined within 1 mm). */
export function isClosed(tr) {
  const k = (p) => p.map((v) => Math.round(v * 1000)).join(',');
  const edges = new Map();
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const P = tri(tr, i).map(k);
    for (let e = 0; e < 3; e++) {
      const a = P[e], b = P[(e + 1) % 3];
      if (a === b) continue;
      const key = a < b ? a + '|' + b : b + '|' + a;
      edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1));
    }
  }
  return edges.size >= 6 && [...edges.values()].every((v) => v === 0);
}

// ------------------------------------------------------------------ a room's faces (energy-shell.js, shared with the drawn energy shell)
/** A leftover no wider than STRIP (mm) with shared parts on two opposite sides → { part, loop } to join it to; else null. */
const STRIP = 600;
const bounds = (l) => [Math.min(...l.map((p) => p[0])), Math.min(...l.map((p) => p[1])), Math.max(...l.map((p) => p[0])), Math.max(...l.map((p) => p[1]))];
function stripOwner(strip, parts) {
  const s = bounds(strip);
  for (const k of [0, 1]) {
    if (s[k + 2] - s[k] > STRIP) continue;
    const o = 1 - k, side = (edge, at) => {
      for (const part of parts) for (const loop of part.loops) { const b = bounds(loop); if (Math.abs(b[edge] - at) < 1 && Math.min(b[o + 2], s[o + 2]) - Math.max(b[o], s[o]) > 1) return { part, loop }; }
      return null;
    };
    const low = side(k + 2, s[k]), high = side(k, s[k + 2]);
    if (low && high) return low;
  }
  return null;
}

const ELEMENT = /^IFC(WALL|SLAB|ROOF|COVERING|CURTAINWALL|PLATE)/;
/** The building element a ray from p along n meets first within reach: a wall, slab or roof before a covering. */
function hit(list, p, n, reach) {
  let best = null, cover = null;
  for (const [id, q] of list) {
    const b = q.box, end = [p[0] + n[0] * reach, p[1] + n[1] * reach, p[2] + n[2] * reach];
    if ([0, 1, 2].some((k) => Math.max(p[k], end[k]) < b.lo[k] - 1e-6 || Math.min(p[k], end[k]) > b.hi[k] + 1e-6)) continue;
    const ts = rayTris(p, n, q.tr, reach, []);
    if (!ts.length) continue;
    const t = Math.min(...ts);
    if (/^IFCCOVERING/.test(q.cls)) { if (!cover || t < cover.t) cover = { id, t }; } else if (!best || t < best.t) best = { id, t };
  }
  return best || cover;
}

// ------------------------------------------------------------------ properties
function psetsOf(api, mid, w, id, typeOf, name) {
  const out = {};
  const ty = typeOf.get(id), tl = ty ? api.GetLine(mid, ty, false) : null;
  for (const h of tl?.HasPropertySets || []) {
    const ps = api.GetLine(mid, h.value, false);
    if (val(ps?.Name) !== name) continue;
    for (const q of ps.HasProperties || []) { const p = api.GetLine(mid, q.value, false); if (p?.NominalValue) out[val(p.Name)] = val(p.NominalValue); }
  }
  return { ...out, ...(w.readPset(id, name) || {}) };
}
/** Material name → { k (W/mK), density, cp } as the model's own material properties give them. */
function materialProps(api, mid) {
  const out = new Map();
  let list = [];
  try { list = ids(api, mid, 'IFCMATERIALPROPERTIES'); } catch { return out; }
  for (const pid of list) {
    const l = api.GetLine(mid, pid, false), m = l?.Material?.value ? api.GetLine(mid, l.Material.value, false) : null;
    if (!m) continue;
    const name = String(val(m.Name) ?? ''), e = out.get(name) || {};
    for (const h of l.Properties || []) {
      const p = api.GetLine(mid, h.value, false), n = String(val(p?.Name) ?? ''), x = Number(val(p?.NominalValue));
      if (!(x > 0)) continue;
      if (n === 'ThermalConductivity') e.k = x; else if (n === 'SpecificHeatCapacity') e.cp = x; else if (n === 'MassDensity') e.density = x;
    }
    out.set(name, e);
  }
  return out;
}
const unitText = { u: 'WPerSquareMeterK', t: 'Meters', k: 'WPerMeterK', d: 'KgPerCubicM', cp: 'JPerKgK', r: 'SquareMeterKPerW' };

export function gbxmlFromModel(W, api, mid, { lambdas = {}, name = 'BimCraft model', date = new Date().toISOString(), version = '0.16', onProgress = null } = {}) {
  const g = gatherRooms(W, api, mid, { keep: true });
  if (!g?.rooms?.length) return { ok: false, key: 'gbxmlout.err.norooms' };
  const prods = g.prods, w = new ModelWriter(W, api, mid), mmu = lengthUnitMm(api, mid) / 1000;
  const e = gatherEnergy(W, api, mid, g, { onProgress });
  const nameOf = (id) => { const l = api.GetLine(mid, id, false); return String(val(l?.Name) ?? '') || String(val(l?.Tag) ?? '') || '#' + id; };
  const guidOf = (id) => String(val(api.GetLine(mid, id, false)?.GlobalId) ?? id);

  // ---- the rooms kept, each with its faces
  const skipped = [];
  const rooms = [];
  const seenSpaces = new Set(g.rooms.map((r) => r.id));
  const order = g.rooms.slice().sort((a, b) => (a.guid < b.guid ? -1 : 1));
  for (const r of order) {
    const sp = prods.get(r.id), er = e.rooms.find((x) => x.id === r.id);
    const label = [r.name, r.longName].filter(Boolean).join(' ') || '#' + r.id;
    if (!sp || !er || !isClosed(sp.tr)) { skipped.push(label); continue; }
    rooms.push({ r, er, label, box: sp.box, faces: facesOf(sp.tr), number: r.name || String(rooms.length + 1), id: 'sp-' + idPart(r.guid) });
  }
  for (const id of ids(api, mid, 'IFCSPACE', true)) if (!seenSpaces.has(id)) skipped.push(nameOf(id));
  if (!rooms.length) return { ok: false, key: 'gbxmlout.err.norooms' };
  const lowestZ = Math.min(...rooms.map((x) => x.box.lo[2]));
  const elements = [...prods].filter(([, p]) => ELEMENT.test(p.cls));

  // ---- true north turns the model so that +y is north
  const site = siteOf(api, mid), north = site?.north || [0, 1], east = [north[1], -north[0]];
  const turn = (p) => [p[0] * east[0] + p[1] * east[1], p[0] * north[0] + p[1] * north[1], p[2]];
  const point = (p) => el('CartesianPoint', null, turn(p).map((c) => el('Coordinate', null, num(c))));
  const polyLoop = (pts) => el('PolyLoop', null, pts.map(point));

  // ---- cut each face into the parts it shares with other rooms and the rest
  const surfaces = [];   // { id, room, other, face, loop, element, type, openings: [] }
  const boundaries = new Map(rooms.map((x) => [x.r.id, []]));   // room id → [{ surface, face, loop }]
  const shared = new Map();   // 'roomA|faceA|roomB|faceB' → [surface…]
  const counter = new Map();
  const newSurface = (s) => {
    const k = (s.element === null ? 'none' : idPart(guidOf(s.element))) + '-' + idPart(s.room.number);
    let i = (counter.get(k) || 0) + 1;
    let id = 'su-' + k + '-' + i;
    while (surfaces.some((x) => x.id === id)) id = 'su-' + k + '-' + (++i);   // two rooms may carry the same number
    counter.set(k, i);
    s.id = id; s.openings = []; surfaces.push(s);
    return s;
  };
  rooms.forEach((a, ai) => {
    a.faces.forEach((f, fi) => {
      const level = Math.abs(f.n[2]) > 0.7, reach = level ? PAIR_FLOOR : PAIR_WALL;
      const near = [];
      rooms.forEach((b, bi) => {
        if (bi === ai) return;
        b.faces.forEach((h, hi) => {
          if (dot(f.n, h.n) > -0.995) return;
          const gap = -h.d - f.d;   // h's plane along f's normal
          if (gap > -0.02 && gap <= reach) near.push({ b, bi, h, hi, gap });
        });
      });
      near.sort((x, y) => x.gap - y.gap || x.bi - y.bi);
      let rest = f.loops;
      const elementAt = (loop, r) => { const p = to3(f, pointIn(loop)).map((v, k) => v + f.n[k] * 1e-4); return hit(elements, p, f.n, r); };
      const parts = [];   // [{ c, loops }] — what this face shares with each other face
      for (const c of near) {
        if (!rest.length) break;
        const proj = c.h.loops.map((l) => ccw(l.map((q) => to2(f, to3(c.h, q)))));
        const inter = proj.flatMap((pl) => booleanPieces(rest, pl, 'and')).filter((l) => area2(l) > 1e4);   // over 0.01 m²
        if (!inter.length) continue;
        for (const pl of proj) rest = booleanPieces(rest, pl, 'sub').filter((l) => area2(l) > 100);
        parts.push({ c, loops: inter });
      }
      // a narrow strip left between two shared parts is where a partition meets this face: it goes with one of them, not outdoors
      rest = rest.filter((strip) => {
        const to = stripOwner(strip, parts);
        if (!to) return true;
        const i = to.part.loops.indexOf(to.loop);
        to.part.loops.splice(i, 1, ...booleanPieces([to.loop, strip], EVERYTHING, 'and'));
        return false;
      });
      for (const { c, loops } of parts) {
        const key = c.bi < ai ? c.bi + '|' + c.hi + '|' + ai + '|' + fi : ai + '|' + fi + '|' + c.bi + '|' + c.hi;
        const before = shared.get(key);
        if (before && c.bi < ai) {   // already written from the other room: this room is bounded by it too
          for (const loop of loops) boundaries.get(a.r.id).push({ surface: before[0], face: f, loop });
          continue;
        }
        const made = [];
        for (const loop of loops) {
          const h = elementAt(loop, c.gap + 0.02);
          const type = !h && c.gap < 0.05 ? 'Air' : !level ? 'InteriorWall' : f.n[2] > 0 ? 'Ceiling' : 'InteriorFloor';
          const s = newSurface({ room: a, other: c.b, face: f, loop, element: h ? h.id : null, type });
          boundaries.get(a.r.id).push({ surface: s, face: f, loop });
          made.push(s);
        }
        shared.set(key, made);
      }
      for (const loop of rest) {
        if (area2(loop) < 1e4) continue;
        const h = elementAt(loop, level && f.n[2] > 0 ? 8 : 1.5);
        const top = Math.max(...loop.map((q) => to3(f, q)[2]));
        const type = !level ? (top <= 0.05 ? 'UndergroundWall' : 'ExteriorWall') : f.n[2] > 0 ? 'Roof' : a.box.lo[2] <= lowestZ + 0.3 ? 'SlabOnGrade' : 'RaisedFloor';
        const s = newSurface({ room: a, other: null, face: f, loop, element: h ? h.id : null, type });
        boundaries.get(a.r.id).push({ surface: s, face: f, loop });
      }
    });
  });

  // ---- shading devices: the largest face of each, with no room
  const shades = [];
  for (const [id, q] of [...prods].filter(([, p]) => p.cls === 'IFCSHADINGDEVICE')) {
    const faces = facesOf(q.tr).sort((x, y) => areaOf(y.loops) - areaOf(x.loops));
    if (faces.length) shades.push({ id: 'su-shade-' + idPart(guidOf(id)), face: faces[0], loop: faces[0].loops[0], element: id, type: 'Shade', openings: [] });
  }

  // ---- windows and doors onto the surfaces
  const typeOf = new Map();
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYTYPE')) { const r = api.GetLine(mid, rid, false); for (const h of r?.RelatedObjects || []) typeOf.set(h.value, r.RelatingType?.value); }
  const unplaced = [];
  let openings = 0;
  const openingIds = [...new Set([...ids(api, mid, 'IFCWINDOW', true), ...ids(api, mid, 'IFCDOOR', true)])].filter((id) => prods.has(id)).sort((x, y) => (guidOf(x) < guidOf(y) ? -1 : 1));
  for (const id of openingIds) {
    const q = prods.get(id), l = api.GetLine(mid, id, false), isDoor = /DOOR/.test(q.cls);
    const c = [0, 1, 2].map((k) => (q.box.lo[k] + q.box.hi[k]) / 2), ext = [0, 1, 2].map((k) => q.box.hi[k] - q.box.lo[k]);
    const flat = !isDoor && ext[2] < Math.min(ext[0], ext[1]);   // a roof window lies flat
    const face = flat ? null : facing(q.tr);
    let best = null;
    for (const s of surfaces) {
      const f = s.face;
      if (flat ? f.n[2] < 0.7 : Math.abs(f.n[0] * face[0] + f.n[1] * face[1]) < 0.98) continue;
      const dist = Math.abs(dot(c, f.n) - f.d);
      if (dist > (flat ? 1.5 : PAIR_WALL) || (best && dist >= best.dist)) continue;
      const p2 = to2(f, c);
      if (inOutline(p2[0], p2[1], s.loop)) best = { s, dist };
    }
    if (!best) { unplaced.push(nameOf(id)); continue; }
    const s = best.s, f = s.face;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < q.tr.length; i += 3) { const [x, y] = to2(f, [q.tr[i], q.tr[i + 1], q.tr[i + 2]]); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y); }
    const ow = Number(val(l.OverallWidth)) * mmu * 1000, oh = Number(val(l.OverallHeight)) * mmu * 1000;
    if (!flat && ow > 0 && oh > 0) { const um = (u0 + u1) / 2; u0 = um - ow / 2; u1 = um + ow / 2; v1 = v0 + oh; }
    // inside its surface, by 1 mm
    const xs = s.loop.map((p) => p[0]), ys = s.loop.map((p) => p[1]);
    u0 = Math.max(u0, Math.min(...xs) + 1); u1 = Math.min(u1, Math.max(...xs) - 1); v0 = Math.max(v0, Math.min(...ys) + 1); v1 = Math.min(v1, Math.max(...ys) - 1);
    if (!(u1 - u0 > 1 && v1 - v0 > 1)) { unplaced.push(nameOf(id)); continue; }
    const ty = typeOf.get(id) ? api.GetLine(mid, typeOf.get(id), false) : null;
    const how = String(val(ty?.OperationType) ?? val(ty?.PartitioningType) ?? val(l.OperationType) ?? '') + ' ' + String(val(ty?.Name) ?? '') + ' ' + String(val(l.Name) ?? '');
    const openingType = flat ? 'FixedSkylight' : isDoor ? (/SLIDING/i.test(how) ? 'SlidingDoor' : 'NonSlidingDoor')
      : (/SWING|SLID|CASEMENT|AWNING|HOPPER|PIVOT|TILT|HUNG|OPERABLE/i.test(how) && !/FIXED/i.test(how) ? 'OperableWindow' : 'FixedWindow');
    s.openings.push({ id: 'op-' + idPart(guidOf(id)), element: id, openingType, isDoor, rect: [u0, v0, u1, v1] });
    openings++;
  }

  // ---- constructions, layers, materials and window types from what the elements hold
  const used = [...surfaces, ...shades].map((s) => s.element).filter((id) => id !== null);
  const doorIds = surfaces.flatMap((s) => s.openings.map((o) => o.element));
  const uMap = uValues(W, api, mid, [...new Set([...used, ...doorIds])], { lambdas });
  const mats = materialProps(api, mid);
  const constructions = new Map(), layers = new Map(), materials = new Map(), windowTypes = new Map();
  const noCons = new Set(), typical = new Set();
  const materialOf = (ly) => {
    const key = ly.name + '|' + num(ly.d, 5);
    if (!materials.has(key)) {
      const own = mats.get(ly.name) || {}, k = own.k ?? ly.lambda, id = 'mat-' + (materials.size + 1) + '-' + idPart(ly.name).slice(0, 40);
      if (!own.k && !Number(lambdas[ly.name.trim().toLowerCase()])) typical.add(ly.name);
      materials.set(key, { id, node: el('Material', { id }, el('Name', null, ly.name || id),
        el('R-value', { unit: unitText.r }, num(ly.d / k, 5)), el('Thickness', { unit: unitText.t }, num(ly.d, 5)), el('Conductivity', { unit: unitText.k }, num(k, 5)),
        own.density ? el('Density', { unit: unitText.d }, num(own.density, 2)) : null, own.cp ? el('SpecificHeat', { unit: unitText.cp }, num(own.cp, 2)) : null) });
    }
    return materials.get(key).id;
  };
  const constructionOf = (id) => {
    if (id === null) return null;
    const u = uMap.get(id);
    const ty = typeOf.get(id), title = (ty ? String(val(api.GetLine(mid, ty, false)?.Name) ?? '') : '') || u?.name || nameOf(id);
    if (!u || u.source === 'default') { noCons.add(ty ?? title); return null; }
    const ly = u.layers?.length && u.layers.every((x) => x.known && x.d > 0) ? u.layers : null;
    const key = (ly ? ly.map((x) => x.name + ':' + num(x.d, 5) + ':' + num(x.lambda, 5)).join('/') : '') + '|' + u.kind + '|' + num(u.u, 4);
    if (!constructions.has(key)) {
      const cid = 'con-' + (constructions.size + 1);
      let layerId = null;
      if (ly) {
        const refs = ly.map(materialOf), lk = refs.join(',');
        if (!layers.has(lk)) { const lid = 'lay-' + (layers.size + 1); layers.set(lk, { id: lid, node: el('Layer', { id: lid }, refs.map((m) => el('MaterialId', { materialIdRef: m }))) }); }
        layerId = layers.get(lk).id;
      }
      constructions.set(key, { id: cid, node: el('Construction', { id: cid }, el('U-value', { unit: unitText.u }, num(u.u, 4)), layerId ? el('LayerId', { layerIdRef: layerId }) : null, el('Name', null, title)) });
    }
    return constructions.get(key).id;
  };
  const windowTypeOf = (o) => {
    const u = uMap.get(o.element);
    const glazing = psetsOf(api, mid, w, o.element, typeOf, 'Pset_DoorWindowGlazingType');
    const shgc = Number(glazing.SolarHeatGainTransmittance), vis = Number(glazing.VisibleLightTransmittance);
    const uv = u && u.source !== 'default' ? u.u : null;
    if (uv === null && !(shgc > 0) && !(vis > 0)) { noCons.add(typeOf.get(o.element) ?? nameOf(o.element)); return null; }
    const ty = typeOf.get(o.element), title = (ty ? String(val(api.GetLine(mid, ty, false)?.Name) ?? '') : '') || nameOf(o.element);
    const key = title + '|' + num(uv ?? 0, 4) + '|' + num(shgc || 0, 4) + '|' + num(vis || 0, 4);
    if (!windowTypes.has(key)) {
      const id = 'win-' + (windowTypes.size + 1);
      windowTypes.set(key, { id, node: el('WindowType', { id }, el('Name', null, title),
        uv !== null ? el('U-value', { unit: unitText.u }, num(uv, 4)) : null,
        shgc > 0 ? el('SolarHeatGainCoeff', { unit: 'Fraction', solarIncidentAngle: '0' }, num(shgc, 4)) : null,
        vis > 0 ? el('Transmittance', { unit: 'Fraction', type: 'Visible' }, num(vis, 4)) : null) });
    }
    return windowTypes.get(key).id;
  };

  // ---- surfaces
  const rectangular = (f, loop) => {
    const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
    const n = turn(f.n), az = ((Math.atan2(n[0], n[1]) * 180 / Math.PI) + 360) % 360;
    const tilt = Math.acos(Math.max(-1, Math.min(1, f.n[2]))) * 180 / Math.PI;
    return el('RectangularGeometry', null, el('Azimuth', null, num(Math.abs(f.n[2]) > 0.999 ? 0 : az % 360, 2)), point(to3(f, [x0, y0])), el('Tilt', null, num(tilt, 2)),
      el('Height', null, num((Math.max(...ys) - y0) / 1000)), el('Width', null, num((Math.max(...xs) - x0) / 1000)));
  };
  const pts = (f, loop) => loop.map((q) => to3(f, q));
  const counts = {};
  const surfaceNodes = [...surfaces, ...shades].map((s) => {
    counts[s.type] = (counts[s.type] || 0) + 1;
    const outdoors = s.type === 'ExteriorWall' || s.type === 'Roof' || s.type === 'Shade' || s.type === 'RaisedFloor';
    const cons = s.type === 'Air' ? null : constructionOf(s.element);
    const opn = s.openings.map((o) => {
      const [u0, v0, u1, v1] = o.rect, loop = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const wt = o.isDoor ? null : windowTypeOf(o), dc = o.isDoor ? constructionOf(o.element) : null;
      return el('Opening', { id: o.id, openingType: o.openingType, windowTypeIdRef: wt, constructionIdRef: dc }, el('Name', null, nameOf(o.element)),
        rectangular(s.face, loop), el('PlanarGeometry', null, polyLoop(pts(s.face, loop))), el('CADObjectId', null, guidOf(o.element)));
    });
    return el('Surface', { id: s.id, surfaceType: s.type, constructionIdRef: cons, exposedToSun: outdoors ? 'true' : 'false' },
      s.element !== null ? el('Name', null, nameOf(s.element)) : null,
      s.room ? el('AdjacentSpaceId', { spaceIdRef: s.room.id }) : null, s.other ? el('AdjacentSpaceId', { spaceIdRef: s.other.id }) : null,
      rectangular(s.face, s.loop), el('PlanarGeometry', null, polyLoop(pts(s.face, s.loop))), opn,
      s.element !== null ? el('CADObjectId', null, guidOf(s.element)) : null);
  });

  // ---- storeys and spaces
  const storeys = ids(api, mid, 'IFCBUILDINGSTOREY').map((id) => { const l = api.GetLine(mid, id, false); return { id, gid: 'st-' + idPart(guidOf(id)), name: nameOf(id), level: (Number(val(l.Elevation)) || 0) * mmu }; }).sort((a, b) => a.level - b.level);
  const storeyId = new Map(storeys.map((s) => [s.id, s.gid]));
  const spaceNodes = rooms.map((x) => {
    const floors = x.faces.filter((f) => f.n[2] < -0.7).flatMap((f) => f.loops.map((l) => ({ f, l }))).sort((p, q) => area2(q.l) - area2(p.l));
    const outline = floors[0];
    return el('Space', { id: x.id, buildingStoreyIdRef: storeyId.get(x.r.storey) },
      el('Name', null, x.label), el('Area', null, num(x.er.floorArea)), el('Volume', null, num(x.er.volume)),
      outline ? el('PlanarGeometry', null, polyLoop(pts(outline.f, outline.l))) : null,
      el('ShellGeometry', { id: 'sh-' + x.id, unit: 'Meters' }, el('ClosedShell', null, x.faces.flatMap((f) => f.loops.map((l) => polyLoop(pts(f, l)))))),
      el('CADObjectId', null, x.r.guid),
      boundaries.get(x.r.id).map((b) => el('SpaceBoundary', { surfaceIdRef: b.surface.id }, el('PlanarGeometry', null, polyLoop(pts(b.face, b.loop))))));
  });

  // ---- the building
  const bid = ids(api, mid, 'IFCBUILDING')[0], b = bid === undefined ? null : api.GetLine(mid, bid, false);
  const said = bid === undefined ? [] : [w.readPset(bid, 'Pset_BuildingCommon')?.OccupancyType, val(b?.ObjectType)];
  const buildingType = BUILDING_TYPES.find((t) => said.some((x) => String(x ?? '').replace(/[\s_-]/g, '').toLowerCase() === t.toLowerCase())) || 'Unknown';
  const campus = el('Campus', { id: 'campus-1' },
    site ? el('Location', null, el('Name', null, name), el('Longitude', null, num(site.lon, 6)), el('Latitude', null, num(site.lat, 6)), el('Elevation', null, num(site.elevation ?? 0, 2))) : null,
    el('Building', { id: bid === undefined ? 'bldg-1' : 'bldg-' + idPart(guidOf(bid)), buildingType },
      el('Name', null, bid === undefined ? name : nameOf(bid)),
      el('Area', null, num(rooms.reduce((s, x) => s + x.er.floorArea, 0))),
      storeys.map((s) => el('BuildingStorey', { id: s.gid }, el('Name', null, s.name), el('Level', null, num(s.level)))),
      spaceNodes),
    surfaceNodes);

  const root = el('gbXML', { xmlns: GBXML_NS, temperatureUnit: 'C', lengthUnit: 'Meters', areaUnit: 'SquareMeters', volumeUnit: 'CubicMeters', useSIUnitsForResults: 'true', version: '6.01' },
    campus,
    [...constructions.values()].map((c) => c.node), [...layers.values()].map((c) => c.node), [...materials.values()].map((c) => c.node), [...windowTypes.values()].map((c) => c.node),
    el('DocumentHistory', null,
      el('ProgramInfo', { id: 'program-1' }, el('ProductName', null, 'BimCraft'), el('Version', null, version)),
      el('PersonInfo', { id: 'person-1' }),
      el('CreatedBy', { programId: 'program-1', date: date.replace(/\.\d+Z$/, 'Z'), personId: 'person-1' })));

  // walls, slabs and roofs that bound no room
  const bounding = e.ids;
  const unroomed = [...prods].filter(([id, p]) => /^IFC(WALL|WALLSTANDARDCASE|SLAB|ROOF|CURTAINWALL)$/.test(p.cls) && !bounding.has(id) && !used.includes(id)).length;
  // faces that meet a neighbour at a slight angle are facets of a curved surface
  let curved = 0;
  for (const x of rooms) {
    const up = x.faces.filter((f) => Math.abs(f.n[2]) < 0.7).map((f) => ({ f, pts: f.loops.flat().map((q) => to3(f, q)) }));
    for (const a of up) {
      if (up.some((o) => { const c = dot(a.f.n, o.f.n); return o !== a && c > 0.94 && c < 0.9999 && a.pts.filter((p) => o.pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.002)).length >= 2; })) curved++;
    }
  }
  return {
    ok: true,
    text: '<?xml version="1.0" encoding="UTF-8"?>\n' + xml(root),
    report: { spaces: rooms.length, surfaces: counts, openings, skipped, unplaced, unroomed, noConstruction: noCons.size, typical: typical.size, curved },
  };
}
