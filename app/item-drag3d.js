/* SPDX-License-Identifier: Apache-2.0 */
/**
 * item-drag3d.js: drag a placed library item or block in the 3D view (MW.637, lane 2). The item is the one selected; the press must
 * land on it, and nothing may be placed, measured or walked. A press that moves less than 4 px stays a click (selects as before),
 * and a drag that starts off the selected item turns the view, as ever. Past 4 px the view is held and the item slides over its own
 * plane: the level plane at its height when flat, its face plane when tilted. Its box is drawn as the ghost; the connector pull is
 * applied on each move as the plan drag applies it (block-connect.js pullFor for a flat item, pullPlane for a tilted one; Alt: free).
 * Releasing writes the move (and the join) as one change, one undo step; Esc gives the drag up and nothing changes.
 * One selected item moves (the plan drag does the same: it takes only a single pick).
 *
 *   const d = mountItemDrag3d({ viewer(), keyBase(), blocks() -> readBlocks state, model(sceneXYZ) -> mm, scene(mmXYZ) -> scene, reach(), alt(),
 *                               status(text, bad), commit(move, join, info) -> Promise, pinned(item) -> {key, fill} | null })
 *   d.state → the drag now (tests), d.cancel()
 */
import { t } from './i18n.js';
import { faceFrame, boxCorners, rotZ, cleanNormal } from './face-host.js';
import { pullFor, pullPlane } from './block-connect.js';

const SLACK = 4, D2R = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function mountItemDrag3d(host) {
  let cand = null, drag = null, busy = false, why = '';   // why: the last press that did not start a drag (tests)
  const v = () => host.viewer();
  const free = () => { const w = v(); return !!w && !w.walk && !w.measuring && !w.placing && !w.walkPick && !host.placing(); };

  /** The pointer's ray in the model's axes (mm). */
  function ray(x, y) {
    const r = v().sceneRay(x, y), a = host.model(r.o), b = host.model([r.o[0] + r.d[0], r.o[1] + r.d[1], r.o[2] + r.d[2]]);
    return { o: a, d: sub(b, a) };
  }
  /** Where the ray meets the plane through `p` with normal `n`; null when it runs along it or behind the eye. */
  function onPlane(r, p, n) {
    const den = dot(r.d, n);
    if (Math.abs(den) < 1e-9) return null;
    const s = dot(sub(p, r.o), n) / den;
    return s > 0 ? [r.o[0] + r.d[0] * s, r.o[1] + r.d[1] * s, r.o[2] + r.d[2] * s] : null;
  }
  /** The item's box in its own axes, from the drawn triangles of its element. */
  function boxOf(it, key) {
    const f = it.frame, X = f.x, Z = f.z, Y = cross(Z, X), b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
    for (const m of v().meshes || []) {
      const ids = m.userData.triIds, idx = m.geometry.index?.array, pos = m.geometry.attributes.position;
      if (!ids || !idx || !pos) continue;
      m.updateMatrixWorld();
      const e = m.matrixWorld.elements;
      for (let k = 0; k < Math.min(ids.length, m.userData.nSolid ?? ids.length); k++) {
        if (ids[k] !== key) continue;
        for (let j = 0; j < 3; j++) {
          const i = idx[3 * k + j], px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
          const q = host.model([e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]]), d = sub(q, f.o);
          const lx = dot(d, X), ly = dot(d, Y), lz = dot(d, Z);
          b.x0 = Math.min(b.x0, lx); b.x1 = Math.max(b.x1, lx); b.y0 = Math.min(b.y0, ly); b.y1 = Math.max(b.y1, ly); b.z0 = Math.min(b.z0, lz); b.z1 = Math.max(b.z1, lz);
        }
      }
    }
    return b.x1 > b.x0 ? b : { x0: -200, y0: -200, z0: 0, x1: 200, y1: 200, z1: 400 };
  }
  const plan = (n) => faceFrame(n, 0);
  const turnAbout = (X, n) => { const B = plan(n); return Math.atan2(dot(X, B.y), dot(X, B.x)) / D2R; };
  const about = (X, n, deg) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R), k = cross(n, X); return [0, 1, 2].map((i) => X[i] * c + k[i] * s); };

  function selectedItem() {
    const w = v();
    if (!w || w.selection?.size !== 1) return null;
    const key = [...w.selection][0];
    const state = host.blocks();
    const it = state.items.find((x) => host.keyBase() + x.id === key);
    return it?.frame ? { it, key, state } : null;
  }

  function down(e) {
    cand = null;
    why = e.button !== 0 ? 'button' : e.pointerType === 'touch' ? 'touch' : e.target !== v()?.canvas ? 'target' : !free() ? 'busy view' : drag ? 'dragging' : busy ? 'committing' : '';
    if (why) return;
    const sel = selectedItem();
    if (!sel) { why = 'no single placed item selected'; return; }
    const hit = v().hitAt(e.clientX, e.clientY);
    if (!hit || hit.id !== sel.key) { why = 'press off the selected item (hit ' + (hit ? hit.id : 'nothing') + ', selected ' + sel.key + ', at ' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + ')'; return; }   // off the selected item: the view turns
    const cam = v().camera, tg = v().controls.target;
    cand = { ...sel, id: e.pointerId, x0: e.clientX, y0: e.clientY, cam: cam.position.clone(), target: tg.clone(), zoom: cam.zoom };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', cancelEvt, true);
  }
  function begin(e) {
    const c = cand, it = c.it, n = it.tilted ? cleanNormal(it.frame.z) : [0, 0, 1];
    const pinned = host.pinned(it);
    if (pinned) { host.status(t(pinned.key, pinned.fill || {}), true); stopListening(); cand = null; return false; }   // the view turns as before
    const p0 = onPlane(ray(c.x0, c.y0), it.frame.o, n);
    if (!p0) { stopListening(); cand = null; return false; }
    const w = v();
    w.controls.enabled = false;   // from here the view is held: back to where the press found it
    w.camera.position.copy(c.cam); w.controls.target.copy(c.target); w.camera.zoom = c.zoom; w.camera.updateProjectionMatrix(); w.controls.update();
    drag = { ...c, n, p0, box: boxOf(it, c.key), turn0: turnAbout(it.frame.x, n), to: null };
    cand = null;
    w.canvas.style.cursor = 'grabbing';
    return true;
  }
  /** Where the item goes for a pointer at (x, y): the move as moveItems takes it, its frame for the ghost, the pull. */
  function target(x, y, alt) {
    const d = drag, it = d.it, f = it.frame, p = onPlane(ray(x, y), f.o, d.n);
    if (!p) return null;
    const delta = sub(p, d.p0), reach = host.reach();
    if (!it.tilted) {
      // the plan drag's own pull, in the storey's plan axes (a storey turned against the model's axes: the delta turns with it)
      const a = (it.rot - it.wrot) * D2R, c = Math.cos(a), s = Math.sin(a), dx = delta[0] * c - delta[1] * s, dy = delta[0] * s + delta[1] * c;
      let x2 = it.x + dx, y2 = it.y + dy, rot = it.rot, z = it.z, pull = null;
      if (!alt && it.connectors.length && reach > 0) {
        const r = pullFor(d.state, { guid: it.guid, connectors: it.connectors, x: x2, y: y2, rot, z: it.z, storey: it.storey }, reach, 'plan');
        if (r) { x2 = r.placement.x; y2 = r.placement.y; rot = r.placement.rot; if (Number.isFinite(r.placement.z)) z = r.placement.z; pull = r; }
      }
      const ba = -a, bc = Math.cos(ba), bs = Math.sin(ba), mx = (x2 - it.x) * bc - (y2 - it.y) * bs, my = (x2 - it.x) * bs + (y2 - it.y) * bc;
      const o = [f.o[0] + mx, f.o[1] + my, f.o[2] + (z - it.z)], X = rotZ(f.x, rot - it.rot);
      return { move: { guid: it.guid, x: x2, y: y2, rot, ...(pull && Number.isFinite(pull.placement.z) ? { z } : {}) }, o, frame: { x: X, y: cross([0, 0, 1], X), z: [0, 0, 1] }, pull, mark: pull ? [f.o[0] + (pull.mark[0] - it.x) * bc - (pull.mark[1] - it.y) * bs, f.o[1] + (pull.mark[0] - it.x) * bs + (pull.mark[1] - it.y) * bc, o[2]] : null, moved: Math.hypot(mx, my) };
    }
    let o = [f.o[0] + delta[0], f.o[1] + delta[1], f.o[2] + delta[2]], X = f.x, dturn = 0, pull = null;
    if (!alt && it.connectors.length && reach > 0) {
      const r = pullPlane(d.state, { guid: it.guid, connectors: it.connectors, origin: o, z: d.n, turn: d.turn0 }, reach);
      if (r) { pull = r; o = r.origin; dturn = r.turn - d.turn0; X = about(f.x, d.n, dturn); }
    }
    const a = (it.rot - it.wrot) * D2R, c = Math.cos(a), s = Math.sin(a), mv = sub(o, f.o);
    return { move: { guid: it.guid, x: it.x + mv[0] * c - mv[1] * s, y: it.y + mv[0] * s + mv[1] * c, z: it.z + mv[2], ...(dturn ? { dturn } : {}) }, o, frame: { x: X, y: cross(d.n, X), z: d.n }, pull, mark: pull ? pull.mark : null, moved: Math.hypot(...mv) };
  }
  function show(tg) {
    const w = v();
    if (!tg) { w.setGhost(null); w.setPlanOverlay?.(null); return; }
    w.setGhost(boxCorners(tg.o, tg.frame, drag.box).map((q) => host.scene(q)));
    if (tg.mark) { const p = host.scene(tg.mark), k = Math.abs(host.scene([tg.mark[0] + 80, tg.mark[1], tg.mark[2]])[0] - p[0]) || 0.08; w.setPlanOverlay?.({ marks: [[p[0], p[1], p[2], Math.max(k, 0.05)]] }); } else w.setPlanOverlay?.(null);
    host.status(tg.pull ? t('block.pull.to', { name: tg.pull.targetName || tg.pull.to.connector, connector: tg.pull.to.connector }) : t('item.drag3d.moving', { name: drag.it.name || '' }));
  }
  function move(e) {
    if (e.pointerId !== (drag || cand)?.id) return;
    if (cand) {
      if (Math.hypot(e.clientX - cand.x0, e.clientY - cand.y0) <= SLACK) return;
      if (!begin(e)) return;
    }
    if (!drag) return;
    e.stopPropagation();
    drag.x = e.clientX; drag.y = e.clientY;
    drag.to = target(e.clientX, e.clientY, e.altKey || host.alt());
    show(drag.to);
  }
  function stopListening() { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', cancelEvt, true); }
  function finish() {
    const w = v();
    stopListening();
    if (drag && w) { w.controls.enabled = true; w.canvas.style.cursor = ''; w.setGhost(null); w.setPlanOverlay?.(null); }
    drag = null; cand = null;
  }
  // The release is left to travel on: the view's orbit control saw the press and has to see the button go up, or the next pointer move would turn the view.
  function up(e) {
    if (e.pointerId !== (drag || cand)?.id) return;
    if (!drag) { stopListening(); cand = null; return; }   // a click: the view's own handler selects
    drag.to = target(e.clientX, e.clientY, e.altKey || host.alt()) || drag.to;
    const d = drag, to = d.to;
    finish();
    if (!to || to.moved < 0.5) return;
    busy = true;
    Promise.resolve(host.commit(to.move, to.pull ? { a: { item: d.it.guid, connector: to.pull.connector }, b: { item: to.pull.to.item, connector: to.pull.to.connector } } : null, d.it)).finally(() => { busy = false; });
  }
  function cancelEvt(e) { if (e.pointerId === (drag || cand)?.id) cancel(); }
  function cancel() {
    const had = !!drag, w = v();
    if (had && w) {   // the button may still be down: the view stays held until it is let go
      const hold = w.controls;
      finish(); hold.enabled = false;
      window.addEventListener('pointerup', () => { hold.enabled = true; }, { capture: true, once: true });
      host.status(t('item.drag3d.cancelled'));
    } else finish();
  }
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) { e.preventDefault(); e.stopPropagation(); cancel(); } }, true);
  return { cancel, get why() { return why; }, get state() { return drag ? { moving: true, name: drag.it.name, pull: !!drag.to?.pull, tilted: drag.it.tilted } : cand ? { moving: false } : null; } };
}
