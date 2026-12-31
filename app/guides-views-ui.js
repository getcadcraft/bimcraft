/* SPDX-License-Identifier: Apache-2.0 */
/**
 * guides-views-ui.js: guide lines in sections, elevations and on the work plane (MW.331 finish run). The plan side is guides-ui.js, the maths guides.js, the file
 * guides-model.js. A guide is never an element and never drawn into a scene: it is shown on the screen only (the view's own SVG, the 3D overlay), so a print, a PDF,
 * a DXF and a sheet cannot carry it.
 *
 *   mountGuideViews(modelUi)   a plug-in of the elevation / section panel (elev-edit-ui.js plug)
 *       Guide line [data-ev-tool=guide] with its row [data-evgd-row]: Draw [data-evgd-way] level | upright | two | angle | edit | remove, Angle [data-evgd-angle],
 *       (MW.606) Bisector, and Circle: click the center, then the rim or type the Radius [data-evgd-radius] and press Enter; a circle guide of the view (scope view, c = [x, z]) that
 *       tools snap to (center, rim, crossings); Edit: the square moves it, the circle on the rim sets the radius.
 *       (MW.1092) Arc (three points): click the start, a point the arc passes through, then the end; an arc guide of the view (scope view, arc.c = [x, z]) drawn as a path, that tools snap to
 *       (start, middle, end, center, rim, crossings inside the sweep); Edit: round grips on the start, middle and end reshape it, the square moves it.
 *       Colour [data-evgd-color], Dash [data-evgd-dash], Delete guides in this view [data-evgd-delview]. Level and upright guides are the snap targets of the
 *       other tools in the view (a window's sill and sides, a section's wall, a dimension, a level), once Snap to guides is on (the plan's row).
 *       Own guides (scope view) are stored per view; the model guides of the plan are shown as upright lines where they cross the view's line, read only.
 *       Edit: click a guide (grips: a square at its point moves it, a circle turns it; dragging the line slides it across), Delete removes it.
 *   planeGuideKit(ctx)         the part the Work Plane Viewer uses: guides on the work plane (scope plane), drawn there and in the 3D view, snapped to by the viewer
 * Test hooks: window.bimcraftGuideViews = { state, lines(), kit }.
 */
import * as G from './guides.js';
import { saveGuidesOp } from './guides-model.js';
import { snapTargets, snapTo } from './elev-edit.js';
import { el } from './ui-util.js';
import { askFirst } from './delete-guard-ui.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
const api = () => window.bimcraftGuides?.api || null;
const dashAttr = (style, k = 1) => (G.DASH[style.dash] || []).map((v) => (v * k).toFixed(1)).join(' ');
const WAYS = ['level', 'upright', 'two', 'angle', 'bisector', 'circle', 'arc', 'edit', 'remove'];

export function mountGuideViews(modelUi) {
  const EV = typeof window !== 'undefined' ? window.bimcraftElevEdit : null;
  if (!EV?.plug) return null;
  const T = { way: 'level', angle: 45, a: null, b1: null, pend: null, radius: null, apts: [], sel: null, drag: null, at: null, row: null, snaps: [] };
  let K = null;
  const A = () => K.A, Rv = () => K.R;
  const t = (k, v) => api()?.t(k, v) ?? k;
  const kind = () => Rv().F?.kind;
  const ok = () => Rv().dlg && (kind() === 'elevation' || kind() === 'section');
  const base = () => Rv().F?.base || 0;
  /** The guides this view shows, in the panel's axes (y from the view's base) and the file's (z). */
  const everyG = () => {
    const a = api(), F = Rv().F;
    if (!a || !ok() || a.hiddenIn(Rv().key)) return [];   // MW.606: hidden in this view: nothing to draw or snap to
    return G.viewGuides(a.list(), Rv().key, F);
  };
  function lines() {
    return everyG().filter((l) => !l.circle && !l.arc).map((l) => ({ id: l.id, own: l.own, g: l.g, p: [l.p[0], l.own ? l.p[1] - base() : 0], d: l.d, z: l.own }));
  }
  /** MW.606: the circle guides of this view, centers in the panel's axes. */
  const rings = () => everyG().filter((l) => l.circle).map((l) => ({ id: l.id, own: true, circle: true, g: l.g, c: [l.c[0], l.c[1] - base()], r: l.r }));
  /** MW.1092: the arc guides of this view, centers in the panel's axes. */
  const arcs = () => everyG().filter((l) => l.arc).map((l) => ({ id: l.id, own: true, arc: true, g: l.g, c: [l.c[0], l.c[1] - base()], r: l.r, a0: l.a0, a1: l.a1 }));
  const everything = () => lines().concat(rings(), arcs());
  const tolMm = () => { const sv = Rv().dlg?.querySelector('[data-ev-svg]'), w = sv?.getBoundingClientRect().width || 800; return (Rv().vb?.[2] || 10000) / w * 8; };
  /** A panel point caught by a guide (crossing first, then on it), by the view's own targets, else to 10 mm. */
  function caught(p) {
    const a = api(), ls = lines(), rs = rings();
    if (a?.snapIn(Rv().key) && (ls.length || rs.length || arcs().length)) { const h = G.snapView(p, ls, rs, tolMm(), arcs()); if (h) return { p: h.p, kind: h.kind }; }
    const Tg = snapTargets(Rv().items);
    return { p: [snapTo(p[0], Tg.xs), snapTo(p[1], Tg.ys)], kind: 'free' };
  }
  const toFile = (p) => [p[0], p[1] + base()];
  const say = (k, v) => K.hintText(t(k, v));
  const add = (g) => {
    const a = api();
    if (!a || !g) return false;
    const one = { id: G.newId(), scope: 'view', level: '', view: Rv().key, p: toFile(g.p), d: g.d };
    const ok2 = K.commit(saveGuidesOp([...a.list(), one]), t('tool'));
    if (ok2) { T.sel = one.id; }
    return ok2;
  };
  const addRing = (c, r) => {
    const a = api();
    if (!a || !(r > 0) || !Number.isFinite(r)) return false;
    const one = { id: G.newId(), scope: 'view', level: '', view: Rv().key, c: toFile(c), r };
    const ok2 = K.commit(saveGuidesOp([...a.list(), one]), t('tool'));
    if (ok2) { T.sel = one.id; }
    T.pend = null;
    return ok2;
  };
  const addArc = (a) => {
    const api0 = api();
    if (!api0 || !a) return false;
    const one = { id: G.newId(), scope: 'view', level: '', view: Rv().key, arc: { c: toFile(a.c), r: a.r, a0: a.a0, a1: a.a1 } };
    const ok2 = K.commit(saveGuidesOp([...api0.list(), one]), t('tool'));
    if (ok2) { T.sel = one.id; }
    T.apts = [];
    return ok2;
  };
  const SPANV = 1e7;
  const seg = (l) => [l.p[0] - l.d[0] * SPANV, l.p[1] - l.d[1] * SPANV, l.p[0] + l.d[0] * SPANV, l.p[1] + l.d[1] * SPANV];
  const draggedLine = (l, d = T.drag) => {
    if (!d || d.id !== l.id || !d.now) return l;
    if (l.arc) {
      if (['start', 'mid', 'end'].includes(d.kind)) { const a = G.arcBy(l, d.kind, d.now); return a ? { ...l, c: a.c, r: a.r, a0: a.a0, a1: a.a1 } : l; }
      if (d.kind === 'at') return { ...l, c: [d.now[0], d.now[1]] };
      return { ...l, c: [l.c[0] + d.now[0] - d.from[0], l.c[1] + d.now[1] - d.from[1]] };
    }
    if (l.circle) {
      if (d.kind === 'turn') return G.radiusTo(l, d.now);
      if (d.kind === 'at') return { ...l, c: [d.now[0], d.now[1]] };
      return { ...l, c: [l.c[0] + d.now[0] - d.from[0], l.c[1] + d.now[1] - d.from[1]] };
    }
    const g = { p: l.p, d: l.d };
    if (d.kind === 'turn') return { ...l, ...G.turnedTo(g, d.now, d.deg) };
    if (d.kind === 'at') return { ...l, p: [d.now[0], d.now[1]] };
    const n = [-g.d[1], g.d[0]], k = (d.now[0] - d.from[0]) * n[0] + (d.now[1] - d.from[1]) * n[1];
    return { ...l, p: [g.p[0] + n[0] * k, g.p[1] + n[1] * k] };
  };

  function evDraw({ g, vb, fs, Y }) {
    const b = Rv().dlg?.querySelector('[data-ev-tool="guide"]'); if (b) b.disabled = !ok();
    syncRow();
    const a = api();
    if (!ok() || !a || !a.shownIn(Rv().key)) return;
    const rect = [vb[0], -(vb[1] + vb[3]), vb[0] + vb[2], -vb[1]], st = a.style(), layer = S('g', { 'data-evgd': '' });
    const px = vb[2] / (Rv().dlg.querySelector('[data-ev-svg]')?.getBoundingClientRect().width || 800);
    for (const l0 of everything()) {
      const l = draggedLine(l0), c = l.circle || l.arc ? true : G.clip({ p: l.p, d: l.d }, rect);
      if (!c) continue;
      const picked = T.sel === l.id && T.way === 'edit' && Rv().tool === 'guide';
      const n = l.arc ? S('path', { class: 'ev-guide', 'data-evgd-line': l.id, 'data-evgd-own': '1', 'data-evgd-arc': '1', d: pathOf(G.arcPolyline(l), Y), fill: 'none', 'pointer-events': 'none' }) : l.circle ? S('circle', { class: 'ev-guide', 'data-evgd-line': l.id, 'data-evgd-own': '1', 'data-evgd-ring': '1', cx: l.c[0].toFixed(1), cy: Y(l.c[1]).toFixed(1), r: l.r.toFixed(1), fill: 'none', 'pointer-events': 'none' }) : S('line', { class: 'ev-guide', 'data-evgd-line': l.id, 'data-evgd-own': l.own ? '1' : '0', x1: c[0][0].toFixed(1), y1: Y(c[0][1]).toFixed(1), x2: c[1][0].toFixed(1), y2: Y(c[1][1]).toFixed(1), 'pointer-events': 'none' });
      n.style.stroke = picked ? 'var(--action, #1f8fc4)' : st.color; n.style.strokeWidth = picked ? '2' : '1'; n.style.vectorEffect = 'non-scaling-stroke'; n.style.strokeDasharray = dashAttr(st);
      layer.append(n);
      if (picked && l.arc) {
        const e3 = G.arcPoints(l);
        layer.append(S('rect', { class: 'ev-guide-grip', 'data-evgd-grip': 'at', x: l.c[0] - 5 * px, y: Y(l.c[1]) - 5 * px, width: 10 * px, height: 10 * px, fill: 'var(--sheet, #fff)', stroke: 'var(--action, #1f8fc4)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
        for (const k of ['start', 'mid', 'end']) layer.append(S('circle', { class: 'ev-guide-grip', 'data-evgd-grip': k, cx: e3[k][0], cy: Y(e3[k][1]), r: 5 * px, fill: 'var(--sheet, #fff)', stroke: 'var(--action, #1f8fc4)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
      } else if (picked) {
        const gr = G.gripsOf(l, 60 * px);
        layer.append(S('rect', { class: 'ev-guide-grip', 'data-evgd-grip': 'at', x: gr.at[0] - 5 * px, y: Y(gr.at[1]) - 5 * px, width: 10 * px, height: 10 * px, fill: 'var(--sheet, #fff)', stroke: 'var(--action, #1f8fc4)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }),
          S('circle', { class: 'ev-guide-grip', 'data-evgd-grip': 'turn', cx: gr.turn[0], cy: Y(gr.turn[1]), r: 5 * px, fill: 'var(--sheet, #fff)', stroke: 'var(--action, #1f8fc4)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
      }
    }
    g.append(layer);
  }
  const pathOf = (pl, Yf) => pl.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + Yf(q[1]).toFixed(1)).join(' ');
  /** The ghost arc (the ghost layer draws with y down: −z). */
  function ghostArc(a, pts) {
    const gh = Rv().dlg?.querySelector('[data-ev-ghost]');
    if (!gh) return;
    const pl = a ? G.arcPolyline(a) : pts && pts.length > 1 ? pts : [];
    gh.replaceChildren(...(pl.length > 1 ? [S('path', { class: 'ev-ghost', d: pathOf(pl, (z) => -z), fill: 'none' })] : []));
  }
  function ghostRing(c, r) {
    const gh = Rv().dlg?.querySelector('[data-ev-ghost]');
    if (!gh) return;
    gh.replaceChildren(...(c && r > 0 ? [S('circle', { class: 'ev-ghost', cx: c[0], cy: -c[1], r, fill: 'none' })] : []));
  }
  function ghostLine(l, note) {
    const gh = Rv().dlg?.querySelector('[data-ev-ghost]'), vb = Rv().vb;
    if (!gh || !vb) return;
    const c = l ? G.clip({ p: l.p, d: l.d }, [vb[0], -(vb[1] + vb[3]), vb[0] + vb[2], -vb[1]]) : null;
    gh.replaceChildren(...(c ? [S('line', { class: 'ev-ghost', x1: c[0][0], y1: -c[0][1], x2: c[1][0], y2: -c[1][1] })] : []));
    if (note) say(note.k, note.v);
  }
  const pick = (p) => {
    let best = null;
    for (const l of everything()) {
      if (!l.own) continue;
      const d = l.arc ? Math.hypot(p[0] - G.onArc(l, p)[0], p[1] - G.onArc(l, p)[1]) : l.circle ? Math.abs(Math.hypot(p[0] - l.c[0], p[1] - l.c[1]) - l.r) : Math.abs(l.d[0] * (p[1] - l.p[1]) - l.d[1] * (p[0] - l.p[0]));
      if (d <= tolMm() && (!best || d < best.d)) best = { l, d };
    }
    return best?.l || null;
  };

  function down(p, e) {
    if (Rv().tool !== 'guide') return false;
    if (!ok()) return true;
    const a = api();
    if (!a) return true;
    const way = T.way;
    if (way === 'edit') {
      const cur = everything().find((l) => l.id === T.sel && l.own), px = tolMm() / 8;
      if (cur && cur.arc) {
        const e3 = G.arcPoints(cur), tol = tolMm() * 1.2;
        for (const k of ['start', 'mid', 'end']) if (Math.hypot(p[0] - e3[k][0], p[1] - e3[k][1]) <= tol) { T.drag = { id: cur.id, kind: k, from: p, now: null }; return true; }
        if (Math.hypot(p[0] - cur.c[0], p[1] - cur.c[1]) <= tol) { T.drag = { id: cur.id, kind: 'at', from: p, now: null }; return true; }
      } else if (cur) {
        const gr = G.gripsOf(cur, 60 * px), tol = tolMm() * 1.2;
        if (Math.hypot(p[0] - gr.at[0], p[1] - gr.at[1]) <= tol) { T.drag = { id: cur.id, kind: 'at', from: p, now: null }; return true; }
        if (Math.hypot(p[0] - gr.turn[0], p[1] - gr.turn[1]) <= tol) { T.drag = { id: cur.id, kind: 'turn', from: p, now: null }; return true; }
      }
      const hit = pick(p);
      T.sel = hit ? hit.id : null;
      T.drag = hit ? { id: hit.id, kind: 'slide', from: p, now: null } : null;
      K.draw();
      return true;
    }
    if (way === 'remove') {
      const hit = pick(p);
      if (!hit) { say('err.nohit'); return true; }
      K.commit(saveGuidesOp(a.list().filter((g) => g.id !== hit.id)), t('tool'));
      T.sel = null;
      return true;
    }
    const q = caught(p).p;
    if (way === 'level') add(G.level(q));
    else if (way === 'upright') add(G.upright(q));
    else if (way === 'angle') { if (!Number.isFinite(T.angle)) { say('err.angle'); return true; } add(G.atAngle(q, T.angle)); }
    else if (way === 'arc') {
      if (T.apts.length && Math.hypot(q[0] - T.apts[T.apts.length - 1][0], q[1] - T.apts[T.apts.length - 1][1]) < 1e-6) { say('err.same'); return true; }
      if (T.apts.length < 2) { T.apts.push(q); say(T.apts.length > 1 ? 'hint.arc3' : 'hint.arc2'); K.draw(); return true; }
      const a2 = G.arcThrough(T.apts[0], T.apts[1], q);
      if (!a2) { say('err.online'); return true; }
      addArc(a2); ghostArc(null); say('hint.arc');
    }
    else if (way === 'circle') {
      if (!T.pend) { T.pend = q; say('hint.circle2'); K.draw(); return true; }
      const r = Math.hypot(q[0] - T.pend[0], q[1] - T.pend[1]);
      if (!(r > 0)) { say('err.radius'); return true; }
      addRing(T.pend, r); ghostRing(null); say('hint.circle');
    }
    else if (way === 'bisector') {
      let best = null;
      for (const l of lines()) { const d = Math.abs(l.d[0] * (p[1] - l.p[1]) - l.d[1] * (p[0] - l.p[0])); if (d <= tolMm() && (!best || d < best.d)) best = { l, d }; }
      if (!best) { say('err.noref'); return true; }
      if (!T.b1) { T.b1 = { p: best.l.p, d: best.l.d }; say('hint.vbisector2'); return true; }
      const g = G.bisector(T.b1, { p: best.l.p, d: best.l.d }, p); T.b1 = null;
      if (!g) { say('err.sameline'); return true; }
      add(g); say('hint.vbisector');
    }
    else if (way === 'two') {
      if (!T.a) { T.a = q; say('hint.two2'); return true; }
      const g = G.twoPoints(T.a, q); T.a = null;
      if (!g) { say('err.same'); return true; }
      add(g);
      say('hint.two');
    }
    return true;
  }
  function move(p, e) {
    if (Rv().tool !== 'guide' || !ok()) return false;
    T.at = p;
    if (T.drag) {
      const d = T.drag;
      d.now = d.kind === 'slide' ? p : caught(p).p;
      d.deg = e?.shiftKey ? 0 : 15;
      const l = everything().find((x) => x.id === d.id);
      if (l && l.arc) ghostArc(draggedLine(l)); else if (l && l.circle) { const n = draggedLine(l); ghostRing(n.c, n.r); } else if (l) ghostLine(draggedLine(l));
      return true;
    }
    if (T.way === 'arc' && T.apts.length) {
      const q = caught(p).p, a2 = T.apts.length > 1 ? G.arcThrough(T.apts[0], T.apts[1], q) : null;
      ghostArc(a2, [T.apts[T.apts.length - 1], q]);
      say(T.apts.length > 1 ? 'hint.arc3' : 'hint.arc2');
      return true;
    }
    if (T.way === 'circle' && T.pend) { const q = caught(p).p, r = Number.isFinite(T.radius) && T.radius > 0 && T.typed ? T.radius : Math.hypot(q[0] - T.pend[0], q[1] - T.pend[1]); ghostRing(T.pend, r); say('hint.len', { len: api().fmt(r) }); return true; }
    if (T.way === 'two' && T.a) { const q = caught(p).p, g = G.twoPoints(T.a, q); ghostLine(g, g ? { k: 'hint.len', v: { len: api().fmt(Math.hypot(q[0] - T.a[0], q[1] - T.a[1])) } } : null); return true; }
    if (['level', 'upright', 'angle'].includes(T.way)) {
      const c = caught(p), g = T.way === 'level' ? G.level(c.p) : T.way === 'upright' ? G.upright(c.p) : Number.isFinite(T.angle) ? G.atAngle(c.p, T.angle) : null;
      ghostLine(g, { k: c.kind === 'int' ? 'hint.atcross' : c.kind === 'on' ? 'hint.onguide' : 'hint.' + T.way });
      return true;
    }
    return false;
  }
  function up() {
    const d = T.drag;
    if (!d) return false;
    T.drag = null;
    const a = api(), l = everything().find((x) => x.id === d.id);
    Rv().dlg?.querySelector('[data-ev-ghost]')?.replaceChildren();
    if (!a || !l || !d.now) { K.draw(); return true; }
    const n = draggedLine(l, d), g = a.list().find((x) => x.id === d.id);
    if (g && l.arc) {
      if (n.r === l.r && n.c[0] === l.c[0] && n.c[1] === l.c[1] && n.a0 === l.a0 && n.a1 === l.a1) { K.draw(); return true; }
      K.commit(saveGuidesOp(a.list().map((x) => (x.id === d.id ? { ...x, arc: { c: toFile(n.c), r: n.r, a0: n.a0, a1: n.a1 } } : x))), t('tool'));
      return true;
    }
    if (g && l.circle) {
      if (n.r === l.r && n.c[0] === l.c[0] && n.c[1] === l.c[1]) { K.draw(); return true; }
      K.commit(saveGuidesOp(a.list().map((x) => (x.id === d.id ? { ...x, c: toFile(n.c), r: n.r } : x))), t('tool'));
      return true;
    }
    if (!g || (n.p[0] === l.p[0] && n.p[1] === l.p[1] && n.d[0] === l.d[0] && n.d[1] === l.d[1])) { K.draw(); return true; }
    K.commit(saveGuidesOp(a.list().map((x) => (x.id === d.id ? { ...x, p: toFile(n.p), d: n.d } : x))), t('tool'));
    return true;
  }
  function remove() {
    if (Rv().tool !== 'guide' || T.way !== 'edit' || !T.sel) return false;
    const a = api(), id = T.sel;
    T.sel = null;
    if (a) K.commit(saveGuidesOp(a.list().filter((g) => g.id !== id)), t('tool'));
    return true;
  }
  async function deleteInView() {
    const a = api(), key = Rv().key, mine = a ? a.list().filter((g) => g.scope === 'view' && g.view === key) : [];
    if (!mine.length) { say('err.none'); return; }
    const ok2 = await askFirst({ title: t('ask.view.title'), lines: [t('ask.lead', { n: mine.length })], yes: t('ask.yes') });
    if (!ok2) return;
    const gone = new Set(mine.map((g) => g.id));
    K.commit(saveGuidesOp(a.list().filter((g) => !gone.has(g.id))), t('tool'));
    T.sel = null;
  }

  // ---- the row under the bar
  function panel() {
    const sel = (attr, label, opts, onSet) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }, ...opts.map(([v, l]) => el('option', { value: v }, l))); s.addEventListener('change', () => onSet(s.value)); return s; };
    const way = sel('data-evgd-way', t('f.way'), WAYS.map((w) => [w, t('vway.' + w)]), (v) => { T.way = v; T.a = null; T.b1 = null; T.pend = null; T.apts = []; ghostRing(null); K.draw(); K.setTool('guide'); });
    const ang = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, 'data-evgd-angle': '', 'aria-label': t('f.angle'), value: String(T.angle) });
    ang.addEventListener('change', () => { const v = Number(String(ang.value).replace(',', '.').replace(/[^\d.+-]/g, '')); if (Number.isFinite(v)) T.angle = v; else say('err.angle'); ang.value = String(T.angle); });
    const color = sel('data-evgd-color', t('f.color'), G.COLORS.map((c, i) => [c, t('color.' + i)]), () => style());
    const dash = sel('data-evgd-dash', t('f.dash'), Object.keys(G.DASH).map((k) => [k, t('dash.' + k)]), () => style());
    const style = () => { const a = api(); if (a) { try { a.commitStyle(G.cleanStyle({ color: color.value, dash: dash.value })); } catch (e) { console.error(e); } } };
    const rad = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, 'data-evgd-radius': '', 'aria-label': t('f.radius') });
    rad.addEventListener('input', () => { T.typed = true; });
    rad.addEventListener('change', () => {
      const a = api(), v = a?.parse ? a.parse(rad.value) : Number(rad.value);
      if (!(Number.isFinite(v) && v > 0)) { say('err.radius'); T.typed = false; return; }
      T.radius = v; rad.value = a.fmt(v);
      if (T.way === 'circle' && T.pend) { addRing(T.pend, v); T.typed = false; ghostRing(null); say('hint.circle'); }
    });
    const del = el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-evgd-delview': '', onClick: deleteInView }, t('del.view'));
    const lab = (txt, c) => el('label', { className: 'bc-mb-field' }, el('span', {}, txt + ' '), c);
    const hide = el('input', { type: 'checkbox', className: 'bc-check', 'data-evgd-hide': '', title: t('hide.title') });
    hide.addEventListener('change', () => {
      const a = api(), k = Rv().key; if (!a) return;
      const now = a.hiddenList().filter((x) => x !== k).concat(hide.checked ? [k] : []);
      K.commit(saveGuidesOp(a.list(), undefined, now), t('tool'));
    });
    T.row = el('div', { className: 'bc-ev-bar', 'data-evgd-row': '', hidden: true }, lab(t('f.way'), way), lab(t('f.angle'), ang), lab(t('f.radius'), rad), lab(t('f.color'), color), lab(t('f.dash'), dash), el('label', { className: 'bc-mb-field', title: t('hide.title') }, hide, ' ' + t('hide')), del);
    T.ctl = { way, ang, rad, color, dash, del, hide };
    return T.row;
  }
  function syncRow() {
    if (!T.row || !T.ctl) return;
    const on = Rv().tool === 'guide';
    T.row.hidden = !on;
    T.ctl.way.value = T.way; T.ctl.ang.parentElement.hidden = T.way !== 'angle'; T.ctl.rad.parentElement.hidden = T.way !== 'circle';
    const st = api()?.style();
    if (st) { T.ctl.color.value = st.color; T.ctl.dash.value = st.dash; }
    const a = api(), key = Rv().key;
    T.ctl.hide.checked = !!a && a.hiddenIn(key);
    T.ctl.del.disabled = !a || !a.list().some((g) => g.scope === 'view' && g.view === key);
  }

  K = EV.plug({
    guides: true,   // FX.854: drawn over a detail file's drawing too
    buttons: ({ setTool, icon }) => [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'guide', 'aria-pressed': 'false', title: t('tool.title'), onClick: () => setTool('guide') }, icon('bi-border-all'), ' ' + t('tool'))],
    panel,
    hint: (tool) => (tool === 'guide' ? t(T.way === 'arc' ? (T.apts.length > 1 ? 'hint.arc3' : T.apts.length ? 'hint.arc2' : 'hint.arc') : T.way === 'circle' ? (T.pend ? 'hint.circle2' : 'hint.circle') : T.way === 'two' ? (T.a ? 'hint.two2' : 'hint.two') : T.way === 'edit' ? 'hint.vedit' : T.way === 'remove' ? 'hint.remove' : 'hint.v' + T.way) : null),
    draw: evDraw, down, move, up, remove,
    toolChanged: (name) => { T.apts = []; T.a = null; T.b1 = null; T.pend = null; T.drag = null; if (name !== 'guide') T.sel = null; syncRow(); },
    escape: () => { if (Rv().tool === 'guide' && (T.a || T.drag || T.pend || T.apts.length)) { T.apts = []; T.a = null; T.pend = null; T.drag = null; ghostRing(null); K.draw(); return true; } return false; },
    targets: () => { const a = api(); if (!a || !a.snapIn(Rv().key) || !ok()) return null; return G.targetsOf(lines()); },
    snapTo: (v, axis) => {
      const a = api(); if (!a || !a.snapIn(Rv().key) || !ok()) return null;
      const Tg = G.targetsOf(lines()), list = axis === 'x' ? Tg.xs : Tg.ys;
      let best = null;
      for (const q of list) if (Math.abs(q - v) <= tolMm() * 1.5 && (best === null || Math.abs(q - v) < Math.abs(best - v))) best = q;
      return best;
    },
    /** What is dragged (a window, a wall, a level) lands on a guide: its edge, sill or top goes to the nearest guide. */
    adjust: (sel, items, dx, dy) => {
      const a = api(); if (!a || !a.snapIn(Rv().key) || !ok() || !sel) return null;
      const Tg = G.targetsOf(lines()), tol = tolMm() * 1.5;
      if (!Tg.xs.length && !Tg.ys.length) return null;
      const near = (vals, list) => { let best = null; for (const v of vals) for (const q of list) { const d = q - v; if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best))) best = d; } return best; };
      const it = sel.opening ? items.openings.find((x) => x.guid === sel.opening) : sel.wall ? items.walls.find((x) => x.guid === sel.wall) : null;
      if (it) {
        const bx = dx ? near([it.x0 + dx, it.x1 + dx], Tg.xs) : null, by = sel.opening && it.kind === 'window' && dy ? near([it.y0 + dy, it.y1 + dy], Tg.ys) : null;
        return { dx: bx === null ? dx : dx + bx, dy: by === null ? dy : dy + by };
      }
      const lv = sel.level ? items.levels.find((x) => x.guid === sel.level) : null;
      if (lv && dy) { const by = near([lv.y + dy], Tg.ys); return { dx, dy: by === null ? dy : dy + by }; }
      return null;
    },
  });
  window.addEventListener('bimcraft-guides', () => { if (Rv().dlg && !T.drag) K.draw(); });
  if (typeof window !== 'undefined') window.bimcraftGuideViews = { state: T, lines, rings, arcs, kit: K };
  return { state: T };
}

/**
 * The work plane part. ctx = { A, P (workplane/plane.js), frame(), vState (the viewer's state), say, extentOn(F), drawViewer(), viewer(), space3d() }.
 *   lines()               the guides lying on the work plane, in its axes [{ id, p, d }]
 *   snap(q, tol)          → { p, kind } | null  (the viewer's snap calls it when no end was caught)
 *   click(q) → true       the viewer's guide tool: two points | level | upright | remove (a click on a guide)
 *   draw(g, vb, Sx)       the guides into the viewer's SVG group
 *   overlay3d()           the 3D view's guide overlay (dashed lines on their planes) → { dashed, color } | null
 */
export function planeGuideKit(ctx) {
  const { P } = ctx;
  const W = { way: 'two', pts: [] };
  const lines = () => { const a = api(); return a ? G.planeGuides(a.list(), ctx.frame()) : []; };
  const t = (k, v) => api()?.t(k, v) ?? k;
  function snap(q, tol) { const a = api(); if (!a || !a.snap()) return null; const ls = lines(); return ls.length ? G.snap2d(q, ls, tol) : null; }
  function save(list) { return ctx.commit(saveGuidesOp(list), t('tool')); }
  function click(q) {
    const a = api(), F = ctx.frame();
    if (!a) return true;
    const tol = (ctx.vState.vb?.[2] || 10000) / 100;
    if (W.way === 'remove') {
      let hit = null;
      for (const l of lines()) { const d = Math.abs(l.d[0] * (q[1] - l.p[1]) - l.d[1] * (q[0] - l.p[0])); if (d <= tol && (!hit || d < hit.d)) hit = { l, d }; }
      if (!hit) { ctx.say(t('err.nohit'), true); return true; }
      save(a.list().filter((g) => g.id !== hit.l.id));
      return true;
    }
    let g = null;
    if (W.way === 'level') g = G.level(q);
    else if (W.way === 'upright') g = G.upright(q);
    else {
      W.pts.push(q);
      if (W.pts.length < 2) { ctx.drawViewer(); return true; }
      g = G.twoPoints(W.pts[0], W.pts[1]); W.pts = [];
      if (!g) { ctx.say(t('err.same'), true); return true; }
    }
    if (g) save([...a.list(), { id: G.newId(), ...G.onPlane(F, g) }]);
    return true;
  }
  function draw(gr, vb, Sx) {
    const a = api();
    if (!a || !a.show()) return;
    const st = a.style(), rect = [vb[0], -(vb[1] + vb[3]), vb[0] + vb[2], -vb[1]];
    for (const l of lines()) {
      const c = G.clip({ p: l.p, d: l.d }, rect);
      if (!c) continue;
      const n = Sx('line', { class: 'wv-guide', 'data-wpv-guide': l.id, x1: c[0][0].toFixed(2), y1: (-c[0][1]).toFixed(2), x2: c[1][0].toFixed(2), y2: (-c[1][1]).toFixed(2), 'pointer-events': 'none' });
      n.style.stroke = st.color; n.style.strokeWidth = '1'; n.style.vectorEffect = 'non-scaling-stroke'; n.style.strokeDasharray = dashAttr(st);
      gr.append(n);
    }
  }
  /** The 3D view: every plane guide, a dashed line across its own plane as far as the model and the work plane's drawing reach. */
  function overlay3d() {
    const a = api(), sp = ctx.space3d();
    if (!a || !sp || !a.show()) return null;
    const dashed = [];
    for (const g of a.list()) {
      if (g.scope !== 'plane') continue;
      const b = ctx.extentOn(g.plane), c = G.clip({ p: g.p, d: g.d }, [b.u0, b.v0, b.u1, b.v1]);
      if (!c) continue;
      dashed.push([sp.viewerOfMm(G.planeWorld(g.plane, c[0])), sp.viewerOfMm(G.planeWorld(g.plane, c[1]))]);
    }
    return dashed.length ? { dashed, color: a.style().color } : null;
  }
  return { W, lines, snap, click, draw, overlay3d, planeBar: () => [] };
}
