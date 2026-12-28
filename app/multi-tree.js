/* SPDX-License-Identifier: Apache-2.0 */
/**
 * multi-tree.js — several models open together: one tree with a branch per model (the active one first, built; the others built when
 * first opened or when one of their elements is picked) and one level list grouped by model, with a line for all models where their
 * levels stand within 1 mm of the same height. Hiding goes through ifc-vis.js, as Hide and Isolate do.
 */
import { buildTree } from './ifc-tree.js';
import { underlayIds } from './model-trace.js';
import { KEY_SPAN } from './ifc-model.js';
import { lengthUnitMm } from './ifc-util.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { lenMark, getDisplayUnits } from './model-units.js';

export function mountMultiTree(ctx) {
  const { ST, ui, models, cur, syncVis } = ctx;
  const branches = new Map();   // mi → { model, node }
  let shown = false, signature = '';

  const on = () => models.length > 1;
  const order = () => { const a = cur(); return [a, ...models.filter((m) => m !== a)]; };
  const allKeys = (ent) => { const kb = ent.model.keyBase; return [...ent.model.classOf.keys()].map((id) => kb + id); };

  function branch(ent, tree) {
    let b = branches.get(ent.mi);
    if (b && b.model === ent.model && b.ent === ent) { b.node.active = ent === cur(); if (!b.built) b.node.lazy = () => build(b, tree); for (const [k, v] of b.byKey) tree.byKey.set(k, v); return b.node; }
    const node = { kind: 'model', id: null, key: 'm:' + ent.mi, cls: '', kids: [], parent: null, geo: false, size: ent.model.elements, ent, mi: ent.mi, active: ent === cur() };
    node.all = allKeys(ent);
    b = { ent, model: ent.model, node, byKey: new Map(), built: false };
    node.lazy = () => build(b, tree);
    branches.set(ent.mi, b);
    return node;
  }
  function build(b, tree = ST.tree) {
    if (b.built) return;
    b.built = true;
    const ent = b.ent, sub = buildTree(ent.model, { className: (id) => ent.ifc.className(id), also: underlayIds(ent.ifc.api, ent.model.modelID) });
    const mark = (n) => { n.ent = ent; for (const k of n.kids) mark(k); };
    const top = [sub.root, sub.loose].filter(Boolean);
    for (const n of top) { mark(n); n.parent = b.node; }
    b.node.kids = top;
    b.node.lazy = null;
    b.byKey = sub.byKey;
    for (const [k, v] of sub.byKey) tree.byKey.set(k, v);
  }

  /** The composite tree, in place of the single model's (tree-access-ui.js fillTree). */
  function fillTree(keep) {
    const first = !shown;
    shown = true;
    for (const [mi] of branches) if (!models.some((m) => m.mi === mi)) branches.delete(mi);
    const tree = { byKey: new Map(), tops: [], root: null, loose: null };
    tree.ensure = (key) => {   // an element of a branch not built yet: build it, so the tree can open down to it
      if (typeof key !== 'number' || tree.byKey.has(key)) return;
      const b = branches.get(Math.floor(key / KEY_SPAN));
      if (b) build(b, tree);
    };
    tree.tops = order().map((ent) => branch(ent, tree));
    const active = branches.get(cur().mi);
    build(active, tree);
    tree.root = active.node.kids.find((n) => n.kind !== 'group') || null;
    ST.tree = tree;
    ctx.treeView.setTree(tree, ST.viewer.vis, { keep: keep || !first });
    if (first || !keep) { ctx.treeView.openNode(active.node); }
    ui.treeSec.hidden = false;
    ctx.treeView.reveal([...ST.viewer.selection]);
  }

  // ---- levels
  const levelHeight = (ent, s) => {
    let z = Number.isFinite(s.elevation) ? s.elevation : 0;
    try {
      const api = ent.ifc.api, mid = ent.model.modelID;
      const ref = api.GetLine(mid, s.id, false).ObjectPlacement?.value;
      if (ref) z = api.geometry(mid).g.placement(ref)[14];
    } catch (e) { /* the storey's own elevation */ }
    let k = 0.001;
    try { k = lengthUnitMm(ent.ifc.api, ent.model.modelID) / 1000; } catch (e) { k = 0.001; }
    return z * k + (ctx.placeZ(ent) || 0);
  };
  function levelsOf(ent) {
    const kb = ent.model.keyBase, keys = new Map();
    for (const id of ent.model.classOf.keys()) {
      const st = ent.model.storeyOf?.get(id) ?? (ent.model.storeys.some((s) => s.id === id) ? id : null);
      if (st === null) continue;
      if (!keys.has(st)) keys.set(st, []);
      keys.get(st).push(kb + id);
    }
    return ent.model.storeys.filter((s) => keys.has(s.id)).map((s) => ({ ent, id: s.id, name: s.name, keys: keys.get(s.id), z: levelHeight(ent, s) }));
  }
  function row(label, keys, attrs) {
    const box = el('input', { type: 'checkbox', ...attrs });
    box.ccSync = () => {
      const hidden = keys.filter((k) => ST.viewer.vis.hidden.has(k)).length;
      box.checked = hidden < keys.length;
      box.indeterminate = hidden > 0 && hidden < keys.length;
    };
    box.ccSync();
    box.addEventListener('change', () => {
      if (box.checked) ST.viewer.vis.unhide(keys); else ST.viewer.vis.hide(keys);
      ST.viewer.applyVisibility();
      ctx.treeView.sync();
      sync();
      syncVis();
    });
    return el('li', {}, el('label', {}, box, el('span', {}, label)));
  }
  function fillLevels() {
    const perModel = order().map((ent) => levelsOf(ent));
    const flat = perModel.flat().sort((a, b) => a.z - b.z), groups = [];
    for (const l of flat) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(l.z - g.z) <= 0.001 + 1e-9) g.list.push(l); else groups.push({ z: l.z, list: [l] });
    }
    const items = [];
    const shared = groups.filter((g) => new Set(g.list.map((l) => l.ent)).size > 1);
    if (shared.length) {
      items.push(el('li', { className: 'bc-h' }, t('multi.levels.all')));
      for (const g of shared.slice().reverse()) {
        const names = [...new Set(g.list.map((l) => l.name))];
        items.push(row(t('multi.levels.line', { name: names.join(' / '), height: lenMark(g.z * 1000, getDisplayUnits()) }), g.list.flatMap((l) => l.keys), { 'data-level-all': String(Math.round(g.z * 1000)) }));
      }
    }
    perModel.forEach((list) => {
      if (!list.length) return;
      items.push(el('li', { className: 'bc-h', 'data-level-model': String(list[0].ent.mi) }, list[0].ent.name));
      for (const l of list.slice().reverse()) items.push(row(l.name, l.keys, { 'data-level': l.ent.mi + ':' + l.id }));
    });
    ui.storeyList.replaceChildren(...items);
    ui.storeys.hidden = items.length === 0;
  }
  /** The level boxes follow what is hidden. */
  function sync() { for (const b of ui.storeyList.querySelectorAll('input')) b.ccSync?.(); }

  /** After a model was added, taken out, made active or moved (renderModels). */
  function refresh() {
    if (ST.mode !== 'ifc' || !ST.viewer || !ST.model) return;
    if (!on()) {
      if (!shown) return;
      shown = false; signature = '';
      branches.clear();
      ctx.singleTree();
      ctx.singleLevels(ST.model);
      return;
    }
    const sig = order().map((m) => m.mi + ':' + m.name + ':' + m.model.keyBase + ':' + m.offset.join(',') + ':' + m.rot + ':' + m.model.elements).join('|');
    if (sig === signature && shown && ST.tree?.tops) return;
    if (!shown) for (const m of models) for (const s of m.model.storeys) ST.viewer.setStoreyVisible(s.id, true, m.mi);   // the single level list's boxes go: nothing stays off without one
    signature = sig;
    fillTree(shown);
    fillLevels();
  }

  return { on, fillTree: (keep) => { signature = ''; fillTree(keep); }, fillLevels, refresh, sync };
}
