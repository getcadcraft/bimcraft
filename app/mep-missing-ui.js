/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-missing-ui.js : the "Missing inputs" tab of the Calculations pane (MW.1231). Find runs every pipe, duct, gas and ventilation check once
 * (mep-missing.js) with the values of the pane's own tabs, and lists what they had to guess or leave out, worst first. A click on a line picks
 * the element in the model; an air terminal's airflow or a fixture's units can be typed under the line (ONE undo step) and the list is worked
 * out again. It posts no Problems and changes none of the other tabs.
 *
 *   mountMissing({ app, S, redraw }) → { node() }   mep-calc-ui.js mounts it the way it mounts Circuits
 */
import { t } from './i18n.js';
import { getDisplayUnits, isMetric } from './model-units.js';
import * as U from './mep-calc-units.js';
import { setLoad, gasSettings } from './mep-calc.js';
import { parseCurveText } from './mep/flow.js';
import { findSteps } from './mep-missing.js';
import { busy } from './app-busy.js';

const imperial = () => !isMetric(getDisplayUnits());
const csv = (rows) => rows.map((r) => r.map((v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n') + '\n';
/** The next frame: lets the page paint "Working…" and stay live between two checks of a large model. */
const breathe = () => new Promise((r) => setTimeout(r, 16));

export function mountMissing({ app, S, redraw, doc }) {
  const d = doc;
  const el = (tag, attrs = {}, ...kids) => {
    const n = d.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn); else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v)); }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  const M = { result: null, working: false, said: '', open: null, notesOpen: false, editor: null };

  /** The values of the other tabs, as their own Check buttons hand them on. */
  function settings() {
    const p = S.pipes, dk = S.ducts, G = gasSettings;
    let curve = p.curve;
    if (curve === 'typed') { const c = parseCurveText(p.table, p.unit, t('mepc.curve.typed')); curve = c.error ? undefined : c; }
    return {
      imperial: imperial(),
      pipes: { curve, opts: { vmax: p.vmax, availKpa: p.availKpa, minKpa: p.minKpa } },
      ducts: { opts: { method: dk.method, rate: dk.rate, vmax: dk.vmax, equipDp: dk.equip } },
      gas: { sourceKpa: G.sourceKpa, gas: G.gas === 'custom' ? { rd: G.rd, hv: G.hv } : { key: G.gas, rd: G.rd, hv: G.hv }, fitPct: G.fitPct, lowDropKpa: G.lowDropKpa, highDropPct: G.highDropPct, words: (k, v) => t(k, v || {}) },
      vent: S.vent.settings,
    };
  }

  async function find() {
    if (M.working) return;
    M.working = true; M.said = ''; M.open = null; redraw();
    try {
      await busy({ title: t('mepc.miss.busy'), stop: false, doc: d }, async () => {
        await breathe();
        const steps = findSteps(app.w(), settings());
        let s = steps.next();
        while (!s.done) { await breathe(); s = steps.next(); }
        M.result = s.value;
      });
      M.editor = app.stamp?.()[0] ?? null;
    } catch (e) { M.result = null; M.said = String(e.key ? t(e.key) : e.message); }
    M.working = false; redraw();
  }

  const whatText = (x) => t('mepc.miss.what.' + x.what);
  const systemText = (system) => t('mep.sys.' + system);
  const checkText = (x) => (x.check === 'pipes' || x.check === 'ducts' ? t('mepc.miss.checksys', { check: t('mepc.tab.' + x.check), system: systemText(x.system) }) : t('mepc.tab.' + x.check));
  const nameText = (x) => x.name || (x.what === 'source' ? systemText(x.system) : t('mepc.miss.unnamed'));

  function pick(x) {
    M.open = M.open === keyOf(x) ? null : keyOf(x);
    M.said = x.show.length && app.show?.(x.show) !== 0 ? '' : t('mepc.miss.noshow');
    redraw();
  }
  const keyOf = (x) => [x.check, x.system, x.what, x.guid || x.name].join('|');
  const editable = (x) => x.guid && (x.what === 'airflow' || x.what === 'units');

  async function setValue(x, text) {
    const imp = imperial(), v = x.what === 'airflow' ? U.read('airflow', text, imp) : Number(String(text).trim() || NaN);
    if (!(v > 0 && Number.isFinite(v))) { M.said = t('mepc.miss.bad'); redraw(); return; }
    try { await app.apply(t('mepc.miss.set', { name: nameText(x) }), setLoad(x.guid, x.what === 'airflow' ? { airflowLps: v } : { fixtureUnits: v })); }
    catch (e) { M.said = String(e.key ? t(e.key) : e.message); redraw(); return; }
    await find();
  }

  function valueRow(x) {
    const label = x.what === 'airflow' ? t('mepc.miss.value.airflow', { unit: U.mark('airflow', imperial()) }) : t('mepc.miss.value.units');
    const i = el('input', { type: 'text', inputmode: 'decimal', class: 'form-control form-control-sm', 'data-miss-value': x.what, 'aria-label': label });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); setValue(x, i.value); } });
    return el('tr', { 'data-miss-edit': true }, el('td', { colspan: 4 }, el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), i)));
  }

  function listCsv(r) {
    return csv([t('mepc.miss.head').split('|'), ...r.items.map((x) => [nameText(x), whatText(x), checkText(x), x.held])]);
  }

  function body() {
    if (M.working) return [el('p', { 'data-miss-working': true }, t('mepc.miss.working'))];
    const r = M.result;
    if (!r) return [];
    const out = [];
    const empty = r.checksEmpty.map((c) => {
      const check = c.system ? t('mepc.miss.checksys', { check: t('mepc.tab.' + c.check), system: systemText(c.system) }) : t('mepc.tab.' + c.check);
      return el('li', { 'data-miss-empty': c.check }, t('mepc.miss.empty.' + (c.key === 'calc.norun' || c.key === 'vent.norooms' ? c.check : 'failed'), { check }));
    });
    if (!r.items.length) out.push(el('p', { 'data-miss-none': true }, t(r.checksRun ? 'mepc.miss.none' : 'mepc.miss.nothing')));
    else {
      out.push(el('p', { 'data-miss-sum': true }, t('mepc.miss.sum', { n: r.items.length, results: t('mepc.miss.results', { n: r.total }) }) + ' ' + t('mepc.miss.first', { n: r.items[0].held })));
      const rows = [];
      for (const x of r.items) {
        rows.push(el('tr', { 'data-miss-row': x.what, 'data-miss-held': x.held, style: 'cursor:pointer', on: { click: () => pick(x) } },
          el('td', {}, el('button', { type: 'button', class: 'btn-link-cc', style: 'text-align:start', 'data-miss-pick': true, on: { click: (e) => { e.stopPropagation(); pick(x); } } }, nameText(x))),
          el('td', {}, whatText(x)), el('td', {}, checkText(x)), el('td', {}, String(x.held))));
        if (M.open === keyOf(x) && editable(x)) rows.push(valueRow(x));
      }
      out.push(el('table', { 'data-miss-table': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
        el('thead', {}, el('tr', {}, ...t('mepc.miss.head').split('|').map((h) => el('th', { style: 'text-align:left' }, h)))), el('tbody', {}, ...rows)));
    }
    if (empty.length) out.push(el('ul', { 'data-miss-emptylist': true, style: 'padding-left:1rem;opacity:0.85' }, ...empty));
    if (r.notes.length) {
      const fold = el('details', { class: 'shell-fold', 'data-miss-notes': true, open: M.notesOpen }, el('summary', {}, t('mepc.miss.notes')),
        el('ul', { style: 'padding-left:1rem;opacity:0.85' }, ...r.notes.map((n) => el('li', {}, checkText(n) + ': ' + t('mepc.note.' + n.key.replace(/^calc\./, ''), n.vars)))));
      fold.addEventListener('toggle', () => { M.notesOpen = fold.open; });
      out.push(fold);
    }
    if (r.items.length && app.save) out.push(el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-miss-csv': true, on: { click: async () => { try { await app.save('missing-inputs.csv', listCsv(r)); } catch (e) { M.said = String(e.message); redraw(); } } } }, t('mepc.miss.save')));
    return out;
  }

  function node() {
    // another file than the one the list was made from: the list goes
    if (M.result && app.stamp && M.editor !== (app.stamp()[0] ?? null)) { M.result = null; M.open = null; M.said = ''; }
    return el('div', { 'data-miss': true }, el('p', {}, t('mepc.miss.intro')),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-miss-find': true, disabled: M.working, on: { click: find } }, t('mepc.miss.find')),
      el('p', { 'data-miss-say': true, role: 'status', style: 'white-space:pre-wrap' }, M.said), ...body());
  }
  return { node, state: M, find };
}
