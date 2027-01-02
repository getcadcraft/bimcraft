/* SPDX-License-Identifier: Apache-2.0 */
/**
 * schedule-data.js — every model schedule of an open file in one call, without the page (0.10 BK.61, BK.39; session
 * bk-r3-schedules-10). No DOM: the assistant tools (schedule-agents.js) use it in the headless core, and
 * bin/test-bimcraft.mjs --schedules runs it in Node. It is wiring only: each schedule is made by the module that owns it
 * (model-schedule.js, quantity-schedules.js, finishes-model.js, classify-schedule.js), measured by the project's method.
 * In the window the Schedules panel's own list is used instead (model-ui.js scheduleData through extend()), which also has what
 * other extensions add (the layers and lumber lists).
 *
 *   modelSchedules(ed, { units, t, countBy }) → { all: { key: schedule }, snap, w, loopsFor }
 *   withTables(all, snap) → all, each schedule that is rows of elements gaining `table` (schedule-layouts.js describeSchedule)
 *   withSetups(all, setups, { w, snap, units, t, project }) → all + one entry 'setup:<id>' per saved set-up, laid out
 *   underStandard(all, { units, t, project }) → all, the plain schedules laid out by the office standard when one is set
 */
import { ModelWriter } from './model-write.js';
import { hiddenFor as designHidden } from './design-options.js';   // MW.286
import { ids as idsOf, val } from './ifc-util.js';
import { snapshotModel, loopsOf } from './model-ops.js';
import { fmtLen, fmtArea, unitMark, isMetric } from './model-units.js';
import { schedules } from './model-schedule.js';
import { stretchTakeoff } from './stretch-read.js';   // MW.55
import { furnitureSchedule, withModelColumns } from './schedule-model-cells.js';   // MW.860: materials, sizes and the furniture schedule
import { shapeWords } from './shape-words.js';   // MW.1655
import { quantitySchedules, floorInputs, ceilingInputs, beamblockInputs, floorFallsInputs, regionInputs, grossSideReader, measureCtx } from './quantity-schedules.js';
import { readMethodSetting } from './quantity-method.js';
import { readMaterials } from './project-materials.js';
import { readProjectClassification, effectiveCodes } from './classify-model.js';
import { systemById } from './classify/classify.js';   // MW.1147: a system's name for the Group by list
import { addClassificationColumns, offerClassGroups, CLS_PREFIX } from './classify-schedule.js';
import { readFinishes, finishSchedules } from './finishes-model.js';
import { revealLength } from './opening-heads.js';   // MW.266
import { readCurtains, curtainSchedule } from './curtains-model.js';   // 0.13 MW.54
import { readWallFinishes, finishRows as wallFinishRows, finishSchedules as wallFinishSchedules } from './finishes/wall-finishes.js';   // 0.10 BK.130
import { layerInputs, layerQuantities, layerSchedule } from './layer-quantities.js';
import { describeSchedule, withProps, formulaColumns, layOut, classGrouped, flat, officeStandard, fmtVol } from './schedule-layouts.js';

export const FINISH_KEYS = ['roomfinishes', 'wallfinishes', 'zonefinishes', 'finishtotals', 'finishmaterials', 'wallpaper', 'curtains'];   // wallpaper (0.13 MW.53): only when a finish is sold in rolls; curtains (0.13 MW.54): only when a window has a curtain or blind
/** 0.11 BK.130 (bim-core-11): the wall-face finish schedules (only present when the file has wall finishes). */
export const WALLFACE_KEYS = ['wfaces', 'wfacetotals', 'wfacerooms'];

/** 0.14 MW.220: the tiled zones drawn on wall faces, for the Finishing materials schedule. */
function tiledFaces(w, t) {
  try {
    const wd = readWallFinishes(w);
    if (!(wd.faces || []).length) return [];
    const R = wallFinishRows(w, wd), wallId = new Map(R.walls.map((x) => [x.guid, x.id]));
    const room = (key) => { const r = R.rooms.get(key); return r ? (r.number ? r.number + ' ' : '') + (r.name || '') : t('wfin.noroom'); };
    return R.rows.filter((r) => !r.lost && r.materials).map((r) => ({ room: room(r.room), name: r.typeName, net: r.net, materials: r.materials, ids: wallId.has(r.wall) ? [wallId.get(r.wall)] : [] }));
  } catch (e) { console.error(e); return []; }
}
/** MW.266: the reveals of wall openings in Quantities by finish, a line per finish named: the outline less the sill, times the reveal's depth (blank = the wall's thickness). */
function addReveals(sc, snap, { fmtArea, t }) {
  const by = new Map();
  for (const w of snap.walls) {
    for (const o of w.holes || []) {
      if (!o.reveal) continue;
      const g = by.get(o.reveal.finish) || { area: 0, ids: new Set() };
      g.area += revealLength(o.head, o.width, o.height) * (o.reveal.depth || w.t); g.ids.add(w.id); by.set(o.reveal.finish, g);
    }
  }
  if (!sc || !by.size) return;
  let all = sc.vals.reduce((s, v) => s + (v[2] || 0), 0);
  const n = sc.head.length, pad = (list) => [...list, ...Array(n - list.length).fill('')];
  for (const [name, g] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) {
    sc.rows.push(pad([name, t('wshape.sch.reveals'), fmtArea(g.area)]));
    sc.vals.push(Array.from({ length: n }, (x, i) => (i === 2 ? g.area : null)));
    sc.ids.push([...g.ids]);
    all += g.area;
  }
  sc.total[2] = fmtArea(all);
}
/** The four finish schedules of an open model (finishes-model.js), in the units and by the method given. */
export function finishSet(w, snap, loopsFor, { units, t, measure = null }) {
  const doc = readFinishes(w);
  const r = finishSchedules(doc, snap, loopsFor, { fmtLen: (mm) => fmtLen(mm, units), fmtArea: (mm2) => fmtArea(mm2, units), fmtVol: (mm3) => fmtVol(mm3, units), t, unit: unitMark(units), measure, faces: tiledFaces(w, t) });
  try { const c = curtainSchedule(readCurtains(w), r.data.rooms, { fmtLen: (mm) => fmtLen(mm, units), t, unit: unitMark(units), own: snap.ownUnits }); if (c) r.curtains = c; } catch (e) { console.error(e); }
  addReveals(r.finishtotals, snap, { fmtArea: (mm2) => fmtArea(mm2, units), t });   // MW.266
  const out = {};
  for (const k of FINISH_KEYS) if (r[k]) out[k] = r[k];
  Object.defineProperty(out, 'data', { value: r.data, enumerable: false });
  Object.defineProperty(out, 'doc', { value: doc, enumerable: false });
  return out;
}

export function modelSchedules(ed, { units = 'mm', t, countBy = 'reported' } = {}) {
  const snap = snapshotModel(ed), w = new ModelWriter(ed.W, ed.api, ed.mid);
  let gone = new Set();
  try {   // MW.286: schedules count the primary option of every design-option set; elements of the other options are left out
    const hid = gone = designHidden(w, {}, { rev: ed.mid + ':' + (ed.changes?.length ?? 0) + ':' + (ed.undone?.length ?? 0) });
    if (hid.size) { snap.walls = snap.walls.filter((x) => !hid.has(x.guid)); snap.openings = snap.openings.filter((x) => !hid.has(x.guid) && !hid.has(x.wallGuid)); }
  } catch (e) { /* no options: nothing is left out */ }
  const loops = new Map();
  const loopsFor = (id) => { if (!loops.has(id)) { let L = null; try { L = loopsOf(ed, id); } catch (e) { L = null; } loops.set(id, L); } return loops.get(id); };
  const roomLoops = new Map();
  for (const l of snap.levels) if ((snap.derived?.spaces || []).some((x) => x.storey === l.id)) { const L = loopsFor(l.id); if (L) roomLoops.set(l.id, L); }
  const measure = measureCtx(snap, readMethodSetting(w).method, t);
  let mats = [];
  try { mats = readMaterials(w); } catch (e) { mats = []; }
  const byId = new Map(mats.map((m) => [m.id, m.name]));
  const opts = { fmtLen: (mm) => fmtLen(mm, units), fmtArea: (mm2) => fmtArea(mm2, units), t, unit: unitMark(units), countBy, sideOf: grossSideReader(w), measure, metric: isMetric(units) };
  const all = schedules(snap, roomLoops, opts);
  for (const k of ['doors', 'windows', 'walls', 'rooms']) all[k].title = t('model.sch.' + k);
  const shown = (list, guidOf = (x) => x.guid) => (gone.size ? list.filter((x) => !gone.has(guidOf(x))) : list);   // MW.286: the floor, ceiling and framing quantities leave out what a not-primary option holds, too
  shapeWords();
  Object.assign(all, quantitySchedules(snap, { ...opts, floors: shown(floorInputs(w, snap, loopsFor)), ceilings: shown(ceilingInputs(w, snap, loopsFor)), stretch: shown(stretchTakeoff(w, snap, loopsFor), (x) => x.c?.guid), beamblock: shown(beamblockInputs(w, snap, loopsFor)), floorfalls: shown(floorFallsInputs(w)), groundregions: shown(regionInputs(w)), matName: (l) => byId.get(l?.materialId) || null }));
  Object.assign(all, finishSet(w, snap, loopsFor, { units, t, measure }));
  // 0.10 BK.130 (bim-finishes-10, landed by bim-core-10): the wall-face finishes (zones, totals by finish, by room), only when the file has wall finishes.
  // Under their own keys: wallfinishes / finishtotals are the room-finish schedules above.
  try {
    const wd = readWallFinishes(w);
    if ((wd.finishes || []).length || Object.keys(wd.walls || wd.faces || {}).length) {
      const wf = wallFinishSchedules(wd, w, { fmtLen: (mm) => fmtLen(mm, units), fmtArea: (mm2) => fmtArea(mm2, units), fmtVol: (mm3) => fmtVol(mm3, units), t, unit: unitMark(units) });
      all.wfaces = wf.wallfinishes; all.wfacetotals = wf.wallfinishtotals; all.wfacerooms = wf.wallfinishrooms;
    }
  } catch (e) { /* a file without wall finishes */ }
  // the per-layer areas and volumes of every layered type in use: the one function for them (layer-quantities.js, bk-r3-types-10)
  try { const li = layerInputs(w, snap, loopsFor); all.layers = layerSchedule(layerQuantities(snap, { ...li, measure, countBy, t, units }), { ...opts }); } catch (e) { /* a file with nothing layered */ }
  try { all.furniture = furnitureSchedule(ed, { t, fmtLen: opts.fmtLen, unit: opts.unit, levels: snap.levels }); } catch (e) { console.error(e); }   // MW.860
  try { withModelColumns(all, ed, { t, fmtLen: opts.fmtLen, unit: opts.unit }); } catch (e) { console.error(e); }
  try {
    const rec = readProjectClassification(w);
    if (rec.systems.length) offerClassGroups(all, { systems: rec.systems.map((s) => ({ id: s, name: systemById(s)?.name || s })), codes: (sys) => effectiveCodes(w, sys) });   // MW.1147
    if (rec.schedules && rec.systems.length) addClassificationColumns(all, { systems: rec.systems, codes: (sys) => effectiveCodes(w, sys), label: (s) => s, varies: t('classify.varies') });
  } catch (e) { /* no classification in this file */ }
  return { all, snap, w, loopsFor };
}

const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, configurable: true, writable: true });
export function withTables(all, snap) {
  for (const [k, sc] of Object.entries(all)) {
    if (!sc || k.startsWith('setup:') || sc.table) continue;
    if (!sc.title) { try { sc.title = sc.title || ''; } catch (e) { /* frozen */ } }
    const table = describeSchedule(k, sc, snap);
    if (table) hide(sc, 'table', table);
  }
  return all;
}
/** FX.643 (2026-12-05): the language key of a schedule's name when the schedule carries no title of its own. The structural and framing schedules
 *  have their names under their own groups, so `'model.sch.' + kind` put the raw key on screen (Project Browser, sheets, the CSV file name). */
const SCHED_NAME_KEYS = { envelope: 'env.title', roomloads: 'rl.title', roomloadsdetail: 'rl.detail.title', lintels: 'wshape.sch.lintels', lumber: 'res.fr.sch.lumber', columns: 'struct.sch.columns', beams: 'struct.sch.beams', footings: 'struct.sch.footings' };
export const schedNameKey = (kind) => SCHED_NAME_KEYS[kind] || 'model.sch.' + kind;
export const projectName = (w) => { try { const id = idsOf(w.api, w.mid, 'IFCPROJECT')[0]; const l = id ? w.api.GetLine(w.mid, id, false) : null; return String(val(l?.LongName) || val(l?.Name) || ''); } catch (e) { return ''; } };
/** One saved set-up filled from the model: the laid-out lines, what the office standard set, and the property columns that found nothing. */
/** A set-up that names its columns still shows every formula column: the ones its list does not name go at the end. */
const withFormulaIds = (columns, table, from) => [...columns, ...table.cols.slice(from).map((c) => c.id).filter((id) => !columns.includes(id))];
export function fillSetup(all, setup, { w, units, t, project = '', standard = officeStandard() }) {
  const src = all[setup.source];
  if (!src || !src.table) return null;
  const base0 = { ...src.table, title: setup.name };
  const split = typeof setup.layout?.groupBy === 'string' && setup.layout.groupBy.startsWith(CLS_PREFIX) ? classGrouped(base0, setup.layout, t).table : base0;   // MW.1147: rows split by code before the property columns are read
  const p = withProps(split, setup.props, w, { yes: t('sched.yes'), no: t('sched.no'), varies: t('sched.varies'), units, words: { units: t('sched.fx.cell.units'), zero: t('sched.fx.cell.zero'), value: t('sched.fx.cell.value'), error: t('sched.fx.cell.error') } });
  const f = formulaColumns(p.table, setup.formulas, { units, t });   // MW.203
  const layout = setup.layout?.columns && setup.formulas?.length ? { ...setup.layout, columns: withFormulaIds(setup.layout.columns, f.table, p.table.cols.length) } : setup.layout;
  const r = layOut(f.table, layout, { units, t, project, standard, w });
  return { laid: r.laid, from: r.from, layout: r.layout, table: f.table, empty: p.empty, read: p.read, formulaErrors: f.errors };
}
export function withSetups(all, setups, ctx) {
  for (const s of setups || []) {
    const f = fillSetup(all, s, ctx);
    if (!f) continue;
    const sc = flat(f.laid);
    hide(sc, 'table', f.table); hide(sc, 'setup', s); hide(sc, 'filled', f);
    all['setup:' + s.id] = sc;
  }
  return all;
}
/** With an office standard set, the plain schedules take it too (whoever opens them): head, rows and total become the laid-out ones. */
export function underStandard(all, { units, t, project = '', standard = officeStandard(), w = null }) {
  for (const [k, sc] of Object.entries(all)) {
    if (!sc || !sc.table || k.startsWith('setup:')) continue;
    if (sc.plain) { Object.assign(sc, sc.plain); hide(sc, 'plain', null); hide(sc, 'laid', null); hide(sc, 'standard', null); }   // a schedule kept from the last reading: as it was first
    if (!Object.keys(standard).length) continue;
    const r = layOut(sc.table, {}, { units, t, project, standard, w });
    if (!Object.keys(r.from).length) continue;
    const f = flat(r.laid);
    hide(sc, 'plain', { head: sc.head, rows: sc.rows, total: sc.total, ids: sc.ids, nums: sc.nums, csvHead: sc.csvHead, csvRows: sc.csvRows });
    sc.head = f.head; sc.rows = f.rows; sc.total = f.total; sc.ids = f.ids; sc.nums = r.laid.lines.filter((l) => l.kind !== 'total').map((l) => l.vals);
    if (sc.csvHead) { sc.csvHead = undefined; sc.csvRows = undefined; }
    hide(sc, 'laid', r.laid); hide(sc, 'standard', r.from);
  }
  return all;
}
