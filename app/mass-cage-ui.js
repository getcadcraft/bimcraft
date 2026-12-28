/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-cage-ui.js: editing a freeform mass in the 3D view (MW.1366). While on, a tool strip lies over the view: Faces, Edges or
 * Points; Move, Extrude, Inset, Taper; a value box; Subdivide + and -, Sharp edge, Done. Click picks, Shift adds, Shift-drag from
 * beside the mass draws a box; dragging a picked item uses the tool with the new shape drawn over the view; Esc cancels a drag, a
 * second Esc ends. A drag that starts beside the mass is left alone, so the view still turns. The shape is mass-cage-tools.js; one
 * action = one commit = one undo step.
 *
 *   const e = massFree({ viewer, place(mm) -> scene, baseOf(option) -> z mm, status(text, bad), commit(option, cage, label) -> bool,
 *     keyBase(), changed(), figures(guid, measured | null) })
 *   e.start(option) / e.stop() / e.refresh(sets) / e.guid / e.state / e.screenOf(mode, index) (tests)
 */
import * as THREE from 'three';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen, getDisplayUnits, isMetric } from './model-units.js';
import { limitOfCage, measureCage, trisOf, edgeMap, faceNormalOf, cloneCage, add, sub, mul, dot, len, unit, avg, cross } from './mass-cage.js';
import * as T from './mass-cage-tools.js';
import { alongNormal } from './mass-drag.js';

const SLACK = 4, NEAR_PX = 9, BLUE = 0x2f80ed, PICK = 0xf08c00, WIRE = 0x1b4f91;
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const FIRST = { move: 1000, extrude: 3000, inset: 1000, taper: 50 };

export function massFree(host) {
  let opt = null, cage = null, base = 0, ref = [0, 0], on = null, busy = false, drag = null, box = null, group = null, strip = null, tip = null, hover = null, lastFigures = 0;
  const S = { mode: 'faces', tool: 'move', axis: 'auto', region: false, sel: new Set(), values: {} };
  const v = () => host.viewer();
  const U = () => getDisplayUnits();

  // ---- coordinates: cage mm <-> scene <-> screen ----
  const frame = () => {
    const at = (x, y, z) => new THREE.Vector3(...host.place([x, y, base + z]));
    const [ox, oy] = ref, p0 = at(ox, oy, 0);
    const axis = (p) => p.sub(p0).divideScalar(1000);
    const M = new THREE.Matrix4().makeBasis(axis(at(ox + 1000, oy, 0)), axis(at(ox, oy + 1000, 0)), axis(at(ox, oy, 1000))).setPosition(p0);
    return { M, inv: M.clone().invert() };
  };
  const toScene = (p, F = frame()) => new THREE.Vector3(p[0] - ref[0], p[1] - ref[1], p[2]).applyMatrix4(F.M);
  function screenPoint(p, F) {
    const c = v().camera, r = v().canvas.getBoundingClientRect();
    c.updateMatrixWorld();
    const q = toScene(p, F).project(c);
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }
  function ray(x, y) {
    const r = v().sceneRay(x, y), F = frame();
    const a = new THREE.Vector3(...r.o), b = a.clone().add(new THREE.Vector3(...r.d));
    a.applyMatrix4(F.inv); b.applyMatrix4(F.inv);
    return { o: [a.x + ref[0], a.y + ref[1], a.z], d: [b.x - a.x, b.y - a.y, b.z - a.z] };
  }

  // ---- picking ----
  function hitFace(r, skip = null) {
    let best = null;
    cage.f.forEach((loop, fi) => {
      if (skip?.(loop)) return;
      for (const [a, b, c] of trisOf({ v: cage.v, f: [loop] })) {
        const e1 = sub(b, a), e2 = sub(c, a), p = cross(r.d, e2), det = dot(e1, p);
        if (det < 1e-9) continue;   // turned away
        const s = sub(r.o, a), u = dot(s, p) / det, q = cross(s, e1), w = dot(r.d, q) / det, k = dot(e2, q) / det;
        if (u < -1e-9 || w < -1e-9 || u + w > 1 + 1e-9 || !(k > 0) || (best && k >= best.t)) continue;
        best = { i: fi, t: k, point: add(r.o, mul(r.d, k)) };
      }
    });
    return best;
  }
  function seen(p, own) {
    const q = screenPoint(p), r = ray(q.x, q.y), h = hitFace(r, (loop) => own.some((i) => loop.includes(i)));
    return !h || h.t * len(r.d) > len(sub(p, r.o)) - 50;
  }
  const items = () => (S.mode === 'points' ? cage.v.map((_, i) => i) : S.mode === 'edges' ? [...edgeMap(cage).keys()] : cage.f.map((_, i) => i));
  const pointsOf = (item) => (S.mode === 'points' ? [item] : S.mode === 'edges' ? item.split(',').map(Number) : cage.f[item]);
  function pick(x, y) {
    if (S.mode === 'faces') { const h = hitFace(ray(x, y)); return h ? { item: h.i, point: h.point } : null; }
    let best = null;
    const F = frame();
    for (const item of items()) {
      const P = pointsOf(item).map((i) => cage.v[i]), Q = P.map((p) => screenPoint(p, F));
      let d, at = P[0];
      if (P.length === 1) d = Math.hypot(Q[0].x - x, Q[0].y - y);
      else {
        const dx = Q[1].x - Q[0].x, dy = Q[1].y - Q[0].y, k = Math.max(0, Math.min(1, ((x - Q[0].x) * dx + (y - Q[0].y) * dy) / (dx * dx + dy * dy || 1)));
        d = Math.hypot(Q[0].x + dx * k - x, Q[0].y + dy * k - y);
        at = add(P[0], mul(sub(P[1], P[0]), k));
      }
      if (d <= NEAR_PX && (!best || d < best.d) && seen(at, pointsOf(item))) best = { item, point: at, d };
    }
    return best;
  }
  const selection = () => ({ [S.mode]: [...S.sel] });

  // ---- what is drawn over the view ----
  function clear() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    group.removeFromParent(); group = null;
  }
  function draw(shape = cage, lightItem = hover) {
    clear();
    if (!shape) { v()?.render(); return; }
    const F = frame();
    group = new THREE.Group(); group.name = 'mass-free'; group.matrixAutoUpdate = false; group.matrix.copy(F.M); group.matrixWorldNeedsUpdate = true;
    const local = (p) => [p[0] - ref[0], p[1] - ref[1], p[2]];
    const geo = (list) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(local), 3));
    const solid = limitOfCage(shape);
    const body = geo(trisOf(solid).flat());
    body.computeVertexNormals();
    group.add(new THREE.Mesh(body, new THREE.MeshLambertMaterial({ color: 0xc4d3e6, side: THREE.DoubleSide, transparent: true, opacity: shape.level ? 0.85 : 0.7, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    const edges = [...edgeMap(shape).values()], lines = edges.flatMap((e) => [shape.v[e.a], shape.v[e.b]]);
    group.add(new THREE.LineSegments(geo(lines), new THREE.LineBasicMaterial({ color: WIRE })));
    const span = Math.max(...[0, 1, 2].map((k) => Math.max(...shape.v.map((p) => p[k])) - Math.min(...shape.v.map((p) => p[k]))));
    const lit = new Set(S.sel);
    if (lightItem !== null) lit.add(lightItem);
    const rod = (a, b, r, color) => {
      const p = new THREE.Vector3(...local(a)), q = new THREE.Vector3(...local(b)), d = q.clone().sub(p);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), new THREE.MeshBasicMaterial({ color }));
      m.position.copy(p).add(q).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      group.add(m);
    };
    const sharp = new Set((shape.crease || []).map(([a, b]) => (a < b ? a + ',' + b : b + ',' + a)));
    if (S.mode === 'edges') for (const e of edges) rod(shape.v[e.a], shape.v[e.b], span * (lit.has(e.key) ? 0.006 : sharp.has(e.key) ? 0.004 : 0.0022), lit.has(e.key) ? PICK : sharp.has(e.key) ? 0x111111 : WIRE);
    if (S.mode === 'points') shape.v.forEach((p, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(span * (lit.has(i) ? 0.014 : 0.009), 10, 8), new THREE.MeshBasicMaterial({ color: lit.has(i) ? PICK : WIRE }));
      m.position.set(...local(p)); group.add(m);
    });
    if (S.mode === 'faces') {
      const list = [...lit].filter((i) => shape.f[i]);
      if (list.length) {
        const fill = new THREE.Mesh(geo(trisOf({ v: shape.v, f: list.map((i) => shape.f[i]) }).flat()), new THREE.MeshBasicMaterial({ color: PICK, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        fill.renderOrder = 20; group.add(fill);
      }
    }
    if (!v().scene.children.some((o) => o.isLight)) group.add(new THREE.AmbientLight(0xffffff, 1.5));
    v().scene.add(group);
    v().render();
  }

  // ---- messages ----
  const say = (e) => host.status(e.key ? t(e.key, e.fill || {}) : String(e.message || e), true);
  function showTip(x, y, text, bad) {
    if (!tip) {
      tip = el('div', { className: 'bc-massdrag-tip', role: 'status', 'data-massfree-tip': '' });
      tip.style.cssText = 'position:fixed;z-index:2000;pointer-events:none;padding:4px 8px;border-radius:4px;font-size:13px;white-space:nowrap;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3)';
      document.body.appendChild(tip);
    }
    tip.textContent = text; tip.style.background = bad ? '#8a1f1c' : '#1f2933';
    tip.style.left = Math.min(x + 16, window.innerWidth - tip.offsetWidth - 4) + 'px'; tip.style.top = (y + 18) + 'px';
  }
  const hideTip = () => { tip?.remove(); tip = null; };

  // ---- the actions ----
  /** Run a tool; on success the new cage is committed. A shape that would not stay closed is refused and nothing changes. */
  function act(make, label, keep = true) {
    if (busy) return false;
    let next, note = '';
    try {
      const r = make();
      if (r.cage) { next = r.cage; if (r.split) note = t('massopt.free.split', { n: r.split }); } else next = r;
    } catch (e) { say(e); return false; }
    if (JSON.stringify(next) === JSON.stringify(cage)) return false;
    if (!keep) S.sel.clear();
    busy = true;
    Promise.resolve(host.commit(opt, next, label)).then((done) => { if (done && note) host.status(note); }).finally(() => { busy = false; });
    return true;
  }
  const degrees = (text) => /°|deg/i.test(text);
  function taperArgs(text) {
    const n = Number(String(text).replace(',', '.').replace(/%|°|deg/gi, '').trim());
    return degrees(text) ? { angle: n } : { percent: n };
  }
  const length = (text) => parseLen(String(text), U());
  const picked = () => { if (!S.sel.size) { host.status(t('model.err.massfree.pick'), true); return false; } return true; };
  const facesOnly = () => { if (S.mode !== 'faces') { host.status(t('massopt.free.facesonly'), true); return false; } return picked(); };
  function moveDelta(value, axis, list = [...S.sel]) {
    if (axis && axis !== 'auto' && AXES[axis]) return mul(AXES[axis], value);
    if (S.mode === 'faces') return T.faceMoveDelta(cage, list, value);
    return mul(AXES.z, value);
  }
  function apply(text) {
    if (!(S.tool === 'move' ? picked() : facesOnly())) return;
    const value = S.tool === 'taper' ? null : length(text);
    if (value !== null && !Number.isFinite(value)) { host.status(t('model.err.massfree.value'), true); return; }
    if (S.tool === 'move') act(() => T.move(cage, selection(), moveDelta(value, S.axis)), 'move');
    else if (S.tool === 'extrude') act(() => T.extrude(cage, [...S.sel], value), 'extrude');
    else if (S.tool === 'inset') act(() => T.inset(cage, [...S.sel], value, { region: S.region }), 'inset');
    else act(() => T.taper(cage, [...S.sel], taperArgs(text)), 'taper');
  }
  function subdivide(step) {
    if (step > 0 && S.mode === 'faces' && S.sel.size) { act(() => T.splitFaces(cage, [...S.sel]), 'splitfaces', false); return; }
    if (step < 0 && !cage.level) { host.status(t('massopt.free.level0'), true); return; }
    act(() => T.setLevel(cage, cage.level + step), step > 0 ? 'smoother' : 'rougher');
  }
  function sharp() {
    if (S.mode !== 'edges' || !S.sel.size) { host.status(t('model.err.massfree.pickedge'), true); return; }
    act(() => T.toggleSharp(cage, [...S.sel]), 'sharp');
  }

  // ---- the strip ----
  const valueText = () => S.values[S.tool] ?? (S.tool === 'taper' ? FIRST.taper + '%' : fmtLen(FIRST[S.tool], U()));
  function buildStrip() {
    strip?.remove(); strip = null;
    if (!on) return;
    const b = (label, attr, fn, pressed = null, val = '') => el('button', { type: 'button', className: (pressed ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', [attr]: val, ...(pressed === null ? {} : { 'aria-pressed': String(pressed) }), onClick: fn }, label);
    const modes = ['faces', 'edges', 'points'].map((m) => b(t('massopt.free.mode.' + m), 'data-massfree-mode', () => { if (S.mode !== m) { S.mode = m; S.sel.clear(); hover = null; if (m !== 'faces') S.tool = 'move'; buildStrip(); draw(); } }, S.mode === m, m));
    const tools = ['move', 'extrude', 'inset', 'taper'].map((k) => { const x = b(t('massopt.free.tool.' + k), 'data-massfree-tool', () => { S.tool = k; buildStrip(); }, S.tool === k, k); x.disabled = k !== 'move' && S.mode !== 'faces'; return x; });
    const input = el('input', { className: 'bc-input', 'data-massfree-value': '', 'aria-label': t('massopt.free.value.' + S.tool), size: 8, value: valueText() });
    input.style.width = '8em';
    input.addEventListener('input', () => { S.values[S.tool] = input.value; });
    input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); apply(input.value); } else if (ev.key === 'Escape') input.blur(); });
    const rows = [el('div', { className: 'bc-find-row' }, ...modes, el('span', { style: 'width:12px' }), ...tools)];
    const second = [el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('massopt.free.value.' + S.tool)), input), b(t('massopt.free.apply'), 'data-massfree-apply', () => apply(input.value))];
    if (S.tool === 'move') {
      const sel = el('select', { className: 'bc-input', 'data-massfree-axis': '', 'aria-label': t('massopt.free.axis') }, ['auto', 'x', 'y', 'z'].map((a) => el('option', { value: a, selected: a === S.axis }, a === 'auto' ? t(S.mode === 'faces' ? 'massopt.free.axis.face' : 'massopt.free.axis.auto') : a.toUpperCase())));
      sel.addEventListener('change', () => { S.axis = sel.value; });
      sel.style.width = 'auto';
      second.push(el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('massopt.free.axis')), sel));
    }
    if (S.tool === 'inset') {
      const c = el('input', { type: 'checkbox', 'data-massfree-region': '' });
      c.checked = S.region; c.addEventListener('change', () => { S.region = c.checked; });
      second.push(el('label', { className: 'bc-check' }, c, ' ' + t('massopt.free.region')));
    }
    rows.push(el('div', { className: 'bc-find-row' }, ...second));
    rows.push(el('div', { className: 'bc-find-row' }, b(t('massopt.free.subdivide.up'), 'data-massfree-up', () => subdivide(1)), b(t('massopt.free.subdivide.down'), 'data-massfree-down', () => subdivide(-1)),
      el('span', { className: 'bc-sub', 'data-massfree-level': '' }, t('massopt.free.level', { n: cage.level })), b(t('massopt.free.sharp'), 'data-massfree-sharp', sharp), b(t('massopt.free.done'), 'data-massfree-done', stop)));
    strip = el('div', { className: 'bc-massfree-strip', 'data-massfree-strip': opt.guid, role: 'toolbar', 'aria-label': t('massopt.free.strip') }, ...rows);
    strip.style.cssText = 'position:absolute;left:8px;top:8px;z-index:30;display:flex;flex-direction:column;gap:4px;padding:6px 8px;border-radius:6px;background:var(--bc-panel, var(--panel, #fff));color:var(--ink, inherit);border:1px solid rgba(127,127,127,.4);box-shadow:0 2px 10px rgba(0,0,0,.25);font-size:13px';
    for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'wheel', 'contextmenu']) strip.addEventListener(type, (e) => e.stopPropagation());
    for (const row of rows) row.style.cssText = 'margin:0;flex-wrap:wrap;align-items:center;gap:4px';
    for (const label of strip.querySelectorAll('label')) label.style.cssText += ';display:flex;width:auto;align-items:center;gap:4px;margin:0';
    // over the top left corner of the part of the view that shows: a toolbar may lie over the canvas' upper part
    const cr = on.canvas.getBoundingClientRect();
    let top = cr.top;
    for (let y = cr.top + 2; y < cr.top + cr.height / 2; y += 4) if (document.elementFromPoint(cr.left + 40, y) === on.canvas) { top = y; break; }
    strip.style.maxWidth = Math.max(280, Math.min(640, on.canvas.clientWidth - 100)) + 'px';
    on.parent.appendChild(strip);
    const sr = strip.getBoundingClientRect();
    strip.style.left = (8 + cr.left + 8 - sr.left) + 'px'; strip.style.top = (8 + top + 8 - sr.top) + 'px';
  }

  // ---- pointer ----
  function figures(shape, force = false) {
    const now = performance.now();
    if (!force && now - lastFigures < 150) return;
    lastFigures = now;
    host.figures(opt.guid, shape ? measureCage(shape, opt.floorHeight || 3200) : null);
  }
  const step = () => (isMetric(U()) ? 10 : 12.7);
  const round = (x) => Math.round(x / step()) * step();
  function pixelSize(point) {
    const c = v().camera, depth = c.position.distanceTo(toScene(point));
    return 2 * depth * Math.tan((c.fov || 45) * Math.PI / 360) / (v().canvas.clientHeight || 1) * 1000 / (c.zoom || 1);
  }
  /** The tool applied for where the pointer is now -> { cage, words } | { error }. */
  function result() {
    const dx = drag.x - drag.x0, dy = drag.y - drag.y0, r = ray(drag.x, drag.y);
    const along = (dir) => {
      const s = alongNormal(r.o, r.d, drag.point, dir);
      return s !== null && drag.s0.o ? s - alongNormal(drag.s0.o, drag.s0.d, drag.point, dir) : -dy * pixelSize(drag.point);
    };
    try {
      if (S.tool === 'taper') {
        const from = Math.max(8, Math.hypot(drag.x0 - drag.mid.x, drag.y0 - drag.mid.y));
        const percent = Math.max(1, Math.round(100 * Math.hypot(drag.x - drag.mid.x, drag.y - drag.mid.y) / from));
        return { cage: T.taper(cage, [...S.sel], { percent }), words: t('massopt.free.tip.taper', { n: percent }), label: 'taper' };
      }
      if (S.tool === 'inset') {
        const d = round(Math.hypot(dx, dy) * pixelSize(drag.point));
        return { cage: d < 1 ? null : T.inset(cage, [...S.sel], d, { region: S.region }), words: t('massopt.drag.move', { dist: fmtLen(d, U()) }), label: 'inset' };
      }
      if (S.tool === 'move' && S.mode !== 'faces') {
        let axis = S.axis;
        if (axis === 'auto') {   // the axis whose picture on the screen lies nearest the drag
          const F = frame(), p0 = screenPoint(drag.point, F), size = Math.max(1000, pixelSize(drag.point) * 100);
          let best = -1;
          for (const [k, a] of Object.entries(AXES)) {
            const q = screenPoint(add(drag.point, mul(a, size)), F), ex = q.x - p0.x, ey = q.y - p0.y, L = Math.hypot(ex, ey);
            if (L < 12) continue;   // seen end on
            const fit = Math.abs(ex * dx + ey * dy) / (L * (Math.hypot(dx, dy) || 1));
            if (fit > best) { best = fit; axis = k; }
          }
        }
        const d = round(along(AXES[axis] || AXES.z)), got = d ? T.move(cage, selection(), mul(AXES[axis] || AXES.z, d)) : null;
        return { cage: got?.cage || null, split: got?.split, words: (axis || 'z').toUpperCase() + ' ' + fmtLen(d, U()), label: 'move' };
      }
      const n = S.axis !== 'auto' && S.tool === 'move' ? AXES[S.axis] : unit([...S.sel].reduce((s, i) => add(s, faceNormalOf(cage, i)), [0, 0, 0]));
      const d = round(along(n));
      if (!d) return { cage: null, words: t('massopt.drag.move', { dist: fmtLen(0, U()) }) };
      if (S.tool === 'extrude') return { cage: T.extrude(cage, [...S.sel], d), words: t('massopt.drag.move', { dist: fmtLen(d, U()) }), label: 'extrude' };
      const got = T.move(cage, selection(), mul(n, d));
      return { cage: got.cage, split: got.split, words: t('massopt.drag.move', { dist: fmtLen(d, U()) }), label: 'move' };
    } catch (e) { return { error: e.key ? t(e.key, e.fill || {}) : String(e.message || e) }; }
  }
  function preview() {
    const res = result();
    drag.res = res;
    draw(res.cage || cage, null);
    if (res.cage) figures(res.cage);
    showTip(drag.x, drag.y, res.error || res.words, !!res.error);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) <= SLACK) return;
    drag.moved = true;
    preview();
  }
  const unhook = () => { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', cancel, true); window.removeEventListener('pointermove', boxMove, true); window.removeEventListener('pointerup', boxUp, true); };
  function end(commit) {
    const d = drag;
    if (!d) return;
    unhook();
    drag = null; hideTip();
    const res = commit && d.moved ? d.res : null;
    if (res?.error) host.status(res.error, true);
    let done = false;
    if (res?.cage) done = act(() => (res.split ? { cage: res.cage, split: res.split } : res.cage), res.label);
    if (!done) { figures(cage, true); draw(); }
    buildStrip();
  }
  function up(e) { if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; if (drag.moved) drag.res = result(); end(true); } }
  function cancel(e) { if (drag && e.pointerId === drag.id) end(false); }

  // ---- the box ----
  function boxMove(e) {
    if (!box) return;
    box.x = e.clientX; box.y = e.clientY;
    const s = box.div.style;
    s.left = Math.min(box.x, box.x0) + 'px'; s.top = Math.min(box.y, box.y0) + 'px'; s.width = Math.abs(box.x - box.x0) + 'px'; s.height = Math.abs(box.y - box.y0) + 'px';
  }
  function boxUp() {
    if (!box) return;
    const b = box;
    box = null; b.div.remove(); unhook();
    const x0 = Math.min(b.x, b.x0), x1 = Math.max(b.x, b.x0), y0 = Math.min(b.y, b.y0), y1 = Math.max(b.y, b.y0), F = frame(), eye = ray((x0 + x1) / 2, (y0 + y1) / 2);
    for (const item of items()) {
      if (S.mode === 'faces' && dot(faceNormalOf(cage, item), eye.d) >= 0) continue;   // only the faces turned to the eye
      if (pointsOf(item).every((i) => { const q = screenPoint(cage.v[i], F); return q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1; })) S.sel.add(item);
    }
    draw();
  }

  const free = () => { const w = v(); return !w.walk && !w.measuring && !w.placing && !w.walkPick; };
  function down(e) {
    if (e.button !== 0 || e.target !== v().canvas || !free()) return;
    if (drag || busy) { e.stopPropagation(); e.preventDefault(); return; }
    const hit = pick(e.clientX, e.clientY);
    if (!hit) {
      if (!e.shiftKey) return;   // off the mass: the view turns as ever
      e.stopPropagation(); e.preventDefault();
      const div = el('div', { 'data-massfree-box': '' });
      div.style.cssText = 'position:fixed;z-index:2000;pointer-events:none;border:1px dashed #f08c00;background:rgba(240,140,0,.12)';
      document.body.appendChild(div);
      box = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, div };
      window.addEventListener('pointermove', boxMove, true); window.addEventListener('pointerup', boxUp, true);
      return;
    }
    e.stopPropagation(); e.preventDefault();
    if (e.shiftKey) { if (S.sel.has(hit.item)) S.sel.delete(hit.item); else S.sel.add(hit.item); draw(); return; }
    if (!S.sel.has(hit.item)) { S.sel.clear(); S.sel.add(hit.item); }
    const r = ray(e.clientX, e.clientY), F = frame(), ids = T.selPoints(cage, selection());
    drag = { id: e.pointerId, point: hit.point, s0: r, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, mid: screenPoint(avg(ids.map((i) => cage.v[i])), F) };
    draw();
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', cancel, true);
  }
  function over(e) {
    if (drag || box || busy || e.buttons || !free()) return;
    const hit = pick(e.clientX, e.clientY), item = hit ? hit.item : null;
    v().canvas.style.cursor = hit ? 'pointer' : '';
    if (item !== hover) { hover = item; draw(); }
  }
  function key(e) {
    if (e.key !== 'Escape') return;
    if (!drag && (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || ''))) return;
    e.preventDefault(); e.stopPropagation();
    if (drag) { end(false); host.status(t('massopt.drag.cancelled')); } else stop();
  }

  function listen(yes) {
    const canvas = on?.canvas || v().canvas, parent = canvas.parentElement;
    const how = yes ? 'addEventListener' : 'removeEventListener';
    parent[how]('pointerdown', down, true);
    canvas[how]('pointermove', over);
    window[how]('keydown', key, true);
    on = yes ? { canvas, parent } : null;
  }
  /** The mass itself is hidden while it is edited: what is drawn here stands for it. */
  function hideMass(yes) {
    const view = v(), key_ = host.keyBase() + opt.id;
    if (!view?.vis) return;
    if (yes) view.vis.hide([key_]); else view.vis.unhide([key_]);
    view.applyVisibility?.();
  }
  function load(o) {
    opt = o;
    cage = cloneCage(o.cage);
    base = host.baseOf(o);
    const n = items();
    for (const i of [...S.sel]) if (!n.includes(i)) S.sel.delete(i);
  }
  function start(o) {
    if (on) stop();
    if (!v() || !o.cage) return false;
    S.sel.clear(); hover = null;
    ref = o.cage.v[0].slice(0, 2);
    load(o);
    listen(true);
    v().holdView = true;
    hideMass(true);
    buildStrip(); draw();
    host.changed();
    return true;
  }
  function stop() {
    if (!on) return;
    end(false);
    box?.div.remove(); box = null; unhook();
    listen(false);
    if (v()) v().holdView = false;
    hideMass(false);
    clear(); hideTip(); strip?.remove(); strip = null; hover = null; opt = null; cage = null;
    if (v()) { v().canvas.style.cursor = ''; v().render(); }
    host.changed();
  }
  /** After an edit, undo or another file: the same mass read again, or the editing ends. */
  function refresh(sets) {
    if (!on || drag) return;
    const o = sets.flatMap((s) => s.options).find((x) => x.guid === opt.guid);
    if (!o?.cage || on.canvas !== v()?.canvas) { stop(); return; }
    load(o);
    hover = null;
    hideMass(true);
    buildStrip(); draw();
  }
  /** Tests: where an item's middle is on the screen. */
  function screenOf(mode, item) {
    const ids = mode === 'points' ? [item] : mode === 'edges' ? String(item).split(',').map(Number) : cage.f[item];
    return screenPoint(avg(ids.map((i) => cage.v[i])));
  }
  return { start, stop, refresh, screenOf, apply, get guid() { return on ? opt.guid : ''; }, get state() { return on ? { mode: S.mode, tool: S.tool, sel: [...S.sel], level: cage.level, cage: cloneCage(cage), dragging: !!drag, error: drag?.res?.error || '', busy } : null; }, options: S };
}
