/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-content-ui.js: "Check the drawings against the model" under the advice list of the Sheet sets page (MW.1790). The rules are in
 * sheet-content-check.js, the reading and the fixes in sheet-content-read.js. It runs only when asked; the last result is kept until
 * the model changes, and a fix that is undone brings its line back.
 *
 *   mountSheetContent({ dlg, t, ed(), ready(), commit(op, label), goTo(finding), placeSheet(finding), problems }) → { node() }
 */
import { el } from './ui-util.js';
import { busy } from './app-busy.js';
import { checkSteps } from './sheet-content-check.js';
import { readCheck, fixOp, tagAllFix } from './sheet-content-read.js';

/** The state of the model: the same after an undo as before the change it takes back. */
const editors = new WeakMap();   // the model's own id changes on every reload; the editor (and its steps) stays
let opened = 0;
const stateOf = (ed) => {
  if (!ed) return '';
  if (!editors.has(ed)) editors.set(ed, ++opened);
  return editors.get(ed) + ':' + ed.changes.length + ':' + (ed.changes[ed.changes.length - 1]?.serial || 0);
};
const tick = () => new Promise((ok) => setTimeout(ok, 0));

export function mountSheetContent(ctx) {
  const { t, dlg } = ctx;
  const root = el('section', { className: 'bc-shs-check', 'data-shs-check': '' });
  const kept = new Map();   // model state → result: the results of states that a fix or an undo leads to
  let result = null, running = false, note = '', source = null;

  const findingText = (f) => t(f.key, f.params);
  function post(findings) {
    const P = ctx.problems?.() || window.ccProblems;
    if (!P?.source) return;
    source ||= P.source({ id: 'bimcraft.sheetcontent', kind: 'check', label: t('shs.check.source') });
    source.set(findings.map((f) => ({
      code: 'sheetcontent.' + f.rule, severity: f.level === 'note' ? 'note' : 'warning', part: f.id,
      text: t('shs.check.onsheet', { sheet: f.number, text: findingText(f) }),
      about: f.about.slice(0, 50).map((g) => ({ kind: 'element', id: g, label: f.params.name || g })), source: { name: 'bimcraft.sheetcontent' },
    })));
  }

  async function run() {
    if (running) return;
    running = true; note = '';
    try {
      await ctx.ready?.();
      const ed = ctx.ed();
      if (!ed) return;
      const state = stateOf(ed);
      await busy({ title: t('shs.check.busy'), delayMs: 0, parent: dlg }, async (job) => {
        const input = readCheck(ed), steps = checkSteps(input), total = input.sheets.length;
        let findings = [], done = 0;
        for (;;) {
          if (job.signal.aborted || done >= total) break;
          job.stage(t('shs.check.progress', { n: done + 1, m: total })).progress(done / total);
          await tick();
          if (job.signal.aborted) break;
          const r = steps.next();
          if (r.done) break;
          findings = r.value.findings.slice(); done = r.value.done;
        }
        result = { findings, done, total, stopped: done < total };
      });
      kept.clear();
      result.state = state;
      kept.set(state, result);
      post(result.findings);
    } catch (e) { console.error(e); note = t('shs.check.failed', { why: e.message || String(e) }); }
    finally { running = false; draw(); }
  }

  /** One fix, one undo step; its lines leave the list and the Problems window. */
  async function apply(fix, label, gone) {
    const ed = ctx.ed();
    if (!ed || running || result?.state !== stateOf(ed)) { draw(); return; }
    let op = null;
    try { op = fixOp(ed, fix); } catch (e) { console.error(e); }
    if (!op) { note = t('shs.check.nofix'); draw(); return; }
    await ctx.commit(op, label);
    await ctx.ready?.();
    const state = stateOf(ctx.ed());
    if (state === result.state) { note = t('shs.check.nofix'); draw(); return; }
    result = { ...result, state, findings: result.findings.filter((f) => !gone(f)) };
    kept.set(state, result);
    note = '';
    post(result.findings);
    draw();
  }

  function row(f, stale) {
    const li = el('li', { className: 'bc-shs-finding', 'data-shs-finding': f.rule, 'data-shs-id': f.id, 'data-level': f.level },
      el('span', { className: f.level === 'note' ? 'bc-sub' : '' }, findingText(f)), ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-shs-goto': '', disabled: stale, onClick: () => ctx.goTo(f) }, t('shs.check.goto')));
    const fix = f.fix;
    if (fix) {
      const words = t('shs.check.fix.' + (fix.kind === 'tag' ? 'tag' : fix.kind));
      li.append(' ', el('button', { type: 'button', className: (fix.kind === 'delete' ? 'btn-danger' : 'btn-line') + ' btn-sm-cc', 'data-shs-fix': fix.kind, disabled: stale,
        onClick: () => (fix.kind === 'place' ? ctx.placeSheet(f)
          : apply(fix, words, (x) => x.id === f.id || (fix.kind === 'delete' && x.fix?.kind === 'delete' && x.fix.ref === fix.ref) || (fix.kind === 'show' && x.fix?.kind === 'show' && x.fix.level === fix.level && x.fix.viewKind === fix.viewKind))) }, words));
    }
    return li;
  }

  function draw() {
    const ed = ctx.ed();
    const state = stateOf(ed);
    if (result && result.state !== state && kept.has(state)) { result = kept.get(state); post(result.findings); }
    const stale = !!result && result.state !== state;
    const parts = [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-shs-check-run': '', onClick: run }, t('shs.check.run')), el('p', { className: 'bc-sub' }, t('shs.check.own'))];
    if (note) parts.push(el('p', { className: 'bc-err', 'data-shs-check-note': '' }, note));
    if (result) {
      if (result.stopped) parts.push(el('p', { className: 'bc-sub', 'data-shs-check-stopped': '' }, t('shs.check.stopped', { n: result.done, m: result.total })));
      if (stale) parts.push(el('p', { className: 'bc-sub', 'data-shs-check-stale': '' }, t('shs.check.stale')));
      parts.push(el('p', { 'data-shs-check-count': String(result.findings.length) }, result.total === 0 ? t('shs.check.nosheets') : result.findings.length ? t('shs.check.count', { n: result.findings.length }) : t('shs.check.none')));
      const bySheet = new Map();
      for (const f of result.findings) (bySheet.get(f.sheet) || bySheet.set(f.sheet, []).get(f.sheet)).push(f);
      for (const [sheet, list] of bySheet) {
        const ul = el('ul', { className: 'bc-shs-advice' }), views = new Map();
        for (const f of list) { ul.append(row(f, stale)); if (f.rule === 'untagged' && f.fix) (views.get(f.viewKey) || views.set(f.viewKey, []).get(f.viewKey)).push(f); }
        const all = [...views.values()].filter((v) => v.length > 1).map((v) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-shs-tagall': v[0].viewKey, disabled: stale,
          onClick: () => { const ids = new Set(v.map((f) => f.id)); apply(tagAllFix(v), t('shs.check.fix.tagall', { view: v[0].view }), (x) => ids.has(x.id)); } }, t('shs.check.fix.tagall', { view: v[0].view })));
        parts.push(el('div', { 'data-shs-check-sheet': sheet }, el('h4', { className: 'bc-h' }, t('shs.check.sheet', { sheet: list[0].number })), ul, ...all));
      }
    }
    root.replaceChildren(...parts);
  }

  return { node() { draw(); return root; } };
}
