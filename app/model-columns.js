/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-columns.js — columns placed on the plan (0.6 DF.16, session `bim-draw`: "walls and columns can be drawn along the
 * grids"). No DOM: bin/test-bimcraft.mjs --draw06 runs it in Node. Plan millimetres in the storey's own axes.
 *
 * A column is IfcColumn (IFC4 .COLUMN.) contained in its level, placed at its centre relative to the level, turned by its
 * angle; Body = its section (a rectangle, or IfcCircleProfileDef for a round one) extruded up by its height: to the level
 * above (+ TopOffset) or a fixed height. Concrete material, Pset_ColumnCommon (IsExternal false, LoadBearing true),
 * Qto_ColumnBaseQuantities (Length, CrossSectionArea, NetVolume), CadCraft_Column (Shape rect | round, Width, Depth, Angle,
 * TopLevel = GlobalId | '', TopOffset, Height). Follows level heights: syncColumns (res-follow.js calls it).
 *
 *   COLUMN_DEFAULTS, readColumns(w, storey?) → [{ id, guid, storey, at: [x, y], shape, width, depth, angle, topLevel,
 *   topOffset, height (fixed), h (used) }]
 *   placeColumns({ storey, points, shape, width, depth, angle, topLevel, topOffset, height }) → op (one undo step for all)
 *   changeColumn(guid, { at, shape, width, depth, angle, topLevel, topOffset, height }) → op · removeColumns(guids) → op
 *   syncColumns(w, storey) → n remade (their level's height changed)
 *   Errors: model.err.col.size (under 50 mm), model.err.col.height (under 300 mm).
 *
 * 0.12 FX.478 (suggestion #1982): a column can be a steel section (shape 'steel', section = a name of shapes/sections.js: W10X49,
 * HEB200, UC203x203x46, HSS6X6X3/8…), names its material (concrete | steel | timber), and has a base offset: baseOffset (mm from
 * its level, negative = below it, down to a footing) beside topOffset. In the file it is defined by an IfcColumnType of its size,
 * whose IfcMaterialProfileSet carries the profile and the material (struct-types.js); Pset_ColumnCommon gets Reference; a steel
 * column's body is its parametric profile (IfcIShapeProfileDef…) and its quantities add GrossWeight. CadCraft_Column gains
 * Section, Material, BaseOffset. `h` stays the height from the level to the top; the member's length is h − baseOffset.
 */
import { op } from './model-ops.js';
import { readLevels, levelAbove } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { pinGuard, pinGuardProps } from './pin-core.js';
import { round } from './model-write.js';
import { FLOOR, columnAdvice, advise } from './draw-advice.js';   // 0.10 BK.73
import { MATERIALS, memberSpec, profileDef, setTyping, setWeight, memberProfiles, profileKey } from './struct-types.js';   // 0.12 FX.478
import { groundLookup } from './res-terrain.js';
import { addGroundFollower } from './ground-followers.js';   // 0.14 MW.516: Base: On the ground
import { cleanShowOn, cleanShowAs, showOnText } from './through-show.js';   // MW.711: which other plans show a column, and how

export const COLUMN_PSET = 'CadCraft_Column';
const IN = 25.4;
export const COLUMN_DEFAULTS = { shape: 'rect', width: 12 * IN, depth: 12 * IN, angle: 0, topLevel: '', topOffset: 0, height: 3000, baseOffset: 0, onGround: false, section: '', material: 'concrete' };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export function readColumns(w, storey = null) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCOLUMN'); } catch (e) { return out; }
  const so = w.storeyOf();
  const levels = readLevels(w), types = columnTypeShows(w);
  for (const id of list) {
    const ps = w.readPset(id, COLUMN_PSET);
    if (!ps) continue;
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const line = w.api.GetLine(w.mid, id, false);
    const lp = line.ObjectPlacement?.value;
    const M = lp ? w.relMatrix(w.api.GetLine(w.mid, st, false).ObjectPlacement.value, lp) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const c = {
      id, guid: val(line.GlobalId), storey: st, at: [M[12], M[13]], shape: ps.Shape === 'round' ? 'round' : ps.Shape === 'steel' ? 'steel' : ps.Shape === 'profile' ? 'profile' : 'rect', profileId: String(ps.ProfileId || ''),
      width: Number(ps.Width) * w.unitMm, depth: Number(ps.Depth) * w.unitMm, angle: Number(ps.Angle) || 0,
      topLevel: String(ps.TopLevel || ''), topOffset: (Number(ps.TopOffset) || 0) * w.unitMm, height: (Number(ps.Height) || 0) * w.unitMm,
      baseOffset: (Number(ps.BaseOffset) || 0) * w.unitMm, section: String(ps.Section || ''), material: MATERIALS.includes(ps.Material) ? ps.Material : (ps.Shape === 'steel' ? 'steel' : 'concrete'),
      typeName: String(w.readPset(id, 'Pset_ColumnCommon')?.Reference || ''), onGround: ps.OnGround === true || ps.OnGround === 'true',
    };
    c.h = heightOf(levels, c);
    if (ps.ShowOn || ps.ShowAs) { c.showOn = cleanShowOn(ps.ShowOn); c.showAs = cleanShowAs(ps.ShowAs); }   // MW.711
    if (types.has(c.typeName)) c.typeShow = types.get(c.typeName);
    out.push(c);
  }
  return out;
}
/** The COLUMN_PSET of a column type line (a type carries its sets in HasPropertySets), or null. */
function typeSet(w, typeId) {
  for (const h of w.api.GetLine(w.mid, typeId, false).HasPropertySets || []) {
    const set = w.api.GetLine(w.mid, h.value, false);
    if (val(set?.Name) !== COLUMN_PSET) continue;
    const props = new Map();
    for (const p of set.HasProperties || []) { const l = w.api.GetLine(w.mid, p.value, false); props.set(val(l?.Name), { id: p.value, value: val(l?.NominalValue) }); }
    return { id: h.value, props };
  }
  return null;
}
/** MW.711: type name → { showOn, showAs } for the column types that carry a choice. */
function columnTypeShows(w) {
  const out = new Map();
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCOLUMNTYPE'); } catch (e) { return out; }
  for (const id of list) {
    const set = typeSet(w, id);
    if (set) out.set(String(val(w.api.GetLine(w.mid, id, false).Name) || ''), { showOn: cleanShowOn(set.props.get('ShowOn')?.value), showAs: cleanShowAs(set.props.get('ShowAs')?.value) });
  }
  return out;
}
/** MW.711: Show on levels / Drawn there as of picked columns ('' = by type). Only these two values are written: nothing is made again. */
export function setColumnShow(guids, ch) {
  return op((w) => {
    const list = readColumns(w).filter((x) => guids.includes(x.guid));
    if (!list.length) refuse('model.err.nowall');
    for (const c of list) w.upsertPset(c.id, COLUMN_PSET, showRows(ch));
    return { id: list[0].id, ids: list.map((c) => c.id) };
  });
}
const showRows = (ch) => [...(ch.showOn !== undefined ? [['ShowOn', 'IFCTEXT', showOnText(ch.showOn)]] : []), ...(ch.showAs !== undefined ? [['ShowAs', 'IFCLABEL', cleanShowAs(ch.showAs)]] : [])];
/** MW.711: the same on a column type: every column of the type that has no value of its own follows. */
export function setColumnTypeShow(typeName, ch) {
  return op((w) => {
    const typeId = ids(w.api, w.mid, 'IFCCOLUMNTYPE').find((id) => val(w.api.GetLine(w.mid, id, false).Name) === typeName);
    if (!typeId) refuse('model.err.nowall');
    const set = typeSet(w, typeId), add = [];
    for (const [name, type, v] of showRows(ch)) {
      const p = set?.props.get(name);
      if (p) { const l = w.touch(p.id); l.NominalValue = w.T(type, v); w.write(l); } else add.push([name, type, v]);
    }
    if (add.length && set) { const l = w.touch(set.id); l.HasProperties = [...(l.HasProperties || []), ...w.propLines(add)]; w.write(l); }
    else if (add.length) { const ps = w.pset(COLUMN_PSET, add); const l = w.touch(typeId); l.HasPropertySets = [...(l.HasPropertySets || []), w.H(ps)]; w.write(l); }
    return { id: typeId, ids: [typeId] };
  });
}
/** The height a column has: to its top level (+ offset), else its fixed height. */
function heightOf(levels, c) {
  const me = levels.find((l) => l.id === c.storey), top = c.topLevel ? levels.find((l) => l.guid === c.topLevel) : null;
  if (me && top && top.elevation > me.elevation) return top.elevation - me.elevation + (c.topOffset || 0);
  return c.height > 0 ? c.height : COLUMN_DEFAULTS.height;
}

/** Write a column's placement, shape, quantities and sets (a new one when c.id is null). */
function writeColumn(w, c) {
  // 0.10 BK.73: refused only under 10 mm (nothing to build); a column thinner than 50 mm or shorter than 300 mm is made, with a warning
  const spec = memberSpec(c, w);   // 0.12 FX.478: a steel section's size comes from the catalogue (struct.err.section when unknown)
  if (spec.shape === 'steel') c = { ...c, width: spec.width, depth: spec.depth, section: spec.section, material: 'steel' };
  if (spec.shape === 'profile') c = { ...c, width: spec.width, depth: spec.depth, material: spec.material };   // MW.624: the drawn profile's box
  if (!(c.width >= FLOOR) || (c.shape !== 'round' && !(c.depth >= FLOOR))) refuse('model.err.col.size');
  const levels = readLevels(w), h = heightOf(levels, c);
  // MW.516: Base: On the ground: the base is the finished ground at the column's point (the level's frame), kept as the base offset; no ground there = the last offset stays
  let base = Number.isFinite(c.baseOffset) ? c.baseOffset : 0;
  if (c.onGround) { const gz = groundLookup(w, c.storey)?.(c.at[0], c.at[1]); if (Number.isFinite(gz)) base = Math.round(gz * 100) / 100; }
  const len = h - base;   // the base may sit below (or above) the level
  if (!(h >= FLOOR) || !(len >= FLOOR)) refuse('model.err.col.height');
  advise('column', columnAdvice(c, h), c.guid ? { id: c.guid, label: 'Column' } : null);   // i18n-ignore: an IFC name
  const st = w.api.GetLine(w.mid, c.storey, false);
  let id = c.id;
  if (!id) {
    const name = c.shape === 'steel' ? spec.name : c.shape === 'round' ? 'Column, round' : 'Column';   // i18n-ignore: IFC Name (a person renames it in Properties)
    const args = [c.guid || w.guid(), w.ownerHistory(), w.L(name), null, null, w.H(w.placeAt(st.ObjectPlacement.value, c.at[0], c.at[1], 0, c.angle)), null, null];
    if (w.v4) args.push('COLUMN');
    id = w.make('IFCCOLUMN', ...args);
    w.contain(id, c.storey);
  } else {
    const line = w.api.GetLine(w.mid, id, false);
    w.movePlacement(line.ObjectPlacement.value, c.at[0], c.at[1], 0, c.angle);
  }
  const prof = () => c.shape === 'round'
    ? w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(c.width / 2)))
    : w.profile([[-c.width / 2, -c.depth / 2], [c.width / 2, -c.depth / 2], [c.width / 2, c.depth / 2], [-c.width / 2, c.depth / 2]]);
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(c.shape === 'steel' || c.shape === 'profile' ? profileDef(w, spec) : prof(), base, len)])]);
  // 0.12 FX.478: its type (an IfcColumnType of this size, with the profile and material) and its own material
  setTyping(w, id, { cls: 'IFCCOLUMNTYPE', predefined: 'COLUMN', name: spec.name, spec, material: spec.material, cardinal: 5 });
  const area = spec.area;
  w.upsertPset(id, 'Pset_ColumnCommon', [['Reference', 'IFCIDENTIFIER', spec.name], ['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]]);
  w.upsertQto(id, 'Qto_ColumnBaseQuantities', [['Length', 'length', len], ['CrossSectionArea', 'area', area], ['NetVolume', 'volume', area * len]]);
  if (spec.mass > 0) setWeight(w, id, 'Qto_ColumnBaseQuantities', spec.mass * len / 1000);
  w.upsertPset(id, COLUMN_PSET, [
    ...(c.showOn !== undefined ? [['ShowOn', 'IFCTEXT', showOnText(c.showOn)]] : []), ...(c.showAs !== undefined ? [['ShowAs', 'IFCLABEL', cleanShowAs(c.showAs)]] : []),   // MW.711
    ['Shape', 'IFCLABEL', c.shape], ...(spec.profile ? [['ProfileId', 'IFCLABEL', spec.profileId], ['ProfileKey', 'IFCTEXT', profileKey(spec.profile)]] : []), ['Width', 'IFCLENGTHMEASURE', round(w.u(c.width))], ['Depth', 'IFCLENGTHMEASURE', round(w.u(c.shape === 'round' ? c.width : c.depth))],
    ['Angle', 'IFCREAL', round(c.angle || 0, 6)], ['TopLevel', 'IFCLABEL', c.topLevel || ''], ['TopOffset', 'IFCLENGTHMEASURE', round(w.u(c.topOffset || 0))],
    ['Height', 'IFCLENGTHMEASURE', round(w.u(c.height || h))], ['UsedHeight', 'IFCLENGTHMEASURE', round(w.u(h))],
    ['BaseOffset', 'IFCLENGTHMEASURE', round(w.u(base))], ['OnGround', 'IFCBOOLEAN', !!c.onGround], ['Section', 'IFCLABEL', spec.section], ['Material', 'IFCLABEL', spec.material],
  ]);
  return id;
}

/** 0.12 FX.479: a column made again inside a writer (model-footings.js takes a column's base down to its footing). */
export function remakeColumn(w, c) { return writeColumn(w, c); }
/** MW.819: a column moved up or down by dz mm (Move in 3D with the up axis): base and top go together, so its length stays. */
export function raiseColumnIn(w, c, dz) {
  const levels = readLevels(w), me = levels.find((l) => l.id === c.storey), top = c.topLevel ? levels.find((l) => l.guid === c.topLevel) : null;
  const follows = me && top && top.elevation > me.elevation;
  return writeColumn(w, { ...c, baseOffset: c.baseOffset + dz, ...(follows ? { topOffset: (c.topOffset || 0) + dz } : { height: heightOf(levels, c) + dz }) });
}

/** A copy of a column moved by (dx, dy), inside a writer (D8.3 Copy). */
export function copyColumn(w, c, dx, dy, guid) {
  return writeColumn(w, { ...c, id: null, guid, at: [c.at[0] + dx, c.at[1] + dy] });
}

export function placeColumns(spec) {
  const s = { ...COLUMN_DEFAULTS, ...spec, points: (spec.points || []).map((p) => [p[0], p[1]]) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [];
    s.points.forEach((p, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const id = writeColumn(w, { ...s, id: null, guid: guids[i], storey: st, at: p });
      made.set(guids[i], id); out.push(id);
    });
    return { id: out[0] ?? null, ids: out, made };
  });
}

export function changeColumn(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readColumns(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.nowall');
    if (c.at || Number.isFinite(c.angle)) pinGuard(w, cur.id);   // 0.12.2 FX.716: a pinned column does not move or turn
    {   // MW.315: and keeps its heights
      const props = [];
      if (Number.isFinite(c.baseOffset) && Math.abs(c.baseOffset - cur.baseOffset) > 1e-6) props.push('baseOffset');
      if (c.topLevel !== undefined && (c.topLevel || '') !== (cur.topLevel || '')) props.push('topLevel');
      if (Number.isFinite(c.topOffset) && Math.abs(c.topOffset - cur.topOffset) > 1e-6) props.push('topOffset');
      if (Number.isFinite(c.height) && Math.abs(c.height - cur.height) > 1e-6) props.push('height');
      pinGuardProps(w, cur.id, props);
    }
    const id = writeColumn(w, { ...cur, ...c, id: cur.id });
    return { id, ids: [id] };
  });
}

export function removeColumns(guids) {
  return op((w) => {
    const list = guids.map((g) => w.byGuid(g)).filter(Boolean);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

/** Columns of a level (and those of the level below, whose top may follow it) whose height no longer matches: made again. */
export function syncColumns(w, storey) {
  let n = 0;
  let cols = [];
  try { cols = readColumns(w); } catch (e) { return 0; }
  let profiles = null;
  for (const c of cols) {
    const ps = w.readPset(c.id, COLUMN_PSET), used = Number(ps?.UsedHeight) * w.unitMm;
    let changed = false;
    if (c.shape === 'profile') {   // MW.624: the drawn profile was changed: the column follows it
      profiles = profiles || memberProfiles(w);
      const p = profiles.find((x) => x.id === c.profileId);
      changed = !!p && profileKey(p) !== String(ps?.ProfileKey || '');
    }
    if (changed || Math.abs(used - c.h) > 0.5) { writeColumn(w, c); n++; }
  }
  void storey; void levelAbove;
  return n;
}

/** MW.516: columns flagged OnGround are made again on the ground as it is now (res-terrain calls this after the ground or a pad changed). */
export function rebuildColumnsOnGround(w) {
  let n = 0;
  let cols = []; try { cols = readColumns(w); } catch (e) { return 0; }
  for (const c of cols) if (c.onGround) { writeColumn(w, c); n++; }
  return n;
}
addGroundFollower(rebuildColumnsOnGround);
