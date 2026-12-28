/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-figures.js (MW.1599): in a shared session, the people who are walking are drawn as figures with their names, with
 * legs and arms that swing as they go and a hand that takes a door's handle. The maths is walk-hands.js.
 *
 *   mountWalkFigures(client, app) → detach()     app = window.bimcraftLive ({ viewer }); app.figures = the api while mounted
 *   makeArm(color, overlay) · placeArm(arm, shoulder, elbow, hand) · placeOwnArm(arm, camera, handle, w) · dropArm(arm)
 *
 * A figure is only in the 3D scene: it is not selected, snapped to, cut into a section fill, saved, scheduled or exported.
 * The walker sends `wk` in presence (feet, heading, speed, eye height, the hand); a window without this code ignores it.
 */
import * as THREE from 'three';
import { BODY, ARM, DELAY, STALE, HEARTBEAT, SEND_EVERY, SEND_USING, armPose, legSwing, sampleAt, wkBody, readWk } from './walk-hands.js';
import { personColour, cleanName } from './live-presence.js';
import { t } from './i18n.js';

const UP = new THREE.Vector3(0, 1, 0);
const SKIN = 0xc9a48a;

// ---- shapes (our own, low-poly) ---------------------------------------------------------------------------------------
function material(color, overlay) {
  const m = new THREE.MeshLambertMaterial({ color });
  if (overlay) { m.depthTest = false; m.depthWrite = false; m.transparent = true; }
  return m;
}
/** Upper arm, forearm and hand as three pieces; overlay = drawn in front of everything (the walker's own). */
export function makeArm(color, overlay = false, handColor = SKIN) {
  const group = new THREE.Group();
  const piece = (geo, c, order) => { const m = new THREE.Mesh(geo, material(c, overlay)); if (overlay) m.renderOrder = order; group.add(m); return m; };
  const upper = piece(new THREE.CylinderGeometry(0.05, 0.045, 1, 7), color, 100);
  const fore = piece(new THREE.CylinderGeometry(0.043, 0.034, 1, 7), color, 101);
  const hand = piece(new THREE.SphereGeometry(0.045, 8, 6), handColor, 102);
  return { group, upper, fore, hand };
}
function segment(mesh, a, b) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.scale.set(1, Math.max(1e-4, l), 1);
  if (l > 1e-6) mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l));
}
export function placeArm(arm, shoulder, elbow, hand) {
  segment(arm.upper, shoulder, elbow);
  segment(arm.fore, elbow, hand);
  arm.hand.position.set(hand[0], hand[1], hand[2]);
}
export function dropArm(arm) {
  arm.group.removeFromParent();
  for (const m of [arm.upper, arm.fore, arm.hand]) { m.geometry.dispose(); m.material.dispose(); }
}
/**
 * The walker's own arm: from below the lower edge of the view to the handle. A handle under the view (you stand close and look
 * ahead) keeps the hand just inside the view, over it. → where the hand is (world), for tests.
 */
export function placeOwnArm(arm, camera, handle, w) {
  const c = new THREE.Vector3(handle[0], handle[1], handle[2]).applyMatrix4(camera.matrixWorldInverse);
  const tan = Math.tan((camera.fov * Math.PI) / 360), depth = Math.max(0.3, -c.z);
  const x = Math.max(-tan * camera.aspect * depth * 0.75, Math.min(tan * camera.aspect * depth * 0.75, c.x));
  const seen = new THREE.Vector3(x, Math.max(-tan * depth * 0.75, c.y), -depth);
  const side = seen.x < 0 ? -1 : 1;
  const from = new THREE.Vector3(side * 0.24, -0.45, -0.05);
  const rest = from.clone().add(new THREE.Vector3(0, -0.6, -0.1));
  const to = rest.lerp(seen, Math.max(0, Math.min(1, w)));
  const world = (v) => v.applyMatrix4(camera.matrixWorld).toArray();
  const s = world(from.clone()), target = world(to);
  // the two pieces stretch with how far the handle is, up to a long reach
  const d = Math.hypot(target[0] - s[0], target[1] - s[1], target[2] - s[2]), half = Math.max(0.33, Math.min(0.55, d * 0.52));
  const pose = armPose(s, target, half, half);
  placeArm(arm, s, pose.elbow, pose.hand);
  return pose.hand;
}

function nameTag(name, colour) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = '600 40px system-ui, sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(name).width) + 32; c.height = 60;
  g.font = font; g.fillStyle = colour; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(name, 16, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  s.scale.set(0.15 * c.width / c.height, 0.15, 1);
  s.position.set(0, BODY.eye + 0.36, 0);
  return s;
}

export function buildFigure(name, colour) {
  const group = new THREE.Group();
  group.userData.walkFigure = true;
  const body = new THREE.Color(colour), dark = body.clone().multiplyScalar(0.55);
  const mesh = (geo, color, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, material(color)); m.position.set(x, y, z); parent.add(m); return m; };
  mesh(new THREE.SphereGeometry(BODY.head, 12, 9), SKIN, 0, BODY.eye, 0);
  mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8), SKIN, 0, 1.47, 0);
  mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.56, 8), body, 0, 1.16, 0).scale.z = 0.62;
  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * BODY.hipX, BODY.hip, 0);
    group.add(pivot);
    mesh(new THREE.CylinderGeometry(0.075, 0.055, BODY.hip - 0.04, 7), dark, 0, -(BODY.hip - 0.04) / 2, 0, pivot);
    mesh(new THREE.BoxGeometry(0.11, 0.06, 0.22), dark, 0, -BODY.hip + 0.03, -0.05, pivot);
    return pivot;
  });
  const arms = [-1, 1].map(() => { const a = makeArm(colour); group.add(a.group); return a; });
  group.add(nameTag(name, colour));
  return { group, legs, arms };
}
export function dropFigure(f) {
  f.group.removeFromParent();
  f.group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
}

/** Pose a figure: at its feet, turned to its heading, legs and arms by the distance covered, a hand at a handle. */
export function pose(rec, p) {
  const f = rec.fig, k = p.e / BODY.eye;
  f.group.position.set(p.f[0], p.f[1], p.f[2]);
  f.group.rotation.y = p.h;
  f.group.scale.setScalar(k);
  const a = rec.swing.angle;
  f.legs[0].rotation.x = a; f.legs[1].rotation.x = -a;
  // the handle in the figure's own measures
  let target = null;
  if (p.u && p.u.w > 0) {
    const dx = p.u.p[0] - p.f[0], dz = p.u.p[2] - p.f[2], c = Math.cos(p.h), s = Math.sin(p.h);
    target = [(dx * c - dz * s) / k, (p.u.p[1] - p.f[1]) / k, (dx * s + dz * c) / k];
  }
  const shoulder = (side) => [side * BODY.shoulderX, BODY.shoulder, 0];
  const near = target ? (target[0] < 0 ? 0 : 1) : -1;
  rec.hand = null;
  [-1, 1].forEach((side, i) => {
    const sh = shoulder(side), swing = (i === 0 ? -a : a) * 0.8;
    const rest = [sh[0], sh[1] - Math.cos(swing) * ARM, -Math.sin(swing) * ARM];
    const q = armPose(sh, i === near ? target : null, BODY.upper, BODY.fore, i === near ? p.u.w : 0, rest);
    placeArm(f.arms[i], sh, q.elbow, q.hand);
    if (i === near) { f.group.updateMatrixWorld(true); rec.hand = f.group.localToWorld(new THREE.Vector3(...q.hand)).toArray(); }
  });
}

// ---- the session ------------------------------------------------------------------------------------------------------
export function mountWalkFigures(client, app) {
  if (!client || typeof document === 'undefined') return () => {};
  const recs = new Map();   // c → record
  let raf = 0, last = 0;
  const viewer = () => app.viewer;

  // ---- what this window sends ---------------------------------------------------------------------------------------
  let seq = 0, sentAt = 0, sentKey = '', sent = null, from = null;
  function send() {
    const v = viewer(), w = v && v.walk && !v.drive?.driving ? v.walk : null;   // MW.1600: a driver is drawn in the vehicle instead
    if (!w) {
      if (!sent) return;
      sent = null; sentKey = ''; from = null;
      const p = { ...(client.lastPresence || {}) };
      delete p.wk;
      try { client.setPresence(p); } catch { /* the session ended */ }
      return;
    }
    const now = performance.now(), use = v.walkHandUse ? v.walkHandUse() : null;
    if (now - sentAt < (use ? SEND_USING : SEND_EVERY) - 3) return;
    const feet = [w.pos.x, w.pos.y - w.o.height, w.pos.z];
    const speed = from ? Math.hypot(feet[0] - from.f[0], feet[2] - from.f[2]) / Math.max(0.05, (now - from.t) / 1000) : 0;
    from = { f: feet, t: now };
    const body = wkBody({ feet, yaw: w.yaw, speed: speed < 0.05 ? 0 : speed, eye: w.o.height, use });
    const key = JSON.stringify(body);
    if (key === sentKey && now - sentAt < HEARTBEAT) return;
    sentKey = key; sentAt = now;
    body.k = ++seq;
    sent = body;
    try { client.setPresence({ ...(client.lastPresence || {}), wk: body }); } catch { /* the session ended */ }
  }

  // ---- others' figures ------------------------------------------------------------------------------------------------
  const nameOf = (c) => { const p = client.peers && client.peers.get(c); return cleanName(p && p.name) || cleanName(t('live.someone')); };
  const goneState = (p) => !p || p.state === 'gone' || p.state === 'removed' || p.state === 'left';
  function remove(c) {
    const r = recs.get(c);
    if (!r) return;
    if (r.fig) dropFigure(r.fig);
    r.button?.remove();
    recs.delete(c);
    viewer()?.render();
  }
  function read() {
    const now = performance.now(), here = new Set();
    for (const [c, raw] of client.presence || []) {
      if (c === client.c || !raw || raw.xr) continue;   // a person in a headset keeps their own head and hands
      const peer = client.peers && client.peers.get(c);
      if (peer && goneState(peer)) continue;
      const wk = readWk(raw.wk);
      if (!wk) continue;
      let r = recs.get(c);
      if (!r) { r = { samples: [], k: null, at: now, swing: null, shown: '', prev: null, movedAt: -1e9 }; recs.set(c, r); }
      here.add(c);
      if (wk.k === r.k) continue;
      r.k = wk.k; r.at = now;
      const before = r.samples[r.samples.length - 1];
      if (before && now - before.t > 2 * SEND_EVERY + 60) r.samples.push({ ...before, t: now - DELAY });   // they stood still: they set off now, not then
      r.samples.push({ ...wk, t: now });
      if (r.samples.length > 30) r.samples.splice(0, r.samples.length - 30);
    }
    for (const [c, r] of [...recs]) if (!here.has(c) || now - r.at > STALE) remove(c);
    if (recs.size && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  function frame(time) {
    raf = 0;
    const v = viewer(), dt = last ? Math.min(0.1, (time - last) / 1000) : 0.016;
    last = time;
    if (!v || !v.scene) return;
    let changed = false;
    const following = globalThis.ccLiveFollow && globalThis.ccLiveFollow.client === client ? globalThis.ccLiveFollow.following : 0;
    for (const [c, r] of recs) {
      const p = sampleAt(r.samples, performance.now() - DELAY);
      if (!p) continue;
      if (!r.fig) r.fig = buildFigure(nameOf(c), personColour(c));
      if (r.fig.group.parent !== v.scene) v.scene.add(r.fig.group);
      const moved = r.prev ? Math.hypot(p.f[0] - r.prev[0], p.f[2] - r.prev[2]) : 0;
      r.prev = p.f;
      // walking = the figure itself is moving (a walker on a slow machine sends a speed of 0 between two of their frames)
      if (moved > 0.002) r.movedAt = performance.now();
      r.swing = legSwing(r.swing, moved, performance.now() - r.movedAt < 300 ? Math.max(p.s, 1) : 0, dt);
      pose(r, p);
      r.pose = p;
      // not the one you look through, and not one you stand inside
      const cam = v.camera.position;
      const inside = Math.hypot(cam.x - p.f[0], cam.y - (p.f[1] + p.e), cam.z - p.f[2]) < 0.3;
      r.fig.group.visible = following !== c && !inside;
      const key = JSON.stringify([p.f, p.h, r.swing.angle, p.u, r.fig.group.visible], (k, x) => (typeof x === 'number' ? Math.round(x * 500) / 500 : x));
      if (key !== r.shown) { r.shown = key; changed = true; }
    }
    if (changed) v.render();
    clicks(v);
    if (recs.size) raf = requestAnimationFrame(frame);
  }

  // ---- a click on a figure or its name follows them, as a click on their camera does -------------------------------------
  function clicks(v) {
    const canvas = v.canvas, host = canvas && canvas.parentElement;
    if (!host) return;
    const r0 = canvas.getBoundingClientRect(), now = performance.now();
    v.camera.updateMatrixWorld();
    const hidden = canvas.offsetParent === null || !!canvas.closest('.is-plan-only');
    for (const [c, r] of recs) {
      let box = null;
      if (!hidden && r.fig && r.fig.group.visible) {
        const p = r.pose, k = p.e / BODY.eye;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
        for (const dx of [-0.25, 0.25]) for (const dz of [-0.2, 0.2]) for (const y of [0, BODY.eye + 0.45]) {
          const q = new THREE.Vector3(p.f[0] + dx * k, p.f[1] + y * k, p.f[2] + dz * k).project(v.camera);
          if (q.z > 1 || q.z < -1) behind = true;
          const sx = (q.x + 1) / 2 * r0.width, sy = (1 - q.y) / 2 * r0.height;
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(r0.width, x1); y1 = Math.min(r0.height, y1);
        if (!behind && x1 - x0 >= 2 && y1 - y0 >= 2) {
          // not through a wall: head, chest or knees must be in sight
          if (!(now - r.seenAt < 200)) {
            r.seenAt = now;
            r.seen = [p.e, p.e * 0.7, p.e * 0.3].some((y) => {
              const to = new THREE.Vector3(p.f[0], p.f[1] + y, p.f[2]).sub(v.camera.position), d = to.length();
              return !v.walkRay || !v.walkRay(v.camera.position.clone(), to.normalize(), Math.max(0, d - 0.25));
            });
          }
          if (r.seen) box = [x0, y0, x1 - x0, y1 - y0];
        }
      }
      if (!box) { r.button?.remove(); r.button = null; continue; }
      if (!r.button || r.button.parentElement !== host) { r.button?.remove(); r.button = makeButton(c, canvas); host.append(r.button); }
      const say = t('live.camera.follow', { name: nameOf(c) });
      if (r.button.getAttribute('aria-label') !== say) r.button.setAttribute('aria-label', say);
      const pr = (r.button.offsetParent || host).getBoundingClientRect();
      Object.assign(r.button.style, { left: (r0.left - pr.left + box[0]) + 'px', top: (r0.top - pr.top + box[1]) + 'px', width: box[2] + 'px', height: box[3] + 'px' });
    }
  }
  function makeButton(c, canvas) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.liveFigure = String(c);
    Object.assign(b.style, { position: 'absolute', margin: '0', padding: '0', border: '0', background: 'transparent', cursor: 'pointer', zIndex: '5' });
    for (const e of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) b.addEventListener(e, (ev) => ev.stopPropagation());
    b.addEventListener('click', (ev) => { ev.stopPropagation(); globalThis.ccLiveFollow?.follow(c); });
    b.addEventListener('wheel', (ev) => { ev.preventDefault(); ev.stopPropagation(); canvas.dispatchEvent(new WheelEvent('wheel', ev)); }, { passive: false });
    return b;
  }

  const timer = setInterval(() => { send(); read(); }, 30);
  const api = {
    /** Is this person drawn as a figure (so their camera mark is not)? */
    has: (c) => recs.has(c),
    /** For tests and the console. */
    list: () => [...recs].map(([c, r]) => ({ c, name: nameOf(c), colour: personColour(c), pose: r.pose || null, hand: r.hand || null, legs: r.fig ? r.fig.legs[0].rotation.x : null, visible: !!(r.fig && r.fig.group.visible && r.fig.group.parent) })),
    sent: () => sent,
    detach() {
      clearInterval(timer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const c of [...recs.keys()]) remove(c);
      if (app.figures === api) app.figures = null;
      if (globalThis.bimcraftFigures === api) globalThis.bimcraftFigures = null;
    },
  };
  app.figures = api;
  globalThis.bimcraftFigures = api;
  return () => api.detach();
}
