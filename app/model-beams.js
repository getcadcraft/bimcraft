/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-beams.js — beams drawn on the plan (0.12 FX.478, suggestion #1982: "there is no way to draw a beam, in concrete or
 * in steel"). No DOM: bin/test-bimcraft.mjs --structure runs it in Node. Plan millimetres in the storey's own axes.
 *
 * A beam is IfcBeam (IFC4 .BEAM.) contained in its level, placed at its start, its local X along the beam. Body = its
 * cross-section (a rectangle, or a steel section's parametric profile: struct-types.js) extruded along the beam; the top of the
 * section is at the beam's top height: the level above (+ TopOffset) or a fixed height above its own level. Axis = the line along
 * the top centre. Defined by an IfcBeamType of its size whose IfcMaterialProfileSet carries the profile and material (cardinal
 * point 8, top centre); Pset_BeamCommon (Reference, Span, Slope 0, IsExternal false, LoadBearing true); Qto_BeamBaseQuantities
 * (Length, CrossSectionArea, NetVolume, GrossWeight for steel); CadCraft_Beam (Shape rect | steel, Width, Depth, Section,
 * Material, AX, AY, BX, BY, TopLevel = GlobalId | '', TopOffset, Height (the fixed top), UsedTop).
 *
 *   BEAM_DEFAULTS, readBeams(w, storey?) → [{ id, guid, storey, a, b, len, shape, width, depth, section, material, topLevel,
 *     topOffset, height, top (used, from the level), typeName }]
 *   placeBeams({ storey, segs: [{ a, b }], shape, width, depth, section, material, topLevel, topOffset, height }) → op (one undo step)
 *   changeBeam(guid, { a, b, shape, width, depth, section, material, topLevel, topOffset, height }) → op · removeBeams(guids) → op
 *   syncBeams(w) → n remade (the level their top follows moved)
 *   Errors: struct.err.beam.short (under 100 mm long), struct.err.beam.size (a side under 10 mm), struct.err.section.
 */
import { op } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { MATERIALS, memberSpec, profileDef, setTyping, setWeight } from './struct-types.js';

export const BEAM_PSET = 'CadCraft_Beam';
export const BEAM_DEFAULTS = { shape: 'rect', width: 300, depth: 500, section: 'W12X26', material: 'concrete', topLevel: '', topOffset: 0, height: 3000 };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

/** The beam's top above its own level: the level above (+ offset), else its fixed height. */
function topOf(levels, b) {
  const me = levels.find((l) => l.id === b.storey), top = b.topLevel ? levels.find((l) => l.guid === b.topLevel) : null;
  if (me && top && top.elevation > me.elevation) return top.elevation - me.elevation + (b.topOffset || 0);
  return (Number.isFinite(b.height) ? b.height : BEAM_DEFAULTS.height) + (b.topLevel ? 0 : (b.topOffset || 0));
}

export function readBeams(w, storey = null) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCBEAM'); } catch (e) { return out; }
  const so = w.storeyOf(), levels = readLevels(w);
  for (const id of list) {
    const ps = w.readPset(id, BEAM_PSET);
    if (!ps) continue;
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const U = (k) => (Number(ps[k]) || 0) * w.unitMm;
    const b = {
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, a: [U('AX'), U('AY')], b: [U('BX'), U('BY')],
      shape: ps.Shape === 'steel' ? 'steel' : 'rect', width: U('Width'), depth: U('Depth'), section: String(ps.Section || ''),
      material: MATERIALS.includes(ps.Material) ? ps.Material : 'concrete', topLevel: String(ps.TopLevel || ''), topOffset: U('TopOffset'), height: U('Height'),
      typeName: String(w.readPset(id, 'Pset_BeamCommon')?.Reference || ''),
    };
    b.len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    b.top = topOf(levels, b);
    out.push(b);
  }
  return out;
}

function writeBeam(w, b) {
  const spec = memberSpec(b, w);
  if (!(spec.width >= 10) || !(spec.depth >= 10)) refuse('struct.err.beam.size');
  const len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
  if (!(len >= 100)) refuse('struct.err.beam.short');
  const top = topOf(readLevels(w), b);
  const ang = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180 / Math.PI;
  const st = w.api.GetLine(w.mid, b.storey, false);
  let id = b.id;
  if (!id) {
    const args = [b.guid || w.guid(), w.ownerHistory(), w.L('Beam'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, b.a[0], b.a[1], 0, ang)), null, null];   // i18n-ignore: IFC Name (a person renames it in Properties)
    if (w.v4) args.push('BEAM');
    id = w.make('IFCBEAM', ...args);
    w.contain(id, b.storey);
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, b.a[0], b.a[1], 0, ang);
  }
  // the section stands in a frame whose Z runs along the beam: the profile's X is across it, its Y is up
  const frame = w.axisFrame([0, 0, top - spec.depth / 2], [1, 0, 0], [0, 1, 0]);
  w.setShape(id, [
    w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(profileDef(w, spec), frame, len)]),
    w.rep('axis', 'Axis', 'Curve3D', [w.polyline3([[0, 0, top], [len, 0, top]])]),
  ]);
  setTyping(w, id, { cls: 'IFCBEAMTYPE', predefined: 'BEAM', name: spec.name, spec, material: spec.material, cardinal: 8 });
  w.upsertPset(id, 'Pset_BeamCommon', [['Reference', 'IFCIDENTIFIER', spec.name], ['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(len))], ['Slope', 'IFCPLANEANGLEMEASURE', 0],
    ['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]]);
  w.upsertQto(id, 'Qto_BeamBaseQuantities', [['Length', 'length', len], ['CrossSectionArea', 'area', spec.area], ['NetVolume', 'volume', spec.area * len]]);
  if (spec.mass > 0) setWeight(w, id, 'Qto_BeamBaseQuantities', spec.mass * len / 1000);
  const U = (mm) => round(w.u(mm));
  w.upsertPset(id, BEAM_PSET, [
    ['Shape', 'IFCLABEL', spec.shape], ['Width', 'IFCLENGTHMEASURE', U(spec.width)], ['Depth', 'IFCLENGTHMEASURE', U(spec.depth)], ['Section', 'IFCLABEL', spec.section], ['Material', 'IFCLABEL', spec.material],
    ['AX', 'IFCLENGTHMEASURE', U(b.a[0])], ['AY', 'IFCLENGTHMEASURE', U(b.a[1])], ['BX', 'IFCLENGTHMEASURE', U(b.b[0])], ['BY', 'IFCLENGTHMEASURE', U(b.b[1])],
    ['TopLevel', 'IFCLABEL', b.topLevel || ''], ['TopOffset', 'IFCLENGTHMEASURE', U(b.topOffset || 0)], ['Height', 'IFCLENGTHMEASURE', U(Number.isFinite(b.height) ? b.height : top)], ['UsedTop', 'IFCLENGTHMEASURE', U(top)],
  ]);
  return id;
}

export function placeBeams(spec) {
  const s = { ...BEAM_DEFAULTS, ...spec, segs: (spec.segs || []).map((g) => ({ a: [g.a[0], g.a[1]], b: [g.b[0], g.b[1]] })) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [];
    s.segs.forEach((g, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const id = writeBeam(w, { ...s, id: null, guid: guids[i], storey: st, a: g.a, b: g.b });
      made.set(guids[i], id); out.push(id);
    });
    return { id: out[0] ?? null, ids: out, made };
  });
}

export function changeBeam(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readBeams(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    const id = writeBeam(w, { ...cur, ...c, id: cur.id });
    return { id, ids: [id] };
  });
}

export function removeBeams(guids) {
  return op((w) => {
    const list = readBeams(w).filter((x) => guids.includes(x.guid)).map((x) => x.id);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

/** Beams whose top follows a level that moved: made again. */
export function syncBeams(w) {
  let n = 0, beams = [];
  try { beams = readBeams(w); } catch (e) { return 0; }
  for (const b of beams) {
    const used = Number(w.readPset(b.id, BEAM_PSET)?.UsedTop) * w.unitMm;
    if (Math.abs(used - b.top) > 0.5) { writeBeam(w, b); n++; }
  }
  return n;
}
