/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-points-ui.js (MW.1657): the page's side of families placed by several points. Mounted by family-ui.js, which hands over its
 * own pieces. Placing: with such a family chosen, each click gives the next point (plan: the level's height plus a typed offset; 3D: a
 * corner, edge or face of an element, else the level's plane); Backspace takes one back, Escape leaves; the last click places the element
 * (one undo step) on the storey of point 1. Afterwards: a grip per point in the plan and in 3D, and the typed coordinates in Properties.
 */
import { placeFamily, setElementPoints } from './family-ops.js';
import { pointWords } from './family-point-words.js';
import { parseLen } from './model-units.js';
import { el } from './ui-util.js';

export function mountPointPlacing(K) {
  const { t, L, R, recipeOf, run, favouriteOp } = K;
  // family-ui.js's own modelling handle: there is none until its extension is in (read when used, never at mount)
  const A = new Proxy({}, { get: (_, k) => { const a = K.A, v = a?.[k]; return typeof v === 'function' ? v.bind(a) : v; } });
  pointWords();
  const S = { pts: [], key: '', lv: null, at: null, hover: null, offset: 0, armed: false, drag: null, g3: null };
  const famOf = () => { try { return recipeOf(R.place.key); } catch (e) { return null; } };
  const isOn = () => A.S?.tool === 'family' && !R.rehost && !!famOf()?.points;
  const view = () => (typeof A.host.view3d === 'function' ? A.host.view3d() : null);
  const elevOf = (id) => (A.S.data?.levels || []).find((l) => l.id === id)?.elevation || 0;
  const nameOf = (fam, i) => fam.points[i]?.name || t('fam.pt.point', { n: i + 1 });
  const three = () => { try { return !!view(); } catch (e) { return false; } };
  const prompt = () => {
    const fam = famOf();
    if (!isOn() || !fam) return;
    A.host.status(t(three() && A.host.viewMode?.() === 'model' ? 'fam.pt.place.3d' : 'fam.pt.place', { n: S.pts.length + 1, total: fam.points.length, name: nameOf(fam, S.pts.length) }));
  };
  const reset = () => { S.pts = []; S.lv = null; S.at = null; S.hover = null; draw3d(); };

  // ---------------------------------------------------------------------------------------------- the clicks
  /** A point in model mm (z absolute) taken as the next one. */
  function take(x, y, zAbs) {
    const fam = famOf(), lv = A.level();
    if (!fam || !lv) return;
    if (S.key !== R.place.key) { S.pts = []; S.key = R.place.key; }
    if (!S.pts.length) S.lv = { guid: lv.guid, elevation: lv.elevation };
    const p = [x, y, zAbs - S.lv.elevation];
    const same = S.pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 1);
    if (same >= 0) { A.host.status(t('fam.err.pts.same', { a: same + 1, b: S.pts.length + 1 }), true); return; }
    S.pts.push(p);
    if (S.pts.length < fam.points.length) { prompt(); A.drawOverlay(); draw3d(); return; }
    const points = S.pts.slice(), key = R.place.key, typeGuid = R.place.typeGuid || null, spec = { storey: S.lv.guid, points };
    reset();
    const why = run(favouriteOp(spec, key) || placeFamily({ ...spec, family: key, typeGuid }), { label: fam.name, verb: t('model.verb.placed') });
    if (why) A.host.status(why, true); else A.host.status(t('fam.pt.placed', { name: fam.name }));
    A.drawOverlay();
  }
  /** A click in the plan: the level's height plus the typed offset. */
  function click(p) { const lv = A.level(); if (lv) take(p[0], p[1], lv.elevation + S.offset); }
  /** A pointer a hair outside an element's outline misses every face: a corner, else an edge, within a few pixels still counts. */
  function nearby(V, e) {
    let edge = null;
    for (const r of [3, 7]) for (let k = 0; k < 8; k++) {
      const h = V.measure({ clientX: e.clientX + r * Math.cos(k * Math.PI / 4), clientY: e.clientY + r * Math.sin(k * Math.PI / 4) });
      if (h?.snap === 'vertex') return h;
      if (h && h.snap !== 'face') edge ||= h;
    }
    return edge;
  }
  /** What the pointer is on in the 3D view: an element's corner, edge or face, else the level's plane. → { p: [x, y, z], snap } | null */
  function snap3d(e, mm, own = null) {
    const V = view(), lv = A.level();
    let hit = null;
    try { hit = e && V?.measure ? V.measure(e) || nearby(V, e) : null; } catch (x) { hit = null; }
    if (hit && hit.key !== own) return { p: hit.p, snap: hit.snap };
    return mm && lv ? { p: [mm[0], mm[1], lv.elevation + S.offset], snap: 'level' } : null;
  }
  const pointer = {
    move(mm, e) { if (!isOn()) return; S.hover = snap3d(e, mm); draw3d(); },
    click(mm, e) { if (!isOn()) return; const q = snap3d(e, mm); if (q) take(q.p[0], q.p[1], q.p[2]); },
  };
  /** The 3D view's pointer is ours while the tool is on. */
  function arm() {
    const lv = A.level();
    if (isOn() && lv && three()) { S.armed = !!A.host.pointer3d?.(lv.elevation + S.offset, pointer); }
    else if (S.armed) { S.armed = false; A.host.pointer3d?.(0, null); }
  }
  function draw3d() {
    const V = view();
    if (!V) return;
    const list = isOn() ? S.pts.map((p) => [p[0], p[1], p[2] + S.lv.elevation]) : [];
    if (!isOn() || (!list.length && !S.hover)) { if (S.drawn) { S.drawn = false; V.draw(null); } return; }
    const all = S.hover ? [...list, S.hover.p] : list, o = { lines: [], dashed: [], marks: all.map((p) => [p[0], p[1], p[2], 80]) };
    for (let i = 0; i + 1 < all.length; i++) (i + 1 < list.length ? o.lines : o.dashed).push([...all[i], ...all[i + 1]]);
    S.drawn = true;
    V.draw(o);
  }
  function key(e, low) {
    if (!isOn() || e.ctrlKey || e.metaKey) return false;
    if (low === 'backspace') { if (S.pts.length) { S.pts.pop(); prompt(); A.drawOverlay(); draw3d(); } return true; }
    return false;
  }
  /** The row of the tool's options: the offset box in place of what only one-click families have. */
  function fillRow(row) {
    const on = !!famOf()?.points && !R.rehost;
    let box = row.querySelector('[data-fam-poff]');
    if (!box && on) {
      box = el('input', { type: 'text', className: 'bc-input field-cc', 'data-fam-poff': '', size: 7, value: L(S.offset) });
      box.addEventListener('change', () => { const n = parseLen(box.value, A.units()); if (Number.isFinite(n)) { S.offset = n; arm(); } box.value = L(S.offset); });
      row.append(el('label', { 'data-fam-pofflabel': '' }, el('span', {}, t('fam.pt.offset') + ' '), box));
    }
    if (box) box.closest('label').hidden = !on;
    for (const sel of ['[data-fam-pturn]', '[data-fam-pmode]', '[data-fam-hostlabel]', '[data-fam-fill]']) { const n = row.querySelector(sel); if (n) n.hidden = on; }
    if (S.key !== R.place.key || !on) { S.pts = []; S.hover = null; S.key = R.place.key; }
    arm();
    if (on) queueMicrotask(prompt);
  }
  function toolChanged(name) { if (name !== 'family') { reset(); if (S.armed) { S.armed = false; A.host.pointer3d?.(0, null); } } }

  // ---------------------------------------------------------------------------------------------- the grips
  /** The picked element placed by points, when exactly one thing is picked. */
  function picked() {
    if (A.S?.tool !== 'select') return null;
    const keys = A.selectedKeys();
    return keys.length === 1 ? R.elements.find((x) => x.points && x.id === keys[0] - A.kb()) || null : null;
  }
  const move = (guid, points, i) => {
    const why = run(setElementPoints(guid, points), { label: t('fam.pt.moved', { n: i + 1 }), verb: t('model.verb.changed') });
    if (why) A.host.status(why, true); else A.host.status(t('fam.pt.moved', { n: i + 1 }));
  };
  function overlay(o) {
    if (isOn()) {
      const at = S.at, list = S.pts.map((p) => [p[0], p[1]]);
      const all = at ? [...list, at] : list;
      for (let i = 0; i + 1 < all.length; i++) o.lines.push([...all[i], ...all[i + 1]]);
      (o.points ||= []).push(...list);
      if (at) o.snap = { p: at, kind: 'free' };
      return;
    }
    const e = picked();
    if (!e) return;
    const pts = e.points.map((p, i) => (S.drag && S.drag.guid === e.guid && S.drag.i === i && S.drag.to ? S.drag.to : [p[0], p[1]]));
    (o.points ||= []).push(...pts);
    for (let i = 0; i + 1 < pts.length; i++) o.lines.push([...pts[i], ...pts[i + 1]]);
    if (pts.length > 2) o.lines.push([...pts[pts.length - 1], ...pts[0]]);
  }
  function down(p) {
    const e = picked();
    if (!e || !A.pv()) return false;
    const tol = A.pv().pxToMm(10);
    // points one above another in the plan (an upright bar): the highest is taken, the others are in Properties and 3D
    const hit = e.points.map((q, i) => ({ i, d: Math.hypot(p[0] - q[0], p[1] - q[1]), z: q[2] })).filter((q) => q.d <= tol).sort((a, b) => a.d - b.d || b.z - a.z)[0];
    if (!hit) return false;
    S.drag = { guid: e.guid, i: hit.i, points: e.points, to: null };
    return true;
  }
  function drag(p) { if (!S.drag) return false; S.drag.to = [p[0], p[1]]; A.drawOverlay(); return true; }
  function up(p, moved, cancel) {
    const d = S.drag;
    if (!d) return false;
    S.drag = null;
    if (!moved || cancel || !d.to) { A.drawOverlay(); return true; }
    move(d.guid, d.points.map((q, i) => (i === d.i ? [d.to[0], d.to[1], q[2]] : q)), d.i);
    return true;
  }
  /** The grips in the 3D view. → true when the pick is an element placed by points (this module then owns the grips). */
  function sync3d() {
    if (typeof A?.host?.grips3d !== 'function') return false;
    const e = picked();
    if (!e) { if (S.g3) { S.g3 = null; A.host.grips3d(null); } return false; }
    const z0 = elevOf(e.storey), list = e.points.map((p) => [p[0], p[1], p[2] + z0]);
    S.g3 = { e, list, to: null };
    const ok = A.host.grips3d(list.map((p) => ({ p, kind: 'corner' })), {
      start(i) { S.g3.i = i; S.g3.to = null; },
      move(i, ray, ev) {
        const g = S.g3;
        if (!g) return;
        const at = g.list[i];
        // a corner, edge or face of another element, else the level plane at the point's own height
        let hit = null;
        try { hit = ev ? view()?.measure?.(ev) : null; } catch (x) { hit = null; }
        if (hit && hit.key !== A.kb() + g.e.id) g.to = hit.p;
        else if (Math.abs(ray.d[2]) > 1e-6) { const k = (at[2] - ray.o[2]) / ray.d[2]; if (k > 0) g.to = [ray.o[0] + ray.d[0] * k, ray.o[1] + ray.d[1] * k, at[2]]; }
        const V = view();
        if (V && g.to) { S.drawn = true; V.draw({ lines: [], dashed: list.filter((_, j) => j !== i).map((q) => [...q, ...g.to]), marks: [[...g.to, 90]] }); }
      },
      end() {
        const g = S.g3;
        if (S.drawn) { S.drawn = false; view()?.draw(null); }
        if (!g?.to || g.i === undefined) return;
        move(g.e.guid, g.list.map((q, j) => { const v = j === g.i ? g.to : q; return [v[0], v[1], v[2] - z0]; }), g.i);
      },
    });
    if (!ok) S.g3 = null;
    return true;
  }

  // ---------------------------------------------------------------------------------------------- Properties
  function props(e, kit, meta) {
    const box = el('div', { 'data-mp-fampoints': '' });
    e.points.forEach((p, i) => {
      const row = el('div', { className: 'bc-fam-ptrow', style: 'display:flex;gap:.25rem;align-items:center' }, el('span', { className: 'bc-muted' }, String(i + 1)));
      ['x', 'y', 'z'].forEach((k, a) => {
        const inp = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: L(p[a]), 'data-mp-fampt': i + ':' + k, 'aria-label': t('fam.pt.coord', { n: i + 1, axis: k }), title: t('fam.pt.coord', { n: i + 1, axis: k }), style: 'min-width:0;flex:1;padding-inline:.25rem' });
        inp.addEventListener('change', () => {
          const n = parseLen(inp.value, A.units());
          if (!Number.isFinite(n)) { inp.value = L(p[a]); return; }
          const pts = e.points.map((q) => q.slice());
          pts[i][a] = n;
          A.commit(setElementPoints(e.guid, pts), { ...meta, label: t('fam.pt.moved', { n: i + 1 }) });
        });
        row.append(inp);
      });
      box.append(row);
    });
    kit.field(t('fam.pt.props'), box);
    // three numbers a row need the panel's whole width, not the value column
    if (box.parentElement) box.parentElement.style.gridColumn = '1 / -1';
    if (e.measure?.length !== undefined) kit.field(t('fam.pt.length'), el('span', { 'data-mp-famlength': '' }, L(e.measure.length)));
    if (e.measure?.area !== undefined) kit.field(t('fam.pt.area'), el('span', { 'data-mp-famarea': '' }, (e.measure.area / 1e6).toFixed(3) + ' m²'));
  }

  return { isOn, click, key, fillRow, toolChanged, overlay, down, drag, up, sync3d, props, reset,
    hover(p) { S.at = p; A.drawOverlay(); }, state: S, take };
}
