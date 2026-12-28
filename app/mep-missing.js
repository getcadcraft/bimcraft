/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-missing.js : what the pipe, duct, gas and ventilation checks had to guess or leave out, gathered into one list and ranked by the
 * results each missing input holds back (MW.1231). DOM-free: it runs the checks of mep-calc.js and ventilation-model.js as they are and reads
 * their notes; it writes nothing and posts no Problems.
 *
 *   systemsOf(w) → { pipes: [system…], ducts: […], gas: […] }   the systems drawn in the model that each check reads
 *   findMissing(w, settings) → { items, notes, total, checksRun, checksEmpty }
 *     settings: { imperial, pipes: { curve, opts }, ducts: { opts }, gas: { …calcGas options }, vent: ventilation settings | null }
 *     items: [{ check, system, key, guid, show, id, name, what, held }] worst first; `name` is '' for the source line (the system is its name);
 *       `show` = the GlobalIds to pick in the model (a run has no shape of its own, so its parts)
 *     what: 'airflow' | 'units' | 'gas' | 'outlet' | 'offrun' | 'source' | 'volume' | 'people' | 'userate' (a room's use has no rates row) | 'zerorate'
 *   findSteps(w, settings)   the same as a generator that yields between checks, so a page can stay live
 *
 * held, for pipes, ducts and gas: the run pieces between the element and the source, plus one for the element (mep-calc.js puts it on the note).
 * A source that was guessed holds back every result row of its system. A room holds back its own row and the totals row.
 */
import { calcPipes, calcDucts, calcGas, unitNetwork } from './mep-calc.js';
import { unitAirflows } from './mep/unit-air.js';
import { readRuns, PIPE_SYSTEMS, DUCT_SYSTEMS } from './mep-model.js';
import { readEquipment } from './mep/equipment.js';
import * as VM from './ventilation-model.js';

/** Supply pipe systems: drains, vents, gas (its own check) and refrigerant lines are not sized by the supply-pipe check. */
const NOT_SUPPLY = new Set(['gas', 'vent', 'refl', 'refg']);
const CHECKS = ['pipes', 'ducts', 'gas', 'vent'];
/** Note keys that are a missing input → what is missing. Any other note goes under "not counted". */
export const MISSING = { 'calc.noairflow': 'airflow', 'calc.nounits': 'units', 'calc.gasnoinput': 'gas', 'calc.gasregnokpa': 'outlet', 'calc.inlinenovalue': 'loss', 'calc.loadoff': 'offrun', 'calc.sourceguess': 'source', 'vent.novolume': 'volume', 'vent.nopeople': 'people', 'vent.norow': 'userate', 'vent.norate': 'zerorate' };
const NOT_COUNTED = new Set(['calc.curveexample', 'calc.inlinenoloss', 'calc.gascrinterp']);
const ROOM_HELD = 2;   // the room's own result row and the totals row

export function systemsOf(w) {
  const out = { pipes: new Set(), ducts: new Set(), gas: new Set() };
  for (const r of readRuns(w)) {
    if (r.kind === 'duct') { if (!DUCT_SYSTEMS[r.system]?.carrier) out.ducts.add(r.system); }
    else if (r.system === 'gas') out.gas.add(r.system);
    else if (!PIPE_SYSTEMS[r.system]?.drain && !NOT_SUPPLY.has(r.system)) out.pipes.add(r.system);
  }
  return { pipes: [...out.pipes].sort(), ducts: [...out.ducts].sort(), gas: [...out.gas] };
}

/** An element's equipment tag, else its name (with its element number, as Properties lists show it), else what the check called it. */
function namer(w) {
  const tags = new Map();
  try { for (const e of readEquipment(w)) if (e.tag) tags.set(e.id, e.tag); } catch { /* no equipment */ }
  return (id, fallback) => {
    if (id == null) return fallback || '';
    if (tags.has(id)) return tags.get(id);
    let name = '', num = '';
    try { name = String(w.api.GetLine(w.mid, id, false)?.Name?.value || ''); } catch { /* gone */ }
    try { num = String(w.readPset(id, 'CadCraft_ElementNumber')?.Number || ''); } catch { /* none */ }
    return (name || fallback || '#' + id) + (num ? ' #' + num : '');
  };
}

/** What a click picks: the element, or for a pipe or duct run its parts (the run itself has no shape). */
function shower(w) {
  const parts = new Map();
  for (const r of readRuns(w)) parts.set(r.guid, r.parts.map((id) => w.guidOf(id)).filter(Boolean));
  return (guid) => (!guid ? [] : parts.get(guid)?.length ? parts.get(guid) : [guid]);
}

export function* findSteps(w, settings = {}) {
  const items = [], notes = [], checksEmpty = [], seen = new Set();
  let checksRun = 0;
  const imperial = !!settings.imperial, sys = systemsOf(w), name = namer(w), show = shower(w);
  const add = (check, system, key, row) => {
    const tag = [check, system, key, row.guid || row.name, row.what].join('|');
    if (!seen.has(tag)) { seen.add(tag); items.push({ check, system, key, show: show(row.guid), ...row }); }
  };
  const take = (check, system, list) => {
    for (const n of list || []) {
      const what = MISSING[n.key];
      if (!what) {
        const tag = 'note|' + check + '|' + system + '|' + n.key + '|' + JSON.stringify(n.vars || {});
        if (NOT_COUNTED.has(n.key) && !seen.has(tag)) { seen.add(tag); notes.push({ check, system, key: n.key, vars: n.vars || {} }); }
        continue;
      }
      const said = n.vars?.fixture || n.vars?.load || n.vars?.name;
      const source = what === 'source';
      add(check, system, n.key, { guid: n.guid || null, id: n.id ?? null, name: source ? '' : name(n.id, said === n.guid ? '' : said), what, held: n.held || (source ? 0 : 1) });
    }
  };
  const calls = { pipes: (s) => calcPipes(w, { ...settings.pipes, system: s, imperial }), ducts: (s) => calcDucts(w, { ...settings.ducts, system: s, imperial }), gas: () => calcGas(w, { ...settings.gas, imperial }) };
  for (const check of ['pipes', 'ducts', 'gas']) {
    if (!sys[check].length) { checksEmpty.push({ check, system: null, key: 'calc.norun' }); continue; }
    for (const system of sys[check]) {
      let r = null;
      try { r = calls[check](system); } catch (e) { r = { ok: false, key: e.key || 'calc.failed', error: String(e.message || e) }; }
      if (r.ok) checksRun++; else checksEmpty.push({ check, system, key: r.key });
      take(check, system, r.notes);
      yield { check, system };
    }
  }
  // MW.1247: a unit with no scheduled airflow is listed once
  try {
    const net = unitNetwork(w);
    for (const u of unitAirflows(net)) if (u.state === 'none') { const x = net.units.find((e) => e.key === u.key); add('ducts', 'supply', 'unit.none', { guid: x.guid, id: u.key, name: name(u.key, x.name), what: 'scheduled', held: 1 }); }
  } catch { /* no units that can be read */ }
  try {
    const st = settings.vent || VM.readSettings(w), rooms = VM.readRooms(w, st);
    if (!rooms.length) checksEmpty.push({ check: 'vent', system: null, key: 'vent.norooms' });
    else {
      const v = VM.ventilation(w, st, { imperial }), spaceOf = new Map(rooms.map((r) => [r.id, r.space]));
      checksRun++;
      for (const row of v.rows) for (const key of row.notes || []) {
        if (!MISSING[key]) continue;
        const id = spaceOf.get(row.key) ?? null;
        add('vent', null, key, { guid: id == null ? null : w.guidOf(id), id, name: row.name + (row.levelName ? ' (' + row.levelName + ')' : ''), what: MISSING[key], held: ROOM_HELD });
      }
    }
  } catch (e) { checksEmpty.push({ check: 'vent', system: null, key: e.key || 'calc.failed' }); }

  const shown = items.filter((x) => x.held > 0);
  const by = (a, b) => b.held - a.held || CHECKS.indexOf(a.check) - CHECKS.indexOf(b.check) || String(a.name).localeCompare(String(b.name), 'en', { numeric: true }) || String(a.system).localeCompare(String(b.system));
  shown.sort(by);
  // a guessed source comes before every other line of its own system: their counts are measured from that guess
  for (const src of shown.filter((x) => x.what === 'source')) {
    const at = shown.indexOf(src), first = shown.findIndex((x) => x.check === src.check && x.system === src.system);
    if (first < at) { shown.splice(at, 1); shown.splice(first, 0, src); }
  }
  return { items: shown, notes, total: shown.reduce((t, x) => t + x.held, 0), checksRun, checksEmpty };
}

export function findMissing(w, settings) {
  const g = findSteps(w, settings);
  let s = g.next();
  while (!s.done) s = g.next();
  return s.value;
}
