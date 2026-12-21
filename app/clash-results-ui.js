/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clash-results-ui.js: the panel side of clash groups, saved results and rule sets (0.13 ORS5.3, lane mw-clash). The engine is
 * clash-results.js (hits, groups, comparing runs) and clash-rules.js (rule sets, clearance check); clash-store.js keeps both in the IFC.
 * mountClashResults(ctx) is called once by clash-ui.js's mountClash, which draws these parts inside the Clash panel:
 *   rulePick()    the rule set chooser and the Rule sets manager
 *   rowExtras(i)  a tick box, the new / still active / approved chips and the Approve button on result row i
 *   node()        the last run's numbers, the grouping buttons, the groups, what was resolved, the BCF button
 *   afterRun(raw) compares a finished run with the saved one, groups carried over, saved with the file
 *   runRules()    runs the chosen rule set
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { toIfcPoint, fromIfcPoint, newGuid, writeBcf } from './bcf.js';
import { ModelWriter } from './model-write.js';
import { ids as lineIds } from './ifc-util.js';
import { clashes } from './clash.js';
import { toHits, compareRuns, carryGroups, groupBy, handGroup, renameGroup, removeGroup, setGroupStatus, setApproved, countsOf, groupRows, groupTopics, foundLine, STATUSES } from './clash-results.js';
import { clashItems } from './issue-fields.js';
import { cleanRuleSet, upsertRuleSet, copyRuleSet, removeRuleSet, exportRuleSets, importRuleSets, runRuleSet, DEFAULTS } from './clash-rules.js';
import { readResult, readRules, saveOp } from './clash-store.js';
import { prepareClash } from './clash-run.js';
import { mergeJournals } from './model-ui.js';
import * as WebIFC from './ifc/api.js';
import { rulesOf, buildRecord, diffRecords } from './clash-record.js';
import { mountClashRecord } from './clash-record-ui.js';   // MW.441: what each run covered

export function mountClashResults(ctx) {
  const { ST, status, entryOf, nameOfKey, keysOfGuids } = ctx;
  const models = () => ctx.models();   // read when used: the list is made after this panel is mounted
  const S = { for: null, result: null, rules: [], active: '', edit: null, manage: false, picked: new Set(), near: '1', handName: '', ids: [], msg: '', running: false };
  const frameC = () => ST.refC || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const now = () => new Date().toISOString();
  const who = () => { try { return window.ccDocInfo?.info.get().author || ''; } catch (e) { return ''; } };
  const midOf = () => { try { return ST.editor?.mid ?? null; } catch (err) { return null; } };
  const W = () => { const e = ST.editor, mid = midOf(); if (!e || mid == null) return null; try { return new ModelWriter(e.W, e.api, mid); } catch (err) { return null; } };   // no model yet while the page is rebuilding one

  const REC = mountClashRecord({ ...ctx, models, result: () => S.result });   // MW.441: the strip, its pin, the record of a run

  // ---- what the file holds: read once per open file, written after every change (one undo step each)
  function load() {
    if (S.for === ST.editor && S.for !== null) return;
    if (ST.editor && midOf() == null) return;   // being rebuilt: read when it is ready
    S.for = ST.editor || null; S.result = null; S.rules = []; S.active = ''; S.edit = null; S.picked = new Set(); S.ids = [];
    const w = W();
    if (!w) return;
    try { S.result = readResult(w); const r = readRules(w); S.rules = r.sets; S.active = r.active; } catch (e) { S.result = null; }
    if (S.result && !ST.clashRes) restoreRaw(); else if (S.result && ST.clashRes) ST.clashRes = linkRows(ST.clashRes);   // rows already on screen: matched with the hits read from the file
  }
  /** The saved hits whose two elements are in the open model, as the panel's own result rows (so Show and Propose fixes work after Open). */
  function restoreRaw() {
    const raw = [], idList = [];
    for (const h of S.result.hits) {
      const [ka] = keysOfGuids([h.ga]), [kb] = keysOfGuids([h.gb]);
      if (ka === undefined || kb === undefined) continue;
      raw.push({ a: ka, b: kb, point: fromIfcPoint(frameC(), h.pt), depth: h.depth, kind: h.kind });
      idList.push(h.id);
    }
    S.ids = idList;
    if (raw.length) { ST.clashRes = raw; ST.clashAt = -1; ST.clashMsg = t('clash.saved.restored', { n: raw.length }); }
  }
  /** S.ids[i] = the id of the hit for row i of the list; rows with no hit are dropped. → the rows kept. */
  function linkRows(raw) {
    const byId = new Map(S.result.hits.map((h) => [h.id, h])), seen = new Set(), keep = [];
    S.ids = [];
    for (const c of raw) {
      const a = infoOf(c.a).guid || 'k' + c.a, b = infoOf(c.b).guid || 'k' + c.b, id = a < b ? a + '|' + b : b + '|' + a;
      if (seen.has(id)) continue;
      seen.add(id);
      const h = byId.get(id) || S.result.hits.find((x) => x.was === id);
      if (h) { keep.push(c); S.ids.push(h.id); }
    }
    return keep;
  }
  function persist(what) {
    if (!ST.editor || ST.mode !== 'ifc') return;
    try {
      const ed = ST.editor, last = ed.changes[ed.changes.length - 1];
      const fold = !!what.result && ed.foldSave && last?.serial === ed.foldSave;   // the check run again by Propose fixes: its saved result
      ed.modelChange(saveOp(what), { label: t('clash.undo.save'), verb: t('clash.verb') });
      if (what.result) ed.foldSave = 0;
      if (fold) ed.foldLast(mergeJournals);                                        // belongs to the fix's own undo step
      S.for = ST.editor;
      ctx.afterEdit?.();
    } catch (e) { status(e.key ? t(e.key) : String(e.message || e), true); }
  }
  const saveResult = () => persist({ result: S.result });
  const saveRules = () => persist({ rules: S.rules, active: S.active });

  // ---- a finished run
  function infoOf(key) {
    const e = entryOf(key);
    let guid = null, cls = '', level = '';
    if (e) {
      const id = key - e.model.keyBase;
      try { guid = e.ifc.api.GetLine(e.model.modelID, id).GlobalId?.value || null; } catch (err) { guid = null; }
      cls = e.model.classOf.get(id) || '';
      const sid = e.model.storeyOf?.get(id);
      if (sid !== undefined) { try { level = String(e.ifc.api.GetLine(e.model.modelID, sid).Name?.value || ''); } catch (err) { level = ''; } }
    }
    return { guid, name: nameOfKey(key), cls, level };
  }
  function afterRun(raw, { rules = '', tol = 0, run = null } = {}) {
    load();
    const C = frameC();
    const hits = toHits(raw, infoOf, (p) => toIfcPoint(C, p));
    const prev = S.result;
    const next = carryGroups(prev, compareRuns(prev, hits, { at: now(), posTol: Math.max(tol, 1e-6), rules, tol }));
    S.result = next;
    if (run) {   // MW.441: the record of what this run covered, and what changed from the run before
      const { record, keys } = buildRecord({ ...REC.gather(run), ruleSet: rules, at: next.runAt, who: who(), ms: Date.now() - run.t0, tested: run.tested, found: hits.length, approved: countsOf(next).approved });
      record.diff = diffRecords(prev?.record, record);
      next.record = record;
      REC.ran(record, keys);
    }
    const keep = linkRows(raw);
    ST.clashRes = keep;
    S.picked = new Set();
    saveResult();
    const n = countsOf(next);
    ST.clashMsg = foundLine(raw, t) + ' ' + t('clash.compare', { newn: n.new, active: n.active, resolved: n.resolved, approved: n.approved });
    status(ST.clashMsg);
  }

  // ---- running a rule set
  function workerClashes(A, B, opts, tested = () => {}) {
    return new Promise((resolve, reject) => {
      let worker = null;
      try { worker = new Worker(import.meta.resolve('./clash-worker.js'), { type: 'module' }); } catch (e) { worker = null; }
      if (!worker) { resolve(clashes(A, B, { ...opts, onProgress: (done, total) => { if (done === total) tested(total); } })); return; }
      worker.onmessage = (e) => { if (e.data.progress) { const [done, total] = e.data.progress; if (done === total) tested(total); return; } worker.terminate(); if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data.result); };
      worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'worker')); };
      worker.postMessage({ clashUrl: import.meta.resolve('./clash.js'), A, B, tolerance: opts.tolerance, skip: opts.skip || null, touch: !!opts.touch });   // copied, not handed over: the clearance check reads the same triangles
    });
  }
  const sysCache = { system: new Map(), host: new Map() };
  /** Which system each element is assigned to and which element hosts it (the wall that holds a door's opening, else the assembly it is part of). */
  function relations() {
    sysCache.system = new Map(); sysCache.host = new Map();   // read again for each run: the model may have changed
    for (const m of models()) {
      const api = m.ifc?.api, mid = m.model?.modelID, kb = m.model?.keyBase || 0;
      if (!api || mid == null) continue;
      const line = (id) => { try { return api.GetLine(mid, id, false); } catch (e) { return null; } };
      const list = (name) => { try { return lineIds(api, mid, name); } catch (e) { return []; } };
      for (const rid of list('IFCRELASSIGNSTOGROUP')) {
        const r = line(rid), g = r?.RelatingGroup?.value ? line(r.RelatingGroup.value) : null;
        if (!g || !/^IFC(DISTRIBUTION|BUILDING)?SYSTEM$/i.test(String(api.GetNameFromTypeCode?.(g.type) || ''))) continue;
        for (const o of r.RelatedObjects || []) sysCache.system.set(kb + o.value, kb + ':' + r.RelatingGroup.value);
      }
      const opening = new Map();   // opening → the element it voids
      for (const rid of list('IFCRELVOIDSELEMENT')) { const r = line(rid); if (r?.RelatingBuildingElement && r.RelatedOpeningElement) opening.set(r.RelatedOpeningElement.value, r.RelatingBuildingElement.value); }
      for (const rid of list('IFCRELFILLSELEMENT')) { const r = line(rid), host = r && opening.get(r.RelatingOpeningElement?.value); if (host !== undefined) sysCache.host.set(kb + r.RelatedBuildingElement.value, kb + host); }
      for (const rid of list('IFCRELAGGREGATES')) { const r = line(rid); if (r?.RelatingObject) for (const o of r.RelatedObjects || []) if (!sysCache.host.has(kb + o.value)) sysCache.host.set(kb + o.value, kb + r.RelatingObject.value); }
    }
    return sysCache;
  }
  async function runRules() {
    load();
    const rs = S.rules.find((x) => x.name === S.active);
    if (!rs) { status(t('clash.rules.pick'), true); return; }
    const src = ctx.sources(), mats = ctx.matrices();
    const find = (v) => src.find((o) => o.value === v)?.keys() || [];
    const gone = rs.pairs.flatMap((p) => [p.a, p.b]).find((v) => /^(link:|links|own)/.test(v) && !src.some((o) => o.value === v));   // MW.1122: a link's set that is not in the list: say so, do not run
    if (gone) { ST.clashRes = null; ST.clashAt = -1; ST.clashMsg = t('clash.link.missing', { set: gone }); status(ST.clashMsg, true); ctx.render(); return; }
    S.running = true; ST.clashRes = null; ST.clashAt = -1; ST.clashMsg = t('clash.rules.running', { name: rs.name }); ctx.render();
    try {
      let stop = false;
      ST.clashRun = { done: 0, total: 0, stop: () => { stop = true; } };
      let rel = null;
      const rec = { t0: Date.now(), tested: 0, checks: [], joined: [], dropped: [], drawn: new Set(), rules: rulesOf(rs), sources: src };
      const out = await runRuleSet(rs, {
        keysOf: find, stop: () => stop,
        prepare: (ka, kb, joined) => prepareClash({ batches: ST.viewer.batches, matrixOf: (bt) => mats.get(bt), ka, kb, models: models(), joined }),
        clashes: (A, B, opts) => workerClashes(A, B, opts, (n) => { rec.tested += n; }),
        checked: ({ a, b, ka, kb, A, B, skip }) => { rec.checks.push({ a: { value: a, keys: ka }, b: { value: b, keys: kb } }); for (const e of [...A, ...B]) rec.drawn.add(e.key); if (skip) rec.joined.push(...skip); },
        dropped: (c, why) => { rec.dropped.push({ a: c.a, b: c.b, why }); },
        systemOf: (k) => (rel ??= relations()).system.get(k), hostOf: (k) => (rel ??= relations()).host.get(k),
      });
      ST.clashRun = null; S.running = false;
      if (stop) { ST.clashMsg = t('clash.stopped'); status(ST.clashMsg); ctx.render(); return; }
      for (const n of out.notes) if (n.startsWith('empty:')) { const [a, b] = n.slice(6).split('|'); rec.checks.push({ a: { value: a, keys: find(a) }, b: { value: b, keys: find(b) } }); }   // an empty side is part of what was checked
      afterRun(out.raw, { rules: rs.name, tol: rs.tolerance, run: rec });
      if (out.notes.some((n) => n.startsWith('empty:'))) ST.clashMsg += ' ' + t('clash.rules.emptypair', { n: out.notes.filter((n) => n.startsWith('empty:')).length });
    } catch (e) {
      ST.clashRun = null; S.running = false; ST.clashMsg = t('clash.failed', { why: String(e.message || e) }); status(ST.clashMsg, true);
    }
    ctx.render();
  }

  // ---- hits and groups
  const hitAt = (i) => (S.result && S.ids[i] ? S.result.hits.find((h) => h.id === S.ids[i]) : null);
  const groupOf = (id) => S.result?.groups.find((g) => g.ids.includes(id));
  const change = (next, save = true) => { S.result = next; if (save) saveResult(); ctx.render(); };
  const chip = (cls, text, attr) => el('span', { className: 'bc-chip ' + cls, ...attr }, text);

  function rowExtras(i) {
    const h = hitAt(i);
    if (!h) return [];
    const g = groupOf(h.id);
    const tick = el('input', { type: 'checkbox', checked: S.picked.has(h.id), 'aria-label': t('clash.pick'), 'data-cr-pick': String(i) });
    tick.addEventListener('change', () => { if (tick.checked) S.picked.add(h.id); else S.picked.delete(h.id); ctx.render(); });
    const kids = [tick,
      chip('bc-chip-' + h.state, t('clash.state.' + h.state), { 'data-cr-state': h.state })];
    if (h.kind === 'soft') kids.push(chip('bc-chip-soft', t('clash.kind.soft'), { 'data-cr-soft': '' }));
    if (h.kind === 'touch') kids.push(chip('bc-chip-touch', t('clash.kind.touch'), { 'data-cr-touch': '' }));
    if (h.approved) kids.push(chip('bc-chip-approved', t('clash.state.approved'), { 'data-cr-approved': '' }));
    if (g) kids.push(chip('bc-chip-group', g.name, { 'data-cr-group': g.id }));
    return kids;
  }
  function approveButton(i) {
    const h = hitAt(i);
    if (!h) return null;
    return el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-approve': String(i), onClick: () => change(setApproved(S.result, [h.id], !h.approved, { by: who(), at: now() })) }, h.approved ? t('clash.unapprove') : t('clash.approve'));
  }

  const num = (v) => { const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
  function showGroup(g) {
    const live = new Set(S.result.hits.map((h) => h.id));
    const keys = [...new Set(g.ids.filter((i) => live.has(i)).flatMap((i) => { const h = S.result.hits.find((x) => x.id === i); return keysOfGuids([h.ga, h.gb]); }))];
    if (!keys.length) return;
    ST.viewer.vis.isolate(keys, { ghost: true }); ST.viewer.applyVisibility(); ST.viewer.select(keys);
    ctx.afterPick(); ctx.showMany(); ST.viewer.frameKeys(keys);
    status(t('clash.group.shown', { name: g.name, n: keys.length }));
  }
  /** MW.235: one issue per group (or lone clash) in the Issues tab; the ones made before are updated, never doubled. → the issues. */
  function makeIssues() {
    const topics = groupTopics(S.result, { author: who(), guid: newGuid });
    if (!topics.length) { status(t('clash.bcf.none'), true); return null; }
    return ST.issuesApi?.make(clashItems(topics))?.made || null;
  }
  async function exportBcf() {
    const topics = makeIssues();
    if (!topics) return;
    const name = String(models()[0]?.name || ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '') + ' clash groups.bcf'; // i18n-ignore: file name of the saved BCF
    const proj = ST.ifc.api.GetLineIDsWithType(ST.model.modelID, WebIFC.IFCPROJECT);
    const projGuid = proj.size() ? ST.ifc.api.GetLine(ST.model.modelID, proj.get(0)).GlobalId?.value : null;
    const bytes = await writeBcf({ topics, file: { name: models()[0]?.name || ST.ifcName, ifcProject: projGuid, date: null } });
    ctx.download(name, bytes, 'application/octet-stream');
    status(t('clash.bcf.saved', { n: topics.length, file: name }));
  }

  function node() {
    load();
    const r = S.result;
    if (!r) return null;
    const n = countsOf(r), kids = [];
    kids.push(el('p', { className: 'bc-muted', 'data-cr-summary': '' }, t('clash.saved.head', { when: (r.runAt || '').replace('T', ' ').slice(0, 16), rules: r.rules || t('clash.rules.none') })),
      el('p', { className: 'bc-clash-counts', 'data-cr-counts': '' },
        chip('bc-chip-new', t('clash.count.new', { n: n.new }), { 'data-cr-n-new': String(n.new) }), ' ', chip('bc-chip-active', t('clash.count.active', { n: n.active }), { 'data-cr-n-active': String(n.active) }), ' ',
        chip('bc-chip-resolved', t('clash.count.resolved', { n: n.resolved }), { 'data-cr-n-resolved': String(n.resolved) }), ' ', chip('bc-chip-approved', t('clash.count.approved', { n: n.approved }), { 'data-cr-n-approved': String(n.approved) }),
        ...(n.touch ? [' ', chip('bc-chip-touch', t('clash.count.warnings', { n: n.touch }), { 'data-cr-n-touch': String(n.touch) })] : [])));
    if (n.total) {
      const dist = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: S.near, 'data-cr-near': '', 'aria-label': t('clash.group.near.dist') });
      dist.addEventListener('input', () => { S.near = dist.value; });
      const hand = el('input', { type: 'text', className: 'bc-input', value: S.handName, placeholder: t('clash.group.hand.name'), 'data-cr-handname': '', 'aria-label': t('clash.group.hand.name') });
      hand.addEventListener('input', () => { S.handName = hand.value; });
      const group = (how) => () => { const d = num(S.near); if (how === 'near' && !(d > 0)) { status(t('clash.group.near.bad'), true); return; } change(groupBy(S.result, how, { distance: d })); };
      kids.push(el('div', { className: 'bc-find-row', 'data-cr-groupbar': '' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-by': 'element', onClick: group('element') }, t('clash.group.element')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-by': 'level', onClick: group('level') }, t('clash.group.level')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-by': 'near', onClick: group('near') }, t('clash.group.near')), dist, el('span', { className: 'bc-muted' }, t('clash.unit.m'))),
        el('div', { className: 'bc-find-row' }, hand,
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', disabled: !S.picked.size, 'data-cr-hand': '', onClick: () => { change(handGroup(S.result, [...S.picked], S.handName)); S.picked = new Set(); S.handName = ''; ctx.render(); } }, t('clash.group.hand', { n: S.picked.size }))));
    }
    const rows = groupRows(r);
    if (rows.length) {
      kids.push(el('ul', { className: 'bc-clash-groups', 'data-cr-groups': '' }, rows.map((g) => {
        const name = el('input', { type: 'text', className: 'bc-input', value: g.name, 'aria-label': t('clash.group.name'), 'data-cr-gname': g.id });
        name.addEventListener('change', () => change(renameGroup(S.result, g.id, name.value)));
        const sel = el('select', { className: 'select-cc', 'aria-label': t('clash.group.status'), 'data-cr-gstatus': g.id }, STATUSES.map((s) => el('option', { value: s }, t('clash.gstatus.' + s))));
        sel.value = g.status;
        sel.addEventListener('change', () => change(setGroupStatus(S.result, g.id, sel.value, { by: who(), at: now() })));
        return el('li', { 'data-cr-group-row': g.id },
          el('div', { className: 'bc-find-row' }, name, el('span', { className: 'n', 'data-cr-gcount': String(g.count) }, t('clash.group.count', { n: g.count }))),
          el('div', { className: 'bc-find-row' }, sel,
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-gshow': g.id, onClick: () => showGroup(r.groups.find((x) => x.id === g.id)) }, t('clash.group.show')),
            el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('clash.group.remove'), 'aria-label': t('clash.group.remove'), 'data-cr-gremove': g.id, onClick: () => change(removeGroup(S.result, g.id)) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
      })));
    }
    if (n.total) kids.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-make': '', onClick: () => makeIssues() }, t('bcf.make')), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cr-bcf': '', onClick: () => { exportBcf().catch((e) => status(String(e.message || e), true)); } }, t('clash.bcf'))));
    if (r.resolved.length) {
      kids.push(el('details', { className: 'bc-find-details', 'data-cr-resolved': '' }, el('summary', {}, t('clash.resolved.head', { n: r.resolved.length })),
        el('ul', { className: 'bc-clash-results' }, r.resolved.map((h) => el('li', { 'data-cr-resolved-row': h.id }, el('span', { className: 'bc-clash-row' }, el('span', {}, t('clash.row', { a: h.na || h.ga, b: h.nb || h.gb })), el('span', { className: 'n' }, h.resolvedAt ? h.resolvedAt.slice(0, 10) : '')))))));
    }
    return el('div', { className: 'bc-clash', 'data-cr': '' }, ...kids);
  }

  // ---- rule sets
  const edit = (set, was) => { S.edit = { was, set: JSON.parse(JSON.stringify(set)) }; ctx.render(); };
  const describe = (s) => t('clash.rules.summary', { pairs: s.pairs.length, tol: s.tolerance, clear: s.clearance });
  function download(name, text) { ctx.download(name, new TextEncoder().encode(text), 'application/json'); }
  function editor() {
    const E = S.edit, set = E.set, src = ctx.sources();
    const field = (label, attr, value, cb) => { const i = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: String(value), [attr]: '' }); i.addEventListener('input', () => cb(i.value)); return el('label', {}, label, i); };
    const box = (label, attr, on, cb) => { const i = el('input', { type: 'checkbox', checked: !!on, [attr]: '' }); i.addEventListener('change', () => cb(i.checked)); return el('label', { className: 'bc-check' }, i, ' ', label); };
    const catSel = (value, attr, cb) => {
      const opts = src.map((o) => ({ value: o.value, label: o.label }));
      if (value && !opts.some((o) => o.value === value)) opts.push({ value, label: value + ' ' + t('clash.rules.notinmodel') });
      const s = el('select', { className: 'select-cc', [attr]: '' }, opts.map((o) => el('option', { value: o.value }, o.label)));
      s.value = value || opts[0].value; if (!value) cb(s.value);
      s.addEventListener('change', () => cb(s.value));
      return s;
    };
    const name = el('input', { type: 'text', className: 'bc-input', value: set.name || '', 'data-rs-name': '' });
    name.addEventListener('input', () => { set.name = name.value; });
    const pairs = (set.pairs ||= []).map((p, i) => el('div', { className: 'bc-find-row', 'data-rs-pair': String(i) }, catSel(p.a, 'data-rs-a', (v) => { p.a = v; }), el('span', { className: 'bc-muted' }, t('clash.rules.against')), catSel(p.b, 'data-rs-b', (v) => { p.b = v; }),
      el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('clash.rules.pair.remove'), 'aria-label': t('clash.rules.pair.remove'), 'data-rs-pair-remove': String(i), onClick: () => { set.pairs.splice(i, 1); ctx.render(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
    const ig = (set.ignore ||= { ...DEFAULTS.ignore });
    return el('div', { className: 'bc-clash bc-rules-edit', 'data-rs-edit': '' },
      el('label', {}, t('clash.rules.name'), name),
      el('p', { className: 'bc-muted' }, t('clash.rules.pairs.help')), ...pairs,
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-addpair': '', onClick: () => { set.pairs.push({ a: src[0].value, b: src[Math.min(1, src.length - 1)].value }); ctx.render(); } }, t('clash.rules.pair.add'))),
      field(t('clash.tolerance'), 'data-rs-tol', set.tolerance ?? DEFAULTS.tolerance, (v) => { set.tolerance = v; }),
      field(t('clash.rules.clearance'), 'data-rs-clear', set.clearance ?? 0, (v) => { set.clearance = v; }),
      box(t('clash.touch.list'), 'data-rs-warn', set.touching === 'warn', (v) => { set.touching = v ? 'warn' : 'ignore'; }),
      el('p', { className: 'bc-muted' }, t('clash.rules.ignore')),
      box(t('clash.skipjoined'), 'data-rs-joined', ig.joined !== false, (v) => { ig.joined = v; }),
      box(t('clash.rules.ig.system'), 'data-rs-sys', ig.sameSystem, (v) => { ig.sameSystem = v; }),
      box(t('clash.rules.ig.host'), 'data-rs-host', ig.sameHost, (v) => { ig.sameHost = v; }),
      field(t('clash.rules.ig.touching'), 'data-rs-touch', ig.touching ?? 0, (v) => { ig.touching = v; }),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-rs-save': '', onClick: () => {
          try { S.rules = upsertRuleSet(S.rules, set, { was: E.was }); S.active = cleanRuleSet(set).name; S.edit = null; saveRules(); ctx.render(); status(t('clash.rules.saved', { name: S.active })); } catch (e) { status(e.key ? t(e.key) : String(e.message || e), true); }
        } }, t('clash.rules.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-cancel': '', onClick: () => { S.edit = null; ctx.render(); } }, t('clash.rules.cancel'))));
  }
  function manager() {
    if (S.edit) return editor();
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-rs-file': '' });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      const r = importRuleSets(await f.text(), S.rules);
      if (r.error) { status(t(r.error), true); return; }
      S.rules = r.list; saveRules(); ctx.render(); status(t('clash.rules.imported', { n: r.added, renamed: r.renamed }));
    });
    const row = (s) => el('li', { 'data-rs-row': s.name },
      el('div', { className: 'bc-find-row' }, el('strong', {}, s.name), el('span', { className: 'bc-muted' }, describe(s))),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-use': s.name, onClick: () => { S.active = s.name; saveRules(); ctx.render(); } }, t('clash.rules.use')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-edit-btn': s.name, onClick: () => edit(s, s.name) }, t('clash.rules.edit')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-copy': s.name, onClick: () => { S.rules = copyRuleSet(S.rules, s.name); saveRules(); ctx.render(); } }, t('clash.rules.copy')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-export': s.name, onClick: () => download(s.name.replace(/[^\w.-]+/g, '_') + '.clash-rules.json', exportRuleSets(S.rules, [s.name])) }, t('clash.rules.export')),
        el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('clash.rules.delete', { name: s.name }), 'aria-label': t('clash.rules.delete', { name: s.name }), 'data-rs-delete': s.name, onClick: () => { S.rules = removeRuleSet(S.rules, s.name); if (S.active === s.name) S.active = ''; saveRules(); ctx.render(); } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
    return el('div', { className: 'bc-clash', 'data-rs-manager': '' },
      S.rules.length ? el('ul', { className: 'bc-clash-results', 'data-rs-list': '' }, S.rules.map(row)) : el('p', { className: 'bc-muted' }, t('clash.rules.empty')),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-new': '', onClick: () => edit({ name: '', pairs: [], tolerance: DEFAULTS.tolerance, clearance: 0, ignore: { ...DEFAULTS.ignore } }, null) }, t('clash.rules.new')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-import': '', onClick: () => file.click() }, t('clash.rules.import')), file,
        S.rules.length ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-export-all': '', onClick: () => download('clash-rules.json', exportRuleSets(S.rules)) }, t('clash.rules.exportall')) : null));
  }
  function rulePick() {
    load();
    const sel = el('select', { className: 'select-cc', 'data-clash-rules': '' }, [el('option', { value: '' }, t('clash.rules.none')), ...S.rules.map((s) => el('option', { value: s.name }, s.name))]);
    sel.value = S.rules.some((s) => s.name === S.active) ? S.active : '';
    sel.addEventListener('change', () => { S.active = sel.value; saveRules(); ctx.render(); });
    const open = el('details', { className: 'bc-find-details', 'data-rs-details': '' }, el('summary', {}, t('clash.rules.manage')), manager());
    open.open = S.manage || !!S.edit;
    open.addEventListener('toggle', () => { S.manage = open.open; });
    const cur = S.rules.find((s) => s.name === S.active);
    return [el('label', {}, t('clash.rules.label'), sel), cur ? el('p', { className: 'bc-muted', 'data-rs-current': '' }, describe(cur)) : null, open];
  }
  const rulesActive = () => { load(); return S.rules.some((s) => s.name === S.active); };

  const strip = () => { load(); return REC.strip(); };
  return { rulePick, rulesActive, runRules, rowExtras, approveButton, node, strip, selectionChanged: REC.selectionChanged, afterRun, load, state: () => S };
}
