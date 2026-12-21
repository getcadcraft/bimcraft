/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-tiles.js — Tile Views with chosen tiles, and named view sets (MW.643). It extends the plan-beside-3D split of model-ui.js; it is
 * not a second tiling system: the two live panes ARE the app's own. The 3D canvas sits in the one 3D tile. The plan pane (plan, ceiling
 * plan, elevation or section) sits in the plan-like tile last clicked. Every other tile is a picture, drawn again after an edit, at
 * most five times a second: a plan with a PlanView of its own, an elevation, section or sheet as the sheets draw it (res-sheets.js).
 * Sets are kept in the model (view-sets.js). Test hook: window.bimcraftTiles.
 */
import { PlanView } from './model-planview.js';
import { composeSheet, sheetSvg, PAPERS, readSectionLines } from './res-sheets.js';
import { readViewSets, resolveSet, saveViewSet, renameViewSet, deleteViewSet, setOpenWith, MAX_NAME, READY_SETS, fillReady, followFor, openWithOf, readFollow, setFollow } from './view-sets.js';

const PLANLIKE = new Set(['plan', 'rcp', 'elevation', 'section']);
const CSS = `.bc-tiles { position: absolute; z-index: 3; left: 0; right: 0; top: var(--bc-tb-h, 4.75rem); bottom: 0; pointer-events: none; }
.ws-stage > .bc-tiles { left: var(--ws-sl, 0px); right: var(--ws-sr, 0px); top: calc(var(--ws-st, 0px) + var(--ws-vt, 0px)); bottom: calc(var(--ws-sb, 0px) + var(--ws-vb, 0px)); }
.bc-tiles[hidden] { display: none; }
.bc-tile { position: absolute; box-sizing: border-box; border: 1px solid var(--line, #999); display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
.bc-tile.is-active { border: 2px solid var(--action, #06c); }
.bc-tile-head { flex: none; height: 2rem; box-sizing: border-box; display: flex; gap: .35rem; align-items: center; padding: 0 .35rem; background: var(--sheet, #fff); border-bottom: 1px solid var(--line, #999); pointer-events: auto; }
.bc-tile-head button { flex: none; white-space: nowrap; height: 1.6rem; padding-block: 0; }
.bc-tile-head select { min-width: 0; max-width: 100%; height: 1.6rem; padding-block: 0; }
.bc-tile-body { flex: 1; min-height: 0; position: relative; }
.bc-tile-body.is-picture { pointer-events: auto; background: var(--sheet, #fff); cursor: pointer; }
.bc-tile-body canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.bc-tile-body svg { position: absolute; inset: 0; width: 100%; height: 100%; background: #fff; }
.bc-tile-empty { margin: 1rem; }
.bc-stage.is-tiled > .bc-splitter { display: none; }
.bc-stage.is-tiled .bc-modelbar { max-height: 42%; overflow: auto; }
.bc-stage.is-tiled-nobar .bc-modelbar { display: none; }
.bc-stage.is-tiled .bc-canvas :is(.cc-vc, .cc-axes):is(.at-top-right, .at-top-left) { top: .5rem; }
.bc-vs-list { list-style: none; margin: 0; padding: 0; display: grid; gap: .4rem; }
.bc-vs-list li { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; }
.bc-vs-list input { flex: 1 1 10rem; min-width: 0; }`;

export function mountViewTiles(modelUi, env) {
  const { A, R, el, field, dialog, btn, runIn, t, W } = env;
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('bc-tiles-css')) document.head.append(el('style', { id: 'bc-tiles-css' }, CSS));
  const root = A.root, stage = root.querySelector('.bc-stage'), planWrap = root.querySelector('[data-plan-wrap]'), canvasWrap = root.querySelector('[data-canvas-wrap]');
  if (!stage || !planWrap || !canvasWrap) return null;
  const countSel = root.querySelector('[data-tiles-count]'), setsBtn = root.querySelector('[data-viewsets-open]');
  const T = { on: false, tiles: [], n: 0, plan: -1, active: 0, loaded: null, busy: false, applying: false, box: null, views: [], timer: 0, last: 0, cam3d: null, tools: null };   // tools: the model bar in the plan tile (null = by the tile's height)
  const status = (m, e) => A.host.status(m, e);
  const levels = () => A.S.data?.levels || [];
  const levelByGuid = (g) => levels().find((l) => l.guid === g) || null;
  const elevList = () => { try { return env.elevationViews(); } catch (e) { return []; } };
  const sets = () => { const w = W(); try { return w ? readViewSets(w) : []; } catch (e) { return []; } };
  const sheetName = (s) => (s.number ? s.number + ' ' : '') + (s.title || t('model.sh.untitled'));
  const has = (kind, ref) => (kind === 'plan' || kind === 'rcp' ? !!levelByGuid(ref) : kind === 'sheet' ? R.sheets.some((s) => s.id === ref) : elevList().some((v) => v.key === ref));
  const threeAt = () => T.tiles.findIndex((x) => x.kind === '3d');
  const planLike = (i) => i >= 0 && i < T.n && PLANLIKE.has(T.tiles[i]?.kind);

  // ------------------------------------------------------------------ the zoom of a tile
  function camOf(i) {
    const tile = T.tiles[i];
    if (!tile) return null;
    if (tile.kind === '3d') { const v = A.host.viewer(); return v?.camera && v.controls ? { pos: v.camera.position.toArray(), target: v.controls.target.toArray() } : tile.cam || null; }
    if (tile.kind !== 'plan' && tile.kind !== 'rcp') return null;
    const pv = i === T.plan ? A.pv() : T.views[i]?.pv;
    return pv && pv.w > 0 && pv.scale > 0 ? { cx: pv.cx, cy: pv.cy, scale: pv.scale } : tile.cam || null;
  }
  function applyPlanCam(pv, cam) { if (!pv || !cam) return false; Object.assign(pv, { cx: cam.cx, cy: cam.cy, scale: cam.scale }); pv.userMoved = true; pv.fitNext = false; pv.render(); return true; }
  function apply3dCam() {
    const v = A.host.viewer(), cam = T.tiles[threeAt()]?.cam;
    if (!v?.camera || !v.controls) return;
    if (!cam) { v.view?.('iso'); return; }
    v.camera.position.fromArray(cam.pos); v.controls.target.fromArray(cam.target); v.camera.lookAt(v.controls.target); v.controls.update(); v.render();
  }

  // ------------------------------------------------------------------ what the live plan pane shows
  function paneNow() {
    const key = A.ask('elevationKey');
    if (key) return { kind: key.startsWith('section:') ? 'section' : 'elevation', ref: key };
    if (A.S.callout) return null;
    const lv = levels().find((l) => l.id === A.S.level);
    return lv ? { kind: A.S.kind === 'rcp' ? 'rcp' : 'plan', ref: lv.guid } : null;
  }
  /** Put the content of tile i in the live plan pane. */
  function showPane(i) {
    const tile = T.tiles[i];
    T.plan = i; T.busy = true;
    drop(i);
    position();
    try {
      if (tile.kind === 'plan' || tile.kind === 'rcp') {
        const lv = levelByGuid(tile.ref);
        A.ask('elevationClose');
        if (lv && (A.S.level !== lv.id || A.S.kind !== tile.kind || A.S.callout)) A.showKind(lv.id, tile.kind);
      } else A.ask('elevationOpen', tile.ref);
    } finally { T.busy = false; }
    const cam = tile.cam;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!T.on || T.plan !== i) return;
      A.pv()?.resize();
      if ((tile.kind === 'plan' || tile.kind === 'rcp') && !applyPlanCam(A.pv(), cam)) A.fitPlan();
    }));
  }
  /** The plan pane is on a tile that is not plan-like any more: it moves to one that is. */
  function homePane() {
    if (planLike(T.plan)) return;
    const i = T.tiles.findIndex((x) => PLANLIKE.has(x.kind));
    if (i < 0) { T.plan = -1; return; }
    showPane(i);
  }
  /** The plan pane follows what the person opens in it (a level in the model bar, a view from the browser). */
  function follow() {
    if (!T.on || T.busy || T.plan < 0 || !A.S.on) return;
    const now = paneNow(), tile = T.tiles[T.plan];
    if (!now || !tile || (now.kind === tile.kind && now.ref === tile.ref)) return;
    T.tiles[T.plan] = now; T.active = T.plan;
    paint();
  }

  // ------------------------------------------------------------------ geometry
  function rects() {
    const w = T.box.clientWidth, h = T.box.clientHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (w < 40 * rem) return Array.from({ length: T.n }, (_, i) => [0, Math.round(h * i / T.n), w, Math.round(h * (i + 1) / T.n) - Math.round(h * i / T.n)]);
    const a = Math.round(w / 2), b = Math.round(h / 2);
    if (T.n === 2) return [[0, 0, a, h], [a, 0, w - a, h]];
    if (T.n === 3) return [[0, 0, a, h], [a, 0, w - a, b], [a, b, w - a, h - b]];
    return [[0, 0, a, b], [a, 0, w - a, b], [0, b, a, h - b], [a, b, w - a, h - b]];
  }
  const PANE_PROPS = ['left', 'top', 'width', 'height', 'right', 'bottom', 'visibility'];
  const freePane = (node) => { for (const p of PANE_PROPS) node.style.removeProperty(p); };
  function placePane(node, i) {
    if (i < 0) { freePane(node); node.style.setProperty('visibility', 'hidden', 'important'); return; }
    const body = T.views[i].body, a = body.getBoundingClientRect(), s = stage.getBoundingClientRect();
    const set = { left: a.left - s.left - stage.clientLeft + 'px', top: a.top - s.top - stage.clientTop + 'px', width: a.width + 'px', height: a.height + 'px', right: 'auto', bottom: 'auto' };
    node.style.removeProperty('visibility');
    for (const [k, v] of Object.entries(set)) node.style.setProperty(k, v, 'important');
  }
  function position() {
    if (!T.on || !T.box) return;
    rects().forEach(([x, y, w, h], i) => Object.assign(T.views[i].box.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }));
    bar();
    placePane(planWrap, T.plan); placePane(canvasWrap, threeAt());
    requestAnimationFrame(() => { if (!T.on) return; A.host.viewer()?.resize?.(); A.pv()?.resize(); });
  }

  /** The model bar (level and drawing tools) over the plan tile: shown when the tile is tall enough for it and a plan, else on request. */
  function bar() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const show = T.plan < 0 ? false : T.tools ?? T.views[T.plan].box.clientHeight >= 32 * rem;
    stage.classList.toggle('is-tiled-nobar', T.on && !show);
    T.views.forEach((v, i) => { v.tools.hidden = i !== T.plan; v.tools.setAttribute('aria-pressed', String(show)); });
  }

  // ------------------------------------------------------------------ the tiles' own nodes
  function drop(i) { const v = T.views[i]; if (!v) return; v.pv?.destroy(); v.pv = null; v.body.replaceChildren(); v.body.classList.remove('is-picture'); }
  function build() {
    T.views.forEach((v, i) => drop(i));
    if (!T.box) {
      T.box = el('div', { className: 'bc-tiles', 'data-tiles': '' });
      stage.append(T.box);
      new ResizeObserver(() => { if (T.on) { position(); schedule(); } }).observe(T.box);
    }
    T.box.hidden = false;
    T.views = Array.from({ length: T.n }, (_, i) => {
      const select = el('select', { className: 'select-cc', 'data-tile-pick': String(i), 'aria-label': t('tiles.pick', { n: i + 1 }) });
      select.addEventListener('change', () => choose(i, select.value));
      const edit = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-tile-editsheet': String(i), hidden: true, onClick: () => env.openSheet(T.tiles[i].ref) }, t('tiles.editsheet'));
      const tools = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-tile-tools': String(i), hidden: true, title: t('tiles.tools.title'), onClick: () => { T.tools = tools.getAttribute('aria-pressed') !== 'true'; position(); requestAnimationFrame(() => A.fitPlan()); } }, t('tiles.tools'));
      const head = el('div', { className: 'bc-tile-head' }, select, tools, edit), body = el('div', { className: 'bc-tile-body' });
      head.addEventListener('pointerdown', () => setActive(i));
      body.addEventListener('click', () => activate(i));
      return { box: el('div', { className: 'bc-tile', 'data-tile': String(i) }, head, body), body, select, edit, tools, pv: null };
    });
    T.box.replaceChildren(...T.views.map((v) => v.box));
  }
  const valueOf = (x) => (x.kind === '3d' || x.kind === 'empty' ? x.kind : x.kind + '|' + x.ref);
  function fillSelect(i) {
    const s = T.views[i].select, taken = threeAt();
    const opt = (value, label, off = false) => el('option', { value, disabled: off }, label);
    const group = (label, items) => (items.length ? el('optgroup', { label }, ...items) : null);
    const elev = elevList();
    s.replaceChildren(...[
      T.tiles[i].kind === 'empty' ? opt('empty', t('tiles.choose')) : null,
      taken >= 0 && taken !== i ? opt('3d', t('tiles.3d.taken', { n: taken + 1 }), true) : opt('3d', t('tiles.3d')),
      group(t('tiles.group.plans'), levels().map((l) => opt('plan|' + l.guid, t('tiles.plan', { name: l.name })))),
      group(t('tiles.group.rcps'), levels().map((l) => opt('rcp|' + l.guid, t('tiles.rcp', { name: l.name })))),
      group(t('tiles.group.sections'), elev.filter((v) => v.kind === 'section').map((v) => opt('section|' + v.key, v.name))),
      group(t('tiles.group.elevations'), elev.filter((v) => v.kind !== 'section').map((v) => opt((v.key.startsWith('section:') ? 'section|' : 'elevation|') + v.key, v.name))),
      group(t('tiles.group.sheets'), R.sheets.map((x) => opt('sheet|' + x.id, sheetName(x)))),
    ].filter(Boolean));
    s.value = valueOf(T.tiles[i]);
  }
  /** Titles, frames and the Edit sheet button; nothing is redrawn. */
  function paint() {
    if (!T.on) return;
    bar();
    T.views.forEach((v, i) => {
      v.box.classList.toggle('is-active', i === T.active);
      v.box.dataset.kind = T.tiles[i].kind;
      v.box.dataset.live = i === T.plan || T.tiles[i].kind === '3d' ? '1' : '';
      v.edit.hidden = !(i === T.active && T.tiles[i].kind === 'sheet');
      fillSelect(i);
    });
    if (countSel) countSel.value = String(T.n);
  }
  function setActive(i) { if (!T.on || i === T.active || i < 0) return; T.active = i; paint(); }
  /** The clicked tile is the active one; a plan-like tile takes the live plan pane. */
  function activate(i) {
    T.active = i;
    if (planLike(i) && i !== T.plan) {
      if (planLike(T.plan)) T.tiles[T.plan].cam = camOf(T.plan) || undefined;
      showPane(i);
    }
    paint(); schedule();
  }
  function choose(i, value) {
    const [kind, ...rest] = value.split('|');
    if (kind === '3d' && threeAt() >= 0 && threeAt() !== i) { paint(); return; }
    const wasThree = T.tiles[i].kind === '3d', wasPane = i === T.plan;
    if (wasThree) T.cam3d = camOf(i);
    drop(i);
    T.tiles[i] = { kind, ref: rest.join('|'), ...(kind === '3d' && T.cam3d ? { cam: T.cam3d } : {}) };
    T.active = i;
    if (wasPane) T.plan = -1;
    if (planLike(i)) { if (planLike(T.plan) && T.plan !== i) T.tiles[T.plan].cam = camOf(T.plan) || undefined; showPane(i); } else homePane();
    position();
    if (kind === '3d') requestAnimationFrame(apply3dCam);
    paint(); schedule(0);
  }

  // ------------------------------------------------------------------ the pictures
  function drawing() {   // what the sheets draw from, read once for a pass
    const input = A.ask('sheetInput');
    if (!input) return null;
    const opts = A.ask('sheetOpts') || { paper: 'tabloid', units: A.units() };
    return { input, opts: { ...opts, units: opts.units || A.units() } };
  }
  function svgInto(body, i, made, paper, box = null) {
    let text = sheetSvg(made, { paper }).replace(/cc-crop-/g, 'cc-tile' + i + '-crop-');
    const PH = (PAPERS[paper] || PAPERS.tabloid)[1];
    if (box) { const [x0, y0, x1, y1] = box, m = 4; text = text.replace(/viewBox="[^"]*"/, 'viewBox="' + [x0 - m, PH - y1 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m].join(' ') + '"'); }
    body.innerHTML = text;   // generated by res-sheets.js: the text in it is escaped
  }
  const emptyText = (body, key) => body.replaceChildren(el('p', { className: 'bc-muted bc-tile-empty' }, t(key)));
  function draw() {
    T.timer = 0; T.last = performance.now();
    if (!T.on || !A.S.on || !A.ed()) return;
    if (A.S.reloading) { schedule(); return; }
    let src;
    const lazy = () => (src === undefined ? (src = drawing()) : src);
    T.views.forEach((v, i) => {
      const tile = T.tiles[i];
      if (i === T.plan || tile.kind === '3d') { if (v.body.firstChild || v.body.classList.contains('is-picture')) drop(i); return; }
      v.body.classList.add('is-picture');
      try {
        if (tile.kind === 'plan' || tile.kind === 'rcp') {
          const lv = levelByGuid(tile.ref);
          if (!lv) { emptyText(v.body, 'tiles.gone'); return; }
          const scene = A.sceneFor(lv.id, tile.kind);
          if (!A.S.dims) scene.dims = [];   // as the live plan: its wall dimensions only when they are switched on
          if (!v.pv) { const cv = el('canvas', { 'aria-label': t('tiles.picture', { name: lv.name }) }); v.body.replaceChildren(cv); v.pv = new PlanView(cv, {}); }
          const cam = camOf(i);
          v.pv.resize(); v.pv.setScene(scene);
          if (!applyPlanCam(v.pv, cam)) v.pv.fit();
        } else if (tile.kind === 'sheet') {
          const d = lazy(), made = d && env.composeOwnSheets(d.input, d.opts).find((x) => x.id === tile.ref);
          if (!made) { emptyText(v.body, 'tiles.gone'); return; }
          svgInto(v.body, i, made, made.paper);
        } else if (tile.kind === 'elevation' || tile.kind === 'section') {
          const d = lazy(), ref = tile.ref.slice(tile.ref.indexOf(':') + 1), paper = d?.opts.paper;
          const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
          const made = d && composeSheet({ views: [{ kind: tile.ref.slice(0, tile.ref.indexOf(':')), ref, x: PW / 2, y: PH / 2, scale: 0 }] }, d.input, d.opts);
          if (!made?.views.length) { emptyText(v.body, 'tiles.gone'); return; }
          svgInto(v.body, i, made, paper, made.views[0].box);
        } else emptyText(v.body, 'tiles.empty');
      } catch (e) { console.error(e); emptyText(v.body, 'tiles.failed'); }
    });
  }
  /** At most five times a second, like the Multi-view panes. */
  function schedule(wait = 200) {
    if (!T.on || T.timer) return;
    T.timer = setTimeout(draw, Math.max(wait ? 0 : 1, wait - (performance.now() - T.last)));
  }

  // ------------------------------------------------------------------ on and off
  function defaults(n) {
    const now = paneNow(), plan = now?.kind === 'plan' || now?.kind === 'rcp' ? now : { kind: 'plan', ref: levels()[0]?.guid || '' };
    const elev = elevList(), sec = elev.find((v) => v.kind === 'section') || elev[0], other = elev.find((v) => v.key !== sec?.key && v.key !== 'elevation:north') || elev[1];
    const tileOf = (v) => (v ? { kind: v.key.startsWith('section:') ? 'section' : 'elevation', ref: v.key } : { kind: 'empty', ref: '' });
    const fourth = R.sheets[0] ? { kind: 'sheet', ref: R.sheets[0].id } : tileOf(other);
    return [plan, { kind: '3d', ref: '' }, tileOf(sec), fourth].slice(0, n);
  }
  /** Bring up n tiles; given = their contents (a view set), else what is there is kept and the new ones filled. */
  function start(n, given = null, pane = null) {
    if (!A.ed()) { status(t('model.needs.ifc'), true); return false; }
    env.read();
    if (!A.S.on) modelUi.show(true);
    if (!A.S.on) return false;
    const was = T.on ? T.tiles.map((x, i) => ({ ...x, cam: camOf(i) || undefined })) : null;
    const cam3d = was?.find((x) => x.kind === '3d')?.cam || camOf3dNow();
    let tiles = given ? given.map((x) => ({ ...x })) : was ? was.slice(0, n) : defaults(n);
    if (!given && was) for (const d of defaults(4)) { if (tiles.length >= n) break; tiles.push(d.kind === '3d' && tiles.some((x) => x.kind === '3d') ? { kind: 'empty', ref: '' } : d); }
    while (tiles.length < n) tiles.push({ kind: 'empty', ref: '' });
    if (!given && was && n !== T.n) for (const x of tiles) if (x.kind === 'plan' || x.kind === 'rcp') delete x.cam;   // the tiles change size: each plan fits its new one
    if (!T.on) { T.busy = true; root.querySelector('[data-model-layout="split"]')?.click(); T.busy = false; }
    if (!given) { const three = tiles.find((x) => x.kind === '3d'); if (three && !three.cam && cam3d) three.cam = cam3d; }
    T.views.forEach((v, i) => drop(i));
    T.on = true; T.n = n; T.tiles = tiles; T.plan = -1;
    stage.classList.add('is-tiled');
    build();
    const i = planLike(pane) ? pane : tiles.findIndex((x) => PLANLIKE.has(x.kind));
    T.active = pane ?? Math.max(0, i);
    if (i >= 0) showPane(i); else position();
    paint();
    requestAnimationFrame(() => requestAnimationFrame(() => { if (T.on && threeAt() >= 0) apply3dCam(); }));
    schedule(0);
    return true;
  }
  function camOf3dNow() { const v = A.host.viewer(); return v?.camera && v.controls ? { pos: v.camera.position.toArray(), target: v.controls.target.toArray() } : null; }
  function leave() {
    if (!T.on) return;
    T.views.forEach((v, i) => drop(i));
    T.on = false; T.loaded = null; T.plan = -1;
    clearTimeout(T.timer); T.timer = 0;
    stage.classList.remove('is-tiled', 'is-tiled-nobar');
    T.tools = null;
    T.box.hidden = true;
    freePane(planWrap); freePane(canvasWrap);
    if (countSel) countSel.value = '';
    requestAnimationFrame(() => { A.host.viewer()?.resize?.(); A.pv()?.resize(); });
  }

  // ------------------------------------------------------------------ view sets
  function current(name) {
    return { name, n: T.n, active: T.active, tiles: T.tiles.map((x, i) => ({ kind: x.kind, ref: x.ref, cam: camOf(i) || undefined })) };
  }
  function save(name) {
    if (!T.on) return t('tiles.vs.notiles');
    const why = runIn(saveViewSet(current(name)), { label: name, verb: t('model.verb.changed') });
    if (!why) { T.loaded = sets().find((s) => s.name.toLowerCase() === name.trim().toLowerCase())?.id || null; status(t('tiles.vs.saved', { name: name.trim() })); }
    return why;
  }
  function applySet(id) {
    env.read();
    const found = sets().find((s) => s.id === id);
    if (!found) { status(t('model.err.vset.gone'), true); return false; }
    return applyGiven(found, id);
  }
  /** Bring up a set (the person's own, or a ready one filled with real views). While it comes up, the opens it makes do not bring a set up again (T.applying). */
  function applyGiven(found, loadedId) {
    if (!A.S.on) modelUi.show(true);
    const { set, skipped } = resolveSet(found, has);
    if (T.on) leave();
    let shown = false;
    T.applying = true;
    try { shown = start(set.n, set.tiles, set.active); } finally { T.applying = false; }
    if (!shown) return false;
    T.loaded = loadedId;
    status(skipped ? t('tiles.vs.skipped', { name: set.name, n: skipped }) : t('tiles.vs.shown', { name: set.name }), !!skipped);
    return true;
  }
  // ------------------------------------------------------------------ MW.1100: ready-made sets that follow the view
  const isReady = (x) => String(x?.id || '').startsWith('ready-');
  const followOn = () => { const w = W(); try { return w ? readFollow(w) : false; } catch (e) { return false; } };
  const levelInUse = () => levels().find((l) => l.id === A.S.level)?.guid || levels()[0]?.guid || '';
  const readyCtx = () => ({
    level: levelInUse(), name: (k) => t(k),
    levelOf: (o) => {   // a section's own level, when its record says so
      if (o.kind !== 'section' && o.kind !== 'elevation') return null;
      try { const w = W(), g = w ? readSectionLines(w).find((x) => 'section:' + x.guid === o.ref)?.level : ''; return g && levelByGuid(g) ? g : null; } catch (e) { return null; }
    },
  });
  const groupOf = (kind) => openWithOf(kind);
  /** What the ready set of this kind shows when the person asks for it by hand: the view in the pane now, else the first of that kind. */
  function openedFor(ready) {
    const now = paneNow();
    if (ready.openWith === 'plan' || ready.openWith === 'section') {
      if (now && groupOf(now.kind) === ready.openWith) return now;
      if (ready.openWith === 'plan') return levels()[0] ? { kind: 'plan', ref: levelInUse() } : null;
      const v = elevList().find((x) => x.kind === 'section');
      return v ? { kind: v.key.startsWith('section:') ? 'section' : 'elevation', ref: v.key } : null;
    }
    if (ready.openWith === 'sheet') return R.sheets[0] ? { kind: 'sheet', ref: R.sheets[0].id } : null;
    return null;
  }
  function applyReady(ready, opened) {
    env.read();
    return applyGiven(fillReady(ready, opened, readyCtx()), ready.id);
  }
  /** A view of this kind was opened from the view list: the set to follow it comes up. True when it did (the caller then does not open the view itself). */
  function openRow(kind, ref) {
    if (T.busy || T.applying || !A.ed()) return false;
    env.read();
    const pick = followFor(kind, sets(), followOn());
    if (!pick) return false;
    const opened = { kind, ref };
    if (isReady(pick)) return applyReady(pick, opened);
    const i = pick.tiles.findIndex((x) => groupOf(x.kind) === groupOf(kind));
    if (i < 0) return false;
    const own = { ...pick, tiles: pick.tiles.map((x, j) => (j === i ? { kind, ref } : x)), active: i };
    return applyGiven(own, pick.id);
  }
  /** A copy of a ready set, filled with what is open, saved under a name that can be changed and deleted. */
  function copyReady(ready) {
    const filled = fillReady(ready, openedFor(ready), readyCtx());
    const base = t('tiles.vs.copyname', { name: filled.name }), have = new Set(sets().map((x) => x.name.toLowerCase()));
    let name = base, k = 2; while (have.has(name.toLowerCase())) name = base + ' ' + k++;
    const why = runIn(saveViewSet({ name, n: filled.n, active: filled.active, tiles: resolveSet(filled, has).set.tiles }), { label: name, verb: t('model.verb.changed') });
    if (!why) status(t('tiles.vs.saved', { name }));
    return why;
  }
  function openDialog() {
    if (!A.ed()) { status(t('model.needs.ifc'), true); return; }
    env.read();
    const name = el('input', { type: 'text', className: 'bc-input', 'data-vs-name': '', maxLength: MAX_NAME });
    const err = el('p', { className: 'bc-input-err', role: 'alert' }), list = el('ul', { className: 'bc-vs-list', 'data-vs-list': '' });
    let dlg = null;
    const act = (why) => { err.textContent = why || ''; if (!why) render(); };
    const b = (attrs, label, onClick) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs, onClick }, label);
    function render() {
      const all = sets();
      list.replaceChildren(...(all.length ? all.map((s) => {
        const nm = el('input', { type: 'text', className: 'bc-input', value: s.name, maxLength: MAX_NAME, 'data-vs-rename': s.id, 'aria-label': t('tiles.vs.name') });
        nm.addEventListener('change', () => act(runIn(renameViewSet(s.id, nm.value), { label: nm.value, verb: t('model.verb.changed') })));
        const open = el('select', { className: 'select-cc', 'data-vs-openwith': s.id }, el('option', { value: '' }, t('tiles.vs.open.none')), el('option', { value: 'plan' }, t('tiles.vs.open.plan')), el('option', { value: 'section' }, t('tiles.vs.open.section')), el('option', { value: 'sheet' }, t('tiles.vs.open.sheet')), el('option', { value: '3d' }, t('tiles.vs.open.3d')));
        open.value = s.openWith;
        open.addEventListener('change', () => act(runIn(setOpenWith(s.id, open.value), { label: s.name, verb: t('model.verb.changed') })));
        return el('li', { 'data-vs': s.id, 'data-vs-setname': s.name }, nm,
          b({ 'data-vs-apply': s.id }, t('tiles.vs.apply'), () => { dlg.close(); applySet(s.id); }),
          el('label', {}, t('tiles.vs.openwith') + ' ', open),
          b({ 'data-vs-delete': s.id }, t('tiles.vs.delete'), () => act(runIn(deleteViewSet(s.id), { label: s.name, verb: t('model.verb.changed') }))));
      }) : [el('li', { className: 'bc-muted' }, t('tiles.vs.none'))]));
    }
    const follow = el('input', { type: 'checkbox', 'data-vs-follow': '' });
    follow.checked = followOn();
    follow.addEventListener('change', () => { const why = runIn(setFollow(follow.checked), { label: t('tiles.vs.follow'), verb: t('model.verb.changed') }); err.textContent = why || ''; if (why) follow.checked = followOn(); });
    const ready = el('ul', { className: 'bc-vs-list', 'data-vs-ready': '' }, ...READY_SETS.map((r) => el('li', { 'data-vs-readyset': r.id },
      el('span', {}, t(r.nameKey)),
      b({ 'data-vs-readyapply': r.id }, t('tiles.vs.apply'), () => { dlg.close(); applyReady(r, openedFor(r)); }),
      b({ 'data-vs-readycopy': r.id }, t('tiles.vs.copy'), () => act(copyReady(r))))));
    const saveNow = () => { const why = save(name.value); if (!why) name.value = ''; act(why); };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveNow(); } });
    dlg = dialog({ 'data-viewsets-dialog': '' }, t('tiles.vs.title'), [
      el('p', { className: 'bc-muted' }, t(T.on ? 'tiles.vs.lede' : 'tiles.vs.notiles')),
      el('label', { className: 'bc-new-field' }, follow, ' ' + t('tiles.vs.follow')), el('p', { className: 'bc-muted' }, t('tiles.vs.follow.note')),
      field(t('tiles.vs.saveas'), name), b({ 'data-vs-save': '', disabled: !T.on }, t('tiles.vs.save'), saveNow), err, list,
      el('h3', { className: 'bc-h' }, t('tiles.vs.ready')), el('p', { className: 'bc-muted' }, t('tiles.vs.ready.note')), ready,
    ], [btn('close', t('dialog.close'))], () => null);
    render();
  }

  // ------------------------------------------------------------------ wiring
  countSel?.addEventListener('change', () => {
    const n = Number(countSel.value);
    if (!n) { if (T.on) { leave(); A.applyLayout(); requestAnimationFrame(() => A.fitPlan()); } return; }
    if (!start(n)) countSel.value = '';
  });
  for (const node of root.querySelectorAll('[data-tiles-n]')) node.addEventListener('click', () => start(Number(node.dataset.tilesN)));
  setsBtn?.addEventListener('click', openDialog);
  // Plan, Split and 3D leave the tiles; 3D brings up the set marked to open with it
  root.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-model-layout]');
    if (!b || T.busy) return;
    if (b.dataset.modelLayout === '3d' && A.ed()) {
      const marked = followFor('3d', sets(), followOn());
      if (marked && !(T.on && T.loaded === marked.id)) { e.preventDefault(); e.stopImmediatePropagation(); if (isReady(marked)) applyReady(marked, null); else applySet(marked.id); return; }
    }
    leave();
  }, true);
  stage.addEventListener('pointerdown', (e) => {
    if (!T.on) return;
    if (planWrap.contains(e.target)) setActive(T.plan);
    else if (canvasWrap.contains(e.target)) setActive(threeAt());
  }, true);
  new MutationObserver(() => { if (planWrap.hidden) leave(); }).observe(planWrap, { attributes: true, attributeFilter: ['hidden'] });
  root.addEventListener('bc-elev-view', () => { if (T.on && !T.busy) { follow(); schedule(); } });

  const api = {
    start, leave, openDialog, applySet, save, sets,
    /** MW.1100: a plan, ceiling plan, section or elevation opened from the view list: the set that follows it comes up. True when it did. */
    openRow,
    /** A sheet picked in the view list: the set marked to open with sheets comes up. True when it shows the sheet (else the sheet view opens as before). */
    sheetRow(id) {
      const marked = sets().find((s) => s.openWith === 'sheet');
      if (!marked) return openRow('sheet', id);   // MW.1100: Follow the view brings up the ready sheet set
      if (!applySet(marked.id)) return false;
      const i = T.tiles.findIndex((x) => x.kind === 'sheet');
      if (i < 0) return false;
      T.tiles[i] = { kind: 'sheet', ref: id };
      activate(i);
      return true;
    },
    refresh() { if (!T.on) return; env.read(); follow(); paint(); schedule(); },
    get state() { return { on: T.on, n: T.n, active: T.active, plan: T.plan, loaded: T.loaded, tiles: T.tiles.map((x, i) => ({ ...x, cam: camOf(i) })) }; },
  };
  window.bimcraftTiles = api;
  return api;
}
