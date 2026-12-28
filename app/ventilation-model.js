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
import { rows as needRows, ductRows, defaultRules, balance, DEFAULT_TABLE_KEY, DEFAULT_BALANCE_PCT } from './ventilation-need.js';
import { roomIs } from './living-checks.js';   // MW.1547: the app's one list of words for kitchens, bathrooms and toilets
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
export const EXHAUST_USES = ['kitchen', 'bath', 'toilet'];   // MW.1547: room kinds (living-checks.js ROOM_WORDS) whose air is exhausted
export const DEFAULT_ACH = 0.5;   // the heating load's own air changes an hour (energy-bim.js INPUTS.ach) when the project has no other

export function readSettings(w, ach = DEFAULT_ACH) {
  let ps = null;
  try { const p = ids(w.api, w.mid, 'IFCPROJECT')[0]; ps = p === undefined ? null : w.readPset(p, VENT_PSET); } catch { ps = null; }
  const parse = (s) => { try { const j = JSON.parse(String(s)); return j && typeof j === 'object' ? j : null; } catch { return null; } };
  const rules = parse(ps?.Rates) || defaultRules(ach), limits = parse(ps?.Limits) || {}, people = parse(ps?.People) || {};
  if (!rules[DEFAULT_TABLE_KEY]) Object.assign(rules, defaultRules(ach));
  const pct = parse(ps?.Balance)?.pct;   // MW.1547: the balance tolerance, %
  return { rules, limits, people, balancePct: Number.isFinite(pct) && pct >= 0 ? pct : DEFAULT_BALANCE_PCT };
}
export function settingsOp(s) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = ids(w.api, w.mid, 'IFCPROJECT')[0];
      if (p === undefined) throw Object.assign(new Error('no project'), { key: 'vent.err.noproject' });   // i18n-ignore: internal message; the error carries key vent.err.noproject for the person
      w.upsertPset(p, VENT_PSET, [['Rates', 'IFCTEXT', JSON.stringify(s.rules || {})], ['Limits', 'IFCTEXT', JSON.stringify(s.limits || {})], ['People', 'IFCTEXT', JSON.stringify(s.people || {})], ['Balance', 'IFCTEXT', JSON.stringify({ pct: s.balancePct ?? DEFAULT_BALANCE_PCT })]]);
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
      const typed = (space && String(w.readPset(space.id, USE_PSET)?.OccupancyType || '').trim()) || '', said = typed || String(name).trim();
      const use = Object.keys(settings.rules || {}).find((u) => u !== DEFAULT_TABLE_KEY && u.toLowerCase() === said.toLowerCase()) || DEFAULT_TABLE_KEY;
      const noRow = !!typed && use === DEFAULT_TABLE_KEY && typed.toLowerCase() !== DEFAULT_TABLE_KEY;   // MW.1418
      out.push({ id: key + '#' + k, name, level: lv.id, levelName: lv.name, use, saidUse: typed, noRow, areaM2: area, volumeM3: hMm > 0 ? (area * hMm) / 1000 : 0, people: Number(settings.people?.[key]) || 0, poly, space: space?.id ?? null, given: String(space?.name || '').trim(), wet: EXHAUST_USES.some((k) => roomIs(k, name, typed, space?.name)) });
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
      out.push({ id: w.guidOf(id), name: String(el.Name?.value || ''), p: [p[0], p[1]], level: storey, lps, system: sysOf.get(id) || 'supply' });
    }
  }
  return out;
}

export function ventilation(w, settings, { imperial = false } = {}) {
  const rooms = readRooms(w, settings), v = needRows(rooms, settings.rules, readTerminals(w), { balancePct: settings.balancePct });
  v.balancePct = settings.balancePct;
  const levelName = new Map(rooms.map((r) => [r.level, r.levelName]));
  v.rows.forEach((r, i) => { r.levelName = levelName.get(r.level) || ''; r.key = rooms[i].id; r.label = rooms[i].given && rooms[i].given !== r.name && !/^room( \d+)?$/i.test(rooms[i].given) ? r.name + ' (' + rooms[i].given + ')' : r.name; r.spaceGuid = rooms[i].space != null ? w.guidOf(rooms[i].space) : null; });
  v.ducts = [];
  for (const sys of SYSTEMS) {
    let c = null;
    try { c = calcDucts(w, { system: sys, imperial, opts: {} }); } catch { c = null; }
    if (c?.ok) v.ducts.push(...ductRows(c.res.segs, settings.limits, sys));
  }
  return v;
}

/** The Use of a result row as words: a use that has no rates row is named and marked (MW.1418). */
export const useText = (r, t) => (r.notes?.includes('vent.norow') ? t('vent.use.norow', { use: r.saidUse }) : r.use === DEFAULT_TABLE_KEY ? t('vent.use.all') : r.use);
/** MW.1547: a balance as words with its unit: "draws in 25 L/s", "even", "pushes out 15 L/s". */
export const balanceText = (lps, state, t, imp) => (state === 'even' ? t('vent.balance.even') : t('vent.balance.' + state, { n: U.show('airflow', Math.abs(lps), imp) + ' ' + U.mark('airflow', imp) }));
/** The balance word of a total (of the building or a level), from its own sums. */
export const totalBalanceText = (o, pct, t, imp) => balanceText(o.balance, balance(o.supply, o.ret, o.exhaust, pct).state, t, imp);
/** The column headings of the schedule, with Return and Balance after Exhaust. */
export const roomHeads = (t) => { const h = t('vent.head.rooms').split('|'); h.splice(9, 0, t('vent.head.return'), t('vent.head.balance')); return h; };
/** The schedule as CSV in the project's units (L/s and m/s, or cfm and ft/min); t = the language function. */
export function scheduleCsv(v, imp, t) {
  const q = (kind, x) => (x == null ? '' : U.show(kind, x, imp)), r1 = (x) => (Math.round(x * 10) / 10);
  const line = (a) => a.map((c) => { let s = String(c ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
  const out = [line(roomHeads(t))];
  for (const r of v.rows) out.push(line([r.name, r.levelName, useText(r, t), r1(r.areaM2), r1(r.volumeM3), r1(r.people), q('airflow', r.needLps), q('airflow', r.supplyLps), q('airflow', r.exhaustLps), q('airflow', r.returnLps), balanceText(r.balanceLps, r.balance, t, imp), r.achReached == null ? '' : r1(r.achReached), r.notes?.includes('vent.norate') ? t('vent.norate') : r.meets ? t('vent.meets') : t('vent.short', { n: q('airflow', r.shortLps) })]));
  out.push(line([t('vent.total'), '', '', '', '', '', q('airflow', v.totals.need), q('airflow', v.totals.supply), q('airflow', v.totals.exhaust), q('airflow', v.totals.ret), totalBalanceText(v.totals, v.balancePct, t, imp), '', t('vent.short.count', { n: v.totals.short })]));
  for (const [lv, o] of Object.entries(v.totals.levels)) out.push(line([t('vent.level.total'), v.rows.find((r) => String(r.level ?? '') === lv)?.levelName || '', '', '', '', '', q('airflow', o.need), q('airflow', o.supply), q('airflow', o.exhaust), q('airflow', o.ret), totalBalanceText(o, v.balancePct, t, imp), '', '']));
  out.push('', line(t('vent.head.ducts').split('|')));
  for (const d of v.ducts) out.push(line([d.size, t('vent.sys.' + d.system), q('airflow', d.flowLps), q('airspeed', d.V), d.limit ? q('airspeed', d.limit) : '', t('vent.duct.' + d.status)]));
  return out.join('\n') + '\n';
}
/** One Problem per short room, then the two findings of rooms with exhaust (MW.1547); source bimcraft.mep.ventilation, kind check. */
export function problemsOf(v, t, imp) {
  const air = (lps) => U.show('airflow', lps, imp) + ' ' + U.mark('airflow', imp);
  const found = v.rows.flatMap((r) => (r.findings || []).map((f) => {
    const list = f === 'return' ? r.air.filter((a) => a.kind === 'return') : r.air;
    const terminals = list.map((a) => (a.name || t('vent.terminal')) + ' (' + t('vent.sys.' + a.kind) + ' ' + air(a.lps) + ')').join(', ');
    const name = r.label || r.name, vars = f === 'return' ? { name, total: air(r.returnLps), terminals }
      : { name, supply: air(r.supplyLps), ret: air(r.returnLps), exhaust: air(r.exhaustLps), surplus: air(r.balanceLps), terminals: terminals || t('vent.none') };
    const about = [...list.map((a) => ({ kind: 'element', id: a.id, label: a.name || t('vent.terminal') })), ...(!list.length && r.spaceGuid ? [{ kind: 'element', id: r.spaceGuid, label: name }] : [])];   // the room only when no terminal: a picked room makes Delete refuse the pick
    return { code: 'vent.' + f, severity: 'warning', part: String(r.key), msg: { key: 'vent.find.' + f, vars: {} }, text: t('vent.find.' + f, vars), about, guids: about.map((a) => a.id), source: { name: 'bimcraft.mep.ventilation' } };
  }));
  return v.rows.filter((r) => !r.meets).map((r) => ({
    code: 'vent.short', severity: 'warning', part: String(r.key), msg: { key: 'vent.problem', vars: {} },
    text: t('vent.problem', { name: r.name, n: U.show('airflow', r.shortLps, imp), need: U.show('airflow', r.needLps, imp) }), about: [{ kind: 'room', id: String(r.key), label: r.name }], source: { name: 'bimcraft.mep.ventilation' },
  })).concat(found);
}
