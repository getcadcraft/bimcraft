/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-path-ui.js (MW.320): the sun path in the 3D view. A compass ring on the ground round the model, the sun's arcs for 21 June, 21 December,
 * the March equinox and the chosen date (from envir/solar.js by sun-shadows.js sunCourse, so a southern place has its arcs to the north), hour
 * ticks with numbers on the chosen date's arc, and the sun as a disc that is dragged along that arc to set the time. The date and time are
 * sun-shadows-state.js's (the plan's shadow and the 3D view's own sun use the same two), never a second pair.
 *   mountSunPath(A, modelUi, { entry, el, redraw, keep }) → { sync(), timeChanged(), info() }
 */
import * as THREE from 'three';
import { sunTime, setSunTime } from './sun-shadows-state.js';
import { sunAtLocal, sunCourse, clockText } from './sun-shadows.js';
import { sunriseSunset, utcOffsetFor } from './envir/solar.js';
import { siteOf } from './daylight-bim-sky.js';
import { readTrueNorth } from './views-model.js';
import { ModelWriter } from './model-write.js';
import { mul4 } from './ifc-util.js';
import { doyOf } from './looks3d.js';

const YUP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1], S3 = [0.001, 0, 0, 0, 0, 0.001, 0, 0, 0, 0, 0.001, 0, 0, 0, 0, 1];
const COLORS = { june: 0xe8710a, december: 0x2563eb, equinox: 0x16a34a, day: 0xdc2626, ring: 0x6b7280 };

export function mountSunPath(A, modelUi, { entry, el, redraw, keep, view = () => null }) {
  const now = () => sunTime(view()), setNow = (p) => setSunTime(p, view());   // MW.1411: the sun of the view shown (its named sun, else the project's)
  const t = (k, v) => A.t('sun.path.' + k, v);
  let on = false, group = null, data = null, button = null, out = null, bound = null, drag = false, touched = false, before = null, frame = 0;
  const viewer = () => A.host.viewer?.();
  const root = () => A.root;

  /** The place, true north and the matrix from the file's model mm to the 3D view, or null. */
  function placeHere() {
    const v = viewer(), ed = A.ed(), h = entry();
    if (!v || !ed || !h) return null;
    const w = new ModelWriter(ed.W, ed.api, ed.mid), found = siteOf(w.api, w.mid);
    if (!found || !Number.isFinite(found.lat) || !Number.isFinite(found.lon)) return null;
    let north = [0, 1];
    try { north = readTrueNorth(w, true).north; } catch (e) { /* the model's +Y */ }
    const M = mul4(v.modelMatrix(h.mi), mul4(Array.from(w.api.GetCoordinationMatrix(w.mid)), mul4(YUP, S3)));
    const dir = ([x, y, z]) => new THREE.Vector3(M[0] * x + M[4] * y + M[8] * z, M[1] * x + M[5] * y + M[9] * z, M[2] * x + M[6] * y + M[10] * z).normalize();
    const groundY = M[13];
    return { site: { lat: found.lat, lon: found.lon, tz: Math.round(found.lon / 15), north }, dir, groundY };
  }

  function label(text, color, size) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.font = '700 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = '#fff'; g.strokeText(text, 32, 34); g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillText(text, 32, 34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
    s.scale.set(size, size, 1); s.renderOrder = 41; return s;
  }
  function disc() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fillStyle = '#facc15'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#b45309'; g.stroke();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
    s.scale.set(0.05, 0.05, 1); s.renderOrder = 42; return s;
  }
  const line = (pts, color, opacity = 1) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, toneMapped: false })); l.renderOrder = 40; return l; };

  function clear() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    group.removeFromParent(); group = null; data = null;
  }
  function build() {
    clear();
    const v = viewer(), P = placeHere();
    if (!v || !P || v.box.isEmpty()) return false;
    const c = v.box.getCenter(new THREE.Vector3()), size = v.box.getSize(new THREE.Vector3());
    const center = new THREE.Vector3(c.x, P.groundY, c.z), R = Math.max(8, Math.hypot(size.x, size.z) * 0.8, size.y * 1.4);
    const date = now().date, year = date.slice(0, 4), at = (d) => center.clone().addScaledVector(P.dir(d), R);
    group = new THREE.Group(); group.name = 'cc-sunpath';
    const ring = [];
    for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; ring.push(at([Math.sin(a), Math.cos(a), 0])); }
    group.add(line(ring, COLORS.ring));
    const n = P.site.north, len = Math.hypot(n[0], n[1]) || 1, N = [n[0] / len, n[1] / len];
    const compass = {};
    for (const [key, d] of [['n', [N[0], N[1], 0]], ['e', [N[1], -N[0], 0]], ['s', [-N[0], -N[1], 0]], ['w', [-N[1], N[0], 0]]]) {
      const p = at(d); compass[key] = p; const s = label(t(key), COLORS.ring, 0.05); s.position.copy(p); group.add(s);
      group.add(line([at(d.map((x) => x * 0.94)), at(d)], COLORS.ring));
    }
    const arcs = {};
    for (const [key, d, color, opacity] of [['june', year + '-06-21', COLORS.june, 0.8], ['december', year + '-12-21', COLORS.december, 0.8], ['equinox', year + '-03-20', COLORS.equinox, 0.8], ['day', date, COLORS.day, 1]]) {
      const course = sunCourse(P.site, d, 10);
      arcs[key] = course.map((s) => at(s.dir));
      if (arcs[key].length > 1) group.add(line(arcs[key], color, opacity));
    }
    const ticks = [];
    for (let h = 0; h < 24; h++) {
      const s = sunAtLocal(P.site, date, h * 60);
      if (!s.up) continue;
      const p = at(s.dir), inner = center.clone().addScaledVector(P.dir(s.dir), R * 0.96);
      group.add(line([inner, p], COLORS.day));
      const sp = label(String(h), COLORS.day, 0.036); sp.position.copy(center.clone().addScaledVector(P.dir(s.dir), R * 1.07)); group.add(sp);
      ticks.push(h);
    }
    const sun = disc();
    group.add(sun);
    v.scene.add(group);
    const off = utcOffsetFor(date, P.site.tz);
    data = { P, center, R, date, sun, arcs, ticks, compass, rise: sunriseSunset(date, off, P.site.lat, P.site.lon), course: sunCourse(P.site, date, 5) };
    place();
    return true;
  }
  /** The disc at the chosen time, the 3D view's own sun the same, and the words beside. */
  function place() {
    const v = viewer();
    if (!v || !data) return;
    const { date, minutes } = now(), s = sunAtLocal(data.P.site, date, minutes);
    data.sun.visible = !!s.up;
    if (s.up) data.sun.position.copy(data.center.clone().addScaledVector(data.P.dir(s.dir), data.R));
    follow(s.up ? data.P.dir(s.dir) : null, s);
    const r = data.rise, times = r?.sunrise != null && r?.sunset != null ? t('times', { sunrise: clockText(r.sunrise), sunset: clockText(r.sunset) }) : A.t('sun.down.polar');
    if (out) out.textContent = date + ' ' + clockText(minutes) + ' · ' + times;
    v.render();
  }
  /** The 3D view's own sun setting (its date and time fields, its light and shadows) takes the shared date and time. */
  function follow(dir, s = null) {
    const v = viewer(), { date, minutes } = now();
    if (!v || (!on && !touched)) return;
    const dateIn = root().querySelector('[data-sun-date]'), timeIn = root().querySelector('[data-time-set]');
    if (dateIn) dateIn.value = date;
    v.doy = doyOf(date);
    v.sunExact = dir ? [dir.x, dir.y, dir.z] : null;
    v.sunExactInfo = s && Number.isFinite(s.alt) ? { elevation: s.alt, azimuth: s.az } : null;
    v.setTime(minutes / 60);
    if (!dir && on) { v.sun.intensity = 0.25; v.render(); }   // below the horizon here, whatever the mood of the hour says
    if (timeIn) timeIn.value = String(Math.round(minutes / 30) / 2);
  }

  /** The sun path off, the 3D view's own sun in use: its direction from the same place, date and time. */
  function follow3d() {
    const P = placeHere();
    if (!P) return;
    const { date, minutes } = now(), s = sunAtLocal(P.site, date, minutes);
    follow(s.up ? P.dir(s.dir) : null, s);
  }
  function setOn(next) {
    const v = viewer();
    if (next) {
      if (!v || !placeHere()) { A.host.status(A.t('sun.noplace'), true); return; }
      modelUi.need3d?.();
      const dateIn = root().querySelector('[data-sun-date]');
      before = { time: v.time, doy: v.doy, date: dateIn?.value || '' };
      on = true;
      if (!build()) { on = false; return; }
      frameAll();
      A.host.status(t('said'));
    } else {
      on = false; clear();
      if (v && before && !touched) {
        const dateIn = root().querySelector('[data-sun-date]');
        v.sunExact = null; v.sunExactInfo = null; v.doy = before.doy; if (dateIn) dateIn.value = before.date;
        v.setTime(before.time);
      }
      if (v) v.render();
    }
    button?.setAttribute('aria-pressed', String(on));
    button?.classList.toggle('active', on);
    if (out) out.hidden = !on;
  }
  /** Step back far enough to see the whole ring and the highest arc. */
  function frameAll() {
    const v = viewer();
    if (!v || !data) return;
    const half = (v.camera.fov * Math.PI) / 360, need = (data.R * 1.15) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * v.camera.aspect)));
    const dir = v.camera.position.clone().sub(v.controls.target).normalize();
    if (dir.y < 0.35) dir.set(0.55, 0.6, 0.6).normalize();
    v.controls.target.copy(data.center);
    v.camera.position.copy(data.center).addScaledVector(dir, need);
    v.camera.near = Math.min(v.camera.near, 0.1); v.camera.far = Math.max(v.camera.far, need * 4); v.camera.updateProjectionMatrix();
    v.controls.update(); v.render();
  }

  const onDisc = (e) => { const v = viewer(); if (!on || !data?.sun.visible) return false; const s = v.project(data.sun.position.toArray()); return !!s && Math.hypot(s.x - e.clientX, s.y - e.clientY) <= 16; };
  function dragTo(e) {
    const v = viewer();
    let best = null, bd = Infinity;
    for (const s of data.course) {
      const q = v.project(data.center.clone().addScaledVector(data.P.dir(s.dir), data.R).toArray());
      if (!q) continue;
      const d = Math.hypot(q.x - e.clientX, q.y - e.clientY);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best || best.minutes === now().minutes) return;
    setNow({ minutes: best.minutes });
    place(); redraw();
  }
  function bind() {
    const v = viewer();
    if (!v || bound === v.canvas) return;
    bound = v.canvas;
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    bound.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !onDisc(e)) return; eat(e); drag = true; viewer().controls.enabled = false; try { bound.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } }, true);
    bound.addEventListener('pointermove', (e) => { if (!drag) return; eat(e); dragTo(e); }, true);
    const end = (e) => { if (!drag) return; eat(e); drag = false; viewer().controls.enabled = true; keep(); };
    bound.addEventListener('pointerup', end, true);
    bound.addEventListener('pointercancel', end, true);
  }
  function build3dControls() {
    const beside = root().querySelector('[data-toggle="spaces"]');
    if (!beside) return;
    button = el('button', { type: 'button', className: 'bc-tool', 'data-sun-path': '', 'aria-pressed': 'false', title: t('title') }, el('i', { className: 'bi bi-sun', 'aria-hidden': 'true' }), el('span', {}, t('label')));
    button.addEventListener('click', () => setOn(!on));
    beside.after(button);
    const after = root().querySelector('[data-sun-out]');
    out = el('output', { className: 'bc-looks-sun', 'data-sunpath-out': '', 'aria-live': 'polite' });
    out.hidden = true;
    after?.after(out);
    // the 3D view's own date and time fields write the same stored date and time (their own handlers run first)
    root().querySelector('[data-sun-date]')?.addEventListener('change', (e) => { if (!e.target.value) return; touched = true; setNow({ date: e.target.value }); if (on) build(); else follow3d(); redraw(); keep(); });
    const timeIn = root().querySelector('[data-time-set]');
    timeIn?.addEventListener('input', () => { touched = true; setNow({ minutes: Math.min(1439, Math.round(Number(timeIn.value) * 60)) }); if (on) place(); redraw(); });
    timeIn?.addEventListener('change', () => keep());
  }
  build3dControls();

  return {
    sync() {
      bind();
      if (!on) return;
      // the model was rebuilt, or the date changed: draw the path again
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (on && !drag && A.ed() && (!group || !group.parent || data?.date !== now().date)) build(); else if (on && !drag) place(); });
    },
    // a change on a plan moves the 3D view's own sun too, with the path on or off: one date and time
    timeChanged() { if (on) { if (data?.date !== now().date) build(); else place(); } else { touched = true; follow3d(); } },
    info() {
      const v = viewer();
      if (!on || !data || !v) return { on };
      const scr = (p) => v.project(p.toArray());
      return { on, date: data.date, ticks: data.ticks, rise: data.rise, arcs: Object.fromEntries(Object.entries(data.arcs).map(([k, a]) => [k, a.length])), sun: data.sun.visible ? scr(data.sun.position) : null,
        east: scr(data.compass.e), west: scr(data.compass.w), first: data.arcs.day.length ? scr(data.arcs.day[0]) : null, center: scr(data.center),
        points: data.course.filter((s) => s.minutes % 60 === 0).map((s) => ({ minutes: s.minutes, ...scr(data.center.clone().addScaledVector(data.P.dir(s.dir), data.R)) })),
        firstDir: data.course.length ? data.P.dir(data.course[0].dir).toArray() : null, eastDir: data.P.dir([data.P.site.north[1], -data.P.site.north[0], 0]).toArray(), path: !!group?.parent, exact: !!v.sunExact, said: v.sunInfo() };
    },
  };
}
