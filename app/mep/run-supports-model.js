/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports-model.js — FX.1406: the supports of pipe runs in the model (where they go: mep/run-supports.js). No DOM.
 *
 * A support is an IfcDiscreteAccessory (.BRACKET.; a hanger and a floor support .USERDEFINED. with their ObjectType; IFC2X3
 * has the ObjectType only) with its IfcDiscreteAccessoryType, contained in the run's level: a clamp round the pipe or its
 * insulation, a rod, arm or post to the surface and a plate on it (schematic sizes: no maker's part, no load worked out).
 * CadCraft_PipeSupport names its run and what it is fixed to. The run keeps what was typed, and the places nothing was
 * within reach of, in CadCraft_MepSupports, so the supports can be worked out again.
 *
 *   readSupports(w) → [{ id, guid, storey, run, kind, system, size, label, s, length, at, host }]
 *   runSupports(w, run) → { spacing, end, reach, unsupported: [{ s, why }], stale, n } | null   (run: a readRuns item;
 *       stale = the run was laid out anew since its supports were placed)
 *   placeSupports({ runs: [guid], settings?, surfacesOf(storey, w) }) → op   places, or works out again, the supports of
 *       these pipe runs, one undo step; settings { spacing, end, reach } in mm (default: each run's own); surfacesOf =
 *       run-supports.js surfacesFrom for the run's level (asked once: Redo places the same supports)
 *   removeSupports([guid]) → op
 *   supportSchedule(w) → [{ system, kind, label, n, length, ids }]   length = rods, arms and posts together (mm)
 */
import { op } from '../model-ops.js';
import { round } from '../model-write.js';
import { ids, val } from '../ifc-util.js';
import { t as tr } from '../i18n.js';
import { readRuns, planLayout, sectionOf, runVertices, systemLabel, RUN_PSET } from '../mep-model.js';
import { planSupports, supportIdsOf, SUPPORT_PSET, SUPPORT_DEFAULTS, CLAMP_W } from './run-supports.js';

export const RUN_SUPPORTS_PSET = 'CadCraft_MepSupports';
const PLATE = 8;
const OBJECT_TYPE = { bracket: 'Pipe bracket', hanger: 'Pipe hanger', floor: 'Pipe floor support' };   // i18n-ignore: IFC ObjectType
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const readJson = (s, fallback) => { try { return JSON.parse(String(s || '')) ?? fallback; } catch (e) { return fallback; } };

export function readSupports(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCDISCRETEACCESSORY'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, SUPPORT_PSET);
    if (!ps?.Run) continue;
    const at = readJson(ps.AtMm, null);
    out.push({
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id), run: String(ps.Run), kind: OBJECT_TYPE[ps.Kind] ? String(ps.Kind) : 'bracket', system: String(ps.System || ''),
      size: String(ps.NominalSize || ''), label: String(ps.SizeLabel || ''), s: (Number(ps.Station) || 0) * w.unitMm, length: (Number(ps.RodLength) || 0) * w.unitMm,
      at: Array.isArray(at) && at.length === 3 && at.every(Number.isFinite) ? at : null, host: String(ps.FixedTo || ''),
    });
  }
  return out;
}

export function runSupports(w, run) {
  const ps = w.readPset(run.id, RUN_SUPPORTS_PSET);
  if (!ps) return null;
  const num = (v, d) => (Number(v) >= 0 && v !== '' && v !== undefined && v !== null ? Number(v) : d);
  const list = readJson(ps.Unsupported, []);
  const n = supportIdsOf(w, [run]).length, unsupported = Array.isArray(list) ? list.filter((x) => x && Number.isFinite(x.s)).map((x) => ({ s: x.s, why: x.why === 'inside' ? 'inside' : 'none' })) : [];
  return {
    spacing: num(ps.SpacingMm, SUPPORT_DEFAULTS.spacing), end: num(ps.EndMm, SUPPORT_DEFAULTS.end), reach: num(ps.ReachMm, SUPPORT_DEFAULTS.reach),
    unsupported, n, stale: (n > 0 || unsupported.length > 0) && String(ps.Layout || '') !== String(w.readPset(run.id, RUN_PSET)?.Layout || ''),
  };
}

function writeState(w, run, set, unsupported) {
  w.upsertPset(run.id, RUN_SUPPORTS_PSET, [['SpacingMm', 'IFCREAL', round(set.spacing, 3)], ['EndMm', 'IFCREAL', round(set.end, 3)], ['ReachMm', 'IFCREAL', round(set.reach, 3)],
    ['Unsupported', 'IFCTEXT', JSON.stringify(unsupported)], ['Layout', 'IFCLABEL', String(w.readPset(run.id, RUN_PSET)?.Layout || '')]]);
}

function typeFor(w, kind, name) {
  try { for (const x of ids(w.api, w.mid, 'IFCDISCRETEACCESSORYTYPE')) if (val(w.api.GetLine(w.mid, x, false).Name) === name) return x; } catch (e) { /* none yet */ }
  const user = w.L(OBJECT_TYPE[kind]), head = [w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, null];
  return w.make('IFCDISCRETEACCESSORYTYPE', ...head, ...(w.v4 ? [kind === 'bracket' ? null : user, kind === 'bracket' ? 'BRACKET' : 'USERDEFINED'] : [user]));
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** A unit vector square to d, for a profile's X. */
const perp = (d) => { if (Math.abs(d[2]) > 0.9) { const l = Math.hypot(d[0], d[2]); return [d[2] / l, 0, -d[0] / l]; } const l = Math.hypot(d[0], d[1]); return [-d[1] / l, d[0] / l, 0]; };

/** Clamp, rod (arm, post) and plate, plan mm in the level. */
function bodyOf(w, sp, od, insulation) {
  const centre = () => w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null);
  const inner = od / 2 + insulation, wall = Math.max(3, Math.min(8, od * 0.05));
  const ring = w.make('IFCCIRCLEHOLLOWPROFILEDEF', 'AREA', null, w.H(centre()), round(w.u(inner + wall)), round(w.u(wall)));
  const items = [w.extrudeAt(ring, w.axisFrame(add(sp.at, mul(sp.d, -CLAMP_W / 2)), sp.d, perp(sp.d)), CLAMP_W)];
  const plate = Math.min(PLATE, sp.gap), rod = sp.gap - wall - plate;
  if (rod > 1) {
    const r = sp.kind === 'floor' ? Math.max(12, Math.min(40, od / 6)) : sp.kind === 'hanger' ? Math.max(4, Math.min(12, od / 16)) : Math.max(6, Math.min(20, od / 10));
    const disc = w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(centre()), round(w.u(r)));
    items.push(w.extrudeAt(disc, w.axisFrame(add(sp.at, mul(sp.u, inner + wall)), sp.u, perp(sp.u)), rod));
  }
  if (plate > 0.5) {
    const side = Math.max(80, od + 40), square = w.make('IFCRECTANGLEPROFILEDEF', 'AREA', null, w.H(centre()), round(w.u(side)), round(w.u(side)));
    items.push(w.extrudeAt(square, w.axisFrame(add(sp.foot, mul(sp.u, -plate)), sp.u, perp(sp.u)), plate));
  }
  return items;
}

function writeSupports(w, run, sec, supports) {
  if (!supports.length) return [];
  const lp = w.api.GetLine(w.mid, run.storey, false).ObjectPlacement.value, made = [];
  const style = w.surfaceStyle('CadCraft MEP support', [0.45, 0.47, 0.50]), steel = w.material(tr('mep.mat.steel')), types = new Map();   // i18n-ignore: surface style name written into the model file
  for (const sp of supports) {
    const what = tr('mep.sup.kind.' + sp.kind), name = w.L(what + ' ' + sec.label + ' ' + systemLabel('pipe', run.system)), objType = w.L(OBJECT_TYPE[sp.kind]);
    const place = w.H(w.placeAt(lp, 0, 0, 0, 0));
    const id = w.make('IFCDISCRETEACCESSORY', w.guid(), w.ownerHistory(), name, null, objType, place, null, null, ...(w.v4 ? [sp.kind === 'bracket' ? 'BRACKET' : 'USERDEFINED'] : []));
    const items = bodyOf(w, sp, sec.od, run.insulation || 0);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
    for (const it of items) w.styleItem(it, style);
    if (!types.has(sp.kind)) types.set(sp.kind, typeFor(w, sp.kind, what));
    w.relateType(id, types.get(sp.kind));
    w.associateMaterial(id, steel);
    const host = (sp.host && w.guidOf(sp.host)) || '';
    w.upsertPset(id, SUPPORT_PSET, [['Run', 'IFCLABEL', run.guid], ['Kind', 'IFCLABEL', sp.kind], ['System', 'IFCLABEL', run.system], ['NominalSize', 'IFCLABEL', run.size], ['SizeLabel', 'IFCLABEL', sec.label],
      ['Station', 'IFCLENGTHMEASURE', round(w.u(sp.s))], ['RodLength', 'IFCLENGTHMEASURE', round(w.u(sp.gap))], ['AtMm', 'IFCTEXT', JSON.stringify(sp.at.map((x) => round(x, 1)))], ['FixedTo', 'IFCLABEL', host]]);
    made.push(id);
  }
  w.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', w.guid(), w.ownerHistory(), null, null, made.map((id) => w.H(id)), w.H(run.storey));
  return made;
}

export function placeSupports({ runs: guids, settings = null, surfacesOf }) {
  const seen = new Map();   // level → the surfaces the first go found
  return op((w) => {
    const all = readRuns(w), pick = all.filter((r) => guids.includes(r.guid) && r.kind === 'pipe');
    if (!pick.length) refuse('mep.sup.err.pipe');
    const typed = new Map(pick.map((r) => [r, settings || runSupports(w, r) || SUPPORT_DEFAULTS]));
    // the old ones go: these runs', and any whose run is no longer in the model
    const live = new Set(all.map((r) => r.guid));
    const gone = [...supportIdsOf(w, pick), ...readSupports(w).filter((s) => !live.has(s.run)).map((s) => s.id)];
    if (gone.length) w.dropProduct(gone);
    const layouts = new Map();
    for (const r of pick) {
      if (!layouts.has(r.storey)) layouts.set(r.storey, planLayout(all.filter((x) => x.storey === r.storey)));
      const lay = layouts.get(r.storey).runs.get(r.guid), sec = sectionOf(r);
      if (!lay || !sec) continue;
      if (!seen.has(r.storey)) seen.set(r.storey, surfacesOf(r.storey, w));
      const { spacing, end, reach } = typed.get(r), surfaces = seen.get(r.storey);
      const plan = planSupports(runVertices(r), lay.parts, surfaces, { od: sec.od, insulation: r.insulation || 0, spacing, end, reach });
      writeSupports(w, r, sec, plan.supports);
      writeState(w, r, { spacing, end, reach }, plan.missing);
    }
    return { id: pick[0].parts[0] ?? pick[0].id, ids: pick[0].parts };
  });
}

export function removeSupports(guids) {
  return op((w) => {
    const pick = readRuns(w).filter((r) => guids.includes(r.guid));
    const gone = supportIdsOf(w, pick);
    for (const r of pick) { const set = runSupports(w, r); if (set) writeState(w, r, set, []); }
    if (gone.length) w.dropProduct(gone);
    return { id: pick[0]?.parts[0] ?? null, ids: pick[0]?.parts || [] };
  });
}

export function supportSchedule(w) {
  const rows = new Map();
  for (const s of readSupports(w)) {
    const k = [s.system, s.kind, s.label].join('|');
    if (!rows.has(k)) rows.set(k, { system: s.system, kind: s.kind, label: s.label, n: 0, length: 0, ids: [] });
    const x = rows.get(k);
    x.n++; x.length += s.length; x.ids.push(s.id);
  }
  return [...rows.values()].sort((a, b) => (a.system + a.kind + a.label).localeCompare(b.system + b.kind + b.label));
}
