/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-views-ui.js — drafting views on screen (MW.236): a page with no model in it, for standard details. Mounted by
 * views-ui.js, which keeps the list read (R.dviews) and hands in its dialog kit.
 *   Project browser › Drafting views: [data-pb-drafting=<id>] opens one, [data-pb-dvedit=<id>] its settings (name, scale, Delete),
 *     [data-pb-dvdup=<id>] duplicate, [data-pb-plot] a new sheet with it; New drafting view [data-pb-newdrafting]; Insert views from
 *     a file [data-pb-dvinsert]; Check against a file [data-pb-dvcheck] (MW.1290: what was brought in from a file against that
 *     file now, Update per view [data-dv-update=<id>]); a view's source line [data-pb-dvsrc=<id>] and its picture on hover or
 *     keyboard focus [data-dv-preview]. The same two commands are in the Annotate menu [data-dv-new], [data-dv-insert].
 *   Annotate › Copy to a drafting view [data-dv-copy]: the drafting and drawn annotations picked in the view shown.
 *   While one is open the plan pane shows it alone (no 3D beside it), model tools are off (mui-tools.js) and the model bar says
 *     which view it is [data-dv-chip], with the way back [data-dv-back].
 * Model: drafting-views.js.
 */
import { ModelWriter } from './model-write.js';
import { readDraftingViews, saveDraftingView, deleteDraftingView, duplicateDraftingView, packViews, addPackedViews, copyToDraftingView, draftingKey, isDraftingId, freeName, cleanScale, reusedViews, compareWithFile, updateFromFile, readChecks, recordCheck } from './drafting-views.js';
import { readDrafting } from './drafting.js';
import { readPlanAnnos } from './plan-annos.js';
import { parseScale, viewPreviewSvg } from './res-sheets.js';
import { isMetric } from './model-units.js';

export const scaleLabel = (s) => '1:' + s;   // i18n-ignore: a scale ratio

export function mountDraftingViews(modelUi, kit) {
  const { A, R, el, icon, field, dialog, btn, runIn, t } = kit;
  let back = null;   // where to return: the layout and the view that were shown
  const find = (id) => R.dviews.find((v) => v.id === id) || null;
  const levels = () => A.S.data?.levels || [];
  /** The level whose coordinates hold a view's objects (its own; the lowest if a file names none that is there). */
  const holder = (v) => levels().find((l) => l.guid === v.level) || levels()[0] || null;
  const homeLevel = () => levels().find((l) => Math.abs(l.elevation) < 1) || levels()[0] || null;
  const shown = () => (isDraftingId(A.S.callout) ? find(A.S.callout) : null);
  const nameOf = (id) => find(id)?.name || t('model.co.gone');
  const ready = () => { if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return false; } if (!A.S.data) modelUi.show(true); return !!A.S.data; };

  /** The view range of a drafting view: its scale, and nothing of the model. */
  function rangeOf(id) {
    const v = find(id);
    return v ? { kind: 'plan', cut: 1200, top: null, bottom: 0, depth: 0, scale: v.scale, crop: null, underlay: '', detail: 'fine', hiddenClasses: new Set(), hiddenGuids: new Set(), template: '', callout: id } : null;
  }

  function open(id) {
    const v = find(id), lv = v ? holder(v) : null;
    if (!lv) { A.host.status(t('model.err.dv.gone'), true); return false; }
    A.ask('elevationClose');
    if (!A.S.on) modelUi.show(true);
    if (!isDraftingId(A.S.callout)) back = { layout: A.S.layout, level: A.S.level, kind: A.S.kind };
    A.setTool('select');
    A.S.layout = 'plan';
    A.showKind(lv.id, 'plan', id);
    A.applyLayout();
    A.setTool('select');   // now that the view is up: the model's tools are marked off
    requestAnimationFrame(() => { A.pv()?.resize(); A.fitPlan(); });
    kit.rerender();
    return true;
  }
  /** Back to the plan that was shown before. */
  function leave() {
    const to = back, lv = levels().find((l) => l.id === to?.level) || homeLevel();
    if (lv) A.showKind(lv.id, to?.kind === 'rcp' ? 'rcp' : 'plan');
  }
  /** Called on every refresh: the view left by any road (the level list, a plan row, a new file) gives the layout and tools back. */
  let was = false;
  function sync() {
    const now = !!shown();
    if (was && !now) {
      A.markDraftingTools();
      if (A.S.on && back?.layout && A.S.layout !== back.layout) { A.S.layout = back.layout; A.applyLayout(); requestAnimationFrame(() => A.fitPlan()); }
      back = null;
    }
    was = now;
    A.root.querySelector('[data-plan-wrap]')?.toggleAttribute('data-drafting-view', now);
    chip();
  }
  let bar = null;
  function chip() {
    const kindSel = A.root.querySelector('[data-model-viewkind]');
    if (!kindSel) return;
    if (!bar?.isConnected) { bar = el('span', { className: 'bc-co-chip', 'data-dv-chip': '', hidden: true }); (kindSel.closest('label') || kindSel).after(bar); }
    const v = shown();
    bar.hidden = !v;
    if (!v) { bar.replaceChildren(); return; }
    bar.replaceChildren(el('strong', {}, t('model.dv.chip', { name: v.name, scale: scaleLabel(v.scale) })),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dv-back': '', title: t('model.dv.back'), onClick: leave }, icon('bi-arrow-90deg-up'), ' ' + t('model.co.up')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dv-chipedit': v.id, title: t('model.dv.edit', { name: v.name }), 'aria-label': t('model.dv.edit', { name: v.name }), onClick: () => edit(v.id) }, icon('bi-sliders')));
  }

  // ---- dialogs ----
  const scaleList = () => el('datalist', { id: 'bc-dv-scales' }, ...(isMetric(A.units()) ? [1, 2, 5, 10, 20, 50] : [1, 2, 4, 8, 12, 16, 24]).map((s) => el('option', { value: scaleLabel(s) })));
  const scaleInput = (value) => el('input', { type: 'text', className: 'bc-input bc-num', 'data-dv-scale': '', value: scaleLabel(value), list: 'bc-dv-scales' });
  const readScale = (input) => cleanScale(parseScale(input.value));
  const newName = () => { let n = R.dviews.length + 1; while (R.dviews.some((v) => v.name === t('model.dv.default', { n }))) n++; return t('model.dv.default', { n }); };
  const defaultScale = () => (isMetric(A.units()) ? 5 : 8);
  /** Run an op and keep its result. → { why } | { r } (r undefined when it waits for the model to reload) */
  function runKeep(make, meta) { let r; const why = runIn((ed) => { r = make(ed); return r; }, meta); return why ? { why } : { r }; }

  function openNew() {
    if (!ready()) return;
    const name = el('input', { type: 'text', className: 'bc-input', 'data-dv-name': '', value: newName(), maxLength: 80 });
    const scale = scaleInput(defaultScale());
    let made = null;
    const dlg = dialog({ 'data-dv-dialog': '' }, t('model.dv.new'), [el('p', { className: 'bc-muted' }, t('model.dv.lede')), field(t('model.dv.name'), name), field(t('model.dv.scale'), scale), scaleList()],
      [btn('ok', t('model.dv.make'), { 'data-dv-make': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        if (!name.value.trim()) return t('model.err.dv.name');
        const sc = readScale(scale);
        if (!sc) return t('model.err.dv.scale');
        const x = runKeep(saveDraftingView({ name: name.value, scale: sc, level: homeLevel()?.guid }), { label: name.value.trim(), verb: t('model.verb.made') });
        if (x.why) return x.why;
        made = x.r?.view || null;
        return null;
      });
    dlg.addEventListener('close', () => { if (made && open(made)) A.host.status(t('model.dv.made', { name: nameOf(made) })); });
  }
  function edit(id) {
    const v = find(id);
    if (!v) return;
    const name = el('input', { type: 'text', className: 'bc-input', 'data-dv-name': '', value: v.name, maxLength: 80 });
    const scale = scaleInput(v.scale);
    let after = null;
    const dlg = dialog({ 'data-dv-dialog': '' }, t('model.dv.edit', { name: v.name }), [field(t('model.dv.name'), name), field(t('model.dv.scale'), scale), scaleList()],
      [btn('ok', t('model.dv.save'), { 'data-dv-save': '' }, true), btn('delete', t('model.dv.deletebtn'), { 'data-dv-delete': '' }), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what === 'delete') { after = () => askDelete(id); return null; }
        if (what !== 'ok') return null;
        if (!name.value.trim()) return t('model.err.dv.name');
        const sc = readScale(scale);
        if (!sc) return t('model.err.dv.scale');
        return runIn(saveDraftingView({ id, name: name.value, scale: sc }), { label: name.value.trim(), verb: t('model.verb.changed') });
      });
    dlg.addEventListener('close', () => after?.());
  }
  function askDelete(id) {
    const v = find(id);
    if (!v) return;
    const key = draftingKey(id), w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
    const n = readDrafting(w).filter((d) => d.view === key).length + readPlanAnnos(w).filter((d) => d.view === key).length;
    const sheets = R.sheets.filter((s) => s.views.some((x) => x.kind === 'drafting' && x.ref === id)).length;
    dialog({ 'data-dv-confirm': '' }, t('model.dv.delete', { name: v.name }), [el('p', {}, t('model.dv.delete.note', { n })), sheets ? el('p', {}, t('model.dv.delete.sheets', { n: sheets })) : ''],
      [btn('ok', t('model.dv.deletebtn'), { 'data-dv-deleteok': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        if (A.S.callout === id) leave();
        return runIn(deleteDraftingView(id), { label: v.name, verb: t('model.verb.deleted') });
      });
  }
  function askDuplicate(id) {
    const v = find(id);
    if (!v) return;
    const name = el('input', { type: 'text', className: 'bc-input', 'data-dv-name': '', value: freeName(R.dviews.map((x) => x.name), v.name), maxLength: 80 });
    let made = null;
    const dlg = dialog({ 'data-dv-dupdialog': '' }, t('model.dup.title', { name: v.name }), [field(t('model.dv.name'), name)],
      [btn('ok', t('model.dup.ok'), { 'data-dv-dupok': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        if (!name.value.trim()) return t('model.err.dv.name');
        const x = runKeep(duplicateDraftingView(id, name.value), { label: name.value.trim(), verb: t('model.verb.made') });
        if (x.why) return x.why;
        made = x.r?.view || null;
        return null;
      });
    dlg.addEventListener('close', () => { if (made) open(made); });
  }

  // ---- Copy to a drafting view ----
  /** The picked drafting items and drawn annotations, as GlobalIds. */
  function pickedGuids() {
    const w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid), keys = new Set(A.selectedKeys()), k = A.kb();
    return [...readDrafting(w), ...readPlanAnnos(w)].filter((d) => keys.has(k + d.id)).map((d) => d.guid);
  }
  function copyToDrafting() {
    if (!ready()) return;
    const guids = pickedGuids();
    if (!guids.length) { A.host.status(t('model.err.dv.nothing'), true); return; }
    const target = el('select', { className: 'select-cc', 'data-dv-target': '' }, el('option', { value: '' }, t('model.dv.copy.new')), ...R.dviews.filter((v) => v.id !== A.S.callout).map((v) => el('option', { value: v.id }, v.name + ' (' + scaleLabel(v.scale) + ')')));
    const name = el('input', { type: 'text', className: 'bc-input', 'data-dv-name': '', value: newName(), maxLength: 80 });
    const scale = scaleInput(A.viewRange()?.scale > 0 ? Math.min(A.viewRange().scale, 20) : defaultScale());
    const fresh = el('div', {}, field(t('model.dv.name'), name), field(t('model.dv.scale'), scale), scaleList());
    target.addEventListener('change', () => { fresh.hidden = !!target.value; });
    dialog({ 'data-dv-copydialog': '' }, t('model.dv.copy.head', { n: guids.length }), [field(t('model.dv.copy.to'), target), fresh, el('p', { className: 'bc-muted' }, t('model.dv.copy.note'))],
      [btn('ok', t('model.dv.copy.ok'), { 'data-dv-copyok': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        const sc = readScale(scale);
        if (!target.value && !name.value.trim()) return t('model.err.dv.name');
        if (!target.value && !sc) return t('model.err.dv.scale');
        const x = runKeep(copyToDraftingView({ guids, target: target.value || null, name: name.value, scale: sc, level: homeLevel()?.guid }), { label: target.value ? nameOf(target.value) : name.value.trim(), verb: t('model.verb.added') });
        if (x.why) return x.why;
        if (x.r) A.host.status(t('model.dv.copied', { n: x.r.copied, name: x.r.name }) + (x.r.skipped ? ' ' + t('model.dv.copy.skipped', { n: x.r.skipped }) : ''), false);
        return null;
      });
  }

  // ---- Insert views from a file ----
  const fileInput = el('input', { type: 'file', accept: '.ifc', hidden: true, 'data-dv-file': '' });
  A.root.append(fileInput);
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (f) await fromFile(f);
  });
  function openInsert() { if (ready()) fileInput.click(); }
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const writer = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  /** Read the drafting views of another project file (opened beside this one, read, closed: nothing of it stays). null: not read, and the status says why. */
  async function readPacks(file) {
    const e = A.ed();
    if (!e) return null;
    let packs = null;
    try {
      const mid = e.api.OpenModel(new Uint8Array(await file.arrayBuffer()), { COORDINATE_TO_ORIGIN: false });
      if (!(mid >= 0)) throw new Error('not an IFC file');   // i18n-ignore: caught below
      try { const w = new ModelWriter(e.W, e.api, mid); packs = packViews(w, readDraftingViews(w).map((v) => v.id)); }
      finally { e.api.CloseModel(mid); }
    } catch (err) { console.warn(err); A.host.status(t('model.dv.file.bad', { file: file.name }), true); return null; }
    return packs;
  }
  async function fromFile(file) {
    const packs = await readPacks(file);
    if (!packs) return;
    if (!packs.length) { A.host.status(t('model.dv.file.none', { file: file.name }), true); return; }
    const boxes = packs.map((p, i) => el('input', { type: 'checkbox', checked: true, 'data-dv-pick': String(i) }));
    dialog({ 'data-dv-insertdialog': '' }, t('model.dv.insert.head', { file: file.name }),
      [el('div', { className: 'bc-pv-cats' }, ...packs.map((p, i) => el('label', {}, boxes[i], ' ' + p.name + ' (' + scaleLabel(p.scale) + ')'))), el('p', { className: 'bc-muted' }, t('model.dv.insert.note'))],
      [btn('ok', t('model.dv.insert.ok'), { 'data-dv-insertok': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
        if (what !== 'ok') return null;
        const take = packs.filter((p, i) => boxes[i].checked);
        if (!take.length) return t('model.dv.insert.pick');
        const x = runKeep(addPackedViews(take, { level: homeLevel()?.guid, file: file.name, on: today() }), { label: file.name, verb: t('model.verb.added') });
        if (x.why) return x.why;
        if (x.r) A.host.status(t('model.dv.inserted', { n: x.r.views.length, names: x.r.views.map((v) => v.name).join(', ') }) + (take.some((p) => p.skipped) ? ' ' + t('model.dv.copy.skipped', { n: take.reduce((s, p) => s + p.skipped, 0) }) : ''), false);
        return null;
      });
  }

  // ---- MW.1290: Check against a file ----
  const checkInput = el('input', { type: 'file', accept: '.ifc', hidden: true, 'data-dv-checkfile': '' });
  A.root.append(checkInput);
  checkInput.addEventListener('change', async () => {
    const f = checkInput.files[0];
    checkInput.value = '';
    if (f) await checkFile(f);
  });
  function openCheck() {
    if (!ready()) return;
    if (!R.dviews.some((v) => v.src)) { A.host.status(t('model.dv.check.none'), true); return; }
    checkInput.click();
  }
  const stateText = (state, name) => ({ 'same': t('model.dv.state.same', { name }), 'file-changed': t('model.dv.state.file', { name }), 'here-changed': t('model.dv.state.here', { name }), 'both-changed': t('model.dv.state.both', { name }), 'gone': t('model.dv.state.gone', { name }) }[state]);
  const countsText = (c) => t('model.dv.check.counts', { same: c.same, file: c['file-changed'], here: c['here-changed'], both: c['both-changed'], gone: c.gone });
  async function checkFile(file) {
    const packs = await readPacks(file);
    if (!packs) return;
    const reused = reusedViews(writer()), results = compareWithFile(reused, packs, file.name);
    if (!results.length) { A.host.status(t('model.dv.check.none'), true); return; }
    const earlier = readChecks(writer()).slice(-5).reverse();
    const why = runIn(recordCheck({ on: today(), file: file.name, results }), { label: file.name, verb: t('model.verb.added') });
    if (why) { A.host.status(why, true); return; }
    const rows = new Map();
    let all = null;
    /** One undo step for all of `list`. */
    function update(list) {
      const x = runKeep(updateFromFile(list.map((r) => ({ id: r.id, pack: r.pack })), { file: file.name, on: today() }), { label: list.map((r) => r.name).join(', '), verb: t('model.verb.changed') });
      if (x.why) { A.host.status(x.why, true); return; }
      for (const r of list) {
        r.done = true;
        const li = rows.get(r.id);
        li.querySelector('[data-dv-state]').textContent = t('model.dv.state.updated', { name: r.name });
        for (const b of li.querySelectorAll('button, [data-dv-warn]')) b.remove();
      }
      if (all && !results.some((r) => r.state === 'file-changed' && !r.done)) all.remove();
      A.host.status(t('model.dv.update.done', { names: list.map((r) => r.name).join(', ') }), false);
    }
    const line = (r) => {
      const li = el('li', { 'data-dv-result': r.id, 'data-state': r.state }, el('span', { 'data-dv-state': '' }, stateText(r.state, r.name)));
      if (r.renamed) li.append(el('span', { className: 'bc-muted' }, ' ' + t('model.dv.state.renamed', { name: r.renamed })));
      if (r.state !== 'same' && r.state !== 'gone') {
        const mine = r.state !== 'file-changed';
        const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-dv-update': r.id, 'aria-label': t('model.dv.update.one', { name: r.name }) }, t('model.dv.update'));
        b.addEventListener('click', () => {
          if (!mine || b.hasAttribute('data-dv-sure')) { update([r]); return; }
          b.setAttribute('data-dv-sure', '');   // what was drawn here goes: asked a second time
          b.textContent = t('model.dv.update.yes');
          b.setAttribute('aria-label', t('model.dv.update.yes'));
          li.append(el('span', { className: 'bc-muted', 'data-dv-warn': '', role: 'alert' }, t('model.dv.update.warn')));
        });
        li.append(b);
      }
      rows.set(r.id, li);
      return li;
    };
    const list = el('ul', { className: 'bc-dv-results' }, ...results.map(line));
    const body = [list];
    const others = reused.length - results.length;
    if (others) body.push(el('p', { className: 'bc-muted', 'data-dv-others': '' }, t('model.dv.check.others', { n: others })));
    if (earlier.length) body.push(el('details', { 'data-dv-earlier': '' }, el('summary', {}, t('model.dv.check.earlier')), el('ul', {}, ...earlier.map((c) => el('li', {}, c.on + ' · ' + c.file + ' · ' + countsText(c.counts))))));
    const foot = [btn('cancel', t('model.dv.check.close'))];
    if (results.some((r) => r.state === 'file-changed')) {
      all = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-dv-updateall': '' }, t('model.dv.update.all'));
      all.addEventListener('click', () => update(results.filter((r) => r.state === 'file-changed' && !r.done)));
      foot.unshift(all);
    }
    dialog({ 'data-dv-checkdialog': '' }, t('model.dv.check.head', { file: file.name }), body, foot, () => null);
  }

  // ---- MW.1290: a small picture of a view, on hover and on keyboard focus ----
  let pop = null, popTimer = 0;
  const hidePreview = () => { clearTimeout(popTimer); pop?.remove(); pop = null; };
  function showPreview(id, anchor) {
    hidePreview();
    popTimer = setTimeout(() => {
      const v = find(id), lv = v ? holder(v) : null;
      if (!lv || !anchor.isConnected) return;
      let svg = '';
      try { svg = viewPreviewSvg(A.sceneFor(lv.id, 'plan', id)); } catch (e) { console.warn(e); return; }
      pop = el('div', { className: 'bc-dv-pop', 'data-dv-preview': id, role: 'tooltip' }, svg ? el('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), alt: t('model.dv.preview', { name: v.name }) }) : el('p', { className: 'bc-muted' }, t('model.dv.preview.empty')));
      A.root.append(pop);
      const a = (anchor.closest('li') || anchor).getBoundingClientRect(), p = pop.getBoundingClientRect();   // beside the whole row, not over it
      const x = a.right + 8 + p.width <= window.innerWidth ? a.right + 8 : a.left - p.width - 8;
      pop.style.left = Math.max(4, x) + 'px';
      pop.style.top = Math.max(4, Math.min(a.top, window.innerHeight - p.height - 4)) + 'px';
    }, 250);
  }

  // ---- the Annotate menu (the buttons are in ui.inc) ----
  for (const [sel, run] of [['[data-dv-copy]', copyToDrafting], ['[data-dv-new]', openNew], ['[data-dv-insert]', openInsert]]) {
    const b = A.root.querySelector(sel);
    b?.addEventListener('click', () => { const menu = b.closest('details'); if (menu) menu.open = false; run(); });
  }

  /** The browser's rows and the group's buttons. */
  function rows({ row, dupKey }) {
    hidePreview();   // the rows are made again: the one pointed at is gone
    return R.dviews.map((v) => {
      const ib = (attr, ic, label, onClick) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', [attr]: v.id, title: label, 'aria-label': label, onClick }, icon(ic));
      const li = row({ 'data-pb-drafting': v.id, 'aria-current': A.S.on && A.S.callout === v.id ? 'true' : null }, v.name, () => open(v.id),
        el('span', { className: 'bc-pb-tag' }, scaleLabel(v.scale)),
        ib('data-pb-dvedit', 'bi-sliders', t('model.dv.edit', { name: v.name }), () => edit(v.id)),
        ib('data-pb-dvdup', 'bi-copy', t('model.dup.button.title', { name: v.name }), () => askDuplicate(v.id)),
        dupKey(draftingKey(v.id)),
        v.src ? el('span', { className: 'bc-pb-src', 'data-pb-dvsrc': v.id }, t('model.dv.src', { file: v.src.file, on: v.src.on })) : '');
      const go = li.querySelector('[data-pb-drafting]');
      for (const [type, run] of [['mouseenter', () => showPreview(v.id, go)], ['focus', () => showPreview(v.id, go)], ['mouseleave', hidePreview], ['blur', hidePreview], ['click', hidePreview], ['keydown', (e) => { if (e.key === 'Escape') hidePreview(); }]]) go.addEventListener(type, run);
      return li;
    });
  }
  /** What a sheet can show of each drafting view. */
  function sheetInput() {
    return R.dviews.map((v) => { const lv = holder(v); return lv ? { ref: v.id, title: v.name, get scene() { return this._scene || (this._scene = A.sceneFor(lv.id, 'plan', v.id)); } } : null; }).filter(Boolean);
  }
  const api = { open, leave, sync, rows, sheetInput, rangeOf, shown, holder, nameOf, openNew, openInsert, openCheck, checkFile, copyToDrafting, fromFile, edit };
  return api;
}
export { readDraftingViews };
