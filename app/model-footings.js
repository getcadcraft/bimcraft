/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-footings.js — pad footings, pile caps and piles (0.12 FX.479, suggestion #1983: "pads under columns, pile caps and
 * piles … with their own types and property sets … let the user set the top level so the columns above can finish on it").
 * No DOM: bin/test-bimcraft.mjs --structure runs it in Node. Plan millimetres in the storey's own axes; heights from the
 * level's floor (z = 0), so a top of −300 is 300 mm below the level.
 *
 * A pad footing is IfcFooting .PAD_FOOTING., a pile cap IfcFooting .PILE_CAP.: a rectangle (Width along its X, Length along its
 * Y, turned by Angle) Thickness deep whose top is at Top. A pile is IfcPile (IFC4 .BORED. cast in place, or .DRIVEN. precast): a
 * round shaft Length long whose top is at Top. A pile cap with Piles > 0 makes its own piles under it (their tops at the cap's
 * underside, laid out by pileLayout) and makes them again when it changes; a pile placed by itself stands alone.
 * Each is contained in its level, concrete, and defined by an IfcFootingType / IfcPileType of its size (IFC4; struct-types.js);
 * Pset_FootingCommon / Pset_PileCommon (Reference, LoadBearing true); Qto_FootingBaseQuantities (Length, Width, Height,
 * CrossSectionArea, GrossVolume, NetVolume) / Qto_PileBaseQuantities (Length, CrossSectionArea, OuterSurfaceArea, GrossVolume,
 * NetVolume); CadCraft_Footing (Kind pad | pilecap, Width, Length, Thickness, Angle, Top, Piles, PileDiameter, PileLength,
 * PileSpacing, PileKind) / CadCraft_Pile (Diameter, Length, Top, Kind bored | driven, Cap = the cap's GlobalId | '', Index).
 *
 * MW.1183: a strip footing drawn along its own line is IfcFooting .STRIP_FOOTING. with CadCraft_Footing Kind strip, AX, AY, BX, BY, Width,
 * Thickness, Top (told apart from the foundation's own strips by that set). Read with a, b, outline (mitred as built) and, for code that
 * reads rectangles, at, length, angle. placeStrips({ storey, segs: [{ a, b }], width, thickness, top }) · regenStrips(w, storey).
 *
 *   FOOTING_DEFAULTS, PILE_DEFAULTS, PILE_COUNTS, pileLayout(n, spacing) → [[x, y]…], capSize(n, spacing, diameter) → { width, length }
 *   footingPoly(f) → the four corners on the plan · footingAt(list, p) → the footing whose rectangle holds p | null
 *   readFootings(w, storey?) → [{ id, guid, storey, at, kind, width, length, thickness, angle, top, piles, pileDia, pileLength,
 *     pileSpacing, pileKind, typeName }] · readPiles(w, storey?) → [{ id, guid, storey, at, diameter, length, top, kind, cap, index, typeName }]
 *   placeFootings({ storey, points, kind, width, length, thickness, angle, top, piles, pileDia, pileLength, pileSpacing, pileKind,
 *     lowerColumns }) → op (one undo step; lowerColumns: columns standing over a new footing get their base on its top)
 *   changeFooting(guid, changes) → op · removeFootings(guids) → op (a cap's piles go with it)
 *   placePiles({ storey, points, diameter, length, top, kind }) → op · changePile(guid, changes) → op · removePiles(guids) → op
 *   columnsOntoFootings(storeyGuid) → op: every column of the level standing over a footing or a pile gets its base on that top
 *   setFootingFollower(fn) — fn(w, storey) runs after pads change (res-foundation.js: the strip footing stops at a pad)
 *   Errors: struct.err.ft.size (a side under 100 mm or thinner than 50 mm), struct.err.pile.size, struct.err.ft.nocolumn.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { setTyping, sizeText } from './struct-types.js';
import { wallOutlines } from './model-walls.js';   // MW.1183: strip footings meet as walls do
import { t as tr } from './i18n.js';

export const FOOTING_PSET = 'CadCraft_Footing', PILE_PSET = 'CadCraft_Pile';
export const FOOTING_KINDS = ['pad', 'pilecap'];   // MW.1183: 'strip' is drawn along a line (placeStrips), not placed at points
export const STRIP_DEFAULTS = { width: 600, thickness: 300, top: -600 };
export const PILE_KINDS = ['bored', 'driven'];
export const PILE_COUNTS = [0, 1, 2, 3, 4, 5, 6, 9];
export const FOOTING_DEFAULTS = { kind: 'pad', width: 1200, length: 1200, thickness: 400, angle: 0, top: -300, piles: 4, pileDia: 450, pileLength: 9000, pileSpacing: 1350, pileKind: 'bored' };
export const PILE_DEFAULTS = { diameter: 450, length: 9000, top: -300, kind: 'bored' };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const D2R = Math.PI / 180;
let follower = null;
export function setFootingFollower(fn) { follower = typeof fn === 'function' ? fn : null; }

/** Where n piles stand under a cap, from its centre (spacing = centre to centre). */
export function pileLayout(n, s) {
  const h = s / 2;
  switch (n) {
    case 1: return [[0, 0]];
    case 2: return [[-h, 0], [h, 0]];
    case 3: return [[0, s / Math.sqrt(3)], [-h, -s / (2 * Math.sqrt(3))], [h, -s / (2 * Math.sqrt(3))]];
    case 4: return [[-h, -h], [h, -h], [h, h], [-h, h]];
    case 5: { const q = s / Math.SQRT2; return [[-q, -q], [q, -q], [q, q], [-q, q], [0, 0]]; }
    case 6: return [[-s, -h], [0, -h], [s, -h], [-s, h], [0, h], [s, h]];
    case 9: return [-s, 0, s].flatMap((y) => [-s, 0, s].map((x) => [x, y]));
    default: return [];
  }
}
/** A cap that covers its piles with 150 mm of concrete round them. */
export function capSize(n, s, dia, edge = 150) {
  const pts = pileLayout(n, s);
  if (!pts.length) return { width: FOOTING_DEFAULTS.width, length: FOOTING_DEFAULTS.length };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { width: Math.max(...xs) - Math.min(...xs) + dia + 2 * edge, length: Math.max(...ys) - Math.min(...ys) + dia + 2 * edge };
}
const turn = (p, deg) => { const a = (deg || 0) * D2R, c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
export function footingPoly(f) {
  const hw = f.width / 2, hl = f.length / 2;
  return [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map((p) => { const q = turn(p, f.angle); return [f.at[0] + q[0], f.at[1] + q[1]]; });
}
const inside = (f, p) => { const q = turn([p[0] - f.at[0], p[1] - f.at[1]], -(f.angle || 0)); return Math.abs(q[0]) <= f.width / 2 + 0.5 && Math.abs(q[1]) <= f.length / 2 + 0.5; };
export const footingAt = (list, p) => list.find((f) => inside(f, p)) || null;

/** MW.1183: what a strip also answers as a rectangle: its middle, length along the line and turn (its length runs along its Y). */
const stripRect = (a, b) => ({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], length: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) / D2R - 90 });
/**
 * MW.1183: the plan outlines of strips as they are built: those of one level with one top meet like walls (a mitred corner where two end
 * on a point, a strip ending on another's side stops at its face). The stored lines are not changed. → Map guid → polygon
 */
export function stripOutlines(strips) {
  const groups = new Map(), out = new Map();
  for (const f of strips) { const k = f.storey + '|' + Math.round(f.top); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  for (const g of groups.values()) {
    const polys = wallOutlines(g.map((f) => ({ key: f.guid, a: f.a, b: f.b, t: f.width })));
    for (const f of g) out.set(f.guid, polys.get(f.guid) || footingPoly(f));
  }
  return out;
}
export const polyArea = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;

function planAt(w, id, st) {
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value;
  const M = lp ? w.relMatrix(w.api.GetLine(w.mid, st, false).ObjectPlacement.value, lp) : null;
  return M ? [M[12], M[13]] : [0, 0];
}
export function readFootings(w, storey = null) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCFOOTING'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, FOOTING_PSET);
    if (!ps) continue;
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const U = (k) => (Number(ps[k]) || 0) * w.unitMm;
    if (ps.Kind === 'strip') {   // MW.1183
      const a = [U('AX'), U('AY')], b = [U('BX'), U('BY')];
      out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, kind: 'strip', a, b, ...stripRect(a, b), width: U('Width'), thickness: U('Thickness'), top: U('Top'),
        piles: 0, pileDia: 0, pileLength: 0, pileSpacing: 0, pileKind: 'bored', typeName: String(w.readPset(id, 'Pset_FootingCommon')?.Reference || '') });
      continue;
    }
    out.push({
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, at: planAt(w, id, st), kind: ps.Kind === 'pilecap' ? 'pilecap' : 'pad',
      width: U('Width'), length: U('Length'), thickness: U('Thickness'), angle: Number(ps.Angle) || 0, top: U('Top'),
      piles: Math.round(Number(ps.Piles) || 0), pileDia: U('PileDiameter'), pileLength: U('PileLength'), pileSpacing: U('PileSpacing'), pileKind: ps.PileKind === 'driven' ? 'driven' : 'bored',
      typeName: String(w.readPset(id, 'Pset_FootingCommon')?.Reference || ''),
    });
  }
  const strips = out.filter((f) => f.kind === 'strip');
  if (strips.length) { const polys = stripOutlines(strips); for (const f of strips) f.outline = polys.get(f.guid); }
  return out;
}
export function readPiles(w, storey = null) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCPILE'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, PILE_PSET);
    if (!ps) continue;
    const st = so.get(id);
    if (storey !== null && st !== storey) continue;
    const U = (k) => (Number(ps[k]) || 0) * w.unitMm;
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, at: planAt(w, id, st), diameter: U('Diameter'), length: U('Length'), top: U('Top'),
      kind: ps.Kind === 'driven' ? 'driven' : 'bored', cap: String(ps.Cap || ''), index: Math.round(Number(ps.Index) || 0), typeName: String(w.readPset(id, 'Pset_PileCommon')?.Reference || '') });
  }
  return out;
}

const concrete = (w) => w.surfaceStyle(tr('res.style.concrete'), [0.72, 0.72, 0.7], 0);
function writePile(w, p) {
  if (!(p.diameter >= 50) || !(p.length >= 300)) refuse('struct.err.pile.size');
  const st = w.api.GetLine(w.mid, p.storey, false);
  const driven = p.kind === 'driven';
  let id = p.id;
  if (!id) {
    id = w.make('IFCPILE', p.guid || w.guid(), w.ownerHistory(), w.L('Pile'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, p.at[0], p.at[1], 0, 0)), null, null,   // i18n-ignore: IFC Name
      w.v4 ? (driven ? 'DRIVEN' : 'BORED') : 'NOTDEFINED', driven ? 'PRECAST_CONCRETE' : 'CAST_IN_PLACE');
    w.contain(id, p.storey);
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, p.at[0], p.at[1], 0, 0);
  }
  const prof = w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(p.diameter / 2)));
  const item = w.extrude(prof, p.top - p.length, p.length);
  w.styleItem(item, concrete(w));
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  const name = (driven ? 'Driven pile D' : 'Bored pile D') + sizeText(w, p.diameter);   // i18n-ignore: a type name in the file
  setTyping(w, id, { cls: 'IFCPILETYPE', predefined: driven ? 'DRIVEN' : 'BORED', name, material: 'concrete' });
  const area = Math.PI * (p.diameter / 2) ** 2;
  w.upsertPset(id, 'Pset_PileCommon', [['Reference', 'IFCIDENTIFIER', name], ['LoadBearing', 'IFCBOOLEAN', true]]);
  w.upsertQto(id, 'Qto_PileBaseQuantities', [['Length', 'length', p.length], ['CrossSectionArea', 'area', area], ['OuterSurfaceArea', 'area', Math.PI * p.diameter * p.length], ['GrossVolume', 'volume', area * p.length], ['NetVolume', 'volume', area * p.length]]);
  const U = (mm) => round(w.u(mm));
  w.upsertPset(id, PILE_PSET, [['Diameter', 'IFCLENGTHMEASURE', U(p.diameter)], ['Length', 'IFCLENGTHMEASURE', U(p.length)], ['Top', 'IFCLENGTHMEASURE', U(p.top)], ['Kind', 'IFCLABEL', driven ? 'driven' : 'bored'],
    ['Cap', 'IFCLABEL', p.cap || ''], ['Index', 'IFCINTEGER', p.index || 0]]);
  return id;
}

/** A footing's placement, shape, type, sets and (a pile cap's) piles. `all` = readPiles of the model (the cap's own are found in it). */
export function writeFooting(w, f, all = null) {   // MW.393: the portal frame writes its own pad footings inside its writer
  if (f.kind === 'strip') return writeStrip(w, f);
  if (!(f.width >= 100) || !(f.length >= 100) || !(f.thickness >= 50)) refuse('struct.err.ft.size');
  const cap = f.kind === 'pilecap';
  const st = w.api.GetLine(w.mid, f.storey, false);
  let id = f.id;
  const guid = f.guid || val(w.guid());
  if (!id) {
    id = w.make('IFCFOOTING', guid, w.ownerHistory(), w.L(cap ? 'Pile cap' : 'Pad footing'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, f.at[0], f.at[1], 0, f.angle)), null, null, cap ? 'PILE_CAP' : 'PAD_FOOTING');   // i18n-ignore: IFC Names
    w.contain(id, f.storey);
  } else {
    const l = w.touch(id);
    const nm = cap ? 'Pile cap' : 'Pad footing', was = val(l.Name);   // i18n-ignore: IFC Names
    if (val(l.PredefinedType) !== (cap ? 'PILE_CAP' : 'PAD_FOOTING')) { l.PredefinedType = { type: 3, value: cap ? 'PILE_CAP' : 'PAD_FOOTING' }; if (was === 'Pile cap' || was === 'Pad footing') l.Name = w.L(nm); w.write(l); }   // i18n-ignore: IFC Names
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, f.at[0], f.at[1], 0, f.angle);
  }
  const hw = f.width / 2, hl = f.length / 2;
  const item = w.box(-hw, -hl, f.top - f.thickness, hw, hl, f.top);
  w.styleItem(item, concrete(w));
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  const name = (cap ? 'Pile cap ' : 'Pad footing ') + sizeText(w, f.width) + ' x ' + sizeText(w, f.length) + ' x ' + sizeText(w, f.thickness);   // i18n-ignore: a type name in the file
  setTyping(w, id, { cls: 'IFCFOOTINGTYPE', predefined: cap ? 'PILE_CAP' : 'PAD_FOOTING', name, material: 'concrete' });
  const area = f.width * f.length;
  w.upsertPset(id, 'Pset_FootingCommon', [['Reference', 'IFCIDENTIFIER', name], ['LoadBearing', 'IFCBOOLEAN', true]]);
  w.upsertQto(id, 'Qto_FootingBaseQuantities', [['Length', 'length', f.length], ['Width', 'length', f.width], ['Height', 'length', f.thickness], ['CrossSectionArea', 'area', area], ['GrossVolume', 'volume', area * f.thickness], ['NetVolume', 'volume', area * f.thickness]]);
  const n = cap ? (PILE_COUNTS.includes(f.piles) ? f.piles : 0) : 0;
  const U = (mm) => round(w.u(mm));
  w.upsertPset(id, FOOTING_PSET, [['Kind', 'IFCLABEL', cap ? 'pilecap' : 'pad'], ['Width', 'IFCLENGTHMEASURE', U(f.width)], ['Length', 'IFCLENGTHMEASURE', U(f.length)], ['Thickness', 'IFCLENGTHMEASURE', U(f.thickness)],
    ['Angle', 'IFCREAL', round(f.angle || 0, 6)], ['Top', 'IFCLENGTHMEASURE', U(f.top)], ['Piles', 'IFCINTEGER', n], ['PileDiameter', 'IFCLENGTHMEASURE', U(f.pileDia || 0)], ['PileLength', 'IFCLENGTHMEASURE', U(f.pileLength || 0)],
    ['PileSpacing', 'IFCLENGTHMEASURE', U(f.pileSpacing || 0)], ['PileKind', 'IFCLABEL', f.pileKind === 'driven' ? 'driven' : 'bored']]);
  // the cap's own piles: kept in order, made or dropped to match the count
  const mine = (all || (f.id ? readPiles(w) : [])).filter((p) => p.cap === guid).sort((a, b) => a.index - b.index);
  const pts = pileLayout(n, f.pileSpacing || FOOTING_DEFAULTS.pileSpacing);
  pts.forEach((q, i) => {
    const r = turn(q, f.angle);
    writePile(w, { id: mine[i]?.id || null, storey: f.storey, at: [f.at[0] + r[0], f.at[1] + r[1]], diameter: f.pileDia, length: f.pileLength, top: f.top - f.thickness, kind: f.pileKind, cap: guid, index: i + 1 });
  });
  if (mine.length > pts.length) w.dropProduct(mine.slice(pts.length).map((p) => p.id));
  return id;
}

/** MW.1183: a strip footing's body (its outline as built) and quantities. */
function stripBody(w, id, f, poly) {
  const r = stripRect(f.a, f.b), local = poly.map((p) => turn([p[0] - r.at[0], p[1] - r.at[1]], -r.angle));
  const item = w.extrude(w.profile(local), f.top - f.thickness, f.thickness);
  w.styleItem(item, concrete(w));
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  const v = polyArea(poly) * f.thickness;
  w.upsertQto(id, 'Qto_FootingBaseQuantities', [['Length', 'length', r.length], ['Width', 'length', f.width], ['Height', 'length', f.thickness], ['CrossSectionArea', 'area', f.width * f.thickness], ['GrossVolume', 'volume', v], ['NetVolume', 'volume', v]]);
}
/** MW.1183: a strip footing from its line a → b (writes one; call regenStrips afterwards so the corners are cut). */
function writeStrip(w, f) {
  if (!(f.width >= 100) || !(f.thickness >= 50)) refuse('struct.err.ft.size');
  const r = stripRect(f.a, f.b);
  if (!(r.length >= f.width - 0.5)) refuse('struct.err.strip.short');
  const st = w.api.GetLine(w.mid, f.storey, false);
  let id = f.id;
  if (!id) {
    id = w.make('IFCFOOTING', f.guid || val(w.guid()), w.ownerHistory(), w.L('Strip footing'), null, null, w.H(w.placeAt(st.ObjectPlacement.value, r.at[0], r.at[1], 0, r.angle)), null, null, 'STRIP_FOOTING');   // i18n-ignore: IFC Name
    w.contain(id, f.storey);
  } else {
    w.movePlacement(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, r.at[0], r.at[1], 0, r.angle);
  }
  stripBody(w, id, f, footingPoly({ ...r, width: f.width }));
  const name = 'Strip footing ' + sizeText(w, f.width) + ' x ' + sizeText(w, f.thickness);   // i18n-ignore: a type name in the file
  setTyping(w, id, { cls: 'IFCFOOTINGTYPE', predefined: 'STRIP_FOOTING', name, material: 'concrete' });
  w.upsertPset(id, 'Pset_FootingCommon', [['Reference', 'IFCIDENTIFIER', name], ['LoadBearing', 'IFCBOOLEAN', true]]);
  const U = (mm) => round(w.u(mm));
  w.upsertPset(id, FOOTING_PSET, [['Kind', 'IFCLABEL', 'strip'], ['AX', 'IFCLENGTHMEASURE', U(f.a[0])], ['AY', 'IFCLENGTHMEASURE', U(f.a[1])], ['BX', 'IFCLENGTHMEASURE', U(f.b[0])], ['BY', 'IFCLENGTHMEASURE', U(f.b[1])],
    ['Width', 'IFCLENGTHMEASURE', U(f.width)], ['Thickness', 'IFCLENGTHMEASURE', U(f.thickness)], ['Top', 'IFCLENGTHMEASURE', U(f.top)]]);
  return id;
}
/** MW.1183: the level's strips made again with their corners and T ends as they are now. */
export function regenStrips(w, storey) {
  for (const f of readFootings(w, storey)) if (f.kind === 'strip') stripBody(w, f.id, f, f.outline);
}
export function placeStrips(spec) {
  const s = { ...STRIP_DEFAULTS, ...spec, segs: (spec.segs || []).map((g) => ({ a: [g.a[0], g.a[1]], b: [g.b[0], g.b[1]] })) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [];
    s.segs.forEach((g, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const id = writeStrip(w, { kind: 'strip', id: null, guid: guids[i], storey: st, a: g.a, b: g.b, width: s.width, thickness: s.thickness, top: s.top });
      made.set(guids[i], id); out.push(id);
    });
    regenStrips(w, st);
    follower?.(w, st);
    return { id: out[0] ?? null, ids: out, made };
  });
}

/** Columns of the level standing over one of `foots` (or a lone pile of `piles`): their base goes to that top. → n changed */
function lowerColumnsOnto(w, storey, foots, piles = []) {
  let n = 0;
  for (const c of readColumns(w, storey)) {
    const f = footingAt(foots, c.at);
    const p = f ? null : piles.find((x) => !x.cap && Math.hypot(x.at[0] - c.at[0], x.at[1] - c.at[1]) <= x.diameter / 2 + 0.5);
    const top = f ? f.top : p ? p.top : null;
    if (top === null || Math.abs((c.baseOffset || 0) - top) < 0.5) continue;
    remakeColumn(w, { ...c, baseOffset: top });
    n++;
  }
  return n;
}

export function placeFootings(spec) {
  const s = { ...FOOTING_DEFAULTS, ...spec, points: (spec.points || []).map((p) => [p[0], p[1]]) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [], foots = [];
    s.points.forEach((p, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const f = { ...s, id: null, guid: guids[i], storey: st, at: p };
      const id = writeFooting(w, f, []);
      made.set(guids[i], id); out.push(id); foots.push(f);
    });
    if (s.lowerColumns) lowerColumnsOnto(w, st, foots);
    follower?.(w, st);
    return { id: out[0] ?? null, ids: out, made };
  });
}
export function changeFooting(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readFootings(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    const id = writeFooting(w, { ...cur, ...c, id: cur.id });
    if (cur.kind === 'strip') regenStrips(w, cur.storey);
    follower?.(w, cur.storey);
    return { id, ids: [id] };
  });
}
export function removeFootings(guids) {
  return op((w) => {
    const list = readFootings(w).filter((x) => guids.includes(x.guid));
    const piles = readPiles(w).filter((p) => guids.includes(p.cap));
    if (list.length) w.dropProduct([...list.map((x) => x.id), ...piles.map((p) => p.id)]);
    for (const st of new Set(list.map((x) => x.storey))) { regenStrips(w, st); follower?.(w, st); }
    return { id: null, ids: [] };
  });
}

export function placePiles(spec) {
  const s = { ...PILE_DEFAULTS, ...spec, points: (spec.points || []).map((p) => [p[0], p[1]]) };
  const guids = [];
  return op((w) => {
    const st = w.byGuid(s.storey);
    if (!st) refuse('model.err.nolevel');
    const made = new Map(), out = [];
    s.points.forEach((p, i) => {
      if (!guids[i]) guids[i] = val(w.guid());
      const id = writePile(w, { ...s, id: null, guid: guids[i], storey: st, at: p, cap: '', index: 0 });
      made.set(guids[i], id); out.push(id);
    });
    return { id: out[0] ?? null, ids: out, made };
  });
}
export function changePile(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const cur = readPiles(w).find((x) => x.guid === guid);
    if (!cur) refuse('model.err.gone');
    const id = writePile(w, { ...cur, ...c, id: cur.id });
    return { id, ids: [id] };
  });
}
export function removePiles(guids) {
  return op((w) => {
    const list = readPiles(w).filter((x) => guids.includes(x.guid)).map((x) => x.id);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };
  });
}

export function columnsOntoFootings(storeyGuid) {
  return op((w) => {
    const st = w.byGuid(storeyGuid);
    if (!st) refuse('model.err.nolevel');
    const n = lowerColumnsOnto(w, st, readFootings(w, st), readPiles(w, st));
    if (!n) refuse('struct.err.ft.nocolumn');
    return { id: null, ids: [], n };
  });
}
