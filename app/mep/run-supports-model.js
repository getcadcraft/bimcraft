/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports-model.js — FX.1406: the supports of pipe runs in the model (where they go: mep/run-supports.js; which are
 * BimCraft's: mep/run-supports-own.js, and only those are ever read, changed or deleted here). No DOM.
 *
 * A support is an IfcDiscreteAccessory (.BRACKET.; a hanger and a floor support .USERDEFINED. with their ObjectType; IFC2X3
 * has the ObjectType only) with its IfcDiscreteAccessoryType, contained in the run's level: a clamp round the pipe or its
 * insulation, a rod, arm or post to the surface and a plate on it (schematic sizes: no maker's part, no load worked out).
 * CadCraft_BimRunSupport names its run, itself, what it is fixed to and the figures typed. The run keeps those figures, and the
 * places nothing was within reach of, in CadCraft_BimRunSupportSettings.
 * Worked out again, a support keeps its element (GlobalId, number, properties a person added, paint) and only takes its new place
 * and shape; one whose place, kind and size stay as they were is not written to. Only those left over are deleted.
 *
 *   readSupports(w, own?) → [{ id, guid, storey, run, kind, system, size, label, s, length, at, host, moved }]   moved = not where
 *       its record says (someone moved it)
 *   runSupports(w, run, own?) → { spacing, end, reach, unsupported: [{ s, why }], stale, n } | null   (run: a readRuns item;
 *       stale = the run, its insulation or its level changed since its supports were placed)
 *   placeSupports({ runs: [guid], settings?, surfacesOf(w, run, near) }) → op   places, or works out again, the supports of these
 *       pipe runs, one undo step; settings { spacing, end, reach } in mm (default: each run's own); surfacesOf = run-supports.js
 *       surfacesNear in the run's level (asked once: Redo places the same supports)
 *   removeSupports([guid]) → op
 *   otherOptions(w, run) → Set(id)     elements of design options that are not in force where this run is: nothing is fixed to them
 *   supportSchedule(w) → [{ system, kind, label, n, length, ids }]   length = rods, arms and posts together (mm)
 *   Errors: mep.err.sup.pipe (no pipe run), mep.err.sup.typed (a figure is missing), mep.err.sup.many (more than MAX_AT_ONCE).
 */
import { op } from '../model-ops.js';
import { round } from '../model-write.js';
import { ids, val } from '../ifc-util.js';
import { t as tr } from '../i18n.js';
import { add3 as add, scale3 as mul, dist3 as dist } from '../geom-vec.js';
import { readRuns, planLayout, sectionOf, runVertices, systemLabel, RUN_PSET } from '../mep-model.js';
import { pinGuard } from '../pin-core.js';
import { rehome } from '../model-relevel.js';
import { rawSets, membership, hiddenFor } from '../design-option-read.js';
import { planSupports, supportStations, CLAMP_W, MIN_SPACING, MAX_AT_ONCE } from './run-supports.js';
import { ownSupports, supportIdsOf, SUPPORT_PSET } from './run-supports-own.js';

export const RUN_SUPPORTS_PSET = 'CadCraft_BimRunSupportSettings';
const PLATE = 8;
const OBJECT_TYPE = { bracket: 'Pipe bracket', hanger: 'Pipe hanger', floor: 'Pipe floor support' };   // i18n-ignore: IFC ObjectType
const TYPE_MARK = 'CadCraft_BimRunSupport ';   // the Description of the types made here: another tool's "Pipe hanger" type is never used
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const readJson = (s, fallback) => { try { return JSON.parse(String(s || '')) ?? fallback; } catch (e) { return fallback; } };
const kindOf = (ps) => (OBJECT_TYPE[ps.Kind] ? String(ps.Kind) : 'bracket');
const pointOf = (ps) => { const at = readJson(ps.AtMm, null); return Array.isArray(at) && at.length === 3 && at.every(Number.isFinite) ? at : null; };
const nameOf = (kind, label, system) => tr('mep.sup.kind.' + kind) + ' ' + label + ' ' + systemLabel('pipe', system);
const levelPlace = (w, storey) => w.api.GetLine(w.mid, storey, false)?.ObjectPlacement?.value;

/** Whether an element made at its level's origin stands somewhere else now. */
function movedFrom(w, id, storey) {
  const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value, base = storey && levelPlace(w, storey);
  if (!lp || !base) return true;
  return w.relMatrix(base, lp).some((x, i) => Math.abs(x - (i % 5 ? 0 : 1)) > (i > 11 ? 0.01 : 1e-6));
}

export function readSupports(w, own = ownSupports(w)) {
  if (!own.length) return [];
  const so = w.storeyOf();
  return own.map(({ id, guid, run, ps }) => ({
    id, guid, storey: so.get(id), run, kind: kindOf(ps), system: String(ps.System || ''), size: String(ps.NominalSize || ''), label: String(ps.SizeLabel || ''),
    s: (Number(ps.Station) || 0) * w.unitMm, length: (Number(ps.RodLength) || 0) * w.unitMm, at: pointOf(ps), host: String(ps.FixedTo || ''), moved: movedFrom(w, id, so.get(id)),
  }));
}

/** What a run's supports were worked out from, besides the building: its parts, its insulation, its level. */
const stampOf = (w, run) => [String(w.readPset(run.id, RUN_PSET)?.Layout || ''), round(run.insulation || 0, 1), w.guidOf(run.storey)].join('|');
const figure = (v) => (v !== '' && v !== undefined && v !== null && Number(v) >= 0 ? Number(v) : null);

export function runSupports(w, run, own = null) {
  const kept = w.readPset(run.id, RUN_SUPPORTS_PSET), mine = (own || ownSupports(w)).filter((s) => s.run === run.guid);
  const ps = kept || mine[0]?.ps;   // a run made again with the same GlobalId (moved to another level) has lost its set: its supports still say
  if (!ps) return null;
  const list = readJson(ps.Unsupported, []), unsupported = Array.isArray(list) ? list.filter((x) => x && Number.isFinite(x.s)).map((x) => ({ s: x.s, why: x.why === 'inside' ? 'inside' : 'none' })) : [];
  return {
    spacing: figure(ps.SpacingMm), end: figure(ps.EndMm), reach: figure(ps.ReachMm), unsupported, n: mine.length,
    stale: (mine.length > 0 || unsupported.length > 0) && String(kept?.From || '') !== stampOf(w, run),
  };
}

const typedRows = (set) => [['SpacingMm', 'IFCREAL', round(set.spacing, 3)], ['EndMm', 'IFCREAL', round(set.end, 3)], ['ReachMm', 'IFCREAL', round(set.reach, 3)]];
function writeState(w, run, set, unsupported) {
  w.upsertPset(run.id, RUN_SUPPORTS_PSET, [...typedRows(set), ['Unsupported', 'IFCTEXT', JSON.stringify(unsupported)], ['From', 'IFCLABEL', stampOf(w, run)]]);
}

function typeFor(w, kind) {
  const mark = TYPE_MARK + kind;
  try { for (const x of ids(w.api, w.mid, 'IFCDISCRETEACCESSORYTYPE')) if (val(w.api.GetLine(w.mid, x, false).Description) === mark) return x; } catch (e) { /* none yet */ }
  const user = w.L(OBJECT_TYPE[kind]), head = [w.guid(), w.ownerHistory(), w.L(tr('mep.sup.kind.' + kind)), w.X(mark), null, null, null, null];
  return w.make('IFCDISCRETEACCESSORYTYPE', ...head, ...(w.v4 ? [kind === 'bracket' ? null : user, kind === 'bracket' ? 'BRACKET' : 'USERDEFINED'] : [user]));
}

/** A unit vector square to d, for a profile's X. */
const perp = (d) => { if (Math.abs(d[2]) > 0.9) { const l = Math.hypot(d[0], d[2]); return [d[2] / l, 0, -d[0] / l]; } const l = Math.hypot(d[0], d[1]); return [-d[1] / l, d[0] / l, 0]; };

/** Clamp, rod (arm, post) and plate, plan mm in the level. */
function bodyOf(w, sp, od, insulation) {
  const centre = () => w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null);
  // a little clear of the pipe: round shapes are meshed with flat sides, and a clamp exactly on the pipe would be a clash with it
  const hold = od / 2 + insulation, inner = hold + Math.max(1, hold * 0.01), wall = Math.max(3, Math.min(8, od * 0.05));
  const ring = w.make('IFCCIRCLEHOLLOWPROFILEDEF', 'AREA', null, w.H(centre()), round(w.u(inner + wall)), round(w.u(wall)));
  const items = [w.extrudeAt(ring, w.axisFrame(add(sp.at, mul(sp.d, -CLAMP_W / 2)), sp.d, perp(sp.d)), CLAMP_W)];
  const plate = Math.min(PLATE, sp.gap), rod = sp.gap - (inner - hold) - wall - plate;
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

/** What a support's body is made from: the same text = the same body. */
const madeOf = (sp, sec, run) => JSON.stringify([sp.kind, sp.at.map((x) => round(x, 1)), sp.d.map((x) => round(x, 4)), sp.u.map((x) => round(x, 4)), round(sp.gap, 1), round(sec.od, 2), round(run.insulation || 0, 1)]);

/** Which of a run's supports goes on as which of the new ones: the same body first, then the nearest of the same kind. → Map(new → old) */
function pairUp(supports, made, olds) {
  const pair = new Map(), free = new Set(olds);
  supports.forEach((sp, i) => { for (const o of free) if (o.ps.Made === made[i]) { pair.set(sp, o); free.delete(o); break; } });
  for (const sp of supports) {
    if (pair.has(sp)) continue;
    let best = null;
    for (const o of free) { const at = pointOf(o.ps), d = at && kindOf(o.ps) === sp.kind ? dist(at, sp.at) : Infinity; if (d < (best?.d ?? Infinity)) best = { o, d }; }
    if (best) { pair.set(sp, best.o); free.delete(best.o); }
  }
  return pair;
}

/** A run's supports as planned: the ones it has go on, new ones are made. → the ids of those left over (the caller deletes them) */
function writeSupports(w, run, sec, supports, set, olds, so) {
  const made = supports.map((sp) => madeOf(sp, sec, run)), pair = pairUp(supports, made, olds), kept = new Set([...pair.values()].map((o) => o.id)), fresh = [];
  const style = supports.length ? w.surfaceStyle('CadCraft BIM run support', [0.45, 0.47, 0.50]) : null;   // i18n-ignore: surface style name written into the model file
  const steel = supports.length ? w.material(tr('mep.mat.steel')) : null, types = new Map(), base = levelPlace(w, run.storey);
  supports.forEach((sp, i) => {
    const old = pair.get(sp), name = nameOf(sp.kind, sec.label, run.system);
    let id = old?.id, guid = old?.guid;
    if (old) {
      const away = so.get(id) !== run.storey, moved = movedFrom(w, id, so.get(id));
      if (away || moved || old.ps.Made !== made[i]) pinGuard(w, id);
      if (away) rehome(w, id, run.storey);
      if (moved) { const lp = w.touch(w.api.GetLine(w.mid, id, false).ObjectPlacement.value), was = lp.RelativePlacement?.value; lp.RelativePlacement = w.H(w.axis3(0, 0, 0, 0)); w.write(lp); if (was) w.dropTree(was); }
      // the name follows the pipe, unless a person gave it another
      if (val(w.api.GetLine(w.mid, id, false).Name) === nameOf(sp.kind, String(old.ps.SizeLabel || ''), String(old.ps.System || ''))) { const l = w.touch(id); l.Name = w.L(name); w.write(l); }
    } else {
      const g = w.guid();
      guid = val(g);
      id = w.make('IFCDISCRETEACCESSORY', g, w.ownerHistory(), w.L(name), null, w.L(OBJECT_TYPE[sp.kind]), w.H(w.placeAt(base, 0, 0, 0, 0)), null, null, ...(w.v4 ? [sp.kind === 'bracket' ? 'BRACKET' : 'USERDEFINED'] : []));
      if (!types.has(sp.kind)) types.set(sp.kind, typeFor(w, sp.kind));
      w.relateType(id, types.get(sp.kind));
      w.associateMaterial(id, steel);
      fresh.push(id);
    }
    if (!old || old.ps.Made !== made[i]) {
      const items = bodyOf(w, sp, sec.od, run.insulation || 0);
      w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', items)]);
      for (const it of items) if (!w.styledOf(it).length) w.styleItem(it, style);   // setShape has put a painted material back already
    }
    w.upsertPset(id, SUPPORT_PSET, [['Support', 'IFCLABEL', guid], ['Run', 'IFCLABEL', run.guid], ['Kind', 'IFCLABEL', sp.kind], ['System', 'IFCLABEL', run.system], ['NominalSize', 'IFCLABEL', run.size], ['SizeLabel', 'IFCLABEL', sec.label],
      ['Station', 'IFCLENGTHMEASURE', round(w.u(sp.s))], ['RodLength', 'IFCLENGTHMEASURE', round(w.u(sp.gap))], ['AtMm', 'IFCTEXT', JSON.stringify(sp.at.map((x) => round(x, 1)))], ['FixedTo', 'IFCLABEL', (sp.host && w.guidOf(sp.host)) || ''],
      ...typedRows(set), ['Made', 'IFCTEXT', made[i]]]);
  });
  // their own containment (a storey may have several): two people's new supports never write one line
  if (fresh.length) w.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', w.guid(), w.ownerHistory(), null, null, fresh.map((id) => w.H(id)), w.H(run.storey));
  return olds.filter((o) => !kept.has(o.id)).map((o) => o.id);
}

/** The box a run's supports may reach into, plan mm in its level. */
function nearOf(verts, far) {
  const all = (k) => verts.map((v) => v[k]);
  return [0, 1, 2].map((k) => Math.min(...all(k)) - far).concat([0, 1, 2].map((k) => Math.max(...all(k)) + far));
}

export function placeSupports({ runs: guids, settings = null, surfacesOf }) {
  const seen = new Map();   // run → the surfaces the first go found
  let ask = surfacesOf;     // let go after it: a step kept for Redo does not hold the whole building
  return op((w) => {
    const all = readRuns(w), pick = all.filter((r) => guids.includes(r.guid) && r.kind === 'pipe');
    if (!pick.length) refuse('mep.err.sup.pipe');
    const own = ownSupports(w), so = w.storeyOf(), layouts = new Map(), jobs = [];
    let n = 0;
    for (const r of pick) {
      const set = settings || runSupports(w, r, own);
      if (!set || !(set.spacing >= MIN_SPACING) || !(set.end >= 0) || set.end === null || !(set.reach >= 0) || set.reach === null) refuse('mep.err.sup.typed');
      if (!layouts.has(r.storey)) layouts.set(r.storey, planLayout(all.filter((x) => x.storey === r.storey)));
      const parts = layouts.get(r.storey).runs.get(r.guid)?.parts, sec = sectionOf(r), verts = runVertices(r);
      if (!parts || !sec) continue;
      n += supportStations(verts, parts, set).length;
      jobs.push({ r, set, parts, sec, verts });
    }
    if (n > MAX_AT_ONCE) refuse('mep.err.sup.many', { n, max: MAX_AT_ONCE });
    const gone = [];
    for (const { r, set, parts, sec, verts } of jobs) {
      if (ask) seen.set(r.guid, ask(w, r, nearOf(verts, sec.od / 2 + (r.insulation || 0) + set.reach + 1)));
      const plan = planSupports(verts, parts, seen.get(r.guid) || [], { od: sec.od, insulation: r.insulation || 0, ...set });
      gone.push(...writeSupports(w, r, sec, plan.supports, set, own.filter((s) => s.run === r.guid), so));
      writeState(w, r, set, plan.missing);
    }
    if (gone.length) w.dropProduct(gone);
    ask = null;
    return { id: pick[0].parts[0] ?? pick[0].id, ids: pick[0].parts };
  });
}

export function removeSupports(guids) {
  return op((w) => {
    const pick = readRuns(w).filter((r) => guids.includes(r.guid)), own = ownSupports(w), gone = supportIdsOf(w, pick, own);
    for (const r of pick) { const set = runSupports(w, r, own); if (set && set.spacing !== null) writeState(w, r, set, []); }
    if (gone.length) w.dropProduct(gone);
    return { id: pick[0]?.parts[0] ?? null, ids: pick[0]?.parts || [] };
  });
}

export function otherOptions(w, run) {
  if (!rawSets(w).size) return new Set();
  const mem = membership(w), mine = mem.get(run.id) || mem.get(run.parts[0]);
  return new Set([...hiddenFor(w, mine ? { [mine.set]: mine.option } : {})].map((g) => w.productByGuid(g)));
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
