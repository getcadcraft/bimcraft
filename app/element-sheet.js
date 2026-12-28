/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-sheet.js — "Sheet for the selection" (MW.1649): a sheet of the chosen elements alone, with a plan, two elevations,
 * a section, an angled line view, overall dimensions and a parts list. No DOM: node bin/test-bimcraft.mjs --element-sheet.
 *
 * What one step writes:
 *   the plan        an own copy of the level's floor plan (CadCraft_CalloutViews) with range.only
 *   2 elevations    elevation lines (CadCraft section lines of kind "elevation", Hidden: not drawn in plans) with `only`
 *   1 section       a section line, Hidden, across the middle of the selection, looking along its long side
 *   angled view     a record here; placed on the sheet as a section-kind view with ref "axon:<id>" (an older build keeps it
 *                   on save and lists it as missing; a kind of its own would be dropped)
 *   parts list      worked out from the record; placed as a schedule view with ref "parts:<id>"
 *   the sheet       CadCraft_Sheets
 * The plan's wall and opening chains are the plan's own automatic wall dimensions (model-plan.js wallDims), which follow the walls.
 * `only` is a list of element GlobalIds. It is applied before projection, so nothing else hides or blanks what was chosen.
 * A host brings what is on it (a wall its doors and windows, a stair its flights): onlySet().
 */
import { ids } from './ifc-util.js';
import { op } from './model-ops.js';
import { writeSheet, readSheets, readPlanViews, readTemplates, effectiveView, nextViewId, CALLOUTS_PSET } from './views-model.js';
import { readLevels } from './model-levels.js';
import { placeSectionLineIn, arrangeSheet } from './res-sheets.js';
import { setProjectedIn } from './projected-views.js';

export const ELEMENT_SHEET_PSET = 'CadCraft_ElementSheets';
export const PARTS = ['plan', 'front', 'side', 'section', 'axon', 'parts'];
export const AXON_DEFAULTS = Object.freeze({ down: 30, round: 45 });
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
const fin = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const r2 = (v) => Math.round(v * 100) / 100;

export function readElementSheets(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, ELEMENT_SHEET_PSET), out = new Map();
  for (const [id, v] of Object.entries(ps || {})) {
    const s = json(v);
    if (!s || !/^es-\d+$/.test(id) || !Array.isArray(s.only)) continue;
    out.set(id, { id, only: s.only.map(String).filter(Boolean), title: String(s.title || '').slice(0, 120), down: angle(s.down, AXON_DEFAULTS.down, 0, 90), round: angle(s.round, AXON_DEFAULTS.round, -360, 360), parts: s.parts !== false, axon: s.axon !== false });
  }
  return out;
}
const angle = (v, d, lo, hi) => Math.max(lo, Math.min(hi, fin(v, d)));
function writeRecord(w, id, rec) {
  w.upsertPset(project(w), ELEMENT_SHEET_PSET, [[id, 'IFCTEXT', JSON.stringify({ only: rec.only, title: rec.title, down: rec.down, round: rec.round, ...(rec.parts === false ? { parts: false } : {}), ...(rec.axon === false ? { axon: false } : {}) })]]);
}
/** The angled view's angles, typed in the view's properties: one undo step. */
export function setAxonAngles(id, changes) {
  return op((w) => {
    const rec = readElementSheets(w).get(id);
    if (!rec) refuse('model.err.es.gone');
    writeRecord(w, id, { ...rec, down: angle(changes.down, rec.down, 0, 90), round: angle(changes.round, rec.round, -360, 360) });
    return { id: project(w), ids: [] };
  });
}

/**
 * The chosen GlobalIds with what comes with each: aggregated and nested parts, and the fills (doors, windows) of its openings.
 * → { guids: Set, ids: Set (express ids), elements: [express id] the chosen ones and what they host, openings themselves left out }
 */
export function onlySet(w, chosen) {
  const down = new Map();
  const add = (a, b) => { if (a === undefined || b === undefined) return; if (!down.has(a)) down.set(a, []); down.get(a).push(b); };
  const line = (id) => w.api.GetLine(w.mid, id, false);
  const list = (type) => { try { return ids(w.api, w.mid, type); } catch (e) { return []; } };
  for (const r of list('IFCRELAGGREGATES')) { const l = line(r); for (const o of l.RelatedObjects || []) add(l.RelatingObject?.value, o.value); }
  for (const r of list('IFCRELNESTS')) { const l = line(r); for (const o of l.RelatedObjects || []) add(l.RelatingObject?.value, o.value); }
  for (const r of list('IFCRELVOIDSELEMENT')) { const l = line(r); add(l.RelatingBuildingElement?.value, l.RelatedOpeningElement?.value); }
  for (const r of list('IFCRELFILLSELEMENT')) { const l = line(r); add(l.RelatingOpeningElement?.value, l.RelatedBuildingElement?.value); }
  const found = new Set(), todo = [];
  for (const g of chosen) { const id = w.productByGuid(g); if (id) todo.push(id); }
  while (todo.length) { const id = todo.pop(); if (found.has(id)) continue; found.add(id); todo.push(...(down.get(id) || [])); }
  const guids = new Set();
  for (const id of found) { const g = w.guidOf(id); if (g) guids.add(g); }
  return { guids, ids: found };
}

// ---------------------------------------------------------------------------------------------- geometry (plan mm, z up)
/** Convex hull (monotone chain) of [[x, y]]. */
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (src) => { const h = []; for (const q of src) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
/** The long side of the smallest rectangle round the points, a unit vector with a positive x (or +y). */
export function longSide(pts) {
  const H = hull(pts);
  let best = null;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q of H) { const x = q[0] * u[0] + q[1] * u[1], y = q[1] * u[0] - q[0] * u[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const area = (x1 - x0) * (y1 - y0);
    if (!best || area < best.area - 1e-3) best = { area, u: x1 - x0 >= y1 - y0 ? u : [-u[1], u[0]] };
  }
  return uprightDir(best ? best.u : [1, 0]);
}
export function uprightDir(u) { return u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0) ? [-u[0], -u[1]] : [u[0], u[1]]; }
/** Extent of the elements' triangles along u (long side), across it (n = u turned left) and in height. */
export function extents(els, u) {
  const n = [-u[1], u[0]], E = { u0: Infinity, u1: -Infinity, n0: Infinity, n1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const e of els) for (let i = 0; i < e.tris.length; i += 3) {
    const a = e.tris[i] * u[0] + e.tris[i + 1] * u[1], b = e.tris[i] * n[0] + e.tris[i + 1] * n[1], z = e.tris[i + 2];
    E.u0 = Math.min(E.u0, a); E.u1 = Math.max(E.u1, a); E.n0 = Math.min(E.n0, b); E.n1 = Math.max(E.n1, b); E.z0 = Math.min(E.z0, z); E.z1 = Math.max(E.z1, z);
  }
  return E;
}
/** The plan point at `a` along u and `b` across it. */
const at = (u, a, b) => [u[0] * a - u[1] * b, u[1] * a + u[0] * b];
/** A section line a → b looking along `look` (unit): "left" of a → b is then that way (res-sheets.js sectionDir). */
function lineFor(mid, look, half) {
  const d = [look[1], -look[0]];
  return { a: [mid[0] - d[0] * half, mid[1] - d[1] * half], b: [mid[0] + d[0] * half, mid[1] + d[1] * half], look: 'left' };
}
/**
 * The three lines: the front elevation looks across the long side, the side elevation looks back along it from its far end,
 * the section cuts the middle and looks along it. The elevation lines stand well off (FAR), so a moved element stays in front.
 */
const FAR = 10000, ALONG = 1000;
export function viewLines(E, u) {
  const n = [-u[1], u[0]], mu = (E.u0 + E.u1) / 2, mn = (E.n0 + E.n1) / 2, hu = (E.u1 - E.u0) / 2 + ALONG, hn = (E.n1 - E.n0) / 2 + ALONG;
  return {
    front: lineFor(at(u, mu, E.n0 - FAR), n, hu),
    side: lineFor(at(u, E.u1 + FAR, mn), [-u[0], -u[1]], hn),
    section: lineFor(at(u, mu, mn), [u[0], u[1]], hn),
  };
}
/** Triangles turned so that looking along +y (projectView's dir [0, 1]) sees them from above: `round` in plan, `down` degrees. */
export function axonElements(els, down = AXON_DEFAULTS.down, round = AXON_DEFAULTS.round) {
  const a = round * Math.PI / 180, b = down * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return els.map((e) => {
    const T = e.tris, out = new Float64Array(T.length);
    for (let i = 0; i < T.length; i += 3) {
      const x = T[i] * ca - T[i + 1] * sa, y = T[i] * sa + T[i + 1] * ca, z = T[i + 2];
      out[i] = x; out[i + 1] = y * cb - z * sb; out[i + 2] = y * sb + z * cb;   // across, depth, up
    }
    return { key: e.key, cls: e.cls, tris: out };
  });
}
/** Overall width and height of a projected view, as view notes (comforts-views.js draws them; off = sheet mm). */
export function overallNotes(bounds, fmt) {
  if (!bounds) return [];
  const { x0, y0, x1, y1 } = bounds, out = [];
  if (x1 - x0 > 0.5) out.push({ t: 'dim', a: [x0, y0], b: [x1, y0], off: -6, text: fmt(x1 - x0) });
  if (y1 - y0 > 0.5) out.push({ t: 'dim', a: [x0, y0], b: [x0, y1], off: 6, text: fmt(y1 - y0) });
  return out;
}
/** Overall width and depth of the elements (triangles, plan mm), square to u, as plan dimensions (model-plan.js wallDims' shape).
 *  chains: the plan has wall dimension chains, so these stand farther out. */
export function overallPlanDims(els, u, fmt, chains = false) {
  if (!els.length) return [];
  const E = extents(els, u), off = chains ? 18 : 8, out = [];
  const dim = (a, b, side, len) => out.push({ a, b, text: fmt(len), offPx: side * off * 4, offMm: side * off, key: 'overall', overall: true });
  if (E.u1 - E.u0 > 0.5) dim(at(u, E.u0, E.n0), at(u, E.u1, E.n0), -1, E.u1 - E.u0);
  if (E.n1 - E.n0 > 0.5) dim(at(u, E.u0, E.n0), at(u, E.u0, E.n1), 1, E.n1 - E.n0);
  return out;
}
/** The turn (degrees, counter-clockwise on the page) that lays the direction u level, as the front elevation shows it. */
export const levelTurn = (u) => { const d = -Math.atan2(u[1], u[0]) * 180 / Math.PI; return Math.abs(d) < 0.05 ? 0 : Math.round(((d % 360) + 360) % 360 * 1000) / 1000; };
/** A plan scene reduced to the chosen elements. `keys` = the model keys (keyBase + express id) of the only set. */
export function onlyScene(scene, set, keys) {
  const mine = (x) => (x.guid && set.guids.has(x.guid)) || keys.has(x.key) || keys.has(typeof x.key === 'string' ? Number(x.key.split('/')[0]) : x.key);
  const keep = (list) => (list || []).filter(mine);
  return {
    ...scene, walls: keep(scene.walls), through: keep(scene.through), symbols: keep(scene.symbols), cut: keep(scene.cut), below: keep(scene.below), above: keep(scene.above),
    rooms: keep(scene.rooms), grids: [], heads: (scene.heads || []).filter(mine), dims: (scene.dims || []).filter((d) => !d.wall || set.guids.has(d.wall)),
    sunShadow: null, north: undefined, overlays: undefined, underlay: undefined, underlays: undefined, levelNotes: undefined,
    wallEdges: null,
  };
}

// ---------------------------------------------------------------------------------------------- parts list
/**
 * One row per kind of element: equal elements (same category, type and size) merged with their marks listed, then a total row.
 * items: [{ mark, category, type, size }]; words: { title, mark, category, type, size, count, total }
 */
export function partsTable(items, words) {
  const by = new Map();
  for (const it of items) {
    const k = [it.category, it.type, it.size].join('\u0001');
    if (!by.has(k)) by.set(k, { ...it, marks: [], count: 0 });
    const g = by.get(k);
    g.count++; if (it.mark && !g.marks.includes(it.mark)) g.marks.push(it.mark);
  }
  const rows = [...by.values()].sort((a, b) => a.category.localeCompare(b.category) || a.type.localeCompare(b.type, undefined, { numeric: true }) || a.size.localeCompare(b.size, undefined, { numeric: true }))
    .map((g) => [g.marks.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join(', '), g.category, g.type, g.size, String(g.count)]);
  return { title: words.title, head: [words.mark, words.category, words.type, words.size, words.count], rows, total: [words.total, '', '', '', String(items.length)] };
}
/**
 * The elements a parts list names: the chosen ones and what they host (a wall's doors and windows); parts of an assembly are not
 * listed beside it. triangles: modelTriangles' output for the loaded model; keyBase its key base.
 */
export function partItems(w, chosen, triangles, { keyBase = 0, fmt, categoryName = (c) => c.replace(/^Ifc/, '') } = {}) {
  const set = onlySet(w, chosen);
  const line = (id) => w.api.GetLine(w.mid, id, false);
  const list = (type) => { try { return ids(w.api, w.mid, type); } catch (e) { return []; } };
  const partOf = new Set();
  for (const r of [...list('IFCRELAGGREGATES'), ...list('IFCRELNESTS')]) { const l = line(r); if (set.ids.has(l.RelatingObject?.value)) for (const o of l.RelatedObjects || []) partOf.add(o.value); }
  const typeOf = new Map();
  for (const r of list('IFCRELDEFINESBYTYPE')) { const l = line(r); for (const o of l.RelatedObjects || []) if (set.ids.has(o.value)) typeOf.set(o.value, l.RelatingType?.value); }
  const byKey = new Map();
  for (const e of triangles) { if (!byKey.has(e.key)) byKey.set(e.key, []); byKey.get(e.key).push(e.tris); }
  const trisOf = (id, seen = new Set()) => {
    const out = [...(byKey.get(keyBase + id) || [])];
    for (const r of list('IFCRELAGGREGATES')) { const l = line(r); if (l.RelatingObject?.value === id) for (const o of l.RelatedObjects || []) if (!seen.has(o.value)) { seen.add(o.value); out.push(...trisOf(o.value, seen)); } }
    return out;
  };
  const items = [];
  for (const id of set.ids) {
    if (partOf.has(id)) continue;
    const l = line(id), cls = String(w.api.GetNameFromTypeCode(l.type) || '').replace(/(STANDARDCASE|ELEMENTEDCASE)$/i, '');
    if (/^IFCOPENINGELEMENT$/i.test(cls)) continue;
    const t = typeOf.has(id) ? line(typeOf.get(id)) : null;
    const tris = trisOf(id);
    let size = '';
    if (tris.length) {
      const pts = [];
      for (const T of tris) for (let i = 0; i < T.length; i += 3) pts.push([T[i], T[i + 1]]);
      const E = extents(tris.map((T) => ({ tris: T })), longSide(pts));
      size = [E.u1 - E.u0, E.n1 - E.n0, E.z1 - E.z0].map(fmt).join(' × ');
    }
    const name = String(t?.Name?.value || l.ObjectType?.value || l.Name?.value || '').trim();
    items.push({ mark: String(l.Tag?.value || '').trim(), category: categoryName(prettyClass(cls)), type: name, size });
  }
  return items;
}
const WORDS = ['Wall', 'Window', 'Door', 'Stair', 'StairFlight', 'Railing', 'Slab', 'Roof', 'Column', 'Beam', 'Member', 'Plate', 'Covering', 'Furniture', 'FurnishingElement', 'CurtainWall', 'Ramp', 'BuildingElementProxy', 'Footing', 'Pile', 'SanitaryTerminal', 'LightFixture'];
const prettyClass = (cls) => { const bare = cls.replace(/^IFC/i, ''); return 'Ifc' + (WORDS.find((x) => x.toUpperCase() === bare.toUpperCase()) || bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase()); };

/** The parts list's column words, and a category in words (else the class without "Ifc"). */
export const partsWords = (t) => ({ title: t('model.es.list'), mark: t('model.es.col.mark'), category: t('model.es.col.category'), type: t('model.es.col.type'), size: t('model.es.col.size'), count: t('model.es.col.count'), total: t('model.es.col.total') });
export const categoryWords = (t) => (cls) => {
  const known = { IfcWall: () => t('model.es.cat.wall'), IfcWindow: () => t('model.es.cat.window'), IfcDoor: () => t('model.es.cat.door'), IfcStair: () => t('model.es.cat.stair'), IfcRailing: () => t('model.es.cat.railing'), IfcSlab: () => t('model.es.cat.slab'), IfcRoof: () => t('model.es.cat.roof'), IfcColumn: () => t('model.es.cat.column'), IfcBeam: () => t('model.es.cat.beam') };
  return known[cls] ? known[cls]() : cls.replace(/^Ifc/, '');
};
/** Which view a line made here is ('front' | 'side' | 'section'), from its name, or ''. */
export const linePart = (name) => { const m = /^([ES])\d+([FS]?)$/.exec(String(name || '')); return !m ? '' : m[1] === 'S' ? 'section' : m[2] === 'F' ? 'front' : m[2] === 'S' ? 'side' : ''; };

// ---------------------------------------------------------------------------------------------- the one step
/** A stand-in for a view's drawing, the size the real one will be, so the sheet can be arranged inside the same step. */
const blank = (ref, bounds) => ({ ref, title: '', view: { bounds, lines: [], cuts: [] } });
/**
 * → op; its result has { sheet: id, record: id }. spec:
 *   chosen [GlobalId], title, number, paper, titleBlock, scale (1:n, 0 = the largest that fits), parts { plan, front, side, section, axon, parts }
 *   triangles  the loaded model's elements (modelTriangles through the ground level's matrix), keyBase
 *   units, fmt(mm), words { plan, front, side, section, axon, list … } (partsTable's)
 *   titles { front, side, section, axon }, now (for Project date: none)
 */
export function makeElementSheet(spec) {
  return op((w) => makeElementSheetIn(w, spec));
}
export function makeElementSheetIn(w, spec) {
  const want = { ...Object.fromEntries(PARTS.map((p) => [p, true])), ...(spec.parts || {}) };
  if (!PARTS.some((p) => want[p])) refuse('model.err.es.parts');
  const chosen = [...new Set((spec.chosen || []).filter((g) => g && w.productByGuid(g)))];
  if (!chosen.length) refuse('model.err.es.none');
  const set = onlySet(w, chosen), kb = spec.keyBase || 0;
  const els = (spec.triangles || []).filter((e) => set.ids.has(e.key - kb));
  if (!els.length) refuse('model.err.es.shape');
  const pts = [];
  for (const e of els) for (let i = 0; i < e.tris.length; i += 3) pts.push([e.tris[i], e.tris[i + 1]]);
  // the main direction: the longest chosen wall, else the long side of the smallest rectangle round the selection
  let u = null, long = 0;
  for (const wl of spec.walls || []) if (set.guids.has(wl.guid) && !wl.bulge) { const d = [wl.b[0] - wl.a[0], wl.b[1] - wl.a[1]], L = Math.hypot(...d); if (L > long) { long = L; u = uprightDir([d[0] / L, d[1] / L]); } }
  u ||= longSide(pts);
  const E = extents(els, u);
  // the level that holds most of the selection
  const levels = readLevels(w), storeyOf = w.storeyOf(), count = new Map();
  for (const id of set.ids) { const s = storeyOf.get(id); if (s !== undefined && s !== null) count.set(s, (count.get(s) || 0) + 1); }
  let level = null;
  for (const l of levels) if (count.get(l.id) && (!level || count.get(l.id) > count.get(level.id))) level = l;
  level ||= levels[0];
  if (!level) refuse('model.err.nolevel');

  const have = readElementSheets(w);
  let n = 1; while (have.has('es-' + n)) n++;
  const rec = { id: 'es-' + n, only: chosen, title: String(spec.title || '').slice(0, 120), down: angle(spec.down, AXON_DEFAULTS.down, 0, 90), round: angle(spec.round, AXON_DEFAULTS.round, -360, 360), parts: want.parts, axon: want.axon };
  writeRecord(w, rec.id, rec);
  const views = [], stands = { sections: [], schedules: [] };
  const stand = (ref, bounds) => { stands.sections.push(blank(ref, bounds)); views.push({ kind: 'section', ref, x: 0, y: 0, ratio: 0 }); };
  const only = { only: chosen, overall: true };

  let planKey = null, planAt = -1;
  if (want.plan) {
    const view = readPlanViews(w, 'plan').get(level.id) || null, e = effectiveView(view, readTemplates(w), level.height || 3000, 'plan');
    const id = nextViewId(w);
    const range = { cut: e.cut, top: view ? view.top : 0, bottom: 0, depth: e.depth, scale: 0, detail: e.detail || 'coarse', stairs: e.stairs, only: chosen, overall: true, axis: u };
    w.upsertPset(project(w), CALLOUTS_PSET, [[id, 'IFCTEXT', JSON.stringify({ name: String(spec.planName || rec.title || id).slice(0, 60), copy: { of: 'plan:' + level.guid, base: 'plan:' + level.guid, mode: 'own' }, range })]]);
    planKey = 'callout:' + id;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    planAt = views.length;
    stands.sections.push(blank(id, { x0, y0, x1, y1 }));
    views.push({ kind: 'section', ref: id, x: 0, y: 0, ratio: 0, ...(levelTurn(u) ? { turn: levelTurn(u) } : {}) });
  }
  const lines = viewLines(E, u);
  const levelZ = level.elevation - (levels.find((l) => l.id === spec.ground)?.elevation ?? level.elevation);   // triangles are from the ground level
  const height = [E.z0 - levelZ, E.z1 - levelZ];
  for (const [part, kind] of [['front', 'elevation'], ['side', 'elevation'], ['section', 'section']]) {
    if (!want[part]) continue;
    const L = lines[part];
    const made = placeSectionLineIn(w, { level: level.guid, a: L.a, b: L.b, look: L.look, depth: 0, kind, hidden: true, name: nextName(rec.id, part) });
    setProjectedIn(w, 'section:' + made.guid, only);
    const half = part === 'front' ? [E.u0, E.u1] : [E.n0, E.n1];
    stand(made.guid, { x0: half[0], y0: height[0], x1: half[1], y1: height[1] });
  }
  if (want.axon) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const e of axonElements(els, rec.down, rec.round)) for (let i = 0; i < e.tris.length; i += 3) { x0 = Math.min(x0, e.tris[i]); x1 = Math.max(x1, e.tris[i]); y0 = Math.min(y0, e.tris[i + 2]); y1 = Math.max(y1, e.tris[i + 2]); }
    stand('axon:' + rec.id, { x0, y0, x1, y1 });
  }
  if (want.parts) {
    const table = partsTable(partItems(w, chosen, spec.triangles, { keyBase: kb, fmt: spec.fmt, categoryName: spec.categoryName }), spec.words);
    stands.schedules.push({ ref: 'parts:' + rec.id, ...table });
    views.push({ kind: 'schedule', ref: 'parts:' + rec.id, x: 0, y: 0, ratio: 0 });
  }
  // the number: the next free A-7xx
  const taken = new Set(readSheets(w).map((s) => s.number));
  let m = 1; while (taken.has('A-7' + String(m).padStart(2, '0'))) m++;
  const sheet = { number: spec.number || 'A-7' + String(m).padStart(2, '0'), title: rec.title, paper: spec.paper || 'tabloid', titleBlock: spec.titleBlock || '', views };
  const arranged = arrangeSheet(sheet, { plans: [], rcps: [], elevations: [], sections: stands.sections, schedules: stands.schedules }, { paper: sheet.paper, units: spec.units || 'mm', small: true, ratio: spec.scale || 0, gap: 12 });
  sheet.views = arranged.views.map((v, i) => (i === planAt ? { ...v, kind: 'callout' } : v));
  const sid = writeSheet(w, sheet);
  return { id: project(w), ids: [], sheet: sid, record: rec.id, fits: arranged.fits, ratio: arranged.ratio };
}
/** A line name that is not taken: the selection sheet's number and the part ("E1-F"). */
function nextName(rec, part) {
  return (part === 'section' ? 'S' : 'E') + rec.slice(3) + (part === 'front' ? 'F' : part === 'side' ? 'S' : '');
}
