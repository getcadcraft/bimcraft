/* SPDX-License-Identifier: Apache-2.0 */
/**
 * object-units.js — 0.13 MU.3: units per object. An element may have its own units (the Units list in Properties). They are
 * stored in the IFC with the element, as the property set CadCraft_ObjectUnits { Units }, and every length written about that
 * element uses them. No set = the drawing's units. Reading only, plus the writes that run inside another journaled change (the
 * one-step operation is model-ops.js setObjectUnits).
 *
 * THE RULE (help: plan-dimensions.md, "Units of one object")
 *   A figure about one element is written in its units.
 *   A figure about several (several picked, a schedule row of several, a total) is written in their units when they all have the
 *   same ones, else in the drawing's.
 *   A dimension is read from its two ends (endsUnits): both on one element take that element's. A door or window with no units
 *   of its own counts as part of its wall, except for its own width. An opening and the wall that holds it take the opening's;
 *   two elements take their units when both have the same; an end on no element (a free point, a grid line) gives the drawing's.
 *   A spot level takes those of the element it was put on (spotUnitsOf). A dimension placed in an elevation or a section is kept as
 *   points: view-dim-units.js finds what its ends lie on.
 *
 * A figure in units of its own carries their mark (display-units.js lenMark); the drawing's words are unchanged.
 */
import { UNITS, fmtLen, lenMark, isMetric } from './display-units.js';
import { ids, val } from './ifc-util.js';
import { applyChanges } from './own-psets-ifc.js';

export const OBJECT_UNITS_PSET = 'CadCraft_ObjectUnits', UNIT_PROP = 'Units';

// ---------------------------------------------------------------------------------------------------------------- reading
const cache = new WeakMap();   // the model's lines → { v, out }: read once until the next write
/** Every element that has units of its own: { byId: Map(express id → unit), byGuid: Map(GlobalId → unit) }. */
export function objectUnits(w) {
  const f = w.api?.file?.(w.mid) || null;
  const hit = f && cache.get(f);
  if (hit && hit.v === f.version) return hit.out;
  const out = read(w);
  if (f) cache.set(f, { v: f.version, out });
  return out;
}
function read(w) {
  const byId = new Map(), byGuid = new Map(), sets = new Map();
  for (const id of ids(w.api, w.mid, 'IFCPROPERTYSET')) {
    const set = w.api.GetLine(w.mid, id, false);
    if (val(set?.Name) !== OBJECT_UNITS_PSET) continue;
    for (const h of set.HasProperties || []) {
      const p = w.api.GetLine(w.mid, h.value, false);
      if (val(p?.Name) === UNIT_PROP && UNITS.includes(val(p.NominalValue))) sets.set(id, val(p.NominalValue));
    }
  }
  if (!sets.size) return { byId, byGuid };
  const give = (id, u) => {
    byId.set(id, u);
    const g = val(w.api.GetLine(w.mid, id, false)?.GlobalId);
    if (g) byGuid.set(String(g), u);
  };
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false), u = sets.get(r?.RelatingPropertyDefinition?.value);
    if (u) for (const h of r.RelatedObjects || []) give(h.value, u);
  }
  // the parts of an element take its units unless they have their own: a pipe run's pieces are drawn again after every change
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), u = byId.get(r?.RelatingObject?.value);
    if (u) for (const h of r.RelatedObjects || []) if (!byId.has(h.value)) give(h.value, u);
  }
  return { byId, byGuid };
}
/** Put el.ownUnits on every element of these lists that has units of its own (and take a stale one off). */
export function tagUnits(own, ...lists) {
  for (const list of lists) {
    for (const el of list || []) {
      if (!el) continue;
      const u = own.byId.get(el.id) || own.byGuid.get(el.guid);
      if (u) el.ownUnits = u; else if (el.ownUnits) delete el.ownUnits;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------- the rule
/** The one unit every entry has, else '' (some have none, or they differ: the drawing's units). */
export function commonUnits(list) {
  const first = list?.length ? list[0] || '' : '';
  return first && list.every((u) => u === first) ? first : '';
}
/** The formatter for a figure in units `u`: their mark when they are not the drawing's, else the drawing's words (`fmt`). */
export const unitFmt = (u, drawing, fmt = (mm) => fmtLen(mm, drawing)) => (u && u !== drawing ? (mm) => lenMark(mm, u) : fmt);
/**
 * For schedules and lists: (express id or ids of the elements a figure is about) → its formatter. `own` = objectUnits() (or
 * the snapshot's ownUnits), `drawing` = the drawing's unit, `fmt` = the drawing's formatter.
 */
export const lenFor = (own, drawing, fmt) => (list) => unitFmt(commonUnits([].concat(list ?? []).map((id) => own?.byId?.get?.(id) || '')), drawing, fmt);
/** The part of a row's key that keeps elements with different units on different rows ('' = the drawing's units). */
export function unitKey(own, drawing, id) {
  const u = own?.byId?.get?.(id) || '';
  return u && u !== drawing ? u : '';
}
/** An assembly's units (a portal frame, a pipe rack): its own, else its pieces' when they all have the same, else ''. */
export const assemblyUnits = (byGuid, asm) => (asm && byGuid ? byGuid.get(asm.guid) || commonUnits((asm.parts || []).map((p) => byGuid.get(p.guid) || '')) : '');
/** The drawing's unit from a schedule's column mark ('' = feet and inches, 'ft' = decimal feet, else the unit itself). */
export const unitOfMark = (mark) => (!mark ? 'ftin' : mark === 'ft' ? 'ftdec' : mark);

/** The units of a dimension whose ends sit on these two elements ({ guid, id, wall (an opening's host id), ownUnits, wallUnits (that wall's) }). */
export function endsUnits(a, b) {
  if (!a || !b) return '';
  if (a === b || (a.guid && a.guid === b.guid)) return a.ownUnits || '';   // one element's own length: a door's width is the door's
  const u = (x) => x.ownUnits || x.wallUnits || '';   // a door or window with none of its own counts as part of its wall
  if (a.wall !== undefined && a.wall !== null && a.wall === b.id) return u(a);   // an opening and the wall that holds it
  if (b.wall !== undefined && b.wall !== null && b.wall === a.id) return u(b);
  return u(a) === u(b) ? u(a) : '';
}
/** For the plan's own wall dimensions (model-plan.js wallDims): (end, end) → { units, fmt } when that stretch is written in units of its own. */
export const dimOwn = (drawing) => (a, b) => { const u = endsUnits(a, b); return u && u !== drawing ? { units: u, fmt: (mm) => lenMark(mm, u) } : null; };
/** The element a dimension end refers to (a drawn dimension's or a wall dimension's ref), or null (a free point, a grid). */
export function refElement(ref, lists, byGuid) {
  const guid = ref && (ref.wall || ref.open || ref.opening || ref.col || ref.column || ref.el);
  if (!guid) return null;
  const opening = lists?.openings?.find((o) => o.guid === guid), wall = lists?.walls?.find((x) => x.guid === guid);
  const host = opening && lists?.walls?.find((x) => x.id === opening.wall);
  return { guid, id: wall?.id, wall: opening?.wall, ownUnits: byGuid?.get(guid) || '', wallUnits: byGuid?.get(host?.guid) || '' };
}
/** The units of a dimension between two refs (endsUnits of their elements). */
export const refUnits = (a, b, lists, byGuid) => endsUnits(refElement(a, lists, byGuid), refElement(b, lists, byGuid));
/** The units a dimension record is written in: its own, else those of what its two ends are on (data = the walls, openings and ownUnits of a snapshot); '' = the drawing's. */
export const dimUnitsOf = (d, data) => d.units || (data?.ownUnits?.byGuid.size ? refUnits(d.refs[0], d.refs[1], data, data.ownUnits.byGuid) : '');
/**
 * The units a spot level is written in: its own, else those of the element it was put on (a door or window with none of its own counts
 * as part of its wall); '' = the drawing's. Every metric level reads in meters, so a metric element changes nothing in a metric drawing.
 */
export function spotUnitsOf(d, data, drawing) {
  if (d.units || !data?.ownUnits?.byGuid.size) return d.units || '';
  const e = refElement(d.ref, data, data.ownUnits.byGuid), u = e?.ownUnits || e?.wallUnits || '';
  return isMetric(u) && isMetric(drawing) ? '' : u;
}
/** Whether something a dimension record measures, or the element a spot level was put on, has units of its own (or stands in a wall that has). */
export const measuresOwn = (d, data) => !!data?.ownUnits?.byGuid.size && (d.refs || [d.ref]).some((r) => { const e = refElement(r, data, data.ownUnits.byGuid); return !!(e?.ownUnits || e?.wallUnits); });

// ---------------------------------------------------------------------------------------------------- classic Properties
/**
 * The length rows of IfcModel.properties() written with their unit (r.raw keeps the file's number, r.units is what typing is
 * read in). `unit` = the element's ('' = none); the sets of its type and nominal sizes stay in the drawing's.
 */
export function markLengthRows(p, unit, drawing) {
  for (const s of p.sets) for (const r of s.rows) {
    const n = Number(r.value);
    if (!r.len || r.raw !== undefined || r.value === '' || !Number.isFinite(n)) continue;
    const u = unit && !s.fromType && !/^Nominal/.test(r.name) ? unit : drawing;
    r.raw = r.value; r.units = u; r.value = lenMark(n * p.unitMm, u);
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------- writing
/**
 * Inside a journaled run: give these elements (by GlobalId) units of their own, or ('' / anything else) take them off so they
 * follow the drawing. An element's set is its own (never one shared with another element). → { ids: [express ids changed] }
 */
export function writeObjectUnits(w, guids, units) {
  const put = UNITS.includes(units), now = objectUnits(w).byGuid, changes = [], out = [];
  for (const guid of new Set(guids || [])) {
    if (put ? now.get(guid) === units : !now.has(guid)) continue;
    const id = w.productByGuid(guid);
    if (id === null || id === undefined) continue;
    changes.push(put ? { op: 'put', guid, set: OBJECT_UNITS_PSET, prop: UNIT_PROP, type: 'IFCLABEL', value: units }
      : { op: 'drop', guid, set: OBJECT_UNITS_PSET });
    out.push(id);
  }
  if (changes.length) applyChanges(w, changes);
  return { ids: out };
}
/**
 * Inside a journaled run: copies and parts keep the units of the element they come from. `pairs` = [[from GlobalId, to GlobalId]…];
 * `own` = the units by the source's GlobalId when they are not the model's own (a paste from the clipboard).
 */
export function carryObjectUnits(w, pairs, own = objectUnits(w).byGuid) {
  if (!own.size) return;
  const to = new Map();
  for (const [from, made] of pairs) { const u = own.get(from); if (u && made && made !== from) { if (!to.has(u)) to.set(u, []); to.get(u).push(made); } }
  for (const [u, guids] of to) writeObjectUnits(w, guids, u);
}
