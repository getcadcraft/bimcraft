/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-sketch.js — giving an outline on the plan, shared by the tools that draw one (Floor by outline, Ceiling by outline,
 * Roof plane, Shaft, Vertical Opening): the three ways (Corners, Rectangle, Pick walls), an arc as the next edge, and the check
 * on Finish with the problems marked and the points kept. The maths are floor-outline.js and outline-arc.js.
 *
 *   const sk = outlineSketch({ api: () => A, state, done, smallKey, pickHint, cornersHint })
 *     state: the tool's own object; the sketch keeps items, pts, way, face, rectA, arcOn, arcEnd, problems, open there
 *     done(): called when a click completes the outline (the first corner again, the second corner of a rectangle)
 *   sk.click(raw, snapped) · sk.take() → points | null (null: a problem is shown, nothing is lost) · sk.clear()
 *   sk.backspace() → bool · sk.dropArc() → bool (Esc) · sk.overlay(o, hover, L) · sk.hintKey()
 *   sk.controls() → the row's elements · sk.arcControl() · sk.sync(root)
 * An arc is stored as corners (outline-arc.js); Backspace takes the whole arc back as one.
 */
import { outlineOf, checkOutline } from './floor-outline.js';
import { arcPieces } from './outline-arc.js';
import { fmtArea } from './model-units.js';
import { el } from './ui-util.js';

const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
const rectOf = (a, q) => [a, [q[0], a[1]], q, [a[0], q[1]]];
const PROBLEM_KEY = { open: 'model.fl.chk.open', crosses: 'model.fl.chk.crosses', overlap: 'model.fl.chk.overlap', small: 'model.fl.chk.small', parallel: 'model.fl.chk.parallel', far: 'model.fl.chk.far', wall: 'model.fl.pick.curved' };

export function outlineSketch({ api, state: S, done, smallKey = 'model.ol.chk.small', pickHint = 'model.hint.ol.pick', cornersHint = '', rule = null, order = null }) {
  Object.assign(S, { items: [], pts: [], way: 'corners', face: 'inner', rectA: null, arcOn: false, arcEnd: null, arcN: 0, problems: [], open: false, joinErrors: [] });
  const A = () => api();
  const t = (...a) => A().t(...a);
  const say = (key, v, err = false) => A().host.status(t(key, v), err);
  const walls = () => A().S.data?.walls || [];
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < A().pv().pxToMm(8);
  const corners = () => S.items.every((i) => i.p);   // no picked wall among them

  /** The corners of the items (picked walls joined at their crossings). */
  function rebuild() {
    const o = outlineOf(S.items, walls());
    S.pts = o.points; S.open = !!o.open && !o.closed && S.items.every((i) => i.wall); S.joinErrors = o.errors;
    S.problems = [];
  }
  function clear() { S.items = []; S.pts = []; S.problems = []; S.open = false; S.rectA = null; S.arcEnd = null; }
  /** Run the check; true when the outline is clean. Problems stay on the plan, the points stay, the status line says which. */
  function check() {
    const o = outlineOf(S.items, walls());
    const open = !!o.open && S.items.every((i) => i.wall);
    const probs = [...o.errors.map((e) => (e.kind === 'wall' ? { kind: 'wall', key: e.key } : e)), ...checkOutline(o.points, { closed: !open })];
    S.pts = order && !probs.length ? order(o.points, S.way) : o.points; S.open = open;
    S.problems = probs;
    A().drawOverlay?.();
    if (!probs.length) {   // MW.1642: what the change itself would refuse is asked now, so nothing drawn is lost
      const no = rule?.(S.pts);
      if (no) A().host.status(no, true);
      return !no;
    }
    const p = probs[0], more = probs.filter((x) => x.kind !== p.kind).length;
    A().host.status(t(p.kind === 'small' ? smallKey : PROBLEM_KEY[p.kind] || 'model.err.ol.shape', { a: p.edges?.[0] ?? '', b: p.edges?.[1] ?? '' }) + (more ? ' ' + t('model.fl.chk.more', { n: more }) : ''), true);
    return false;
  }
  /** The finished outline, taken out of the sketch; null: nothing to make (too little drawn) or a problem, shown, the points kept. */
  function take() {
    S.arcEnd = null;
    if (S.items.length < 1 || (S.way !== 'pick' && S.pts.length < 3 && !S.items.some((i) => i.wall))) { clear(); return null; }
    if (!check()) return null;
    const pts = S.pts.slice();
    clear();
    return pts;
  }
  /** Pick walls: the wall under the click, by its own line. */
  function pickWall(p) {
    const tol = A().pv().pxToMm(6);
    const dist = (x) => { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], L2 = d[0] * d[0] + d[1] * d[1] || 1, u = Math.max(0, Math.min(1, ((p[0] - x.a[0]) * d[0] + (p[1] - x.a[1]) * d[1]) / L2)); return Math.hypot(p[0] - x.a[0] - d[0] * u, p[1] - x.a[1] - d[1] * u); };
    const wall = walls().filter((x) => x.storey === A().S.level && dist(x) <= x.t / 2 + tol).sort((x, y) => dist(x) - dist(y))[0] || null;
    if (!wall) { say('model.fl.pick.nowall', null, true); return; }
    if (wall.bulge) { say('model.fl.pick.curved', null, true); return; }
    if (S.items.some((i) => i.wall === wall.guid)) { say('model.fl.pick.have', null, true); return; }
    S.items.push({ wall: wall.guid, face: S.face }); rebuild();
  }
  /** The third click of an arc: the pieces from the last corner to the arc's end, through q. */
  function addArc(q) {
    const from = S.pts[S.pts.length - 1];
    const arc = arcPieces(from, q, S.arcEnd);
    if (arc.error) { say(arc.error, null, true); return; }
    const closes = S.pts.length + arc.points.length > 3 && near(S.arcEnd, S.pts[0]);
    const id = ++S.arcN, pts = closes ? arc.points.slice(0, -1) : arc.points;
    const n = arc.points.length;
    S.items.push(...pts.map((p) => ({ p, arc: id })));
    S.arcEnd = null; S.arcOn = false; rebuild(); syncArc();
    say('model.ol.arc.added', { n });
    if (closes) done();
  }
  function click(p, q) {
    if (S.way === 'pick') { pickWall(p); return; }
    if (S.way === 'rectangle') {   // two clicks: opposite corners
      if (!S.rectA) { clear(); S.rectA = q; S.items = [{ p: q }]; rebuild(); return; }
      if (Math.abs(q[0] - S.rectA[0]) < 1 || Math.abs(q[1] - S.rectA[1]) < 1) { say('model.err.ol.shape', null, true); return; }
      S.items = rectOf(S.rectA, q).map((x) => ({ p: x })); S.rectA = null; rebuild(); done(); return;
    }
    if (S.arcOn && S.pts.length) {
      if (S.arcEnd) { addArc(q); return; }
      const end = S.pts.length >= 2 && near(q, S.pts[0]) ? S.pts[0] : q;
      if (Math.hypot(end[0] - S.pts[S.pts.length - 1][0], end[1] - S.pts[S.pts.length - 1][1]) < 1) return;
      S.arcEnd = end; S.problems = []; return;
    }
    if (S.pts.length >= 3 && corners() && near(q, S.pts[0])) { done(); return; }
    const last = S.pts[S.pts.length - 1];
    if (last && corners() && Math.hypot(q[0] - last[0], q[1] - last[1]) < 1) return;
    S.items.push({ p: q }); rebuild();
  }
  function backspace() {
    if (S.arcEnd) { S.arcEnd = null; return true; }
    if (!S.items.length) return false;
    const last = S.items[S.items.length - 1];
    if (S.rectA) clear();
    else if (last.arc) S.items = S.items.filter((i) => i.arc !== last.arc);
    else S.items.pop();
    rebuild();
    return true;
  }
  const dropArc = () => { if (!S.arcEnd) return false; S.arcEnd = null; return true; };
  const hintKey = () => (S.way === 'pick' ? pickHint : S.way === 'rectangle' ? (S.rectA ? 'model.hint.fl.rect2' : 'model.hint.fl.rect') : S.arcEnd ? 'model.hint.ol.arcmid' : S.arcOn && S.pts.length ? 'model.hint.ol.arcend' : cornersHint);
  const hint = () => { const h = A().root.querySelector('[data-model-hint]'), k = hintKey(); if (h && k) h.textContent = t(k); };

  /** The preview: the outline so far, the rectangle or arc following the pointer, and what the check found. L: a length as text. */
  function overlay(o, hover, L) {
    const hov = S.way === 'pick' ? null : hover;
    if (hov) o.snap = { p: hov, kind: 'free' };
    if (S.way === 'rectangle' && S.rectA && hov) {
      const rc = rectOf(S.rectA, hov);
      o.walls.push(rc); o.points.push(S.rectA);
      o.hud = { p: hov, text: L(Math.abs(hov[0] - S.rectA[0])) + ' × ' + L(Math.abs(hov[1] - S.rectA[1])) + '\n' + fmtArea(area(rc), A().units()) };
    } else if (S.pts.length) {
      let tail = hov ? [hov] : [];
      if (S.arcEnd) { const arc = hov ? arcPieces(S.pts[S.pts.length - 1], hov, S.arcEnd) : null; tail = arc && !arc.error ? arc.points : [S.arcEnd]; }
      const pts = [...S.pts, ...tail];
      o.walls.push(pts.length >= 3 ? pts : []);
      for (let i = 0; i + 1 < pts.length; i++) o.lines.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
      for (const q of S.pts) o.points.push(q);
      if (S.arcEnd) o.points.push(S.arcEnd);
      if (hov) o.hud = { p: hov, text: L(Math.hypot(hov[0] - S.pts[S.pts.length - 1][0], hov[1] - S.pts[S.pts.length - 1][1])) + (pts.length >= 3 ? '\n' + fmtArea(area(pts), A().units()) : '') };
      else if (S.way === 'pick' && S.pts.length >= 3 && !S.open) o.hud = { p: S.pts[0], text: fmtArea(area(S.pts), A().units()) };
    }
    // what the check found: a ring at each place, and the two edges of an overlap drawn heavy
    if (S.problems.length) {
      const r = A().pv().pxToMm(11), hv = A().pv().pxToMm(2.5), P = S.pts;
      o.symbols = o.symbols || [];
      for (const pr of S.problems) {
        if (pr.at) o.symbols.push({ lines: [], lw: 2.5, arcs: [{ c: pr.at, r, a0: 0, a1: 2 * Math.PI }] });
        if (pr.kind === 'overlap' && pr.edges) for (const n of pr.edges) {
          const a = P[n - 1], b = P[n % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * hv, ny = (b[0] - a[0]) / l * hv;
          o.walls.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
        }
      }
    }
  }

  // ---- the row ----
  let arcBtn = null;
  function syncArc() { if (arcBtn) { arcBtn.hidden = S.way !== 'corners'; arcBtn.setAttribute('aria-pressed', S.arcOn ? 'true' : 'false'); arcBtn.classList.toggle('active', S.arcOn); } }
  function setWay(v) { S.way = v; S.rectA = null; S.arcEnd = null; if (S.items.length === 1 && S.items[0].p && S.pts.length === 1) clear(); S.problems = []; syncArc(); hint(); }
  function arcControl() {
    if (arcBtn) return arcBtn;
    arcBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ol-arc': '', 'aria-pressed': 'false' });
    arcBtn.addEventListener('click', () => { S.arcOn = !S.arcOn; S.arcEnd = null; syncArc(); hint(); arcBtn.blur(); A().drawOverlay?.(); });
    return arcBtn;
  }
  const words = () => { if (arcBtn) { arcBtn.textContent = t('model.ol.arc'); arcBtn.title = t('model.ol.arc.tip'); } };
  const made = [];
  /** The way, the face of a picked wall, Arc and Finish, for a tool whose row has none yet. onFinish: the Finish button. */
  function controls(onFinish) {
    const pick = (attr, label, list, fn) => {
      const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': t(label) }, ...list.map(([v, k]) => el('option', { value: v }, t(k))));
      s.addEventListener('change', () => { fn(s.value); s.blur(); sync(); });
      return el('label', { className: 'bc-mb-field' }, s);
    };
    const way = pick('data-ol-way', 'model.fl.way', [['corners', 'model.fl.way.corners'], ['rectangle', 'model.fl.way.rect'], ['pick', 'model.fl.way.pick']], setWay);
    const face = pick('data-ol-face', 'model.fl.face', [['inner', 'model.fl.face.inner'], ['outer', 'model.fl.face.outer'], ['centre', 'model.fl.face.centre']], (v) => { S.face = v; });
    const fin = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ol-finish': '' }, t('model.fl.finish'));
    fin.addEventListener('click', () => { fin.blur(); onFinish(); });
    made.push({ way, face, fin });
    const arc = arcControl(); words();
    sync();
    return [way, face, arc, fin];
  }
  function sync() {
    for (const c of made) {
      c.way.firstChild.value = S.way; c.face.firstChild.value = S.face;
      c.face.hidden = S.way !== 'pick'; c.fin.hidden = S.way === 'rectangle';
    }
    words(); syncArc();
  }
  return { click, take, clear, rebuild, check, backspace, dropArc, overlay, hintKey, hint, controls, arcControl, setWay, sync };
}
