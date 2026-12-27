/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-measure-ui.js: bimcraft.js's 15 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountWalkMeasure(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { getDisplayUnits, fmtLen, unitMark, lenMark, parseLen } from './model-units.js';
import { t } from './i18n.js';
import { fmtLength, fmtArea, ifcDelta, distance, orthoPoint, axisSnap } from './measure.js';
import { el } from './ui-util.js';
import { readAllDoors } from './walk-doors.js';
import { collectEnds } from './run-ends-model.js';   // 0.14 MW.302: Measure › Run ends
import { nearestEnd, compareEnds, distanceMm, heightDifference } from './run-ends.js';
import { toViewer } from './ifc-place.js';
import { systemLabel } from './mep-model.js';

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
    const h = parseLen(String(ctx.uw.height.value).replace(',', '.'), getDisplayUnits()) / 1000;
    if (h > 0 && h < 10) ctx.uw.height.dataset.eyeM = String(h);
    return { height: h, gravity: ctx.uw.gravity.checked, collide: ctx.uw.collide.checked, doors: ctx.uw.doors ? ctx.uw.doors.checked : true };
  };

  function walkOn() {
    if (!ST.viewer || ST.mode !== 'ifc') return;
    if (ST.meas) measureOff();
    if (ST.placing) stopPlacing();
    ST.walking = true;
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
  const measurementText = (it) => it.kind === 'distance'
    ? t('measure.result.distance', { d: fmtLength(it.value), dx: m3(it.delta[0]), dy: m3(it.delta[1]), dz: m3(it.delta[2]) })
    : it.kind === 'area' ? t('measure.result.area', { a: fmtArea(it.value) }) : it.text;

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
    lines.push(t('measure.runends.between', { a: endName(ea), b: endName(eb) }));
    const c = compareEnds(ea, eb);
    if (c) lines.push(t('measure.runends.note.' + c.why, { a: sizeText(ea) || endName(ea), b: sizeText(eb) || endName(eb) }));
    return lines;
  }

  function measureOn(kind = 'distance') {
    ST.paintUi?.close();   // 0.5 RC.7: Measure and Paint both take the 3D view's clicks
    if (!ST.viewer || (ST.mode !== 'ifc' && !ST.pc?.has())) return;
    if (ST.placing) stopPlacing();
    ST.meas = { mode: kind, a: null, items: [], hover: null };
    // on a large element the viewer builds what snapping needs in a worker (PERF.81): look again when it is there
    let at = null;
    const look = (x, y) => {
      at = [x, y];
      ST.meas.hover = measureHit(x, y, () => { if (ST.viewer?.measuring?.move === look && ST.meas) look(...at); });
      redrawMeasure();
    };
    ST.viewer.measuring = { move: look, click: measureClick };
    ui.canvasWrap.classList.add('is-measuring');
    ctx.um.bar.hidden = false;
    syncMeasureBar();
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
  }
  function syncMeasureBar() {
    ctx.um.bar.querySelector('[data-measure-ortho]')?.setAttribute('aria-pressed', String(ST.measOrtho));
    ctx.um.bar.querySelectorAll('[data-measure-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.measureMode === ST.meas.mode ? 'true' : 'false'));
    const last = ST.meas.items[ST.meas.items.length - 1];
    ctx.um.out.textContent = last ? (last.lines ? last.lines.join('\n') : last.text) : '';
    ctx.um.out.classList.toggle('is-lines', !!last?.lines);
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
    if (ST.meas.mode === 'runends') {
      if (!ST.meas.a) { ST.meas.a = h.home; ST.meas.aKey = h.key; ST.meas.aEnd = h.end; status(t('measure.runends.second')); syncMeasureBar(); redrawMeasure(); return; }
      if (h.end === ST.meas.aEnd) { status(t('measure.runends.same')); return; }
      const a = ST.meas.a, b = h.home, d = ifcDelta(a, b);
      const it = { kind: 'distance', a, b, aKey: ST.meas.aKey, bKey: h.key, value: distance(a, b), delta: d, ends: [ST.meas.aEnd, h.end], runEnds: true };
      it.lines = runEndLines(ST.meas.aEnd, h.end, it); it.text = it.lines.join(' · ');
      it.value = distanceMm(ST.meas.aEnd, h.end) / 1000;   // from the file's own numbers, not the drawn view
      it.lines[0] = t('measure.result.distance', { d: fmtLength(it.value), dx: fmtLength(it.delta[0]), dy: fmtLength(it.delta[1]), dz: fmtLength(it.delta[2]) });
      ST.meas.items.push(it); ST.meas.a = null; ST.meas.aEnd = null; status('');
      syncMeasureBar(); redrawMeasure();
      return;
    }
    if (ST.meas.mode === 'point') { const at = { ...h, point: h.home }; guard(() => (h.snap === 'cloud' && (!ctx.models.length || h.key === null) ? locateCloudPoint(at) : locatePoint(at))); return; }
    if (ST.meas.mode === 'area') {
      if (!h.face || !h.face.tris.length) { status(t('measure.nothing')); return; }
      const off = offOf(h.key), T = off.some((v) => v) ? h.face.tris.map((v, i) => v - off[i % 3]) : h.face.tris, c = [0, 0, 0];
      for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) c[k] += T[i + k] / (T.length / 3);
      const it = { kind: 'area', tris: T, center: c, aKey: h.key, value: h.face.area }; it.text = measurementText(it); ST.meas.items.push(it);
    } else if (!ST.meas.a) { ST.meas.a = h.home; ST.meas.aKey = h.key; status(t('measure.second')); }
    else {
      const a = ST.meas.a, b = h.home, d = ifcDelta(a, b);
      const it = { kind: 'distance', a, b, aKey: ST.meas.aKey, bKey: h.key, value: distance(a, b), delta: d }; it.text = measurementText(it); ST.meas.items.push(it);
      ST.meas.a = null;
      status('');
    }
    syncMeasureBar();
    redrawMeasure();
  }
  function measureHit(x, y, later = null) {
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

  function redrawMeasure() {
    if (!ST.meas) return;
    const lines = [], points = [], faces = [];
    for (const it of ST.meas.items) {
      if (it.kind === 'distance') { const a = drawn(it.a, it.aKey), b = drawn(it.b, it.bKey); lines.push([a, b]); points.push(a, b); }
      else if (it.kind === 'point') points.push(drawn(it.a, it.aKey));
      else { const o = offOf(it.aKey); faces.push(o.some((v) => v) ? it.tris.map((v, i) => v + o[i % 3]) : it.tris); }
    }
    const h = ST.meas.hover;
    if (ST.meas.a) { const a = drawn(ST.meas.a, ST.meas.aKey); points.push(a); if (h) lines.push([a, h.point]); }
    if (ST.meas.mode === 'area' && h?.face?.tris.length) faces.push(h.face.tris);
    ST.viewer.setMeasureOverlay({ lines, points, faces, hover: h && ST.meas.mode !== 'area' ? h : null });
    placeMeasureLabels();
  }
  /** Each measurement's value beside it (distances at the middle, areas at the face's centre), redrawn with the camera. */
  function placeMeasureLabels() {
    if (!ST.meas || !ST.viewer) return;
    const wrap = ui.canvasWrap.getBoundingClientRect();
    const tags = [];
    ST.meas.items.forEach((it, i) => {
      const a = drawn(it.a || it.center, it.aKey), b = it.kind === 'distance' ? drawn(it.b, it.bKey) : null;
      const at = b ? a.map((v, k) => (v + b[k]) / 2) : a;
      const p = ST.viewer.project(at);
      if (!p) return;
      tags.push(el('span', { className: 'bc-measure-label', 'data-measure-label': String(i), style: 'left:' + (p.x - wrap.left).toFixed(1) + 'px;top:' + (p.y - wrap.top).toFixed(1) + 'px' }, it.kind === 'distance' ? fmtLength(it.value) : it.kind === 'point' ? it.label : fmtArea(it.value)));
    });
    const h = ST.meas.hover;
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

  return { eyeShow, eyeBad, walkOpts, walkOn, walkOff, measurementText, measureOn, measureOff, syncMeasureBar, shiftNow, redrawMeasure, placeMeasureLabels };
}
