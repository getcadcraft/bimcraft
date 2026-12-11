/* SPDX-License-Identifier: Apache-2.0 */
/**
 * site-progress-model.js: the progress a person marks on site, and the 4D baseline, in the IFC (0.14 MW.510). DOM-free: node tools/bimcraft-test/site-progress-test.mjs.
 * Kept apart from the verification mark (verify-model.js) and from what a scan says (scan-progress.js): a scan never writes here.
 *
 * In the IFC: property set CadCraft_SiteProgress on the element: State ('notstarted' | 'started' | 'done'), On ('YYYY-MM-DD'), By.
 * The baseline sits on the project: property set CadCraft_Baseline: Date ('YYYY-MM-DD' it was kept), Tasks (JSON text [[name, start, finish]]).
 *   readSiteProgress(w) → [{ id, guid, cls, name, record: { state, on, by } }]     every element that carries a mark
 *   setSiteProgressOp(guids, state, { on, by }) → op      state '' takes the mark off; one undo step for the whole pick; throws { key }
 *   readBaseline(w) → { date, tasks: [{ name, start, finish }] } | null · setBaselineOp({ date, tasks }) → op
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { anyByGuid } from './classify-model.js';
import { isDay } from './modelaudit/verify.js';
import { parseDay, dayText, SITE_STATES } from './ifc-4d.js';

export const SITE_PSET = 'CadCraft_SiteProgress';
export const BASELINE_PSET = 'CadCraft_Baseline';
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const safeIds = (w, name) => { try { return ids(w.api, w.mid, name, false); } catch (e) { return []; } };
const CTRL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029]', 'g');
const clean = (s, n) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function cleanSite(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const state = clean(raw.State ?? raw.state, 12), on = clean(raw.On ?? raw.on, 10);
  if (!SITE_STATES.includes(state) || !isDay(on)) return null;
  return { state, on, by: clean(raw.By ?? raw.by, 120) };
}
export const siteRecordOf = (w, id) => cleanSite(w.readPset(id, SITE_PSET));

export function readSiteProgress(w) {
  w.defs(0);
  const named = new Map(), out = [];
  const isOurs = (def) => { if (!named.has(def)) { const l = w.api.GetLine(w.mid, def, false); named.set(def, !!l && val(l.Name) === SITE_PSET); } return named.get(def); };
  for (const [id, list] of w._defs || []) {
    if (!list.some((d) => isOurs(d.def))) continue;
    const rec = siteRecordOf(w, id);
    if (!rec) continue;
    const l = w.api.GetLine(w.mid, id, false);
    if (!l) continue;
    out.push({ id, guid: val(l.GlobalId), cls: String(l.constructor?.name || ''), name: val(l.Name) || '', record: rec });
  }
  return out.sort((a, b) => a.id - b.id);
}

export function setSiteProgressOp(guids, state, { on = '', by = '' } = {}) {
  const list = [...new Set(guids || [])];
  return op((w) => {
    if (!list.length) refuse('model.err.gone');
    if (state !== '' && !SITE_STATES.includes(state)) refuse('site.err.state');
    if (state !== '' && !isDay(on)) refuse('site.err.on');
    const find = anyByGuid(w), out = [];
    for (const g of list) {
      const id = find(g);
      if (!id) refuse('model.err.gone');
      if (state === '') { if (siteRecordOf(w, id)) w.upsertPset(id, SITE_PSET, [['State', 'IFCLABEL', ''], ['On', 'IFCLABEL', ''], ['By', 'IFCTEXT', '']]); }
      else w.upsertPset(id, SITE_PSET, [['State', 'IFCLABEL', state], ['On', 'IFCLABEL', on], ['By', 'IFCTEXT', clean(by, 120)]]);
      out.push(id);
    }
    return { id: out[0] ?? null, ids: out, count: out.length };
  });
}

export function readBaseline(w) {
  const pid = safeIds(w, 'IFCPROJECT')[0];
  const ps = pid === undefined ? null : w.readPset(pid, BASELINE_PSET);
  if (!ps || !isDay(ps.Date || '')) return null;
  let raw = [];
  try { raw = JSON.parse(ps.Tasks || '[]'); } catch (e) { raw = []; }
  const tasks = (Array.isArray(raw) ? raw : []).filter((r) => Array.isArray(r) && typeof r[0] === 'string' && Number.isInteger(r[1]) && Number.isInteger(r[2]) && r[2] >= r[1]).map((r) => ({ name: r[0].slice(0, 200), start: r[1], finish: r[2] }));
  return { date: parseDay(ps.Date), tasks };
}
export function setBaselineOp({ date, tasks }) {
  return op((w) => {
    const pid = safeIds(w, 'IFCPROJECT')[0];
    if (pid === undefined) refuse('problems.err.noproject');
    if (!Array.isArray(tasks) || !tasks.length) refuse('site.err.notasks');
    w.upsertPset(pid, BASELINE_PSET, [['Date', 'IFCLABEL', dayText(date)], ['Tasks', 'IFCTEXT', JSON.stringify(tasks.slice(0, 5000).map((t) => [String(t.name).slice(0, 200), t.start, t.finish]))]]);
    return { id: null, ids: [] };
  });
}
