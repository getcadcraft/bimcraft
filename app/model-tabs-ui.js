/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-tabs-ui.js (MW.1683): a project open as several tabs (the strip, switching, Duplicate, closing, recovery) on top of model-tabs.js.
 *
 * A tab is a document of its own. Only the FRONT tab's models (its model, the models added to it and its links) are the app's `models`,
 * in the scene and in every list; a tab behind is parked: its IfcModels and IfcEditors stay open (so no undo step is lost), its scene
 * is freed and built again when it comes forward.
 *
 *   mountModelTabs(ctx) → { newTab, openInNewTab, openUnsaved, blocked, duplicate, switchTo, close, keepAll, anyUnsaved, find, opened, sync, metaFor,
 *                           keepCopy, beforeRecover, recovered, askName, sideBySide, state }
 */
import './tabs-words.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { IfcModel } from './ifc-model.js';
import { IfcEditor } from './ifc-edit.js';
import * as WebIFC from './ifc/api.js';
import { TabSet, MAX_TABS, copyName, loadCopy, sameFile } from './model-tabs.js';

const STORE = 'bimcraft.tabs';
const EXT = /\.(ifc|rvt|rfa)$/i;
const CSS = `.bc-tabstrip { position: absolute; z-index: 5; left: var(--ws-sl, 0px); right: var(--ws-sr, 0px); top: calc(var(--ws-st, 0px) + var(--ws-vt, 0px)); height: 2.25rem;
  box-sizing: border-box; display: flex; align-items: stretch; gap: 2px; padding: 2px 4px 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; background: var(--sheet-2); border-bottom: var(--pen-1, 1px) solid var(--ink); }
.bc-tabstrip[hidden] { display: none; }
.bc-ptab { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 2px 0 .5rem; border: var(--pen-1, 1px) solid var(--line); border-bottom: 0; background: var(--sheet-2); font-size: var(--fs-sm); }
.bc-ptab.is-front { background: var(--sheet); border-color: var(--ink); border-top: 3px solid var(--layer, var(--ink)); font-weight: 700; }
.bc-ptab > [role="tab"] { border: 0; background: none; font: inherit; color: inherit; max-width: 16rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; cursor: pointer; padding: 0; }
.bc-ptab input { font: inherit; width: 12rem; }
.bc-ptab-dot { color: var(--layer, var(--ink)); }
.bc-tabstrip > [data-tab-side] { flex: none; align-self: center; margin-left: auto; }
.bc-stage.has-tabs > :is(.bc-canvas, .bc-plan, .bc-toolbar, .bc-tiles, .bc-splitter) { margin-top: 2.25rem; }`;

export function mountModelTabs(c) {
  const { ST, ui, root, status, guard, frame } = c;
  const set = new TabSet();
  const stage = root.querySelector('.bc-stage');
  document.head.append(el('style', { id: 'bc-tabs-css' }, CSS));
  const strip = el('div', { className: 'bc-tabstrip', 'data-tabstrip': '', hidden: true });
  stage.append(strip);
  let renaming = null, syncing = false;

  // ------------------------------------------------------------------ what a tab holds
  const modelsOf = (tab) => (tab.id === set.frontId ? c.models : tab.parked?.models || []);
  const labelOf = (tab) => String(modelsOf(tab)[0]?.name || tab.name || '').replace(EXT, '');
  const unsaved = (tab) => modelsOf(tab).some((m) => c.unsavedIn(m.editor));
  const anyUnsaved = () => set.tabs.some(unsaved);
  const inSession = () => !!(window.bimcraftLive?.live || window.ccTeamwork?.tw?.drawing);
  const hasModel = () => ST.mode === 'ifc' && c.models.length > 0 && !!ST.editor;

  /** The model open now is the first tab, once there is a reason to have tabs. */
  function ensureFront() {
    if (set.front) return set.front;
    if (!c.models.length) return null;
    const tab = set.add({ name: c.models[0].name });
    set.frontId = tab.id;
    return tab;
  }
  /** Another file was opened in the front tab (ifc-open-ui.js): it is that file's tab now. */
  function opened() {
    const tab = set.front || ensureFront();
    if (tab && c.models.length) { tab.name = c.models[0].name; tab.from = null; }
    render();
  }

  // ------------------------------------------------------------------ the view of a tab
  const storeyBoxes = () => [...ui.storeyList.querySelectorAll('input[data-storey]')];
  function captureView() {
    const v = ST.viewer;
    return {
      cam: { p: v.camera.position.toArray(), t: v.controls.target.toArray() },
      hidden: [...v.vis.hidden], isolated: v.vis.isolated ? [...v.vis.isolated] : null, ghost: v.vis.ghost,
      storeys: storeyBoxes().filter((b) => !b.checked).map((b) => b.dataset.storey),
      spaces: v.spacesOn, edges: v.edgesOn, display: v.displayMode,
      cut: ST.cut ? structuredClone(ST.cut) : null,
      sel: [...v.selection], color: ST.colorField || '',
      plan: ST.modelUi?.viewState?.() || null,
      page: ST.workspace?.currentView?.() || null,
    };
  }
  /** The plan pane shows what the tab was left with. An elevation or section lies over the plan and goes when the plan changes: left alone while the pane is on. */
  const paneIsBack = ({ page, plan }) => { const now = ST.modelUi?.viewState?.() || {}; return now.on === plan.on && (/^(elevation|section):/.test(page || '') || ['level', 'kind', 'layout'].every((k) => now[k] === plan[k])); };
  async function restoreView(view) {
    const v = ST.viewer;
    if (!view) return;
    v.vis.hidden = new Set(view.hidden); v.vis.isolated = view.isolated ? new Set(view.isolated) : null; v.vis.ghost = view.ghost; v.vis.version++;
    if (v.spacesOn !== view.spaces) v.setSpacesVisible(view.spaces);
    if (view.display && v.displayMode !== view.display) v.setDisplayMode(view.display);
    v.applyVisibility();
    for (const b of storeyBoxes()) if (view.storeys.includes(b.dataset.storey)) { b.checked = false; b.dispatchEvent(new Event('change')); }
    c.syncVis();
    c.setPressed('spaces', v.spacesOn);
    if (view.color) c.applyColor(view.color, true);
    if (view.page) {   // the layout starts a model's view tabs at {3D} two frames after it opened (four when the model being edited is not the tab's first): ours comes after that
      for (let i = 0; i < 10 && ST.workspace?.viewsReady?.() === false; i++) await frame();
      ST.workspace?.openView?.(view.page);
    }
    if (view.plan && !paneIsBack(view)) ST.modelUi?.setViewState?.(view.plan);   // also what no view tab says: the Plan and Split buttons
    await frame();
    if (view.page && view.plan?.cam) { await frame(); ST.modelUi?.setPlanCam?.(view.plan.cam); }
    if (view.cut) { ST.cut = structuredClone(view.cut); c.applySection(); }
    const place = () => { v.camera.position.fromArray(view.cam.p); v.controls.target.fromArray(view.cam.t); v.camera.lookAt(v.controls.target); v.controls.update(); v.render(); };
    v.resize(); place(); await frame(); place();
    const have = v.allKeys(), keys = view.sel.filter((k) => have.has(k));
    if (keys.length) { v.select(keys); c.afterPick(); if (keys.length > 1) c.showMany(); else await c.showProps(keys[0]); }
  }

  /** A tool used half way is given up before the tab goes. */
  function cancelTools() {
    ST.servicesView?.off();   // MW.1704: the tab keeps the view as the person left it, not the Services view's picture
    c.stopPlacing();
    if (ST.meas) c.measureOff();
    if (ST.walking) c.walkOff();
    ST.modelUi?.workspaceCancel?.();
  }

  // ------------------------------------------------------------------ park and bring forward
  function park() {
    const tab = ensureFront();
    side?.close();
    cancelTools();
    const view = captureView();
    const links = ST.linksUi?.park?.() || null;
    tab.parked = { models: c.models.splice(0), active: ST.active, refC: ST.refC, refGeo: ST.refGeo, vault: ST.vaultRef, view, links };
    ST.active = null; ST.editor = null; ST.selected = null; ST.refGeo = null; ST.pickToken++;
    set.frontId = null;
    return tab;
  }
  async function present(tab) {
    const p = tab.parked;
    tab.parked = null;
    set.frontId = tab.id;
    const first = p.models[0];
    ST.ifc = first.ifc; ST.vaultRef = p.vault || null; ST.refGeo = p.refGeo;
    if (p.links) ST.linksUi?.adopt?.(p.links);
    await c.openIfc(null, first.file, null, { adopt: p });
    if (p.active && p.active !== first) c.setActive(p.active);
    await restoreView(p.view);
    render();
  }
  async function swapping(fn) {
    c.undoHook()?.mute(true);
    try { return await fn(); }
    finally { c.undoHook()?.mute(false); render(); }
  }
  const refuseSession = () => { if (!inSession()) return false; status(t('tabs.session'), true); return true; };

  async function switchTo(id) {
    const tab = set.get(id);
    if (!tab) return false;
    if (id === set.frontId) return true;
    if (refuseSession()) return false;
    await swapping(async () => { if (set.front) park(); await present(tab); });
    status(t('tabs.shown', { name: labelOf(tab) }), false, true);
    return true;
  }

  /** May another tab be added now? Says why not. */
  function room() {
    if (refuseSession()) return false;
    if (set.full) { status(t('tabs.full', { max: MAX_TABS }), true); return false; }
    return true;
  }
  /** An empty tab filled by `fill()` (a new building, a chosen file). Nothing filled: the tab goes again and the one before comes back. */
  async function intoNewTab(fill, { id = null } = {}) {
    if (!room()) return null;
    if (!hasModel()) { await fill(); return set.front; }
    return swapping(async () => {
      const before = park();
      const tab = set.add({ id });
      set.frontId = tab.id;
      const ifc = IfcModel.sharing(before.parked.models[0].ifc);
      ST.ifc = ifc; ST.vaultRef = null;
      let failed = null;
      try { await fill(); } catch (e) { failed = e; }
      if (c.models.length) { tab.name = c.models[0].name; if (failed) throw failed; return tab; }
      set.remove(tab.id);
      ifc.close();
      await present(before);
      if (failed) throw failed;
      return null;
    });
  }
  const newTab = () => intoNewTab(() => c.askNewBuilding());
  async function openInNewTab(file) {
    const hit = find(file);
    if (hit) { await switchTo(hit.id); status(t('tabs.already', { name: file.name }), false, true); return hit; }
    return intoNewTab(() => c.open(file, null));
  }

  /** MW.1715: a file made from a saved revision, in a tab of its own and never saved yet. No same-file jump, no tie to Documents. */
  async function openUnsaved(file) {
    let made = false;
    const tab = await intoNewTab(async () => {
      ST.vaultRef = null;
      await c.open(file, null);
      const ent = c.models[0];
      if (ent && ST.editor) { ST.editor.isNew = true; ent.askName = true; made = true; }
    });
    if (!made) return null;
    c.renderChanges();
    c.syncAutosave();
    render();
    window.ccWorkspaceEngine?.refresh?.();
    status(t('tabs.fromrev.done', { name: file.name.replace(/\.[^.]+$/, '') }));
    return tab || true;
  }
  /** Why another tab may not be added now, in words; null when it may. */
  const blocked = () => (inSession() ? t('tabs.session') : set.full ? t('tabs.full', { max: MAX_TABS }) : null);

  async function duplicate() {
    if (!hasModel()) { status(t('tabs.nomodel'), true); return null; }
    if (!room()) return null;
    const front = ensureFront();
    const src = [...c.models], active = ST.active;
    const taken = set.tabs.flatMap((x) => [modelsOf(x)[0]?.name || '']);
    const name = copyName(src[0].name, taken, t('tabs.copy'));
    status(t('tabs.dup.working', { name: labelOf(front) }));
    await frame();
    const copies = [];
    try {
      for (const [i, m] of src.entries()) {
        const made = await loadCopy({ IfcModel, IfcEditor, WebIFC, like: m.ifc, editor: m.editor, coordination: m.ifc.api.GetCoordinationMatrix(m.model.modelID), keyBase: m.model.keyBase || 0 });
        made.model.still = m.model.still;
        const own = i === 0;
        if (own) made.editor.isNew = true;   // not saved anywhere yet
        else if (c.unsavedIn(m.editor)) made.editor.recovered = true;
        const fileName = own ? name : m.name;
        copies.push({ ...m, ifc: made.ifc, model: made.model, editor: made.editor, name: fileName, size: made.bytes.length, file: new File([made.bytes], fileName, { type: 'application/x-step' }),
          tag: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), asDoc: null, ix: null, hostFile: null, savedAs: false, askName: own, offset: [...(m.offset || [0, 0, 0])] });
      }
    } catch (e) { for (const x of copies) x.ifc.close(); throw e; }
    const twin = (m) => copies[src.indexOf(m)] || null;
    const tab = await swapping(async () => {
      const before = park();
      const p = before.parked;
      const next = set.add({ name, from: before.id });
      const links = p.links ? { fixed: new Map(p.links.fixed), loaded: new Map([...p.links.loaded].filter(([, L]) => twin(L.ent)).map(([k, L]) => [k, { ...L, ent: twin(L.ent) }])) } : null;
      next.parked = { ...p, models: copies, active: twin(active) || copies[0], links, view: structuredClone(p.view), vault: null };
      await present(next);
      return next;
    });
    status(t('tabs.dup.done', { name: labelOf(tab) }));
    return tab;
  }

  function dispose(models) {
    for (const m of models) {
      try { m.asDoc?.close(); } catch (e) { /* already gone */ }
      m.asDoc = null;
      m.ifc.close();
      m.asDoc = null;
    }
  }
  /** Close one tab; unsaved work in it is asked about, by the file's name. The last tab closes as File › Close does. */
  async function close(id) {
    const tab = set.get(id);
    if (!tab) return false;
    if (set.size < 2) { await c.closeApp(); return true; }
    if (refuseSession()) return false;
    const back = set.frontId;
    if (unsaved(tab)) {
      await switchTo(id);
      if (await c.keepEdits()) return false;
    }
    await swapping(async () => {
      if (set.frontId === id) {
        const p = park().parked;
        set.frontId = id;
        const next = set.remove(id);
        const to = (back !== id && set.get(back)) || next;
        await present(to);
        dispose(p.models);
      } else {
        const p = tab.parked;
        set.remove(id);
        dispose(p.models);
      }
    });
    c.syncAutosave();
    return true;
  }

  /** Before everything closes or the page is left: each tab with unsaved work is asked about once. → true when the person stopped it. */
  async function keepAll() {
    if (set.size < 2) return c.keepEdits();
    const order = [set.front, ...set.tabs.filter((x) => x.id !== set.frontId)].filter(Boolean);
    for (const tab of order) {
      if (!unsaved(tab)) continue;
      if (!(await switchTo(tab.id))) return true;
      if (await c.keepEdits()) return true;
    }
    return false;
  }
  function closeDocs() { for (const tab of set.tabs) for (const m of modelsOf(tab)) { try { m.asDoc?.close(); } catch (e) { /* gone */ } } }

  /** The tab that already has this file, if any. */
  function find(file) {
    if (!file) return null;
    return set.tabs.find((x) => sameFile(modelsOf(x)[0]?.file, file) && EXT.test(file.name)) || null;
  }

  // ------------------------------------------------------------------ recovery
  const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } };
  function writeStore() {
    if (set.size < 2) return;
    try {
      const all = readStore();
      set.tabs.forEach((x, order) => { all[x.id] = { name: labelOf(x), order }; });
      localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-40))));
    } catch (e) { /* a private window: the copies still carry their own name and order */ }
  }
  /** For the autosave copy of model `m`: which tab it is in. Only while there is more than one tab. */
  function metaFor(m) {
    if (set.size < 2) return undefined;
    const i = set.tabs.findIndex((x) => modelsOf(x).includes(m));
    if (i < 0) return undefined;
    const tab = set.tabs[i];
    return { id: tab.id, order: i, name: labelOf(tab), main: modelsOf(tab)[0] === m, clean: !c.unsavedIn(m.editor) };
  }
  /** While one tab has unsaved work, the saved ones keep a copy too: after a crash the whole set of tabs comes back. */
  const keepCopy = () => set.size > 1 && anyUnsaved();
  function syncRecovery() {
    const keep = keepCopy();
    for (const tab of set.tabs) for (const m of modelsOf(tab)) {
      if (!m.asDoc) continue;
      if (keep || c.unsavedIn(m.editor)) m.asDoc.changed(); else m.asDoc.clean();
    }
  }
  /** A recovered copy that belonged to a tab: open it in a tab of its own, in its old place. */
  async function recovered(info, fill) {
    const saved = readStore()[info.id] || {};
    let tab;
    if (hasModel()) tab = await intoNewTab(fill, { id: info.id });
    else {
      await fill();
      tab = set.front;
      if (tab) { tab.id = info.id; set.frontId = info.id; }
    }
    if (!tab) throw new Error(t('tabs.full', { max: MAX_TABS }));
    const m = c.models[0];
    if (m) m.name = (saved.name || info.name || labelOf(tab)) + (EXT.exec(m.name)?.[0] || '.ifc');
    if (m) ST.ifcName = m.name;
    if (info.clean && ST.editor) ST.editor.recovered = false;
    tab.order = saved.order ?? info.order ?? 0;
    set.tabs.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    c.renderChanges();
    render();
    return tab;
  }

  // ------------------------------------------------------------------ a duplicate asks for its file name once
  function askName(ent) {
    return new Promise((done) => {
      const input = el('input', { type: 'text', className: 'bc-input', value: ent.name.replace(EXT, ''), maxLength: 120, 'data-tab-filename': '' });
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-tabname-h' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-tabname-h' }, t('tabs.askname')),
          el('p', {}, t('tabs.askname.text')),
          el('label', { className: 'bc-dlg-field' }, el('span', {}, t('tabs.askname.label')), input),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok' }, t('tabs.askname.ok')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formNoValidate: true }, t('dialog.cancel')))));
      dlg.addEventListener('close', () => {
        dlg.remove();
        const n = input.value.trim().replace(/\.ifc$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
        done(dlg.returnValue === 'ok' && n ? n + '.ifc' : null);
      });
      document.body.append(dlg);
      dlg.showModal();
      input.select();
    });
  }

  // ------------------------------------------------------------------ the strip
  function rename(id, name) {
    const tab = set.get(id), m = tab && modelsOf(tab)[0], n = String(name || '').trim().replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);
    if (!m || !n || n === labelOf(tab)) return;
    set.rename(id, n);
    m.name = n + (EXT.exec(m.name)?.[0] || '.ifc');
    m.savedAs = true;   // Save offers this name
    m.askName = false;
    m.asDoc?.rename(m.name);
    if (id === set.frontId) { ST.ifcName = m.name; c.renderModels(); c.renderChanges(); }
    render();
  }
  function startRename(id) {
    renaming = id;
    render();
    const input = strip.querySelector('input');
    input?.focus(); input?.select();
  }
  function tabNode(tab) {
    const front = tab.id === set.frontId, name = labelOf(tab), dirty = unsaved(tab);
    let main;
    if (renaming === tab.id) {
      main = el('input', { type: 'text', value: name, maxLength: 120, 'aria-label': t('tabs.rename'), 'data-tab-rename': '' });
      const end = (keep) => { if (renaming !== tab.id) return; renaming = null; if (keep) rename(tab.id, main.value); render(); };
      main.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
      main.addEventListener('blur', () => end(true));
    } else {
      main = el('button', { type: 'button', role: 'tab', 'aria-selected': front ? 'true' : 'false', title: name + ' · ' + t('tabs.rename.hint') },
        el('span', {}, name), dirty ? el('span', { className: 'bc-ptab-dot', 'data-tab-unsaved': '' }, ' •') : null, dirty ? el('span', { className: 'visually-hidden' }, ' ' + t('tabs.unsaved')) : null);
      main.addEventListener('click', () => { if (!front) guard(() => switchTo(tab.id)); });
      main.addEventListener('dblclick', () => startRename(tab.id));
    }
    const x = el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('tabs.close', { name }), 'aria-label': t('tabs.close', { name }), 'data-tab-close': '' }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }));
    x.addEventListener('click', () => guard(() => close(tab.id)));
    const node = el('div', { className: 'bc-ptab' + (front ? ' is-front' : ''), 'data-ptab': tab.id, draggable: renaming === tab.id ? 'false' : 'true' }, main, x);
    node.addEventListener('dragstart', (e) => { e.stopPropagation(); e.dataTransfer.setData('application/x-bimcraft-tab', tab.id); e.dataTransfer.effectAllowed = 'move'; });
    node.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('application/x-bimcraft-tab')) { e.preventDefault(); e.stopPropagation(); } });
    node.addEventListener('drop', (e) => {
      const from = e.dataTransfer.getData('application/x-bimcraft-tab');
      if (!from) return;
      e.preventDefault(); e.stopPropagation();
      set.move(from, set.tabs.indexOf(tab));
      render(); syncRecovery();
    });
    return node;
  }
  let shown = false;
  function render() {
    const show = set.size > 1 && ST.mode === 'ifc';
    strip.hidden = !show;
    if (show !== shown) { shown = show; stage.classList.toggle('has-tabs', show); requestAnimationFrame(() => { ST.viewer?.resize(); }); }
    writeStore();
    if (!show) { strip.replaceChildren(); return; }
    if (renaming && strip.querySelector('input')) return;
    strip.setAttribute('role', 'tablist');
    strip.setAttribute('aria-label', t('tabs.strip'));
    const side = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-tab-side': '' }, el('i', { className: 'bi bi-layout-split', 'aria-hidden': 'true' }), ' ', t('side.title'));
    side.addEventListener('click', () => guard(sideBySide));
    strip.replaceChildren(...set.tabs.map(tabNode), side);
  }
  /** After every edit, undo, save or open of the front tab (bimcraft.js renderChanges). */
  function sync() {
    if (syncing || set.size < 2) return;
    syncing = true;
    try { render(); syncRecovery(); } finally { syncing = false; }
  }

  // ------------------------------------------------------------------ side by side
  let side = null;
  async function sideBySide() {
    if (side) { side.close(); return; }
    if (set.size < 2) { status(t('side.need'), true); return; }
    const S = await import('./tabs-side.js');
    const front = set.front, other = set.tabs.find((x) => x.id !== front.id && (x.id === front.from || x.from === front.id)) || set.tabs.find((x) => x.id !== front.id);
    const pair = set.size === 2 ? [front, other] : await S.askPair(set.tabs.map((x) => ({ id: x.id, name: labelOf(x) })), [front.id, other.id]).then((ids) => ids && ids.map((i) => set.get(i)));
    if (!pair) return;
    if (pair[0].id !== set.frontId && !(await switchTo(pair[0].id))) return;
    const [left, right] = pair;
    const sideOf = (tab) => ({ id: tab.id, name: labelOf(tab), from: tab.from, models: modelsOf(tab), refC: tab.id === set.frontId ? ST.refC : tab.parked.refC });
    status(t('side.loading'));
    await frame();
    side = await S.openSide({
      stage, left: sideOf(left), right: sideOf(right), level: ST.modelUi?.viewState?.()?.on ? ST.modelUi.viewState().level : null,
      onSwitch: () => guard(() => switchTo(right.id)),
      onClose: () => { side = null; },
    });
    status('');
  }

  // ------------------------------------------------------------------ the commands
  const picker = el('input', { type: 'file', hidden: true, 'data-tab-file': '', accept: ui.file.accept });
  picker.addEventListener('change', () => { const f = picker.files?.[0]; picker.value = ''; if (f) guard(() => openInNewTab(f)); });
  const command = (attr, icon, key, fn) => {
    const b = el('button', { type: 'button', className: 'btn-line bc-folder-btn', [attr]: '' }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }), ' ', t(key));
    b.addEventListener('click', fn);
    return b;
  };
  const commands = el('div', { className: 'bc-tab-commands', 'data-tab-commands': '', hidden: true },
    command('data-tab-new', 'bi-plus-square', 'input.cmd.file.new-tab', () => guard(newTab)),
    command('data-tab-open', 'bi-folder-plus', 'input.cmd.file.open-tab', () => picker.click()),
    command('data-tab-dup', 'bi-files', 'input.cmd.file.duplicate-tab', () => guard(duplicate)),
    command('data-tab-view-side', 'bi-layout-split', 'input.cmd.view.side-by-side', () => guard(sideBySide)));
  const closer = root.querySelector('[data-close-model]');
  (closer || root.querySelector('.bc-left')).before(commands, picker);
  if (ui.empty) { const show = () => { commands.hidden = !ui.empty.hidden; }; new MutationObserver(show).observe(ui.empty, { attributes: true, attributeFilter: ['hidden'] }); show(); }

  const api = {
    newTab, openInNewTab, openUnsaved, blocked, duplicate, switchTo, close, keepAll, anyUnsaved: () => set.size > 1 && anyUnsaved(), closeDocs, find, opened, sync, metaFor, keepCopy, recovered, askName, sideBySide, rename,
    get size() { return set.size; },
    get frontId() { return set.frontId; },
    state: () => ({ front: set.frontId, tabs: set.tabs.map((x) => ({ id: x.id, name: labelOf(x), from: x.from, unsaved: unsaved(x), changes: modelsOf(x)[0]?.editor.changes.length || 0 })) }),
  };
  window.bimcraftTabs = api;   // test hook
  return api;
}
