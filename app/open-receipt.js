/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-receipt.js — the opening receipt (0.14 MW.123): how the walls and openings of an opened model arrived. No DOM:
 * tools/bimcraft-test/open-receipt-test.mjs runs it in Node; open-receipt-ui.js shows it. Everything comes from what the file states
 * (its representations and relations) and from whether the viewer drew a shape; no shape matching, no guessing. Nothing is written.
 *
 *   wallReceipt(api, mid, model) → { total, ids, groups: { editable, shape, noShape }, why: { stated, noAxis, noLayers, boundary,
 *       clipped, parts }, layered, curved, own }   all lists of expressIDs; every IfcWall (and subclass) is in exactly one group
 *       editable  model-walls.js readWalls reads it (a wall the drawing tools made: its CadCraft_Wall set, a level and a placement),
 *                 which is the one rule BimCraft's tools use to edit a wall as a wall
 *       noShape   no representation, or the viewer made no geometry for it (why.parts: those made of separate parts)
 *       shape     every other wall: drawn as the shape the file holds. why.stated: the file states a centre line AND a layer thickness;
 *                 why.noAxis / noLayers: it does not; why.boundary: the body is a surface or faceted shape; why.clipped: a clipped shape
 *   openingReceipt(api, mid, model) → { total, ids, groups: { filled, empty, orphan, hostNotWall }, show: { group: [ids to select] },
 *       doors: { total, ids, groups: { inOpening, unhosted }, hostNoShape }, windows: the same }
 *       openings have no shape in the 3D view, so `show` names what stands for them: the doors and windows in them (filled), the
 *       element they cut (empty, hostNotWall), nothing (orphan)
 *   receipt(api, mid, model) → { walls, openings, doors, windows, foreign, items: [{ id, guid, name, kind, group }] }
 *       foreign: at least one wall carries no CadCraft_ property set (not written by BimCraft)
 *   receiptText(r, t, { file }) → the receipt as plain text · receiptCsv(r, t) → one line per wall, opening, door and window
 *   WALL_GROUPS, WALL_WHY, OPENING_GROUPS, FILL_GROUPS: the order they are listed in (words: rcpt.w.*, rcpt.why.*, rcpt.o.*, rcpt.f.*)
 */
import * as WebIFC from './ifc/api.js';
import { ids, val } from './ifc-util.js';
import { cadcraftIds } from './imported-docs.js';
import { ModelWriter } from './model-write.js';
import { readWalls } from './model-walls.js';

export const WALL_GROUPS = ['editable', 'shape', 'noShape'];
export const WALL_WHY = ['stated', 'noAxis', 'noLayers', 'boundary', 'clipped', 'parts'];
export const OPENING_GROUPS = ['filled', 'empty', 'orphan', 'hostNotWall'];
export const FILL_GROUPS = ['inOpening', 'unhosted'];

const SUB = {
  IFCWALL: ['IFCWALLSTANDARDCASE', 'IFCWALLELEMENTEDCASE'], IFCDOOR: ['IFCDOORSTANDARDCASE'], IFCWINDOW: ['IFCWINDOWSTANDARDCASE'],
  IFCOPENINGELEMENT: ['IFCOPENINGSTANDARDCASE'],
};
const BOUNDARY = /^(Brep|AdvancedBrep|Tessellation|SurfaceModel)$/i;

const safeIds = (api, mid, cls, inh = false) => { try { return ids(api, mid, cls, inh); } catch (e) { return []; } };
const line = (api, mid, id) => { try { return id ? api.GetLine(mid, id, false) : null; } catch (e) { return null; } };
const ref = (api, mid, h) => (h && typeof h.value === 'number' ? line(api, mid, h.value) : null);
const cname = (o) => String(o?.constructor?.name || '');

/** Every element of a class and its standard subclasses (by the engine, and by the loaded model's own class names: imported-docs.js). */
function listOf(api, mid, model, cls) {
  const out = new Set([...safeIds(api, mid, cls, true), ...safeIds(api, mid, cls), ...(SUB[cls] || []).flatMap((c) => safeIds(api, mid, c))]);
  const re = new RegExp('^' + cls.replace(/^IFC/, 'Ifc') + '(StandardCase|ElementedCase)?$', 'i');
  for (const [id, c] of model?.classOf || []) if (re.test(String(c))) out.add(id);
  return [...out].sort((a, b) => a - b);
}

/** expressIDs the viewer made triangles for. */
function drawn(model) {
  const out = new Set(), kb = model?.keyBase || 0;
  for (const b of model?.batches || []) {
    if (b.space) continue;
    const E = b.elems;
    for (let r = 0; r < E.ids.length; r++) if (!E.tn || E.tn[r] > 0) out.add(E.ids[r] - kb);
  }
  return out;
}

/** An element's shape representations: [{ ident, type, items }] (a mapped representation is followed to what it maps). */
function representations(api, mid, l) {
  const out = [], shape = ref(api, mid, l?.Representation);
  for (const h of shape?.Representations || []) {
    let r = ref(api, mid, h);
    if (!r) continue;
    const ident = String(val(r.RepresentationIdentifier) || '');
    for (let depth = 0; r && depth < 4; depth++) {
      const type = String(val(r.RepresentationType) || '');
      if (type !== 'MappedRepresentation') { out.push({ ident, type, items: r.Items || [] }); break; }
      const item = ref(api, mid, (r.Items || [])[0]), map = ref(api, mid, item?.MappingSource);
      r = ref(api, mid, map?.MappedRepresentation);
    }
  }
  return out;
}

/** Does a curve of the centre line bend? (a circle or ellipse, an arc segment, or a composite holding one) */
function bends(api, mid, c, depth = 0) {
  if (!c || depth > 4) return false;
  const n = cname(c);
  if (/^Ifc(Circle|Ellipse)$/i.test(n)) return true;
  if (/^IfcTrimmedCurve$/i.test(n)) return bends(api, mid, ref(api, mid, c.BasisCurve), depth + 1);
  if (/^IfcIndexedPolyCurve$/i.test(n)) return (c.Segments || []).some((s) => /ArcIndex/i.test(cname(s) + ' ' + String(s?.name || s?.typeName || '')));
  if (/^IfcCompositeCurve$/i.test(n)) return (c.Segments || []).some((h) => bends(api, mid, ref(api, mid, ref(api, mid, h)?.ParentCurve), depth + 1));
  return false;
}

/** element → true when it, or its type, is given material layers with a thickness. */
function layeredSet(api, mid, wanted) {
  const direct = new Set(), memo = new Map();
  const thick = (id) => {
    if (memo.has(id)) return memo.get(id);
    let m = line(api, mid, id);
    if (m?.ForLayerSet) m = ref(api, mid, m.ForLayerSet);
    const yes = (m?.MaterialLayers || []).some((h) => Number(val(ref(api, mid, h)?.LayerThickness)) > 0);
    memo.set(id, yes);
    return yes;
  };
  for (const rid of safeIds(api, mid, 'IFCRELASSOCIATESMATERIAL')) {
    const r = line(api, mid, rid), m = r?.RelatingMaterial?.value;
    if (!m || !thick(m)) continue;
    for (const h of r.RelatedObjects || []) direct.add(h.value);
  }
  const out = new Set([...wanted].filter((id) => direct.has(id)));
  for (const rid of safeIds(api, mid, 'IFCRELDEFINESBYTYPE')) {
    const r = line(api, mid, rid), ty = r?.RelatingType?.value;
    if (!direct.has(ty)) continue;
    for (const h of r.RelatedObjects || []) if (wanted.has(h.value)) out.add(h.value);
  }
  return out;
}

/** The walls BimCraft's own reader reads (model-walls.js readWalls). */
function editableWalls(api, mid, walls, own) {
  if (!walls.some((id) => own.has(id))) return new Set();   // no wall carries a CadCraft_ set: there is nothing for the reader to find
  try { return new Set(readWalls(new ModelWriter(WebIFC, api, mid)).map((w) => w.id)); } catch (e) { return new Set(); }
}

export function wallReceipt(api, mid, model, { own = cadcraftIds(api, mid) } = {}) {
  const walls = listOf(api, mid, model, 'IFCWALL'), set = new Set(walls);
  const editable = editableWalls(api, mid, walls, own), shown = drawn(model), layers = layeredSet(api, mid, set);
  const parts = new Set();
  for (const rid of safeIds(api, mid, 'IFCRELAGGREGATES')) { const r = line(api, mid, rid), p = r?.RelatingObject?.value; if (set.has(p) && (r.RelatedObjects || []).length) parts.add(p); }
  const groups = { editable: [], shape: [], noShape: [] }, why = Object.fromEntries(WALL_WHY.map((k) => [k, []])), layered = [], curved = [];
  for (const id of walls) {
    const l = line(api, mid, id), reps = representations(api, mid, l);
    const axis = reps.find((r) => /^Axis$/i.test(r.ident) && r.items.length);
    const body = reps.filter((r) => /^(Body|Facetation)?$/i.test(r.ident));
    if (layers.has(id)) layered.push(id);
    if (axis && axis.items.some((h) => bends(api, mid, ref(api, mid, h)))) curved.push(id);
    if (editable.has(id)) { groups.editable.push(id); continue; }
    if (!l?.Representation || !shown.has(id)) { groups.noShape.push(id); if (parts.has(id)) why.parts.push(id); continue; }
    groups.shape.push(id);
    if (!axis) why.noAxis.push(id);
    if (!layers.has(id)) why.noLayers.push(id);
    if (axis && layers.has(id)) why.stated.push(id);
    if (body.some((r) => BOUNDARY.test(r.type))) why.boundary.push(id);
    if (body.some((r) => /^Clipping$/i.test(r.type) || r.items.some((h) => /^IfcBoolean(Clipping)?Result$/i.test(cname(ref(api, mid, h)))))) why.clipped.push(id);
  }
  return { total: walls.length, ids: walls, groups, why, layered, curved, own: walls.filter((id) => own.has(id)) };
}

export function openingReceipt(api, mid, model) {
  const openings = listOf(api, mid, model, 'IFCOPENINGELEMENT'), isOpening = new Set(openings);
  const walls = new Set(listOf(api, mid, model, 'IFCWALL'));
  const doorIds = listOf(api, mid, model, 'IFCDOOR'), winIds = listOf(api, mid, model, 'IFCWINDOW');
  const fillable = new Set([...doorIds, ...winIds]), shown = drawn(model);
  const hostOf = new Map(), fillersOf = new Map(), openingOf = new Map();
  for (const rid of safeIds(api, mid, 'IFCRELVOIDSELEMENT')) {
    const r = line(api, mid, rid), o = r?.RelatedOpeningElement?.value, h = r?.RelatingBuildingElement?.value;
    if (isOpening.has(o) && h && line(api, mid, h)) hostOf.set(o, h);
  }
  for (const rid of safeIds(api, mid, 'IFCRELFILLSELEMENT')) {
    const r = line(api, mid, rid), o = r?.RelatingOpeningElement?.value, f = r?.RelatedBuildingElement?.value;
    if (!isOpening.has(o) || !fillable.has(f)) continue;
    if (!fillersOf.has(o)) fillersOf.set(o, []);
    fillersOf.get(o).push(f);
    openingOf.set(f, o);
  }
  const groups = { filled: [], empty: [], orphan: [], hostNotWall: [] }, show = Object.fromEntries(OPENING_GROUPS.map((k) => [k, new Set()]));
  for (const o of openings) {
    const h = hostOf.get(o);
    const key = h === undefined ? 'orphan' : !walls.has(h) ? 'hostNotWall' : fillersOf.has(o) ? 'filled' : 'empty';
    groups[key].push(o);
    if (key === 'filled') for (const f of fillersOf.get(o)) show.filled.add(f);
    else if (h !== undefined) show[key].add(h);
  }
  const fills = (list) => {
    const g = { inOpening: [], unhosted: [] }, hostNoShape = [];
    for (const id of list) {
      const o = openingOf.get(id);
      g[o === undefined ? 'unhosted' : 'inOpening'].push(id);
      const h = o === undefined ? undefined : hostOf.get(o);
      if (h !== undefined && !shown.has(h)) hostNoShape.push(id);
    }
    return { total: list.length, ids: list, groups: g, hostNoShape };
  };
  return { total: openings.length, ids: openings, groups, show: Object.fromEntries(OPENING_GROUPS.map((k) => [k, [...show[k]]])), doors: fills(doorIds), windows: fills(winIds) };
}

export function receipt(api, mid, model) {
  const own = cadcraftIds(api, mid);
  const walls = wallReceipt(api, mid, model, { own }), o = openingReceipt(api, mid, model);
  const { doors, windows, ...openings } = o;
  const items = [];
  const add = (kind, part) => {
    const groupOf = new Map();
    for (const [g, list] of Object.entries(part.groups)) for (const id of list) groupOf.set(id, g);
    for (const id of part.ids) {
      const l = line(api, mid, id);
      items.push({ id, guid: String(val(l?.GlobalId) || ''), name: String(val(l?.Name) || ''), kind, group: groupOf.get(id) });
    }
  };
  add('wall', walls); add('opening', openings); add('door', doors); add('window', windows);
  return { walls, openings, doors, windows, foreign: walls.own.length < walls.total, items };
}

/** The language key of a group: its prefix and the group's name in the keys' own spelling (noShape → no-shape). */
export const wordKey = (prefix, group) => prefix + group.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
export const groupKey = (kind, group) => wordKey({ wall: 'rcpt.w.', opening: 'rcpt.o.', door: 'rcpt.f.', window: 'rcpt.f.' }[kind], group);

export function receiptText(r, t, { file = '' } = {}) {
  const L = [t('rcpt.title') + (file ? ' — ' + file : ''), ''];
  const row = (label, n, pad = '  ') => L.push(pad + label + ': ' + n);
  row(t('rcpt.walls'), r.walls.total, '');
  for (const g of WALL_GROUPS) {
    row(t(wordKey('rcpt.w.', g)), r.walls.groups[g].length);
    for (const w of WALL_WHY) if ((w === 'parts') === (g === 'noShape') && g !== 'editable' && r.walls.why[w].length) row(t(wordKey('rcpt.why.', w)), r.walls.why[w].length, '    ');
  }
  row(t('rcpt.layered'), r.walls.layered.length);
  row(t('rcpt.curved'), r.walls.curved.length);
  L.push('');
  row(t('rcpt.openings'), r.openings.total, '');
  for (const g of OPENING_GROUPS) row(t(wordKey('rcpt.o.', g)), r.openings.groups[g].length);
  for (const [key, part] of [['rcpt.doors', r.doors], ['rcpt.windows', r.windows]]) {
    L.push('');
    row(t(key), part.total, '');
    for (const g of FILL_GROUPS) row(t(wordKey('rcpt.f.', g)), part.groups[g].length);
    if (part.hostNoShape.length) row(t('rcpt.f.host-no-shape'), part.hostNoShape.length);
  }
  L.push('', t('rcpt.note'), '');
  return L.join('\n');
}

/** A CSV cell: quoted when it must be; a text a spreadsheet would run as a formula gets a leading apostrophe (names come from the file). */
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function receiptCsv(r, t = (k) => k) {
  const rows = [['id', 'guid', 'name', 'kind', 'group'].map((k) => t('rcpt.csv.' + k))];
  for (const x of r.items) rows.push(['#' + x.id, x.guid, x.name, t('rcpt.kind.' + x.kind), t(groupKey(x.kind, x.group))]);
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
