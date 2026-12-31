/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-measure-ui.js: bimcraft.js's 15 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountWalkMeasure(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { getDisplayUnits, fmtLen, unitMark, lenMark, parseLen } from './model-units.js';
import { t } from './i18n.js';
import { fmtLength, fmtArea, fmtVolume, ifcDelta, distance, orthoPoint, axisSnap } from './measure.js';
import { slopeOf, twoFaces, solidVolume, roundFit, arcFit, nearestTriangle, arcPath, circlePath } from './measure-shapes.js';   // MW.1733
import { el } from './ui-util.js';
import { readAllDoors } from './walk-doors.js';
import { collectEnds } from './run-ends-model.js';   // 0.14 MW.302: Measure › Run ends
import { nearestEnd, compareEnds, distanceMm, heightDifference } from './run-ends.js';
import { toViewer } from './ifc-place.js';
import { systemLabel } from './mep-model.js';
import { tw } from './walk-drive-words.js';

export function mountWalkMeasure(ctx) {
  const { ST, ui, status, guard, locatePoint, locateCloudPoint, stopPlacing, root } = ctx;

  // GH.3-A: the eye height is shown and typed in the display unit (bare number = the pick; a unit mark is read as written); the viewer works in metres
  const eyeShow = () => {
    const u = getDisplayUnits(), m = Number(ctx.uw.height.dataset.eyeM) || 1.6, lab = ctx.uw.height.parentNode, last = lab && lab.lastChild;
    ctx.uw.height.value = fmtLen(m * 1000, u);
    if (last && last.nodeType === 3) last.textContent = unitMark(u) ? ' ' + unitMark(u) : '';
  };
  const eyeBad = () => status(t('walk.bad.height.u', { example: lenMark(1600, getDisplayUnits()) }), true);
  const walkOpts = () => {
    const h = parseLen(String(ctx.uw.height.value), getDisplayUnits()) / 1000;
    if (h > 0 && h < 10) ctx.uw.height.dataset.eyeM = String(h);
    return { height: h, gravity: ctx.uw.gravity.checked, collide: ctx.uw.collide.checked, doors: ctx.uw.doors ? ctx.uw.doors.checked : true, hand: ctx.uw.hand ? ctx.uw.hand.checked : true };
  };

  const driveModels = () => (ctx.models.length ? ctx.models : ST.model && ST.ifc ? [{ ifc: ST.ifc, model: ST.model }] : []);
  window.bimcraftDriveModels = driveModels;   // the session's watchers measure the vehicles from these

  function walkOn() {
    if (!ST.viewer || ST.mode !== 'ifc') return;
    if (ST.meas) measureOff();
    if (ST.placing) stopPlacing();
    ST.walking = true;
    // MW.1600: vehicles of the open model(s) can be driven (walk-drive.js, loaded with the first walk)
    const viewer = ST.viewer;
    Promise.all([import('./walk-drive.js'), import('./walk-drive-keep.js')]).then(([D, K]) => {
      const drive = D.driveOf(viewer);
      drive.setup({
        models: driveModels,
        note: (k, vars) => status(tw(k, vars), k !== 'drive.someone'),
        walkers: () => [...(window.bimcraftFigures?.list() || []).filter((p) => p.pose).map((p) => p.pose.f), ...(window.bimcraftSimWalkers || [])],
        keep: (items) => K.keepVehicles(items, ST.driveHost),
      });
      if (viewer.walk) viewer.applyWalk();   // the hint, if a vehicle is already in front
    }).catch((e) => console.error(e));   // i18n-ignore
    ctx.setPressed('walk', true);
    ctx.uw.bar.hidden = false;
    ctx.uw.out.textContent = t('walk.pick');
    status(t('walk.pick'));
    ST.viewer.walkPick = (pt) => {
      if (!pt) { status(t('walk.nofloor')); return; }
      const o = walkOpts();
      if (!(o.height > 0 && o.height < 10)) { eyeBad(); return; }
      ST.viewer.walkPick = null;
      // MW.70: the doors of every open model, read from the file(s) (nothing is written); Walk draws them moving, for the view only
      ST.viewer.walkDoorList = () => {
        return readAllDoors(ctx.models.length ? ctx.models : ST.model && ST.ifc ? [{ ifc: ST.ifc, model: ST.model }] : []);
      };
      ST.viewer.onWalkNote = (k) => { if (k === 'locked') status(t('walk.locked')); };
      ST.viewer.startWalk(pt, o);
      const msg = t(root.classList.contains('is-touch') ? 'walk.on.touch' : 'walk.on');
      ctx.uw.out.textContent = msg;
      status(msg);
      ui.canvas.focus?.();
    };
  }
  function walkOff() {
    ST.walking = false;
    if (ST.viewer) { ST.viewer.walkPick = null; ST.viewer.stopWalk(); }
    ctx.uw.bar.hidden = true;
    ctx.setPressed('walk', false);
  }

  const m3 = (v) => fmtLength(v);
  // MW.1733: the slope of a distance, from the horizontal
  const slopeNums = (s) => ({ deg: s.deg.toFixed(1), pct: s.pct.toFixed(1), n: String(Number(s.run.toFixed(2))) });
  const slopeText = (delta) => { const s = slopeOf(delta); return s.kind === 'slope' ? t('measure.slope', slopeNums(s)) : t('measure.slope.' + s.kind); };
  const slopeShort = (delta) => { const s = slopeOf(delta); return s.kind === 'slope' ? t('measure.slope.short', slopeNums(s)) : t('measure.slope.short.' + s.kind); };
  const distanceText = (it) => t('measure.result.distance', { d: fmtLength(it.value), dx: m3(it.delta[0]), dy: m3(it.delta[1]), dz: m3(it.delta[2]) });
  const radiusText = (r) => t('measure.result.radius', { r: fmtLength(r), d: fmtLength(r * 2) });
  /** The lines of a measurement in the bar. */
  const measurementLines = (it) => {
    if (it.kind === 'distance') return [distanceText(it), slopeText(it.delta)];
    if (it.kind === 'gap') return [t('measure.result.gap', { d: fmtLength(it.value) })];
    if (it.kind === 'angle') return [t('measure.result.angle', { a: it.value.toFixed(1) }), t('measure.result.apart', { d: fmtLength(it.dist) })];
    if (it.kind === 'volume') return [t('measure.result.volume', { name: it.name, v: fmtVolume(it.value) }), ...(it.cut ? [t('measure.volume.cut')] : [])];
    if (it.kind === 'radius') return [radiusText(it.value)];
    return [it.kind === 'area' ? t('measure.result.area', { a: fmtArea(it.value) }) : it.text];
  };
  const measurementText = (it) => measurementLines(it).join(' · ');
  /** The short value beside the drawing. */
  const labelText = (it) => it.kind === 'distance' ? fmtLength(it.value) + '\n' + slopeShort(it.delta)
    : it.kind === 'plan' || it.kind === 'gap' ? fmtLength(it.value) : it.kind === 'point' ? it.label : it.kind === 'area' ? fmtArea(it.value)
      : it.kind === 'angle' ? it.value.toFixed(1) + '°' : it.kind === 'radius' ? radiusText(it.value)
        : [t('measure.result.volume', { name: it.name, v: fmtVolume(it.value) }), ...(it.cut ? [t('measure.volume.cut')] : [])].join('\n');

  // ---- MW.302: Measure › Run ends. The ends come from the model (run-ends-model.js) once, and again when the model has changed.
  let endsMemo = null;
  function runEnds() {
    const e = ST.mode === 'ifc' && ST.editor?.mid != null ? ST.editor : null;
    if (!e) return [];
    const key = e.mid + ':' + e.changes.length + ':' + e.undone.length;
    if (endsMemo && endsMemo.key === key) return endsMemo.list;
    let list = [];
    try { const C = ctx.coordMatrix(); list = collectEnds(e).map((x) => ({ ...x, p: ctx.toWorld(toViewer(C, x.point)) })); } catch (err) { console.error(err); }
    endsMemo = { key, list };
    return list;
  }
  const sizeText = (e) => {
    const u = getDisplayUnits();
    if (!e.w) return '';
    if (e.shape === 'round') return t('measure.runends.round', { d: fmtLen(e.w, u) });
    return t(e.shape === 'oval' ? 'measure.runends.oval' : 'measure.runends.rect', { w: fmtLen(e.w, u), h: fmtLen(e.h || e.w, u) });
  };
  const endName = (e) => {
    const kind = t('measure.runends.kind.' + (['pipe', 'duct', 'tray', 'conduit', 'cable', 'equipment'].includes(e.kind) ? e.kind : 'other'));
    const own = e.ownerName || e.name;   // the part's own name already says its system
    const sys = !own && e.run && (e.kind === 'pipe' || e.kind === 'duct') && e.system ? ' ' + systemLabel(e.kind, e.system) : '';
    const nm = own ? ' ' + own : '';
    const size = sizeText(e);
    const lead = own && own.toLowerCase().startsWith(kind.toLowerCase()) ? '' : kind;   // "Pipe 1\" …" needs no second "Pipe"
    return (lead + sys + nm).trim() + (size ? ', ' + size : '');
  };
  /** The lines under a run-end measurement: the distance, the height difference on its own line, the two ends by name and size, and a note when they differ. */
  function runEndLines(ea, eb, it) {
    const dz = heightDifference(ea, eb), u = getDisplayUnits();
    const lines = [t('measure.result.distance', { d: fmtLength(it.value), dx: fmtLength(it.delta[0]), dy: fmtLength(it.delta[1]), dz: fmtLength(it.delta[2]) })];
    lines.push(Math.abs(dz) < 0.5 ? t('measure.runends.height.same') : t(dz > 0 ? 'measure.runends.height.up' : 'measure.runends.height.down', { h: fmtLen(Math.abs(dz), u) }));
    lines.push(slopeText(it.delta));
    lines.push(t('measure.runends.between', { a: endName(ea), b: endName(eb) }));
    const c = compareEnds(ea, eb);
    if (c) lines.push(t('measure.runends.note.' + c.why, { a: sizeText(ea) || endName(ea), b: sizeText(eb) || endName(eb) }));
    return lines;
  }

  function measureOn(kind = 'distance') {
    ST.paintUi?.close();   // 0.5 RC.7: Measure and Paint both take the 3D view's clicks
    if (!ST.viewer || (ST.mode !== 'ifc' && !ST.pc?.has())) return;
    if (ST.placing) stopPlacing();
    ST.meas = { mode: kind, a: null, hover: null, get items() { return ST.mlist?.views() || []; } };   // MW.1702: the kept list (measure-list-ui.js), which outlives the tool
    // PERF.81: the corners and edges of a large element come a moment after the pointer: the viewer then has us look again, where the pointer is by then
    let at = null;
    const again = () => { if (ST.viewer?.measuring?.move === move) move(...at); };
    const move = (x, y) => { at = [x, y]; ST.meas.hover = measureHit(x, y, again); redrawMeasure(); };
    ST.viewer.measuring = { move, click: measureClick };
    ui.canvasWrap.classList.add('is-measuring');
    ctx.um.bar.hidden = false;
    syncMeasureBar();
    redrawMeasure();
    ctx.setPressed('measure', true);
    status(t('measure.start'));
  }
  function measureOff() {
    ST.meas = null;
    if (ST.viewer) { ST.viewer.measuring = null; ST.viewer.setMeasureOverlay(null); }
    ui.canvasWrap.classList.remove('is-measuring');
    ctx.um.labels.replaceChildren();
    ctx.um.bar.hidden = true;
    ctx.setPressed('measure', false);
    redrawMeasure();   // MW.1702: the list open, or "Show in the view" ticked, keeps the measurements drawn
  }
  function syncMeasureBar() {
    ctx.um.bar.querySelector('[data-measure-ortho]')?.setAttribute('aria-pressed', String(ST.measOrtho));
    ctx.um.bar.querySelectorAll('[data-measure-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.measureMode === ST.meas.mode ? 'true' : 'false'));
    const last = ST.meas.items[ST.meas.items.length - 1];
    ctx.um.out.textContent = last ? (last.lines ? last.lines.join('\n') : last.text) : '';
    ctx.um.out.classList.toggle('is-lines', !!last?.lines);
    if (ST.meas.a && ST.meas.mode === 'faces') { ctx.um.out.textContent = t('measure.faces.second'); ctx.um.out.classList.remove('is-lines'); }
    ctx.um.copy.hidden = !(last && last.kind === 'point' && last.geo);
  }
  // 0.14 MW.346: a measurement is kept where it is in the MODEL (`home`, the element's key) and drawn where the exploded view shows it.
  const offOf = (key) => ST.viewer?.shiftOfKey?.(key) || [0, 0, 0];
  const drawn = (p, key) => { const o = offOf(key); return [p[0] + o[0], p[1] + o[1], p[2] + o[2]]; };
  const home = (p, key) => { const o = offOf(key); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; };
  const endKey = (e) => (e?.owner === null || e?.owner === undefined ? null : (ST.model?.keyBase || 0) + e.owner);
  function measureClick(x, y) {
    const h = measureHit(x, y);
    if (!h) { status(t(ST.meas.mode === 'runends' ? 'measure.runends.none' : 'measure.nothing')); return; }
    if (ST.meas.mode === 'faces') { clickFace(h); return; }
    if (ST.meas.mode === 'volume') { clickVolume(h); return; }
    if (ST.meas.mode === 'radius') { clickRadius(h); return; }
    if (ST.meas.mode === 'runends') {
      if (!ST.meas.a) { ST.meas.a = h.home; ST.meas.aKey = h.key; ST.meas.aEnd = h.end; status(t('measure.runends.second')); syncMeasureBar(); redrawMeasure(); return; }
      if (h.end === ST.meas.aEnd) { status(t('measure.runends.same')); return; }
      const a = ST.meas.a, b = h.home, d = ifcDelta(a, b);
      const it = { kind: 'distance', a, b, aKey: ST.meas.aKey, bKey: h.key, value: distance(a, b), delta: d, ends: [ST.meas.aEnd, h.end], runEnds: true };
      it.lines = runEndLines(ST.meas.aEnd, h.end, it); it.text = it.lines.join(' · ');
      it.value = distanceMm(ST.meas.aEnd, h.end) / 1000;   // from the file's own numbers, not the drawn view
      it.lines[0] = t('measure.result.distance', { d: fmtLength(it.value), dx: fmtLength(it.delta[0]), dy: fmtLength(it.delta[1]), dz: fmtLength(it.delta[2]) });
      ST.mlist?.keep(it); ST.meas.a = null; ST.meas.aEnd = null; status('');
      syncMeasureBar(); redrawMeasure();
      return;
    }
    if (ST.meas.mode === 'point') { const at = { ...h, point: h.home }; guard(() => (h.snap === 'cloud' && (!ctx.models.length || h.key === null) ? locateCloudPoint(at) : locatePoint(at))); return; }
    if (ST.meas.mode === 'area') {
      if (!h.face || !h.face.tris.length) { status(t('measure.nothing')); return; }
      const off = offOf(h.key), T = off.some((v) => v) ? h.face.tris.map((v, i) => v - off[i % 3]) : h.face.tris, c = [0, 0, 0];
      for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) c[k] += T[i + k] / (T.length / 3);
      const it = { kind: 'area', tris: T, center: c, aKey: h.key, value: h.face.area }; it.text = measurementText(it); ST.mlist?.keep(it);
    } else if (!ST.meas.a) { ST.meas.a = h.home; ST.meas.aKey = h.key; status(t('measure.second')); }
    else {
      const a = ST.meas.a, b = h.home, d = ifcDelta(a, b);
      const it = { kind: 'distance', a, b, aKey: ST.meas.aKey, bKey: h.key, value: distance(a, b), delta: d }; it.lines = measurementLines(it); it.text = it.lines.join(' · ');
      ST.meas.a = null; ST.mlist?.keep(it);
      status('');
    }
    syncMeasureBar();
    redrawMeasure();
  }
  // ---- MW.1733: two faces, volume, radius. All points are the model's own (the exploded view's shift taken off).
  const homeSoup = (list, key) => { const o = offOf(key); return o.some((v) => v) ? list.map((v, i) => v - o[i % 3]) : list; };
  const done = (it) => { it.lines = measurementLines(it); it.text = it.lines.join(' · '); ST.meas.a = null; ST.meas.first = null; ST.mlist?.keep(it); status(''); syncMeasureBar(); redrawMeasure(); };
  function clickFace(h) {
    if (!h.face?.tris.length) { status(t('measure.faces.none')); return; }
    const face = { tris: homeSoup(h.face.tris, h.key), p: h.home, key: h.key };
    if (!ST.meas.a) { ST.meas.first = face; ST.meas.a = h.home; ST.meas.aKey = h.key; status(t('measure.faces.second')); syncMeasureBar(); redrawMeasure(); return; }
    const one = ST.meas.first, r = one && twoFaces(one.tris, one.p, face.tris, face.p);
    if (!r) { status(t('measure.faces.none')); return; }
    if (r.kind === 'gap') done({ kind: 'gap', value: r.value, a: r.a, b: r.b, delta: ifcDelta(r.a, r.b), aKey: one.key, bKey: face.key });
    else done({ kind: 'angle', value: r.value, dist: r.dist, pts: [r.center, r.s1, r.s2, r.p1, r.p2], aKey: one.key, bKey: face.key });
  }
  const nameOf = (key) => {
    const m = key === null ? null : ctx.entryOf(key);
    if (!m) return '';
    const id = key - (m.model.keyBase || 0);
    let v = '';
    try { v = m.ifc.api.GetLine(m.model.modelID, id)?.Name?.value || ''; } catch (e) { /* no line: the class says what it is */ }
    return v || String(m.model.classOf?.get(id) || '');
  };
  function clickVolume(h) {
    if (h.key === null) { status(t('measure.nothing')); return; }
    const soup = ST.viewer.elementSoup(h.key), name = nameOf(h.key);
    let cut = false;
    for (let i = 0; i + 2 < soup.length && !cut; i += 3) cut = !ST.viewer.keeps([soup[i], soup[i + 1], soup[i + 2]]);
    const r = solidVolume(homeSoup(soup, h.key));
    if (!r.closed) {
      const said = t('measure.volume.open', { name });
      syncMeasureBar(); ctx.um.out.classList.remove('is-lines'); ctx.um.out.textContent = said; status(said);
      return;
    }
    const s = homeSoup(soup, h.key), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.length; i++) { min[i % 3] = Math.min(min[i % 3], s[i]); max[i % 3] = Math.max(max[i % 3], s[i]); }
    done({ kind: 'volume', value: r.volume, name, cut, center: min.map((v, k) => (v + max[k]) / 2), aKey: h.key });
  }
  function clickRadius(h) {
    if (h.key === null) { status(t('measure.nothing')); return; }
    const soup = homeSoup(ST.viewer.elementSoup(h.key), h.key);
    let fit = null;
    if (h.face?.tris.length) {
      const f = homeSoup(h.face.tris, h.key);
      fit = roundFit(soup, nearestTriangle(soup, [0, 1, 2].map((k) => (f[k] + f[k + 3] + f[k + 6]) / 3)));
    }
    if (!fit && (h.snap === 'edge' || h.snap === 'vertex')) fit = arcFit(soup, h.home);
    if (!fit) { const said = t('measure.radius.none'); syncMeasureBar(); ctx.um.out.classList.remove('is-lines'); ctx.um.out.textContent = said; status(said); return; }
    // the circle goes through the clicked point; its center is the one of the fit, level with the click
    const c = fit.center, a = fit.axis, along = fit.shape === 'sphere' ? 0 : (h.home[0] - c[0]) * a[0] + (h.home[1] - c[1]) * a[1] + (h.home[2] - c[2]) * a[2];
    const center = [0, 1, 2].map((k) => c[k] + a[k] * along);
    let d = [0, 1, 2].map((k) => h.home[k] - center[k]), l = Math.hypot(...d);
    if (!(l > 1e-9)) { d = [1, 0, 0]; l = 1; }
    const through = [0, 1, 2].map((k) => center[k] + d[k] * fit.radius / l);
    // a sphere: the upright great circle through the click
    let n = a;
    if (fit.shape === 'sphere') { const x = [-d[2], 0, d[0]], xl = Math.hypot(...x); n = xl > 1e-9 ? x.map((v) => v / xl) : [1, 0, 0]; }
    done({ kind: 'radius', value: fit.radius, shape: fit.shape, pts: [center, through, center.map((v, k) => v + n[k])], aKey: h.key });
  }

  function measureHit(x, y, later = null) {   // later: ST.viewer.measureAt
    if (ST.meas?.mode === 'runends') {   // the pointer snaps to the nearest run end on screen (the same snap call, another source)
      const all = runEnds();
      const shown = ST.viewer.explode ? all.map((e) => ({ ...e, p: drawn(e.p, endKey(e)), of: e })) : all;
      const f = nearestEnd(shown, [x, y], (p) => { const q = ST.viewer.project(p); return q ? [q.x, q.y] : null; }, 16);
      if (!f) return null;
      const end = f.end.of || f.end;
      return { key: endKey(end), point: f.end.p, home: end.p, snap: 'runend', end, face: null };
    }
    const hit = ST.viewer.measureAt(x, y, later);
    if (!hit) return hit;
    const h = { ...hit, home: hit.snap === 'cloud' ? hit.point : home(hit.point, hit.key) };
    if (!ST.meas?.a || ST.meas.mode !== 'distance' || h.snap === 'vertex') return h;
    // square to the first point in the model, not in the pulled-apart picture
    const at = (p, snap) => ({ ...h, home: p, point: h.snap === 'cloud' ? p : drawn(p, h.key), snap });
    if (ST.measOrtho || ST.measShift) {   // GH.3-C: held orthogonal (toggle or Shift): the nearest axis; the horizontal two only when looking straight down
      const dir = ST.viewer.camera.position.clone().sub(ST.viewer.controls.target);
      const o = orthoPoint(ST.meas.a, h.home, Math.abs(dir.y) > 0.98 * dir.length());
      return o.point[0] === h.home[0] && o.point[1] === h.home[1] && o.point[2] === h.home[2] ? { ...h, snap: 'ortho' } : at(o.point, 'ortho');
    }
    const point = axisSnap(ST.meas.a, h.home, [x, y], (p) => { const q = ST.viewer.project(h.snap === 'cloud' ? p : drawn(p, h.key)); return q ? [q.x, q.y] : null; });
    return point === h.home ? h : at(point, 'axis');
  }
  // GH.3-C: Shift held = orthogonal for as long as it is held (read from the keys and from every pointer event, so a click with Shift counts)
  const shiftNow = (v) => { if (v === ST.measShift) return; ST.measShift = v; if (ST.meas?.a) { ST.meas.hover = measureHit(ST.meas.lastX ?? 0, ST.meas.lastY ?? 0) || ST.meas.hover; redrawMeasure(); } };

  let overlayOn = false;   // MW.1702: the kept measurements are drawn without the tool too
  function redrawMeasure() {
    if (!ST.viewer) return;
    const kept = ST.meas ? ST.meas.items : ST.mlist?.drawn() || [];
    if (!ST.meas && !kept.length) { if (overlayOn) { overlayOn = false; ST.viewer.setMeasureOverlay(null); ctx.um.labels.replaceChildren(); } return; }
    const lines = [], points = [], faces = [], strong = [], marks = [];
    for (const it of kept) {
      const sel = ST.mlist?.selected(it.id);
      if (it.kind === 'distance' || it.kind === 'gap') { const a = drawn(it.a, it.aKey), b = drawn(it.b, it.bKey); lines.push([a, b]); points.push(a, b); if (sel) strong.push([a, b]); }
      else if (it.kind === 'angle' || it.kind === 'radius') {
        const path = shapeLines(it);
        for (let i = 0; i < path.length; i++) { lines.push(path[i]); if (sel) strong.push(path[i]); }
        if (it.kind === 'angle') points.push(drawn(it.pts[3], it.aKey), drawn(it.pts[4], it.bKey)); else points.push(drawn(it.pts[0], it.aKey), drawn(it.pts[1], it.aKey));
      }
      else if (it.kind === 'volume') { const a = drawn(it.center, it.aKey); points.push(a); if (sel) marks.push(a); }
      else if (it.kind === 'plan') { it.chain.forEach((p, i) => { points.push(p); if (i) { lines.push([it.chain[i - 1], p]); if (sel) strong.push([it.chain[i - 1], p]); } }); }
      else if (it.kind === 'point') { const a = drawn(it.a, it.aKey); points.push(a); if (sel) marks.push(a); }
      else { const o = offOf(it.aKey), f = o.some((v) => v) ? it.tris.map((v, i) => v + o[i % 3]) : it.tris; if (f.length) faces.push(f); else points.push(drawn(it.center, it.aKey)); if (sel) { marks.push(drawn(it.center, it.aKey)); if (f.length) faces.push(f); } }
    }
    const h = ST.meas?.hover;
    if (ST.meas?.a) { const a = drawn(ST.meas.a, ST.meas.aKey); points.push(a); if (h) lines.push([a, h.point]); }
    if ((ST.meas?.mode === 'area' || ST.meas?.mode === 'faces') && h?.face?.tris.length) faces.push(h.face.tris);
    if (ST.meas?.mode === 'faces' && ST.meas.a && ST.meas.first) { const o = offOf(ST.meas.aKey); faces.push(Float32Array.from(ST.meas.first.tris, (v, i) => v + o[i % 3])); }
    if (ST.meas?.mode === 'faces' && !ST.meas.a && ctx.um.out.textContent === t('measure.faces.second')) syncMeasureBar();   // Esc dropped the first face
    overlayOn = true;
    ST.viewer.setMeasureOverlay({ lines, points, faces, strong, marks, hover: h && ST.meas.mode !== 'area' ? h : null });
    placeMeasureLabels();
  }
  /** MW.1733: the arc of an angle with its two arms, or a fitted circle with the cross at its center. */
  function shapeLines(it) {
    const seg = (p) => p.slice(1).map((q, i) => [p[i], q]);
    const P = it.pts.map((p) => drawn(p, it.aKey));
    if (it.kind === 'angle') return [[P[0], P[1]], [P[0], P[2]], ...seg(arcPath(P[0], P[1], P[2]))];
    const [c, q, tip] = P, ring = circlePath(c, tip, q), m = 0.15;
    const u = ring[0].map((v, k) => v - c[k]), w = ring[16].map((v, k) => v - c[k]);
    return [...seg(ring), ...[u, w].map((d) => [c.map((v, k) => v - d[k] * m), c.map((v, k) => v + d[k] * m)])];
  }
  /** Where a measurement's label stands. */
  function labelAt(it) {
    const mid = (a, b) => a.map((v, k) => (v + b[k]) / 2);
    if (it.kind === 'plan') { const k = Math.floor((it.chain.length - 1) / 2); return mid(it.chain[k], it.chain[k + 1]); }
    if (it.kind === 'angle') { const [c, s1, s2] = it.pts.map((p) => drawn(p, it.aKey)); return arcPath(c, s1, s2, 2)[1]; }
    if (it.kind === 'radius') return drawn(it.pts[1], it.aKey);
    const a = drawn(it.a || it.center, it.aKey);
    return it.kind === 'distance' || it.kind === 'gap' ? mid(a, drawn(it.b, it.bKey)) : a;
  }
  /** Each measurement's value beside it (distances at the middle, areas at the face's centre), redrawn with the camera. */
  function placeMeasureLabels() {
    if (!ST.viewer) return;
    const kept = ST.meas ? ST.meas.items : overlayOn ? ST.mlist?.drawn() || [] : [];
    if (!ST.meas && !kept.length) return;
    const wrap = ui.canvasWrap.getBoundingClientRect();
    const tags = [], open = !!ST.mlist?.state && ST.mlist.showing();
    kept.forEach((it, i) => {
      const p = ST.viewer.project(labelAt(it));
      if (!p) return;
      tags.push(el('span', { className: 'bc-measure-label' + (open ? ' is-pick' : '') + (ST.mlist?.selected(it.id) ? ' is-sel' : ''), 'data-measure-label': String(i), 'data-measure-id': String(it.id), style: 'left:' + (p.x - wrap.left).toFixed(1) + 'px;top:' + (p.y - wrap.top).toFixed(1) + 'px' }, labelText(it)));
    });
    const h = ST.meas?.hover;
    if (h && ST.meas.mode !== 'area') {
      const p = ST.viewer.project(h.point);
      if (p) tags.push(el('span', { className: 'bc-measure-label', style: 'left:' + (p.x - wrap.left).toFixed(1) + 'px;top:' + (p.y - wrap.top).toFixed(1) + 'px;opacity:.75' }, t('measure.snap.' + h.snap)));
    }
    ctx.um.labels.replaceChildren(...tags);
  }

  ST.redrawMeasure = redrawMeasure;   // 0.14 MW.346: the exploded view moves what is drawn under a measurement

  // the command's button (the registry clicks it from every menu style): Measure, with Run ends in hand
  const runOpener = el('button', { type: 'button', hidden: true, tabIndex: -1, 'aria-hidden': 'true', 'data-measure-runends-open': '', onClick: () => {
    if (ST.mode !== 'ifc') { status(t('model.needs.ifc'), true); return; }
    if (!ST.meas) measureOn('runends');
    else { ST.meas.mode = 'runends'; ST.meas.a = null; syncMeasureBar(); redrawMeasure(); }
    status(t('measure.runends.start'));
  } });
  (root || document.body).append(runOpener);
  window.bimcraftRunEnds = () => runEnds().map((e) => ({ ...e, screen: (() => { const q = ST.viewer?.project(e.p); return q ? [q.x, q.y] : null; })() }));   // test hook

  return { eyeShow, eyeBad, walkOpts, walkOn, walkOff, measurementText, measurementLines, measureOn, measureOff, syncMeasureBar, shiftNow, redrawMeasure, placeMeasureLabels, runEndLines };
}
