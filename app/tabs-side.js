/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tabs-side.js (MW.1683): two tabs shown side by side, in 3D or in plan, moving together, with what differs marked (ifc-compare.js,
 * the same matching by GlobalId as Compare versions) and what has no shape (levels, views, sheets) listed in words.
 * Both panes are only for looking: nothing here writes into either model.
 *
 *   askPair(tabs [{ id, name }], [leftId, rightId]) → Promise<[leftId, rightId] | null>
 *   openSide({ stage, left, right, level, onSwitch, onClose }) → Promise<{ close(), state() }>
 *     left / right = { id, name, from, models: [app model entries], refC }
 */
import './tabs-words.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { Viewer3D } from './viewer3d.js';
import * as WebIFC from './ifc/api.js';
import { ModelWriter } from './model-write.js';
import { readLevels, startLevel } from './model-levels.js';
import { viewerToPlan, planCut } from './model-plan.js';
import { placeInFrame } from './georef-place.js';
import { propertyIndex, CATEGORICAL } from './ifc-props.js';
import { compareModels } from './ifc-compare.js';
import { compareTables } from './model-tabs.js';
import { readViews } from './views-bim.js';
import { readSheets } from './views-model.js';
import { lenMark, getDisplayUnits } from './model-units.js';

const CSS = `.bc-side { position: absolute; z-index: 7; left: var(--ws-sl, 0px); right: var(--ws-sr, 0px); top: calc(var(--ws-st, 0px) + var(--ws-vt, 0px) + 2.25rem); bottom: calc(var(--ws-sb, 0px) + var(--ws-vb, 0px)); display: flex; flex-direction: column; background: var(--sheet); }
.bc-side[hidden] { display: none; }
.bc-side-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .75rem; padding: .3rem .5rem; border-bottom: var(--pen-1, 1px) solid var(--ink); font-size: var(--fs-sm); }
.bc-side-bar label { display: inline-flex; align-items: center; gap: .3rem; margin: 0; }
.bc-side-panes { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; background: var(--ink); }
.bc-side-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--sheet); }
.bc-side-head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .2rem .5rem; font-weight: 700; font-size: var(--fs-sm); }
.bc-side-head span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.bc-side-head select { flex: none; width: auto; max-width: 9rem; font-weight: 400; }
.bc-side-body { flex: 1; min-height: 0; position: relative; }
.bc-side-body > div { position: absolute; inset: 0; }
.bc-side-body > div[hidden] { display: none; }
.bc-side-body canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.bc-side-diff { flex: none; max-height: 34%; overflow: auto; padding: .4rem .6rem; border-top: var(--pen-1, 1px) solid var(--ink); font-size: var(--fs-sm); }
.bc-side-diff[hidden] { display: none; }
.bc-side-diff ul { list-style: none; margin: 0 0 .4rem; padding: 0; }
.bc-side-diff h3 { font-size: var(--fs-sm); margin: .3rem 0 .15rem; display: flex; gap: .35rem; align-items: center; }`;

export function askPair(tabs, def) {
  return new Promise((done) => {
    const pick = (now, label, attr) => {
      const s = el('select', { className: 'select-cc', [attr]: '' }, tabs.map((x) => el('option', { value: x.id }, x.name)));
      s.value = now;
      return { s, row: el('label', { className: 'bc-dlg-field' }, el('span', {}, label), s) };
    };
    const a = pick(def[0], t('side.left'), 'data-side-left'), b = pick(def[1], t('side.right'), 'data-side-right');
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('side.title') },
      el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, t('side.pick')), a.row, b.row, err,
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok' }, t('side.ok')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (e) => { if (e.submitter?.value === 'ok' && a.s.value === b.s.value) { e.preventDefault(); err.textContent = t('side.same'); } });
    dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue === 'ok' ? [a.s.value, b.s.value] : null); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

let ui = null;   // the overlay and its two 3D views, made once: a drawing surface is not thrown away each time

function build(stage) {
  if (ui) return ui;
  document.head.append(el('style', { id: 'bc-side-css' }, CSS));
  const pane = (which) => {
    const title = el('span', { 'data-side-title': '' }), level = el('select', { className: 'select-cc', 'data-side-level': '', 'aria-label': t('side.level'), hidden: true });
    const canvas3 = el('canvas', { 'data-side-3d': '' }), plan = el('canvas', { 'data-side-2d': '' });
    const box3 = el('div', {}, canvas3), box2 = el('div', { hidden: true }, plan);
    const node = el('div', { className: 'bc-side-pane', 'data-side-pane': which }, el('div', { className: 'bc-side-head' }, title, level), el('div', { className: 'bc-side-body' }, box3, box2));
    return { which, node, title, level, canvas3, plan, box3, box2, viewer: null };
  };
  const panes = [pane('left'), pane('right')];
  const mode3 = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-side-mode': '3d' }, t('side.3d'));
  const mode2 = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-side-mode': 'plan' }, t('side.plan'));
  const link = el('input', { type: 'checkbox', 'data-side-link': '' }), diff = el('input', { type: 'checkbox', 'data-side-diff': '' });
  const end = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-side-close': '' }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }), ' ', t('side.close'));
  const list = el('div', { className: 'bc-side-diff', 'data-side-list': '', hidden: true });
  const node = el('div', { className: 'bc-side', 'data-side': '', role: 'region', 'aria-label': t('side.title'), hidden: true },
    el('div', { className: 'bc-side-bar' }, el('span', { role: 'group' }, mode3, ' ', mode2), el('label', {}, link, t('side.link')), el('label', {}, diff, t('side.diff')), end),
    el('div', { className: 'bc-side-panes' }, ...panes.map((p) => p.node)), list);
  stage.append(node);
  ui = { node, panes, mode3, mode2, link, diff, end, list, run: null };
  // the listeners are bound once; `run` is what is open now
  mode3.addEventListener('click', () => ui.run?.mode('3d'));
  mode2.addEventListener('click', () => ui.run?.mode('plan'));
  link.addEventListener('change', () => ui.run?.linked(link.checked));
  diff.addEventListener('change', () => ui.run?.differences(diff.checked));
  end.addEventListener('click', () => ui.run?.close());
  for (const p of panes) {
    p.level.addEventListener('change', () => ui.run?.level(p, p.level.value));
    let down = null;
    const body = p.node.querySelector('.bc-side-body');
    body.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; }, true);
    body.addEventListener('pointerup', (e) => { const d = down; down = null; if (d && e.button === 0 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4 && p.which === 'right') ui.run?.clickRight(); }, true);
    bindPlan(p);
  }
  window.addEventListener('keydown', (e) => {
    if (!ui.run || document.querySelector('dialog[open]')) return;
    const inField = e.target.closest?.('input, textarea, select');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ui.run.close(); }
    else if (!inField && !['Tab', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); }   // the panes are for looking: no key edits the model behind
  }, true);
  return ui;
}

// ------------------------------------------------------------------ the plan pane: the cut of a level, drawn here
function bindPlan(p) {
  let drag = null;
  p.plan.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; p.plan.setPointerCapture(e.pointerId); });
  p.plan.addEventListener('pointerup', () => { drag = null; });
  p.plan.addEventListener('pointermove', (e) => {
    if (!drag || !p.cam) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY };
    ui.run?.plan(p, { cx: p.cam.cx - dx / p.cam.scale, cy: p.cam.cy + dy / p.cam.scale, scale: p.cam.scale });
  });
  p.plan.addEventListener('wheel', (e) => {
    if (!p.cam) return;
    e.preventDefault(); e.stopPropagation();
    const r = p.plan.getBoundingClientRect(), k = Math.exp(-e.deltaY * 0.0015), s = p.cam.scale * k;
    const mx = e.clientX - r.left - r.width / 2, my = r.height / 2 - (e.clientY - r.top);
    ui.run?.plan(p, { cx: p.cam.cx + mx / p.cam.scale - mx / s, cy: p.cam.cy + my / p.cam.scale - my / s, scale: s });
  }, { passive: false });
}
function drawPlan(p) {
  const c = p.plan, w = c.clientWidth, h = c.clientHeight, dpr = window.devicePixelRatio || 1;
  if (!w || !h) return;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const g = c.getContext('2d'), css = getComputedStyle(c), ink = css.getPropertyValue('--ink').trim() || '#222';
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const cut = p.cut;
  if (!cut?.bounds) { g.fillStyle = ink; g.font = '14px sans-serif'; g.fillText(t('side.empty.level'), 12, 24); return; }
  if (!p.cam) p.cam = fit(cut.bounds, w, h);
  const { cx, cy, scale } = p.cam;
  const X = (x) => w / 2 + (x - cx) * scale, Y = (y) => h / 2 - (y - cy) * scale;
  const lines = (map, width, alpha) => {
    for (const [key, segs] of map) {
      const color = p.marks?.get(key);
      g.globalAlpha = color ? 1 : alpha;
      g.strokeStyle = color || ink;
      g.lineWidth = color ? Math.max(width, 2.5) : width;
      g.beginPath();
      for (let i = 0; i + 3 < segs.length; i += 4) { g.moveTo(X(segs[i]), Y(segs[i + 1])); g.lineTo(X(segs[i + 2]), Y(segs[i + 3])); }
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  lines(cut.below, 0.7, 0.45);
  lines(cut.cut, 1.4, 1);
}
function fit(b, w, h) {
  return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, scale: 0.9 * Math.min(w / Math.max(1, b.x1 - b.x0), h / Math.max(1, b.y1 - b.y0)) };
}

// ------------------------------------------------------------------ one opening of the view
export async function openSide({ stage, left, right, level = null, onSwitch, onClose }) {
  const U = build(stage);
  const refC = left.refC;
  const writer = (m) => new ModelWriter(WebIFC, m.ifc.api, m.model.modelID);
  const matrixOf = (m) => m.matrix || placeInFrame(m.frame || refC, [...m.ifc.api.GetCoordinationMatrix(m.model.modelID)], m.rot, m.offset);
  const sides = [left, right];
  const data = sides.map((s) => ({ side: s, m: s.models[0], levels: readLevels(writer(s.models[0])) }));
  const theme = () => (document.documentElement.dataset.space === 'model' ? 'dark' : 'light');
  let mode = '3d', linked = true, result = null, syncing = false, closed = false;

  U.node.hidden = false;
  U.list.hidden = true;
  U.link.checked = true; U.diff.checked = false;
  const first = data[0].levels.find((l) => l.id === level) || (data[0].levels.length ? startLevel(data[0].levels) : null);
  const same = (list, l) => (l ? list.find((x) => x.guid === l.guid) || list.find((x) => x.name === l.name) || null : null);

  const offs = [];
  U.panes.forEach((p, i) => {
    const d = data[i];
    p.title.textContent = d.side.name;
    p.cam = null; p.cut = null; p.marks = null;
    p.box3.hidden = false; p.box2.hidden = true;
    p.level.hidden = true;
    p.level.replaceChildren(...d.levels.slice().reverse().map((l) => el('option', { value: String(l.id) }, l.name)));
    const lv = same(d.levels, first) || d.levels[0];
    if (lv) p.level.value = String(lv.id);
    if (!p.viewer) p.viewer = new Viewer3D(p.canvas3, {});
    const v = p.viewer;
    v.refC = refC;
    for (const [j, m] of d.side.models.entries()) {
      v.setModelMatrix(m.mi, matrixOf(m));
      v.setModel(m.model, j ? { add: true } : {});
      if (m.visible === false) v.setModelVisible(m.mi, false);
    }
    v.setColors(null);
    v.resize();
    v.view('iso');
    p.canvas3.viewer = v;   // for tests
  });

  // one camera for both while linked
  const copyCam = (from, to) => {
    to.camera.near = from.camera.near; to.camera.far = from.camera.far;
    to.camera.position.copy(from.camera.position); to.camera.quaternion.copy(from.camera.quaternion);
    to.camera.zoom = from.camera.zoom; to.camera.updateProjectionMatrix();
    to.controls.target.copy(from.controls.target);
    to.controls.update(); to.render();
  };
  U.panes.forEach((p, i) => {
    const other = U.panes[1 - i];
    const on = () => { if (!linked || syncing || mode !== '3d') return; syncing = true; try { copyCam(p.viewer, other.viewer); } finally { syncing = false; } };
    p.viewer.controls.addEventListener('change', on);
    offs.push(() => p.viewer.controls.removeEventListener('change', on));
  });
  syncing = true; copyCam(U.panes[0].viewer, U.panes[1].viewer); syncing = false;

  function cutPane(p, i) {
    const d = data[i], id = Number(p.level.value), m = d.m;
    const lv = d.levels.find((l) => l.id === id);
    p.cut = null;
    if (!lv) return;
    const M = viewerToPlan(m.ifc.api.GetCoordinationMatrix(m.model.modelID), writer(m).storeyWorld(id));
    p.cut = planCut(m.model, { M, storey: id, cutZ: 1200, depth: 50, bottom: 0 });
  }
  function drawPlans() { U.panes.forEach((p) => drawPlan(p)); }
  function setMode(next) {
    mode = next;
    U.mode3.setAttribute('aria-pressed', String(mode === '3d'));
    U.mode2.setAttribute('aria-pressed', String(mode === 'plan'));
    U.panes.forEach((p, i) => {
      p.box3.hidden = mode !== '3d'; p.box2.hidden = mode !== 'plan'; p.level.hidden = mode !== 'plan';
      if (mode === 'plan' && !p.cut) cutPane(p, i);
      if (mode === '3d') p.viewer.resize();
    });
    if (mode === 'plan') requestAnimationFrame(() => { drawPlans(); if (linked && U.panes[0].cam) { U.panes[1].cam = { ...U.panes[0].cam }; drawPlan(U.panes[1]); } });
  }

  // ---------------- differences
  function compute() {
    if (result) return result;
    const older = right.id === left.from ? 1 : 0, newer = 1 - older;   // the tab the other was copied from is the older one
    const one = (i) => { const m = data[i].m; return { ix: propertyIndex(WebIFC, m.ifc.api, m.model.modelID, m.model), model: m.model, matrix: matrixOf(m) }; };
    const A = one(older), B = one(newer);
    const res = compareModels(A, B);
    const tables = (i) => {
      const m = data[i].m, w = writer(m);
      let views = [], sheets = [];
      try { views = readViews(m.ifc.api, m.model.modelID).views.map(({ name, ...rest }) => ({ id: name, name, body: JSON.stringify(rest) })); } catch (e) { console.warn(e); }
      try { sheets = readSheets(w).map((s) => ({ id: 'sheet:' + s.id, name: ((s.number || '') + ' ' + (s.title || '')).trim(), body: JSON.stringify(s.views) })); } catch (e) { console.warn(e); }
      return { levels: data[i].levels, views: [...views, ...sheets] };
    };
    const words = compareTables(tables(older), tables(newer));
    result = { res, words, older, newer };
    return result;
  }
  const lineName = (i, key) => {
    const m = data[i].m, id = key - (m.model.keyBase || 0);
    let name = '';
    try { name = m.ifc.api.GetLine(m.model.modelID, id, false)?.Name?.value || ''; } catch (e) { /* no name */ }
    const cls = String(m.model.classOf.get(id) || '').replace(/^Ifc/, '');
    return [cls, name || '#' + id].filter(Boolean).join(' · ');
  };
  function paint(on) {
    const pal = CATEGORICAL[theme()];
    for (const p of U.panes) p.marks = null;
    if (on) {
      const { res, older, newer } = compute();
      const marks = [new Map(), new Map()];
      for (const k of res.removed) marks[older].set(k, pal[0]);
      for (const k of res.added) marks[newer].set(k, pal[1]);
      for (const c of res.changed) { marks[older].set(c.a, pal[2]); marks[newer].set(c.b, pal[2]); }
      U.panes.forEach((p, i) => { p.marks = marks[i]; });
    }
    for (const p of U.panes) {
      if (!p.marks) p.viewer.setColors(null);
      else p.viewer.setColors(new Map([...[...p.viewer.allKeys()].map((k) => [k, '#c8c8c8']), ...p.marks]));
    }
    if (mode === 'plan') drawPlans();
  }
  function zoomTo(keys) {
    // keys: [left key | null, right key | null]
    if (mode === '3d') {
      const was = linked; linked = false;
      U.panes.forEach((p, i) => { if (keys[i] !== null) p.viewer.frameKeys([keys[i]]); });
      linked = was;
      const lead = keys[0] !== null ? 0 : 1;
      if (was) { syncing = true; copyCam(U.panes[lead].viewer, U.panes[1 - lead].viewer); syncing = false; }
      return;
    }
    const at = keys[0] !== null ? 0 : 1, m = data[at].m;
    let storey = null;
    for (const b of m.model.batches) if (b.elems.ids.includes(keys[at])) { storey = b.storey; break; }
    if (storey !== null && data[at].levels.some((l) => l.id === storey)) level_(U.panes[at], String(storey));
    U.panes.forEach((p, i) => {
      const segs = keys[i] === null ? null : p.cut?.cut.get(keys[i]) || p.cut?.below.get(keys[i]);
      if (!segs) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < segs.length; k += 2) { x0 = Math.min(x0, segs[k]); x1 = Math.max(x1, segs[k]); y0 = Math.min(y0, segs[k + 1]); y1 = Math.max(y1, segs[k + 1]); }
      const pad = Math.max(1000, (x1 - x0 + y1 - y0) / 2);
      p.cam = fit({ x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad }, p.plan.clientWidth, p.plan.clientHeight);
    });
    if (linked) { const lead = U.panes[at]; if (lead.cam) U.panes[1 - at].cam = { ...lead.cam }; }
    drawPlans();
  }
  function showList(on) {
    U.list.hidden = !on;
    if (!on) { U.list.replaceChildren(); return; }
    const { res, words, older, newer } = compute();
    const pal = CATEGORICAL[theme()];
    const keysFor = (a, b) => { const k = [null, null]; k[older] = a; k[newer] = b; return k; };
    const group = (what, color, rows) => [
      el('h3', {}, el('span', { className: 'bc-sw', style: 'background:' + color, 'aria-hidden': 'true' }), el('span', {}, t('side.' + what)), el('span', { className: 'n', 'data-side-count': what }, String(rows.length))),
      el('ul', { 'data-side-group': what }, ...rows.slice(0, 100).map(([label, keys]) => el('li', {}, el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => zoomTo(keys) }, label))),
        rows.length > 100 ? el('li', { className: 'bc-muted' }, t('side.more', { n: rows.length - 100 })) : null)];
    const mm = (v) => lenMark(v, getDisplayUnits());
    const said = [
      ...words.levels.flatMap((l) => (!l.a ? [t('side.level.added', { name: l.b.name })] : !l.b ? [t('side.level.removed', { name: l.a.name })]
        : [l.a.name !== l.b.name ? t('side.level.renamed', { before: l.a.name, after: l.b.name }) : null, Math.abs(l.a.elevation - l.b.elevation) > 0.5 ? t('side.level.moved', { name: l.b.name, before: mm(l.a.elevation), after: mm(l.b.elevation) }) : null].filter(Boolean))),
      ...words.views.map((v) => (v.kind === 'renamed' ? t('side.view.renamed', { before: v.a.name, after: v.b.name }) : t('side.view.' + v.kind, { name: (v.b || v.a).name }))),
    ];
    const none = !res.added.length && !res.removed.length && !res.changed.length && !said.length;
    U.list.replaceChildren(
      el('p', { 'data-side-summary': '' }, t('side.summary', { a: data[older].side.name, b: data[newer].side.name, added: res.added.length, removed: res.removed.length, changed: res.changed.length, same: res.same })),
      ...(none ? [el('p', {}, t('side.none'))] : [
        ...group('added', pal[1], res.added.map((k) => [lineName(newer, k), keysFor(null, k)])),
        ...group('removed', pal[0], res.removed.map((k) => [lineName(older, k), keysFor(k, null)])),
        ...group('changed', pal[2], res.changed.map((c) => [lineName(newer, c.b), keysFor(c.a, c.b)])),
        said.length ? el('h3', {}, t('side.words')) : null,
        said.length ? el('ul', { 'data-side-words': '' }, ...said.map((s) => el('li', {}, s))) : null]).filter(Boolean));
  }
  function level_(p, value) {
    const i = U.panes.indexOf(p);
    p.level.value = value;
    cutPane(p, i);
    if (linked) {
      const o = U.panes[1 - i], lv = same(data[1 - i].levels, data[i].levels.find((l) => String(l.id) === value));
      if (lv) { o.level.value = String(lv.id); cutPane(o, 1 - i); }
    }
    drawPlans();
  }

  const watch = new ResizeObserver(() => { if (mode === 'plan') drawPlans(); });
  watch.observe(U.node);
  function close() {
    if (closed) return;
    closed = true;
    watch.disconnect();
    offs.forEach((f) => f());
    for (const p of U.panes) {
      const v = p.viewer;   // the scene is freed; the drawing surface stays for the next time
      v.setColors(null);
      for (const L of v.layers.values()) v.disposeLayer(L);
      v.layers.clear(); v.matrices.clear(); v.relist();
      p.cut = null; p.marks = null;
    }
    U.node.hidden = true;
    U.list.replaceChildren();
    U.run = null;
    onClose?.();
  }
  U.run = {
    close, mode: setMode, level: level_,
    linked(on) {
      linked = on;
      if (!on) return;
      if (mode === '3d') { syncing = true; copyCam(U.panes[0].viewer, U.panes[1].viewer); syncing = false; }
      else { level_(U.panes[0], U.panes[0].level.value); if (U.panes[0].cam) { U.panes[1].cam = { ...U.panes[0].cam }; drawPlan(U.panes[1]); } }
    },
    differences(on) { paint(on); showList(on); U.panes.forEach((p) => p.viewer.resize()); if (mode === 'plan') requestAnimationFrame(drawPlans); },
    plan(p, cam) {
      p.cam = cam; drawPlan(p);
      if (linked) { const o = U.panes[1 - U.panes.indexOf(p)]; o.cam = { ...cam }; drawPlan(o); }
    },
    clickRight() {
      const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('side.switch.title') },
        el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, t('side.switch.title')), el('p', {}, t('side.switch.text', { name: right.name })),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok' }, t('side.switch.ok')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
      dlg.addEventListener('close', () => { const ok = dlg.returnValue === 'ok'; dlg.remove(); if (ok) { close(); onSwitch(); } });
      document.body.append(dlg);
      dlg.showModal();
    },
  };
  setMode('3d');
  return { close, state: () => ({ mode, linked, result }) };
}
