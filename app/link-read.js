/* SPDX-License-Identifier: Apache-2.0 */
/**
 * link-read.js — what one loaded linked model says about itself, for the person's assistant and scripts (0.16 MW.1295): the number and long
 * name of its rooms, the properties of one element, its doors and windows, and what bounds a room. No DOM:
 * tools/bimcraft-test/link-rooms-test.mjs runs it in Node.
 *
 * `link` is one entry of link-source.js loadedLinks(): { id, name, w (a ModelWriter over the LINKED model), m (linked millimetres → the open
 * model's) }. Nothing is changed or copied, and nothing is read until asked. Every point goes through `m`. Everything read is text from
 * another file: it is cut to TEXT_MAX characters and used as text only.
 *
 *   linkRoomsMore(link) → Map(room guid → { number (IfcSpace Name), long_name (LongName) })
 *   linkElement(link, guid) → Promise<the element's attributes, property and quantity sets, or null when the link has no such element>
 *   linkOpenings(link) → { openings: [{ guid, kind 'door' | 'window', name, width, height, at [x, y, z] | null, wall (guid) | null,
 *        storey (name) | null }], total, cut }
 *   linkBoundaries(link, roomGuid) → null (no such element) | { room: false } (not a room) | { room: true, fileHas, total, cut,
 *        elements: [{ guid, kind, class, name, outside true | false | null }] }
 */
import { ids, val, apply4 } from './ifc-util.js';
import { IfcModel } from './ifc-model.js';
import { boundaryIndex } from './space-boundaries.js';
import { trianglesMm } from './link-source.js';

export const TEXT_MAX = 400, OPENINGS_MAX = 2000, BOUNDARIES_MAX = 500, SETS_MAX = 200, ROWS_MAX = 500;
export const cutText = (s) => (typeof s === 'string' && s.length > TEXT_MAX ? s.slice(0, TEXT_MAX) : s);
const text = (v) => { const x = val(v); return x === null || x === undefined || x === '' ? null : cutText(String(x)); };

const list = (w, cls, inherited = false) => { try { return ids(w.api, w.mid, cls, inherited); } catch (e) { return []; } };
const get = (w, id) => { try { return id ? w.api.GetLine(w.mid, id, false) : null; } catch (e) { return null; } };
const both = (w, cls) => [...new Set([...list(w, cls), ...list(w, cls, true)])];
const classOf = (w, id) => IfcModel.prototype.className.call({ api: w.api, modelID: w.mid }, id);
const KINDS = { IfcWall: 'wall', IfcWallStandardCase: 'wall', IfcWallElementedCase: 'wall', IfcCurtainWall: 'curtain wall', IfcSpace: 'room', IfcDoor: 'door', IfcDoorStandardCase: 'door', IfcWindow: 'window', IfcWindowStandardCase: 'window',
  IfcSlab: 'slab', IfcSlabStandardCase: 'slab', IfcSlabElementedCase: 'slab', IfcRoof: 'roof', IfcCovering: 'covering', IfcColumn: 'column', IfcBeam: 'beam', IfcVirtualElement: 'virtual element', IfcOpeningElement: 'opening' };
export const kindOf = (cls) => KINDS[cls] || String(cls).replace(/^Ifc/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

/** Element id → the storey's name, from what each storey contains and is made of. */
function storeyNames(w) {
  const up = new Map(), storeys = new Set(list(w, 'IFCBUILDINGSTOREY'));
  for (const rid of list(w, 'IFCRELAGGREGATES')) { const r = get(w, rid); for (const h of r?.RelatedObjects || []) up.set(h.value, r.RelatingObject?.value); }
  for (const rid of list(w, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) { const r = get(w, rid); for (const h of r?.RelatedElements || []) up.set(h.value, r.RelatingStructure?.value); }
  return (id) => {
    let x = id;
    for (let n = 0; x && n < 32; n++) { if (storeys.has(x)) { const s = get(w, x); return text(s?.Name) || text(s?.LongName); } x = up.get(x); }
    return null;
  };
}

/** The express id of a product (anything with a placement of its own to have) by GlobalId, or null. */
function productId(w, guid) {
  const id = w.productByGuid(String(guid));
  const l = get(w, id);
  return l && 'ObjectPlacement' in l ? id : null;
}

export function linkRoomsMore(link) {
  const w = link.w, out = new Map();
  for (const id of list(w, 'IFCSPACE')) { const l = get(w, id); if (l) out.set(String(val(l.GlobalId)), { number: text(l.Name), long_name: text(l.LongName) }); }
  return out;
}

export async function linkElement(link, guid) {
  const w = link.w, id = productId(w, guid);
  if (id === null) return null;
  const self = { api: w.api, modelID: w.mid, className: IfcModel.prototype.className };
  const p = await IfcModel.prototype.properties.call(self, id);
  let cut = p.sets.length > SETS_MAX;
  const sets = p.sets.slice(0, SETS_MAX).map((s) => {
    if (s.rows.length > ROWS_MAX) cut = true;
    return { name: cutText(s.name), fromType: s.fromType, properties: s.rows.slice(0, ROWS_MAX).map((r) => ({ name: cutText(r.name), value: cutText(r.value) })) };
  });
  return { kind: kindOf(p.cls), guid: p.guid, class: p.cls, name: cutText(p.name), objectType: cutText(p.objectType), tag: cutText(p.tag), description: cutText(p.description), typeName: cutText(p.typeName), storey: storeyNames(w)(id), sets, ...(cut ? { cut: true } : {}) };
}

/** The middle of a shape's plan box and its lowest point, in the linked model's millimetres, or null. */
function footOf(w, id) {
  let P = null;
  try { P = trianglesMm(w, id).positions; } catch (e) { return null; }
  if (!P || P.length < 9) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) {
    for (let j = 0; j < 3; j++) lo[j] = Math.min(lo[j], P[i + j]);
    for (let j = 0; j < 2; j++) hi[j] = Math.max(hi[j], P[i + j]);
  }
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]];
}
/** A door or window with no shape to measure: the middle of its width along its own X axis, from its placement. */
function placedAt(w, line, width) {
  const lp = line.ObjectPlacement?.value;
  if (!lp) return null;
  try {
    const M = w.api.GetWorldTransformMatrix(w.mid, lp), k = w.unitMm, X = Math.hypot(M[0], M[1]) || 1, half = (width || 0) / 2;
    return [M[12] * k + M[0] / X * half, M[13] * k + M[1] / X * half, M[14] * k];
  } catch (e) { return null; }
}

export function linkOpenings(link) {
  const w = link.w, k = w.unitMm, storey = storeyNames(w);
  const fills = new Map(), voids = new Map();
  for (const rid of list(w, 'IFCRELFILLSELEMENT')) { const r = get(w, rid); if (r) fills.set(r.RelatedBuildingElement?.value, r.RelatingOpeningElement?.value); }
  for (const rid of list(w, 'IFCRELVOIDSELEMENT')) { const r = get(w, rid); if (r) voids.set(r.RelatedOpeningElement?.value, r.RelatingBuildingElement?.value); }
  const all = [...both(w, 'IFCDOOR').map((id) => ['door', id]), ...both(w, 'IFCWINDOW').map((id) => ['window', id])];
  const size = (v) => { const n = Number(val(v)); return n > 0 ? Math.round(n * k * 10) / 10 : null; };
  const openings = [];
  for (const [kind, id] of all.slice(0, OPENINGS_MAX)) {
    const line = get(w, id);
    if (!line) continue;
    const width = size(line.OverallWidth), opening = fills.get(id), host = voids.get(opening);
    // the hole in the wall is the surest middle (a drawn door leaf stands open to one side); then the placement; then the shape itself
    const p = (opening && footOf(w, opening)) || placedAt(w, line, width) || footOf(w, id);
    const q = p && apply4(link.m, p[0], p[1], p[2]);
    openings.push({ guid: String(val(line.GlobalId) || ''), kind, name: text(line.Name), width, height: size(line.OverallHeight), at: q ? [q[0], q[1], q[2]].map((n) => Math.round(n * 10) / 10) : null,
      wall: host ? text(get(w, host)?.GlobalId) : null, storey: storey(id) || (host ? storey(host) : null) });
  }
  return { openings, total: all.length, cut: all.length > OPENINGS_MAX };
}

export function linkBoundaries(link, roomGuid) {
  const w = link.w, id = productId(w, roomGuid);
  if (id === null) return null;
  if (classOf(w, id) !== 'IfcSpace') return { room: false };
  const index = boundaryIndex(w), seen = new Map();
  // second-level boundaries give two or more per element (one per face or piece): each element is reported once
  for (const rid of index.get(id) || []) {
    const r = get(w, rid), el = r?.RelatedBuildingElement?.value;
    if (!el) continue;
    const io = String(val(r.InternalOrExternalBoundary) || '').toUpperCase();
    const outside = io.startsWith('EXTERNAL') ? true : io === 'INTERNAL' ? false : null;
    const had = seen.get(el);
    if (had === undefined) seen.set(el, outside);
    else if (outside === true || had === null) seen.set(el, outside);
  }
  const elements = [];
  for (const [el, outside] of [...seen].slice(0, BOUNDARIES_MAX)) {
    const l = get(w, el);
    if (!l) continue;
    const cls = classOf(w, el);
    elements.push({ guid: String(val(l.GlobalId) || ''), kind: kindOf(cls), class: cls, name: text(l.Name), outside });
  }
  return { room: true, fileHas: index.size > 0, total: seen.size, cut: seen.size > BOUNDARIES_MAX, elements };
}
