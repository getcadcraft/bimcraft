/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-ui.js: bimcraft.js's 11 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountCompare(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { propertyIndex, CATEGORICAL } from './ifc-props.js';
import * as WebIFC from './ifc/api.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fmtLength } from './measure.js';
import { compareModels, compareWords, compareCsv } from './ifc-compare.js';
import { elementTriangles } from './rev-history.js';

export function mountCompare(ctx) {
  const { ST, ui, status, treeView, fdClear, pickKeys, models, theme, index, fieldLabel, colorOff, cur, entryOf, syncVis, download, guard, revs } = ctx;

  const ixOf = (m) => (m === cur() ? index() : (m.ix ??= propertyIndex(WebIFC, m.ifc.api, m.model.modelID, m.model)));
  // 0.15: a side is one of the open models, or a saved revision of the file opened from Documents ({ isRev, rev, sha }). A revision is never
  // put in the scene: what the lists and the CSV need of it is read while it is loaded (cmpRes.info), its shapes are drawn as ghosts.
  const keyName = (k) => { if (ST.cmpRes?.info?.has(k)) return ST.cmpRes.info.get(k).name; const e = entryOf(k); if (!e) return '#' + k; const id = k - e.model.keyBase; const ix = ixOf(e), num = ix.value('p:CadCraft_ElementNumber.Number', id); return (ix.value('name', id) ?? '#' + id) + (num ? ' #' + num : '') + ' (' + e.name + ')'; };   // MW.492: the element number beside the name
  const keyGuid = (k) => { if (ST.cmpRes?.info?.has(k)) return ST.cmpRes.info.get(k).guid; const e = entryOf(k); return e ? ixOf(e).value('guid', k - e.model.keyBase) ?? '' : ''; };
  const CMP_SHOWN = 100;
  let ghosts = [];
  const dropGhosts = () => { for (const n of ghosts) ST.viewer?.setOverlay(n, null); ghosts = []; };
  const sideName = (s) => (s.isRev ? t('rev.choice', { rev: s.rev }) : s.name);
  function renderCompare() {
    revs.render();
    if (!ui.cmp) return;
    const saved = revs.list();
    ui.cmpDetails.hidden = models.length < 2 && !saved.length;
    if (ui.cmpDetails.hidden) { if (ST.cmpRes) clearCompare(true); return; }
    if (!ui.cmpDetails.open) return;
    const revOf = (s) => (s?.isRev ? saved.find((r) => r.rev === s.rev && r.sha === s.sha) : null);
    const valid = (s) => !!s && (s.isRev ? !!revOf(s) : models.includes(s));
    if (!valid(ST.cmpNew)) ST.cmpNew = saved.length ? revs.entry() : cur();
    if (!valid(ST.cmpOld) || ST.cmpOld === ST.cmpNew) {
      const r = saved[saved.length - 2] || saved[saved.length - 1];
      ST.cmpOld = (models.length < 2 || !models.some((m) => m !== ST.cmpNew)) && r ? { isRev: true, ...r } : models.find((m) => m !== ST.cmpNew);
    }
    const value = (s) => (s.isRev ? 'r:' + s.rev : String(s.mi));
    const pick = (now, set, lbl, attr) => {
      const sel = el('select', { className: 'select-cc', [attr]: '' }, models.map((m) => el('option', { value: String(m.mi) }, m.name)),
        saved.length ? el('optgroup', { label: t('rev.group', { file: revs.entry().name }) }, saved.map((r) => el('option', { value: 'r:' + r.rev }, t('rev.choice', { rev: r.rev })))) : null);
      sel.value = value(now);
      sel.addEventListener('change', () => { const r = saved.find((x) => 'r:' + x.rev === sel.value); set(r ? { isRev: true, ...r } : models.find((m) => String(m.mi) === sel.value)); renderCompare(); });
      return el('label', {}, lbl, sel);
    };
    const pal = CATEGORICAL[theme()];
    const sw = (c) => el('span', { className: 'bc-sw', style: 'background:' + c, 'aria-hidden': 'true' });
    const item = (k, what) => el('li', {}, ST.cmpRes.info?.has(k) ? el('span', { 'data-cmp-ghost': '' }, keyName(k)) : el('button', { type: 'button', className: 'bc-linkbtn', 'data-cmp-pick': '', title: keyName(k), onClick: () => pickKeys([k]) }, keyName(k)), what ? el('span', { className: 'bc-cmp-what' }, what) : null);
    const list = (keys, f) => el('ul', {}, ...keys.slice(0, CMP_SHOWN).map(f), keys.length > CMP_SHOWN ? el('li', { className: 'bc-muted' }, t('cmp.more', { n: keys.length - CMP_SHOWN })) : null);
    const selBox = el('input', { type: 'checkbox', checked: !!ST.cmpSel, 'data-cmp-selected': '' });
    selBox.addEventListener('change', () => { ST.cmpSel = selBox.checked; });
    const kids = [el('p', { className: 'bc-muted' }, t('cmp.intro')),
      el('div', { className: 'bc-clash' }, pick(ST.cmpOld, (m) => { ST.cmpOld = m; }, t('cmp.old'), 'data-cmp-old'), pick(ST.cmpNew, (m) => { ST.cmpNew = m; }, t('cmp.new'), 'data-cmp-new')),
      el('label', { className: 'bc-find-row' }, selBox, ' ', t('cmp.selected')),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-cmp-run': '', onClick: runCompare }, t('cmp.run')),
        ST.cmpRes ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cmp-clear': '', onClick: () => clearCompare() }, t('cmp.clear')) : null,
        ST.cmpRes ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cmp-csv': '', onClick: compareDownload }, el('i', { className: 'bi bi-download', 'aria-hidden': 'true' }), ' ', t('cmp.csv')) : null,
          ST.cmpRes ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cmp-words': '', onClick: compareCopyWords }, el('i', { className: 'bi bi-chat-left-text', 'aria-hidden': 'true' }), ' ', t('cmp.words')) : null)];
    if (ST.cmpRes) {
      const what = (c) => [c.props.length ? t('cmp.props', { n: c.props.length }) + ': ' + c.props.slice(0, 3).map((p) => p.field.replace(/^p:/, '')).join(', ') : '', c.moved ? t('cmp.moved.u', { d: fmtLength(c.moved) }) : '', c.reshaped ? t('cmp.reshaped') : ''].filter(Boolean).join('; ');   // i18n-ignore: separators between translated parts
      kids.push(el('ul', { className: 'bc-cmp-sum', 'data-cmp-res': '' },
        el('li', { 'data-cmp': 'added' }, el('div', { className: 'bc-check-head' }, sw(pal[1]), el('span', {}, t('cmp.added')), el('span', { className: 'n' }, String(ST.cmpRes.added.length))), list(ST.cmpRes.added, (k) => item(k))),
        el('li', { 'data-cmp': 'removed' }, el('div', { className: 'bc-check-head' }, sw(pal[0]), el('span', {}, t('cmp.removed')), el('span', { className: 'n' }, String(ST.cmpRes.removed.length))), list(ST.cmpRes.removed, (k) => item(k))),
        el('li', { 'data-cmp': 'changed' }, el('div', { className: 'bc-check-head' }, sw(pal[2]), el('span', {}, t('cmp.changed')), el('span', { className: 'n' }, String(ST.cmpRes.changed.length))), list(ST.cmpRes.changed, (c) => item(ST.cmpRes.info?.has(c.b) && !ST.cmpRes.info.has(c.a) ? c.a : c.b, what(c))))),
        el('p', { className: 'bc-muted' }, t('cmp.same', { n: ST.cmpRes.same })),
        ST.cmpRes.dupes.length ? el('p', { className: 'bc-muted' }, t('cmp.dupes', { n: ST.cmpRes.dupes.length })) : null);
    }
    ui.cmp.replaceChildren(...kids.filter(Boolean));
  }
  function runCompare() {
    const old = ST.cmpOld, neu = ST.cmpNew;
    if (!old || !neu || old === neu || (old.isRev && neu.isRev && old.sha === neu.sha)) { status(t('cmp.same.file'), true); return null; }
    let only = null;
    if (ST.cmpSel) {
      only = new Set([...ST.viewer.selection].map((k) => { const e = entryOf(k); return e ? ixOf(e).value('guid', k - e.model.keyBase) : null; }).filter(Boolean));
      if (!only.size) { status(t('cmp.sel.none'), true); return null; }
    }
    if (ST.colorField) colorOff();
    if (ST.fdOn) fdClear(true);
    const side = (m) => ({ ix: ixOf(m), model: m.model, matrix: ST.viewer.modelMatrix(m.mi) });
    if (!old.isRev && !neu.isRev) return finish(compareModels(side(old), side(neu), { only }), [old, neu]);
    return guard(async () => {
      status(t('rev.reading', { rev: (old.isRev ? old : neu).rev }));
      let A = null, B = null;
      try {
        A = old.isRev ? await revs.loadSide(old, 63) : side(old);
        B = A && (neu.isRev ? await revs.loadSide(neu, 62) : side(neu));
        if (!A || !B) return;
        const res = compareModels(A, B, { only });
        keep(res, A, B, old, neu);
        finish(res, [old, neu]);
      } finally { if (old.isRev) A?.close(); if (neu.isRev) B?.close(); }
    });
  }
  /** What is needed of a revision side once it is closed: names, GlobalIds, shapes and field names. */
  function keep(res, A, B, old, neu) {
    res.info = new Map(); res.shapes = []; res.fields = [...B.ix.fields, ...A.ix.fields];
    const note = (side, desc, key) => {
      const id = key - side.model.keyBase, num = side.ix.value('p:CadCraft_ElementNumber.Number', id);
      if (desc.isRev) res.info.set(key, { name: (side.ix.value('name', id) ?? '#' + id) + (num ? ' #' + num : '') + ' (' + desc.rev + ')', guid: side.ix.value('guid', id) ?? '' });
    };
    const shape = (side, key, tone) => res.shapes.push({ tone, faces: elementTriangles(side.model, side.matrix, key) });
    for (const k of res.removed) { note(A, old, k); if (old.isRev) shape(A, k, 0); }
    for (const k of res.added) { note(B, neu, k); if (neu.isRev) shape(B, k, 1); }
    for (const c of res.changed) {
      note(A, old, c.a); note(B, neu, c.b);
      if (old.isRev && (c.moved || c.reshaped || neu.isRev)) shape(A, c.a, 2);   // where and how it was
      if (neu.isRev && !old.isRev) shape(B, c.b, 2);
    }
  }
  function finish(res, pair) {
    ST.cmpRes = res;
    ST.cmpPair = pair;
    paintCompare();
    renderCompare();
    status(t('cmp.done', { added: res.added.length, removed: res.removed.length, changed: res.changed.length }));
    return res;
  }
  function paintCompare() {
    const pal = CATEGORICAL[theme()], colors = new Map(), res = ST.cmpRes, here = (k) => !res.info?.has(k);
    for (const k of res.added) if (here(k)) colors.set(k, pal[1]);
    for (const k of res.removed) if (here(k)) colors.set(k, pal[0]);
    for (const c of res.changed) { const k = here(c.b) ? c.b : c.a; if (here(k)) colors.set(k, pal[2]); }
    ST.viewer.setColors(colors);
    ST.viewer.vis.isolate([...colors.keys()], { ghost: true });
    ST.viewer.applyVisibility();
    dropGhosts();
    for (const [tone, color] of [[1, pal[1]], [0, pal[0]], [2, pal[2]]]) {
      const faces = (res.shapes || []).filter((s) => s.tone === tone && s.faces.length).map((s) => s.faces);
      if (!faces.length) continue;
      ST.viewer.setOverlay('cmp-rev-' + tone, { faces, color, opacity: 0.45, onTop: true });
      ghosts.push('cmp-rev-' + tone);
    }
    treeView.sync();
    syncVis();
  }
  function clearCompare(quiet = false) {
    ST.cmpRes = null; ST.cmpPair = null;
    dropGhosts();
    ST.viewer?.setColors(null);
    if (ST.viewer) { ST.viewer.vis.showAll(); ST.viewer.applyVisibility(); treeView.sync(); syncVis(); }
    renderCompare();
    if (!quiet) status(t('cmp.cleared'));
  }
  /** EG.65: the changes as plain sentences on the clipboard (an assistant can narrate them). */
  function compareWordsText() {
    const label = (id) => { const f = (ST.cmpRes.fields || [...ixOf(ST.cmpPair[1]).fields, ...ixOf(ST.cmpPair[0]).fields]).find((x) => x.id === id); return f ? (f.group ? f.group + '.' + f.label : fieldLabel(f)) : id; };
    const say = { added: (v) => t('cmp.say.added', v), removed: (v) => t('cmp.say.removed', v), moved: (v) => t('cmp.say.moved.u', { ...v, d: fmtLength(v.d) }), reshaped: (v) => t('cmp.say.reshaped', v), prop: (v) => t('cmp.say.prop', v) };
    const w = compareWords(ST.cmpRes, { name: (s, k) => keyName(k), label, say });
    const head = t('cmp.say.head', { old: sideName(ST.cmpPair[0]), new: sideName(ST.cmpPair[1]), added: ST.cmpRes.added.length, removed: ST.cmpRes.removed.length, changed: ST.cmpRes.changed.length });
    return head + '\n' + w.lines.map((l) => '- ' + l).join('\n') + (w.total > w.lines.length ? '\n' + t('cmp.more', { n: w.total - w.lines.length }) : '');
  }
  async function compareCopyWords() {
    const text = compareWordsText();
    try { await navigator.clipboard.writeText(text); status(t('cmp.say.copied')); } catch (e) { status(t('cmp.say.nocopy'), true); }
    return text;
  }
  function compareDownload() {
    const label = (id) => { const f = (ST.cmpRes.fields || [...ixOf(ST.cmpPair[1]).fields, ...ixOf(ST.cmpPair[0]).fields]).find((x) => x.id === id); return f ? (f.group ? f.group + '.' + f.label : fieldLabel(f)) : id; };
    const words = Object.fromEntries(['change', 'element', 'what', 'before', 'after', 'added', 'removed', 'changed', 'reshaped'].map((w) => [w, t('cmp.' + w)]));
    words.moved = t('cmp.moved.word');
    const csv = compareCsv(ST.cmpRes, { name: (s, k) => keyName(k), guid: (s, k) => keyGuid(k), label, words });
    const name = (ST.cmpPair[1].isRev ? revs.entry()?.name || 'model' : ST.cmpPair[1].name).replace(/\.ifc$/i, '') + ' changes.csv';   // i18n-ignore: a file name
    download(name, '\ufeff' + csv, 'text/csv;charset=utf-8');
    status(t('qto.downloaded', { name }));
  }
  ui.cmpDetails?.addEventListener('toggle', () => { if (ui.cmpDetails.open) renderCompare(); });
  new MutationObserver(() => { if (ST.cmpRes && ST.viewer) paintCompare(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-space'] });
  revs.onChange = () => renderCompare();
  window.bimcraftCompare = { run: (oldMi, newMi) => { ST.cmpOld = models.find((m) => m.mi === oldMi); ST.cmpNew = models.find((m) => m.mi === newMi); ui.cmpDetails.open = true; runCompare(); return ST.cmpRes; }, result: () => ST.cmpRes, ghosts: () => ghosts.reduce((n, g) => n + (ST.viewer.overlays?.get(g)?.userData.counts.faces || 0), 0), words: () => (ST.cmpRes ? compareWordsText() : '') };   // for tests

  return { renderCompare, clearCompare };
}
