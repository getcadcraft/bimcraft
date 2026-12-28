/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewport-activate.js: MW.1529, "Activate" a placed view on a sheet and work on the model through it (views-ui.js openSheet).
 *
 * The sheet editor steps aside (closed, not removed: its draft stays), the placed view opens as its own view does, and the live
 * view's drawing surface is laid over the placed view's rectangle at the same scale, middle, turn and crop, with the sheet drawn
 * pale behind it. It is the view's own code with a different frame: tools, snaps, Properties and undo are the view's.
 * Deactivate (the button, Esc with no tool running, a double-click beside the view) puts the view back and reopens the editor.
 *
 *   mountViewportActivate(ctx) → { start(i) }
 * ctx: A, el, t, D (the draft), sheet () (as last composed), dialogBox (), openPlaced (sheet, [i]), placedTarget (i), viewKey (),
 *      menuClose (), compose () → sheet (from the model as it is now), svg (sheet), paper () → [w, h], dirty (), save (), back (i),
 *      elevation (the frame of sections and elevations: elev-edit-ui.js).
 * window.bimcraftViewport → { active: { i, kind, key, frame } | null, deactivate () }   (for tests and other modules)
 */
import { turnPt, unturnPt, normDeg } from './plan-turn.js';

const CSS = `
.bc-vp-back { position: absolute; inset: 0; overflow: hidden; background: var(--canvas, #d9dbe0); }
.bc-vp-back > svg { position: absolute; display: block; background: #fff; opacity: .38; pointer-events: none; }
.bc-vp-on { position: absolute; z-index: 1; outline: 1px solid var(--action); outline-offset: 1px; }
.bc-vp-off { position: absolute; z-index: 3; white-space: nowrap; }
`;
const PLAN_KINDS = ['plan', 'rcp', 'callout'];

export function mountViewportActivate(ctx) {
  const { A, el, t } = ctx;
  if (typeof document !== 'undefined' && !document.getElementById('bc-vp-css')) { const st = document.createElement('style'); st.id = 'bc-vp-css'; st.textContent = CSS; document.head.append(st); }
  let on = null;
  const say = (m, e) => A.host.status(m, e);
  const part = (name) => A.root.querySelector(name);

  /** plan | side (section, elevation) | null (nothing to work on through a sheet). */
  function pathOf(v, me) {
    if (me.flat && PLAN_KINDS.includes(v.kind)) return 'plan';
    if (!me.flat && (v.kind === 'elevation' || v.kind === 'section') && me.bb) return 'side';
    return null;
  }

  function start(i) {
    const s = ctx.sheet(), v = ctx.D.views[i], me = s?.views.find((o) => o.i === i);
    ctx.menuClose();
    if (!v) return;
    const path = me && pathOf(v, me), target = ctx.placedTarget(i);
    if (!path || !target.kind) { say(t('model.vp.activate.no'), true); return; }
    const dlg = ctx.dialogBox(), layout = A.S.on ? A.S.layout : null;
    dlg.setAttribute('data-aside', '');
    dlg.close();
    // the sheet comes back with its draft, its views drawn again from the model as it is now
    const reopen = () => { dlg.showModal(); dlg.removeAttribute('data-aside'); ctx.compose(); ctx.back(i); };
    if (!ctx.openPlaced(ctx.D, [i])) { reopen(); return; }
    on = { i, path, key: target.key, layout, reopen, tries: 0 };
    waitFor(on);
  }
  /** The view opens in its own time (a tab, a level's scene): wait for it, then lay it in its frame. */
  function waitFor(job) {
    if (on !== job) return;
    if (!A.S.on || A.S.layout !== 'plan') part('[data-model-layout="plan"]')?.click();   // the whole pane: a frame in half of it is too small to draw in
    const ready = job.path === 'plan' ? A.S.on && ctx.viewKey() === job.key && A.pv()?.w > 0 && !A.S.busy : ctx.elevation.ready(job.key);
    if (ready) { requestAnimationFrame(() => requestAnimationFrame(() => begin(job))); return; }
    if (++job.tries > 120) { on = null; say(t('model.sh.open.gone'), true); job.reopen(); return; }
    setTimeout(() => waitFor(job), 50);
  }

  function begin(job) {
    if (on !== job) return;
    const wrap = part('[data-plan-wrap]');
    job.back = el('div', { className: 'bc-vp-back', 'data-vp-back': '' });
    job.off = el('button', { type: 'button', className: 'btn-plot btn-sm-cc bc-vp-off', 'data-vp-off': '', title: t('model.vp.deactivate.tip') }, t('model.vp.deactivate'));
    job.off.addEventListener('click', () => deactivate());
    job.back.addEventListener('dblclick', () => deactivate());
    if (job.path === 'plan') {
      const pv = A.pv();
      job.surface = part('[data-plan-canvas]');
      job.host = wrap;
      job.camera = { cx: pv.cx, cy: pv.cy, scale: pv.scale, turn: pv.turn, fitted: pv.fitted, userMoved: pv.userMoved };
      job.viewTurn = pv.turn;
    } else {
      const side = ctx.elevation.take(job.key);
      job.surface = side.surface; job.host = side.host; job.side = side;
    }
    job.css = job.surface.style.cssText;
    job.host.insertBefore(job.back, job.host.firstChild);
    job.host.append(job.off);
    job.surface.classList.add('bc-vp-on');
    place(job);
    job.ro = new ResizeObserver(() => { if (on === job) place(job); });
    job.ro.observe(job.host);
    job.watch = setInterval(() => {   // another view picked, Draw switched off, the 3D view alone: the frame no longer fits
      if (on !== job) return;
      const gone = job.path === 'plan' ? !A.S.on || A.S.layout === 'model' || ctx.viewKey() !== job.key : !ctx.elevation.ready(job.key);
      if (gone) deactivate();
    }, 300);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('bimcraft-before-save', keep);
    say(t('model.vp.activate.done'));
  }

  /** Where the frame goes: the placed view's box fills the free part of the pane, the sheet pale around it at the same size. */
  function place(job) {
    const s = ctx.sheet(), me = s.views.find((o) => o.i === job.i), v = ctx.D.views[job.i];
    if (!me || !v) return;
    const hr = job.host.getBoundingClientRect(), bar = part('[data-modelbar]')?.getBoundingClientRect();
    // the Draw bar floats over the pane's top left: when it is narrow the frame goes beside it, else below it (as Fit does)
    const beside = !!bar && bar.width > 0 && bar.width < hr.width * 0.7;
    const barLeft = beside ? Math.max(0, bar.right - hr.left + 12) : 0, barTop = !bar || !bar.height ? 0 : Math.max(0, (beside ? bar.top : bar.bottom) - hr.top);
    if (job.side) { job.host.style.paddingTop = (barTop + 8) + 'px'; job.host.style.paddingLeft = (barLeft || 12) + 'px'; }
    const under = job.side ? job.side.top() : hr.top + barTop;
    const top = Math.max(16, under - hr.top + 12), bottom = 48, side = 24, left = barLeft || side;
    const [x0, y0, x1, y1] = me.box, bw = x1 - x0, bh = y1 - y0, [pw, ph] = ctx.paper();
    const k = Math.max(0.05, Math.min((hr.width - left - side) / bw, (hr.height - top - bottom) / bh));   // screen px per sheet mm
    const mx = left + (hr.width - left - side) / 2, my = top + (hr.height - top - bottom) / 2;
    const st = job.surface.style;
    st.left = (mx - bw * k / 2) + 'px'; st.top = (my - bh * k / 2) + 'px'; st.width = (bw * k) + 'px'; st.height = (bh * k) + 'px';
    st.inset = 'auto'; st.left = (mx - bw * k / 2) + 'px'; st.top = (my - bh * k / 2) + 'px'; st.padding = '0'; st.margin = '0';
    // the part of the view that is drawn, turned with the placement: a turn that is not a quarter leaves corners of the box empty
    const bb = me.bb, turn = normDeg(v.turn || 0), hw = (bb.x1 - bb.x0) / 2 / me.ratio, hh = (bb.y1 - bb.y0) / 2 / me.ratio;
    st.clipPath = turn % 90 ? 'polygon(' + [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map((p) => turnPt(p, turn)).map(([x, y]) => ((bw / 2 + x) * k) + 'px ' + ((bh / 2 - y) * k) + 'px').join(',') + ')' : '';
    job.back.innerHTML = ctx.svg(s);   // generated by res-sheets.js: text in it is escaped
    const svg = job.back.firstElementChild;
    svg.style.width = (pw * k) + 'px'; svg.style.height = (ph * k) + 'px';
    svg.style.left = (mx - (x0 + bw / 2) * k) + 'px'; svg.style.top = (my - (ph - (y0 + bh / 2)) * k) + 'px';
    const w = job.off.offsetWidth || 110;
    job.off.style.left = Math.max(left, Math.min(hr.width - w - 8, mx + (pw - (x0 + bw / 2)) * k - w - 8)) + 'px';
    job.off.style.top = Math.max(top, Math.min(hr.height - 80, my - (y0 + bh / 2) * k + 8)) + 'px';
    const mid = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2];
    if (job.path === 'plan') {
      const total = normDeg(job.viewTurn + turn), page = turnPt(unturnPt(mid, job.viewTurn), total);
      job.frame = { turn: total, page, span: bw * me.ratio };
      A.pv().setFrame(job.frame);
    } else {
      job.frame = { turn, mid, span: bw * me.ratio, height: bh * me.ratio };
      ctx.elevation.frame(job.side, job.frame);
    }
  }

  function keep() { if (on && ctx.dirty()) ctx.save(); }
  function onKey(e) {
    if (!on) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { keep(); return; }
    if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (e.target?.closest?.('input, textarea, select, [role="menu"]')) return;
    // Esc keeps its own meaning while a tool runs or something is picked
    if (on.path === 'plan' ? (A.S.tool && A.S.tool !== 'select') || A.pv()?.selection.size : ctx.elevation.busy()) return;
    e.preventDefault(); e.stopPropagation();
    deactivate();
  }

  function deactivate() {
    const job = on;
    if (!job) return;
    on = null;
    clearInterval(job.watch);
    job.ro?.disconnect();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('bimcraft-before-save', keep);
    job.back?.remove(); job.off?.remove();
    if (job.surface) { job.surface.classList.remove('bc-vp-on'); job.surface.style.cssText = job.css; }
    if (job.path === 'plan') {
      const pv = A.pv();
      if (pv) {
        pv.setFrame(null);
        if (job.camera && job.camera.turn === pv.turn && job.camera.fitted) { const { turn, ...cam } = job.camera; void turn; Object.assign(pv, cam); }
        else pv.fitted = false;
        requestAnimationFrame(() => pv.resize());
      }
      if (job.layout && job.layout !== 'plan' && A.S.on) part('[data-model-layout="' + job.layout + '"]')?.click();
    } else if (job.side) ctx.elevation.release(job.side);
    job.reopen();
    say(t('model.vp.deactivate.done'));
  }

  window.bimcraftViewport = { get active() { return on ? { i: on.i, path: on.path, key: on.key, frame: on.frame || null } : null; }, deactivate };
  return { start };
}
