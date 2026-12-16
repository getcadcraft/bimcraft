/* SPDX-License-Identifier: Apache-2.0 */
/**
 * supports-ui.js — the Supports section of the Plant panel and what it does in the model (0.13 FX.746). The controller (makeSupports) holds the
 * actions the commands and the panel share; mountSupports draws the section. Every result says it is not engineer-reviewed.
 *
 *   P5  place supports automatically along a run, the span from the pipe as a beam, the span check in Problems
 *   P6b the supports' reactions as loads on the steel they bear on (PIPE-W and PIPE-T) through add-on API 1.7 analysis.provideLoads
 *   P7  one drawing per support mark (SVG, DXF) and the schedule (CSV)
 *   P4  add a support to a run (type, distance along it), list them, remove them, "Update supports" after a run moved, reactions from the pipe stress
 *       check written back onto each support (engineering.js).
 */
import { t } from './core.js';
import { fromMep } from './runs.js';
import { TYPES, DEFAULTS, cleanSupport, runLength, atS, marksFor } from './supports.js';
import { cleanSettings, maxSpan, autoPlace, spanCheck } from './support-place.js';
import { loadsFor } from './support-loads.js';
import { buildReport } from './support-report.js';
import { sheetsOf, scheduleCsv } from './support-sheet.js';
import { sheetDwg, workbook, supportScheduleSheets, reportSheets } from './support-export.js';   // FX.894: DWG and Excel
import { pipeSize } from '../../../mep/tables.js';
import { makeDesign } from './design-store.js';
import { propsFor, groupOf, cleanOver } from './span-material.js';
import { writeSupport, readSupports, moveSupports, setReactions, removeSupports, remark } from './support-model.js';
import { reactionsOf, pickRun } from './engineering.js';

export function makeSupports(api, say, problemsSource = null) {
  const hasWrite = () => typeof api.model?.write === 'function' && typeof api.model?.read === 'function' && !!api.model.current?.();
  const runs = () => { try { return typeof api.mep?.runs === 'function' ? api.mep.runs().map(fromMep).filter(Boolean) : []; } catch { return []; } };
  const list = () => { if (!hasWrite()) return []; try { return api.model.read((w) => readSupports(w)) || []; } catch { return []; } };
  const sizes = () => runs().map((r) => ({ guid: r.guid, size: r.size }));
  let lastPick = null, lastRuns = null, lastInput = null, banners = [];
  const ST = () => (typeof window !== 'undefined' ? window.ccStale : null);
  const stored = (k, d) => { try { const v = api.storage.get(k); return v === undefined || v === null ? d : v; } catch { return d; } };
  /** Matrix of a storey (column-major 4x4, mm) → { toWorld(p), rot }. */
  const storeyCache = new Map();
  const frameOf = (storeyGuid) => {
    if (!storeyCache.has(storeyGuid)) {
      let M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      try { M = api.model.read((w) => { const id = w.byGuid(storeyGuid) ?? w.productByGuid(storeyGuid); return id === null || id === undefined ? null : w.storeyWorld(id); }) || M; } catch { /* the storey's own axes */ }
      storeyCache.set(storeyGuid, { toWorld: (p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]], rot: [[M[0], M[4], M[8]], [M[1], M[5], M[9]], [M[2], M[6], M[10]]] });
    }
    return storeyCache.get(storeyGuid);
  };
  const D = makeDesign(api);   // FX.894 (iii): the design values live in the model file
  /** The pipe for the span rule. FX.894 (ii): copper and plastic bring their own density, stiffness (times creep) and stress (span-material.js); steel keeps the settings'. */
  const pipeOf = (run, S) => {
    const ps = pipeSize(run.mat, run.cls, run.size), mp = propsFor(run.mat, S.over), other = mp && mp.group !== 'steel';
    return { od: run.od, wall: ps ? ps.wall * 25.4 : run.od * 0.06, contentsRho: S.contents, insulation: S.insulation, ...(other ? { rho: mp.rho, E: mp.Eeff, Sh: mp.Sh } : {}) };
  };
  const sig = () => JSON.stringify(runs().map((r) => [r.guid, r.points]));
  const C = {
    hasWrite, runs, list,
    /** FX.855: other things that hold a run (the shared hangers), as support records; main.js gives them. */
    extra: () => [],
    /** The pipe supports and the hangers together: what holds the runs. */
    restraints() { return [...list(), ...C.extra()]; },
    /** Add supports: items [{ run (a run of runs()), type, s, params? }] → guids; one undo step. */
    async add(items) {
      if (!hasWrite()) throw new Error(t('need.write'));
      const todo = items.map((x) => ({ run: x.run, sup: cleanSupport({ type: x.type, s: x.s, params: x.params, on: x.on }) })).filter((x) => x.sup);
      if (!todo.length) throw new Error(t('sup.err.none'));
      for (const x of todo) if (x.sup.s > runLength(x.run.points) + 1) throw new Error(t('sup.err.past', { len: Math.round(runLength(x.run.points)) }));
      const rs = sizes();
      const r = await api.model.write(t('sup.write', { n: todo.length }), (w) => { const g = todo.map((x) => writeSupport(w, { sup: x.sup, run: { guid: x.run.guid, storey: x.run.storey, points: x.run.points, od: x.run.od } }).guid); remark(w, rs); return g; });
      lastRuns = sig();
      C.check();
      return r.value || [];
    },
    async remove(guids) {
      if (!hasWrite()) throw new Error(t('need.write'));
      const rs = sizes();
      await api.model.write(t('sup.remove', { n: guids.length }), (w) => { removeSupports(w, guids.map((g) => w.productByGuid(g)).filter((x) => x !== null && x !== undefined)); remark(w, rs); });
      C.check();
    },
    /** Put every support at its place on its run as the run is now (one undo step). → { moved, orphans } */
    async update() {
      if (!hasWrite()) throw new Error(t('need.write'));
      const rs = runs().map((r) => ({ guid: r.guid, points: r.points }));
      let res = { moved: 0, orphans: 0 };
      if (!list().length) return res;
      await api.model.write(t('sup.update'), (w) => { res = moveSupports(w, rs); });
      lastRuns = sig();
      C.check();
      return res;
    },
    picked: (p) => { lastPick = p; },
    /** The reactions of the pipe stress run on the input the person has now (it is solved again here: the calculator's result keeps only lines) onto the supports it was filled from.
     *  → how many supports, or null when the input does not match them. Starts the write; one undo step. The support table shows them as soon as they are written (FX.809). */
    writeReactions(input) {
      if (!lastPick || !hasWrite() || !input || !Array.isArray(input.supports) || input.supports.length !== lastPick.picked.length) return null;
      lastInput = input;
      C.solveAndWrite(input).then((n) => say(t('eng.reactions.done', { n }))).catch((e) => say(e.message));
      return lastPick.picked.length;
    },
    /** Solve the pipe stress input, write each support's reactions (one undo step), mark them made from the pipe as it is now, show them in the table. → how many supports */
    async solveAndWrite(input) {
      const PS = await import('../../../process/equip/pipestress.js');
      const rx = reactionsOf(PS.analyse(input), lastPick.picked)?.filter((x) => !String(x.guid).startsWith('hanger:'));   // a shared hanger keeps no reactions of its own
      if (!rx) throw new Error(t('eng.reactions.none'));
      await api.model.write(t('sup.reactions'), (w) => { for (const x of rx) { const id = w.productByGuid(x.guid); if (id !== null && id !== undefined) setReactions(w, id, { weight: x.weight, thermal: x.thermal, lifted: x.lifted }); } });
      C.markMade('reactions');
      C.changed();
      return rx.length;
    },
    /** The reactions again from the last stress input, with the run, its supports and the contents as they are now (the "out of date" button). → how many supports */
    async remakeReactions() {
      if (!hasWrite()) throw new Error(t('need.write'));
      if (!lastInput) throw new Error(t('eng.reactions.remake.none'));
      let raw = []; try { raw = typeof api.mep?.runs === 'function' ? api.mep.runs() : []; } catch { raw = []; }
      const p = pickRun(raw, C.restraints(), C.load());
      if (!p) throw new Error(t('eng.norun'));
      lastPick = p; lastInput = { ...lastInput, ...p.merge };
      return C.solveAndWrite(lastInput);
    },
    /** What the pipe's weight on the supports depends on: contents (kg/m3) and insulation (kg/m) of the settings. */
    load() { const S = C.settings(); return { contentsRho: S.contents, insulationKgPerM: S.insulation }; },
    // --- out of date (SG-2463, FX.808): window.ccStale, dev builds with the "whatcan" flag; absent = nothing is marked ---
    /** Everything the reactions, loads and drawings come from: the pipe runs, the contents and insulation, the supports (not their reactions). */
    designInputs() { const S = C.settings(); return { runs: runs().map((r) => [r.guid, r.points, r.size, r.mat, r.cls, r.od]), contents: S.contents, insulation: S.insulation, supports: C.restraints().map((x) => [x.guid, x.run, x.type, Math.round(x.s * 10) / 10, x.params, x.on]) }; },
    reactionsOnly() { return list().map((x) => [x.guid, x.reactions]); },
    staleInputs(key) { return key === 'reactions' ? C.designInputs() : key === 'report' ? { design: C.designInputs(), reactions: C.reactionsOnly(), settings: C.settings(), hg: C.hangerInputs ? C.hangerInputs() : null } : { design: C.designInputs(), reactions: C.reactionsOnly() }; },
    markMade(key) { const S = ST(); if (S) { S.mark('plant.' + key, C.staleInputs(key)); C.refreshStale(); } },
    /** A notice that shows while the thing made under `key` no longer matches the pipe; its button makes it again. → element or null */
    staleBanner(key, text, button, regenerate) {
      const S = ST(); if (!S) return null;
      const b = S.banner('plant.' + key, { inputs: () => C.staleInputs(key), text, button, regenerate });
      banners.push(b); return b;
    },
    resetBanners() { banners = []; },
    refreshStale() { for (const b of banners) { try { b.refresh(); } catch { /* gone */ } } },
    /** Something shown from the model changed (reactions written): the support table and the notices catch up. */
    changed() { try { C.refreshTable?.(); } catch { /* table gone */ } C.refreshStale(); },
    settings() { const raw = D.get('sup', stored('support-settings', {})); return { ...cleanSettings(raw), contents: Math.max(0, Number(raw.contents) || 0), insulation: Math.max(0, Number(raw.insulation) || 0), over: cleanOver(raw.over) }; },
    /** Kept in the model file (one undo step, nothing written when nothing differs); the browser holds a copy only while no model is open. */
    saveSettings(x) {
      const v = { Sh: x.Sh, fraction: x.fraction, defl: x.defl, contents: x.contents, insulation: x.insulation, over: cleanOver(x.over !== undefined ? x.over : C.settings().over) };
      if (!hasWrite()) api.storage.set('support-settings', v);
      return D.set('sup', v, t('sup.write.settings'));
    },
    /** The longest span of a run's pipe under the settings. */
    spanOf(run) { const S = C.settings(); return { ...maxSpan(pipeOf(run, S), S), settings: S, material: propsFor(run.mat, S.over) }; },
    steel() { try { return typeof api.analysis?.read === 'function' ? api.analysis.read().elements.filter((e) => e.type === 'beam') : []; } catch { return []; } },
    /** Supports for each run of `only` (a guid) or of every run: the span from the pipe, one per bend and valve, the gaps filled, snapped to the steel. One undo step. → { added, runs, steel } */
    async place(only = null) {
      if (!hasWrite()) throw new Error(t('need.write'));
      const rs = runs().filter((r) => !only || r.guid === only), have = list(), steel = C.steel(), items = [];
      for (const run of rs) {
        const sp = C.spanOf(run), fr = frameOf(run.storey);
        const found = autoPlace(run, { span: sp.L, existing: [...have, ...C.extra()].filter((x) => x.run === run.guid && !x.orphan).map((x) => ({ s: x.s, type: x.type })), steel, toWorld: fr.toWorld });
        for (const f of found) items.push({ run, type: f.type, s: f.s, on: f.on, params: f.params });
      }
      if (items.length) await C.add(items);
      C.check();
      return { added: items.length, runs: rs.length, steel: steel.length };
    },
    /** Gaps over the span and supports past the end of their run → Problems; → the list. */
    check() {
      const sup = list(), held = C.extra(), out = [];
      for (const run of runs()) {
        const own = sup.filter((x) => x.run === run.guid), mine = [...own, ...held.filter((x) => x.run === run.guid)];
        if (!own.length) continue;
        const sp = C.spanOf(run);
        spanCheck(run, mine, sp.L).forEach((g, i) => out.push({ id: 'span:' + run.guid + ':' + i, code: 'support.span', severity: 'warning', text: t('sup.problem.span', { run: run.tag || run.guid.slice(0, 6), s0: Math.round(g.s0), s1: Math.round(g.s1), gap: Math.round(g.gap), span: Math.round(g.span) }), about: [{ kind: 'run', id: run.guid, label: run.tag || run.guid.slice(0, 6) }] }));
      }
      for (const x of sup) if (x.orphan) out.push({ id: 'orphan:' + x.guid, code: 'support.orphan', severity: 'warning', text: t('sup.problem.orphan', { mark: x.mark }), about: [{ kind: 'support', id: x.guid, label: x.mark }] });
      try { problemsSource?.set(out); } catch { /* no Problems here */ }
      return out;
    },
    /** The supports' reactions as node loads on the steel they bear on → analysis.provideLoads (API 1.7), one undo step. → { placed, skipped, loads } */
    async pushLoads() {
      if (typeof api.analysis?.provideLoads !== 'function') throw new Error(t('sup.err.api17'));
      const sup = list().filter((x) => x.on), byRun = new Map(runs().map((r) => [r.guid, r])), steel = api.analysis.read().elements;
      const groups = new Map();
      for (const x of sup) { const run = byRun.get(x.run); if (!run || x.orphan) continue; const g = groups.get(run.storey) || []; g.push({ ...x, point: frameOf(run.storey).toWorld(atS(run.points, x.s).p) }); groups.set(run.storey, g); }
      const cases = [{ id: 'PIPE-W', loads: [] }, { id: 'PIPE-T', loads: [] }];
      let placed = 0; const skipped = [];
      let meta = null;
      for (const [storey, g] of groups) {
        const r = loadsFor(g, { steel, world: (s) => s.point, rot: frameOf(storey).rot });
        meta = r.cases; placed += r.placed; skipped.push(...r.skipped);
        r.cases.forEach((c, i) => { cases[i] = { ...c, loads: [...cases[i].loads, ...c.loads] }; });
      }
      const defs = meta || loadsFor([], { steel }).cases;
      const out = defs.map((c, i) => ({ ...c, loads: cases[i].loads }));
      const res = await api.analysis.provideLoads('plant', out);
      C.markMade('loads');
      return { placed, skipped, loads: res.loads };
    },
    /** Sheets (one per mark) and the schedule for the supports in the model. */
    drawings() {
      const sup = list(), rm = new Map(runs().map((r) => [r.guid, { tag: r.tag || r.guid.slice(0, 6), od: r.od, size: r.size }]));
      const steel = new Map(); try { if (typeof api.analysis?.read === 'function') for (const e of api.analysis.read().elements) steel.set(e.gid, e.name || e.gid.slice(0, 8)); } catch { /* names only */ }
      const o = { runs: rm, steel, project: (api.model.current()?.name || '').replace(/\.[^.]+$/, ''), date: new Date().toISOString().slice(0, 10) };
      return { sheets: sheetsOf(sup, o), csv: scheduleCsv(sup, o), xl: supportScheduleSheets(sup, o), n: sup.length };
    },
    /** The hanger side of the report, given by main.js: { runs, hangers (checked), H (their limits), names, spanLimit(run) }; without it the report holds the pipe supports only. */
    reportParts: null,
    hangerInputs: null,
    /** FX.894 (i): the engineering calculation report of the supports and hangers, for the whole model or for one run. → { report, html, markdown, problems, notChecked, counts } */
    report(only = null) {
      const P = C.reportParts ? C.reportParts() : { runs: runs(), hangers: [], H: {}, names: new Map(), spanLimit: () => null };
      const S = C.settings();
      return buildReport({ project: (api.model.current?.()?.name || '').replace(/\.[^.]+$/, ''), date: new Date().toISOString().slice(0, 10), runs: P.runs, supports: list(), hangers: P.hangers, names: P.names, S, H: P.H,
        spanDetail: (run) => (run.kind === 'pipe' && propsFor(run.mat) ? maxSpan(pipeOf(run, S), S) : null), spanLimit: P.spanLimit, only });
    },
    /** Did the run lines change since the last time we looked (the first look says yes: updating is harmless)? */
    runsChanged() { const s = sig(); const was = lastRuns; lastRuns = s; return was !== s; },
    primeRuns() { lastRuns = sig(); },
  };
  return C;
}

/** The section: el(tag, attrs, …kids) and the panel's helpers come from main.js's render. */
export function mountSupports(ctx) {
  const { el, section, list: ul, C, say, again, out, download } = ctx;
  C.resetBanners();
  const rs = C.runs(), byGuid = new Map(rs.map((r) => [r.guid, r]));
  const kN = (n) => (Math.round(n / 10) / 100).toFixed(2);
  const reacts = (x) => (x.reactions ? t('sup.react.units', { w: kN(Math.abs(x.reactions.weight?.[2] || 0)), tx: kN(Math.hypot(x.reactions.thermal?.[0] || 0, x.reactions.thermal?.[1] || 0, x.reactions.thermal?.[2] || 0)) }) : '');
  const runSel = el('select', { name: 'suprun', class: 'select-cc', 'aria-label': t('sup.run'), style: 'width:100%' }, ...rs.map((r) => el('option', { value: r.guid }, (r.tag || r.guid.slice(0, 6)) + ' — ' + r.size + '" — ' + Math.round(runLength(r.points)) + ' mm')));
  const typeSel = el('select', { name: 'suptype', class: 'select-cc', 'aria-label': t('sup.type') }, ...TYPES.map((k) => el('option', { value: k }, t('sup.type.' + k))));
  const num = (name, ph, val) => el('input', { type: 'number', step: 'any', name, 'aria-label': ph, placeholder: ph, value: val === undefined ? '' : String(val), style: 'width:5.5rem' });
  const s = num('sups', t('sup.s'), ''), mu = num('supmu', t('sup.mu'), DEFAULTS.mu), k = num('supk', t('sup.k'), DEFAULTS.k);
  const msg = el('div', { class: 'plant-sup-out', 'aria-live': 'polite', 'data-plant-sup-out': '' });
  const guard = (fn) => async () => { try { await fn(); } catch (e) { const m = t(e.message) === e.message ? e.message : t(e.message); msg.replaceChildren(el('p', {}, m)); say(m); } };
  /** The support table, built from the model as it is now; C.refreshTable() builds it again in place (reactions just written show without "Update supports"). */
  const buildTable = () => {
    const sup = C.list(), byG = new Map(C.runs().map((r) => [r.guid, r]));
    return sup.length
      ? el('table', { class: 'plant-table', 'data-plant-sup-table': '', style: 'width:100%;font-size:0.75rem;border-collapse:collapse;margin:0.5rem 0' },
        el('thead', {}, el('tr', {}, ...['sup.col.mark', 'sup.col.type', 'sup.col.run', 'sup.col.s', 'sup.col.reactions', ''].map((q) => el('th', { style: 'text-align:left;padding:0.125rem 0.25rem' }, q ? t(q) : '')))),
        el('tbody', {}, ...sup.map((x) => el('tr', { 'data-sup-guid': x.guid }, el('td', {}, x.mark), el('td', {}, t('sup.type.' + x.type) + (x.orphan ? ' — ' + t('sup.orphan') : '')), el('td', {}, byG.get(x.run)?.tag || x.run.slice(0, 6)), el('td', {}, String(Math.round(x.s))), el('td', { 'data-sup-reactions': '' }, reacts(x)),
          el('td', {}, el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'aria-label': t('btn.remove'), 'data-sup-remove': x.guid, on: { click: guard(async () => { await C.remove([x.guid]); again(); }) } }, '×'))))))
      : el('p', {}, t('sup.empty'));
  };
  const table = el('div', { 'data-plant-sup-tablehost': '' }, buildTable());
  C.refreshTable = () => table.replaceChildren(buildTable());
  const reactStale = C.staleBanner('reactions', t('sup.stale.reactions'), t('sup.stale.reactions.go'), async () => { const n = await C.remakeReactions(); msg.replaceChildren(el('p', {}, t('eng.reactions.done', { n }))); say(t('eng.reactions.done', { n })); });
  const loadsStale = C.staleBanner('loads', t('sup.stale.loads'), t('sup.stale.loads.go'), async () => { const r = await C.pushLoads(); msg.replaceChildren(el('p', {}, t('sup.loads.done', { placed: r.placed, loads: r.loads }))); say(t('sup.loads.done', { placed: r.placed, loads: r.loads })); });
  const drawStale = C.staleBanner('drawings', t('sup.stale.drawings'), t('sup.stale.drawings.go'), async () => { makeSheets('svg'); });
  const reportStale = C.staleBanner('report', t('sup.stale.report'), t('sup.stale.report.go'), async () => { makeReport(null); });
  const schedStale = C.staleBanner('schedule', t('sup.stale.schedule'), t('sup.stale.schedule.go'), async () => { makeSchedule(); });
  // the drawings and the schedule: made here, marked as made from the pipe as it is now
  async function makeSheets(kind) {
    const d = C.drawings(); if (!d.sheets.length) throw new Error(t('sup.draw.none'));
    if (kind === 'dwg') {   // FX.894: the same sheets as true DWG
      for (const [i, sh] of d.sheets.entries()) { const f = await sheetDwg(sh); setTimeout(() => download('support-' + sh.mark + '.' + f.ext, f.bytes, f.mime), i * 250); }
      msg.replaceChildren(el('p', {}, t('sup.draw.done', { n: d.sheets.length }))); C.markMade('drawings'); return;
    }
    d.sheets.forEach((s, i) => setTimeout(() => download('support-' + s.mark + '.' + kind, kind === 'svg' ? s.svg : s.dxf, kind === 'svg' ? 'image/svg+xml' : 'application/dxf'), i * 250));
    msg.replaceChildren(el('p', {}, t('sup.draw.done', { n: d.sheets.length }))); C.markMade('drawings');
  }
  function makeSchedule() {
    const d = C.drawings(); if (!d.n) throw new Error(t('sup.draw.none'));
    download('support-schedule.csv', '\ufeff' + d.csv, 'text/csv'); msg.replaceChildren(el('p', {}, t('sup.draw.csv', { n: d.n }))); C.markMade('schedule');
  }
  async function makeScheduleXlsx() {
    const d = C.drawings(); if (!d.n) throw new Error(t('sup.draw.none'));
    download('support-schedule.xlsx', await workbook(d.xl, { title: 'Supports' }), XLSX_MIME); msg.replaceChildren(el('p', {}, t('sup.draw.xlsx.done', { n: d.n }))); C.markMade('schedule');
  }
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  /** FX.894: the calculation report as an Excel workbook: its inputs, its results with limit and pass or fail, its equations and their sources. */
  async function makeReportXlsx(only) {
    const d = C.report(only);
    download('support-report' + (only ? '-run' : '') + '.xlsx', await workbook(reportSheets(d.report), { title: d.report.title }), XLSX_MIME);
    msg.replaceChildren(el('p', {}, t('sup.report.xlsx.done', { results: d.counts.results, failed: d.counts.failed })));
    C.markMade('report');
  }
  /** The calculation report, made from the model as it is now, saved as a page that prints; marked as made from the model now. */
  function makeReport(only) {
    const d = C.report(only);
    download('support-report' + (only ? '-run' : '') + '.html', d.html, 'text/html');
    msg.replaceChildren(el('p', {}, t('sup.report.done', { results: d.counts.results, failed: d.counts.failed, nc: d.notChecked.length })), ...(d.problems.length ? [ul(d.problems.map((p) => p.text))] : []));
    C.markMade('report');
  }
  const staleTimer = setInterval(() => { if (!table.isConnected && table.dataset.seen) { clearInterval(staleTimer); return; } if (table.isConnected) table.dataset.seen = '1'; C.refreshStale(); }, 1500);
  /** P5 to P7: the span from the pipe, automatic placement, the span check, loads to the steel, drawings. */
  function autoBlock() {
    const S = C.settings(), field = (name, label, v) => el('label', { style: 'display:flex;flex-direction:column;font-size:0.75rem' }, label, el('input', { type: 'number', step: 'any', name, value: String(v), 'aria-label': label, style: 'width:6rem' }));
    const fs = { Sh: field('supSh', t('sup.set.Sh'), S.Sh), fraction: field('supFrac', t('sup.set.fraction'), S.fraction), defl: field('supDefl', t('sup.set.defl'), S.defl), contents: field('supContents', t('sup.set.contents'), S.contents), insulation: field('supIns', t('sup.set.insulation'), S.insulation) };
    const read = () => ({ Sh: Number(fs.Sh.querySelector('input').value), fraction: Number(fs.fraction.querySelector('input').value), defl: Number(fs.defl.querySelector('input').value), contents: Number(fs.contents.querySelector('input').value), insulation: Number(fs.insulation.querySelector('input').value) });
    // FX.894 (ii): the stiffness and stress of the selected run's material when it is not steel; blank = the starting value, a typed number replaces it
    const mfield = (name, label) => el('label', { style: 'display:flex;flex-direction:column;font-size:0.75rem' }, label, el('input', { type: 'number', step: 'any', name, 'aria-label': label, style: 'width:6rem' }));
    const mf = { E: mfield('supMatE', t('sup.mat.E')), Sh: mfield('supMatSh', t('sup.mat.Sh')) };
    const mrow = el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin:0.25rem 0', 'data-plant-sup-mat': '' }, mf.E, mf.Sh);
    const groupNow = () => { const run = rs.find((r) => r.guid === runSel.value); const g = run ? groupOf(run.mat) : null; return g && g !== 'steel' ? g : null; };
    const fillMat = () => {
      const g = groupNow(); mrow.hidden = !g; if (!g) return;
      const mp = propsFor(rs.find((r) => r.guid === runSel.value).mat, C.settings().over), o = mp.over || {};
      mf.E.querySelector('input').value = o.E === undefined ? '' : String(o.E); mf.E.querySelector('input').placeholder = String(mp.E);
      mf.Sh.querySelector('input').value = o.Sh === undefined ? '' : String(o.Sh); mf.Sh.querySelector('input').placeholder = String(mp.Sh);
    };
    const readOver = () => {
      const over = { ...C.settings().over }, g = groupNow();
      if (g) { const E = Number(mf.E.querySelector('input').value), Sh = Number(mf.Sh.querySelector('input').value), o = {}; if (E > 0) o.E = E; if (Sh > 0) o.Sh = Sh; if (Object.keys(o).length) over[g] = o; else delete over[g]; }
      return over;
    };
    const save = () => { const x = read(); x.over = readOver(); C.saveSettings(x); C.refreshStale(); return C.settings(); };
    const spanLine = () => { const run = rs.find((r) => r.guid === runSel.value); if (!run) return ''; save(); const sp = C.spanOf(run); return t('sup.span.line', { span: Math.round(sp.L), by: t('sup.span.' + sp.limiting), stress: Math.round(sp.byStress), defl: Math.round(sp.byDefl) }) + (run.mat === 'steel' ? '' : ' ' + (sp.material ? t('sup.span.material.' + sp.material.group, { E: sp.material.E, Sh: sp.material.Sh, status: t('sup.span.status.' + sp.material.status) }) : t('sup.span.notsteel'))); };
    if (rs.length) fillMat(); else mrow.hidden = true;   // the fields show what is kept for the first run's material before anything is saved
    const spanOut = el('p', { 'data-plant-sup-span': '' }, rs.length ? spanLine() : '');
    runSel.addEventListener('change', () => { fillMat(); spanOut.textContent = spanLine(); });
    for (const f of [...Object.values(fs), ...Object.values(mf)]) f.querySelector('input').addEventListener('change', () => { spanOut.textContent = rs.length ? spanLine() : ''; });
    const drawOut = (name, data, mime) => download(name, data, mime);
    return [
      el('h4', {}, t('sup.auto.title')),
      el('p', {}, t('sup.auto.intro')),
      el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin:0.25rem 0' }, ...Object.values(fs)),
      mrow, spanOut, el('p', { class: 'plant-note' }, t('sup.set.note')), el('p', { class: 'plant-note' }, t('sup.set.where')),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' },
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-place': '', on: { click: guard(async () => { save(); const r = await C.place(runSel.value || null); msg.replaceChildren(el('p', {}, t('sup.placed', { n: r.added, steel: r.steel }))); say(t('sup.placed', { n: r.added, steel: r.steel })); again(); }) } }, t('sup.place.btn')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-check': '', on: { click: guard(async () => { save(); const p = C.check(); msg.replaceChildren(p.length ? ul(p.map((x) => x.text)) : el('p', {}, t('sup.check.clean'))); say(p.length ? t('sup.check.found', { n: p.length }) : t('sup.check.clean')); }) } }, t('sup.check.btn')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-loads': '', on: { click: guard(async () => { const r = await C.pushLoads(); const why = r.skipped.length ? ' ' + t('sup.loads.skipped', { n: r.skipped.length }) : ''; msg.replaceChildren(el('p', {}, t('sup.loads.done', { placed: r.placed, loads: r.loads }) + why), el('p', { class: 'plant-note' }, t('sup.loads.note'))); say(t('sup.loads.done', { placed: r.placed, loads: r.loads })); }) } }, t('sup.loads.btn'))),
      el('h4', {}, t('sup.draw.title')),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' },
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-svg': '', on: { click: guard(async () => { makeSheets('svg'); }) } }, t('sup.draw.svg')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-dxf': '', on: { click: guard(async () => { makeSheets('dxf'); }) } }, t('sup.draw.dxf')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-csv': '', on: { click: guard(async () => { makeSchedule(); }) } }, t('sup.draw.csv.btn')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-dwg': '', on: { click: guard(async () => { await makeSheets('dwg'); }) } }, t('sup.draw.dwg')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-xlsx': '', on: { click: guard(async () => { await makeScheduleXlsx(); }) } }, t('sup.draw.xlsx'))),
      drawStale, schedStale,
      el('h4', {}, t('sup.report.title')),
      el('p', {}, t('sup.report.intro')),
      el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' },
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-report': '', on: { click: guard(async () => { save(); makeReport(null); }) } }, t('sup.report.model')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-report-run': '', on: { click: guard(async () => { save(); if (!runSel.value) throw new Error(t('sup.err.run')); makeReport(runSel.value); }) } }, t('sup.report.run')),
        el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-report-xlsx': '', on: { click: guard(async () => { save(); await makeReportXlsx(runSel.value || null); }) } }, t('sup.report.xlsx'))),
      reportStale,
    ];
  }
  const body = [
    el('p', {}, t('sup.intro')),
    rs.length ? el('div', { style: 'display:grid;gap:0.25rem' }, el('label', {}, t('sup.run'), runSel), el('div', { style: 'display:flex;gap:0.25rem;flex-wrap:wrap' }, typeSel, s, mu, k),
      el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-add': '', on: { click: guard(async () => {
        const run = rs.find((r) => r.guid === runSel.value); if (!run) throw new Error(t('sup.err.run'));
        const params = {}; if (mu.value !== '') params.mu = Number(mu.value); if (k.value !== '') params.k = Number(k.value);
        await C.add([{ run, type: typeSel.value, s: Number(s.value || 0), params }]); again();
      }) } }, t('sup.add'))) : el('p', {}, t('sup.noruns')),
    table,
    el('p', {}, el('button', { type: 'button', class: 'btn-line btn-sm-cc', 'data-plant-sup-update': '', on: { click: guard(async () => { const r = await C.update(); msg.replaceChildren(el('p', {}, t('sup.updated', { moved: r.moved, orphans: r.orphans }))); say(t('sup.updated', { moved: r.moved, orphans: r.orphans })); again(); }) } }, t('sup.update.btn'))),
    reactStale, msg, loadsStale, el('p', { class: 'plant-note' }, t('sup.note')),
    ...autoBlock(),
  ];
  return section(t('sec.supports'), body);
}
