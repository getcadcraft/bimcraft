/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-ramps.js — ramps (0.6 DF.18, session `bim-draw`): a straight ramp of sloped flights with level landings between them,
 * from one level to the level above or up a given rise. No DOM: bin/test-bimcraft.mjs --draw06 runs it in Node. Plan mm in
 * the storey's own axes.
 *
 * Layout (`rampLayout`): from `start` (the middle of the bottom edge) along `angle`; the rise is split into flights of at
 * most `maxRise` each (760 mm / 30", a planning value) with a landing `landing` long (1525 mm / 5') between them. Set by
 * slope (run = rise × `slope`, 1:12 by default; the second click gives only the direction) or by length (the second click
 * gives the run, landings included; the slope follows, and is flagged when steeper than 1:12).
 *
 * IFC: IfcRamp (IFC4 .STRAIGHT_RUN_RAMP. for one flight, .TWO_STRAIGHT_RUN_RAMP. for two, else .USERDEFINED. "Straight ramp
 * with landings"; IFC2X3 ShapeType the same) contained in its level, aggregating one IfcRampFlight per flight (IFC4
 * .STRAIGHT.; an extruded side profile: a sloped slab `thickness` deep, across the width) and an IfcSlab .LANDING. per landing;
 * Concrete; Pset_RampCommon (RequiredSlope, IsExternal false), Pset_RampFlightCommon on each flight (ClearWidth, Slope in
 * radians, the project's angle unit); CadCraft_Ramp (StartX, StartY, Angle, Width, Rise (fixed), TopLevel, Mode slope | length,
 * Slope (run per unit of rise), Length, Thickness, MaxRise, Landing, RiseUsed, RunUsed, Steep).
 * MW.1183: CadCraft_Ramp Base = the height of the foot above the level's floor (the upper half of a split ramp), absent when 0.
 * Follows its top level's height: syncRamps (res-follow.js).
 *
 *   RAMP_DEFAULTS, rampLayout(spec, rise) → { pieces: [{ kind: 'flight' | 'landing', s0, s1, z0, z1 }], run, slope, steep,
 *   outline, arrow }   (s along the ramp from its start, z above the level)
 *   readRamps(w) · placeRamp(spec) → op · changeRamp(guid, ch) → op · removeRamps(guids) → op · syncRamps(w, storey)
 *   Errors: model.err.ramp.rise (no rise: no level above and none typed), model.err.ramp.width, model.err.ramp.short.
 */
import { op } from './model-ops.js';
import { pinGuardGuid } from './pin-core.js';
import { readLevels } from './model-levels.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';
import { FLOOR, rampAdvice, advise } from './draw-advice.js';   // 0.10 BK.73
import { isKind, rulesFor, handrailsNeeded, DRIVE_START, RULE_FIELDS } from './ramp-rules.js';   // 0.14 MW.344: rule sets and kinds
import { curvedLayout, curvedFlightMesh, curvedLandingOutline, sectorArea, flightLength } from './model-ramp-curve.js';   // 0.12.1 DOME.13: the curved ramp

export const RAMP_PSET = 'CadCraft_Ramp';
const IN = 25.4;
export const RAMP_DEFAULTS = { width: 48 * IN, slope: 12, maxRise: 30 * IN, landing: 60 * IN, thickness: 6 * IN, mode: 'slope', rise: 0, topLevel: '', length: 0, angle: 0, shape: 'straight', radius: 0, dir: 'ccw', sweep: 0, cut: false, headroom: 84 * IN };   // cut + headroom (0.12.1 DOME.20): cut the floors above; the headroom is our own starting figure, not from a standard. The Ramp tool turns cut on; a ramp saved without it cuts nothing
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export function rampLayout(spec, rise) {
  const s = ruled({ ...RAMP_DEFAULTS, ...spec });
  if (s.shape === 'curved') return curvedLayout(s, rise);   // 0.12.1 DOME.13: start = the centre of the curve, angle = the foot's direction from it
  const kind = isKind(s.kind) ? s.kind : '';
  const n = kind === 'driveway' ? 1 : Math.max(1, Math.ceil(rise / s.maxRise - 1e-9));
  const landings = n - 1;
  let flightRun, slope;
  const pieces = [];
  let sPos = 0, z = 0;
  if (kind === 'driveway') {   // 0.14 MW.344: one run with an easing at each end at half the slope (twice the run per rise): no landings
    const ease = s.easing > 0 ? s.easing : DRIVE_START.easing;
    let mainRise, mainRun;
    if (s.mode === 'length') { slope = (s.length - ease) / rise; mainRun = s.length - 2 * ease; mainRise = mainRun / slope; } else { slope = s.slope; mainRise = rise - ease / slope; mainRun = mainRise * slope; }
    if (!(mainRise > 0) || !(mainRun > 0) || !(slope > 0)) return { error: 'model.err.ramp.short' };
    const er = ease / (2 * slope);
    pieces.push({ kind: 'flight', easing: true, s0: 0, s1: ease, z0: 0, z1: er }, { kind: 'flight', s0: ease, s1: ease + mainRun, z0: er, z1: er + mainRise }, { kind: 'flight', easing: true, s0: ease + mainRun, s1: 2 * ease + mainRun, z0: er + mainRise, z1: rise });
    sPos = 2 * ease + mainRun;
  } else if (s.mode === 'length') {
    flightRun = (s.length - landings * s.landing) / n;
    if (!(flightRun > 0)) return { error: 'model.err.ramp.short' };
    slope = flightRun / (rise / n);
  } else { slope = s.slope; flightRun = rise / n * slope; }
  if (kind !== 'driveway') for (let i = 0; i < n; i++) {
    pieces.push({ kind: 'flight', s0: sPos, s1: sPos + flightRun, z0: z, z1: z + rise / n });
    sPos += flightRun; z += rise / n;
    if (i < n - 1) { pieces.push({ kind: 'landing', s0: sPos, s1: sPos + s.landing, z0: z, z1: z }); sPos += s.landing; }
  }
  const a = (s.angle || 0) * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], l = [-u[1], u[0]], hw = s.width / 2, st = s.start || [0, 0];
  const P = (along, across) => [st[0] + u[0] * along + l[0] * across, st[1] + u[1] * along + l[1] * across];
  return { pieces, run: sPos, slope, steep: slope < (kind === 'driveway' ? (Number(s.driveMax) > 0 ? Number(s.driveMax) : DRIVE_START.driveMax) : kind ? rulesFor(s).slope : 12) - 1e-9, outline: [P(0, -hw), P(sPos, -hw), P(sPos, hw), P(0, hw)], arrow: [P(0, 0), P(sPos, 0)], P, u, l };
}

export function readRamps(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCRAMP'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, RAMP_PSET);
    if (!ps) continue;
    const mm = (v) => (Number(v) || 0) * w.unitMm;
    out.push({
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), name: val(w.api.GetLine(w.mid, id, false).Name) || '', storey: so.get(id), start: [mm(ps.StartX), mm(ps.StartY)], angle: Number(ps.Angle) || 0,
      width: mm(ps.Width), rise: mm(ps.Rise), topLevel: String(ps.TopLevel || ''), mode: ps.Mode === 'length' ? 'length' : ps.Mode === 'angle' ? 'angle' : 'slope', slope: Number(ps.Slope) || 12,
      shape: ps.Shape === 'curved' ? 'curved' : 'straight', radius: mm(ps.Radius), dir: ps.Dir === 'cw' ? 'cw' : 'ccw', sweep: Number(ps.Sweep) || 0, sweepUsed: Number(ps.SweepUsed) || 0, innerSlope: Number(ps.InnerSlope) || 0,
      length: mm(ps.Length), thickness: mm(ps.Thickness), maxRise: mm(ps.MaxRise), landing: mm(ps.Landing), riseUsed: mm(ps.RiseUsed), runUsed: mm(ps.RunUsed),
      steep: String(ps.Steep) === 'true', parts: aggKids(w, id),
      kind: isKind(String(ps.Kind || '')) ? String(ps.Kind) : '', ruleSet: ['us', 'intl', 'own'].includes(String(ps.RuleSet || '')) ? String(ps.RuleSet) : 'us',
      own: readOwn(ps, mm), driveMax: Number(ps.DriveMax) > 0 ? Number(ps.DriveMax) : DRIVE_START.driveMax, easing: Number(ps.Easing) > 0 ? mm(ps.Easing) : DRIVE_START.easing,
      base: mm(ps.Base),
      cut: ps.Cut === true || /^(\.?T\.?|true)$/i.test(String(ps.Cut ?? '')), headroom: Number(ps.Headroom) > 0 ? mm(ps.Headroom) : RAMP_DEFAULTS.headroom,
    });
  }
  return out;
}
/** "Your own" figures kept on a ramp (CadCraft_Ramp, Own*): slope in run per rise, the rest in mm; one not there takes the first set's. */
function readOwn(ps, mm) {
  const o = {};
  for (const k of RULE_FIELDS) { const v = ps['Own' + k[0].toUpperCase() + k.slice(1)]; if (v !== undefined && v !== null && v !== '') o[k] = k === 'slope' ? Number(v) : mm(v); }
  return o;
}
/** A kind's rule set sets the flights and landings: a wheelchair ramp takes the set's greatest rise of a flight and least landing. */
function ruled(r) { return r.kind === 'wheelchair' && r.shape !== 'curved' ? { ...r, maxRise: rulesFor(r).flightRise, landing: rulesFor(r).landing } : r; }
function aggKids(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return (r.RelatedObjects || []).map((h) => h.value); }
  return [];
}
function riseOf(w, r) {
  if (r.topLevel) {
    const L = readLevels(w), me = L.find((l) => l.id === r.storey), top = L.find((l) => l.guid === r.topLevel);
    if (me && top && top.elevation > me.elevation + (r.base || 0)) return top.elevation - me.elevation - (r.base || 0);   // MW.1183: a ramp split in two starts above its floor
  }
  return r.rise > 0 ? r.rise : 0;
}

/** The ramp's parts again (its flights and landings), its sets and quantities. */
function writeRamp(w, r0) {
  const r = ruled(r0);
  if (!(r.width >= FLOOR)) refuse('model.err.ramp.width');   // 0.10 BK.73: under 300 mm is unusual, not impossible: made, with a warning
  const rise = riseOf(w, r);
  if (!(rise >= 10)) refuse('model.err.ramp.rise');
  const L = rampLayout(r, rise);
  if (L.error) refuse(L.error);
  advise('ramp', rampAdvice(L.curve ? { ...r, slope: L.slope, innerSlope: L.innerSlope } : r.kind ? { ...r, slope: r.kind === 'driveway' ? 1e9 : Math.max(L.slope, 12) } : r), r.guid ? { id: r.guid, label: 'Ramp' } : null);   // i18n-ignore: an IFC name
  // the old parts go (relations, shapes, sets)
  const old = aggKids(w, r.id);
  if (old.length) w.dropProduct(old);
  const st = w.api.GetLine(w.mid, r.storey, false), lp = st.ObjectPlacement.value;
  const conc = w.material(tr('model.mat.concrete'));
  const kids = [];
  const zDir = [L.u[1], -L.u[0], 0], xDir = [L.u[0], L.u[1], 0];   // frame: X up the ramp, Z across it (to the right), so Y is up
  for (const pc of L.pieces) {
    const name = w.L(tr(pc.kind === 'flight' ? 'model.ramp.flight' : 'model.ramp.landing'));
    let id;
    if (L.curve) {
      // 0.12.1 DOME.13: a helical flight is a closed faceted solid (model-ramp-curve.js); a landing an annulus sector, extruded down
      const t = r.thickness;
      if (pc.kind === 'flight') {
        id = w.make('IFCRAMPFLIGHT', w.guid(), w.ownerHistory(), name, null, null, w.H(w.placeAt(lp, 0, 0, r.base || 0, 0)), null, null, ...(w.v4 ? ['SPIRAL'] : []));
        const mesh = curvedFlightMesh(L, pc, t), P = mesh.verts.map((v) => w.H(w.point3(round(w.u(v[0])), round(w.u(v[1])), round(w.u(v[2]))))), TRUE = w.T('IFCBOOLEAN', true);
        const faces = mesh.faces.map((f) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', f.map((i) => P[i]))), TRUE))])));
        w.setShape(id, [w.rep('body', 'Body', 'Brep', [w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces)))])]);
        const dz = pc.z1 - pc.z0, phi = pc.f1 - pc.f0;
        w.upsertPset(id, 'Pset_RampFlightCommon', [['ClearWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(r.width))], ['Slope', 'IFCPLANEANGLEMEASURE', round(Math.atan(dz / (L.radius * phi)), 9)]]);
        w.upsertQto(id, 'Qto_RampFlightBaseQuantities', [['Length', 'length', flightLength(L.radius, phi, dz)], ['Width', 'length', r.width], ['GrossVolume', 'volume', sectorArea(L.inner, L.outer, phi) * t]]);
      } else {
        id = w.make('IFCSLAB', w.guid(), w.ownerHistory(), name, null, name, w.H(w.placeAt(lp, 0, 0, r.base || 0, 0)), null, null, 'LANDING');
        w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(curvedLandingOutline(L, pc)), pc.z0 - t, t)])]);
        w.upsertQto(id, 'Qto_SlabBaseQuantities', [['Width', 'length', t], ['GrossArea', 'area', sectorArea(L.inner, L.outer, pc.f1 - pc.f0)]]);
      }
      w.associateMaterial(id, conc);
      kids.push(id);
      continue;
    }
    if (pc.kind === 'flight') {
      id = w.make('IFCRAMPFLIGHT', w.guid(), w.ownerHistory(), name, null, null, w.H(w.placeAt(lp, 0, 0, r.base || 0, 0)), null, null, ...(w.v4 ? ['STRAIGHT'] : []));
      const o = L.P(pc.s0, r.width / 2);   // the left edge at the flight's foot; the profile is extruded to the right
      const len = pc.s1 - pc.s0, t = r.thickness;
      const prof = w.profile([[0, 0], [len, pc.z1 - pc.z0], [len, pc.z1 - pc.z0 - t], [0, -t]]);
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(prof, w.axisFrame([o[0], o[1], pc.z0], zDir, xDir), r.width)])]);
      w.upsertPset(id, 'Pset_RampFlightCommon', [['ClearWidth', 'IFCPOSITIVELENGTHMEASURE', round(w.u(r.width))], ['Slope', 'IFCPLANEANGLEMEASURE', round(Math.atan((pc.z1 - pc.z0) / len), 9)]]);
      w.upsertQto(id, 'Qto_RampFlightBaseQuantities', [['Length', 'length', Math.hypot(len, pc.z1 - pc.z0)], ['Width', 'length', r.width], ['GrossVolume', 'volume', Math.hypot(len, pc.z1 - pc.z0) * r.width * t]]);
    } else {
      id = w.make('IFCSLAB', w.guid(), w.ownerHistory(), name, null, name, w.H(w.placeAt(lp, 0, 0, r.base || 0, 0)), null, null, 'LANDING');
      const q = [L.P(pc.s0, -r.width / 2), L.P(pc.s1, -r.width / 2), L.P(pc.s1, r.width / 2), L.P(pc.s0, r.width / 2)];
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(q), pc.z0 - r.thickness, r.thickness)])]);
      w.upsertQto(id, 'Qto_SlabBaseQuantities', [['Width', 'length', r.thickness], ['GrossArea', 'area', (pc.s1 - pc.s0) * r.width]]);
    }
    w.associateMaterial(id, conc);
    kids.push(id);
  }
  const rules = r.kind === 'wheelchair' && !L.curve ? rulesFor(r) : null;
  if (rules) {   // 0.14 MW.344: an edge kerb along both sides, and handrails on both sides when the rule set asks for them
    const hand = handrailsNeeded(rules, rise, L.run), kerbName = w.L(tr('model.ramp.kerb')), railName = w.L(tr('model.ramp.handrail'));
    for (const pc of L.pieces) {
      const len = pc.s1 - pc.s0, dz = pc.z1 - pc.z0, bar = 50;
      for (const side of [1, -1]) {
        const o = L.P(pc.s0, side > 0 ? r.width / 2 : -r.width / 2 + bar);
        const part = (nm, ot, predef, pts) => {
          const id = w.make('IFCRAILING', w.guid(), w.ownerHistory(), nm, null, ot, w.H(w.placeAt(lp, 0, 0, r.base || 0, 0)), null, null, predef);
          w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrudeAt(w.profile(pts), w.axisFrame([o[0], o[1], pc.z0], zDir, xDir), bar)])]);
          kids.push(id);
        };
        if (rules.edge > 0) part(kerbName, w.L('Edge kerb'), w.v4 ? 'USERDEFINED' : 'NOTDEFINED', [[0, 0], [len, dz], [len, dz + rules.edge], [0, rules.edge]]);   // i18n-ignore: IFC ObjectType
        if (hand) part(railName, null, 'HANDRAIL', [[0, 900], [len, dz + 900], [len, dz + 940], [0, 940]]);
      }
    }
  }
  w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(r.id), kids.map((k) => w.H(k)));
  const nF = L.pieces.filter((p) => p.kind === 'flight').length;
  const type = L.curve ? 'SPIRAL_RAMP' : nF === 1 ? 'STRAIGHT_RUN_RAMP' : nF === 2 ? 'TWO_STRAIGHT_RUN_RAMP' : 'USERDEFINED';
  const line = w.touch(r.id);
  if (w.v4) line.PredefinedType = type; else line.ShapeType = type === 'USERDEFINED' ? 'NOTDEFINED' : type;
  line.ObjectType = r.kind === 'wheelchair' ? w.L('Wheelchair ramp') : r.kind === 'driveway' ? w.L('Driveway ramp') : type === 'USERDEFINED' ? w.L('Straight ramp with landings') : null;   // i18n-ignore: IFC ObjectType; 0.14 MW.344: the kind goes in the object type
  w.write(line);
  w.upsertPset(r.id, 'Pset_RampCommon', [['RequiredSlope', 'IFCPLANEANGLEMEASURE', round(Math.atan(1 / L.slope), 9)], ['IsExternal', 'IFCBOOLEAN', false]]);
  const Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v || 0))];
  const wasCurved = !L.curve && String(w.readPset(r.id, RAMP_PSET)?.Shape || '') === 'curved';   // 0.12.1 DOME.13: a curved ramp turned straight must say so (a set is updated by name: the old row would stay)
  const curveRows = !L.curve ? (wasCurved ? [['Shape', 'IFCLABEL', 'straight']] : []) : [['Shape', 'IFCLABEL', 'curved'], Lm('Radius', r.radius), ['Dir', 'IFCLABEL', L.sgn < 0 ? 'cw' : 'ccw'], ['Sweep', 'IFCREAL', round(r.sweep || 0, 6)], ['SweepUsed', 'IFCREAL', round(L.sweep, 6)], ['InnerSlope', 'IFCREAL', round(L.innerSlope, 6)]];
  const kindRows = r.kind || String(w.readPset(r.id, RAMP_PSET)?.Kind || '') ? [['Kind', 'IFCLABEL', r.kind || ''], ['RuleSet', 'IFCLABEL', r.ruleSet || 'us'], ['DriveMax', 'IFCREAL', Number(r.driveMax) > 0 ? Number(r.driveMax) : DRIVE_START.driveMax], Lm('Easing', r.easing > 0 ? r.easing : DRIVE_START.easing),
    ...(r.ruleSet === 'own' || Object.keys(r.own || {}).length ? RULE_FIELDS.map((k) => (k === 'slope' ? ['OwnSlope', 'IFCREAL', rulesFor({ ruleSet: 'own', own: r.own }).slope] : Lm('Own' + k[0].toUpperCase() + k.slice(1), rulesFor({ ruleSet: 'own', own: r.own })[k]))) : [])] : [];   // a ramp made before kinds writes none of these
  w.upsertPset(r.id, RAMP_PSET, [...curveRows, ...kindRows, Lm('StartX', r.start[0]), Lm('StartY', r.start[1]), ['Angle', 'IFCREAL', round(r.angle || 0, 6)], Lm('Width', r.width), Lm('Rise', r.rise),
    ['TopLevel', 'IFCLABEL', r.topLevel || ''], ['Mode', 'IFCLABEL', r.mode], ['Slope', 'IFCREAL', round(L.slope, 6)], Lm('Length', r.mode === 'length' && !L.curve ? r.length : L.run),
    ['Cut', 'IFCBOOLEAN', !!r.cut], Lm('Headroom', r.headroom > 0 ? r.headroom : RAMP_DEFAULTS.headroom),
    ...(r.base > 0 || String(w.readPset(r.id, RAMP_PSET)?.Base || '') ? [Lm('Base', r.base)] : []),   // MW.1183: written only for a ramp that starts above its floor
    Lm('Thickness', r.thickness), Lm('MaxRise', r.maxRise), Lm('Landing', r.landing), Lm('RiseUsed', rise), Lm('RunUsed', L.run), ['Steep', 'IFCBOOLEAN', !!L.steep]]);
  return L;
}

export function placeRamp(spec) {
  const s = { ...RAMP_DEFAULTS, ...spec, start: [spec.start[0], spec.start[1]] };
  return op((w) => writeRampIn(w, s));   // op() runs syncHeadroomCuts at its end: the cut is part of this step
}
/** The writer-level body of placeRamp (0.12.1 DOME.13: an add-on writes its ramps inside its own model.write, as the entry's front wall goes through addWall). s = RAMP_DEFAULTS + spec. */
export function writeRampIn(w, s) {
  {
    const storey = w.byGuid(s.storey);
    if (!storey) refuse('model.err.nolevel');
    const st = w.api.GetLine(w.mid, storey, false);
    const g = w.gid(s.guid); s.guid = g;
    const name = w.L(tr('model.ramp'));
    const id = w.v4
      ? w.make('IFCRAMP', g, w.ownerHistory(), name, null, null, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'STRAIGHT_RUN_RAMP')
      : w.make('IFCRAMP', g, w.ownerHistory(), name, null, null, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'STRAIGHT_RUN_RAMP');
    w.noteGuid(g, id);
    w.contain(id, storey);
    writeRamp(w, { ...s, id, storey });
    return { id, ids: [id], made: new Map([[g, id]]) };
  }
}

export function changeRamp(guid, ch) {
  const c = { ...ch };
  return op((w) => changeRampIn(w, guid, c));
}
/** The writer-level body of changeRamp (0.15 MW.619: model-relevel.js moves ramps inside its own op). */
export function changeRampIn(w, guid, c) {
  pinGuardGuid(w, guid);
  const r = readRamps(w).find((x) => x.guid === guid);
  if (!r) refuse('model.err.ramp.none');
  writeRamp(w, { ...r, ...c });
  return { id: r.id, ids: [r.id] };
}

/** Turn or mirror a ramp (f = xform.js), or make a turned / mirrored copy under newGuid (model-xform.js). A curved ramp turns the other way
 *  when mirrored. → { id, guid } */
export function xformRampIn(w, guid, f, newGuid = null) {
  const r = readRamps(w).find((x) => x.guid === guid);
  if (!r) refuse('model.err.ramp.none');
  const nx = { ...r, start: f.pt(r.start), angle: f.ang(r.angle || 0) };
  if (f.flip) nx.dir = r.dir === 'cw' ? 'ccw' : 'cw';
  if (!newGuid) { writeRamp(w, nx); return { id: r.id, guid }; }
  const { id, parts, storey, ...rest } = nx;
  void id; void parts;
  const x = writeRampIn(w, { ...RAMP_DEFAULTS, ...rest, storey: w.guidOf(storey), guid: newGuid });
  return { id: x.id, guid: newGuid };
}
/** Move a ramp by (dx, dy) inside a running writer (model-modify.js). */
export function moveRampIn(w, guid, dx, dy) {
  const r = readRamps(w).find((x) => x.guid === guid);
  if (!r) refuse('model.err.ramp.none');
  writeRamp(w, { ...r, start: [r.start[0] + dx, r.start[1] + dy] });
  return r.id;
}
export function removeRamps(guids) {
  return op((w) => {
    const rs = readRamps(w).filter((r) => guids.includes(r.guid));
    const list = rs.flatMap((r) => [r.id, ...r.parts]);
    if (list.length) w.dropProduct(list);
    return { id: null, ids: [] };   // its cuts go with it: syncHeadroomCuts at the end of the op
  });
}

/** Ramps whose rise follows a level that moved: made again. */
export function syncRamps(w, storey) {
  let n = 0, rs = [];
  try { rs = readRamps(w); } catch (e) { return 0; }
  for (const r of rs) if (r.topLevel && Math.abs(riseOf(w, r) - r.riseUsed) > 0.5) { writeRamp(w, r); n++; }
  void storey;
  return n;
}
