/* SPDX-License-Identifier: Apache-2.0 */
/**
 * guides-ui.js: the Guide line tool on BimCraft's plan (MW.331), through model-ui.js extend(). Maths: guides.js; the file: guides-model.js.
 *   Tool [data-mtool="guide"] (Annotate menu, command draft.guide, typed GUIDE) with its row [data-mopts="guide"]:
 *     Way [data-gd-way]  two | level | upright | angle | parallel | remove
 *       two       click two points: the endless line through them
 *       level     click a point: a horizontal guide through it          upright   a vertical one
 *       angle     type the angle [data-gd-angle] (degrees from the plan's X), click a point
 *       parallel  click a wall or a guide, type the distance [data-gd-dist]: a guide that far from the wall's face (from a guide: from the line) on the side
 *                 you click; click again for the next one the same distance further out. Esc starts over.
 *       bisector  (MW.606) click two lines (a wall, a grid line or a guide): the guide through their crossing that halves the angle, on the side of the second
 *                 click; two parallel lines give the middle line
 *       circle    (MW.606) click the centre, then click the rim or type the radius [data-gd-radius] and press Enter: a circle guide (plan only; the Wall tool snaps to
 *                 its rim, centre and crossings). Edit: the square moves it, the circle on the rim sets the radius.
 *       arc       (MW.1092) click the start, a point the arc passes through, then the end: an arc guide (plan only; the Wall tool snaps to its start, middle, end, center, rim
 *                 and where it crosses a line or a circle). Edit: round grips on the start, middle and end reshape it, the square moves it.
 *       remove    click a guide to delete it
 *     Scope [data-gd-scope]  level (this level, the default) | model (shows on every level, at the same X and Y)
 *     Snap to guides [data-gd-snap] · Show guides [data-gd-show] · Hide in this view [data-gd-hide] (the guides of this level only; the file keeps it) · Delete guides on this level [data-gd-dellevel] · Delete all guides [data-gd-delall] (each asks, with the count)
 *   Guides are drawn on the screen only (the plan's overlay): never in the plan's scene, so print, PDF, DXF, sheets and every export leave them out.
 * Test hook: window.bimcraftGuides = { state, list }.
 */
import { readGuideSet, saveGuidesOp } from './guides-model.js';
import * as G from './guides.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';
import { askFirst } from './delete-guard-ui.js';
import { el } from './ui-util.js';

const TOOLS = ['guide'];
const WAYS = ['two', 'level', 'upright', 'angle', 'parallel', 'bisector', 'circle', 'arc', 'edit', 'remove'];
const SPAN = 5e5;   // mm each way for what is drawn: endless as far as the screen goes

export function mountGuides(modelUi) {
  let A = null;
  const R = { list: [], style: { ...G.DEFAULT_STYLE }, sel: null, drag: null, way: 'two', scope: 'level', angle: 45, dist: 1200, snap: true, show: true, hidden: [], radius: null, b1: null, pend: null, apts: [], ref: null, last: null, side: 1, at: null };
  const t = (k, v) => A.t('guides.' + k, v);
  const L = (mm) => fmtLen(mm, A.units());
  const say = (k, v, err = false) => A.host.status(t(k, v), err);
  const level = () => A.S.data?.levels.find((l) => l.id === A.S.level) || null;
  const tool = () => A.S.tool;
  const writer = () => { const e = A.ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const here = () => R.list.filter((g) => G.shown(g, level()?.guid));
  const hideKey = () => 'level:' + (level()?.guid || '');
  const visible = () => R.show && !R.hidden.includes(hideKey());   // the global switch wins; then this view's own

  function read() { try { const w = writer(), s = w ? readGuideSet(w) : null; R.list = s ? s.guides : []; R.style = s ? s.style : { ...G.DEFAULT_STYLE }; R.hidden = s ? s.hidden : []; } catch (e) { console.error(e); R.list = []; } if (R.sel && !R.list.some((g) => g.id === R.sel)) R.sel = null; }
  /** list → the file (one undo step); style left out: the file's own stays. */
  function save(list, label, verb, style, hidden) {
    A.commit(saveGuidesOp(list, style, hidden), { label: t(label), verb: A.t('model.verb.' + verb), select: A.selectedKeys?.() || [] });
  }
  const add = (g) => {
    const lv = level();
    if (!g || !lv) return false;
    const one = { id: G.newId(), scope: R.scope, level: R.scope === 'level' ? lv.guid : '', p: g.p, d: g.d };
    save([...R.list, one], 'tool', 'drew');
    R.last = one;
    return true;
  };
  const point = (p, e) => A.snapAt(p, e || {}).p;
  const addCircle = (c, r) => {
    const lv = level();
    if (!lv || !(r > 0) || !Number.isFinite(r)) return false;
    const one = { id: G.newId(), scope: R.scope, level: R.scope === 'level' ? lv.guid : '', c: [c[0], c[1]], r };
    save([...R.list, one], 'tool', 'drew');
    R.last = null; R.pend = null; R.sel = one.id;
    return true;
  };
  const addArc = (a) => {
    const lv = level();
    if (!lv || !a) return false;
    const one = { id: G.newId(), scope: R.scope, level: R.scope === 'level' ? lv.guid : '', arc: { c: a.c, r: a.r, a0: a.a0, a1: a.a1 } };
    save([...R.list, one], 'tool', 'drew');
    R.last = null; R.pend = null; R.apts = []; R.sel = one.id;
    return true;
  };
  const sameG = (a, b) => (G.isArc(a) ? G.isArc(b) && a.arc.c[0] === b.arc.c[0] && a.arc.c[1] === b.arc.c[1] && a.arc.r === b.arc.r && a.arc.a0 === b.arc.a0 && a.arc.a1 === b.arc.a1 : G.isArc(b) ? false : G.isCircle(a) ? G.isCircle(b) && a.c[0] === b.c[0] && a.c[1] === b.c[1] && a.r === b.r : !G.isCircle(b) && a.p[0] === b.p[0] && a.p[1] === b.p[1] && a.d[0] === b.d[0] && a.d[1] === b.d[1]);
  let inCtx = false;
  const gridHere = () => { if (inCtx) return []; inCtx = true; try { return A.snapCtx().lines || []; } catch (e) { return []; } finally { inCtx = false; } };

  /** The wall (its center line or a face) or the guide a click is on: a line for Parallel. */
  function refAt(p) {
    const tol = A.pv().pxToMm(8);
    const gd = G.nearest(p, here().filter((g) => G.isLine(g)), level()?.guid, tol);
    let best = gd ? { line: { p: gd.guide.p, d: gd.guide.d, id: gd.guide.id }, d: gd.d } : null;
    for (const w of [...A.wallsHere(), ...gridHere().map((l) => ({ a: l.a, b: l.b, t: 0 }))]) {
      const Lw = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      if (!Lw) continue;
      const u = [(w.b[0] - w.a[0]) / Lw, (w.b[1] - w.a[1]) / Lw];
      const s = Math.max(0, Math.min(Lw, (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1]));
      const d = Math.hypot(p[0] - w.a[0] - u[0] * s, p[1] - w.a[1] - u[1] * s) - w.t / 2;   // from the face
      if (d <= tol && (!best || d < best.d)) best = { line: { a: w.a, b: w.b, t: w.t }, d };
    }
    return best ? best.line : null;
  }

  function click(p, e) {
    if (!level()) return;
    { const f = document.activeElement; if (f && f !== document.body && f.closest?.('[data-mopts]')) f.blur(); }
    const way = R.way;
    if (way === 'remove') {
      const hit = G.nearest(p, here(), level().guid, A.pv().pxToMm(8));
      if (!hit) { say('err.nohit', null, true); return; }
      save(R.list.filter((g) => g.id !== hit.guide.id), 'tool', 'deleted');
      say('removed');
      return;
    }
    if (way === 'bisector') {
      const ref = refAt(p);
      if (!ref) { say('err.noref', null, true); return; }
      if (!R.b1) { R.b1 = ref; hintNow(); return; }
      const g = G.bisector(R.b1, ref, p);
      if (!g) { say('err.sameline', null, true); return; }
      R.b1 = null; add(g); hintNow();
      return;
    }
    if (way === 'circle') {
      const q = point(p, e);
      if (!R.pend) { R.pend = q; hintNow(); return; }
      const r = Math.hypot(q[0] - R.pend[0], q[1] - R.pend[1]);
      if (r < 1) { say('err.same', null, true); return; }
      addCircle(R.pend, r); hintNow();
      return;
    }
    if (way === 'arc') {
      const q = point(p, e);
      if (R.apts.length && Math.hypot(q[0] - R.apts[R.apts.length - 1][0], q[1] - R.apts[R.apts.length - 1][1]) < 1) { say('err.same', null, true); return; }
      if (R.apts.length < 2) { R.apts.push(q); hintNow(); return; }
      const a = G.arcThrough(R.apts[0], R.apts[1], q);
      if (!a) { say('err.online', null, true); return; }   // the third click is asked again
      addArc(a); hintNow();
      return;
    }
    if (way === 'two') {
      const q = point(p, e);
      if (!R.pend) { R.pend = q; hintNow(); return; }
      if (Math.hypot(q[0] - R.pend[0], q[1] - R.pend[1]) < 1) { say('err.same', null, true); return; }
      const g = G.twoPoints(R.pend, q); R.pend = null; add(g); hintNow();
      return;
    }
    if (way === 'level') { add(G.level(point(p, e))); return; }
    if (way === 'upright') { add(G.upright(point(p, e))); return; }
    if (way === 'angle') { if (!Number.isFinite(R.angle)) { say('err.angle', null, true); return; } add(G.atAngle(point(p, e), R.angle)); return; }
    if (way === 'parallel') {
      if (!Number.isFinite(R.dist) || R.dist < 0) { say('err.dist', null, true); return; }
      let g;
      if (!R.ref) {
        const ref = refAt(p);
        if (!ref) { say('err.noref', null, true); return; }
        R.ref = ref; R.side = G.side(refDir(ref), p) || 1;
        g = G.parallel(ref, R.dist, R.side);
      } else g = G.parallel(R.last ? { p: R.last.p, d: R.last.d } : refDir(R.ref), R.dist, R.side);   // click again: the next one, the same distance further out
      if (!g) { say('err.noref', null, true); return; }
      add(g);
      hintNow();
    }
  }
  /** The guide as it will be with the drag so far: the point grip carries it, the turn grip turns it, the line itself slides it across. */
  function dragged(d, g) {
    if (G.isArc(g)) {
      if (['start', 'mid', 'end'].includes(d.kind)) { const a = G.arcBy(g, d.kind, d.now); return a ? { ...g, arc: { c: a.c, r: a.r, a0: a.a0, a1: a.a1 } } : g; }
      if (d.kind === 'at') return G.moved(g, d.now[0] - g.arc.c[0], d.now[1] - g.arc.c[1]);
      return G.moved(g, d.now[0] - d.from[0], d.now[1] - d.from[1]);
    }
    if (G.isCircle(g)) {
      if (d.kind === 'turn') return G.radiusTo(g, d.now);
      if (d.kind === 'at') return { ...g, c: [d.now[0], d.now[1]] };
      return G.moved(g, d.now[0] - d.from[0], d.now[1] - d.from[1]);
    }
    if (d.kind === 'turn') return G.turnedTo(g, d.now, d.deg);
    if (d.kind === 'at') return { ...g, p: [d.now[0], d.now[1]] };
    const n = [-g.d[1], g.d[0]], k = (d.now[0] - d.from[0]) * n[0] + (d.now[1] - d.from[1]) * n[1];
    return { ...g, p: [g.p[0] + n[0] * k, g.p[1] + n[1] * k] };
  }
  const editing = () => TOOLS.includes(tool()) && R.way === 'edit';
  function toolDown(p) {
    if (!editing() || !level()) return false;
    const tol = A.pv().pxToMm(9), cur = R.sel ? R.list.find((g) => g.id === R.sel) : null;
    if (cur && G.isArc(cur) && G.shown(cur, level().guid)) {
      const e3 = G.arcPoints(cur);
      for (const k of ['start', 'mid', 'end']) if (Math.hypot(p[0] - e3[k][0], p[1] - e3[k][1]) <= tol) { R.drag = { id: cur.id, kind: k, from: p, now: null, g0: cur }; return true; }
      if (Math.hypot(p[0] - cur.arc.c[0], p[1] - cur.arc.c[1]) <= tol) { R.drag = { id: cur.id, kind: 'at', from: p, now: null, g0: cur }; return true; }
    } else if (cur && G.shown(cur, level().guid)) {
      const gr = G.gripsOf(cur, A.pv().pxToMm(60));
      if (Math.hypot(p[0] - gr.at[0], p[1] - gr.at[1]) <= tol) { R.drag = { id: cur.id, kind: 'at', from: p, now: null, g0: cur }; return true; }
      if (Math.hypot(p[0] - gr.turn[0], p[1] - gr.turn[1]) <= tol) { R.drag = { id: cur.id, kind: 'turn', from: p, now: null, g0: cur }; return true; }
    }
    const hit = G.nearest(p, here(), level().guid, A.pv().pxToMm(8));
    R.sel = hit ? hit.guide.id : null;
    R.drag = hit ? { id: hit.guide.id, kind: 'slide', from: p, now: null, g0: hit.guide } : { id: null, kind: 'none', from: p, now: null };
    sync(); A.drawOverlay();
    return true;
  }
  function drag(p, e) {
    const d = R.drag;
    if (!d || d.kind === 'none') return;
    if (d.kind === 'slide') d.now = p;
    else if (d.kind === 'turn') { d.now = point(p, e); d.deg = e?.shiftKey ? 0 : 15; }   // 15 degrees steps close to a multiple; Shift turns freely
    else d.now = point(p, e);
  }
  function up(p, e, st) {
    const d = R.drag; R.drag = null;
    if (!d || !d.now || !d.id || st?.cancel || !(st?.moved > 4)) { A.drawOverlay(); return; }
    const g = R.list.find((x) => x.id === d.id);
    if (!g) return;
    const n = dragged(d, g);
    if (sameG(n, g)) { A.drawOverlay(); return; }
    save(R.list.map((x) => (x.id === g.id ? n : x)), 'tool', d.kind === 'turn' && !G.isCircle(g) && !G.isArc(g) ? 'rotated' : 'moved');
    say(G.isArc(g) ? (['start', 'mid', 'end'].includes(d.kind) ? 'arcset' : 'movedmsg') : d.kind === 'turn' ? (G.isCircle(g) ? 'radiusset' : 'turned') : 'movedmsg');
  }
  function key(e) {
    if (!editing() || !R.sel || !['Delete', 'Backspace'].includes(e.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '')) return false;
    const id = R.sel; R.sel = null;
    save(R.list.filter((g) => g.id !== id), 'tool', 'deleted');
    say('removed');
    return true;
  }
  const refDir = (ref) => (ref.p ? { p: ref.p, d: ref.d } : { p: ref.a, d: G.through(ref.a, [ref.b[0] - ref.a[0], ref.b[1] - ref.a[1]]).d });

  async function deleteCount(which) {
    const lv = level()?.guid, list = which === 'level' ? R.list.filter((g) => g.scope === 'level' && g.level === lv) : R.list;
    if (!list.length) { say('err.none', null, true); return; }
    const ok = await askFirst({ title: t(which === 'level' ? 'ask.level.title' : 'ask.all.title'), lines: [t('ask.lead', { n: list.length })], yes: t('ask.yes') });
    if (!ok) return;
    const gone = new Set(list.map((g) => g.id));
    save(R.list.filter((g) => !gone.has(g.id)), 'tool', 'deleted');
    say('deleted', { n: list.length });
  }

  // ---- the plan side
  function hintKey() {
    if (R.way === 'two') return R.pend ? 'hint.two2' : 'hint.two';
    if (R.way === 'parallel') return R.ref ? 'hint.parallel2' : 'hint.parallel';
    if (R.way === 'bisector') return R.b1 ? 'hint.bisector2' : 'hint.bisector';
    if (R.way === 'circle') return R.pend ? 'hint.circle2' : 'hint.circle';
    if (R.way === 'arc') return R.apts.length > 1 ? 'hint.arc3' : R.apts.length ? 'hint.arc2' : 'hint.arc';
    return 'hint.' + R.way;
  }
  function hintNow() { const h = A.root.querySelector('[data-model-hint]'); if (h && TOOLS.includes(tool())) h.textContent = t(hintKey()); }
  function overlay(o) {
    const lv = level()?.guid;
    if (!lv) return;
    if (visible()) {
      const segs = (o.guideSegs ||= []), dash = G.DASH[R.style.dash] || [];
      for (const g of here()) {
        if (G.isArc(g)) {
          const d = R.drag && R.drag.id === g.id && R.drag.now ? dragged(R.drag, g) : g, on = TOOLS.includes(tool()) && R.way === 'edit' && R.sel === g.id, pl = G.arcPolyline(d);
          for (let i = 0; i < pl.length - 1; i++) segs.push({ s: [pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1]], color: on ? null : R.style.color, dash, w: on ? 2 : 1 });
          if (on) { const e3 = G.arcPoints(d); (o.grips ||= []).push({ p: d.arc.c, kind: 'end' }, { p: e3.start, kind: 'mid' }, { p: e3.mid, kind: 'mid' }, { p: e3.end, kind: 'mid' }); }
          continue;
        }
        if (G.isCircle(g)) {
          const d = R.drag && R.drag.id === g.id && R.drag.now ? dragged(R.drag, g) : g, on = TOOLS.includes(tool()) && R.way === 'edit' && R.sel === g.id, pl = G.circlePolyline(d, 180);
          for (let i = 0; i < 180; i++) segs.push({ s: [pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1]], color: on ? null : R.style.color, dash, w: on ? 2 : 1 });
          if (on) { const gr = G.gripsOf(d, 0); (o.grips ||= []).push({ p: gr.at, kind: 'end' }, { p: gr.turn, kind: 'mid' }); }
          continue;
        }
        const d = R.drag && R.drag.id === g.id && R.drag.now ? dragged(R.drag, g) : g, on = TOOLS.includes(tool()) && R.way === 'edit' && R.sel === g.id;
        segs.push({ s: [d.p[0] - d.d[0] * SPAN, d.p[1] - d.d[1] * SPAN, d.p[0] + d.d[0] * SPAN, d.p[1] + d.d[1] * SPAN], color: on ? null : R.style.color, dash, w: on ? 2 : 1 });
        if (on) { const gr = G.gripsOf(d, A.pv().pxToMm(60)); (o.grips ||= []).push({ p: gr.at, kind: 'end' }, { p: gr.turn, kind: 'mid' }); }
      }
    }
    if (!TOOLS.includes(tool()) || !R.at) return;
    const p = R.at;
    if (R.way === 'arc' && R.apts.length) {
      for (const q of R.apts) o.points.push(q);
      const a = R.apts.length > 1 ? G.arcThrough(R.apts[0], R.apts[1], p) : null;
      if (a) { const pl = G.arcPolyline(a); for (let i = 0; i < pl.length - 1; i++) o.dashed.push([pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1]]); o.hud = { p, text: L(a.r) }; }
      else { const b = R.apts[R.apts.length - 1]; o.dashed.push([b[0], b[1], p[0], p[1]]); o.hud = { p, text: L(Math.hypot(p[0] - b[0], p[1] - b[1])) }; }
      return;
    }
    if (R.way === 'circle' && R.pend) {
      const r = Number.isFinite(R.radius) && R.radius > 0 && radiusF.dataset.typed === '1' ? R.radius : Math.hypot(p[0] - R.pend[0], p[1] - R.pend[1]), pl = G.circlePolyline({ c: R.pend, r: Math.max(r, 1) }, 120);
      o.points.push(R.pend);
      for (let i = 0; i < 120; i++) o.dashed.push([pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1]]);
      o.hud = { p, text: L(r) };
      return;
    }
    if (R.way === 'bisector' && R.b1) { const ref = refAt(p), g = ref ? G.bisector(R.b1, ref, p) : null; if (g) o.dashed.push([g.p[0] - g.d[0] * SPAN, g.p[1] - g.d[1] * SPAN, g.p[0] + g.d[0] * SPAN, g.p[1] + g.d[1] * SPAN]); return; }
    if (R.way === 'two' && R.pend) { o.points.push(R.pend); const g = G.twoPoints(R.pend, p); if (g) o.dashed.push([g.p[0] - g.d[0] * SPAN, g.p[1] - g.d[1] * SPAN, g.p[0] + g.d[0] * SPAN, g.p[1] + g.d[1] * SPAN]); o.hud = { p, text: L(Math.hypot(p[0] - R.pend[0], p[1] - R.pend[1])) }; return; }
    let g = null;
    if (R.way === 'level') g = G.level(p); else if (R.way === 'upright') g = G.upright(p); else if (R.way === 'angle' && Number.isFinite(R.angle)) g = G.atAngle(p, R.angle);
    else if (R.way === 'parallel' && Number.isFinite(R.dist)) {
      const ref = R.ref || refAt(p);
      if (ref) { const base = R.ref && R.last ? { p: R.last.p, d: R.last.d } : ref; g = G.parallel(base, R.dist, (R.ref ? R.side : G.side(refDir(ref), p)) || 1); if (g) o.hud = { p, text: L(R.dist) }; }
    }
    if (g) o.dashed.push([g.p[0] - g.d[0] * SPAN, g.p[1] - g.d[1] * SPAN, g.p[0] + g.d[0] * SPAN, g.p[1] + g.d[1] * SPAN]);
    if (R.way === 'remove') { const hit = G.nearest(p, here(), lv, A.pv().pxToMm(8)); if (hit) o.hud = { p, text: t('hover.remove') }; }
  }

  A = modelUi.extend({
    tools: TOOLS,
    hint: () => 'guides.' + hintKey(),
    move(p, e) { R.at = ['two', 'level', 'upright', 'angle', 'circle', 'arc'].includes(R.way) ? point(p, e) : p; },
    click,
    toolDown, drag, up, key,
    snapCtx(ctx) {
      if (inCtx || !(R.snap && visible())) return;
      const list = R.drag?.id ? R.list.filter((g) => g.id !== R.drag.id) : R.list, lv = level()?.guid;
      ctx.guideLines = G.snapLines(list, lv);
      const rings = list.filter((g) => G.isCircle(g) && G.shown(g, lv)), arcs = list.filter((g) => G.isArc(g) && G.shown(g, lv)).map((g) => g.arc);
      if (!rings.length && !arcs.length) return;
      // exact points: a circle's centre, and where it crosses a straight guide, a wall (centre line and faces), a grid line or another circle
      const pts = (ctx.points ||= []), lines = list.filter((g) => G.isLine(g) && G.shown(g, lv)).map((g) => ({ p: g.p, d: g.d, inf: true }));
      for (const w of A.wallsHere()) { const Lw = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!Lw) continue; const u = [(w.b[0] - w.a[0]) / Lw, (w.b[1] - w.a[1]) / Lw]; for (const off of w.t > 0 ? [0, w.t / 2, -w.t / 2] : [0]) lines.push({ p: [w.a[0] - u[1] * off, w.a[1] + u[0] * off], d: u, len: Lw }); }
      for (const l of gridHere()) { const Lg = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]); if (Lg) lines.push({ p: l.a, d: [(l.b[0] - l.a[0]) / Lg, (l.b[1] - l.a[1]) / Lg], len: Lg }); }
      rings.forEach((c, i) => {
        pts.push([c.c[0], c.c[1]]);
        for (const l of lines) for (const q of G.crossCircle(c, l)) { const s = (q[0] - l.p[0]) * l.d[0] + (q[1] - l.p[1]) * l.d[1]; if (l.inf || (s >= -1e-6 && s <= l.len + 1e-6)) pts.push(q); }
        for (const c2 of rings.slice(i + 1)) pts.push(...G.crossCircle(c, c2));
      });
      arcs.forEach((a, i) => {   // MW.1092: an arc's center, start, middle and end, and where it crosses a line, a circle or another arc (inside the sweep only)
        const e3 = G.arcPoints(a);
        pts.push([a.c[0], a.c[1]], e3.start, e3.mid, e3.end);
        for (const l of lines) for (const q of G.crossArc(a, l)) { const s = (q[0] - l.p[0]) * l.d[0] + (q[1] - l.p[1]) * l.d[1]; if (l.inf || (s >= -1e-6 && s <= l.len + 1e-6)) pts.push(q); }
        for (const c of rings) pts.push(...G.crossArc(a, c));
        for (const a2 of arcs.slice(i + 1)) pts.push(...G.crossArc(a, a2));
      });
    },
    escape() { if (!TOOLS.includes(tool()) || !(R.pend || R.ref || R.b1 || R.apts.length)) return false; R.apts = []; R.pend = null; R.b1 = null; R.ref = null; R.last = null; hintNow(); return true; },
    toolChanged(name) { R.apts = []; R.pend = null; R.b1 = null; R.ref = null; R.last = null; R.at = null; R.drag = null; if (!TOOLS.includes(name)) R.sel = null; if (TOOLS.includes(name)) hintNow(); },
    refresh() { read(); if (R.last && !R.list.some((g) => g.id === R.last.id)) R.last = null; sync(); try { window.dispatchEvent(new CustomEvent('bimcraft-guides')); } catch (e) { /* none */ } },
    overlay,
  });

  // ---- the options row
  const bar = document.querySelector('[data-mopts="wall"]')?.parentElement;
  const field = (label, control) => el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), control);
  const sel = (attr, label, options, onSet) => {
    const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }, ...options.map(([v, l]) => el('option', { value: v }, l)));
    s.addEventListener('change', () => { onSet(s.value); R.pend = null; R.apts = []; R.b1 = null; R.ref = null; R.last = null; hintNow(); sync(); A.drawOverlay(); });
    return s;
  };
  const wayLabels = () => WAYS.map((w) => [w, t('way.' + w)]);
  const way = sel('data-gd-way', t('f.way'), wayLabels(), (v) => { R.way = v; });
  const scope = sel('data-gd-scope', t('f.scope'), [['level', t('scope.level')], ['model', t('scope.model')]], (v) => { R.scope = v; });
  const angle = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, 'data-gd-angle': '', 'aria-label': t('f.angle'), value: String(R.angle) });
  angle.addEventListener('change', () => { const v = Number(String(angle.value).replace(',', '.').replace(/[^\d.+-]/g, '')); if (Number.isFinite(v)) R.angle = v; else say('err.angle', null, true); angle.value = String(R.angle); A.drawOverlay(); });
  const dist = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, 'data-gd-dist': '', 'aria-label': t('f.dist') });
  dist.addEventListener('change', () => { const v = parseLen(dist.value, A.units()); if (Number.isFinite(v) && v >= 0) R.dist = v; else say('err.dist', null, true); dist.value = L(R.dist); A.drawOverlay(); });
  const radiusF = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, 'data-gd-radius': '', 'aria-label': t('f.radius') });
  radiusF.addEventListener('input', () => { radiusF.dataset.typed = '1'; });
  radiusF.addEventListener('change', () => {
    const v = parseLen(radiusF.value, A.units());
    if (!(Number.isFinite(v) && v > 0)) { say('err.radius', null, true); radiusF.dataset.typed = ''; return; }
    R.radius = v; radiusF.value = L(v);
    if (R.way === 'circle' && R.pend) { addCircle(R.pend, v); radiusF.dataset.typed = ''; hintNow(); }
    A.drawOverlay();
  });
  const check = (attr, label, key) => { const c = el('input', { type: 'checkbox', className: 'bc-check', [attr]: '' }); c.checked = R[key]; c.addEventListener('change', () => { R[key] = c.checked; A.drawOverlay(); }); return el('label', { className: 'bc-mb-field' }, c, ' ' + label); };
  const btn = (attr, label, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '' }, label);
  const delLevel = btn('data-gd-dellevel', t('del.level'), () => deleteCount('level'), 'btn-line btn-danger btn-sm-cc');
  const delAll = btn('data-gd-delall', t('del.all'), () => deleteCount('all'), 'btn-line btn-danger btn-sm-cc');
  delLevel.addEventListener('click', () => deleteCount('level')); delAll.addEventListener('click', () => deleteCount('all'));
  const colorSel = el('select', { className: 'bc-mb-select field-cc', 'data-gd-color': '', 'aria-label': t('f.color'), title: t('style.title') }, ...G.COLORS.map((c, i) => el('option', { value: c }, t('color.' + i))));
  const dashSel = el('select', { className: 'bc-mb-select field-cc', 'data-gd-dash': '', 'aria-label': t('f.dash'), title: t('style.title') }, ...Object.keys(G.DASH).map((k) => el('option', { value: k }, t('dash.' + k))));
  const setStyle = () => { const st = G.cleanStyle({ color: colorSel.value, dash: dashSel.value }); if (JSON.stringify(st) === JSON.stringify(R.style)) return; try { save(R.list, 'tool', 'changed', st); } catch (err) { console.error(err); } };
  colorSel.addEventListener('change', setStyle); dashSel.addEventListener('change', setStyle);
  const angleF = field(t('f.angle'), angle), distF = field(t('f.dist'), dist), radiusL = field(t('f.radius'), radiusF);
  const hideC = el('input', { type: 'checkbox', className: 'bc-check', 'data-gd-hide': '', title: t('hide.title') });
  hideC.addEventListener('change', () => {
    const k = hideKey(), now = R.hidden.filter((x) => x !== k).concat(hideC.checked ? [k] : []);
    try { save(R.list, 'tool', 'changed', undefined, now); } catch (err) { console.error(err); }
    say(hideC.checked ? 'hidden' : 'unhidden');
  });
  const hideL = el('label', { className: 'bc-mb-field', title: t('hide.title') }, hideC, ' ' + t('hide'));
  const row = el('div', { className: 'bc-modelbar-row', 'data-mopts': 'guide', hidden: true }, field(t('f.way'), way), angleF, distF, radiusL, field(t('f.scope'), scope), field(t('f.color'), colorSel), field(t('f.dash'), dashSel), check('data-gd-snap', t('snap'), 'snap'), check('data-gd-show', t('show'), 'show'), hideL, delLevel, delAll);
  bar?.append(row);
  function sync() {
    way.value = R.way; scope.value = R.scope; colorSel.value = R.style.color; dashSel.value = R.style.dash;
    angleF.hidden = R.way !== 'angle'; distF.hidden = R.way !== 'parallel'; radiusL.hidden = R.way !== 'circle';
    hideC.checked = R.hidden.includes(hideKey()); hideC.disabled = !level();
    if (document.activeElement !== dist) dist.value = L(R.dist);
    delLevel.disabled = !R.list.some((g) => g.scope === 'level' && g.level === level()?.guid);
    delAll.disabled = !R.list.length;
  }
  sync();
  /** What the section, elevation and work plane parts (guides-views-ui.js) use: the one list and the one way to save it. */
  const api = {
    list: () => R.list.slice(), style: () => ({ ...R.style }), show: () => R.show,
    hiddenIn: (key) => R.hidden.includes(key), hiddenList: () => R.hidden.slice(), shownIn: (key) => R.show && !R.hidden.includes(key), snapIn: (key) => R.snap && R.show && !R.hidden.includes(key),
    snap: () => R.snap && R.show,
    save: (list, label, verb, style, hidden) => save(list, label, verb, style, hidden), t, say, fmt: L, parse: (v) => parseLen(v, A.units()), setStyleControls: () => sync(),
    ask: (which) => deleteCount(which), commitStyle: (st) => save(R.list, 'tool', 'changed', st),
    colors: G.COLORS, dashes: Object.keys(G.DASH), onChange: [],
  };
  window.bimcraftGuides = { api, state: R, list: () => R.list.slice(), select: (id) => { R.sel = id; sync(); A.drawOverlay(); }, way: (w) => { R.way = w; sync(); }, setDist: (mm) => { R.dist = mm; sync(); } };
  modelUi.extend({ tools: [] });   // the new button joins the tool buttons (extend() collects them)
  return { state: R };
}
