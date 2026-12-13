/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-folders-ui.js — the Project browser's folders of your own for views (MW.75). Called by views-ui.js; the model is view-folders.js.
 *   [data-pb-mode=kind|folder]  the By kind / By folder switch (kept per browser)    [data-pb-newfolder]  New folder
 *   [data-pb-folder=<id>]       a folder row (a tree item: aria-expanded, aria-level; the name button is [data-pb-foldergo])
 *   [data-pb-foldermenu=<id>]   its menu button (also right-click, Shift+F10)          F2 renames in place
 *   [data-pb-unfiled]           "Not in a folder": the views in no folder, by kind
 * The view rows inside a folder are the SAME elements the By kind lists use (same click, icons and buttons); a view row has
 * [data-pb-key=<view key>] and is draggable, as a folder row is. Right-click on a view row (either list): Move to folder, Move up / down.
 * Nothing here changes the model except through view-folders.js ops (one undo step each).
 */
import { readFolders, folderTree, folderOf, subtreeIds, addFolder, renameFolder, deleteFolder, moveView, moveFolder, MAX_NAME } from './view-folders.js';

const MODE_KEY = 'bimcraft.pb.mode';
export const getMode = () => { try { return localStorage.getItem(MODE_KEY) === 'folder' ? 'folder' : 'kind'; } catch (e) { return 'kind'; } };
const setModeStore = (m) => { try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* kept for this page only */ } };

/** The view key of a browser row (an li made by views-ui.js row()). */
export function keyOfRow(li) {
  const b = li?.querySelector?.(':scope > .bc-pb-go');
  const d = b?.dataset;
  if (!d) return null;
  if (d.pbPlan) return 'plan:' + d.pbPlan;
  if (d.pbRcp) return 'rcp:' + d.pbRcp;
  if (d.pbElev) return 'elevation:' + d.pbElev;
  if (d.pbSection) return 'section:' + d.pbSection;
  if (d.pbCallout) return 'callout:' + d.pbCallout;
  if (d.pbCopy) return 'callout:' + d.pbCopy;
  if (d.pbDrafting) return 'drafting:' + d.pbDrafting;   // MW.236
  return null;
}

export function mountFolderUi(h) {
  const { t, el, icon } = h;
  const S = { closed: new Set(), drag: null, menu: null, renaming: null, focus: null };
  const css = `
.bc-pb-mode { display: flex; gap: .25rem; align-items: center; flex-wrap: wrap; margin: 0 0 .3rem; }
.bc-pb ul.bc-pb-ftree, .bc-pb ul.bc-pb-ftree ul { list-style: none; margin: 0; padding: 0 0 0 .9rem; display: grid; gap: .1rem; }
.bc-pb ul.bc-pb-ftree { padding-left: 0; margin-bottom: .3rem; }
.bc-pb .bc-pb-frow { display: flex; align-items: center; gap: .25rem; min-width: 0; }
.bc-pb .bc-pb-frow > .bc-pb-go { flex: 1; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: none; border: 0; color: inherit; padding: .1rem .2rem; font: inherit; font-size: var(--fs-sm, .875rem); font-weight: 600; }
.bc-pb li[data-pb-folder] { display: block; }
.bc-pb li[data-pb-folder] > ul > li { display: flex; }
.bc-pb li[data-pb-folder] > ul > li[data-pb-folder] { display: block; }
.bc-pb [data-pb-drop="into"] > .bc-pb-frow, .bc-pb [data-pb-unfiled][data-pb-drop="into"] > summary { outline: 2px solid var(--action); outline-offset: -1px; }
.bc-pb [data-pb-drop="before"] { box-shadow: 0 -2px 0 var(--action); }
.bc-pb [data-pb-drop="after"] { box-shadow: 0 2px 0 var(--action); }
.bc-pb li[data-pb-dragging] { opacity: .45; }
.bc-pb .bc-pb-rename { flex: 1; min-width: 0; font: inherit; font-size: var(--fs-sm, .875rem); }
.bc-pb-menu { position: fixed; z-index: 1000; background: var(--sheet, #fff); color: var(--ink, #111); border: 1px solid var(--ink-2, #555); border-radius: .3rem; box-shadow: 0 4px 16px rgba(0,0,0,.25); padding: .2rem; display: grid; min-width: 12rem; max-width: 18rem; }
.bc-pb-menu button { text-align: left; background: none; border: 0; padding: .3rem .5rem; font: inherit; font-size: var(--fs-sm, .875rem); color: inherit; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bc-pb-menu button:hover, .bc-pb-menu button:focus-visible { background: var(--action); color: #fff !important; -webkit-text-fill-color: #fff !important; }
.bc-pb-menu [role="separator"] { border-top: 1px solid var(--ink-2, #888); margin: .2rem 0; }
.bc-pb-menu .bc-pb-menu-h { font-size: .75rem; color: var(--ink-2, #555); padding: .2rem .5rem; }`;
  if (typeof document !== 'undefined' && !document.getElementById('bc-pbf-css')) { const st = document.createElement('style'); st.id = 'bc-pbf-css'; st.textContent = css; document.head.append(st); }

  const say = (why) => { if (why) h.status(why, true); return why; };
  const names = () => h.folders();
  const nameOf = (id) => names().find((f) => f.id === id)?.name || '';

  // ----------------------------------------------------------------------------------------------- ops
  function newFolder(parent = null) {
    const inp = el('input', { type: 'text', className: 'bc-input', 'data-vf-name': '', maxLength: MAX_NAME, autocomplete: 'off' });
    h.dialog({ 'data-vf-dialog': '' }, parent ? t('model.vf.new.in', { name: nameOf(parent) }) : t('model.vf.new.title'),
      [h.field(t('model.vf.name'), inp)], [h.btn('cancel', t('model.gp.cancel')), h.btn('make', t('model.vf.create'), { 'data-vf-make': '' }, true)],
      (what) => (what === 'make' ? h.runIn(addFolder({ name: inp.value, parent }), { label: inp.value.trim(), verb: t('model.verb.made') }) : null));
    setTimeout(() => inp.focus(), 0);
  }
  const move = (key, folderId, index = null) => !say(h.runIn(moveView(key, folderId, index), { label: h.anyName(key), verb: t('model.vf.verb.moved') }));
  const moveF = (id, parent, index = null) => !say(h.runIn(moveFolder(id, parent, index), { label: nameOf(id), verb: t('model.vf.verb.moved') }));
  function askDelete(id) {
    const fs = names(), f = fs.find((x) => x.id === id);
    if (!f) return;
    const subs = subtreeIds(fs, id).length - 1;
    h.dialog({ 'data-vf-confirm': '' }, t('model.vf.del.title', { name: f.name }),
      [h.el('p', { 'data-vf-stay': '' }, t('model.vf.del.body')), ...(subs ? [h.el('p', {}, t('model.vf.del.subs', { n: subs }))] : [])],
      [h.btn('yes', t('model.vf.del.yes'), { 'data-vf-yes': '' }, true), h.btn('cancel', t('model.gp.cancel'))],
      (what) => (what === 'yes' ? h.run(deleteFolder(id), { label: f.name, verb: t('model.verb.deleted') }) : null));
  }
  /** The views of a folder and its sub-folders, in the order the tree shows them. */
  function viewsIn(id) {
    const fs = names(), exist = h.existing(), out = [];
    const walk = (fid) => { const f = fs.find((x) => x.id === fid); out.push(...f.views.filter((k) => exist.has(k))); for (const c of fs.filter((x) => x.parent === fid).sort((a, b) => a.order - b.order)) walk(c.id); };
    walk(id);
    return out;
  }
  function openAll(id) {
    const keys = viewsIn(id);
    if (!keys.length) { h.status(t('model.vf.open.none'), true); return; }
    h.openKeys(keys);
  }
  function placeAll(id) {
    const keys = viewsIn(id);
    if (!keys.length) { h.status(t('model.vf.place.none'), true); return; }
    h.placeKeys(keys, nameOf(id));
  }
  function startRename(id) {
    const li = h.tree().querySelector(`[data-pb-folder="${id}"]`), btn = li?.querySelector(':scope > .bc-pb-frow > .bc-pb-go');
    if (!btn) return;
    const old = nameOf(id);
    const inp = el('input', { type: 'text', className: 'bc-input bc-pb-rename', 'data-pb-rename': id, maxLength: MAX_NAME, value: old, 'aria-label': t('model.vf.rename.aria') });
    let done = false;
    const finish = (keep) => {
      if (done) return; done = true;
      if (keep && inp.value.trim() && inp.value.trim() !== old) { S.focus = id; const why = h.runIn(renameFolder(id, inp.value), { label: inp.value.trim(), verb: t('model.verb.changed') }); if (why) { say(why); h.rerender(); } }
      else { S.focus = id; h.rerender(); }
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
    btn.replaceWith(inp);
    inp.focus(); inp.select();
  }
  /** Move a view or folder one place up or down among its siblings. */
  function nudge(kind, id, dir) {
    const fs = names();
    if (kind === 'folder') {
      const f = fs.find((x) => x.id === id), sib = fs.filter((x) => x.parent === f.parent).sort((a, b) => a.order - b.order), i = sib.findIndex((x) => x.id === id), j = i + dir;
      if (j >= 0 && j < sib.length) { S.focus = id; moveF(id, f.parent, j); }
    } else {
      const f = folderOf(fs, id); if (!f) return;
      const i = f.views.indexOf(id), j = i + dir;
      if (j >= 0 && j < f.views.length) { S.focus = id; move(id, f.id, j); }
    }
  }

  // ----------------------------------------------------------------------------------------------- menus
  function closeMenu() { if (S.menu) { S.menu.remove(); S.menu = null; } }
  function openMenu(at, label, items, returnTo) {
    closeMenu();
    const menu = el('div', { className: 'bc-pb-menu', role: 'menu', 'aria-label': label, 'data-pb-menu': '' });
    for (const it of items) {
      if (it === '-') { menu.append(el('div', { role: 'separator' })); continue; }
      if (it.heading) { menu.append(el('div', { className: 'bc-pb-menu-h', role: 'presentation' }, it.heading)); continue; }
      const b = el('button', { type: 'button', role: it.checked !== undefined ? 'menuitemradio' : 'menuitem', ...(it.checked !== undefined ? { 'aria-checked': it.checked ? 'true' : 'false' } : {}), ...(it.attrs || {}), onClick: () => { closeMenu(); it.run(); } }, (it.checked !== undefined ? (it.checked ? '✓ ' : ' ') : '') + (it.indent ? ' '.repeat(it.indent) : '') + it.label);
      menu.append(b);
    }
    menu.style.left = Math.max(0, Math.min(at.x, window.innerWidth - 240)) + 'px';
    menu.style.top = Math.max(0, Math.min(at.y, window.innerHeight - 40 - items.length * 28)) + 'px';
    h.root().append(menu);
    S.menu = menu;
    const btns = () => [...menu.querySelectorAll('button')];
    btns()[0]?.focus();
    menu.addEventListener('keydown', (k) => {
      if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); closeMenu(); returnTo?.focus?.(); }
      else if (k.key === 'ArrowDown' || k.key === 'ArrowUp') { k.preventDefault(); const b = btns(), i = b.indexOf(document.activeElement); b[(i + (k.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
      else if (k.key === 'Tab') { k.preventDefault(); closeMenu(); }
    });
    setTimeout(() => document.addEventListener('pointerdown', (k) => { if (S.menu && !S.menu.contains(k.target)) closeMenu(); }, { once: true, capture: true }), 0);
  }
  /** The folders as a flat, indented list for Move to folder (tree order). */
  function folderList() {
    const out = [], tr = folderTree(names(), new Set());
    const walk = (n) => { out.push({ id: n.id, name: n.name, depth: n.depth }); n.children.forEach(walk); };
    tr.roots.forEach(walk);
    return out;
  }
  function viewMenu(at, key, returnTo) {
    const cur = folderOf(names(), key);
    const items = [{ heading: t('model.vf.menu.moveto') }, { label: t('model.vf.menu.none'), checked: !cur, attrs: { 'data-pb-moveto': '' }, run: () => move(key, null) },
      ...folderList().map((f) => ({ label: f.name, indent: f.depth - 1, checked: cur?.id === f.id, attrs: { 'data-pb-moveto': f.id }, run: () => move(key, f.id) })),
      { label: t('model.vf.menu.newtop'), attrs: { 'data-pb-menu-new': '' }, run: () => newFolder(null) }];
    if (cur) items.push('-', { label: t('model.vf.menu.up'), run: () => nudge('view', key, -1) }, { label: t('model.vf.menu.down'), run: () => nudge('view', key, 1) });
    const extra = h.menuExtra?.(key) || [];   // MW.299: Set discipline / Set tag (view-schemes-ui.js)
    if (extra.length) items.push('-', ...extra);
    openMenu(at, t('model.vf.menu.view'), items, returnTo);
  }
  function folderMenu(at, id, returnTo) {
    openMenu(at, t('model.vf.menu'), [
      { label: t('model.vf.menu.openall'), attrs: { 'data-pb-openall': id }, run: () => openAll(id) },
      ...(h.canPlace() ? [{ label: t('model.vf.menu.place'), attrs: { 'data-pb-placeall': id }, run: () => placeAll(id) }] : []),
      '-', { label: t('model.vf.menu.newin'), attrs: { 'data-pb-newin': id }, run: () => newFolder(id) },
      { label: t('model.vf.menu.rename'), attrs: { 'data-pb-rename-item': id }, run: () => startRename(id) },
      { label: t('model.vf.menu.up'), run: () => nudge('folder', id, -1) }, { label: t('model.vf.menu.down'), run: () => nudge('folder', id, 1) },
      '-', { label: t('model.vf.menu.delete'), attrs: { 'data-pb-folderdel': id }, run: () => askDelete(id) }], returnTo);
  }

  // ----------------------------------------------------------------------------------------------- the tree
  /** The By kind / By folder switch with New folder. */
  function toolbar(mode) {
    const mk = (m, label) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-mode': m, 'aria-pressed': mode === m ? 'true' : 'false', onClick: () => { if (getMode() !== m) { setModeStore(m); h.rerender(); } } }, label);
    return el('div', { className: 'bc-pb-mode', role: 'group', 'aria-label': t('model.vf.mode') }, mk('kind', t('model.vf.mode.kind')), mk('folder', t('model.vf.mode.folder')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pb-newfolder': '', onClick: () => newFolder(null) }, icon('bi-folder-plus'), ' ' + t('model.vf.new')));
  }
  /** The folder tree for By folder: rowByKey = Map(view key → the row element By kind uses). Returns { nodes, filed: Set of keys shown in a folder }. */
  function build(rowByKey) {
    const exist = new Set(rowByKey.keys()), tr = folderTree(names(), exist), filed = new Set();
    const mkFolder = (n) => {
      const open = !S.closed.has(n.id), total = n.views.length;
      const nameBtn = el('button', { type: 'button', className: 'bc-pb-go', 'data-pb-foldergo': n.id, 'aria-label': t('model.vf.folder.aria', { name: n.name, n: viewsIn(n.id).length }), onClick: () => { if (S.closed.has(n.id)) S.closed.delete(n.id); else S.closed.add(n.id); S.focus = n.id; h.rerender(); } }, icon(open ? 'bi-folder2-open' : 'bi-folder'), ' ' + n.name);
      const menuBtn = el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-foldermenu': n.id, title: t('model.vf.menu'), 'aria-label': t('model.vf.menu') + ': ' + n.name, 'aria-haspopup': 'menu', onClick: (e) => { const r = e.currentTarget.getBoundingClientRect(); folderMenu({ x: r.left, y: r.bottom }, n.id, e.currentTarget); } }, icon('bi-three-dots'));
      const kids = [...n.children.map(mkFolder), ...n.views.map((k) => { filed.add(k); const li = rowByKey.get(k); li.setAttribute('role', 'treeitem'); li.setAttribute('aria-level', String(n.depth + 1)); return li; })];
      if (!kids.length) kids.push(el('li', { className: 'bc-pb-tag', role: 'none', 'data-pb-fempty': '' }, t('model.vf.empty')));
      return el('li', { role: 'treeitem', 'aria-expanded': open ? 'true' : 'false', 'aria-level': String(n.depth), 'data-pb-folder': n.id, 'data-pb-fdepth': String(n.depth), draggable: 'true' },
        el('div', { className: 'bc-pb-frow' }, nameBtn, el('span', { className: 'bc-pb-tag' }, String(total)), menuBtn), open ? el('ul', { role: 'group' }, ...kids) : null);
    };
    // a view in a collapsed folder is still "filed": its row is just not drawn
    const markFiled = (n) => { n.views.forEach((k) => filed.add(k)); n.children.forEach(markFiled); };
    const nodes = tr.roots.map(mkFolder);
    tr.roots.forEach(markFiled);
    const list = el('ul', { className: 'bc-pb-ftree', role: 'tree', 'aria-label': t('model.vf.tree'), 'data-pb-ftree': '' }, ...nodes);
    return { nodes: nodes.length ? [list] : [el('p', { className: 'bc-pb-tag', 'data-pb-nofolders': '' }, t('model.vf.none'))], filed };
  }
  /** After a render: mark every view row (key, draggable), restore the focus a rename or toggle had. */
  function after(rowByKey, folderMode) {
    for (const [k, li] of rowByKey) { li.dataset.pbKey = k; if (folderMode) li.draggable = true; }   // dragging only has somewhere to go when the folders show
    if (S.focus) { const id = S.focus; S.focus = null; const f = h.tree().querySelector(`[data-pb-foldergo="${id}"]`) || h.tree().querySelector(`[data-pb-key="${id}"] > .bc-pb-go`); f?.focus(); }
  }

  // ----------------------------------------------------------------------------------------------- events (on the tree, once)
  function install(tree) {
    if (tree.dataset.pbFoldersOn) return;
    tree.dataset.pbFoldersOn = '1';
    const rowOf = (e) => e.target.closest?.('li[data-pb-key]') || null, folderOfEl = (e) => e.target.closest?.('li[data-pb-folder]') || null;
    tree.addEventListener('contextmenu', (e) => {
      const f = e.target.closest?.('.bc-pb-frow') ? folderOfEl(e) : null, v = rowOf(e), sh = !f && !v ? e.target.closest?.('[data-pb-sheet]') : null;
      if (sh && h.sheetMenuExtra) { e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY }, t('model.vs.menu'), h.sheetMenuExtra(sh.dataset.pbSheet), sh); }   // MW.630: Set discipline / tag / stage on a sheet
      else if (f) { e.preventDefault(); folderMenu({ x: e.clientX, y: e.clientY }, f.dataset.pbFolder, f.querySelector('.bc-pb-go')); }
      else if (v) { e.preventDefault(); viewMenu({ x: e.clientX, y: e.clientY }, v.dataset.pbKey, v.querySelector('.bc-pb-go')); }
      else if (getMode() === 'folder' && !e.target.closest?.('[data-pb-group]:not([data-pb-group="unfiled"])') && !e.target.closest?.('[data-pb-menu]')) {
        e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY }, t('model.vf.menu'), [{ label: t('model.vf.menu.newtop'), attrs: { 'data-pb-menu-new': '' }, run: () => newFolder(null) }], null);
      }
    });
    tree.addEventListener('keydown', (e) => {
      if (e.target.closest?.('input')) return;
      const go = e.target.closest?.('.bc-pb-go');
      if (!go) return;
      const f = e.target.closest('.bc-pb-frow') ? folderOfEl(e) : null, v = rowOf(e);
      if (e.key === 'F2' && f) { e.preventDefault(); startRename(f.dataset.pbFolder); }
      else if (e.key === 'ArrowRight' && f && S.closed.has(f.dataset.pbFolder)) { e.preventDefault(); S.closed.delete(f.dataset.pbFolder); S.focus = f.dataset.pbFolder; h.rerender(); }
      else if (e.key === 'ArrowLeft' && f && !S.closed.has(f.dataset.pbFolder)) { e.preventDefault(); S.closed.add(f.dataset.pbFolder); S.focus = f.dataset.pbFolder; h.rerender(); }
      else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && (f || (v && folderOf(names(), v.dataset.pbKey)))) { e.preventDefault(); nudge(f ? 'folder' : 'view', f ? f.dataset.pbFolder : v.dataset.pbKey, e.key === 'ArrowUp' ? -1 : 1); }
      else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && e.target.closest('[data-pb-ftree], [data-pb-unfiled]')) {
        const all = [...tree.querySelectorAll('[data-pb-ftree] .bc-pb-go, [data-pb-ftree] .bc-pb-ic, [data-pb-unfiled] .bc-pb-go')].filter((b) => b.offsetParent !== null && (b.classList.contains('bc-pb-go')));
        const i = all.indexOf(go);
        if (i >= 0) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
      }
    });
    // drag and drop: a view row or a folder row onto a folder (into it), onto a row in a folder (before / after it) or onto Not in a folder
    const clear = () => { for (const x of tree.querySelectorAll('[data-pb-drop]')) x.removeAttribute('data-pb-drop'); };
    tree.addEventListener('dragstart', (e) => {
      const v = rowOf(e), f = !v && e.target.closest?.('.bc-pb-frow') ? folderOfEl(e) : null;
      const li = v || f;
      if (!li) return;
      S.drag = v ? { kind: 'view', id: v.dataset.pbKey, el: v } : { kind: 'folder', id: f.dataset.pbFolder, el: f };
      li.setAttribute('data-pb-dragging', '');
      try { e.dataTransfer.setData('text/plain', S.drag.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* a test driver may have none */ }
    });
    tree.addEventListener('dragend', () => { S.drag?.el.removeAttribute('data-pb-dragging'); S.drag = null; clear(); });
    const target = (e) => {
      if (!S.drag) return null;
      const un = e.target.closest?.('[data-pb-unfiled]');
      if (un && S.drag.kind === 'view') return { el: un, where: 'out' };
      const rowEl = rowOf(e), fol = folderOfEl(e);
      const within = (node, a) => { const r = node.getBoundingClientRect(); const y = (e.clientY - r.top) / Math.max(1, r.height); return y < a ? 'before' : y > 1 - a ? 'after' : 'into'; };
      if (rowEl && rowEl.closest('[data-pb-folder]') && S.drag.kind === 'view' && rowEl !== S.drag.el) return { el: rowEl, where: within(rowEl, .5) === 'before' ? 'before' : 'after', key: rowEl.dataset.pbKey, folder: rowEl.parentElement.closest('[data-pb-folder]').dataset.pbFolder };
      if (fol && e.target.closest('.bc-pb-frow') && fol !== S.drag.el) {
        const w = S.drag.kind === 'folder' ? within(fol.querySelector('.bc-pb-frow'), .3) : 'into';
        return { el: fol, where: w, folder: fol.dataset.pbFolder };
      }
      return null;
    };
    tree.addEventListener('dragover', (e) => { const tg = target(e); clear(); if (!tg) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (x) { /* none */ } tg.el.setAttribute('data-pb-drop', tg.where === 'out' ? 'into' : tg.where); });
    tree.addEventListener('drop', (e) => {
      const tg = target(e), d = S.drag;
      clear();
      if (!tg || !d) return;
      e.preventDefault();
      const fs = names();
      if (d.kind === 'view') {
        if (tg.where === 'out') { move(d.id, null); return; }
        if (tg.key) { const f = fs.find((x) => x.id === tg.folder), others = f.views.filter((k) => k !== d.id), i = others.indexOf(tg.key); move(d.id, tg.folder, tg.where === 'before' ? i : i + 1); return; }
        move(d.id, tg.folder);
      } else {
        const t2 = fs.find((x) => x.id === tg.folder);
        if (tg.where === 'into') moveF(d.id, tg.folder);
        else { const sib = fs.filter((x) => x.parent === t2.parent && x.id !== d.id).sort((a, b) => a.order - b.order), i = sib.findIndex((x) => x.id === tg.folder); moveF(d.id, t2.parent, tg.where === 'before' ? i : i + 1); }
      }
    });
  }
  return { toolbar, build, after, install, keyOfRow, closeMenu, openAll, placeAll, startRename, newFolder };
}
