/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-bim-drag.js — the point loads of the Analysis tab as handles on their members in the 3D view (0.15 MW.547).
 * A handle is a button laid over the canvas, so it takes the pointer before the camera and the element pick do: a drag
 * never moves the beam. The load slides along its member only and snaps to the ends, the middle, the thirds and round
 * distances of the display unit (frame-panel.js snapAlong); the distance field in the Loads list follows while it moves,
 * and letting go is one undo step. Escape puts it back.
 *
 *   mountPointDrag(host) → { refresh() }
 *   host = { viewer() → Viewer3D | null, shown() → bool, loads() → [{ case, i, was, a, p, name, L, dir, P, w0, w1 }]
 *            (w0, w1: the member's ends in the scene; f: the force's direction there, or null), commit(load, a), atText(a), lenText(mm), metric() → bool, status(text) }
 */
import * as THREE from 'three';
import { t } from './i18n.js';
import { snapAlong, snapStep } from './frame/frame-panel.js';

export function mountPointDrag(host) {
  let list = [], layer = null, raf = 0, drag = null, seen = '';
  const lerp = (l, a) => [0, 1, 2].map((k) => l.w0[k] + (l.w1[k] - l.w0[k]) * (l.L > 0 ? a / l.L : 0));
  const usable = (v) => !!v && host.shown() && !v.walk && !v.measuring && !v.placing && v.canvas.clientWidth > 0 && v.canvas.offsetParent !== null;
  function drop() { layer?.remove(); layer = null; seen = ''; }
  /** Where each handle sits now; drawn again only when the camera, the canvas or a load moved. */
  function place() {
    const v = host.viewer();
    if (!layer) return;
    if (!usable(v)) { layer.hidden = true; seen = ''; return; }
    layer.hidden = false;
    v.camera.updateMatrixWorld();
    const r = v.canvas.getBoundingClientRect(), o = layer.offsetParent?.getBoundingClientRect() || r;
    const sig = [r.left - o.left, r.top - o.top, r.width, r.height, ...v.camera.matrixWorld.elements, ...v.camera.projectionMatrix.elements, ...list.map((l) => l.now)].join(',');
    if (sig === seen) return;
    seen = sig;
    for (const [k, l] of list.entries()) {
      const b = layer.children[k], at = lerp(l, l.now), q = v.project(at);
      b.hidden = !q || q.x < r.left || q.x > r.right || q.y < r.top || q.y > r.bottom;
      if (b.hidden) continue;
      b.style.left = (q.x - o.left) + 'px';
      b.style.top = (q.y - o.top) + 'px';
      // the arrow's tail points back where the force comes from, as seen on screen
      const len = 0.15 * Math.hypot(...[0, 1, 2].map((i) => l.w1[i] - l.w0[i])), from = l.f && v.project(at.map((c, i) => c - l.f[i] * len));
      if (from && Math.hypot(from.x - q.x, from.y - q.y) > 1) b.style.setProperty('--fa-arrow', Math.atan2(q.x - from.x, from.y - q.y) * 180 / Math.PI + 'deg');
    }
  }
  function loop() { raf = 0; if (!layer) return; place(); raf = requestAnimationFrame(loop); }

  /** The distance along the member nearest the pointer's ray (mm), or null when the member is seen end on. */
  function along(v, l, e) {
    const r = v.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    v.camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    const p0 = new THREE.Vector3(...l.w0), u = new THREE.Vector3(...l.w1).sub(p0), d = ray.ray.direction, w = p0.clone().sub(ray.ray.origin);
    const a = u.dot(u), b = u.dot(d), c = d.dot(d), den = a * c - b * b;
    if (!(den > 1e-6 * a * c)) return null;
    return Math.max(0, Math.min(1, (b * d.dot(w) - c * u.dot(w)) / den)) * l.L;
  }
  function show(l, a) {
    l.now = a;
    for (const input of document.querySelectorAll('[data-fa-point-at="' + CSS.escape(l.case + ':' + l.i) + '"]')) input.value = host.atText(a);
  }
  function start(key, e) {
    const v = host.viewer();
    if (e.button !== 0 || drag || !usable(v)) return;
    e.preventDefault(); e.stopPropagation();
    document.activeElement?.blur?.();   // a distance being typed is taken first, then the drag starts from it
    const k = list.findIndex((x) => x.case + ':' + x.i === key), l = list[k];
    if (!l) return;
    const button = layer.children[k], id = e.pointerId, at = { x: e.clientX, y: e.clientY };
    let moved = false;
    drag = { key };
    button.classList.add('dragging');
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      ev.preventDefault();
      if (!moved && Math.hypot(ev.clientX - at.x, ev.clientY - at.y) < 3) return;   // a click leaves the load where it is
      moved = true;
      const s = along(v, l, ev), q0 = v.project(l.w0), q1 = v.project(l.w1);
      if (s === null || !q0 || !q1) return;
      const perPx = l.L / Math.max(1, Math.hypot(q1.x - q0.x, q1.y - q0.y));
      const snapped = snapAlong(s, l.L, { step: snapStep(perPx, host.metric()), tol: Math.min(10 * perPx, l.L / 14) });
      show(l, snapped.a);
      host.status(t('frame.ui.drag-at', { a: host.lenText(snapped.a), L: host.lenText(l.L) }));
    };
    const end = (commit) => {
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', cancel, true); window.removeEventListener('keydown', esc, true);
      button.classList.remove('dragging');
      drag = null;
      if (commit && moved && Math.abs(l.now - l.a) > 1e-6) host.commit(l, l.now);
      else show(l, l.a);
      refresh();
    };
    const up = (ev) => { if (ev.pointerId === id) end(true); };
    const cancel = (ev) => { if (ev.pointerId === id) end(false); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(false); } };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', cancel, true); window.addEventListener('keydown', esc, true);
  }

  /** After an edit, an undo, a unit change or the tab opening: the handles made again. Left alone while one is held. */
  function refresh() {
    if (drag) return;
    const v = host.viewer();
    const loads = v && host.shown() ? host.loads().slice(0, 300) : [];
    if (!loads.length) { list = []; drop(); if (raf) cancelAnimationFrame(raf); raf = 0; return; }
    list = loads.map((l) => ({ ...l, now: l.a }));
    drop();
    layer = document.createElement('div');
    layer.setAttribute('data-fa-load-handles', '');
    for (const l of list) {
      const b = document.createElement('button'), key = l.case + ':' + l.i;
      b.type = 'button';
      b.className = l.f ? 'fa-load-handle' : 'fa-load-handle no-arrow';   // a load along a member's own axes: no arrow
      b.setAttribute('data-fa-load-handle', key);
      b.title = t('frame.ui.drag-title', { p: Number((Math.abs(l.P) / 1000).toFixed(3)), name: l.name, a: host.lenText(l.a) });
      b.setAttribute('aria-label', b.title);
      b.addEventListener('pointerdown', (e) => start(key, e));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      layer.append(b);
    }
    v.canvas.parentElement.append(layer);
    place();
    if (!raf) raf = requestAnimationFrame(loop);
  }
  // tests: where each handle and its member's middle are on the page
  if (typeof window !== 'undefined') window.bimcraftLoadHandles = () => { const v = host.viewer(); return v ? list.map((l) => ({ key: l.case + ':' + l.i, name: l.name, L: l.L, a: l.now, at: v.project(lerp(l, l.now)), mid: v.project(lerp(l, l.L / 2)) })) : []; };
  return { refresh };
}
