/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-drive.js (MW.1600): a vehicle placed in the model is driven in Walk, and the others in a session see it driven.
 * The maths is walk-drive-model.js. The model, the file and undo are not touched while driving: the vehicle is drawn as a
 * moving stand-in made of its own triangles (the original is left out through vis.proxied), and "Keep it here" is an
 * ordinary move of the element, asked for when Walk ends.
 *
 *   driveOf(viewer)            → the one Drive of a viewer (viewer.drive)
 *   mountDriveLive(client, app) → detach(): presence `dr` out, the others' vehicles and seated drivers in
 */
import * as THREE from 'three';
import { dimsOf, createState, step, driverSeat, exitSpot, vehicleGap, forward, movedFrom, poseBody, drBody, readDr, DRIVE } from './walk-drive-model.js';
import { placementXAxis } from './walk-doors.js';
import { personColour, cleanName } from './live-presence.js';
import { tw } from './walk-drive-words.js';
import { t } from './i18n.js';

const NOT_DRIVEN = /ELEVATOR|ESCALATOR|MOVINGWALKWAY|CRANEWAY|LIFTINGGEAR|HAULINGGEAR/i;
const PERSON = /\b(person|people|child|man|woman|human|figure)\b/i;
const str = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v);

/** The transport elements of every open model ({ ifc: { api }, model }) and the people placed in them. Nothing is written. */
export function readVehicles(models) {
  const vehicles = [], people = [];
  for (const m of models) {
    const api = m.ifc?.api, model = m.model;
    if (!api || !model?.classOf) continue;
    const mid = model.modelID, kb = model.keyBase || 0;
    for (const [id, cls] of model.classOf) {
      const c = String(cls).toUpperCase();
      if (c !== 'IFCTRANSPORTELEMENT' && c !== 'IFCBUILDINGELEMENTPROXY' && c !== 'IFCFURNISHINGELEMENT' && c !== 'IFCFURNITURE') continue;
      try {
        const l = api.GetLine(mid, id, false), name = [str(l.Name), str(l.ObjectType)].filter(Boolean).join(' ');
        if (c !== 'IFCTRANSPORTELEMENT') { if (PERSON.test(name)) people.push({ key: kb + id }); continue; }
        if (NOT_DRIVEN.test(String(str(l.PredefinedType) || '') + ' ' + String(str(l.OperationType) || '') + ' ' + String(str(l.ObjectType) || ''))) continue;
        let axis = null;
        try { if (l.ObjectPlacement) { const x = placementXAxis(api, mid, l.ObjectPlacement.value); axis = [x[0], -x[1]]; } } catch (e) { axis = null; }
        vehicles.push({ key: kb + id, guid: String(str(l.GlobalId) || ''), name: String(str(l.Name) || ''), axis });
      } catch (e) { /* an element that cannot be read is not driven */ }
    }
  }
  return { vehicles: vehicles.filter((v) => v.guid), people };
}

/** key → [{ m: batch mesh, r: its run }] for the wanted keys. */
function runsOf(viewer, want) {
  const out = new Map();
  for (const m of viewer._meshes) {
    const E = m.userData.batch?.elems;
    if (!E) continue;
    for (let r = 0; r < E.ids.length; r++) if (want.has(E.ids[r])) { if (!out.has(E.ids[r])) out.set(E.ids[r], []); out.get(E.ids[r]).push({ m, r }); }
  }
  return out;
}

/** The element's triangles in world coordinates, one flat list per mesh. */
function trianglesOf(runs) {
  const v = new THREE.Vector3(), out = [];
  for (const { m, r } of runs) {
    m.updateMatrixWorld(true);
    const b = m.userData.batch, E = b.elems, P = b.positions, I = b.indices, a = [];
    for (let i = E.t0[r] * 3, end = (E.t0[r] + E.tn[r]) * 3; i < end; i++) { v.set(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]).applyMatrix4(m.matrixWorld); a.push(v.x, v.y, v.z); }
    out.push({ mesh: m, a });
  }
  return out;
}

const CAR_RADII = [0.33, 0.38], CAR_WHEEL_TRIS = 56;   // lib/entourage car(): two radii, a tyre of 14 sides

/**
 * The vehicle's size, where it stands and how it is drawn: its triangles in its own measures (x right, y up from its
 * bottom, z back from the rear axle). A car of our library has its four wheels taken out by their known places.
 */
export function measureVehicle(viewer, info) {
  const runs = runsOf(viewer, new Set([info.key])).get(info.key);
  if (!runs) return null;
  const tris = trianglesOf(runs);
  let ax = info.axis || [1, 0];
  const n = new THREE.Vector3(ax[0], 0, ax[1]).transformDirection(runs[0].m.matrixWorld);
  let f = [n.x, n.z];
  const l = Math.hypot(...f);
  f = l > 1e-6 ? [f[0] / l, f[1] / l] : [1, 0];
  const extents = (fx, fz) => {
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { a } of tris) for (let i = 0; i < a.length; i += 3) {
      const u = a[i] * fx + a[i + 2] * fz, w = -a[i] * fz + a[i + 2] * fx, y = a[i + 1];
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (w < w0) w0 = w; if (w > w1) w1 = w; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { u0, u1, w0, w1, y0, y1 };
  };
  let e = extents(f[0], f[1]);
  if (e.w1 - e.w0 > (e.u1 - e.u0) * 1.05) { f = [-f[1], f[0]]; e = extents(f[0], f[1]); }   // the longer way is the way it drives
  const long = e.u1 - e.u0, wide = e.w1 - e.w0, H = e.y1 - e.y0;
  if (!(long >= 2.5 && long <= 12) || !(H > 0.3 && H < 6)) return null;
  const rx = -f[1], rz = f[0], wm = (e.w0 + e.w1) / 2;

  // our library's car: 5 mm of lamps at the front, tyres 5 mm proud of the sides
  let car = null;
  for (const wr of CAR_RADII) {
    const L = long - 0.005, W = wide - 0.01, wb = L * 0.6, mid = e.u0 + L / 2;
    const pick = tris.map(() => []), count = [0, 0, 0, 0];
    tris.forEach(({ a }, j) => {
      for (let i = 0; i < a.length; i += 9) {
        let which = -1;
        for (let k = 0; k < 9; k += 3) {
          const u = a[i + k] * f[0] + a[i + k + 2] * f[1] - mid, w = a[i + k] * rx + a[i + k + 2] * rz - wm, y = a[i + k + 1] - e.y0;
          const front = u > 0 ? 1 : 0, side = w > 0 ? 1 : 0, du = u - (front ? wb / 2 : -wb / 2);
          const at = Math.hypot(du, y - wr) <= wr + 0.004 && Math.abs(w) >= W / 2 - 0.234 && Math.abs(w) <= W / 2 + 0.009 ? front * 2 + side : -2;
          which = k === 0 ? at : (which === at ? at : -2);
        }
        if (which >= 0) count[which]++;
        pick[j].push(which);
      }
    });
    if (count.every((c) => c === CAR_WHEEL_TRIS)) { car = { L: long, W, wb, wr, pick, mid }; break; }
  }
  const dims = dimsOf(car ? { L: car.L, W: car.W, H, wb: car.wb, wr: car.wr } : { L: long, W: wide, H });
  const mid = car ? car.mid + 0.0025 : (e.u0 + e.u1) / 2;
  const rearU = mid - dims.wb / 2;
  const x = f[0] * rearU + rx * wm, z = f[1] * rearU + rz * wm;
  const home = createState({ x, z, y: e.y0, h: Math.atan2(-f[0], -f[1]) });
  const local = (a, i) => [(a[i] - x) * rx + (a[i + 2] - z) * rz, a[i + 1] - e.y0, -((a[i] - x) * f[0] + (a[i + 2] - z) * f[1])];
  const body = [], wheels = [[], [], [], []];
  tris.forEach(({ mesh, a }, j) => {
    const rest = [], parts = [[], [], [], []];
    for (let i = 0; i < a.length; i += 9) {
      const which = car ? car.pick[j][i / 9] : -1;
      const to = which >= 0 ? parts[which] : rest;
      for (let k = 0; k < 9; k += 3) to.push(...local(a, i + k));
    }
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (rest.length) body.push({ a: rest, material });
    parts.forEach((p, w) => { if (p.length) wheels[w].push({ a: p, material }); });
  });
  // the lowest thing under the vehicle, between its ends: wheels of our own are drawn only for an underside near the floor
  let under = Infinity;
  for (const { a } of body) for (let i = 0; i < a.length; i += 3) if (a[i + 1] < under) under = a[i + 1];
  return { ...info, src: runs[0].m, dims, home, state: { ...home }, library: !!car, ownWheels: !car && under <= 0.5, body, wheels };
}

function solid(a, material) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material.clone());
  mesh.userData.nSolid = a.length / 9;
  return mesh;
}
const paint = (color) => new THREE.MeshLambertMaterial({ color });
const block = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color));

/** The stand-in: a group at the middle of the rear axle, its wheels on pivots that steer and roll. */
function buildStandIn(V) {
  const d = V.dims, group = new THREE.Group(), meshes = [], wheels = [];
  group.userData.walkVehicle = V.guid;
  for (const p of V.body) { const m = solid(p.a, p.material); group.add(m); meshes.push(m); }
  const places = [[-1, 0], [1, 0], [-1, 1], [1, 1]];   // [side, front]: rear left, rear right, front left, front right
  places.forEach(([side, front], i) => {
    if (!V.library && !V.ownWheels) return;
    const pivot = new THREE.Group(), spin = new THREE.Group();
    const x = side * (d.W / 2 - 0.1125), y = d.wr, z = front ? -d.wb : 0;
    pivot.position.set(x, y, z);
    pivot.add(spin);
    group.add(pivot);
    if (V.library) for (const p of V.wheels[i]) { const m = solid(p.a, p.material); m.position.set(-x, -y, -z); spin.add(m); meshes.push(m); }
    else {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(d.wr, d.wr, 0.24, 18), paint(0x1e2023));
      tyre.rotation.z = Math.PI / 2;
      spin.add(tyre);
    }
    // two bars across the hub, so that the roll is seen
    const out = side * (V.library ? 0.125 : 0.13);
    for (const turned of [0, Math.PI / 2]) { const bar = block(0.02, d.wr * 1.3, 0.05, 0xb9bec6); bar.position.x = out; bar.rotation.x = turned; spin.add(bar); }
    wheels.push({ pivot, spin, front: !!front });
  });
  return { group, meshes, wheels };
}

/** The driver as the others see them: a seated figure of our own, in the vehicle's measures. */
function buildDriver(V, colour) {
  const d = V.dims, g = new THREE.Group();
  g.userData.walkDriver = true;
  const x = -d.W / 3, z = -(d.front - d.L / 4), eye = DRIVE.eye;
  const put = (mesh, px, py, pz) => { mesh.position.set(px, py, pz); g.add(mesh); return mesh; };
  put(new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), paint(0xc9a48a)), x, eye, z);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.48, 8), paint(colour)), x, eye - 0.37, z + 0.03).scale.z = 0.62;
  for (const s of [-1, 1]) {
    put(block(0.07, 0.07, 0.42, colour), x + s * 0.2, eye - 0.34, z - 0.2);
    put(block(0.11, 0.11, 0.45, 0x3a3f48), x + s * 0.1, eye - 0.65, z - 0.22);
  }
  put(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 6, 16), paint(0x202226)), x, eye - 0.32, z - 0.43).rotation.x = -0.4;
  return g;
}
function drop(obj) { obj.removeFromParent(); obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }

export class Drive {
  constructor(viewer) {
    this.viewer = viewer;
    this.cfg = {};
    this.list = null;                 // readVehicles()
    this.cars = new Map();            // guid → measured vehicle, with standIn when it is shown
    this.current = null;              // the vehicle being driven here
    this.mine = new Map();            // guid → n: vehicles this window drove and has not settled
    this.hintEl = null;
    this.bar = null;
    this.saidAt = 0;
  }
  /** cfg: { models() → [{ ifc, model }], keep(items) → bool, note(key, vars), walkers() → [[x,y,z]] } */
  setup(cfg) { Object.assign(this.cfg, cfg); }
  get driving() { return !!this.current; }

  read() {
    if (this.list) return this.list;
    this.viewer.flatten();
    this.list = readVehicles(this.cfg.models?.() || []);
    const runs = runsOf(this.viewer, new Set(this.list.people.map((p) => p.key)));
    this.placed = [];
    for (const r of runs.values()) {
      const box = new THREE.Box3(), v = new THREE.Vector3();
      for (const { a } of trianglesOf(r)) for (let i = 0; i < a.length; i += 3) box.expandByPoint(v.set(a[i], a[i + 1], a[i + 2]));
      const s = box.getSize(new THREE.Vector3());
      if (s.y > 0.9 && s.y < 2.3 && s.x < 1.2 && s.z < 1.2) this.placed.push([(box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2]);
    }
    return this.list;
  }
  /** The measured vehicle of a GlobalId, or null (not drivable). */
  car(guid) {
    let V = this.cars.get(guid);
    if (V !== undefined && !(V && !V.standIn && !this.viewer._meshes.includes(V.src))) return V;   // rebuilt since it was measured: measured again
    const info = this.read().vehicles.find((v) => v.guid === guid);
    V = info ? measureVehicle(this.viewer, info) : null;
    // not drivable is remembered; not drawn yet (the model is being rebuilt) is not
    if (V || !info || runsOf(this.viewer, new Set([info.key])).size) this.cars.set(guid, V);
    return V;
  }
  all() { return this.read().vehicles.map((v) => this.car(v.guid)).filter(Boolean); }

  show(V) {
    if (!V.standIn) {
      V.standIn = buildStandIn(V);
      this.viewer.scene.add(V.standIn.group);
      this.viewer.vis.proxied.add(V.key);
      this.viewer.vis.version++;
      this.viewer.applyVisibility(false);
    } else if (V.standIn.group.parent !== this.viewer.scene) this.viewer.scene.add(V.standIn.group);
    this.pose(V);
  }
  pose(V) {
    const s = V.state, g = V.standIn.group;
    g.position.set(s.x, s.y, s.z);
    g.rotation.set(Math.atan2(s.yf - s.y, V.dims.wb), s.h, 0, 'YXZ');
    for (const w of V.standIn.wheels) { w.pivot.rotation.y = w.front ? -s.steer : 0; w.spin.rotation.x = -s.turn; }
    g.updateMatrixWorld(true);
  }
  /** The stand-in goes and the element is drawn as the file has it; it is measured again next time. */
  hide(guid) {
    const V = this.cars.get(guid);
    this.cars.delete(guid);
    this.mine.delete(guid);
    if (!V?.standIn) return;
    drop(V.standIn.group);
    if (V.driver) drop(V.driver);
    V.standIn = null;
    this.viewer.vis.proxied.delete(V.key);
    this.viewer.vis.version++;
    this.viewer.applyVisibility(false);
    this.viewer.render();
  }
  /** Another file, or the models changed: every stand-in goes, nothing is asked. */
  reset() {
    this.current = null;
    for (const g of [...this.cars.keys()]) this.hide(g);
    this.list = null;
    this.mine.clear();
    this.closeBar();
    this.removeHint();
  }
  /** Solid for walking and for other vehicles: every stand-in but the one being driven. */
  solids() {
    const out = [];
    for (const V of this.cars.values()) if (V?.standIn && V !== this.current && V.standIn.group.visible) out.push(...V.standIn.meshes);
    return out;
  }
  /** Stand-ins out of the way while a picture or a saved walk draws the model as the file has it. → the way back */
  veil() {
    const shown = [];
    for (const V of this.cars.values()) for (const o of [V?.standIn?.group, V?.driver]) if (o && o.visible) { o.visible = false; shown.push(o); }
    return () => { for (const o of shown) o.visible = true; };
  }

  // ---- in Walk ----------------------------------------------------------------------------------------------------------
  walkStart() {
    this.closeBar();
    this.current = null;
    this.list = null;                                     // the model may have changed since the last walk
    for (const [g, V] of [...this.cars]) if (!V?.standIn) this.cars.delete(g);
  }
  world() {
    const v = this.viewer, up = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    return {
      ray: (from, dir, far) => { const h = v.walkRay(new THREE.Vector3(...from), up.set(...dir), far); return h ? h.distance : null; },
      floor: (x, z, y) => { const h = v.walkRay(new THREE.Vector3(x, y, z), down, 200); return h ? h.point.y : null; },
      people: () => [...(this.cfg.walkers?.() || []), ...(this.placed || [])],
    };
  }
  /** The vehicle in front of the walker, within 2 m, or null. */
  facing() {
    const w = this.viewer.walk;
    if (!w || !this.cfg.models) return null;
    const f = this.viewer.walkForward(false), feet = w.pos.y - w.o.height;
    let best = null, bd = 2;
    for (const V of this.all()) {
      const s = V.state;
      if (Math.abs(s.y - feet) > 1) continue;
      const gap = vehicleGap(s, V.dims, w.pos.x, w.pos.z);
      if (gap > bd) continue;
      const d = forward(s.h), c = (V.dims.front - V.dims.rear) / 2;
      // toward the nearest point of its long middle line
      const u = Math.max(-V.dims.rear + 0.3, Math.min(V.dims.front - 0.3, (w.pos.x - s.x) * d[0] + (w.pos.z - s.z) * d[1]));
      const dx = s.x + d[0] * u - w.pos.x, dz = s.z + d[1] * u - w.pos.z, l = Math.hypot(dx, dz) || 1;
      const cx = s.x + d[0] * c - w.pos.x, cz = s.z + d[1] * c - w.pos.z, cl = Math.hypot(cx, cz) || 1;
      if (gap > 0 && (dx * f.x + dz * f.z) / l < 0.5 && (cx * f.x + cz * f.z) / cl < 0.7) continue;
      best = V; bd = gap;
    }
    return best;
  }
  /** F: into the vehicle in front, or out of the one you are in. → false when no vehicle was meant (F opens a door). */
  pressF() {
    const v = this.viewer, w = v.walk;
    if (!w) return false;
    if (this.current) {
      const V = this.current;
      if (Math.abs(V.state.v) >= DRIVE.outAt) return true;
      const spot = exitSpot(V.state, V.dims, this.world());
      if (!spot) { this.say('drive.noroom'); return true; }
      V.state.v = 0; V.state.steer = 0;
      this.pose(V);
      this.current = null;
      w.pos.set(spot.point[0], spot.point[1] + w.o.height, spot.point[2]);
      w.yaw = V.state.h + w.lookOff;
      w.vy = 0; w.keys.clear();
      if (!movedFrom(V.home, V.state)) this.hide(V.guid);
      return true;
    }
    const V = this.facing();
    if (!V) return false;
    if (V.by) { this.say('drive.driven', { name: V.by }); return true; }
    this.current = V;
    this.mine.set(V.guid, Date.now());
    V.state.v = 0;
    this.show(V);
    w.lookOff = 0; w.pitch = 0; w.roll = 0; w.keys.clear(); w.vy = 0;
    this.seat();
    return true;
  }
  seat() {
    const w = this.viewer.walk, V = this.current, p = driverSeat(V.state, V.dims);
    w.pos.set(p[0], p[1], p[2]);
    w.yaw = V.state.h + w.lookOff;
  }
  look(dx) { const w = this.viewer.walk; if (this.current && w) { w.lookOff -= dx * 0.004; w.yaw = this.current.state.h + w.lookOff; } }
  /** One frame of driving. → true while the vehicle still moves or a key is down. */
  frame(dt) {
    const w = this.viewer.walk, V = this.current, K = w.keys;
    const input = { fwd: K.has('w') || K.has('arrowup'), back: K.has('s') || K.has('arrowdown'), left: K.has('a') || K.has('arrowleft'), right: K.has('d') || K.has('arrowright'), fast: K.has('shift') };
    const why = step(V.state, input, dt, this.world(), V.dims);
    if (why === 'person') this.say('drive.someone');
    this.pose(V);
    this.seat();
    return K.size > 0 || Math.abs(V.state.v) > 1e-6 || Math.abs(V.state.steer) > 1e-6;
  }
  say(key, vars) {
    const now = Date.now();
    if (key === 'drive.someone' && now - this.saidAt < 2000) return;
    this.saidAt = now;
    this.cfg.note?.(key, vars);
  }
  /** The "F: drive" hint over the view (also a button, for a screen with no keyboard). */
  hint() {
    const w = this.viewer.walk, host = this.viewer.canvas?.parentElement;
    if (!w || !host) return this.removeHint();
    const key = this.current ? (Math.abs(this.current.state.v) < DRIVE.outAt ? 'drive.hint.out' : null) : (this.facing() ? 'drive.hint' : null);
    if (!key) return this.removeHint();
    if (!this.hintEl) {
      const b = this.hintEl = document.createElement('button');
      b.type = 'button'; b.dataset.walkDrive = '';
      b.className = 'btn-line btn-sm-cc';
      Object.assign(b.style, { position: 'absolute', left: '50%', bottom: '4.5rem', transform: 'translateX(-50%)', zIndex: '6', background: 'var(--sheet-2, #fff)' });
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); if (this.pressF()) { this.viewer.applyWalk(); this.viewer.walkLoop(); } });
    }
    if (this.hintEl.parentElement !== host) host.append(this.hintEl);
    const say = tw(key);
    if (this.hintEl.textContent !== say) this.hintEl.textContent = say;
    // just above the Walk bar, wherever it wraps to; never off the top of the view
    const bar = host.ownerDocument.querySelector('[data-walkbar]'), h = host.getBoundingClientRect(), b = bar && !bar.hidden ? bar.getBoundingClientRect() : null;
    const bottom = b && b.height ? Math.max(8, Math.min(h.height - 44, h.bottom - b.top + 8)) + 'px' : '4.5rem';
    if (this.hintEl.style.bottom !== bottom) this.hintEl.style.bottom = bottom;
  }
  removeHint() { this.hintEl?.remove(); this.hintEl = null; }
  /** Vehicles of this window that are away from their place. */
  moved() { return [...this.mine.keys()].map((g) => this.cars.get(g)).filter((V) => V?.standIn && movedFrom(V.home, V.state)); }
  /** Walk ends: a moved vehicle stays where it was left until the person says Put it back or Keep it here. */
  walkEnd() {
    this.removeHint();
    if (this.current) { this.current.state.v = 0; this.current.state.steer = 0; this.pose(this.current); this.current = null; }
    for (const g of [...this.mine.keys()]) { const V = this.cars.get(g); if (!V || !movedFrom(V.home, V.state)) this.hide(g); }
    if (this.moved().length) this.ask();
  }
  ask() {
    this.closeBar();
    const host = this.viewer.canvas?.parentElement;
    if (!host) return this.putBack();
    const bar = this.bar = document.createElement('div');
    bar.dataset.walkDriveAsk = '';
    bar.className = 'bc-measurebar';
    bar.setAttribute('role', 'group');
    Object.assign(bar.style, { position: 'absolute', left: '50%', bottom: '3rem', transform: 'translateX(-50%)', zIndex: '7', width: 'max-content', maxWidth: '95%' });
    const q = document.createElement('span');
    q.textContent = tw('drive.ask');
    const button = (key, data, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-line btn-sm-cc'; b.dataset[data] = ''; b.textContent = tw(key); b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.append(q, button('drive.putback', 'drivePutback', () => this.putBack()), button('drive.keep', 'driveKeep', () => this.keep()));
    host.append(bar);
  }
  closeBar() { this.bar?.remove(); this.bar = null; }
  putBack() {
    this.closeBar();
    for (const g of [...this.mine.keys()]) this.hide(g);
  }
  keep() {
    this.closeBar();
    const items = this.moved().map((V) => ({ guid: V.guid, key: V.key, home: { ...V.home }, to: { ...V.state } }));
    for (const g of [...this.mine.keys()]) this.hide(g);
    this.list = null;
    if (items.length && !this.cfg.keep?.(items)) this.say('drive.cannotkeep');
  }
}

export const driveOf = (viewer) => viewer.drive || (viewer.drive = new Drive(viewer));

// ---- the session ------------------------------------------------------------------------------------------------------
const SEND = 90, BEAT = 1000, GAP = 1500;

export function mountDriveLive(client, app) {
  if (!client || typeof document === 'undefined') return () => {};
  let seq = 0, sentAt = 0, sentKey = '', had = false, raf = 0, last = 0;
  const remote = new Map();   // guid → { c, pose, at, driving }
  const heard = new Map();    // c → when their `dr` was last there
  const drive = () => (app.viewer ? driveOf(app.viewer) : null);
  const ready = (D) => { if (!D.cfg.models && globalThis.bimcraftDriveModels) D.setup({ models: globalThis.bimcraftDriveModels }); return !!D.cfg.models; };
  const goneState = (p) => !p || p.state === 'gone' || p.state === 'removed' || p.state === 'left';

  function send() {
    const D = drive();
    if (!D) return;
    const driving = D.current ? poseBody(D.current.guid, D.current.state, D.mine.get(D.current.guid)) : null;
    const parked = D.moved().filter((V) => V !== D.current).map((V) => poseBody(V.guid, V.state, D.mine.get(V.guid)));
    if (!driving && !parked.length) {
      if (!had) return;
      had = false; sentKey = '';
      const p = { ...(client.lastPresence || {}) };
      delete p.dr;
      try { client.setPresence(p); } catch { /* the session ended */ }
      return;
    }
    const now = performance.now(), key = JSON.stringify([driving, parked]);
    // (another writer of the presence may have left `dr` out: then it goes again at once)
    if (now - sentAt < SEND - 3 || (key === sentKey && client.lastPresence?.dr && now - sentAt < BEAT)) return;
    sentKey = key; sentAt = now; had = true;
    try { client.setPresence({ ...(client.lastPresence || {}), dr: drBody({ k: ++seq, driving, parked }) }); } catch { /* the session ended */ }
  }

  function read() {
    const D = drive();
    if (!D) return;
    const best = new Map();   // guid → { c, pose, driving }: the newest taking of each vehicle
    // a short gap in what someone sends does not put their vehicles back; someone who left is gone at once
    const lately = (c) => performance.now() - (heard.get(c) || 0) < GAP && client.presence?.has(c) && !(client.peers?.get(c) && goneState(client.peers.get(c))) && !readDr(client.presence.get(c)?.dr);
    for (const [c, raw] of client.presence || []) {
      if (c === client.c || !raw) continue;
      const peer = client.peers && client.peers.get(c);
      if (peer && goneState(peer)) continue;
      const dr = readDr(raw.dr);
      if (!dr) continue;
      heard.set(c, performance.now());
      for (const pose of [dr.d, ...dr.p]) if (pose && !(best.get(pose.g)?.pose.n > pose.n)) best.set(pose.g, { c, pose, driving: pose === dr.d });
    }
    for (const [g, r] of [...remote]) if (!best.has(g) && !lately(r.c)) { remote.delete(g); if (!D.mine.has(g)) D.hide(g); else clearBy(D, g); }
    for (const [g, b] of best) {
      if (D.mine.has(g) && D.mine.get(g) >= b.pose.n) continue;   // taken here later
      if (!ready(D)) return;
      const V = D.car(g);
      if (!V) continue;
      if (D.current === V) { D.current = null; D.viewer.walk?.keys.clear(); }
      D.mine.delete(g);
      const was = remote.get(g), same = was && was.pose.x === b.pose.x && was.pose.z === b.pose.z && was.pose.h === b.pose.h && was.pose.turn === b.pose.turn;
      remote.set(g, { ...b, at: same ? was.at : performance.now() });
      V.by = b.driving ? cleanName(client.peers?.get(b.c)?.name) || cleanName(t('live.someone')) : null;
    }
    if (remote.size && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  }
  function clearBy(D, g) { const V = D.cars.get(g); if (V) { V.by = null; if (V.driver) { drop(V.driver); V.driver = null; } } }

  function frame(time) {
    raf = 0;
    const D = drive(), dt = last ? Math.min(0.1, (time - last) / 1000) : 0.016;
    last = time;
    if (!D || !D.viewer.scene) return;
    let changed = false;
    for (const [g, r] of remote) {
      const V = D.car(g);
      if (!V) continue;
      const fresh = !V.standIn;
      D.show(V);
      const s = V.state, p = r.pose;
      // where they are now: what they sent, run on at their speed for as long as it has been (a quarter second at most)
      const age = Math.min(0.25, (performance.now() - r.at) / 1000), ahead = Math.abs(p.v) > 0.05 ? p.v * age : 0, f = forward(p.h);
      const to = { x: p.x + f[0] * ahead, z: p.z + f[1] * ahead, y: p.y, yf: p.yf, h: p.h, steer: p.steer, turn: p.turn + ahead / V.dims.wr, v: p.v };
      const k = fresh ? 1 : Math.min(1, dt * 18);
      let moved = fresh;
      for (const key of Object.keys(to)) { const d = to[key] - s[key]; if (Math.abs(d) > 1e-4) { s[key] += d * k; moved = true; } }
      D.pose(V);
      if (r.driving && !V.driver) { V.driver = buildDriver(V, personColour(r.c)); V.standIn.group.add(V.driver); moved = true; }
      if (!r.driving && V.driver) { drop(V.driver); V.driver = null; moved = true; }
      changed ||= moved;
    }
    if (changed) D.viewer.render();
    if (remote.size) raf = requestAnimationFrame(frame);
  }

  const timer = setInterval(() => { send(); read(); }, 30);
  const api = {
    /** Is this person drawn in a driver's seat (so neither a camera mark nor a walking figure is)? */
    has: (c) => [...remote.values()].some((r) => r.c === c && r.driving),
    /** For tests and the console. */
    list: () => [...remote].map(([g, r]) => { const V = drive()?.cars.get(g); return { guid: g, c: r.c, driving: r.driving, by: V?.by || null, state: V ? { ...V.state } : null, driver: !!V?.driver, shown: !!V?.standIn }; }),
    detach() {
      clearInterval(timer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      const D = drive();
      if (D) for (const g of remote.keys()) if (!D.mine.has(g)) D.hide(g);
      remote.clear();
      if (app.drive === api) app.drive = null;
      if (globalThis.bimcraftDriveLive === api) globalThis.bimcraftDriveLive = null;
    },
  };
  app.drive = api;
  globalThis.bimcraftDriveLive = api;
  return () => api.detach();
}
