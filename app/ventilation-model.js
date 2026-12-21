/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ventilation-model.js : reads the rooms and air terminals of an open model for the Ventilation tab, keeps the rates table and the duct speed limits in
 * the model (one property set on the project), and writes the schedule as CSV (MW.574 lane 2). The sums are ventilation-need.js's; the duct speeds are
 * calcDucts's own (mep-calc.js), not worked out again here. No rate is built in: a new model has the one row "all rooms" with the air changes the heating load uses.
 *
 *   readSettings(w) → { rules: { use: rule }, limits: { supply, return, exhaust, outside } (m/s), people: { 'level|room': n } }
 *   settingsOp(settings) → a model op (ONE undo step) that keeps the settings on the project
 *   readRooms(w, settings) · readTerminals(w) → the inputs of ventilation-need.js rows()
 *   ventilation(w, settings, { imperial }) → { rows, totals, outsideTerminals, ducts: [rows per system] }
 *   scheduleCsv(v, imp) · problemsOf(v, t)
 */
import { rows as needRows, ductRows, defaultRules, DEFAULT_TABLE_KEY } from './ventilation-need.js';
import { calcDucts, CALC_PSET } from './mep-calc.js';
import { readLevels } from './model-levels.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { USE_PSET } from './load-takedown-read.js';   // MW.1024: one home for a room's use
import { worldOf } from './mep-model.js';
import { readPorts } from './mep/ports.js';
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';
import * as U from './mep-calc-units.js';

export const VENT_PSET = 'CadCraft_Ventilation';
export const SYSTEMS = ['supply', 'return', 'exhaust', 'outside'];
export const DEFAULT_ACH = 0.5;   // the heating load's own air changes an hour (energy-bim.js INPUTS.ach) when the project has no other

export function readSettings(w, ach = DEFAULT_ACH) {
  let ps = null;
  try { const p = ids(w.api, w.mid, 'IFCPROJECT')[0]; ps = p === undefined ? null : w.readPset(p, VENT_PSET); } catch { ps = null; }
  const parse = (s) => { try { const j = JSON.parse(String(s)); return j && typeof j === 'object' ? j : null; } catch { return null; } };
  const rules = parse(ps?.Rates) || defaultRules(ach), limits = parse(ps?.Limits) || {}, people = parse(ps?.People) || {};
  if (!rules[DEFAULT_TABLE_KEY]) Object.assign(rules, defaultRules(ach));
  return { rules, limits, people };
}
export function settingsOp(s) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = ids(w.api, w.mid, 'IFCPROJECT')[0];
      if (p === undefined) throw Object.assign(new Error('no project'), { key: 'vent.err.noproject' });   // i18n-ignore: internal message; the error carries key vent.err.noproject for the person
      w.upsertPset(p, VENT_PSET, [['Rates', 'IFCTEXT', JSON.stringify(s.rules || {})], ['Limits', 'IFCTEXT', JSON.stringify(s.limits || {})], ['People', 'IFCTEXT', JSON.stringify(s.people || {})]]);
      return { id: p, ids: [p] };
    });
  };
}

const areaOf = (poly) => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a) / 2; };
const inPoly = (p, poly) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > p[1]) !== (poly[j][1] > p[1]) && p[0] < (poly[j][0] - poly[i][0]) * (p[1] - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) inside = !inside; return inside; };
/** Rooms of every level: world outline (mm), area (m²), volume = area × the level's height (to the next level up; none → 0 and the row says so). */
export function readRooms(w, settings = { rules: {}, people: {} }) {
  const out = [], cache = new Map();
  let levels = [];
  try { levels = readLevels(w); } catch { return out; }
  let spaces = [];
  try { spaces = readDerived(w).spaces || []; } catch { spaces = []; }
  levels.forEach((lv, i) => {
    let loops = null;
    try { loops = storeyLoops(w, lv.id); } catch { return; }
    const up = levels[i + 1], hMm = lv.height || (up ? up.elevation - lv.elevation : 0), toWorld = worldOf(w, lv.id, cache);
    (loops.rooms || []).forEach((r, k) => {
      const poly = (r.poly || []).map((p) => toWorld([p[0], p[1], 0]).slice(0, 2));
      if (poly.length < 3) return;
      const name = r.name || 'Room ' + (out.length + 1), area = areaOf(poly) / 1e6, key = lv.id + '|' + name;
      // MW.1024: the room's own Use (Room tool, Properties, load takedown) says which table row applies; a room with none goes by its name, as before
      const space = spaces.find((x) => x.storey === lv.id && x.seed && inPoly(x.seed, r.poly || []));
      const said = (space && String(w.readPset(space.id, USE_PSET)?.OccupancyType || '').trim()) || String(name).trim();
      const use = Object.keys(settings.rules || {}).find((u) => u !== DEFAULT_TABLE_KEY && u.toLowerCase() === said.toLowerCase()) || DEFAULT_TABLE_KEY;
      out.push({ id: key + '#' + k, name, level: lv.id, levelName: lv.name, use, areaM2: area, volumeM3: hMm > 0 ? (area * hMm) / 1000 : 0, people: Number(settings.people?.[key]) || 0, poly });
    });
  });
  return out;
}
/** Air terminals with an AirflowLps: world point, level, system (from the terminal's duct port; supply when it has none). */
export function readTerminals(w) {
  const out = [], cache = new Map(), sysOf = new Map();
  try { for (const p of readPorts(w)) if (p.kind === 'duct' && p.system && !sysOf.has(p.owner)) sysOf.set(p.owner, p.system); } catch { /* no ports: every terminal counts as supply */ }
  let so = null;
  try { so = w.storeyOf(); } catch { return out; }
  for (const c of ['IFCAIRTERMINAL', 'IFCFLOWTERMINAL']) {
    let list = [];
    try { list = ids(w.api, w.mid, c); } catch { continue; }
    for (const id of list) {
      let lps = 0;
      try { lps = Number(w.readPset(id, CALC_PSET)?.AirflowLps) || 0; } catch { lps = 0; }
      if (!(lps > 0)) continue;
      const storey = so.get(id), st = storey ? w.api.GetLine(w.mid, storey, false) : null, el = w.api.GetLine(w.mid, id, false);
      if (!st?.ObjectPlacement || !el?.ObjectPlacement) continue;
      const M = w.relMatrix(st.ObjectPlacement.value, el.ObjectPlacement.value), p = worldOf(w, storey, cache)([M[12], M[13], 0]);
      out.push({ id: w.guidOf(id), p: [p[0], p[1]], level: storey, lps, system: sysOf.get(id) || 'supply' });
    }
  }
  return out;
}

export function ventilation(w, settings, { imperial = false } = {}) {
  const rooms = readRooms(w, settings), v = needRows(rooms, settings.rules, readTerminals(w));
  const levelName = new Map(rooms.map((r) => [r.level, r.levelName]));
  v.rows.forEach((r, i) => { r.levelName = levelName.get(r.level) || ''; r.key = rooms[i].id; });
  v.ducts = [];
  for (const sys of SYSTEMS) {
    let c = null;
    try { c = calcDucts(w, { system: sys, imperial, opts: {} }); } catch { c = null; }
    if (c?.ok) v.ducts.push(...ductRows(c.res.segs, settings.limits, sys));
  }
  return v;
}

/** The schedule as CSV in the project's units (L/s and m/s, or cfm and ft/min); t = the language function. */
export function scheduleCsv(v, imp, t) {
  const q = (kind, x) => (x == null ? '' : U.show(kind, x, imp)), r1 = (x) => (Math.round(x * 10) / 10);
  const line = (a) => a.map((c) => { let s = String(c ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
  const out = [line(t('vent.head.rooms').split('|'))];
  for (const r of v.rows) out.push(line([r.name, r.levelName, r.use === DEFAULT_TABLE_KEY ? t('vent.use.all') : r.use, r1(r.areaM2), r1(r.volumeM3), r1(r.people), q('airflow', r.needLps), q('airflow', r.supplyLps), q('airflow', r.exhaustLps), r.achReached == null ? '' : r1(r.achReached), r.meets ? t('vent.meets') : t('vent.short', { n: q('airflow', r.shortLps) })]));
  out.push(line([t('vent.total'), '', '', '', '', '', q('airflow', v.totals.need), q('airflow', v.totals.supply), q('airflow', v.totals.exhaust), '', t('vent.short.count', { n: v.totals.short })]));
  for (const [lv, o] of Object.entries(v.totals.levels)) out.push(line([t('vent.level.total'), v.rows.find((r) => String(r.level ?? '') === lv)?.levelName || '', '', '', '', '', q('airflow', o.need), q('airflow', o.supply), q('airflow', o.exhaust), '', '']));
  out.push('', line(t('vent.head.ducts').split('|')));
  for (const d of v.ducts) out.push(line([d.size, t('vent.sys.' + d.system), q('airflow', d.flowLps), q('airspeed', d.V), d.limit ? q('airspeed', d.limit) : '', t('vent.duct.' + d.status)]));
  return out.join('\n') + '\n';
}
/** One Problem per short room (source bimcraft.mep.ventilation, kind check). */
export function problemsOf(v, t, imp) {
  return v.rows.filter((r) => !r.meets).map((r) => ({
    code: 'vent.short', severity: 'warning', part: String(r.key), msg: { key: 'vent.problem', vars: {} },
    text: t('vent.problem', { name: r.name, n: U.show('airflow', r.shortLps, imp), need: U.show('airflow', r.needLps, imp) }), about: [{ kind: 'room', id: String(r.key), label: r.name }], source: { name: 'bimcraft.mep.ventilation' },
  }));
}
