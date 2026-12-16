/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-drag3d.js: Edit faces in the 3D view (MW.594). While on, the pointer over a face of the mass lights it; dragging moves
 * the face along its normal with the new shape drawn over the view; a distance typed during the drag is used exactly; Ctrl
 * pulls a copy of the face out as a new block; Esc cancels the drag (a second Esc ends the editing). A drag that starts off
 * a face is left alone, so the view still turns. The shape itself is mass-drag.js (on mass-faces.js); one drag = one commit.
 *
 *   const d = massDrag({ viewer, place(mmXYZ) -> scene [x,y,z], baseOf(option) -> z mm, status(text, bad), commit(option, solid, copy), keyBase(), changed() })
 *   d.start(option) / d.stop() / d.refresh(sets) / d.guid / d.screenOf(body, face) (tests) / d.state
 * `option` = one of mass-options.js readOptionSets, `solid` = what reshapeOption takes.
 */
import * as THREE from 'three';
import { t } from './i18n.js';
import { fmtArea, fmtLen, parseLen, getDisplayUnits, isMetric } from './model-units.js';
import { measure } from './mass-faces.js';
import { facesOf, pickFace, dragSolid, alongNormal } from './mass-drag.js';
import { solidOf } from './mass-options.js';

const SLACK = 4;            // px: a press that moves less than this is not a drag
const HOVER = 0x2f80ed, PREVIEW = 0x2f80ed, BAD = 0xd9534f;

export function massDrag(host) {
  let opt = null, solid = null, base = 0, hover = null, drag = null, group = null, tip = null, on = null, busy = false;
  const v = () => host.viewer();
  const units = () => getDisplayUnits();

  // ---- coordinates: mass mm (world xy, z from the mass's base) <-> scene ----
  const frame = () => {
    const o = [solid.ref[0], solid.ref[1], 0];
    const at = (x, y, z) => new THREE.Vector3(...host.place([x, y, base + z]));
    const p0 = at(o[0], o[1], 0), ex = at(o[0] + 1000, o[1], 0).sub(p0).divideScalar(1000), ey = at(o[0], o[1] + 1000, 0).sub(p0).divideScalar(1000), ez = at(o[0], o[1], 1000).sub(p0).divideScalar(1000);
    const M = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(p0);
    return { o, M, inv: M.clone().invert() };
  };
  /** The pointer's ray in mass mm. */
  function ray(x, y) {
    const r = v().sceneRay(x, y), F = frame();
    const a = new THREE.Vector3(...r.o), b = a.clone().add(new THREE.Vector3(...r.d));
    a.applyMatrix4(F.inv); b.applyMatrix4(F.inv);
    return { o: [a.x + F.o[0], a.y + F.o[1], a.z], d: [b.x - a.x, b.y - a.y, b.z - a.z] };
  }
  const toScene = (p) => { const F = frame(); return new THREE.Vector3(p[0] - F.o[0], p[1] - F.o[1], p[2]).applyMatrix4(F.M); };
  function screenPoint(p) {
    const c = v().camera, r = v().canvas.getBoundingClientRect();
    c.updateMatrixWorld();
    const q = toScene(p).project(c);
    return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height };
  }

  // ---- what is drawn over the view ----
  function clear() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    group.removeFromParent(); group = null;
  }
  function draw(list, { color, opacity, through }) {
    clear();
    if (!solid || !list.length) { v()?.render(); return; }
    const F = frame();
    group = new THREE.Group(); group.name = 'mass-drag'; group.matrixAutoUpdate = false; group.matrix.copy(F.M); group.matrixWorldNeedsUpdate = true;
    const tris = [], lines = [];
    for (const f of list) {
      const P = f.pts.map((q) => [q[0] - F.o[0], q[1] - F.o[1], q[2]]);
      // a face is flat: triangulate it in the two axes it spreads over
      const flat = Math.abs(f.n[2]) > 0.5;
      const two = P.map((q) => (flat ? new THREE.Vector2(q[0], q[1]) : new THREE.Vector2(q[0] * -f.n[1] + q[1] * f.n[0], q[2])));
      for (const tri of THREE.ShapeUtils.triangulateShape(two, [])) for (const i of tri) tris.push(...P[i]);
      P.forEach((q, i) => lines.push(...q, ...P[(i + 1) % P.length]));
    }
    const geo = (a) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    const fill = new THREE.Mesh(geo(tris), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: !through, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const edge = new THREE.LineSegments(geo(lines), new THREE.LineBasicMaterial({ color, depthTest: !through }));
    fill.renderOrder = 20; edge.renderOrder = 21;
    group.add(fill, edge);
    v().scene.add(group);
    v().render();
  }
  const sameFace = (a, b) => a && b && a.body === b.body && a.face === b.face;
  function light(hit) {
    if (sameFace(hit, hover) && group) return;
    hover = hit;
    draw(hit ? facesOf(solid).filter((f) => sameFace(f, hit)) : [], { color: HOVER, opacity: 0.35, through: false });
    v().canvas.style.cursor = hit ? 'grab' : '';
  }
  function showTip(x, y, text, bad) {
    if (!tip) {
      tip = document.createElement('div'); tip.className = 'bc-massdrag-tip'; tip.setAttribute('role', 'status'); tip.dataset.massdragTip = '';
      tip.style.cssText = 'position:fixed;z-index:2000;pointer-events:none;padding:4px 8px;border-radius:4px;font-size:13px;white-space:nowrap;background:#1f2933;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3)';
      document.body.appendChild(tip);
    }
    tip.textContent = text; tip.style.background = bad ? '#8a1f1c' : '#1f2933';
    tip.style.left = Math.min(x + 16, window.innerWidth - tip.offsetWidth - 4) + 'px'; tip.style.top = (y + 18) + 'px';
  }
  const hideTip = () => { tip?.remove(); tip = null; };

  // ---- the drag ----
  const step = () => (isMetric(units()) ? 10 : 12.7);
  function pointerDist(x, y) {
    const r = ray(x, y), s = alongNormal(r.o, r.d, drag.point, drag.n);
    if (s !== null && drag.s0 !== null) return s - drag.s0;
    // looking straight along the normal: up the screen pulls out, at the size of a pixel at that depth
    const c = v().camera, depth = c.position.distanceTo(toScene(drag.point));
    const mm = 2 * depth * Math.tan(c.fov * Math.PI / 360) / (v().canvas.clientHeight || 1) * 1000 / (c.zoom || 1);
    return (drag.y0 - y) * mm;
  }
  function distance() {
    const d = Math.round(pointerDist(drag.x, drag.y) / step()) * step();
    if (!drag.typed) return d;
    const value = parseLen(drag.typed.replace(',', '.').replace(/^-/, ''), units());
    if (!Number.isFinite(value)) return NaN;
    // a typed distance goes the way the face is being dragged; a leading minus pushes it in
    return drag.typed.startsWith('-') ? -value : value * (d < 0 ? -1 : 1);
  }
  function result() {
    const dist = distance();
    if (Number.isFinite(dist) && Math.abs(dist) < 0.5) return { dist: 0, solid: null };
    try { return { dist, solid: dragSolid(solid, drag.body, drag.face, dist, drag.copy) }; } catch (e) { return { dist, error: t(e.key || 'model.err.massface.shape') }; }
  }
  function preview() {
    const res = result(), U = units();
    drag.res = res;
    const said = Number.isFinite(res.dist) ? fmtLen(res.dist, U) : drag.typed;
    const words = [t(drag.copy ? 'massopt.drag.copy' : 'massopt.drag.move', { dist: said })];
    if (res.solid) {
      const m = measure(res.solid, opt.floorHeight || 3200), tops = res.solid.bodies.map((b) => b.z0 + b.h), bases = res.solid.bodies.map((b) => b.z0);
      words.push(t('massopt.drag.figures', { height: fmtLen(Math.max(...tops) - Math.min(...bases), U), gross: fmtArea(m.gross_m2 * 1e6, U) }));
      draw(facesOf(res.solid), { color: PREVIEW, opacity: 0.3, through: false });
    } else if (res.error) { words.push(res.error); draw(facesOf(solid), { color: BAD, opacity: 0.15, through: false }); }
    else draw(facesOf(solid), { color: PREVIEW, opacity: 0.15, through: false });
    showTip(drag.x, drag.y, words.join(' · '), !!res.error);
  }
  function hideMass(yes) {
    const view = v(), key = host.keyBase() + opt.id;
    if (!view.vis) return;
    if (yes) drag.hidden = view.vis.hide([key]) > 0;
    else if (drag.hidden) view.vis.unhide([key]);
    view.applyVisibility?.();
  }
  function begin() {
    drag.moved = true;
    v().canvas.style.cursor = 'grabbing';
    hideMass(true);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (e.ctrlKey || e.metaKey) drag.copy = true;   // once Ctrl, the drag stays a copy (so it can be let go to type)
    if (!drag.moved && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) <= SLACK) return;
    if (!drag.moved) begin();
    preview();
  }
  function end(commit) {
    const d = drag;
    if (!d) return;
    window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', cancel, true);
    let res = null;
    if (commit && d.moved) res = result();
    if (d.moved) hideMass(false);
    drag = null; hover = null;
    hideTip(); clear();
    v().canvas.style.cursor = '';
    if (res?.error) host.status(res.error, true);
    else if (res?.solid) {
      busy = true;
      Promise.resolve(host.commit(opt, res.solid, d.copy)).finally(() => { busy = false; });
    }
    v().render();
  }
  function up(e) { if (drag && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; end(true); } }
  function cancel(e) { if (drag && e.pointerId === drag.id) end(false); }

  const free = () => { const w = v(); return !w.walk && !w.measuring && !w.placing && !w.walkPick; };
  function down(e) {
    if (e.button !== 0 || e.target !== v().canvas || !free()) return;
    if (drag || busy) { e.stopPropagation(); e.preventDefault(); return; }
    const r = ray(e.clientX, e.clientY), hit = pickFace(solid, r.o, r.d);
    if (!hit) return;   // off a face: the view turns as ever
    e.stopPropagation(); e.preventDefault();
    const n = facesOf(solid).find((f) => sameFace(f, hit)).n;
    drag = { id: e.pointerId, body: hit.body, face: hit.face, point: hit.point, n, s0: alongNormal(r.o, r.d, hit.point, n), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, copy: e.ctrlKey || e.metaKey, typed: '', moved: false };
    light(hit);
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', cancel, true);
  }
  function over(e) {
    if (drag || busy || e.buttons || !free()) return;
    const r = ray(e.clientX, e.clientY);
    light(pickFace(solid, r.o, r.d));
  }
  function key(e) {
    if (e.key === 'Escape') {
      if (!drag && (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select'))) return;
      e.preventDefault(); e.stopPropagation();
      if (drag) { end(false); host.status(t('massopt.drag.cancelled')); } else stop();
      return;
    }
    if (!drag) return;
    if (e.key === 'Control' || e.key === 'Meta') { drag.copy = true; if (drag.moved) preview(); return; }
    let typed = drag.typed;
    if (e.key === 'Backspace') typed = typed.slice(0, -1);
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (drag.moved) end(true); return; }
    else if (/^[0-9.,'"\/ mcftin-]$/.test(e.key)) typed += e.key;
    else return;
    e.preventDefault(); e.stopPropagation();
    drag.typed = typed.slice(0, 24);
    if (!drag.moved) begin();
    preview();
  }

  function listen(yes) {
    const canvas = on?.canvas || v().canvas, parent = canvas.parentElement;
    const how = yes ? 'addEventListener' : 'removeEventListener';
    parent[how]('pointerdown', down, true);
    canvas[how]('pointermove', over);
    window[how]('keydown', key, true);
    on = yes ? { canvas } : null;
  }
  function load(o) {
    opt = o;
    const s = solidOf(o), bodies = s.bodies || [s];
    solid = { bodies, ref: bodies[0].pts[0].slice() };
    base = host.baseOf(o);
  }
  function start(o) {
    if (on) stop();
    if (!v()) return false;
    load(o);
    listen(true);
    host.changed();
    return true;
  }
  function stop() {
    if (!on) return;
    end(false);
    listen(false);
    clear(); hideTip(); hover = null; opt = null; solid = null;
    if (v()) { v().canvas.style.cursor = ''; v().render(); }
    host.changed();
  }
  /** After an edit, undo or another file: the same mass read again, or the editing ends. */
  function refresh(sets) {
    if (!on || drag) return;
    const o = sets.flatMap((s) => s.options).find((x) => x.guid === opt.guid);
    if (!o || on.canvas !== v()?.canvas) { stop(); return; }
    load(o);
    clear(); hover = null; v().render();
  }
  /** Tests: where a face's middle is on the screen. */
  function screenOf(body, face) {
    const f = facesOf(solid).find((x) => x.body === body && x.face === face);
    if (!f) return null;
    const c = [0, 1, 2].map((i) => f.pts.reduce((s, p) => s + p[i], 0) / f.pts.length);
    const q0 = screenPoint(c);
    return { ...q0, mesh: v().hitAt(q0.x, q0.y)?.id ?? null, key: host.keyBase() + opt.id, out: screenPoint([c[0] + f.n[0] * 3000, c[1] + f.n[1] * 3000, c[2] + f.n[2] * 3000]), n: f.n, hit: (() => { const q = screenPoint(c), r = ray(q.x, q.y); return pickFace(solid, r.o, r.d); })() };
  }
  return { start, stop, refresh, screenOf, get viewer() { return v(); }, get guid() { return on ? opt.guid : ''; }, get state() { return drag ? { body: drag.body, face: drag.face, copy: drag.copy, typed: drag.typed, dist: drag.res?.dist, error: drag.res?.error || '' } : null; } };
}
