/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-plot.js (MW.1047): the limits a plot carries that no line on the plan shows: the greatest height of the building, the
 * share of the plot it may cover and the floor area ratio, all typed by the person (nothing is looked up, no default limit is built
 * in; empty = not checked), and the building's own figures for them measured from the model. No DOM: bin/test-bimcraft.mjs
 * --siteconstraints runs it in Node. ADVISORY ONLY: warnings for the shell's Problems (source `bimcraft.site`), nothing is refused.
 *
 * In the IFC (survives save and reopen): a property set on the IfcSite
 *   CadCraft_SitePlot   MaxHeight (IfcLengthMeasure, the file's unit), HeightFrom (GlobalId of the level taken as the ground; empty = the
 *                       lowest level), MaxCoverage (percent, 0 to 100), MaxFloorAreaRatio (over 0, at most 50), Reference (text, 120).
 *                       A figure left empty is not written; no figures at all = no set.
 *
 *   readPlot(w) → { maxHeight (mm) | null, heightFrom, maxCoverage | null, maxRatio | null, reference }
 *   setPlot({ maxHeight, heightFrom, maxCoverage, maxRatio, reference }) → op      (one undo step; all empty removes the set)
 *   plotMeasures(w, { walls, levels }) → { siteArea_m2 | null, height: { value (mm), top: 'wall', from (level name) } | null, covered_m2 | null,
 *       coverage (percent) | null, floor_m2 | null, ratio | null, floorLevels: [names counted], notes: [keys] }
 *   plotRows(w, opts) → { limits, measures, rows: [{ key: 'height'|'coverage'|'ratio', have, limit, diff (have - limit) | null, over }] }
 *   plotProblems(w, { walls, t, fmt, levelName }) → [problem]
 *   Errors: model.err.sp.height, model.err.sp.coverage, model.err.sp.ratio
 *
 * Measures: the site area is the area of the site outline. Height: the highest top of any wall (its level's elevation + base offset +
 * its height) less the elevation of the ground level; a roof's top is NOT read, so a model with a roof carries the note `roof`. Covered
 * ground: per level the area inside the building's outer walls (all buildings on the level add up), the largest level counts; when
 * another level has a corner outside the largest one the note `jut` says upper floors that jut out are not counted. Parts outside the
 * site outline count. Floor area: the sum over the levels of that area; levels lower than the ground level are left out.
 * Sizes are compared after rounding to what is shown (height 1 mm, coverage 0.1 percent, ratio 0.01), so the dialog and Problems agree.
 */
import { op } from './model-ops.js';
import { ids, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { readSite, ensureSite, planToSite } from './model-site.js';
import { readLevels } from './model-levels.js';
import { readWalls, buildingOutlines, wallSpan } from './model-walls.js';
import { inRing, ringArea } from './sitelines/sitelines.js';

export const PLOT_PSET = 'CadCraft_SitePlot';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const tidy = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

export function readPlot(w) {
  const none = { maxHeight: null, heightFrom: '', maxCoverage: null, maxRatio: null, reference: '' };
  let site = null;
  try { site = readSite(w); } catch (e) { return none; }
  const ps = site ? w.readPset(site.id, PLOT_PSET) : null;
  if (!ps) return none;
  const h = num(ps.MaxHeight), c = num(ps.MaxCoverage), r = num(ps.MaxFloorAreaRatio);
  return {
    maxHeight: Number.isFinite(h) && h > 0 ? h * w.unitMm : null, heightFrom: tidy(ps.HeightFrom, 64),
    maxCoverage: Number.isFinite(c) && c >= 0 && c <= 100 ? c : null, maxRatio: Number.isFinite(r) && r > 0 && r <= 50 ? r : null, reference: tidy(ps.Reference),
  };
}

export function setPlot(spec = {}) {
  return op((w) => {
    const h = num(spec.maxHeight), c = num(spec.maxCoverage), r = num(spec.maxRatio);
    if (h !== null && (!Number.isFinite(h) || !(h > 0) || h > 1e6)) refuse('model.err.sp.height');
    if (c !== null && (!Number.isFinite(c) || c < 0 || c > 100)) refuse('model.err.sp.coverage');
    if (r !== null && (!Number.isFinite(r) || !(r > 0) || r > 50)) refuse('model.err.sp.ratio');
    const sid = ensureSite(w), ref = tidy(spec.reference);
    const old = w.defNamed(sid, PLOT_PSET);
    if (old) { w.touch(old.rel); deleteLine(w.api, w.mid, old.rel); w.dropTree(old.def); w._defs = null; }
    const rows = [];
    if (h !== null) rows.push(['MaxHeight', 'IFCLENGTHMEASURE', round(w.u(h), 6)]);
    if (h !== null && spec.heightFrom) rows.push(['HeightFrom', 'IFCLABEL', tidy(spec.heightFrom, 64)]);
    if (c !== null) rows.push(['MaxCoverage', 'IFCREAL', c]);
    if (r !== null) rows.push(['MaxFloorAreaRatio', 'IFCREAL', r]);
    if (rows.length && ref) rows.push(['Reference', 'IFCLABEL', ref]);
    if (rows.length) w.upsertPset(sid, PLOT_PSET, rows);
    return { id: sid, ids: [sid] };
  });
}

/** The building's outer outlines of each level, in the site's axes: [{ level, rings: [[pt]], area (mm²) }]. */
function levelOutlines(w, ws, levels) {
  const out = [];
  for (const lv of levels) {
    const mine = ws.filter((x) => x.storey === lv.id && x.t > 0);
    if (!mine.length) continue;
    let outs = [];
    try { outs = buildingOutlines(mine); } catch (e) { outs = []; }
    const rings = [];
    for (const o of outs) { try { rings.push(planToSite(w, lv.id, o.poly)); } catch (e) { /* skipped */ } }
    if (rings.length) out.push({ level: lv, rings, area: rings.reduce((s, p) => s + Math.abs(ringArea(p)), 0) });
  }
  return out;
}

export function plotMeasures(w, { walls = null, levels = null, from = undefined } = {}) {
  const notes = [], lvs = levels || readLevels(w), ws = walls || readWalls(w), plot = readPlot(w);
  if (from !== undefined) plot.heightFrom = from;   // the dialog tries a level before it is saved
  let site = null;
  try { site = readSite(w); } catch (e) { site = null; }
  const siteArea = site?.points.length >= 3 ? Math.abs(ringArea(site.points)) / 1e6 : null;
  if (siteArea === null) notes.push('nosite');
  const ground = lvs.find((l) => l.guid === plot.heightFrom) || lvs[0] || null;
  let height = null, topZ = -Infinity;
  for (const x of ws) {
    if (!(x.t > 0)) continue;
    try { const s = wallSpan(x, lvs); if (s.topZ > topZ) topZ = s.topZ; } catch (e) { /* skipped */ }
  }
  if (Number.isFinite(topZ) && ground) height = { value: topZ - ground.elevation, top: 'wall', from: ground.name };
  let roofs = 0;
  try { roofs = ids(w.api, w.mid, 'IFCROOF').length; } catch (e) { roofs = 0; }
  if (roofs) notes.push('roof');
  const per = levelOutlines(w, ws, lvs), counted = ground ? per.filter((p) => p.level.elevation >= ground.elevation - 1) : per;
  let covered = null, floor = null;
  if (per.length) {
    const big = per.reduce((a, b) => (b.area > a.area ? b : a));
    covered = big.area / 1e6;
    if (per.some((p) => p !== big && p.rings.some((r) => r.some((q) => !big.rings.some((br) => inRing(q, br) || br.some((b) => Math.hypot(b[0] - q[0], b[1] - q[1]) < 1)))))) notes.push('jut');
    floor = counted.reduce((s, p) => s + p.area, 0) / 1e6;
  }
  return {
    siteArea_m2: siteArea, height, covered_m2: covered, coverage: siteArea && covered !== null ? covered / siteArea * 100 : null,
    floor_m2: floor, ratio: siteArea && floor !== null ? floor / siteArea : null, floorLevels: counted.map((p) => p.level.name), notes,
  };
}

/** What the dialog shows and the checks use: the figure as shown (rounded), the limit and how far over (> 0) or left (< 0). */
export function plotRows(w, opts = {}) {
  const limits = readPlot(w), measures = plotMeasures(w, opts);
  return { limits, measures, rows: rowsOf(measures, limits) };
}
/** The same from figures already in hand (the dialog tries typed limits before they are saved). */
export function rowsOf(m, limits) {
  const rows = [];
  rows.push({ key: 'height', have: m.height ? Math.round(m.height.value) : null, limit: limits.maxHeight === null ? null : Math.round(limits.maxHeight), diff: m.height && limits.maxHeight !== null ? Math.round(m.height.value) - Math.round(limits.maxHeight) : null });
  const pair = (key, have, limit, d) => rows.push({ key, have: have === null ? null : d(have), limit, diff: have !== null && limit !== null ? round(d(have) - limit, 4) : null });
  pair('coverage', m.coverage, limits.maxCoverage, r1);
  pair('ratio', m.ratio, limits.maxRatio, r2);
  for (const r of rows) r.over = r.diff !== null && r.diff > (r.key === 'height' ? 1 : 0);
  return rows;
}

const prob = (code, id, label, text, vars) => ({ code, severity: 'warning', part: id, msg: { key: code, vars }, text, about: [{ kind: 'element', id, label }], source: { name: 'bimcraft.site' } });

export function plotProblems(w, { walls = null, levels = null, t = (k) => k, fmt = (mm) => String(round(mm / 1000, 3)) + ' m' } = {}) {
  const limits = readPlot(w);
  if (limits.maxHeight === null && limits.maxCoverage === null && limits.maxRatio === null) return [];
  const { measures: m, rows } = plotRows(w, { walls, levels });
  const site = readSite(w), id = site?.guid || '', ref = limits.reference ? ' (' + limits.reference + ')' : '', out = [];
  for (const r of rows) {
    if (!r.over) continue;
    const vars = r.key === 'height' ? { figure: fmt(r.have), limit: fmt(r.limit), ref } : { figure: String(r.have), limit: String(r.limit), ref };
    out.push(prob('site.plot.' + r.key, id, t('site.sp.' + r.key), t('site.sp.p.' + r.key, vars), vars));
  }
  void m;
  return out;
}
