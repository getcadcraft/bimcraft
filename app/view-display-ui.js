/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-display-ui.js — MW.486: "Display in this view" for the picked elements of a plan, ceiling plan, section or elevation: Halftone, See-through (a strength),
 * Back to normal. Commands (display.halftone, display.seethrough, display.normal; hidden buttons [data-vd]) and the right-click menu
 * (window.bimcraftViewDisplay.rclick). The setting is the view's (view-display.js, kept by setPlanView); the model is not changed.
 * Sections and elevations (elev-edit-ui.js): the setting is in the projected view's record (projected-views.js), or in an own copy's; a
 * right-click in the view takes what is under the pointer. Properties gets a "This view" row (propsBlock). Categories are set in the view
 * settings (views-ui.js). A duplicated plan and a callout: not here yet (said in the status line).
 */
import { setPlanView, readPlanViews } from './views-model.js';
import { ModelWriter } from './model-write.js';
import { cleanDisplay, setElements, countElements, displayOf } from './view-display.js';
import { readProjectedView, setProjectedView } from './projected-views.js';
import { readCopies, saveCopy } from './view-copies.js';
import { el } from './ui-util.js';

export function mountViewDisplay(modelUi) {
  let A = null;
  const say = (m, bad = false) => A.host.status(m, bad);
  const guidOfKey = (key) => { try { const m = A.host.model(); return A.host.ifc().api.GetLine(m.modelID, key - (m.keyBase || 0), false)?.GlobalId?.value || ''; } catch (e) { return ''; } };
  const writer = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const elevState = () => (typeof window !== 'undefined' && window.bimcraftElevEdit?.state?.dlg ? window.bimcraftElevEdit.state : null);
  /** The view a setting goes to: the open section or elevation, else the plan or ceiling plan shown. → { display, write(d) → op } or null. */
  const current = () => {
    if (!A.ed() || !A.host.ifc()) return null;
    const w = writer(), ev = elevState();
    if (ev) {
      let key = String(ev.key || '');
      if (key.startsWith('callout:')) {
        const cp = readCopies(w).find((c) => c.id === key.slice(8));
        if (!cp || !/^(elevation|section):/.test(cp.base)) return null;
        if (cp.mode === 'own') return { display: cleanDisplay(cp.range?.display), write: (d) => saveCopy(cp.id, { range: { display: d } }) };
        key = cp.base;
      }
      if (!/^(elevation|section):/.test(key)) return null;   // a wall's own face view
      return { display: cleanDisplay(readProjectedView(w, key).display), write: (d) => setProjectedView(key, { display: d }) };
    }
    const lv = A.level(), kind = A.S.kind;
    if (!lv || A.S.callout || !['plan', 'rcp'].includes(kind)) return null;
    return { display: cleanDisplay(readPlanViews(w, kind).get(lv.id)?.display), write: (d) => setPlanView(lv.guid, { display: d }, kind) };
  };
  function apply(setting, only = null) {
    const cur = current(), guids = only || A.selectedKeys().map(guidOfKey).filter(Boolean);
    if (!cur) { say(A.t('model.vd.where'), true); return; }
    if (!guids.length) { say(A.t('model.vd.pick'), true); return; }
    A.commit(cur.write(setElements(cur.display, guids, setting)), { label: A.t('model.vd.title'), verb: A.t('model.verb.changed') });
    if (elevState()) window.bimcraftElevEdit.draw();
    say(A.t(setting === null ? 'model.vd.done.normal' : setting.halftone ? 'model.vd.done.halftone' : 'model.vd.done.seethrough', { n: guids.length }));
    refreshProps();
  }
  /** Properties: the element's display in the view shown, "This view". → a node, or null when no view takes a setting. */
  function propsBlock(guid, cls) {
    if (!guid || !A.S.on) return null;
    let cur = null;
    try { cur = current(); } catch (e) { console.error(e); }
    if (!cur) return null;
    const category = String(cls || '').replace(/StandardCase$|ElementedCase$/, '');
    const s0 = displayOf(cur.display, guid, category), own = Object.prototype.hasOwnProperty.call(cur.display.byElement, guid);
    const sel = el('select', { className: 'select-cc', 'data-vd-sel': '', 'aria-label': A.t('model.vd.thisview') },
      ...[['normal', 'model.vd.normal'], ['halftone', 'model.vd.halftone'], ['seethrough', 'model.vd.seethrough']].map(([v, k]) => el('option', { value: v }, A.t(k))));
    sel.value = s0 ? (s0.halftone ? 'halftone' : 'seethrough') : 'normal';
    const num = el('input', { type: 'number', min: 0, max: 100, step: 5, className: 'bc-input bc-num', 'data-vd-propstrength': '', 'aria-label': A.t('model.vd.strength'), value: String(s0?.seeThrough || 50) });
    num.hidden = sel.value !== 'seethrough';
    const put = () => apply(sel.value === 'normal' ? null : sel.value === 'halftone' ? { halftone: true, seeThrough: 0 } : { halftone: false, seeThrough: Math.max(0, Math.min(100, Number(num.value) || 0)) }, [guid]);
    sel.addEventListener('change', () => { num.hidden = sel.value !== 'seethrough'; put(); });
    num.addEventListener('change', put);
    return el('div', { className: 'bc-vd-prop', 'data-vd-prop': '', 'data-vd-guid': guid, 'data-vd-cls': category },
      el('label', {}, A.t('model.vd.thisview') + ' ', sel), ' ', num, s0 && !own ? el('p', { className: 'bc-muted' }, A.t('model.vd.fromcat')) : null);
  }
  function refreshProps() {
    const n = document.querySelector('[data-vd-prop]');
    if (!n) return;
    const next = propsBlock(n.dataset.vdGuid, n.dataset.vdCls);
    if (next) n.replaceWith(next); else n.hidden = true;
  }
  /** The element under a point of a section or elevation view: a cut shape, else a door or window, else the nearest line, else a wall. */
  function guidAt(R, p) {
    const inside = (loop) => {
      const q = Array.isArray(loop[0]) ? loop : Array.from({ length: loop.length >> 1 }, (_, i) => [loop[2 * i], loop[2 * i + 1]]);
      let hit = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < q[i][0] + ((p[1] - q[i][1]) / (q[j][1] - q[i][1])) * (q[j][0] - q[i][0])) hit = !hit;
      return hit;
    };
    const cut = (R.view?.cuts || []).find((c) => (c.loops || []).some(inside));
    if (cut) { const g = guidOfKey(cut.key); if (g) return g; }
    const within = (x) => p[0] >= x.x0 && p[0] <= x.x1 && p[1] >= x.y0 && p[1] <= x.y1;
    const op = (R.items?.openings || []).find(within);
    if (op) return op.guid;
    let best = (R.vb?.[2] || 10000) / 120, key = null;
    for (const l of R.view?.lines || []) {
      const dx = l[2] - l[0], dy = l[3] - l[1], n = dx * dx + dy * dy, f = n ? Math.max(0, Math.min(1, ((p[0] - l[0]) * dx + (p[1] - l[1]) * dy) / n)) : 0;
      const d = Math.hypot(p[0] - l[0] - f * dx, p[1] - l[1] - f * dy);
      if (d < best) { best = d; key = l[4]; }
    }
    return (key !== null && key !== undefined ? guidOfKey(key) : '') || (R.items?.walls || []).find(within)?.guid || '';
  }
  const keyOfGuid = (g) => { try { const id = writer().byGuid(g); return id ? (A.host.model().keyBase || 0) + id : null; } catch (e) { return null; } };
  function closeMenu() { document.querySelector('[data-vd-menu]')?.remove(); }
  const focusView = () => document.querySelector('[data-ev-dialog] .bc-ev-stage')?.focus({ preventScroll: true });   // the focus goes back to the drawing, not the page
  /** A plug-in of the section / elevation view: right-click → Display in this view for what is under the pointer. */
  function plugElev(EV) {
    let K = null;
    K = EV.plug({
      // the view's own Escape runs first: take it while the menu is open, or the view would close with it
      escape: () => { if (!document.querySelector('[data-vd-menu]')) return false; closeMenu(); focusView(); return true; },
      context: (p, e) => {
        const R = K.R;
        if (!/^(elevation|section|callout):/.test(R.key || '') || !current()) return false;
        const guid = guidAt(R, p), key = guid ? keyOfGuid(guid) : null;
        if (!guid) return false;
        closeMenu();
        if (key !== null) A.host.select([key]);
        const menu = el('div', { className: 'bc-sh-menu', 'data-vd-menu': '', role: 'menu', 'aria-label': A.t('model.vd.title') },
          ...['halftone', 'seethrough', 'normal'].map((k) => el('button', { type: 'button', role: 'menuitem', className: 'btn-line btn-sm-cc', 'data-vd-pick': k, onClick: () => { closeMenu(); focusView(); run(k, [guid]); } }, A.t('input.cmd.display.' + k))));
        menu.style.left = Math.min(e.clientX, window.innerWidth - 240) + 'px';
        menu.style.top = Math.min(e.clientY, window.innerHeight - 140) + 'px';
        R.dlg.append(menu);
        menu.querySelector('button').focus();
        return true;
      },
    });
    window.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('[data-vd-menu]')) closeMenu(); }, true);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('[data-vd-menu]')) { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, true);
  }
  function askStrength(only = null) {
    const d = el('dialog', { className: 'bc-dialog', 'data-vd-dialog': '' });
    const n = el('input', { type: 'number', min: 0, max: 100, step: 5, value: '50', className: 'bc-input bc-num', 'data-vd-strength': '', 'aria-label': A.t('model.vd.strength') });
    const ok = el('button', { type: 'button', className: 'btn-cc', 'data-vd-ok': '' }, A.t('model.pv.ok'));
    const no = el('button', { type: 'button', className: 'btn-line', 'data-vd-cancel': '' }, A.t('model.gp.cancel'));
    ok.addEventListener('click', () => { const v = Math.max(0, Math.min(100, Number(n.value) || 0)); d.close(); d.remove(); apply({ halftone: false, seeThrough: v }, only); });
    no.addEventListener('click', () => { d.close(); d.remove(); });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    d.append(el('h3', {}, A.t('model.vd.seethrough')), el('label', {}, A.t('model.vd.strength') + ' ', n), el('p', { className: 'bc-muted' }, A.t('model.vd.strength.note')), el('p', {}, ok, no));
    document.body.append(d); d.showModal(); n.focus(); n.select();
  }
  A = modelUi.extend({ tools: [], refresh: () => { if (A) refreshProps(); } });
  const run = (what, only = null) => { if (what === 'halftone') apply({ halftone: true, seeThrough: 0 }, only); else if (what === 'seethrough') askStrength(only); else apply(null, only); };
  const bar = el('span', { className: 'visually-hidden', 'data-vd-bar': '' }, ...['halftone', 'seethrough', 'normal'].map((k) => {
    const b = el('button', { type: 'button', tabIndex: -1, 'data-vd': k }, A.t('input.cmd.display.' + k));
    b.addEventListener('click', () => run(k));
    return b;
  }));
  A.root.append(bar);
  if (typeof window !== 'undefined') window.bimcraftViewDisplay = {
    run, propsBlock, refreshProps, plugElev,
    /** The ids for the right-click menu: on a picked element in a plan or ceiling plan (not in the 3D view). */
    rclick(key, where) { return where === 'plan' && key !== null && key !== undefined && !A.S.callout && ['plan', 'rcp'].includes(A.S.kind) ? ['display.halftone', 'display.seethrough', 'display.normal'] : []; },
    state: () => ({ kind: A.S.kind, callout: A.S.callout, level: A.level()?.guid || null }),
    count: () => { const c = current(); return c ? countElements(c.display) : 0; },
  };
  return {};
}
