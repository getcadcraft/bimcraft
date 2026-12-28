/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-lamps.js — the model's light fittings lighting the 3D view, the switches that work them in Walk, a flashlight and fog
 * (MW.1767). Our own design. No DOM and no import: viewer3d.js hands three.js to LampPool, the rest runs in Node
 * (tools/bimcraft-test/walk-lights-test.mjs).
 *
 *   A "lamp" is a row of render-bim.js bimLamps with its GlobalId: { key, guid, p, kind, lumens, color, angle, dir, on }.
 *   A "switch" is { guid, name, controls: [GlobalIds] } (res-elec.js Controls). The visit map (GlobalId → true / false) is what
 *   the person switched in Walk or a script set; it lies over the model's own On and is never written to the model.
 *
 *   LAMP_BUDGET                        fittings lit at once
 *   modeActive(mode, mood) · litOf(lamp, visit, mode, mood) · chooseLamps(lamps, eye, budget, lit) · reachOf(lumens) · gainOf(mood) · crowdOf(lamp, lamps)
 *   useSwitch(visit, sw, lamps, lit)   → { kind: 'switch', count, on } | { kind: 'nolinks' }
 *   useFitting(visit, guid, lamps, lit) → { kind: 'fitting', count, on }
 *   fogRange(fog, inside, d, R)        → { near, far }
 *   lookCommand(viewer, spec)          the one look command of the assistant tool view_look and api.walk.look → the state it set
 *   LampPool(THREE, scene)             a fixed set of lights made once: lights are never added or removed afterwards (that would
 *                                      rebuild every material), an unused one has intensity 0
 */
export const LAMP_BUDGET = 8;
export const POINT_SLOTS = LAMP_BUDGET;
export const SPOT_SLOTS = 4;   // spot and panel fittings beyond these take a point light
export const SHADOW_LAMPS = 2;
export const LAMP_MODES = ['off', 'night', 'always'];
export const FOGS = ['off', 'light', 'thick'];
export const cleanLampMode = (x) => (LAMP_MODES.includes(x) ? x : 'night');
export const cleanFog = (x) => (FOGS.includes(x) ? x : 'off');

export const modeActive = (mode, mood) => mode === 'always' || (mode === 'night' && mood === 'night');
export function litOf(lamp, visit, mode, mood) {
  const v = visit.get(lamp.guid);
  return v === undefined ? modeActive(mode, mood) && lamp.on !== false : v;
}
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
/** The lit lamps nearest the eye, at most `budget`, nearest first. */
export function chooseLamps(lamps, eye, budget, lit) {
  return lamps.filter(lit).map((l) => [d2(l.p, eye), l]).sort((a, b) => a[0] - b[0]).slice(0, budget).map((x) => x[1]);
}
/** How far a fitting reaches (m): about one and a half room heights for 800 lm, so a far room stays dark. */
export const reachOf = (lumens) => Math.min(12, Math.max(3, 5.5 * Math.sqrt(Math.max(1, lumens) / 800)));
/** The renderer's own scale: strong where the view is dark, weak by day so that day pictures do not burn out. */
export const gainOf = (mood) => (mood === 'night' ? 16 : mood === 'evening' ? 10 : 3);
/** Fittings close together share the exposure (the view has no tone mapping): 1 alone, less with lit neighbours within 3 m. */
export const crowdOf = (lamp, lamps) => 1 / (1 + 0.5 * lamps.reduce((s, o) => (o === lamp ? s : s + Math.max(0, 1 - Math.sqrt(d2(o.p, lamp.p)) / 3)), 0));

const setAll = (visit, guids, on) => { for (const g of guids) visit.set(g, on); };
export function useSwitch(visit, sw, lamps, lit) {
  const want = new Set(sw.controls);
  const mine = lamps.filter((l) => want.has(l.guid));
  if (!mine.length) return { kind: 'nolinks' };
  const on = !mine.some(lit), guids = [...new Set(mine.map((l) => l.guid))];
  setAll(visit, guids, on);
  return { kind: 'switch', count: guids.length, on };
}
export function useFitting(visit, guid, lamps, lit) {
  const mine = lamps.filter((l) => l.guid === guid);
  if (!mine.length) return null;
  const on = !mine.some(lit);
  visit.set(guid, on);
  return { kind: 'fitting', count: 1, on };
}

/** Fog distances. Inside the building (or walking): metres from the eye. Outside: round the model, so it does not vanish. */
export function fogRange(fog, inside, d, R) {
  if (inside) return fog === 'thick' ? { near: 0.5, far: 8 } : { near: 3, far: 40 };
  return fog === 'thick' ? { near: Math.max(0.1, d - R), far: d + R * 0.6 } : { near: Math.max(0.1, d - R * 0.5), far: d + R * 3 };
}

const bad = (msg) => { throw new Error('look: ' + msg); };
/**
 * spec: { time: 'day' | 'evening' | 'night', fog: 'off' | 'light' | 'thick', fittings: 'model' | 'all on' | 'all off' |
 * [{ guid, on }], flashlight: true | false } — every key optional; with none the call only reports. Everything is checked
 * before anything is changed. viewer: { safe, mood, time, fogMode, lampMode, flashOn, walk, visit, lampList(), setMood(m),
 * setFog(f), setFlashlight(on), lampsChanged() }.
 */
export function lookCommand(viewer, spec = {}) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) bad('give an object, e.g. { time: "night", fog: "thick" }');
  const unknown = Object.keys(spec).filter((k) => !['time', 'mood', 'fog', 'fittings', 'flashlight'].includes(k));
  if (unknown.length) bad('unknown setting ' + unknown.join(', ') + '; the settings are time, fog, fittings, flashlight');
  const mood = spec.time ?? spec.mood;
  if (mood !== undefined && !['day', 'evening', 'night'].includes(mood)) bad('time is "day", "evening" or "night"');
  if (spec.fog !== undefined && !FOGS.includes(spec.fog)) bad('fog is "off", "light" or "thick"');
  if (spec.flashlight !== undefined && ![true, false, 'on', 'off'].includes(spec.flashlight)) bad('flashlight is "on" or "off"');
  let f = spec.fittings, list = null;
  if (typeof f === 'string') { f = f.replace(/^all[ _-]/, ''); if (!['model', 'on', 'off'].includes(f)) bad('fittings is "model", "all on", "all off" or a list of { guid, on }'); }
  const lamps = viewer.safe ? [] : viewer.lampList();
  if (Array.isArray(f)) {
    const known = new Set(lamps.map((l) => l.guid));
    list = f.map((r) => {
      const guid = r?.guid ?? r?.globalId;
      if (typeof guid !== 'string' || ![true, false, 'on', 'off'].includes(r.on)) bad('each entry of fittings is { guid: "<GlobalId>", on: true | false }');
      if (!viewer.safe && !known.has(guid)) bad('no light fitting with GlobalId ' + guid + ' is shown');
      return [guid, r.on === true || r.on === 'on'];
    });
  } else if (f !== undefined && typeof f !== 'string') bad('fittings is "model", "all on", "all off" or a list of { guid, on }');
  if (!viewer.safe) {
    if (mood !== undefined) viewer.setMood(mood);
    if (spec.fog !== undefined) viewer.setFog(spec.fog);
    if (f === 'model') viewer.visit.clear();
    else if (f === 'on' || f === 'off') setAll(viewer.visit, lamps.map((l) => l.guid), f === 'on');
    else if (list) for (const [g, on] of list) viewer.visit.set(g, on);
    if (f !== undefined) viewer.lampsChanged();
    if (spec.flashlight !== undefined) viewer.setFlashlight(spec.flashlight === true || spec.flashlight === 'on');
  }
  const guids = [...new Set(lamps.map((l) => l.guid))];
  const on = guids.filter((g) => lamps.some((l) => l.guid === g && litOf(l, viewer.visit, viewer.lampMode, viewer.mood)));
  return {
    time: viewer.mood, fog: viewer.fogMode, lightFittings: viewer.lampMode,
    fittings: { total: guids.length, on: on.length, setByHand: [...viewer.visit].map(([guid, v]) => ({ guid, on: v })) },
    flashlight: viewer.flashOn ? 'on' : 'off', walking: !!viewer.walk,
    ...(viewer.safe ? { safeGraphics: true, note: 'Safe graphics is on: the view stays plain and nothing was changed.' } : {}),
  };
}

export class LampPool {
  constructor(THREE, scene) {
    this.THREE = THREE;
    const shadow = (L) => {
      L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.003; L.shadow.normalBias = 0.03; L.shadow.camera.near = 0.05;
      L.shadow.autoUpdate = false; L.shadow.needsUpdate = true;   // drawn again only when a lamp moves to the slot or the model changes
    };
    const make = (n, fn) => Array.from({ length: n }, (_, i) => { const L = fn(); L.userData.slot = null; if (i < SHADOW_LAMPS) shadow(L); scene.add(L); if (L.target) scene.add(L.target); return L; });
    this.points = make(POINT_SLOTS, () => new THREE.PointLight(0xffffff, 0, 4, 2));
    this.spots = make(SPOT_SLOTS, () => new THREE.SpotLight(0xffffff, 0, 4, 1, 0.6, 2));
    this.flash = new THREE.SpotLight(0xfff0d8, 0, 30, (20 * Math.PI) / 180, 0.55, 1.3);
    scene.add(this.flash, this.flash.target);
  }
  /** Shadows must be drawn again (a door moved, something was hidden, shadows were switched on). */
  dirty() { for (const L of [...this.points, ...this.spots]) if (L.castShadow) L.shadow.needsUpdate = true; }
  /** `chosen`: chooseLamps' answer, nearest first; `candela(lamp)` the renderer's strength for it. */
  assign(chosen, mood, candela, lamps = chosen) {
    const gain = gainOf(mood), free = { point: [...this.points], spot: [...this.spots] }, used = new Set();
    chosen.forEach((l, i) => {
      const spot = (l.kind === 'spot' || l.kind === 'area') && free.spot.length;
      const pool = spot ? free.spot : free.point;
      // the nearest two take the lights that cast shadows, the rest leave those alone while others are left
      let at = i < SHADOW_LAMPS ? pool.findIndex((x) => x.castShadow) : pool.findIndex((x) => !x.castShadow);
      if (at < 0) at = 0;
      const L = pool.splice(at, 1)[0];
      if (!L) return;
      used.add(L);
      const down = l.dir[1] < 0, y = l.p[1] - (down && !spot ? 0.15 : 0);
      const id = l.p.join() + (spot ? l.angle : '');
      if (L.userData.slot !== id) { L.userData.slot = id; if (L.castShadow) L.shadow.needsUpdate = true; }
      L.position.set(l.p[0], y, l.p[2]);
      L.color.set(l.color);
      L.distance = reachOf(l.lumens);
      L.intensity = candela(l) * gain * crowdOf(l, lamps) * (spot && l.kind === 'area' ? 2 : 1);
      if (spot) {
        L.angle = ((l.kind === 'area' ? 80 : Math.min(85, l.angle / 2)) * Math.PI) / 180;
        L.target.position.set(l.p[0] + l.dir[0], y + l.dir[1], l.p[2] + l.dir[2]); L.target.updateMatrixWorld();
      }
    });
    for (const L of [...this.points, ...this.spots]) if (!used.has(L)) L.intensity = 0;
  }
  /** The flashlight held at the eye: pos and dir are the camera's. */
  aim(on, camera) {
    const F = this.flash;
    F.intensity = on ? 6 : 0;
    if (!on) return;
    const d = camera.getWorldDirection(new this.THREE.Vector3()), r = new this.THREE.Vector3().crossVectors(d, camera.up).normalize();
    F.position.copy(camera.position).addScaledVector(r, 0.12); F.position.y -= 0.12;
    F.target.position.copy(camera.position).addScaledVector(d, 5); F.target.updateMatrixWorld();
  }
}
