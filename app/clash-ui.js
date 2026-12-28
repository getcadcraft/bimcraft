/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clash-ui.js: bimcraft.js's 5 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountClash(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { find } from './ifc-find.js';
import { el } from './ui-util.js';
import { fmtLength } from './measure.js';
import { parseLen, getDisplayUnits } from './model-units.js';
import { clashes } from './clash.js';
import { mountClashResults } from './clash-results-ui.js';   // ORS5.3: groups, saved results, rule sets
import { rulesOf, runLine } from './clash-record.js';
import { foundLine } from './clash-results.js';
import { layerMatrices, prepareClash, resolveSet } from './clash-run.js';
import { linkSets } from './clash-link-sets.js';   // MW.1122: this model / its parts / linked models / one link / linked roofs, slabs and coverings   // 0.12 AC.22: the set-up shared with the assistant's clash_check (check-tools.js)

export function mountClash(ctx) {
  const { ST, ui, status, frame, treeView, afterPick, readSets, keysOfGuids, nameOfKey, index, showMany, entryOf, showTab } = ctx;

  // ORS5.3: groups, saved results (compared with the last run, kept in the file) and rule sets; this panel calls it at the marked places
  const CR = mountClashResults({ ST, status, entryOf, nameOfKey, keysOfGuids, readSets, models: () => ctx.models, afterEdit: (...a) => ctx.afterEdit?.(...a), afterPick, showMany, download: (...a) => ctx.download(...a), renderIssues: () => ctx.renderIssues?.(),
    sources: () => clashSources(), matrices: () => layerMatrices(ST.viewer.layers.values()), render: () => renderClash() });

  const linkEntries = () => linkSets(ctx.models, (m) => !!m.link, (m) => m.name).map((s) => ({ value: s.value, keys: s.keys,
    label: s.value === 'own' ? t('clash.src.own', { n: s.n }) : s.value === 'own:parts' ? t('clash.src.parts', { n: s.n }) : s.value === 'links' ? t('clash.src.links', { n: s.n }) : s.value === 'links:cover' ? t('clash.src.cover', { n: s.n }) : t('clash.src.link', { name: s.name, n: s.n }) }));

  function clashSources() {
    const out = [{ value: 'pick', label: t('clash.src.pick', { n: ST.viewer.selection.size }), keys: () => [...ST.viewer.selection] }, { value: 'all', label: t('clash.src.all'), keys: () => [...ST.viewer.allKeys()].filter((k) => { const e = entryOf(k); return !e || e.model.classOf.get(k - e.model.keyBase) !== 'IfcSpace'; }) }];   // rooms are not clash objects (pick Class: Space to check them)
    const byCls = new Map();
    for (const m of ctx.models) for (const [id, c] of m.model.classOf) { if (!byCls.has(c)) byCls.set(c, []); byCls.get(c).push(m.model.keyBase + id); }
    for (const [c, ks] of [...byCls].sort((a, b) => b[1].length - a[1].length)) out.push({ value: 'cls:' + c, label: t('clash.src.class', { cls: c.replace(/^Ifc/, ''), n: ks.length }), keys: () => ks });
    for (const st of readSets()) out.push({ value: 'set:' + st.name, label: t('clash.src.set', { name: st.name }), keys: () => find(index(), st) });
    out.splice(2, 0, ...linkEntries(), ...ctx.mepStruct.sources());   // 0.7 LC.9: pipes and ducts, walls, slabs, beams, columns, the structure
    for (const h of ST.hostSets) out.push({ value: 'host:' + h.value, label: h.label, keys: () => keysOfGuids(h.guids) });   // BK.45: a host's model layers (Super) as sets to check against each other
    return out;
  }

  function renderClash() {
    if (!ui.clash) return;
    ui.clashSec.hidden = ST.mode !== 'ifc' || !ST.model;
    if (ui.clashSec.hidden || !ui.clashDetails.open) return;
    const src = clashSources();
    const pick = (cur, set, lbl, attr) => {
      const sel = el('select', { className: 'select-cc', [attr]: '' }, src.map((o) => el('option', { value: o.value }, o.label)));
      sel.value = src.some((o) => o.value === cur) ? cur : src[0].value;
      sel.addEventListener('change', () => set(sel.value));
      return el('label', {}, lbl, sel);
    };
    const tol = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: ST.clashTol, 'data-clash-tol': '' });
    tol.addEventListener('input', () => { ST.clashTol = tol.value; });
    const joined = el('input', { type: 'checkbox', checked: ST.clashJoined !== false, 'data-clash-joined': '' });
    joined.addEventListener('change', () => { ST.clashJoined = joined.checked; });
    const touch = el('input', { type: 'checkbox', checked: !!ST.clashTouch, 'data-clash-touch': '' });
    touch.addEventListener('change', () => { ST.clashTouch = touch.checked; });
    const byRules = CR.rulesActive();   // ORS5.3: a rule set names the categories, tolerance and ignore rules; the choices below are for a run without one
    const kids = [...CR.rulePick(), ...(byRules ? [] : [pick(ST.clashA, (v) => { ST.clashA = v; }, t('clash.a'), 'data-clash-a'), pick(ST.clashB, (v) => { ST.clashB = v; }, t('clash.b'), 'data-clash-b'), el('label', {}, t('clash.tolerance'), tol), el('label', { className: 'bc-check' }, touch, ' ', t('clash.touch.list')),
      el('label', { className: 'bc-check' }, joined, ' ', t('clash.skipjoined'))]),
      ...(ctx.models.some((m) => m.link) && !byRules ? [el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-clash-links': '', onClick: () => { ST.clashA = 'own:parts'; ST.clashB = 'links:cover'; renderClash(); runClash(); } }, t('clash.links.run')))] : []),   // MW.1122: the ready-made run, like the pipes and ducts one
      el('div', { className: 'bc-find-row' }, ST.clashRun
        ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-clash-cancel': '', onClick: () => { ST.clashRun?.stop(); } }, t('clash.cancel'))
        : el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-clash-run': '', onClick: byRules ? CR.runRules : runClash }, t('clash.run')))];
    if (ST.clashRun) kids.push(el('progress', { className: 'bc-clash-progress', max: String(ST.clashRun.total || 1), value: String(ST.clashRun.done || 0), 'data-clash-progress': '' }));
    kids.push(CR.strip());   // MW.441: what the last run covered, at the head of the results
    if (ST.clashMsg) kids.push(el('p', { className: 'bc-muted', 'data-clash-msg': '' }, ST.clashMsg));
    if (ST.clashRes && ST.clashRes.some((c) => c.kind !== 'touch' && !c.touch) && ST.clashFix) kids.push(el('div', { className: 'bc-find-row' }, ST.clashFix.button()));   // 0.9 EG.42 (clashfix-bim.js): Propose fixes
    if (ST.clashRes && ST.clashRes.length) kids.push(el('ul', { className: 'bc-clash-results', 'data-clash-results': '' }, ST.clashRes.map((c, i) => el('li', {},
      el('button', { type: 'button', className: 'bc-clash-row', 'aria-pressed': i === ST.clashAt ? 'true' : 'false', 'data-clash-row': String(i), onClick: () => showClash(i) },
        el('span', {}, t('clash.row', { a: nameOfKey(c.a), b: nameOfKey(c.b) })), el('span', { className: 'n' }, c.kind === 'touch' || c.touch ? '' : fmtLength(c.depth))),
      ...CR.rowExtras(i),   // ORS5.3: tick box and the new / still active / approved chips
      i === ST.clashAt ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-clash-issue': '', onClick: () => clashIssue(c) }, t('clash.issue')) : null,
      i === ST.clashAt ? CR.approveButton(i) : null))));
    kids.push(CR.node());   // ORS5.3: the last run's numbers, the groups, what was resolved
    ui.clash.replaceChildren(el('div', { className: 'bc-clash' }, ...kids.filter(Boolean)), ctx.mepStruct.node((a, b) => { ST.clashA = a; ST.clashB = b; renderClash(); runClash(); }), ctx.mepRoute.node(), ...(ctx.clearance ? [ctx.clearance.node()] : []));   // s-3357: Service clearances
  }
  async function runClash() {
    const tolText = String(ST.clashTol).trim().replace(',', '.');   // GH.3-A: a bare number is metres (the label says so); a unit mark (2 cm, 1/2") is read in that unit
    const tol = /^-?[\d.]+$/.test(tolText) ? Number(tolText) : parseLen(tolText, getDisplayUnits()) / 1000;
    if (!Number.isFinite(tol) || tol < 0) { status(t('clash.bad.tolerance'), true); return; }
    const src = clashSources();
    let a, b;
    try { a = resolveSet(src, ST.clashA, 0); b = resolveSet(src, ST.clashB, 1); } catch (e) { if (!e.missingSet) throw e; ST.clashMsg = t('clash.link.missing', { set: e.missingSet }); status(ST.clashMsg, true); renderClash(); return; }   // MW.1122: no fallback for a link's set
    const ka = a.keys(), kb = b.keys();
    if (!ka.length || !kb.length) { status(t('clash.empty'), true); return; }
    // world triangles through each model's placement (clash-run.js)
    const mats = layerMatrices(ST.viewer.layers.values());
    const { A, B, skip } = prepareClash({ batches: ST.viewer.batches, matrixOf: (bt) => mats.get(bt), ka, kb, models: ctx.models, joined: ST.clashJoined });
    const touch = !!ST.clashTouch;
    ST.clashRes = null; ST.clashAt = -1; ST.clashMsg = '';
    const rec = { t0: Date.now(), tested: 0, checks: [{ a: { value: a.value, keys: ka }, b: { value: b.value, keys: kb } }], joined: skip || [], dropped: [], drawn: new Set([...A, ...B].map((e) => e.key)), rules: rulesOf(null, { tol, joined: ST.clashJoined !== false, touch }), sources: src };   // MW.441: taken before the triangles are handed to the worker
    const run = { done: 0, total: 0, stop: null };
    ST.clashRun = run;
    renderClash();
    const jobName = t('clash.title'), LOG = window.ccAboutLog;   // MW.1481: the check's start, end or stop in Help > Activity log
    LOG?.step?.(LOG.word('shell.actlog.step.job', { name: jobName }))?.end();
    const job = LOG?.step?.(LOG.word('shell.actlog.step.job.done', { name: jobName }));
    const finish = (res, why) => {
      if (ST.clashRun !== run) return;
      ST.clashRun = null;
      if (res) job?.end(); else if (why) job?.fail(why); else LOG?.step?.(LOG.word('shell.actlog.step.job.stopped', { name: jobName }))?.end();
      if (res) { ST.clashRes = res; ST.clashMsg = foundLine(res, t); status(ST.clashMsg); rec.tested = run.total; CR.afterRun(res, { tol, run: rec }); }   // ORS5.3: compared with the saved run, kept in the file
      else { ST.clashMsg = why ? t('clash.failed', { why }) : t('clash.stopped'); status(ST.clashMsg, !!why); }
      renderClash();
    };
    let worker = null;
    try { worker = new Worker(import.meta.resolve('./clash-worker.js'), { type: 'module' }); } catch (e) { worker = null; }
    if (!worker) {   // no worker here: on this thread
      await frame();
      try { finish(clashes(A, B, { tolerance: tol, skip, touch, onProgress: (done, total) => { run.total = total; } })); } catch (e) { finish(null, e.message); }
      return;
    }
    run.stop = () => { worker.terminate(); finish(null, ''); };
    worker.onmessage = (e) => {
      if (e.data.progress) { [run.done, run.total] = e.data.progress; const pr = ui.clash.querySelector('[data-clash-progress]'); if (pr) { pr.max = String(run.total || 1); pr.value = String(run.done); } status(t('clash.progress', { done: run.done, total: run.total })); }
      else { worker.terminate(); if (e.data.error) finish(null, e.data.error); else finish(e.data.result); }
    };
    worker.onerror = (e) => { worker.terminate(); finish(null, e.message || 'worker'); };
    worker.postMessage({ clashUrl: import.meta.resolve('./clash.js'), A, B, tolerance: tol, skip, touch }, [...A, ...B].map((x) => x.tris.buffer).filter((b2, i, all) => all.indexOf(b2) === i));
  }
  function showClash(i) {
    const c = ST.clashRes[i];
    ST.clashAt = i;
    CR.selectionChanged();   // MW.441: the record strip closes unless pinned
    ST.viewer.vis.isolate([c.a, c.b], { ghost: true });
    ST.viewer.applyVisibility();
    ST.viewer.select([c.a, c.b]);
    afterPick();
    showMany();
    ST.viewer.frameKeys([c.a, c.b]);
    treeView.sync();
    renderClash();
    status(t('clash.shown', { a: nameOfKey(c.a), b: nameOfKey(c.b) }));
  }
  function clashIssue(c) {
    showTab('issues');
    ST.issueForm = true;
    ctx.renderIssues();
    const f = ui.issues.querySelector('[data-bcf-f-title]');
    const d = ui.issues.querySelector('[data-bcf-f-comment]'), line = runLine(CR.state().result?.record);   // MW.441: the issue names the run
    if (d && line) { d.value = line; d.dispatchEvent(new Event('input', { bubbles: true })); }
    if (f) { f.value = t('clash.issue.title', { a: nameOfKey(c.a), b: nameOfKey(c.b) }); f.dispatchEvent(new Event('input', { bubbles: true })); f.focus(); }
  }
  ui.clashDetails?.addEventListener('toggle', () => { if (ui.clashDetails.open) renderClash(); });
  window.bimcraftClash = { set: (a, b, tol, joined, warn) => { ST.clashA = a; ST.clashB = b; ST.clashTol = String(tol); if (joined !== undefined) ST.clashJoined = !!joined; if (warn !== undefined) ST.clashTouch = !!warn; ui.clashDetails.open = true; renderClash(); }, results: () => ST.clashRes, run: runClash };   // for tests

  // 0.12 AC.22: what the assistant's clash_check needs, to run the same set-up and the same clashes() as the button (check-tools.js)
  ST.clashApi = { sources: clashSources, input: () => { const mats = layerMatrices(ST.viewer.layers.values()); return { batches: ST.viewer.batches, matrixOf: (bt) => mats.get(bt), models: ctx.models }; } };

  return { renderClash, runClash };
}
