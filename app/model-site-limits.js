/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-limits.js: what the lot imposes beyond lines on the plan (MW.577): flood records (how high the water may come) and
 * utility connections (what each connection can deliver), and the checks of the building against them. No DOM: bin/test-bimcraft.mjs
 * --siteconstraints runs it in Node. ADVISORY ONLY: warnings for the shell's Problems (source `bimcraft.site`), nothing is refused.
 * Nothing comes from the net and no capacity is built in: every figure is typed by the person.
 *
 * In the IFC (survives save and reopen), the same way model-site-constraints.js carries servitudes: an IfcAnnotation contained in the
 * IfcSite, placed on the site's axes, ObjectType "FloodArea" or "UtilityConnection", Name = the name typed.
 *   CadCraft_SiteFlood         Level (IfcLengthMeasure, the datum levels use: the height a level's elevation is read in), Freeboard,
 *                              Path ('x,y;x,y' the area's corners in the file's unit; empty = the whole site), Reference
 *                              (the area's curve is also written as a 2D polyline in the FootPrint context when there is one)
 *   CadCraft_SiteUtility       Kind water | sewer | storm | power | gas | data, Capacity (a number; 0 = none), Unit, At ('x,y' site
 *                              unit; on or near the boundary), Reference, Note
 *
 *   readLimits(w) → { floods: [{ id, guid, name, level, freeboard, pts (site mm) | null, reference }], utilities: [{ id, guid, kind, name, at: [x, y] | null, capacity, unit, reference, note }] }
 *   addFlood / changeFlood / addUtility / changeUtility ({ guid? ... }) / removeLimits(guids) → op
 *   floodProblems(w, { walls, t, levelName }) → [problem]
 *   floodLines(floods, base) → [{ y, level, free, name }] the lines a section or elevation draws: each record's level, and its level
 *       + freeboard when above zero; y = height in the view, whose y 0 stands at the elevation `base` (mm)
 *   utilityProblems(w, { totals, t }) → [problem]     totals: { water|sewer|power|gas: { value, unit, figure } | null } from the model's own calculations
 *   Errors: model.err.sl.level, model.err.sl.kind, model.err.sl.unit, model.err.sl.capacity, model.err.sl.area, model.err.gone
 *
 * Heights: Level is in the same datum as the level elevations (the world height of the storey placement, as the Levels list shows).
 * Demand figures differ in kind (peak flow, design flow, connected load): a capacity is compared only with a total of the SAME unit;
 * nothing is converted. Several connections of one kind with the same unit add up.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { readSite, ensureSite, planToSite } from './model-site.js';
import { readLevels } from './model-levels.js';
import { readWalls, wallOutlines } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { wallFootprint, overlaps, ringArea } from './sitelines/sitelines.js';

export const FLOOD_PSET = 'CadCraft_SiteFlood';
export const UTILITY_PSET = 'CadCraft_SiteUtility';
export const UTILITY_KINDS = ['water', 'sewer', 'storm', 'power', 'gas', 'data'];
/** The units each kind may be typed in (data has none). The first is the one the check compares with the model's total. */
export const UTILITY_UNITS = { water: ['L/s', 'm3/h'], sewer: ['L/s', 'm3/h'], storm: ['L/s', 'm3/h'], power: ['kW', 'kVA', 'A'], gas: ['kW', 'm3/h'], data: [] };
const TYPE_FLOOD = 'FloodArea', TYPE_UTIL = 'UtilityConnection';   // i18n-ignore: IFC ObjectType
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const tidy = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const ptsText = (w, p) => p.map((q) => round(w.u(q[0]), 6) + ',' + round(w.u(q[1]), 6)).join(';');
const ptsOf = (w, s) => String(s || '').split(';').map((x) => x.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite)).map((q) => [q[0] * w.unitMm, q[1] * w.unitMm]);
const fin = (v) => Number.isFinite(Number(v));

// ------------------------------------------------------------------------------------------------------------ reading
export function readLimits(w) {
  const out = { floods: [], utilities: [] };
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCANNOTATION'); } catch (e) { return out; }
  for (const id of list) {
    const f = w.readPset(id, FLOOD_PSET), u = f ? null : w.readPset(id, UTILITY_PSET);
    if (!f && !u) continue;
    const a = w.api.GetLine(w.mid, id, false), base = { id, guid: val(a.GlobalId), name: tidy(val(a.Name)), reference: tidy((f || u).Reference) };
    if (f) {
      const pts = ptsOf(w, f.Path);
      out.floods.push({ ...base, level: Number(f.Level) * w.unitMm, freeboard: Math.max(0, Number(f.Freeboard) || 0) * w.unitMm, pts: pts.length >= 3 ? pts : null });
    } else {
      const kind = UTILITY_KINDS.includes(u.Kind) ? u.Kind : 'water', at = ptsOf(w, u.At)[0] || null;
      out.utilities.push({ ...base, kind, at, capacity: Math.max(0, Number(u.Capacity) || 0), unit: UTILITY_UNITS[kind].includes(u.Unit) ? u.Unit : '', note: tidy(u.Note, 400) });
    }
  }
  out.floods = out.floods.filter((d) => Number.isFinite(d.level));
  return out;
}

/** The flood lines of a view whose y 0 is at the elevation `base`. A record with no name of its own gives name ''. */
export function floodLines(floods, base = 0) {
  const out = [];
  for (const f of floods || []) {
    if (!Number.isFinite(f?.level)) continue;
    const name = f.name === NAME_FLOOD ? '' : f.name || '';
    for (const h of f.freeboard > 0 ? [f.level, f.level + f.freeboard] : [f.level]) out.push({ y: h - base, level: h, free: h !== f.level, name });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------------------ writing
const sitePlacement = (w, sid) => w.api.GetLine(w.mid, sid, false).ObjectPlacement?.value ?? null;
function checkFlood(d) {
  if (!fin(d.level) || Math.abs(d.level) > 1e8) refuse('model.err.sl.level');
  if (!(Number(d.freeboard) >= 0) || d.freeboard > 1e6) refuse('model.err.sl.level');
  if (d.pts && (d.pts.length < 3 || Math.abs(ringArea(d.pts)) < 100)) refuse('model.err.sl.area');
}
function checkUtility(d) {
  if (!UTILITY_KINDS.includes(d.kind)) refuse('model.err.sl.kind');
  if (d.kind === 'data') { d.capacity = 0; d.unit = ''; }
  else {
    if (!UTILITY_UNITS[d.kind].includes(d.unit)) refuse('model.err.sl.unit');
    if (!(d.capacity >= 0) || d.capacity > 1e9) refuse('model.err.sl.capacity');
  }
  if (d.at && !d.at.every(Number.isFinite)) refuse('model.err.sl.area');
}
function writeFlood(w, id, d) {
  w.upsertPset(id, FLOOD_PSET, [['Level', 'IFCLENGTHMEASURE', round(w.u(d.level), 6)], ['Freeboard', 'IFCLENGTHMEASURE', round(w.u(d.freeboard), 6)], ['Path', 'IFCTEXT', d.pts ? ptsText(w, d.pts) : ''], ['Reference', 'IFCLABEL', d.reference || '']]);
  if (d.pts) w.setShape(id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', [w.H(w.polyline2(d.pts, true))])])]);
}
function writeUtility(w, id, d) {
  w.upsertPset(id, UTILITY_PSET, [['Kind', 'IFCLABEL', d.kind], ['Capacity', 'IFCREAL', d.capacity || 0], ['Unit', 'IFCLABEL', d.unit || ''], ['At', 'IFCTEXT', d.at ? ptsText(w, [d.at]) : ''], ['Reference', 'IFCLABEL', d.reference || ''], ['Note', 'IFCTEXT', d.note || '']]);
}
function makeAnnotation(w, sid, type, name, guid) {
  const g = guid || val(w.guid());
  const id = w.make('IFCANNOTATION', g, w.ownerHistory(), w.L(name), null, w.L(type), w.H(w.placeAt(sitePlacement(w, sid), 0, 0, 0, 0)), null, ...(/^IFC4X3/i.test(w.schema || '') ? ['USERDEFINED'] : []));   // i18n-ignore: IFC Name / ObjectType
  w.noteGuid(g, id);
  w.contain(id, sid);
  return { id, guid: g };
}
const cleanPts = (pts) => (pts || []).map((q) => [Number(q?.[0]), Number(q?.[1])]).filter((p) => p.every(Number.isFinite));
const NAME_FLOOD = 'Flood level', NAME_UTIL = 'Utility connection';   // i18n-ignore: IFC Names written when the person gave none

/** A flood record: spec { level, freeboard, pts (site mm; none = the whole site), name, reference, guid? }. Level in the building's datum, mm. */
export function addFlood(spec) {
  let guid = spec.guid || null;
  return op((w) => {
    const sid = ensureSite(w);
    const d = { level: Number(spec.level), freeboard: Number(spec.freeboard) || 0, pts: spec.pts?.length ? cleanPts(spec.pts) : null, name: tidy(spec.name), reference: tidy(spec.reference) };
    checkFlood(d);
    if (!guid) guid = val(w.guid());
    const r = makeAnnotation(w, sid, TYPE_FLOOD, d.name || NAME_FLOOD, guid);
    writeFlood(w, r.id, d);
    return { id: r.id, ids: [r.id], made: new Map([[guid, r.id]]), guid };
  });
}
export function addUtility(spec) {
  let guid = spec.guid || null;
  return op((w) => {
    const sid = ensureSite(w);
    const d = { kind: spec.kind, name: tidy(spec.name), at: spec.at ? [Number(spec.at[0]), Number(spec.at[1])] : null, capacity: Number(spec.capacity) || 0, unit: spec.unit || '', reference: tidy(spec.reference), note: tidy(spec.note, 400) };
    checkUtility(d);
    if (!guid) guid = val(w.guid());
    const r = makeAnnotation(w, sid, TYPE_UTIL, d.name || NAME_UTIL, guid);
    writeUtility(w, r.id, d);
    return { id: r.id, ids: [r.id], made: new Map([[guid, r.id]]), guid };
  });
}
const findOne = (w, guid, list) => { const it = readLimits(w)[list].find((d) => d.guid === guid); if (!it) refuse('model.err.gone'); return it; };
export function changeFlood(guid, ch) {
  return op((w) => {
    const it = findOne(w, guid, 'floods');
    const d = { ...it, ...('level' in ch ? { level: Number(ch.level) } : {}), ...('freeboard' in ch ? { freeboard: Number(ch.freeboard) } : {}), ...('pts' in ch ? { pts: ch.pts?.length ? cleanPts(ch.pts) : null } : {}), ...('reference' in ch ? { reference: tidy(ch.reference) } : {}) };
    checkFlood(d);
    if ('name' in ch) { const l = w.touch(it.id); l.Name = w.L(tidy(ch.name) || NAME_FLOOD); w.write(l); }
    writeFlood(w, it.id, d);
    if (!d.pts && it.pts) w.setShape(it.id, []);
    return { id: it.id, ids: [it.id] };
  });
}
export function changeUtility(guid, ch) {
  return op((w) => {
    const it = findOne(w, guid, 'utilities');
    const d = { ...it, ...('kind' in ch ? { kind: ch.kind } : {}), ...('capacity' in ch ? { capacity: Number(ch.capacity) || 0 } : {}), ...('unit' in ch ? { unit: ch.unit } : {}), ...('at' in ch ? { at: ch.at ? [Number(ch.at[0]), Number(ch.at[1])] : null } : {}), ...('reference' in ch ? { reference: tidy(ch.reference) } : {}), ...('note' in ch ? { note: tidy(ch.note, 400) } : {}) };
    if (d.kind !== it.kind && !('unit' in ch)) d.unit = UTILITY_UNITS[d.kind]?.[0] || '';
    checkUtility(d);
    if ('name' in ch) { const l = w.touch(it.id); l.Name = w.L(tidy(ch.name) || NAME_UTIL); w.write(l); }
    writeUtility(w, it.id, d);
    return { id: it.id, ids: [it.id] };
  });
}
export function removeLimits(guids) {
  return op((w) => {
    const set = new Set(guids), all = readLimits(w), list = [...all.floods, ...all.utilities].filter((d) => set.has(d.guid));
    if (list.length) w.dropProduct(list.map((d) => d.id));
    return { id: null, ids: [] };
  });
}

// ------------------------------------------------------------------------------------------------------------ the checks
/** The walls' footprints of one level in the site's axes (the plan's outline, joins mitred; a curved wall about its centre line). */
function levelFootprints(w, walls, storey) {
  const mine = walls.filter((x) => x.storey === storey && x.t > 0), real = new Map();
  try { for (const [g, poly] of wallOutlines(mine.map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, off: x.joinOff, ts: x.ts, te: x.te, fix: x.fix })))) real.set(g, poly); } catch (e) { /* own footprints */ }
  const out = [];
  for (const x of mine) {
    const o = !x.bulge ? real.get(x.guid) : null;
    const fp = o?.length >= 3 && o.every((p) => p.length === 2 && p.every(Number.isFinite)) ? o : wallFootprint({ a: x.a, b: x.b, t: x.t, bulge: x.bulge || 0 });
    if (!fp) continue;
    try { out.push(planToSite(w, storey, fp)); } catch (e) { /* skipped */ }
  }
  return out;
}
/** Levels and openings under a flood level + freeboard, where the building meets the flood area. Warnings. */
export function floodProblems(w, { walls = null, t = (k) => k, levelName = () => '', fmt = (mm) => String(round(mm / 1000, 3)) + ' m', all = null } = {}) {
  const L = all || readLimits(w);
  if (!L.floods.length) return [];
  const site = (() => { try { return readSite(w); } catch (e) { return null; } })();
  const ws = walls || readWalls(w), levels = readLevels(w), ops = (() => { try { return readOpenings(w, null, ws); } catch (e) { return []; } })();
  const out = [];
  for (const fl of L.floods) {
    const area = fl.pts || (site?.points.length >= 3 ? site.points : null), top = fl.level + fl.freeboard, fname = fl.name || t('site.sl.flood');
    const ref = fl.reference ? ' (' + fl.reference + ')' : '';
    for (const lv of levels) {
      const prints = levelFootprints(w, ws, lv.id);
      if (!prints.length) continue;
      if (area && !prints.some((p) => overlaps(p, area, 1))) continue;   // the building on this level does not meet the area
      const vars = { level: levelName(lv.id) || lv.name, floor: fmt(lv.elevation), limit: fmt(top), flood: fmt(fl.level), freeboard: fmt(fl.freeboard), name: fname + ref };
      if (lv.elevation < top - 1e-6) out.push(prob('site.flood.level', lv.guid, lv.name, t('site.sl.p.level', vars), vars));
      for (const o of ops) {
        if (o.storey !== lv.id) continue;
        const sill = lv.elevation + o.sill;
        if (sill < top - 1e-6) { const v = { ...vars, kind: t(o.kind === 'door' ? 'site.sl.door' : 'site.sl.window'), what: o.name || o.mark || o.typeName || '', sill: fmt(sill) }; out.push(prob('site.flood.sill', o.guid, v.what || v.kind, t('site.sl.p.sill', v).replace(/\s+/g, ' '), v)); }
      }
    }
  }
  return out;
}
const prob = (code, id, label, text, vars) => ({ code, severity: 'warning', part: id, msg: { key: code, vars }, text, about: [{ kind: 'element', id, label }], source: { name: 'bimcraft.site' } });

/**
 * Capacity against the model's own total. totals[kind] = { value, unit, figure } or null/absent (no calculation run). Only a total in the
 * connections' unit is compared; sums per kind and unit. Returns { problems, rows }: rows say, per kind, what was compared or why not.
 */
export function utilityProblems(w, { totals = {}, t = (k) => k, all = null } = {}) {
  const L = all || readLimits(w), problems = [], rows = [];
  for (const kind of ['water', 'sewer', 'power', 'gas']) {
    const have = L.utilities.filter((u) => u.kind === kind && u.capacity > 0);
    if (!have.length) continue;
    const tot = totals[kind] || null;
    if (!tot || !(tot.value >= 0)) { rows.push({ kind, status: 'nototal' }); continue; }
    const same = have.filter((u) => u.unit === tot.unit);
    if (!same.length) { rows.push({ kind, status: 'nototal', total: tot }); continue; }
    const cap = same.reduce((s, u) => s + u.capacity, 0), vars = { kind: t('site.sl.kind.' + kind), capacity: round(cap, 4) + ' ' + tot.unit, demand: round(tot.value, 4) + ' ' + tot.unit, figure: tot.figure || '' };
    rows.push({ kind, status: tot.value > cap + 1e-9 ? 'over' : 'ok', capacity: cap, demand: tot.value, unit: tot.unit, figure: tot.figure });
    if (tot.value > cap + 1e-9) problems.push(prob('site.utility.over', same[0].guid, vars.kind, t('site.sl.p.over', vars), vars));
  }
  return { problems, rows };
}
