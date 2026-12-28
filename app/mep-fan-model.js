/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-fan-model.js — what a person types for a duct system's fan curve and duct heat (FX.1215, key bf-fan-point), kept in the file, and the one
 * function that works the three results out from a calcDucts result. DOM-free; the panel (mep-fan-ui.js) and the assistant tool
 * (mep-fan-agents.js) both call `fanResults`, so there is one copy of the figures.
 *
 *   Where it is kept (an optional key; older builds ignore it): the system's own fan or air handler, property `DuctCalc` (JSON text) of
 *   `CadCraft_MepCalc`; when the system has no such equipment at its start, the project, pset `CadCraft_DuctCalc` property `Systems`.
 *   The JSON holds every system of the holder by name: { "supply": { fan: {...}, heat: {...} } }. Units inside: L/s, Pa, percent, °C, mm, W/(m·K).
 *
 *   readDuctCalc(w, system, holderGuid) → { fan, heat }      cleaned: untrusted file data never throws and never exceeds its bounds
 *   ductCalcOp(system, holderGuid, settings) → a model op     ONE undo step
 *   fanResults(r, settings, { imperial? }) → { fan, balance, heat, problems }
 */
import { ModelWriter } from './model-write.js';
import { elementByGuid } from './mep-model.js';
import { ids } from './ifc-util.js';
import { cleanFan, workingPoint, balance, compareFans } from './mep/duct-fan.js';
import { heatAlong, HEAT_DEFAULTS } from './mep/duct-heat.js';

export const PSET = 'CadCraft_MepCalc', PROP = 'DuctCalc', PROJECT_PSET = 'CadCraft_DuctCalc', PROJECT_PROP = 'Systems';
const fin = (x, lo, hi) => { if (x === null || x === undefined || x === '' || typeof x === 'boolean') return null; const v = typeof x === 'number' ? x : Number(x); return Number.isFinite(v) && v >= lo && v <= hi ? v : null; };

/** A system's settings, whatever the file held → the clean shape (every field optional). */
export function cleanSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  const f = o.fan && typeof o.fan === 'object' ? o.fan : {}, h = o.heat && typeof o.heat === 'object' ? o.heat : {};
  const points = (Array.isArray(f.points) ? f.points : []).slice(0, 60).map((p) => [fin(p?.[0], 0, 1e7), fin(p?.[1], 0, 1e6)]).filter((p) => p[0] !== null && p[1] !== null);
  const runs = {};
  if (h.runs && typeof h.runs === 'object') for (const [k, v] of Object.entries(h.runs).slice(0, 3000)) {
    if (typeof k !== 'string' || k.length > 64 || !v || typeof v !== 'object') continue;
    const e = { insMm: fin(v.insMm, 0, 500), insK: fin(v.insK, 0.005, 5), ambientC: fin(v.ambientC, -90, 150) };
    if (e.insMm !== null || e.insK !== null || e.ambientC !== null) runs[k] = Object.fromEntries(Object.entries(e).filter(([, x]) => x !== null));
  }
  const candidates = (Array.isArray(o.candidates) ? o.candidates : []).slice(0, 6).filter((c) => c && typeof c === 'object').map((c) => ({
    name: String(c.name ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, 60),
    points: (Array.isArray(c.points) ? c.points : []).slice(0, 60).map((p) => [fin(p?.[0], 0, 1e7), fin(p?.[1], 0, 1e6)]).filter((p) => p[0] !== null && p[1] !== null),
    shutoffPa: fin(c.shutoffPa, 0, 1e6) ?? 0, effPct: fin(c.effPct, 0, 100) ?? 0 }));
  return {
    fan: { points, shutoffPa: fin(f.shutoffPa, 0, 1e6) ?? 0, effPct: fin(f.effPct, 0, 100) ?? 0, termDpPa: fin(f.termDpPa, 0, 1e5) ?? 0 },
    candidates,
    heat: { supplyC: fin(h.supplyC, -90, 150), ambientC: fin(h.ambientC, -90, 150), insMm: fin(h.insMm, 0, 500) ?? 0, insK: fin(h.insK, 0.005, 5), filmOut: fin(h.filmOut, 0.5, 100),
      maxDevK: fin(h.maxDevK, 0.1, 100), runs },
  };
}

const parse = (text) => { try { const j = JSON.parse(String(text)); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } };
const holderId = (w, guid) => (guid ? elementByGuid(w, guid) : null);
const projectId = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0]; } catch { return undefined; } };

export function readDuctCalc(w, system, holderGuid) {
  let all = {};
  try {
    const id = holderId(w, holderGuid);
    if (id) all = parse(w.readPset(id, PSET)?.[PROP]);
    else { const p = projectId(w); if (p !== undefined) all = parse(w.readPset(p, PROJECT_PSET)?.[PROJECT_PROP]); }
  } catch { all = {}; }
  return cleanSettings(Object.prototype.hasOwnProperty.call(all, system) ? all[system] : {});
}

/** The op that keeps one system's settings (the other systems of the same holder are kept as they are). */
export function ductCalcOp(system, holderGuid, settings) {
  const clean = cleanSettings(settings);
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const id = holderId(w, holderGuid) ?? projectId(w);
      if (id === undefined || id === null) throw Object.assign(new Error('no holder'), { key: 'fanpt.err.noholder' });
      const onElement = !!holderId(w, holderGuid);
      const [pset, prop] = onElement ? [PSET, PROP] : [PROJECT_PSET, PROJECT_PROP];
      const all = parse(w.readPset(id, pset)?.[prop]);
      all[String(system).slice(0, 20)] = clean;
      w.upsertPset(id, pset, [[prop, 'IFCTEXT', JSON.stringify(all)]]);
      return { id, ids: [id] };
    });
  };
}

/**
 * The three results from a calcDucts result `r` (ok, res, attrs, toFan) and the settings. `over` replaces parts of the settings (the assistant tool).
 * fan: workingPoint's answer, or { ok: false, key } when no curve is typed; balance: balance()'s table; heat: heatAlong()'s answer.
 */
/** A terminal's name for a table: its tag (D-1), else its name, else the end of its id. `w` reads the model; any failure gives the id. */
export function terminalLabels(w, guids) {
  const out = new Map();
  for (const g of guids) {
    let label = String(g).slice(-6);
    try { const id = elementByGuid(w, g), l = id ? w.api.GetLine(w.mid, id) : null; label = l?.Tag?.value || l?.Name?.value || label; } catch { /* keep the id's end */ }
    out.set(g, String(label).slice(0, 40));
  }
  return out;
}

export function fanResults(r, settings, labels = null) {
  const s = cleanSettings(settings);
  const res = labels ? { ...r.res, terminals: r.res.terminals.map((t) => ({ ...t, label: labels.get(t.label) || t.label })) } : r.res;
  const reached = res.terminals.filter((t) => t.reached !== false);
  // MW.1247: with a terminal's own pressure the index path is found again with the fold's value for the others
  const pPa = reached.some((t) => Number.isFinite(t.termPa)) ? Math.max(...reached.map((t) => (t.dp || 0) + (Number.isFinite(t.termPa) ? t.termPa : s.fan.termDpPa || 0))) + (Number(res.opts?.equipDp) || 0) : (res.fanPa || 0) + (s.fan.termDpPa || 0);
  const design = { qLps: reached.reduce((a, t) => a + (t.lps || 0), 0), pPa };
  const typed = s.fan.points.length > 0 || s.fan.shutoffPa > 0;
  const fan = typed ? workingPoint(s.fan, design) : { ok: false, key: 'fan.none' };
  const bal = balance(res, { fan: typed && !cleanFan(s.fan).error ? cleanFan(s.fan) : null, termDpPa: s.fan.termDpPa });
  const heat = Number.isFinite(s.heat.supplyC) && Number.isFinite(s.heat.ambientC)
    ? heatAlong(res, { attrs: r.attrs || {}, toFan: !!r.toFan, s: { ...s.heat, insK: s.heat.insK ?? HEAT_DEFAULTS.insK, filmOut: s.heat.filmOut ?? HEAT_DEFAULTS.filmOut } })
    : { ok: false, key: 'heat.notemps' };
  const compare = s.candidates.length ? compareFans(s.candidates, design) : { rows: [], best: -1, chart: { fans: [], system: [], top: 0 } };
  return { settings: s, fan, balance: bal, heat, compare, problems: fanProblems({ fan, heat, bal, toFan: !!r.toFan }, r) };
}

/** Problems for the ⚠ panel (source `bimcraft.mep.ducts`, the same list the duct check posts). Words are English: the panel takes `text`. */
export function fanProblems({ fan, heat, toFan }, r, fmt = {}) {
  const out = [], P = (code, severity, text, extra = {}) => ({ code, severity, part: extra.part || code, msg: { key: 'eg.' + code, vars: {} }, text, about: extra.about || [], source: { name: 'bimcraft.mep.ducts' }, ...(extra.req ? { req: extra.req } : {}), ...(extra.found ? { found: extra.found } : {}) });
  const q = fmt.airflow || ((x) => Math.round(x * 10) / 10 + ' L/s'), dt = fmt.delta || ((x) => Math.round(x * 10) / 10 + ' K');
  if (fan?.ok) {
    if (fan.status === 'short') out.push(P('fan.short', 'warning', 'The fan curve you typed lies under the duct system\'s curve: the fan cannot reach the system. Type the curve again or choose a stronger fan.'));
    else if (fan.status === 'beyond') out.push(P('fan.beyond', 'warning', 'The duct system needs more air than the fan curve was typed for (the curve ends at ' + q(fan.curve.qMax) + '): type the rest of the curve.'));
    else {
      const dev = fan.pct - 100;
      if (Math.abs(dev) > 10) out.push(P('fan.off', 'warning', 'The fan would deliver ' + q(fan.q) + ', ' + Math.round(Math.abs(dev)) + ' percent ' + (dev > 0 ? 'over' : 'under') + ' the design airflow of ' + q(fan.design.qLps) + '.', { req: { op: '<=', value: 10, unit: '% off' }, found: { value: Math.round(Math.abs(dev) * 10) / 10, unit: '% off' } }));
      if (fan.leftOfPeak) out.push(P('fan.peak', 'note', 'The working point lies left of the top of the fan curve, where many fans run unstably: check the maker\'s curve.'));
    }
  }
  if (heat?.ok && !toFan) for (const t of heat.terminals) if (t.reached && Math.abs(t.devK) > heat.maxDevK + 1e-9) {
    out.push(P('duct.heat', 'warning', 'Air at ' + t.label + ' arrives ' + dt(Math.abs(t.devK)) + (t.devK < 0 ? ' colder' : ' warmer') + ' than it entered the system; the limit is ' + dt(heat.maxDevK) + '.', { part: 'heat:' + t.key, req: { op: '<=', value: heat.maxDevK, unit: 'K' }, found: { value: Math.round(Math.abs(t.devK) * 10) / 10, unit: 'K' } }));
  }
  return out;
}
