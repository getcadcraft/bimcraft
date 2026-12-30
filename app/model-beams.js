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
 * MW.271, beams cut back at columns (beam-cuts.js): the project switch and gap are CadCraft_BeamCuts (Cut, Gap) on the project
 * (written in new buildings; absent = off); CadCraft_Beam CutA / CutB ('on' | 'off') overrides it at one end, CutPieces
 * ("from:length;…", file units) is written while the body is cut. AX…BY and the Axis line stay center to center; the Body and
 * Qto_BeamBaseQuantities (Length, NetVolume, GrossWeight) are the cut ones.
 *   readBeams adds cutA, cutB, pieces [[from, length]] mm, netLen · readBeamCuts(w) → { cut, gap } · setBeamCuts({ cut, gap }) → op ·
 *   syncBeamCuts(w) → n remade (model-ops.js op() runs it after every change) · columnsAt(w, beam) → the columns it can be cut by
 *   Errors: struct.err.beam.short (under 100 mm long), struct.err.beam.size (a side under 10 mm), struct.err.section.
 */
import { op } from './model-ops.js';
import { pinGuardProps } from './pin-core.js';   // MW.315
import { readLevels } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { MATERIALS, memberSpec, profileDef, setTyping, setWeight, sectionRecord, sectionLoops, memberProfiles, profileKey } from './struct-types.js';
import { readColumns } from './model-columns.js';
import { beamPieces } from './beam-cuts.js';
import { cleanBlockouts, blockoutBoxes, removedVolume, blockoutsText, blockoutsFromText, columnClear } from './beam-blockouts.js';   // MW.1227
import { arcOf, arcLength, arcPoints, BULGE_MAX } from './model-arcs.js';   // MW.419: curved beams reuse the wall arc maths (read only)

export const BEAM_PSET = 'CadCraft_Beam';
/** MW.1794: a beam system (beam-system.js) is an assembly; its beams are its parts (not contained in the level) and carry this set. */
export const SYSTEM_PSET = 'CadCraft_BeamSystem';
export const MEMBER_PSET = 'CadCraft_BeamSystemMember';
/** MW.1794: assembly part -> the level its assembly stands in. */
function partStoreys(w, so) {
  const m = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), st = so.get(r.RelatingObject?.value);
    if (st !== undefined) for (const h of r.RelatedObjects || []) m.set(h.value, st);
  }
  return m;
}
/** MW.1227: box openings through a straight level beam (beam-blockouts.js): CadCraft_Beam.Blockouts, and in the file one
 *  IfcOpeningElement each, voiding the beam, marked CadCraft_BeamBlockout; dropProduct (model-write.js) takes them with their beam.
 *  Qto NetVolume and GrossWeight leave out what they cut. Errors: struct.err.beam.blockout.{curved,sloped,many,size,ends,outside}. */
export const BLOCKOUT_PSET = 'CadCraft_BeamBlockout';
export const BEAM_DEFAULTS = { shape: 'rect', width: 300, depth: 500, section: 'W12X26', material: 'concrete', topLevel: '', topOffset: 0, height: 3000 };
/** MW.419: a beam along an arc in plan carries CadCraft_Beam.Bulge (tan(θ/4), + anticlockwise a → b, as a curved wall); 0 or absent = straight.
 *  The body is the section swept along the arc in short straight pieces (chord error under 0.5 mm, at most 4° apart, upright). Length, Span and
 *  volume are along the centre arc; column cuts are not made on a curved beam. Errors: struct.err.beam.arc (turns more than 270°),
 *  struct.err.beam.radius (radius under half the section width). */
export const beamArcPoints = (a, b, bulge) => { const k = arcOf(a, b, bulge); if (!k) return [a, b]; const step = Math.min(4 * Math.PI / 180, 2 * Math.acos(Math.max(0, 1 - 0.5 / k.R))); return [a, ...arcPoints(a, b, bulge, Math.max(step, 1e-4)), b]; };
/** MW.1083: a beam with one end higher than the other carries CadCraft_Beam.EndRise (mm, + = end B higher; 0 or absent = level). The
 *  body is ONE extrusion of the section from the top at A to the top at B, square to the beam (ends are square cuts, not plumb). top
 *  stays the top at A; topB = top + endRise; trueLen = the length along the slope (Length, volume, weight use it; Span stays the plan
 *  length; Pset_BeamCommon.Slope is the angle in the file's angle unit). Errors: struct.err.beam.slope (over 45 degrees),
 *  struct.err.beam.slopearc (a rise on a curved beam). No column cut-backs on a sloped beam. An older build reads the beam level. */
export const BEAM_SLOPE_MAX = 45;
export const beamTrueLen = (len, rise) => Math.hypot(len, rise || 0);
const angleK = (w) => {
  if (w._angleK !== undefined) return w._angleK;
  let k = 1;
  try { for (const id of ids(w.api, w.mid, 'IFCCONVERSIONBASEDUNIT')) { const u = w.api.GetLine(w.mid, id, false); if (String(val(u.UnitType)) === 'PLANEANGLEUNIT' && /deg/i.test(String(val(u.Name)))) k = 180 / Math.PI; } } catch (e) { /* radians */ }
  return (w._angleK = k);
};
export const CUTS_PSET = 'CadCraft_BeamCuts';
const END = (v) => (v === 'on' || v === 'off' ? v : '');
const isTrue = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v ?? ''));
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export function readBeamCuts(w) {
  const p = projectId(w), ps = p ? w.readPset(p, CUTS_PSET) : null;
  return { cut: !!ps && isTrue(ps.Cut), gap: ps ? Math.max(0, (Number(ps.Gap) || 0) * w.unitMm) : 0 };
}
export function setBeamCuts(ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readBeamCuts(w), next = { ...cur, ...c };
    if (!(next.gap >= 0 && next.gap <= 1000)) refuse('struct.err.beam.gap');
    w.upsertPset(projectId(w), CUTS_PSET, [['Cut', 'IFCBOOLEAN', !!next.cut], ['Gap', 'IFCLENGTHMEASURE', round(w.u(next.gap))]]);
    return { id: null, ids: [] };   // op() remakes the beams (syncBeamCuts)
  });
}
/** The columns whose height overlaps the beam's depth, as beam-cuts.js takes them (a steel one by its section's width and depth). */
export function columnsAt(w, beam, columns = readColumns(w), levels = readLevels(w)) {
  const elev = (id) => levels.find((l) => l.id === id)?.elevation ?? 0;
  const top = elev(beam.storey) + beam.top;
  let depth = beam.depth;
  try { depth = memberSpec(beam, w).depth; } catch (e) { /* the stored depth */ }
  return columns.filter((c) => elev(c.storey) + (c.baseOffset || 0) < top - 1 && elev(c.storey) + c.h > top - depth + 1).map((c) => {
    const sec = c.shape === 'steel' ? sectionRecord(c.section) : null;
    return { guid: c.guid, at: c.at, angle: c.angle, shape: c.shape === 'round' ? 'round' : 'rect', width: sec?.b || sec?.bf || sec?.D || c.width, depth: sec?.h || sec?.d || sec?.D || c.depth };
  });
}
const depthOf = (w, b) => { try { return memberSpec(b, w).depth; } catch (e) { return b.depth; } };
/** MW.1227: the section as blockouts take it. */
export const sectionOf = (spec) => ({ width: spec.width, depth: spec.depth, loops: sectionLoops(spec) });
/** MW.1227: mm³ the beam's blockouts take out of its stretches (0 when it has none). */
export function blockoutVolume(w, b) {
  if (!b.blockouts?.length) return 0;
  try { return removedVolume(b, b.blockouts, sectionOf(memberSpec(b, w)), b.pieces); } catch (e) { return 0; }
}
const piecesFor = (w, b, top, cuts, columns, levels) => beamPieces(b.a, b.b, columnsAt(w, { ...b, top }, columns, levels).filter((c) => !b.blockouts?.length || !columnClear(b.a, b.b, c, b.blockouts, depthOf(w, b))), { cut: cuts.cut, gap: cuts.gap, cutA: END(b.cutA), cutB: END(b.cutB) });
const isCut = (pieces, len) => !(pieces.length === 1 && pieces[0][0] < 0.5 && Math.abs(pieces[0][1] - len) < 0.5);
const piecesText = (w, pieces, len) => (isCut(pieces, len) ? pieces.map(([f, l]) => round(w.u(f)) + ':' + round(w.u(l))).join(';') : '');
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
  let parts = null;
  for (const id of list) {
    const ps = w.readPset(id, BEAM_PSET);
    if (!ps) continue;
    let st = so.get(id);
    if (st === undefined && w.readPset(id, MEMBER_PSET)) st = (parts ||= partStoreys(w, so)).get(id);   // MW.1794
    if (storey !== null && st !== storey) continue;
    const U = (k) => (Number(ps[k]) || 0) * w.unitMm;
    const b = {
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, a: [U('AX'), U('AY')], b: [U('BX'), U('BY')],
      shape: ps.Shape === 'steel' ? 'steel' : ps.Shape === 'profile' ? 'profile' : 'rect', profileId: String(ps.ProfileId || ''), width: U('Width'), depth: U('Depth'), section: String(ps.Section || ''),
      material: MATERIALS.includes(ps.Material) ? ps.Material : 'concrete', topLevel: String(ps.TopLevel || ''), topOffset: U('TopOffset'), height: U('Height'),
      typeName: String(w.readPset(id, 'Pset_BeamCommon')?.Reference || ''),
      cutA: END(ps.CutA), cutB: END(ps.CutB), bulge: Number(ps.Bulge) || 0,
      blockouts: blockoutsFromText(ps.Blockouts, w.unitMm),   // MW.1227
      systemPart: !!w.readPset(id, MEMBER_PSET),   // MW.1794
    };
    b.chord = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]);
    b.len = arcLength(b.a, b.b, b.bulge);
    const cut = String(ps.CutPieces || '').split(';').map((p) => p.split(':').map((v) => Number(v) * w.unitMm)).filter((p) => p.length === 2 && p.every(Number.isFinite));
    b.pieces = cut.length ? cut : [[0, b.len]];
    b.netLen = b.pieces.reduce((s, p) => s + p[1], 0);
    b.top = topOf(levels, b);
    b.endRise = U('EndRise');   // MW.1083
    b.topB = b.top + b.endRise;
    b.trueLen = beamTrueLen(b.len, b.endRise);
    if (b.endRise) { b.pieces = [[0, b.len]]; b.netLen = b.trueLen; }
    out.push(b);
  }
  return out;
}

function writeBeam(w, b) {
  const spec = memberSpec(b, w);
  if (!(spec.width >= 10) || !(spec.depth >= 10)) refuse('struct.err.beam.size');
  const bulge = Number(b.bulge) || 0;
  if (!Number.isFinite(bulge) || Math.abs(bulge) > BULGE_MAX + 1e-9) refuse('struct.err.beam.arc');
  const arc = arcOf(b.a, b.b, bulge);
  const len = arcLength(b.a, b.b, bulge);
  if (!(len >= 100)) refuse('struct.err.beam.short');
  if (arc && arc.R < spec.width / 2) refuse('struct.err.beam.radius');
  const rise = Number(b.endRise) || 0;
  if (!Number.isFinite(rise)) refuse('struct.err.beam.slope');
  if (rise && arc) refuse('struct.err.beam.slopearc');
  if (rise && Math.abs(Math.atan2(rise, len)) * 180 / Math.PI > BEAM_SLOPE_MAX + 1e-9) refuse('struct.err.beam.slope');
  const tlen = beamTrueLen(len, rise);
  const top = topOf(readLevels(w), b);
  const holes = cleanBlockouts(b.blockouts, { len, bulge, endRise: rise }, sectionOf(spec), []);   // MW.1227: curved, sloped, too many
  const ang = Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]) * 180 / Math.PI;
  const st = w.api.GetLine(w.mid, b.storey, false);
  let id = b.id;
  if (!id) {
    const args = [b.guid || w.guid(), w.ownerHistory(), w.L('Beam'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, b.a[0], b.a[1], 0, ang)), null, null];   // i18n-ignore: IFC Name (a person renames it in Properties)
    if (w.v4) args.push('BEAM');
    id = w.make('IFCBEAM', ...args);
    if (!b.part) w.contain(id, b.storey);   // MW.1794: a beam system's beam is a part of its assembly instead
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, b.a[0], b.a[1], 0, ang);
  }
  // the section stands in a frame whose Z runs along the beam: the profile's X is across it, its Y is up
  const pieces = arc || rise ? [[0, len]] : piecesFor(w, b, top, readBeamCuts(w), readColumns(w), readLevels(w));   // MW.271: the solid stops at column faces
  const net = rise ? tlen : pieces.reduce((s, p) => s + p[1], 0);
  const c0 = Math.cos(ang * Math.PI / 180), s0 = Math.sin(ang * Math.PI / 180);
  const loc = (p) => { const dx = p[0] - b.a[0], dy = p[1] - b.a[1]; return [dx * c0 + dy * s0, -dx * s0 + dy * c0]; };   // into the beam's own axes
  const way = arc ? beamArcPoints(b.a, b.b, bulge).map(loc) : [[0, 0], [len, 0]];
  const prof = profileDef(w, spec);
  const body = arc
    ? way.slice(1).map((q, i) => { const p = way[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return w.extrudeAt(prof, w.axisFrame([p[0], p[1], top - spec.depth / 2], [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0], [-(q[1] - p[1]) / l, (q[0] - p[0]) / l, 0]), l); })
    : rise ? [w.extrudeAt(profileDef(w, spec), w.axisFrame([tlen === 0 ? 0 : (rise / tlen) * spec.depth / 2, 0, top - (len / tlen) * spec.depth / 2], [len / tlen, 0, rise / tlen], [0, 1, 0]), tlen)]
    : pieces.map(([from, l]) => w.extrudeAt(profileDef(w, spec), w.axisFrame([from, 0, top - spec.depth / 2], [1, 0, 0], [0, 1, 0]), l));
  w.setShape(id, [
    w.rep('body', 'Body', 'SweptSolid', body),
    w.rep('axis', 'Axis', 'Curve3D', [w.polyline3(way.map((p, i) => [p[0], p[1], top + (rise && i ? rise : 0)]))]),
  ]);
  writeBlockouts(w, id, !!b.id, { len, bulge, endRise: rise }, holes, spec, top);   // MW.1227
  if (b.id) followKeptOpenings(w, id, top);
  setTyping(w, id, { cls: 'IFCBEAMTYPE', predefined: 'BEAM', name: spec.name, spec, material: spec.material, cardinal: 8 });
  w.upsertPset(id, 'Pset_BeamCommon', [['Reference', 'IFCIDENTIFIER', spec.name], ['Span', 'IFCPOSITIVELENGTHMEASURE', round(w.u(len))], ['Slope', 'IFCPLANEANGLEMEASURE', rise ? round(Math.atan2(rise, len) * angleK(w), 9) : 0],
    ['IsExternal', 'IFCBOOLEAN', false], ['LoadBearing', 'IFCBOOLEAN', true]]);
  const vol = spec.area * net - (holes.length ? removedVolume({ len, bulge, endRise: rise }, holes, sectionOf(spec), pieces) : 0);   // MW.1227: what the blockouts take out
  w.upsertQto(id, 'Qto_BeamBaseQuantities', [['Length', 'length', net], ['CrossSectionArea', 'area', spec.area], ['NetVolume', 'volume', vol]]);
  if (spec.mass > 0) setWeight(w, id, 'Qto_BeamBaseQuantities', spec.mass * (holes.length ? vol / spec.area : net) / 1000);
  const U = (mm) => round(w.u(mm));
  w.upsertPset(id, BEAM_PSET, [
    ['Shape', 'IFCLABEL', spec.shape], ...(spec.profile ? [['ProfileId', 'IFCLABEL', spec.profileId], ['ProfileKey', 'IFCTEXT', profileKey(spec.profile)]] : []), ['Width', 'IFCLENGTHMEASURE', U(spec.width)], ['Depth', 'IFCLENGTHMEASURE', U(spec.depth)], ['Section', 'IFCLABEL', spec.section], ['Material', 'IFCLABEL', spec.material],
    ...(rise || w.readPset(id, BEAM_PSET)?.EndRise ? [['EndRise', 'IFCLENGTHMEASURE', U(rise)]] : []),
    ...(bulge || w.readPset(id, BEAM_PSET)?.Bulge ? [['Bulge', 'IFCREAL', round(bulge, 9)]] : []),
    ['AX', 'IFCLENGTHMEASURE', U(b.a[0])], ['AY', 'IFCLENGTHMEASURE', U(b.a[1])], ['BX', 'IFCLENGTHMEASURE', U(b.b[0])], ['BY', 'IFCLENGTHMEASURE', U(b.b[1])],
    ...(END(b.cutA) || w.readPset(id, BEAM_PSET)?.CutA ? [['CutA', 'IFCLABEL', END(b.cutA)]] : []), ...(END(b.cutB) || w.readPset(id, BEAM_PSET)?.CutB ? [['CutB', 'IFCLABEL', END(b.cutB)]] : []),
    ...(isCut(pieces, len) || w.readPset(id, BEAM_PSET)?.CutPieces ? [['CutPieces', 'IFCTEXT', piecesText(w, pieces, len)]] : []),
    ...(holes.length || w.readPset(id, BEAM_PSET)?.Blockouts ? [['Blockouts', 'IFCTEXT', blockoutsText(holes, U)]] : []),   // MW.1227
    ['TopLevel', 'IFCLABEL', b.topLevel || ''], ['TopOffset', 'IFCLENGTHMEASURE', U(b.topOffset || 0)], ['Height', 'IFCLENGTHMEASURE', U(Number.isFinite(b.height) ? b.height : top)], ['UsedTop', 'IFCLENGTHMEASURE', U(top)],
  ]);
  return id;
}

/** MW.1227: the beam's opening elements made again from its list (the old ones go first, with their placements and shapes). */
function writeBlockouts(w, id, existed, beam, holes, spec, top) {
  if (existed) {
    const old = (w.hostIndex().voids.get(id) || []).filter((o) => w.readPset(o, BLOCKOUT_PSET));
    if (old.length) w.dropProduct(old);
  }
  if (!holes.length) return;
  const host = w.api.GetLine(w.mid, id, false).ObjectPlacement.value, U = (mm) => round(w.u(mm));
  blockoutBoxes(beam, holes, sectionOf(spec)).forEach((box, i) => {
    if (!box) return;
    const lp = w.make('IFCLOCALPLACEMENT', w.H(host), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
    const oid = w.make('IFCOPENINGELEMENT', w.guid(), w.ownerHistory(), w.L('Blockout'), null, null, w.H(lp), null, null, ...(w.v4 ? ['OPENING'] : []));   // i18n-ignore: IFC Name
    const prof = w.profile([[box.x[0], box.y[0]], [box.x[1], box.y[0]], [box.x[1], box.y[1]], [box.x[0], box.y[1]]]);
    w.setShape(oid, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(prof, top + box.z[0], box.z[1] - box.z[0])])]);
    w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(id), w.H(oid));
    w.upsertPset(oid, BLOCKOUT_PSET, [['Index', 'IFCINTEGER', i], ['Width', 'IFCLENGTHMEASURE', U(holes[i].width)]]);
  });
}

/** Holes an imported beam kept when it was made editable (member-adopt.js): they move up and down with its top. */
export const KEPT_OPENING_PSET = 'CadCraft_KeptOpening';
function followKeptOpenings(w, id, top) {
  for (const oid of w.hostIndex().voids.get(id) || []) {
    const was = Number(w.readPset(oid, KEPT_OPENING_PSET)?.Top) * w.unitMm, dz = top - was;
    if (!(Math.abs(dz) > 0.01)) continue;   // not a kept one (NaN), or the top is where it was
    const lp = w.touch(w.api.GetLine(w.mid, oid, false).ObjectPlacement.value);
    const axis = w.api.GetLine(w.mid, lp.RelativePlacement.value, false);
    const [x, y, z] = w.api.GetLine(w.mid, axis.Location.value, false).Coordinates.map((v) => Number(val(v)));
    lp.RelativePlacement = w.H(w.make('IFCAXIS2PLACEMENT3D', w.H(w.point3(x, y, round(z + w.u(dz)))), axis.Axis ? w.H(axis.Axis.value) : null, axis.RefDirection ? w.H(axis.RefDirection.value) : null));
    w.write(lp);
    w.upsertPset(oid, KEPT_OPENING_PSET, [['Top', 'IFCLENGTHMEASURE', round(w.u(top))]]);
  }
}

/** MW.244: a beam made again with other settings inside a writer (match-props.js). */
export function remakeBeam(w, b) { return writeBeam(w, b); }

/** A new beam inside a writer (FX.883: Scan to BIM); b.storey = the level's express id. */
export function writeBeamIn(w, b) { return writeBeam(w, { ...BEAM_DEFAULTS, ...b, id: null }); }

export function placeBeams(spec) {
  const s = { ...BEAM_DEFAULTS, ...spec, blockouts: [], segs: (spec.segs || []).map((g) => ({ a: [g.a[0], g.a[1]], b: [g.b[0], g.b[1]], bulge: Number(g.bulge) || 0 })) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [];
    s.segs.forEach((g, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const id = writeBeam(w, { ...s, id: null, guid: guids[i], storey: st, a: g.a, b: g.b, bulge: g.bulge });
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
    if (w.readPset(cur.id, MEMBER_PSET)) refuse('struct.err.beamsystem.member');   // MW.1794: changed on the system
    {   // MW.315: a pinned beam keeps its heights (its top level, top offset and height)
      const props = [];
      if (c.topLevel !== undefined && (c.topLevel || '') !== (cur.topLevel || '')) props.push('topLevel');
      if (Number.isFinite(c.topOffset) && Math.abs(c.topOffset - cur.topOffset) > 1e-6) props.push('topOffset');
      if (Number.isFinite(c.height) && Math.abs(c.height - cur.height) > 1e-6) props.push('height');
      pinGuardProps(w, cur.id, props);
    }
    const next = { ...cur, ...c, id: cur.id };
    if (c.blockouts !== undefined) {   // MW.1227: a new or changed blockout must cut something; the others stay as they are
      const k = (o) => JSON.stringify(o), had = new Set(cur.blockouts.map(k)), len = arcLength(next.a, next.b, next.bulge || 0);
      next.blockouts = cleanBlockouts(c.blockouts, { len, bulge: next.bulge, endRise: next.endRise }, sectionOf(memberSpec(next, w)), c.blockouts.map((o, i) => i).filter((i) => !had.has(k(c.blockouts[i]))));
    }
    const id = writeBeam(w, next);
    return { id, ids: [id] };
  });
}

export function removeBeams(guids) {
  return op((w) => {
    const list = readBeams(w).filter((x) => guids.includes(x.guid)).map((x) => x.id);
    if (list.some((id) => w.readPset(id, MEMBER_PSET))) refuse('struct.err.beamsystem.member');   // MW.1794: the system is deleted, not one of its beams
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

/** Beams whose top follows a level that moved: made again. */
export function syncBeams(w) {
  let n = 0, beams = [];
  try { beams = readBeams(w); } catch (e) { return 0; }
  let profiles = null;
  for (const b of beams) {
    const ps = w.readPset(b.id, BEAM_PSET), used = Number(ps?.UsedTop) * w.unitMm;
    let changed = false;
    if (b.shape === 'profile') {   // MW.624: the drawn profile was changed (or taken away): the beam follows it
      profiles = profiles || memberProfiles(w);
      const p = profiles.find((x) => x.id === b.profileId);
      changed = !!p && profileKey(p) !== String(ps?.ProfileKey || '');
    }
    if (changed || Math.abs(used - b.top) > 0.5) { writeBeam(w, b); n++; }
  }
  return n;
}

/** MW.271: beams whose cut no longer matches the columns and the project's setting are made again. */
export function syncBeamCuts(w) {
  let n = 0, beams = [];
  try { beams = readBeams(w); } catch (e) { return 0; }
  if (!beams.length) return 0;
  const cuts = readBeamCuts(w), columns = readColumns(w), levels = readLevels(w);
  for (const b of beams) {
    if (b.bulge || b.endRise) continue;   // MW.1083 sloped, MW.419: a curved beam is not cut at columns
    const want = piecesFor(w, b, b.top, cuts, columns, levels);
    const same = want.length === b.pieces.length && want.every((p, i) => Math.abs(p[0] - b.pieces[i][0]) < 0.5 && Math.abs(p[1] - b.pieces[i][1]) < 0.5);
    if (!same) { writeBeam(w, b); n++; }
  }
  return n;
}
