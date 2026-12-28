/* SPDX-License-Identifier: Apache-2.0 */
/**
 * selbar-ui.js (MW.1077): the edit bar beside the selection, in the plan and in the 3D view. One role="toolbar" in the stage, over the view
 * the pick was made in. It lists what selbar.js picks from the right-click menu's groups (Move, Copy, Rotate, Mirror, Split, Delete, and the
 * Change to ones first), then More…, which opens the whole right-click menu at the bar. Properties is not a command of the input registry,
 * so it is not on the bar. It follows the view through the plan's draw and the viewer's render (no loop of its own), hides while a tool,
 * a chain, a place hook, a drag, a menu or a dialog is on, and when the switch (Settings) is off.
 * Keyboard: command view.selbar-focus (Alt+B) puts focus on the first button, arrows move, Esc returns to the view.
 */
import { selbarIds, selbarPlace, selbarOn, onSelbarChange } from './selbar.js';
import { rclickLabel, openRclickMenu } from './rclick-menu.js';
import { COMMANDS } from './input-bimcraft.js';
import { t } from './i18n.js';

const ICON = new Map(COMMANDS.map((c) => [c.id, c.icon]));

export function mountSelbar({ ui, S, MS, host, selectedKeys, canDraw, menuGroups }) {
  const stage = ui.stageEl;
  if (!stage || typeof document === 'undefined') return null;
  const bar = document.createElement('div');
  bar.className = 'bc-selbar';
  bar.setAttribute('role', 'toolbar');
  bar.hidden = true;
  bar.dataset.selbar = '';
  stage.appendChild(bar);
  const focusBtn = document.createElement('button');   // the registry's button for view.selbar-focus
  focusBtn.type = 'button'; focusBtn.tabIndex = -1; focusBtn.dataset.selbarFocus = ''; focusBtn.setAttribute('aria-hidden', 'true');   // not [hidden]: the input shell refuses a command whose button is hidden
  focusBtn.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;left:0;top:0';
  stage.appendChild(focusBtn);
  let where = 'plan', sig = '', groups = [], raf = 0, wrapped = null, wrappedV = null, lastBox = null;

  const cmdBtn = (id) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-line btn-sm-cc bc-selbar-b'; b.dataset.cmd = id; b.tabIndex = -1;
    const label = rclickLabel(id);
    b.title = label; b.setAttribute('aria-label', label);
    const i = document.createElement('i'); i.className = 'bi ' + (ICON.get(id) || 'bi-dot'); i.setAttribute('aria-hidden', 'true'); b.appendChild(i);
    b.addEventListener('click', () => { window.ccInput?.run(id); });
    return b;
  };
  const moreBtn = () => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-line btn-sm-cc bc-selbar-b bc-selbar-more'; b.dataset.selbarMore = ''; b.tabIndex = -1;
    const label = t('selbar.more');
    b.title = label; b.setAttribute('aria-label', label);
    const i = document.createElement('i'); i.className = 'bi bi-three-dots'; i.setAttribute('aria-hidden', 'true'); b.appendChild(i);
    b.addEventListener('click', () => {
      const r = b.getBoundingClientRect(), keys = selectedKeys();
      bar.dataset.menuOpen = '1';
      const m = openRclickMenu({ x: r.left, y: r.bottom, groups, kind: keys.length ? 'object' : 'empty', label: t('rclick.aria.object'), run: (id) => window.ccInput?.run(id) });
      if (m) { const was = m.onClose; m.onClose = () => { delete bar.dataset.menuOpen; was?.(); schedule(); }; schedule(); } else delete bar.dataset.menuOpen;
    });
    return b;
  };
  const buttons = () => [...bar.querySelectorAll('button')];
  const roving = (to) => { const bs = buttons(); bs.forEach((b) => { b.tabIndex = b === to ? 0 : -1; }); to?.focus(); };
  // a press on the bar never reaches the view (it would clear the pick) and focus stays where it is
  bar.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  bar.addEventListener('mousedown', (e) => { e.stopPropagation(); e.preventDefault(); });
  bar.addEventListener('click', (e) => e.stopPropagation());
  bar.addEventListener('dblclick', (e) => e.stopPropagation());
  bar.addEventListener('contextmenu', (e) => { e.stopPropagation(); });
  bar.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  const toView = () => {
    const v = where === '3d' ? host.viewer()?.canvas : ui.canvas;
    const el = v || stage;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  };
  bar.addEventListener('keydown', (e) => {
    const bs = buttons(), i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toView(); return; }
    if (i < 0) return;
    const go = { ArrowRight: bs[(i + 1) % bs.length], ArrowDown: bs[(i + 1) % bs.length], ArrowLeft: bs[(i - 1 + bs.length) % bs.length], ArrowUp: bs[(i - 1 + bs.length) % bs.length], Home: bs[0], End: bs[bs.length - 1] }[e.key];
    if (go) { e.preventDefault(); e.stopPropagation(); roving(go); }
  });
  focusBtn.addEventListener('click', () => { if (bar.hidden) return; roving(buttons()[0]); setTimeout(() => { if (!bar.hidden && !bar.contains(document.activeElement)) roving(buttons()[0]); }, 40); });

  // the key: the registry lists it (view.selbar-focus, Alt+B) and the input shell runs it when a profile binds it; the page's own handling here covers
  // the keys every profile leaves alone. Esc on the bar goes back to the view first and never clears the pick.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !bar.hidden && bar.contains(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); toView(); return; }
    if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyB') return;
    let keys; try { keys = window.ccInput?.keysOf?.('view.selbar-focus'); } catch { keys = null; }
    if (Array.isArray(keys) && !keys.some((k) => /^alt\+b$/i.test(String(k)))) return;   // the person moved the key elsewhere
    if (bar.hidden || !buttons().length) return;
    e.preventDefault(); e.stopImmediatePropagation(); roving(buttons()[0]);
  }, true);

  // which view the pick was made in
  stage.addEventListener('pointerdown', (e) => { if (bar.contains(e.target)) return; where = e.target === ui.canvas ? 'plan' : (e.target.closest?.('[data-plan-wrap]') ? 'plan' : '3d'); }, true);

  const rel = (r) => { const s = stage.getBoundingClientRect(); return { x0: r.left - s.left, y0: r.top - s.top, x1: r.right - s.left, y1: r.bottom - s.top }; };
  const planBox = (keys) => {
    const pv = MS.pv, sc = pv?.scene;
    if (!pv || !sc || !ui.wrap || ui.wrap.hidden) return null;
    const set = new Set(keys), b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const c = ui.canvas.getBoundingClientRect(), add = (p) => { const q = pv.toScreen(p); b.x0 = Math.min(b.x0, c.left + q.x); b.x1 = Math.max(b.x1, c.left + q.x); b.y0 = Math.min(b.y0, c.top + q.y); b.y1 = Math.max(b.y1, c.top + q.y); };
    for (const list of [sc.walls, sc.symbols, sc.rooms, sc.below, sc.cut]) for (const it of list || []) {
      if (it.key === undefined || !set.has(it.key)) continue;
      for (const q of it.poly || []) add(q);
      if (it.box) { add([it.box[0], it.box[1]]); add([it.box[2], it.box[3]]); }
    }
    for (const g of sc.grids || []) if (g.key !== undefined && set.has(g.key)) { add(g.a); add(g.b); }
    // MW.1784: a picked door or window has its distances beside the wall: the bar stands clear of them
    if (Number.isFinite(b.x0)) for (const d of window.bimcraftTempDims?.list?.() || []) if (/^(from|prev|next)/.test(d.id)) { b.y0 = Math.min(b.y0, d.y - 11); b.y1 = Math.max(b.y1, d.y + 11); }
    return Number.isFinite(b.x0) ? { ...rel({ left: b.x0, top: b.y0, right: b.x1, bottom: b.y1 }), view: rel(c) } : null;
  };
  const box3d = (keys) => {
    const v = host.viewer();
    const cv = v?.canvas;
    if (!v || !cv || !v.keyBounds) return null;
    const cr = cv.getBoundingClientRect();
    if (cr.width < 10 || cr.height < 10) return null;
    const bb = v.keyBounds(keys);
    if (!bb) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, seen = 0;
    for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
      const p = v.project([x, y, z]); if (!p) continue;
      seen++; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    return seen ? { ...rel({ left: x0, top: y0, right: x1, bottom: y1 }), view: rel(cr) } : null;
  };

  const blocked = () => !selbarOn() || !canDraw() || !S.on || S.tool !== 'select' || S.chain || S.placeHook || S.drag
    || bar.dataset.menuOpen || document.querySelector('ul.shell-panel-menu:not([data-bc-selbar])') || document.querySelector('details.bc-menu[open]') || document.querySelector('dialog[open]');   // an open toolbar menu hangs over the view: the bar would paint over its items

  function build(keys, g) {
    bar.textContent = '';
    const { ids, more } = selbarIds({ groups: g, max: 7 });
    for (const id of ids) bar.appendChild(cmdBtn(id));
    if (more || ids.length) bar.appendChild(moreBtn());
    const kinds = g.kinds || [];
    const what = keys.length === 1 ? t('selbar.kind.' + (['wall', 'door', 'window', 'furniture'].includes(kinds[0]) ? kinds[0] : 'other')) : t('selbar.many', { n: keys.length });
    bar.setAttribute('aria-label', t('selbar.aria', { what }));
    const first = buttons()[0]; if (first) first.tabIndex = 0;
  }

  function update() {
    raf = 0;
    hook();
    const keys = blocked() ? [] : selectedKeys();
    if (!keys.length) { hide(); return; }
    let w = where;
    if (S.layout === 'plan') w = 'plan'; else if (S.layout === 'model') w = '3d';
    where = w;
    const g = menuGroups(w, keys[0], null);
    const s = w + '|' + keys.join(',') + '|' + JSON.stringify(g);
    if (s !== sig) { const had = bar.contains(document.activeElement); sig = s; groups = g; build(keys, g); if (had) roving(buttons()[0]); }
    if (!buttons().length) { hide(); return; }
    const b = w === 'plan' ? planBox(keys) : box3d(keys);
    if (!b) { hide(); return; }
    bar.hidden = false;
    const pos = selbarPlace({ box: b, view: b.view, bar: { w: bar.offsetWidth, h: bar.offsetHeight }, gap: 8 });
    if (!pos) { bar.hidden = true; return; }
    bar.style.left = Math.round(pos.x) + 'px'; bar.style.top = Math.round(pos.y) + 'px';
    bar.dataset.side = pos.side; bar.dataset.where = w;
    lastBox = b;
  }
  function hide() { if (!bar.hidden && bar.contains(document.activeElement)) toView(); bar.hidden = true; sig = ''; }
  function schedule() { if (!raf) raf = requestAnimationFrame(update); }
  // follow the view: the plan's draw and the viewer's render each ask for one update (nothing runs between)
  function hook() {
    const pv = MS.pv;
    if (pv && pv !== wrapped) { wrapped = pv; const d = pv.draw.bind(pv); pv.draw = () => { d(); schedule(); }; }
    const v = host.viewer();
    if (v && v !== wrappedV && typeof v.render === 'function') { wrappedV = v; const r = v.render.bind(v); v.render = (...a) => { const o = r(...a); schedule(); return o; }; }
  }
  new ResizeObserver(schedule).observe(stage);
  for (const ev of ['pointerup', 'keyup', 'focusout', 'transitionend', 'toggle']) document.addEventListener(ev, schedule, true);
  onSelbarChange(() => schedule());
  window.addEventListener('resize', schedule);
  window.bimcraftSelbar = { bar, update: schedule, box: () => lastBox };   // for tests
  schedule();
  return bar;
}
