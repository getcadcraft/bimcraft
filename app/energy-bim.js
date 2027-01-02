/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-bim.js — heating and cooling loads per room (0.7 LC.20 item 7, session bim-ops). A design aid, not a compliance
 * calculation: a steady-state heat loss, a degree-day year and a cooling peak, every input shown. NOT the ISO 52016-1 monthly
 * method (a paid standard; see the log). DOM-free: node bin/test-bimcraft.mjs --ops --only energy (hand-worked case E1).
 *
 * What bounds each room (no IfcRelSpaceBoundary needed; any program's model):
 *   gatherEnergy(g, { spacing, onProgress }) → { rooms: [{ id, guid, name, longName, storey, floorArea, volume, lowest,
 *       parts: [{ id, cls, name, exposure: 'outside' | 'ground' | 'adjacent', adj, area }], open }], ids: Set }
 *       g = daylight-bim.js gatherRooms(…, { keep: true }). Each triangle of the room's own shell is cut into small pieces
 *       (`spacing` 0.25 m); from each piece a ray goes outward, square to the surface: the first building element it meets
 *       (walls, windows, doors, slabs, roofs, coverings, curtain walls, plates, members, columns, beams) bounds that piece;
 *       just past that element's far face either another room (adjacent), or nothing: outside — or the ground, for a floor
 *       of a room on the lowest level (rays look 1.5 m out, 8 m up). A ray that meets no element but goes into another room is an open connection to it
 *       (cls 'OPENING', adjacent); rays that meet nothing are `open` (listed, not counted). Windows and
 *       doors then take their own size (OverallWidth × OverallHeight) from the wall they sit in, so they come out exact.
 *       Each part also carries n: the mean outward direction of its pieces (model axes; 0.12 SU.1979, for tools that need which way it faces).
 * U-values (W/m²K), first found wins, the source shown:
 *   uValues(W, api, mid, ids, { lambdas }) → Map(id → { u, source: 'ifc' | 'ifc-type' | 'layers' | 'default', set, shared, layers, work })
 *       work = the resistance R (m²K/W) behind U (MW.213): from layers { rsi, rse, flow: 'side' | 'up' | 'down',
 *       layers: [{ name, d, lambda, r }], rTotal } with U = 1 / rTotal; otherwise { rTotal: 1 / U } and no layer list.
 *   uFromR(text, factor) → the U-value for a typed R-value ('' stays ''; factor = R_IP when typed in h·ft²·°F/Btu), R from 0.05 to 100 m²K/W
 *   elementsCsv(rooms, words) → every room's bounding elements as CSV, with U, R and the heat-flow case
 *       'ifc': Pset_<Class>Common.ThermalTransmittance on the element or its type (any program's, or typed here);
 *       'layers': its material layers, R = Rsi + Σ d/λ + Rse (ISO 6946 surface resistances: sideways 0.13 / 0.04, upward
 *       0.10 / 0.04, downward 0.17 / 0.04) with λ per material typed (`lambdas`: name → W/mK) or from LAMBDA by keyword;
 *       'default': DEFAULT_U by kind (typical new-build figures, labelled so).
 *   uOp(guid, value) → op: write ThermalTransmittance (IfcThermalTransmittanceMeasure) into the element's Pset_<Class>Common
 *       — the set it already reads from, so elements sharing that set change together ('' removes it). One undo step.
 * The loads (EN 12831-style simple method, steady state):
 *   loads(e, uMap, inputs, { solar }) → rooms with { H: { out, ground, vent }, heat: { fabric, ground, vent, total },
 *       annual, cool: { fabric, vent, people, lights, equip, solar, total, at }, rows }
 *   heat = Σ U·A (θi − θe) over outside parts + Σ U·A (θi − θg) over ground parts + 0.335 · n · V (θi − θe)
 *       (0.335 Wh/m³K = air's density 1.2 kg/m³ × heat capacity 1005 J/kgK); adjacent rooms at the same temperature: 0
 *   annual (kWh) = (H_out + H_vent + H_ground (θi − θg)/(θi − θe)) × degree-days × 24 / 1000
 *   cooling peak = the room's peak solar gain on the cooling date (daylight-bim-sky.js solarDay) + people + lights +
 *       equipment (per m² of floor) + (H_out + H_vent)(θe,summer − θi,cool)
 *   degreeDaysCsv(text) → { total, rows }   the sum of a CSV's degree-day column (the last numeric column), for a year
 */
import { ModelWriter } from './model-write.js';
import { setIds } from './ifc-place.js';
import { ids, val, lengthUnitMm } from './ifc-util.js';
import { glassPlates } from './curtain-panes.js';   // MW.1634: a curtain system's glass panes count as windows, its solid panels as wall

export const RHO_C = 1.2 * 1005 / 3600;   // 0.335 Wh/m³K
/** How far a ray from a room's surface looks for what bounds it (m): sideways and down, and up (a roof over an attic). */
export const REACH = 1.5, REACH_UP = 8;
export const INPUTS = Object.freeze({ ti: 21, te: -3, tg: 10, ach: 0.5, dd: 2000, teSummer: 30, tiCool: 24, perPerson: 10, wPerson: 75, wLights: 8, wEquip: 10, lightsToCeiling: 0 });   // MW.1616: lightsToCeiling = share of lighting heat that goes to the ceiling space (energy file only)
export const DEFAULT_U = Object.freeze({ wall: 0.3, roof: 0.2, floor: 0.25, window: 1.4, door: 1.6, other: 0.5 });
/** Thermal conductivity by a keyword in the material's name (W/mK): typical published values; type the maker's to replace.
 *  The first keyword found wins, so the more specific come first ("plasterboard" before "plaster" before "gypsum"). */
export const LAMBDA = Object.freeze([
  ['mineral wool', 0.035], ['glass wool', 0.035], ['rock wool', 0.035], ['insulation', 0.035], ['eps', 0.035], ['xps', 0.033], ['pir', 0.022], ['pur', 0.022], ['polyurethane', 0.022],   // i18n-ignore: material keywords matched against names in the file
  ['aerated', 0.15], ['aac', 0.15], ['brick', 0.77], ['concrete', 1.4], ['screed', 1.15], ['block', 1.13], ['stone', 2.3], ['plasterboard', 0.25], ['plaster', 0.5], ['gypsum', 0.25],
  ['timber', 0.13], ['wood', 0.13], ['plywood', 0.13], ['osb', 0.13], ['clt', 0.13], ['steel', 50], ['aluminium', 160], ['aluminum', 160], ['glass', 1.0], ['gravel', 2.0], ['membrane', 0.2], ['bitumen', 0.2],
]);
const SURFACE = { side: [0.13, 0.04], up: [0.10, 0.04], down: [0.17, 0.04] };
/** 1 m²K/W in h·ft²·°F/Btu (5.678263…), from the definitions: Btu (IT) = 1055.05585262 J, ft = 0.3048 m, 1 °F step = 5/9 K. */
export const R_IP = 1055.05585262 / (3600 * 0.3048 * 0.3048 * (5 / 9));
export const R_LIMITS = Object.freeze([0.05, 100]);   // m²K/W: uOp's U up to 20, turned round
const BOUND = /^IFC(WALL|WALLSTANDARDCASE|WALLELEMENTEDCASE|WINDOW|WINDOWSTANDARDCASE|DOOR|DOORSTANDARDCASE|SLAB|SLABSTANDARDCASE|SLABELEMENTEDCASE|ROOF|COVERING|CURTAINWALL|PLATE|PLATESTANDARDCASE|MEMBER|MEMBERSTANDARDCASE|COLUMN|COLUMNSTANDARDCASE|BEAM|BEAMSTANDARDCASE)$/;
export const kindOf = (cls, slabType = '') => (/WINDOW/.test(cls) ? 'window' : /DOOR/.test(cls) ? 'door' : /ROOF/.test(cls) || /ROOF/.test(slabType) ? 'roof' : /SLAB|COVERING/.test(cls) ? 'floor' : /WALL|PLATE|MEMBER|COLUMN|BEAM/.test(cls) ? 'wall' : 'other');
const PSET = (cls) => { const c = cls.replace(/^IFC/, '').replace(/(STANDARDCASE|ELEMENTEDCASE)$/, ''); const m = { WALL: 'Wall', WINDOW: 'Window', DOOR: 'Door', SLAB: 'Slab', ROOF: 'Roof', COVERING: 'Covering', CURTAINWALL: 'CurtainWall', PLATE: 'Plate', MEMBER: 'Member', COLUMN: 'Column', BEAM: 'Beam' }[c]; return m ? 'Pset_' + m + 'Common' : null; };
const err = (key) => Object.assign(new Error(key), { key });
const tryIds = (api, mid, cls, inh = false) => { try { return ids(api, mid, cls, inh); } catch { return []; } };

// ---------------------------------------------------------------- rays
function rayBox(o, d, b, tMax) {
  let t0 = 0, t1 = tMax;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < b.lo[k] - 1e-9 || o[k] > b.hi[k] + 1e-9) return false; continue; }
    let a = (b.lo[k] - 1e-9 - o[k]) / d[k], c = (b.hi[k] + 1e-9 - o[k]) / d[k];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t1 < t0) return false;
  }
  return true;
}
/** Every t (0 < t ≤ tMax) where the ray crosses a triangle of tr (Möller–Trumbore). */
export function rayTris(o, d, tr, tMax, out) {
  for (let i = 0; i + 8 < tr.length; i += 9) {
    const e1x = tr[i + 3] - tr[i], e1y = tr[i + 4] - tr[i + 1], e1z = tr[i + 5] - tr[i + 2], e2x = tr[i + 6] - tr[i], e2y = tr[i + 7] - tr[i + 1], e2z = tr[i + 8] - tr[i + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const inv = 1 / det, tx = o[0] - tr[i], ty = o[1] - tr[i + 1], tz = o[2] - tr[i + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-7 && t <= tMax) out.push(t);
  }
  return out;
}
/** A point inside a closed shell: crossings along a slanted ray, counted. */
function inside(p, sp) {
  const b = sp.box;
  if (p[0] < b.lo[0] || p[0] > b.hi[0] || p[1] < b.lo[1] || p[1] > b.hi[1] || p[2] < b.lo[2] || p[2] > b.hi[2]) return false;
  const d = [0.8660254, 0.3826834, 0.3213938];
  return rayTris(p, d, sp.tr, 1e9, []).length % 2 === 1;
}
function meshVolume(tr) {
  let v = 0;
  for (let i = 0; i + 8 < tr.length; i += 9) v += (tr[i] * (tr[i + 4] * tr[i + 8] - tr[i + 5] * tr[i + 7]) - tr[i + 1] * (tr[i + 3] * tr[i + 8] - tr[i + 5] * tr[i + 6]) + tr[i + 2] * (tr[i + 3] * tr[i + 7] - tr[i + 4] * tr[i + 6])) / 6;
  return Math.abs(v);
}

/** The elements of a list close enough to a room's shell to bound it. */
export const boundNear = (bound, sp) => bound.filter(([, p]) => p.box.hi[0] >= sp.box.lo[0] - 1.6 && p.box.lo[0] <= sp.box.hi[0] + 1.6 && p.box.hi[1] >= sp.box.lo[1] - 1.6 && p.box.lo[1] <= sp.box.hi[1] + 1.6 && p.box.hi[2] >= sp.box.lo[2] - 1.6 && p.box.lo[2] <= sp.box.hi[2] + REACH_UP + 0.1);
export const isBound = (cls) => BOUND.test(cls);
/**
 * What bounds a room at point p of its shell, looking out along n (0.16, shared with energy-shell.js): the first element met (upward up to
 * REACH_UP: a pitched roof over a room with no ceiling of its own) → { id, cls, exposure, adj }; none → { id: null, adj: the room it goes into | null }.
 */
export function boundAt(p, n, near, others, lowest) {
  let first = null, tF = Infinity;
  const reach = n[2] > 0.7 ? REACH_UP : REACH;
  for (const [id, q] of near) {
    if (!rayBox(p, n, q.box, reach)) continue;
    const ts = rayTris(p, n, q.tr, reach, []);
    if (ts.length) { const m = Math.min(...ts); if (m < tF) { tF = m; first = [id, q]; } }
  }
  if (!first) {
    const into = [0.15, 0.4, 0.8, 1.4].map((tt) => [p[0] + n[0] * tt, p[1] + n[1] * tt, p[2] + n[2] * tt]).map((q) => others.find(([, sq]) => inside(q, sq))).find(Boolean);
    return { id: null, adj: into ? into[0] : null };
  }
  const exitT = Math.max(...rayTris(p, n, first[1].tr, tF + 1.2, []));
  const probe = [p[0] + n[0] * (exitT + 0.25), p[1] + n[1] * (exitT + 0.25), p[2] + n[2] * (exitT + 0.25)];
  const adj = others.find(([, q]) => inside(probe, q));
  return { id: first[0], cls: first[1].cls, exposure: adj ? 'adjacent' : n[2] < -0.7 && lowest ? 'ground' : 'outside', adj: adj ? adj[0] : null };
}

export function gatherEnergy(W, api, mid, g, { spacing = 0.25, onProgress = null } = {}) {
  const prods = g.prods, spaces = [...prods].filter(([, p]) => p.cls === 'IFCSPACE');
  const bound = [...prods].filter(([, p]) => BOUND.test(p.cls));
  const lowestZ = Math.min(...spaces.map(([, p]) => p.box.lo[2]));
  const ids2 = new Set();
  const out = g.rooms.map((r, ri) => {
    const sp = prods.get(r.id);
    const c = [(sp.box.lo[0] + sp.box.hi[0]) / 2, (sp.box.lo[1] + sp.box.hi[1]) / 2, (sp.box.lo[2] + sp.box.hi[2]) / 2];
    const lowest = sp.box.lo[2] <= lowestZ + 0.3;
    const near = boundNear(bound, sp);
    const others = spaces.filter(([id]) => id !== r.id);
    const parts = new Map();
    let open = 0, floorArea = 0;
    const openAt = [];   // where the shell meets nothing (up to 200 sample points with their outward direction)
    const add = (id, cls, exposure, adj, a, nn = null) => { const k = id + '|' + exposure + '|' + (adj ?? ''); const e = parts.get(k) || { id, cls, exposure, adj: adj ?? null, area: 0, ns: [0, 0, 0] }; e.area += a; if (nn) { e.ns[0] += nn[0] * a; e.ns[1] += nn[1] * a; e.ns[2] += nn[2] * a; } parts.set(k, e); if (id !== null) ids2.add(id); };   // ns (0.12 SU.1979): the outward directions of its pieces, summed by area
    const tr = sp.tr;
    for (let i = 0; i + 8 < tr.length; i += 9) {
      const A = [tr[i], tr[i + 1], tr[i + 2]], B = [tr[i + 3], tr[i + 4], tr[i + 5]], C = [tr[i + 6], tr[i + 7], tr[i + 8]];
      const ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], ac = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const l = Math.hypot(...n);
      if (l < 1e-12) continue;
      n = n.map((x) => x / l);
      const area = l / 2;
      const mid0 = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      if ((mid0[0] - c[0]) * n[0] + (mid0[1] - c[1]) * n[1] + (mid0[2] - c[2]) * n[2] < 0) n = n.map((x) => -x);   // outward
      if (n[2] < -0.7) floorArea += area;
      const k = Math.max(1, Math.ceil(Math.max(Math.hypot(...ab), Math.hypot(...ac), Math.hypot(B[0] - C[0], B[1] - C[1], B[2] - C[2])) / spacing));
      const sub = area / (k * k);
      // the k² small triangles of the barycentric subdivision: (i, j) upright and (i, j) upside down; their centres
      for (let a = 0; a < k; a++) for (let b = 0; a + b < k; b++) {
        const cells = [[a + 1 / 3, b + 1 / 3]];
        if (a + b < k - 1) cells.push([a + 2 / 3, b + 2 / 3]);
        for (const [u, v] of cells) {
          const s = u / k, t2 = v / k;
          const p = [A[0] + ab[0] * s + ac[0] * t2 + n[0] * 1e-4, A[1] + ab[1] * s + ac[1] * t2 + n[1] * 1e-4, A[2] + ab[2] * s + ac[2] * t2 + n[2] * 1e-4];
          const hit = boundAt(p, n, near, others, lowest);
          if (!hit.id && hit.id !== 0) {
            // no element: an open doorway or a gap — into another room (a connection, no loss at the same temperature) or nowhere
            if (hit.adj !== null) add(null, 'OPENING', 'adjacent', hit.adj, sub); else { open += sub; if (openAt.length < 200) openAt.push({ p: p.map((x) => Math.round(x * 1000) / 1000), n: n.map((x) => Math.round(x * 1000) / 1000) }); }
            continue;
          }
          add(hit.id, hit.cls, hit.exposure, hit.adj, sub, n);
        }
      }
    }
    // windows and doors take their own size from the wall they sit in (the rays find which wall and which side)
    const list = [...parts.values()];
    for (const e of list.filter((x) => /WINDOW|DOOR/.test(x.cls))) {
      const l2 = api.GetLine(mid, e.id, false), mm = lengthUnitMm(api, mid) / 1000;
      const ow = Number(val(l2?.OverallWidth)), oh = Number(val(l2?.OverallHeight));
      if (!(ow > 0 && oh > 0)) continue;
      const want = ow * mm * oh * mm, d = want - e.area;
      const wb = prods.get(e.id)?.box, cand = list.filter((x) => /WALL|CURTAINWALL|PLATE/.test(x.cls) && x.exposure === e.exposure);
      const holds = (x) => { const q = prods.get(x.id)?.box; return !!(wb && q) && [0, 1, 2].every((i) => (wb.lo[i] + wb.hi[i]) / 2 >= q.lo[i] - 0.05 && (wb.lo[i] + wb.hi[i]) / 2 <= q.hi[i] + 0.05); };
      const host = (cand.filter(holds).length ? cand.filter(holds) : cand).sort((x, y) => y.area - x.area)[0];   // MW.326: the wall the window stands in (its centre inside the wall's box), else the biggest wall as before
      if (host && host.area - d > 0) { host.area -= d; host.ded = (host.ded || 0) + want; e.area = want; }   // ded (MW.326): what the openings took out, for the envelope's gross area
    }
    onProgress?.(ri + 1, g.rooms.length);
    const named = (id) => { if (id === null) return ''; const l3 = api.GetLine(mid, id, false); return String(val(l3?.Name) ?? '') || String(val(l3?.Tag) ?? '') || '#' + id; };
    return { id: r.id, guid: r.guid, name: r.name, longName: r.longName, storey: r.storey, floorArea, volume: meshVolume(sp.tr), lowest, open, openAt,
      parts: list.filter((x) => x.area > 1e-6).map(({ ns, ...x }) => { const l = Math.hypot(ns[0], ns[1], ns[2]); return { ...x, name: named(x.id), n: l > 1e-9 ? [ns[0] / l, ns[1] / l, ns[2] / l] : null }; }).sort((x, y) => y.area - x.area) };   // n: the mean outward direction of the part, model axes (0.12 SU.1979)
  });
  return { rooms: out, ids: ids2 };
}

// ---------------------------------------------------------------- U-values
export const lambdaOf = (name, typed) => {
  const k = String(name || '').trim().toLowerCase();
  if (typed && Number(typed[k]) > 0) return { lambda: Number(typed[k]), known: true, typed: true };
  const hit = LAMBDA.find(([w]) => k.includes(w));
  return hit ? { lambda: hit[1], known: true, typed: false } : { lambda: null, known: false, typed: false };
};
export function uValues(W, api, mid, idList, { lambdas = {} } = {}) {
  const w = new ModelWriter(W, api, mid), mm = lengthUnitMm(api, mid) / 1000;
  const typeOf = new Map();
  for (const rid of tryIds(api, mid, 'IFCRELDEFINESBYTYPE')) { const r = api.GetLine(mid, rid, false); for (const h of r?.RelatedObjects || []) typeOf.set(h.value, r.RelatingType?.value); }
  const mats = new Map();
  for (const rid of tryIds(api, mid, 'IFCRELASSOCIATESMATERIAL')) { const r = api.GetLine(mid, rid, false); for (const h of r?.RelatedObjects || []) mats.set(h.value, r.RelatingMaterial?.value); }
  const setUse = new Map();   // pset id → the elements that share it
  for (const rid of tryIds(api, mid, 'IFCRELDEFINESBYPROPERTIES')) { const r = api.GetLine(mid, rid, false); for (const d of setIds(r?.RelatingPropertyDefinition)) { if (!setUse.has(d)) setUse.set(d, new Set()); for (const h of r.RelatedObjects || []) setUse.get(d).add(h.value); } }
  const ofType = new Map(), listed = new Map();   // pset id → the elements whose type lists it
  for (const [el, ty] of typeOf) {
    if (!listed.has(ty)) listed.set(ty, ((ty && api.GetLine(mid, ty, false)?.HasPropertySets) || []).map((h) => h.value));
    for (const d of listed.get(ty)) { if (!ofType.has(d)) ofType.set(d, []); ofType.get(d).push(el); }
  }
  const reach = new Map();   // pset id → how many elements a U-value typed in it changes: also those that only have it from their type
  const sharedBy = (def, pset) => {
    if (!reach.has(def)) {
      const all = new Set(setUse.get(def));
      for (const el of ofType.get(def) || []) if (!all.has(el) && !(Number(w.setWith(el, pset, 'ThermalTransmittance')?.value) > 0)) all.add(el);
      reach.set(def, all.size || 1);
    }
    return reach.get(def);
  };
  const out = new Map(), glass = glassPlates(api, mid);
  for (const id of idList) {
    const l = api.GetLine(mid, id, false);
    if (!l) continue;
    const cls = String(l.constructor?.name || '').toUpperCase(), pset = PSET(cls);
    const kind = glass.has(id) ? 'window' : kindOf(cls, String(val(l.PredefinedType) ?? ''));
    let u = null, source = 'default', shared = 1, layers = null, work = null;
    if (pset) {
      const d = w.setWith(id, pset, 'ThermalTransmittance');
      if (Number(d?.value) > 0) { u = Number(d.value); source = 'ifc'; shared = sharedBy(d.def, pset); }
      else {
        const ty = typeOf.get(id), tl = ty ? api.GetLine(mid, ty, false) : null;
        for (const h of tl?.HasPropertySets || []) { const ps = api.GetLine(mid, h.value, false); if (val(ps?.Name) !== pset) continue; for (const q of ps.HasProperties || []) { const p = api.GetLine(mid, q.value, false); if (val(p?.Name) === 'ThermalTransmittance' && Number(val(p.NominalValue)) > 0) { u = Number(val(p.NominalValue)); source = 'ifc-type'; } } }
      }
    }
    if (u === null) {
      let m = mats.get(id) ?? mats.get(typeOf.get(id));
      let ml = m ? api.GetLine(mid, m, false) : null;
      if (ml?.ForLayerSet) ml = api.GetLine(mid, ml.ForLayerSet.value, false);
      if (ml?.MaterialLayers?.length) {
        layers = ml.MaterialLayers.map((h) => { const ly = api.GetLine(mid, h.value, false), mat = ly?.Material?.value ? api.GetLine(mid, ly.Material.value, false) : null; const name = String(val(mat?.Name) ?? val(ly?.Name) ?? ''); return { name, d: Number(val(ly?.LayerThickness)) * mm, ...lambdaOf(name, lambdas) }; });
        if (layers.length && layers.every((x) => x.known && x.d > 0)) {
          const [rsi, rse] = kind === 'roof' ? SURFACE.up : kind === 'floor' ? SURFACE.down : SURFACE.side;
          const rows = layers.map((x) => ({ name: x.name, d: x.d, lambda: x.lambda, r: x.d / x.lambda }));
          const rTotal = rsi + rows.reduce((s, x) => s + x.r, 0) + rse;
          u = 1 / rTotal;
          source = 'layers';
          work = { rsi, rse, flow: kind === 'roof' ? 'up' : kind === 'floor' ? 'down' : 'side', layers: rows, rTotal };
        }
      }
    }
    if (u === null) u = DEFAULT_U[kind] ?? DEFAULT_U.other;
    out.set(id, { id, cls, kind, u, source, set: pset, shared, layers, work: work ?? { rTotal: 1 / u }, name: String(val(l.Name) ?? '') });
  }
  return out;
}
export function uFromR(value, factor = 1) {
  const text = String(value ?? '').trim();
  if (text === '') return '';
  const r = Number(text) / factor;
  if (!(r >= R_LIMITS[0] && r <= R_LIMITS[1])) throw err('energy.err.r');
  return 1 / r;
}
export function uOp(guid, value) { return uOps([{ guid, value }]); }
/**
 * 0.15 MW.617: several U-values in ONE undo step (a paste into the Envelope schedule): list = [{ guid, value }] (value '' removes it). A value outside 0..20
 * refuses the whole paste (energy.err.u); a GlobalId that is gone, energy.err.gone.
 */
export function uOps(list) {
  const items = (list || []).map((x) => ({ guid: x.guid, v: x.value === '' || x.value === null || x.value === undefined ? null : Number(x.value) }));
  for (const x of items) if (x.v !== null && !(x.v > 0 && x.v <= 20)) throw err('energy.err.u');
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const byGuid = new Map();
      for (const x of ids(w.api, w.mid, 'IFCROOT', true)) { const l = w.api.GetLine(w.mid, x, false); if (l) byGuid.set(val(l.GlobalId), x); }
      let first = null;
      for (const { guid, v } of items) {
        const id = byGuid.get(guid);
        if (id === undefined) throw err('energy.err.gone');
        first ??= id;
        const pset = PSET(String(w.api.GetLine(w.mid, id, false).constructor?.name || '').toUpperCase());
        if (!pset) throw err('energy.err.kind');
        // the set this element reads from (shared ones included: the same construction changes everywhere it is used)
        if (v !== null) { w.putValues(id, pset, [['ThermalTransmittance', 'IFCTHERMALTRANSMITTANCEMEASURE', v]], false); continue; }
        const d = w.setWith(id, pset, 'ThermalTransmittance');
        if (!d?.prop) continue;
        if (d.line.HasProperties.length > 1) w.dropValue(d.def, d.prop);
        else for (const who of [...(w.setUse().users.get(d.def) || [id])]) if (w.defs(who).length) w.dropDef(who, d.def);   // a set left empty goes; a type keeps its own
      }
      return { id: first };
    });
  };
}

// ---------------------------------------------------------------- loads
export function loads(e, uMap, inputs = {}, { solar = null, roomInputs = null } = {}) {
  const P = { ...INPUTS, ...inputs };
  return e.rooms.map((r) => {
    // 0.15 MW.617: a room's own inputs (CadCraft_RoomLoads on the space) win over the project's; `own` lists which ones it has
    const mine = roomInputs?.get?.(r.id) || null, own = new Set(mine ? Object.keys(mine) : []), I = mine ? { ...P, ...mine } : P;
    const dT = I.ti - I.te, dTg = I.ti - I.tg, dTs = I.teSummer - I.tiCool;
    const rows = r.parts.map((p) => { const u = uMap.get(p.id); return { ...p, ...(u?.kind ? { kind: u.kind } : {}), u: u?.u ?? DEFAULT_U.other, source: u?.source ?? 'default', ua: (u?.u ?? DEFAULT_U.other) * p.area, work: u?.work ?? { rTotal: 1 / DEFAULT_U.other } }; });
    const sum = (exp) => rows.filter((x) => x.exposure === exp).reduce((s, x) => s + x.ua, 0);
    const H = { out: sum('outside'), ground: sum('ground'), vent: RHO_C * I.ach * r.volume };
    const heat = { fabric: H.out * dT, ground: H.ground * dTg, vent: H.vent * dT };
    heat.total = heat.fabric + heat.ground + heat.vent;
    const annual = dT > 0 ? ((H.out + H.vent + H.ground * (dTg / dT)) * I.dd * 24) / 1000 : 0;
    const people = I.perPerson > 0 ? (r.floorArea / I.perPerson) * I.wPerson : 0;
    const sr = solar?.rooms?.find((x) => x.id === r.id) || null;
    const cool = { fabric: H.out * dTs, vent: H.vent * dTs, people, lights: I.wLights * r.floorArea, equip: I.wEquip * r.floorArea, solar: sr ? sr.peak : 0, at: sr ? sr.peakAt : null };
    cool.total = Math.max(0, cool.fabric + cool.vent + cool.people + cool.lights + cool.equip + cool.solar);
    return { ...r, rows, H, heat, annual, cool, inputs: I, own };
  });
}

// ---- 0.15 MW.617: the inputs of ONE room, kept on its IfcSpace
export const ROOM_PSET = 'CadCraft_RoomLoads';
/** input key → property name in ROOM_PSET, and its limits (the project boxes' own, energy-bim-ui.js LIM). */
export const ROOM_INPUTS = Object.freeze({ ti: 'HeatingTemperature', tiCool: 'CoolingTemperature', ach: 'AirChanges', perPerson: 'AreaPerPerson', wLights: 'LightsWattsPerArea', wEquip: 'EquipmentWattsPerArea' });
export const ROOM_LIM = Object.freeze({ ti: [5, 35], tiCool: [15, 35], ach: [0, 20], perPerson: [0, 500], wLights: [0, 50], wEquip: [0, 200] });
/**
 * 0.15 MW.617: the three inputs the buildingSMART set Pset_SpaceThermalRequirements has a property for are written there too (heating = SpaceTemperatureWinterMin,
 * cooling = SpaceTemperatureSummerMax, air changes = MechanicalVentilationRate), so another program reads them; reading takes CadCraft_RoomLoads first and the
 * standard set for what it does not have. Temperatures there follow the file's thermodynamic temperature unit (kelvin when the file says so, else Celsius).
 */
export const STD_PSET = 'Pset_SpaceThermalRequirements';
export const STD_INPUTS = Object.freeze({ ti: ['SpaceTemperatureWinterMin', 'IFCTHERMODYNAMICTEMPERATUREMEASURE', true], tiCool: ['SpaceTemperatureSummerMax', 'IFCTHERMODYNAMICTEMPERATUREMEASURE', true], ach: ['MechanicalVentilationRate', 'IFCCOUNTMEASURE', false] });
/** The file's temperature unit as the offset from Celsius: 273.15 when it says kelvin, else 0 (Celsius, also when it states none). */
export function tempOffset(api, mid) {
  try {
    const proj = ids(api, mid, 'IFCPROJECT')[0], p = proj ? api.GetLine(mid, proj, false) : null;
    const assign = p?.UnitsInContext ? api.GetLine(mid, p.UnitsInContext.value, true) : null;
    for (const u of assign?.Units || []) if (u && val(u.UnitType) === 'THERMODYNAMICTEMPERATUREUNIT') return String(val(u.Name)) === 'KELVIN' ? 273.15 : 0;
  } catch { /* none */ }
  return 0;
}
/** The rooms' own inputs: Map(space id → { ti?, tiCool?, … }) for the ids given (a room with none is not in it). */
export function readRoomInputs(w, spaceIds) {
  const out = new Map(), byName = Object.entries(ROOM_INPUTS), off = tempOffset(w.api, w.mid);
  const ok = (k, x) => Number.isFinite(x) && x >= ROOM_LIM[k][0] && x <= ROOM_LIM[k][1];
  for (const id of spaceIds) {
    let ps = null, std = null;
    try { ps = w.readPset(id, ROOM_PSET); } catch { ps = null; }
    try { std = w.readPset(id, STD_PSET); } catch { std = null; }
    if (!ps && !std) continue;
    const o = {};
    for (const [k, name] of byName) {
      const x = Number(ps?.[name]);
      if (ps && ps[name] !== undefined && ps[name] !== null && ps[name] !== '' && ok(k, x)) { o[k] = x; continue; }
      const sd = STD_INPUTS[k];
      if (sd && std && std[sd[0]] !== undefined && std[sd[0]] !== null && std[sd[0]] !== '') { const y = Math.round((Number(std[sd[0]]) - (sd[2] ? off : 0)) * 100) / 100; if (ok(k, y)) o[k] = y; }
    }
    if (Object.keys(o).length) out.set(id, o);
  }
  return out;
}
/** Take the named properties out of a set of the element; the set goes when nothing is left in it. */
function dropProps(w, id, psetName, names) {
  const d = w.defNamed(id, psetName);
  if (!d) return false;
  const keep = [], gone = [];
  for (const h of d.line.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); (names.includes(val(p?.Name)) ? gone : keep).push(h); }
  if (!gone.length) return false;
  if (!keep.length) { w.dropProduct([d.def]); for (const h of gone) w.dropTree(h.value); w._defs = null; } else { const ps = w.touch(d.def); ps.HasProperties = keep; w.write(ps); for (const h of gone) w.dropTree(h.value); }
  return true;
}
/**
 * Type room inputs: edits = [{ guid, key (ti | tiCool | ach | perPerson | wLights | wEquip), value (a number, or '' / null to go back to the project's) }].
 * ONE undo step for all of them (a paste). A value outside the limits refuses the whole change (energy.err.room.range); a guid that is no room, energy.err.gone.
 */
export function roomInputsOp(edits) {
  const list = (edits || []).map((x) => ({ guid: x.guid, key: x.key, v: x.value === '' || x.value === null || x.value === undefined ? null : Number(x.value) }));
  for (const x of list) {
    if (!ROOM_INPUTS[x.key]) throw err('energy.err.room.key');
    if (x.v !== null && !(Number.isFinite(x.v) && x.v >= ROOM_LIM[x.key][0] && x.v <= ROOM_LIM[x.key][1])) throw err('energy.err.room.range');
  }
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const byGuid = new Map();
      for (const x of ids(w.api, w.mid, 'IFCSPACE')) { const l = w.api.GetLine(w.mid, x, false); if (l) byGuid.set(val(l.GlobalId), x); }
      const done = [];
      for (const x of list) {
        const id = byGuid.get(x.guid);
        if (id === undefined) throw err('energy.err.gone');
        const name = ROOM_INPUTS[x.key];
        const sd = STD_INPUTS[x.key];
        if (x.v === null) {
          dropProps(w, id, ROOM_PSET, [name]);
          if (sd) dropProps(w, id, STD_PSET, [sd[0]]);
        } else {
          w.upsertPset(id, ROOM_PSET, [[name, 'IFCREAL', x.v]]);
          if (sd) w.upsertPset(id, STD_PSET, [[sd[0], sd[1], Math.round((x.v + (sd[2] ? tempOffset(w.api, w.mid) : 0)) * 100) / 100]]);
        }
        done.push(id);
      }
      return { id: done[0] ?? null, ids: done };
    });
  };
}

export const FACINGS = Object.freeze(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
/** 0.14 MW.326: the compass facing of an outward direction n (model axes, +Y = project north) with the site's north turned `northDeg` degrees from +Y (anticlockwise, as IFC TrueNorth); '' when it points up or down. */
export function facingOf(n, northDeg = 0) {
  if (!n || Math.hypot(n[0], n[1]) < 0.5) return '';
  const az = (Math.atan2(n[0], n[1]) * 180 / Math.PI + northDeg + 720) % 360;   // clockwise from north
  return FACINGS[Math.round(az / 45) % 8];
}
/**
 * 0.14 MW.326: the envelope — one row per bounding piece of every heated room, read from loads()'s own rows (so the rows are what the load
 * estimate sums: the sum of ua of a room's rows with exposure outside is its H.out). Pieces between two rooms (exposure adjacent, no loss at one
 * temperature) are left out. → { rows, totals } ; rows: { room, roomId, id, name, kind, exposure, gross, net, facing, tilt, u, source, typed, missing, ua };
 * totals: { building, byRoom, byFacing } each { area, ua, u (mean), glazing, wall } and windowShare per facing = glazing ÷ (wall + glazing).
 */
export function envelopeRows(rooms, { northDeg = 0 } = {}) {
  const rows = [];
  for (const r of rooms) for (const p of r.rows) {
    if (p.exposure === 'adjacent') continue;
    const kind = p.kind || kindOf(p.cls, '');
    const tilt = p.n ? Math.round(Math.acos(Math.max(-1, Math.min(1, p.n[2]))) * 180 / Math.PI) : null;
    const up = !!p.n && p.n[2] > 0.7, kk = kind === 'floor' && p.exposure === 'ground' ? 'ground' : kind === 'floor' && up ? 'roof' : kind === 'floor' ? 'floor' : kind;   // a slab seen from below the sky is a roof; one over the open air or an unheated space beneath is an exposed floor
    rows.push({ room: [r.name, r.longName].filter(Boolean).join(' '), roomId: r.id, storey: r.storey ?? null, id: p.id, name: p.name, kind: kk, exposure: p.exposure,
      gross: p.area + (p.ded || 0), net: p.area, facing: facingOf(p.n, northDeg), tilt, u: p.u, source: p.source, typed: p.source === 'ifc', missing: p.source === 'default', ua: p.ua });
  }
  return { rows, missing: rows.filter((x) => x.missing).length, totals: envelopeTotals(rows) };
}
/** 0.14 MW.326: totals of envelope rows (all of them, or the ones a filter kept): { building, byRoom, byFacing }, each { area, ua, u (mean), glazing, wall, windowShare }. */
export function envelopeTotals(rows) {
  const add = (m, k, x) => { const t = m.get(k) || { area: 0, ua: 0, glazing: 0, wall: 0 }; t.area += x.net; t.ua += x.ua; if (x.kind === 'window') t.glazing += x.net; else if (x.kind === 'wall') t.wall += x.net; m.set(k, t); };
  const byRoom = new Map(), byFacing = new Map(), building = new Map();
  for (const x of rows) { add(byRoom, x.roomId, x); if (x.facing) add(byFacing, x.facing, x); add(building, 'all', x); }
  const fin = (t) => ({ ...t, u: t.area > 0 ? t.ua / t.area : 0, windowShare: t.glazing + t.wall > 0 ? t.glazing / (t.glazing + t.wall) : 0 });
  const mapOut = (m) => Object.fromEntries([...m].map(([k, v]) => [k, fin(v)]));
  return { building: fin(building.get('all') || { area: 0, ua: 0, glazing: 0, wall: 0 }), byRoom: mapOut(byRoom), byFacing: mapOut(byFacing) };
}

const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/**
 * Every room's bounding elements, one row each (MW.213). `head` = the nine column headings in order; the callbacks give the
 * person's words and units; rFactor = R_IP to write R in h·ft²·°F/Btu (U and U × A stay SI, as on screen).
 */
export function elementsCsv(rooms, { head, rFactor = 1, areaText = (m2) => m2.toFixed(2), partName = (p) => p.name, exposureName = (x) => x, sourceName = (x) => x, flowName = (x) => x }) {
  const out = [head];
  for (const r of rooms) for (const p of r.rows) out.push([[r.name, r.longName].filter(Boolean).join(' '), partName(p), exposureName(p.exposure), areaText(p.area),
    p.u.toFixed(3), (p.work.rTotal * rFactor).toFixed(3), sourceName(p.source), p.work.flow ? flowName(p.work.flow) : '', p.exposure === 'adjacent' ? '' : p.ua.toFixed(2)]);
  return '\uFEFF' + out.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function degreeDaysCsv(text) {
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r\n|\n|\r/).filter((l) => l.trim());
  if (lines.length > 50000) throw err('energy.err.dd-big');
  const sep = [',', ';', '\t'].map((c) => [c, (lines[0] || '').split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  let total = 0, rows = 0;
  for (const l of lines) {
    const cells = split(l);
    const nums = cells.map((x) => (/^[+-]?\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : NaN)).filter((x, i) => Number.isFinite(x) && i > 0);
    if (!nums.length) continue;
    total += nums[nums.length - 1]; rows++;
  }
  if (!rows) throw err('energy.err.dd-none');
  return { total, rows };
}
