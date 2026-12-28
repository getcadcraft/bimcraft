/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-layout.js: model-ui.js's 9 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiLayout(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { viewCrop } from './plan-turn.js';   // MW.246
import { PlanView } from './model-planview.js';
import { rclickGroups, openRclickMenu } from './rclick-menu.js';
import { registerRclick, contextOf, collect } from './rclick-context.js';   // FX.1326
import { t } from './i18n.js';
import { tagArrange } from './tag-arrange-ui.js';   // MW.1706
import { mountSelbar } from './selbar-ui.js';   // MW.1077

// FX.1326: the old hand-written chain is five providers now, same order, same answers (each window.bimcraftXxx.rclick still works on its own).
// Add-ons register theirs through window.bimcraftRclick.register(name, fn, { order }).
const ON = (c) => (c.empty ? null : c.key);
const ctxGroup = (ids) => ({ group: 'context', ids: ids || [] });   // what applies to the pick: ONE block above the first separator
registerRclick('tags', (c) => (c.kinds.has('tag') ? ctxGroup(['modify.align', 'modify.distribute', 'annot.leader.straighten']) : null), { order: 5 });   // MW.1706
registerRclick('adopt', (c) => ctxGroup(window.bimcraftAdopt?.rclick(ON(c))), { order: 20 });
registerRclick('display', (c) => ctxGroup(window.bimcraftViewDisplay?.rclick(ON(c), c.where)), { order: 30 });
registerRclick('jog', (c) => ctxGroup(window.bimcraftSectionJog?.rclick(c.key)), { order: 40 });   // MW.491: Add a jog / Remove jogs on a section line
registerRclick('opening', (c) => ctxGroup(window.bimcraftOpeningChange?.rclick(c.event, c.where)), { order: 12 });   // MW.266: Change to door / window / opening
registerRclick('terrain', (c) => ctxGroup(window.bimcraftTerrainBrush?.rclick(c.where, ON(c), c.kb)), { order: 60 });
if (typeof window !== 'undefined') window.bimcraftRclick = { register: registerRclick };

export function mountMuiLayout(ctx) {
  const { MS, ui, S, ed, refresh, viewRange, setTool, onDown, onUp, onMove, onClick, onDbl, endChain, applyTyped, drawOverlay, host, selectedKeys, kb } = ctx;

  // ---- on / off, layout ----
  function canDraw() { return !!(ed() && host.model()); }
  function show(on) {
    S.on = !!on && canDraw();
    ui.toggle.setAttribute('aria-pressed', S.on ? 'true' : 'false');
    ui.wrap.hidden = !S.on;
    ui.levelsSec.hidden = !S.on;
    if (ui.schedSec) ui.schedSec.hidden = !S.on;
    // 0.7 SU.751: side by side, each half of a laptop-sized stage is too small to draw in: start with the plan alone (Split is one click)
    if (S.on && S.layoutAuto && S.layout === 'split' && ui.stageEl.clientWidth && ui.stageEl.clientWidth < 60 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)) S.layout = 'plan';
    applyLayout();
    if (!S.on) { endChain(); setTool('select'); return; }
    if (!MS.pv) {
      MS.pv = new PlanView(ui.canvas, { move: onMove, click: onClick, dblclick: onDbl, down: onDown, up: onUp, leave: () => { S.last = null; S.hover = null; host.coords?.()?.plan(null, ctx.level(), S.planM); host.coords?.()?.dodge?.(null); drawOverlay(); }, contextmenu: (p, e) => onContext(e, 'plan', MS.pv.hit(e.clientX, e.clientY)) });
      MS.pv.padBottom = 40;   // the status line
      MS.pv.lookOf = () => { const vl = window.bimcraftViewLooks, k = vl?.openKey?.(); return (k && vl ? vl.legendFor(k) : window.bimcraftColor?.legend?.()) || window.bimcraftIdsLook?.() || null; };   // MW.63: the Color tab's look fills the plan too; MW.1608: else the IDS colors
      window.addEventListener('bimcraft-look', () => MS.pv?.render());
      // the Draw bar changes height with the tool; content it now covers is brought back into view (only a plan you have not moved)
      MS.pv.barBoxFn = () => { const c = ui.canvas.getBoundingClientRect(), b = ui.bar.getBoundingClientRect(); return b.width > 0 ? { w: b.right - c.left + 12, h: b.bottom - c.top + 12 } : null; };
      if (ui.bar) new ResizeObserver(() => { if (MS.pv && !MS.pv.userMoved && S.on && MS.pv.outsideView()) requestAnimationFrame(() => fitPlan()); }).observe(ui.bar);
      window.bimcraftPlan = { view: MS.pv, state: S, click: (p, e = {}) => onClick(p, e), move: (p) => onMove(p, {}), typed: (s) => applyTyped(s), refresh };   // for tests
    }
    refresh(true);
  }
  /** MW.1077: the groups of ids the right-click menu lists for what is picked (the edit bar lists the same; e is the pointer event, null for the bar). */
  function menuGroups(where, key, e) {
    const on = key !== null && key !== undefined;
    const keys = on ? selectedKeys() : [];
    const wall = keys.length === 1 && (S.data?.walls || []).some((w) => kb() + w.id === keys[0]);
    let allPinned = false;
    try { const p = window.bimcraftModify?.pinState?.(); allPinned = !!p && p.n > 0 && p.pinned === p.n; } catch (err) { allPinned = false; }
    const kindOf = (k) => {   // what a picked key is: door | window | wallopening | wall | furniture | tag | other (FX.1326)
      if (where === 'plan' && tagArrange()?.isTag(k)) return { kind: 'tag' };   // MW.1706
      const o = (S.data?.openings || []).find((x) => kb() + x.id === k);
      if (o) return { kind: o.kind === 'window' ? 'window' : 'door', id: o.id, guid: o.guid };
      const w = (S.data?.walls || []).find((x) => kb() + x.id === k);
      if (w) return { kind: 'wall', id: w.id, guid: w.guid };
      return window.bimcraftReplace?.kindOf?.(k) || { kind: 'other' };
    };
    const cx = contextOf({ keys, where, key, event: e, data: { classify: kindOf } });
    cx.kb = kb();
    const groups = rclickGroups({ onObject: on, wall, allPinned, where, context: collect(cx) });
    groups.kinds = keys.map((k) => kindOf(k).kind);   // for the edit bar's spoken name
    return groups;
  }
  /**
   * FX.767: a right-click on the model (the plan, or the 3D view with the element under the pointer: key | null).
   * While a tool runs it keeps its meaning of today (the plan ends the wall chain being drawn) and no menu shows. Otherwise the
   * element under the pointer is picked first (one already in the pick keeps the whole pick), and the shell's menu opens at the
   * pointer: on an element Move, Copy, Rotate, Mirror, Align, Array, Split (a wall), Delete, Duplicate, Pin / Unpin; on
   * empty space Paste, Paste in place, Select all, Fit. Each entry runs the command the toolbar has (window.ccInput.run).
   * True when a menu opened.
   */
  function onContext(e, where, key) {
    if (!canDraw()) return false;
    if (S.tool !== 'select' || S.chain || S.placeHook || S.drag) { if (where === 'plan') endChain(); return false; }
    if (typeof key === 'string' && key.startsWith('elevmark:')) key = null;   // a default elevation mark is not a model element (as a click)
    // MW.1698: the context menu KEY on a picked plan dimension shows its menu, wherever the key's event lands
    if ((key === null || key === undefined) && e && e.button !== 2 && !e.ctrlKey && e.pointerType !== 'touch') { const ks = selectedKeys(); if (ks.length === 1 && window.bimcraftAnnos?.dimAt?.(ks[0])) key = ks[0]; }
    const on = key !== null && key !== undefined;
    if (on && !selectedKeys().includes(key)) host.select([key]);
    const groups = menuGroups(where, key, e);
    const m = openRclickMenu({ x: e.clientX ?? 0, y: e.clientY ?? 0, groups, kind: on ? 'object' : 'empty', label: t(on ? 'rclick.aria.object' : 'rclick.aria.empty'), run: (id) => window.ccInput?.run(id) });
    return !!m;
  }

  /** Split stacks the plan over the 3D view when side by side each half would be narrower than 20rem — a narrow window,
   *  wide side panels or a big interface size, where the Draw bar ran out of its half (0.6 DC.101). True when it changed. */
  function stackSplit() {
    const st = ui.stageEl, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const on = S.on && S.layout === 'split' && (st.clientWidth < 40 * rem || window.innerWidth <= 900);
    if (st.classList.contains('is-plan-stacked') === on) return false;
    st.classList.toggle('is-plan-stacked', on);
    return true;
  }

  /** The Plan / Split / 3D switches belong to the View group: they show whenever a model is open, whatever Draw is doing
   *  (they were only drawn once Draw had been on, so a model opened with Draw off had no Plan, Split or 3D). */
  function syncLayoutGroup() { if (ui.layoutGroup) ui.layoutGroup.hidden = !canDraw(); }
  function applyLayout() {
    const st = ui.stageEl;
    st.classList.toggle('is-plan-split', S.on && S.layout === 'split');
    st.classList.toggle('is-plan-only', S.on && S.layout === 'plan');
    stackSplit();
    st.style.setProperty('--bc-split', S.split + '%');
    st.style.setProperty('--bc-split-f', String(S.split / 100));   // the same share as a plain number: the workspace layouts' split (workspace/bimcraft-workspace.css, 0.10 BT.11)
    syncLayoutGroup();
    ui.splitter.hidden = !(S.on && S.layout === 'split');
    ui.splitter.setAttribute('aria-valuenow', String(S.split));
    ui.splitter.setAttribute('aria-orientation', st.classList.contains('is-plan-stacked') ? 'horizontal' : 'vertical');
    for (const b of ui.layout) b.setAttribute('aria-pressed', b.dataset.modelLayout === (S.on ? S.layout : '3d') ? 'true' : 'false');
    requestAnimationFrame(() => { host.viewer()?.resize?.(); MS.pv?.resize(); });
    announceView();
  }
  /** 0.9 (owner 2026-11-09): the one place the view mode is read — 'plan' | 'split' | 'model' (3D alone). Every change goes through
   *  applyLayout(), which tells the host (host.viewModeChanged) when it really changed, so the Library's Place button follows it. */
  const viewMode = () => (S.on ? S.layout : 'model');

  function announceView() { const m = viewMode(); if (m === MS.announced) return; MS.announced = m; host.viewModeChanged?.(m); }

  const splitAt = (e) => {
    const b = ui.stageEl.getBoundingClientRect(), stacked = ui.stageEl.classList.contains('is-plan-stacked');
    S.split = Math.max(20, Math.min(80, Math.round((stacked ? (e.clientY - b.top) / b.height : (e.clientX - b.left) / b.width) * 100)));
    applyLayout();
  };

  /** Fit the plan below BimCraft's toolbar and the model bar, which sit over its top. */
  function fitPlan() {
    if (!MS.pv) return;
    MS.pv.resize();   // the pane may just have changed size (Split / Plan)
    const c = ui.canvas.getBoundingClientRect(), b = ui.bar.getBoundingClientRect();
    // the Draw bar floats over the plan's top left: when it is narrow, fit beside it (not under it), else below it
    if (b.width > 0 && b.width < c.width * 0.7) { MS.pv.padLeft = b.right - c.left + 12; MS.pv.padTop = Math.max(0, b.top - c.top) + 12; MS.pv.barBox = { w: MS.pv.padLeft, h: b.bottom - c.top + 12 }; }
    else { MS.pv.padLeft = 0; MS.pv.padTop = Math.max(0, b.bottom - c.top) + 12; MS.pv.barBox = null; }
    const cr = S.data && S.level !== null ? viewRange().crop : null;   // 0.6 DC.117: a cropped view fits its crop
    if (cr) { const c = viewCrop(cr, MS.pv.turn); MS.pv.fitPage({ x0: c[0], y0: c[1], x1: c[2], y1: c[3] }); } else MS.pv.fit();   // MW.246: the crop is square to the page
  }

  mountSelbar({ ui, S, MS, host, selectedKeys, canDraw, menuGroups });   // MW.1077: the edit bar beside the selection
  return { canDraw, show, stackSplit, syncLayoutGroup, applyLayout, viewMode, splitAt, fitPlan, onContext };
}
