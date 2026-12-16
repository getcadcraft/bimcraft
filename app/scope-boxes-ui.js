/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scope-boxes-ui.js — scope boxes and dependent plans on the page (MW.656), through model-ui.js `extend()`:
 *   Scope box [data-mtool="scopebox"]  two opposite corners draw a box square to the page. With the Select tool a click on its
 *       outline picks it: corner grips resize it, the middle grip moves it, the round grip above it turns it (Shift: 15°).
 *   Project browser › Scope boxes [data-pb-scopebox=<id>]: its dialog [data-sb-dialog] (name, width, depth, angle, levels,
 *       the grid lines and levels that show only inside it, delete).
 *   A plan's settings and a dependent view's dialog carry "Crop from" [data-sb-crop]; Split into dependent views
 *       [data-pb-split=<view key>] opens [data-split-dialog]; decorate() cuts the grid lines and draws the match lines.
 * views-ui.js reaches it through api.ask('scopeViews', helpers). Model ops: scope-boxes.js, view-copies.js.
 * Test hook: window.bimcraftScopeBoxes = { state, api }.
 */
import { readScopeBoxes, readShowIn, boxInPlan, planBoxToWorld, boxCorners, boxCrop, clipToBox, levelInRange, boxSpan, gridCells, matchLines, saveScopeBox, deleteScopeBox, setShowIn, MIN_SIDE } from './scope-boxes.js';
import { splitDependents, canDepend, projectedKind } from './view-copies.js';
import { viewContext, boxViewCrop } from './scope-views.js';   // MW.701: elevations and sections
import { readGrids } from './model-grids.js';
import { ModelWriter } from './model-write.js';
import { turnPt, unturnPt, turnScene, activeTurn, pageRect, storedCrop, viewCrop } from './plan-turn.js';
import { sheetFor } from './model-pdf.js';
import { annoK } from './anno-scale-bim.js';
import { fmtLen, parseLen } from './model-units.js';
import { el } from './ui-util.js';

export function mountScopeBoxes(modelUi) {
  const R = { boxes: [], show: new Map(), pick: null, a: null, hover: null, mats: new Map() };
  let A = null, H = null, D = null;   // H: what views-ui.js hands over (its dialogs and views); D: a grip being dragged
  const t = (...a) => A.t(...a);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const L = (mm) => fmtLen(mm, A.units());
  const rcp = () => A.S.kind === 'rcp';
  const drafting = () => String(A.S.callout || '').startsWith('drafting');
  const levels = () => A.S.data?.levels || [];
  const boxById = (id) => (id ? R.boxes.find((b) => b.id === id) || null : null);

  function read() {
    R.mats.clear();
    try { const w = W(); R.boxes = w ? readScopeBoxes(w) : []; R.show = w ? readShowIn(w) : new Map(); } catch (e) { R.boxes = []; R.show = new Map(); }
    if (R.pick && !boxById(R.pick)) R.pick = null;
  }
  /** A level's world matrix (mm), read once per model state. */
  function matrix(levelId) {
    let M = R.mats.get(levelId);
    if (!M) { M = W().storeyWorld(levelId); R.mats.set(levelId, M); }
    return M;
  }
  const inPlan = (box, levelId = A.S.level) => boxInPlan(box, matrix(levelId));
  /** The crop a view of level `levelId` with range `r` takes from a box (kept form: middle in plan axes, size along the page). */
  const cropFor = (box, levelId, r) => boxCrop(inPlan(box, levelId), A.turnOf(r));
  const shown = () => { const g = levels().find((l) => l.id === A.S.level)?.guid; return R.boxes.filter((b) => levelInRange(b, levels(), g)); };

  const run = (op, verb, label) => { try { A.commit(op, { label, verb: t(verb) }); return null; } catch (e) { const why = e.key ? t(e.key) : String(e.message || e); A.host.status(why, true); return why; } };
  const save = (id, plan, verb = 'model.verb.changed') => run(saveScopeBox({ id, ...planBoxToWorld(plan, matrix(A.S.level)) }), verb, boxById(id)?.name || '');
  const nextName = () => { let n = R.boxes.length + 1; while (R.boxes.some((b) => b.name === t('model.sb.default', { n }))) n++; return t('model.sb.default', { n }); };

  // -------------------------------------------------------------------------------------------- drawing and grips
  function draw(a, b) {
    const T = activeTurn(), c = storedCrop(pageRect(a, b, T), T), w = c[2] - c[0], h = c[3] - c[1];
    if (w < MIN_SIDE || h < MIN_SIDE) { A.host.status(t('model.err.sb.small'), true); return; }
    const name = nextName(), lv = levels().find((l) => l.id === A.S.level);
    const plan = { c: [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2], w, h, angle: -T };
    R.a = null;
    A.setTool('select');
    if (!run(saveScopeBox({ name, ...planBoxToWorld(plan, matrix(lv.id)), bottom: '', top: '' }), 'model.verb.made', name)) {
      R.pick = R.boxes.find((x) => x.name === name)?.id || null;
      A.host.status(t('model.sb.made', { name }));
      A.drawOverlay();
    }
  }
  const handleAt = (b) => { const k = boxCorners(b), mid = [(k[2][0] + k[3][0]) / 2, (k[2][1] + k[3][1]) / 2], d = Math.hypot(mid[0] - b.c[0], mid[1] - b.c[1]) || 1, out = A.pv().pxToMm(26); return [mid[0] + (mid[0] - b.c[0]) / d * out, mid[1] + (mid[1] - b.c[1]) / d * out]; };
  const near = (p, q, px = 9) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= A.pv().pxToMm(px);
  function onOutline(p, b) {
    const k = boxCorners(b), tol = A.pv().pxToMm(6);
    return k.some((a, i) => {
      const z = k[(i + 1) % 4], d = [z[0] - a[0], z[1] - a[1]], s = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])));
      return Math.hypot(p[0] - a[0] - d[0] * s, p[1] - a[1] - d[1] * s) <= tol;
    });
  }
  /** The box as dragged: a corner keeps the opposite corner where it is. */
  function dragged(p, e) {
    const b = D.box;
    if (D.grip === 'turn') {
      const a = Math.atan2(p[1] - b.c[1], p[0] - b.c[0]) * 180 / Math.PI - 90;
      const step = e?.shiftKey ? 15 : 1;
      return { ...b, angle: Math.round(a / step) * step };
    }
    if (D.grip === 'move') { const q = A.snapAt(p, e).p; return { ...b, c: [b.c[0] + q[0] - D.from[0], b.c[1] + q[1] - D.from[1]] }; }
    const q = A.snapAt(p, e).p, fixed = boxCorners(b)[(D.grip + 2) % 4];
    const c = Math.cos(b.angle * Math.PI / 180), s = Math.sin(b.angle * Math.PI / 180), dx = q[0] - fixed[0], dy = q[1] - fixed[1];
    const sx = [-1, 1, 1, -1][D.grip], sy = [-1, -1, 1, 1][D.grip];
    const w = Math.max(MIN_SIDE, (dx * c + dy * s) * sx), h = Math.max(MIN_SIDE, (-dx * s + dy * c) * sy);
    const off = [sx * w / 2, sy * h / 2];
    return { ...b, w, h, c: [fixed[0] + off[0] * c - off[1] * s, fixed[1] + off[0] * s + off[1] * c] };
  }

  // -------------------------------------------------------------------------------------------- the box's dialog
  function edit(id) {
    const box = boxById(id);
    if (!box || !H) return;
    const { field, dialog, btn } = H;
    R.pick = id;
    const units = A.units(), input = (v, attr) => el('input', { type: 'text', className: 'bc-input', value: v, [attr]: '' });
    const nm = input(box.name, 'data-sb-name'), wd = input(L(box.w), 'data-sb-w'), ht = input(L(box.h), 'data-sb-h'), an = el('input', { type: 'number', step: 'any', className: 'bc-input', value: String(box.angle), 'data-sb-angle': '' });
    const lvSel = (v, attr, none) => { const s = el('select', { className: 'select-cc', [attr]: '' }, el('option', { value: '' }, t(none)), ...levels().slice().reverse().map((l) => el('option', { value: l.guid }, l.name))); s.value = levels().some((l) => l.guid === v) ? v : ''; return s; };
    const bottom = lvSel(box.bottom, 'data-sb-bottom', 'model.sb.open'), top = lvSel(box.top, 'data-sb-top', 'model.sb.open');
    let tags = [];
    try { tags = [...new Set(readGrids(W()).filter((g) => g.own).flatMap((g) => g.axes.map((x) => x.tag)))]; } catch (e) { tags = []; }
    const tick = (key, label) => { const c = el('input', { type: 'checkbox', 'data-sb-follow': key }); c.checked = R.show.get(key) === id; return el('label', { className: 'bc-dup-mode' }, c, el('span', {}, label)); };
    const set = (title, items) => (items.length ? el('fieldset', { className: 'bc-dup-modes' }, el('legend', {}, title), el('p', { className: 'bc-pv-cats' }, ...items)) : null);
    const grids = tags.map((g) => tick('grid:' + g, g)), lvs = levels().slice().reverse().map((l) => tick('level:' + l.guid, l.name));
    dialog({ 'data-sb-dialog': '' }, t('model.sb.edit', { name: box.name }),
      [field(t('model.sb.name'), nm), field(t('model.sb.width'), wd), field(t('model.sb.depth'), ht), field(t('model.sb.angle'), an),
        field(t('model.sb.bottom'), bottom), field(t('model.sb.top'), top), el('p', { className: 'bc-muted' }, t('model.sb.levels.note')),
        set(t('model.sb.grids'), grids), set(t('model.sb.lvlines'), lvs), el('p', { className: 'bc-muted' }, t('model.sb.follow.note'))].filter(Boolean),
      [btn('ok', t('model.co.ok'), { 'data-sb-ok': '' }, true), btn('delete', t('model.co.delete'), { 'data-sb-delete': '' }), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what === 'delete') return run(deleteScopeBox(id), 'model.verb.deleted', box.name);
        if (what !== 'ok') return null;
        const w = parseLen(wd.value, units), h = parseLen(ht.value, units);
        if (!(w >= MIN_SIDE && h >= MIN_SIDE)) return t('model.err.sb.small');
        const rows = [...A.root.querySelectorAll('[data-sb-dialog] [data-sb-follow]')].map((c) => [c.dataset.sbFollow, c.checked]).filter(([k, on]) => on !== (R.show.get(k) === id)).map(([k, on]) => [k, on ? id : '']);
        const why = run(saveScopeBox({ id, name: nm.value, w: Math.abs(w - box.w) < 0.6 ? box.w : w, h: Math.abs(h - box.h) < 0.6 ? box.h : h, angle: Number(an.value) || 0, bottom: bottom.value, top: top.value }), 'model.verb.changed', nm.value.trim());
        if (why) return why;
        return rows.length ? run(setShowIn(rows), 'model.verb.changed', nm.value.trim()) : null;
      });
  }

  // -------------------------------------------------------------------------------------------- "Crop from" of a view
  function cropFields(key, base = null) {   // base (MW.701): the elevation or section the view draws
    const now = R.show.get('crop:' + key) || '';
    if (!R.boxes.length || !H) return [];
    const sel = el('select', { className: 'select-cc', 'data-sb-crop': '' }, el('option', { value: '' }, t('model.sb.crop.own')), ...R.boxes.map((b) => el('option', { value: b.id }, b.name)));
    sel.value = boxById(now) ? now : '';
    const out = [H.field(t('model.sb.cropfrom'), sel), el('p', { className: 'bc-muted' }, t(base ? 'model.sb.cropfrom.viewnote' : 'model.sb.cropfrom.note'))];
    if (base) {   // a section line that does not cross the box keeps its own crop, and says so
      const miss = el('p', { role: 'status', 'data-sb-miss': '' }, t('model.sb.miss'));
      const check = () => {
        const b = boxById(sel.value);
        let off = false;
        try { off = !!b && !!boxViewCrop(W(), viewContext(W()), b, base).miss; } catch (e) { console.error(e); }
        miss.hidden = !off;
      };
      sel.addEventListener('change', check);
      check();
      out.push(miss);
    }
    return out;
  }
  /** Keep what the open dialog's "Crop from" says (drawing = a crop is about to be drawn: the view goes back to its own). */
  function applyCrop(key, drawing = false) {
    const sel = A.root.querySelector('dialog[open] [data-sb-crop]');
    if (!sel && !drawing) return null;
    const want = drawing ? '' : sel.value, now = R.show.get('crop:' + key) || '';
    if (want === now) return null;
    if (A.pv()) A.pv().fitNext = true;
    return run(setShowIn([['crop:' + key, want]]), 'model.verb.changed', H.anyName(key) || '');
  }

  // -------------------------------------------------------------------------------------------- split into dependents
  /** The page rectangle a view shows: its crop, else what the walls span (1 m round them). */
  function extent(sc) {
    if (sc.crop) return sc.crop;
    const page = turnScene(sc), pts = (page.walls || []).flatMap((w) => w.poly || (w.pieces || []).flat());
    if (!pts.length) { const b = sheetFor(sc, { units: A.units() }).bb; return [b.x0, b.y0, b.x1, b.y1]; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0 - 1000, y0 - 1000, x1 + 1000, y1 + 1000];
  }
  function viewOf(key) {
    const m = /^(plan|rcp):(.+)$/.exec(key);
    if (m) { const lv = levels().find((l) => l.guid === m[2]); return lv ? { levelId: lv.id, kind: m[1], callout: null } : null; }
    const id = key.slice(8), r = H.rootOf(id), lv = r ? H.levelByGuid(r.level) : null;
    return lv ? { levelId: lv.id, kind: r.kind, callout: id } : null;
  }
  /** MW.701: the elevation or section a key draws, or null. */
  const projectedBase = (key) => { if (projectedKind(key)) return key; const c = H?.R.copies.find((x) => 'callout:' + x.id === key); return c && projectedKind(c.base) ? c.base : null; };
  /** MW.701: split an elevation or a section: n equal parts along the view, or one for each ticked box it crosses. */
  function askSplitView(key, base) {
    const { field, dialog, btn } = H;
    const name = H.anyName(key);
    const ctx = viewContext(W());
    const boxes = R.boxes.map((b) => ({ b, r: boxViewCrop(W(), ctx, b, base) })).filter((x) => !x.r.miss);
    const radio = (value, label) => { const r = el('input', { type: 'radio', name: 'bc-split-by', value, 'data-split-by': value }); r.checked = value === 'grid'; return el('label', { className: 'bc-dup-mode' }, r, el('span', {}, label)); };
    const across = el('input', { type: 'number', min: '1', max: '12', step: '1', className: 'bc-input', value: '2', 'data-split-across': '' });
    const ticks = boxes.map(({ b }) => { const c = el('input', { type: 'checkbox', 'data-split-box': b.id }); c.checked = true; return el('label', { className: 'bc-dup-mode' }, c, el('span', {}, b.name)); });
    dialog({ 'data-split-dialog': '' }, t('model.split.title', { name }),
      [el('fieldset', { className: 'bc-dup-modes' }, el('legend', {}, t('model.split.by')), radio('grid', t('model.split.grid')), field(t('model.split.along'), across),
        boxes.length ? radio('boxes', t('model.split.boxes')) : null, ...ticks), el('p', { className: 'bc-muted' }, t('model.split.viewnote'))],
      [btn('ok', t('model.split.ok'), { 'data-split-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const dlg = A.root.querySelector('[data-split-dialog]');
        let parts;
        if (dlg.querySelector('[data-split-by]:checked')?.value === 'boxes') {
          const ids = new Set([...dlg.querySelectorAll('[data-split-box]')].filter((c) => c.checked).map((c) => c.dataset.splitBox));
          parts = boxes.filter((x) => ids.has(x.b.id)).map(({ b, r }) => ({ name: b.name, crop: r.crop, box: b.id }));
        } else {
          // what the view shows now; a view with no crop gets 500 mm round it, so nothing sits on a part's edge
          const input = A.ask('sheetInput'), ref = key.startsWith('callout:') ? key.slice(8) : key.slice(key.indexOf(':') + 1);
          const view = [...(input?.elevations || []), ...(input?.sections || [])].find((x) => x.ref === ref)?.view;
          if (!view?.bounds) return t('model.split.none');
          const b = view.bounds, pad = view.crop ? 0 : 500;
          const cells = gridCells([b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad], Number(across.value), 1);
          if (cells.length < 2) return t('model.split.one');
          parts = cells.map((crop, i) => ({ name: t('model.split.part', { n: i + 1 }), crop }));
        }
        return makeParts(key, name, parts);
      });
  }
  /** Name the parts after the view and make them, one undo step. → the dialog's error text or null. */
  function makeParts(key, base, parts) {
    if (!parts.length) return t('model.split.none');
    const used = new Set(H.R.copies.map((c) => c.name));
    for (const p of parts) { const stem = base + ' – ' + p.name; let name = stem, n = 2; while (used.has(name)) name = stem + ' ' + n++; used.add(name); p.name = name.slice(0, 60); }
    const why = H.runIn(splitDependents({ of: key, parts }), { label: base, verb: t('model.verb.made') });
    if (why) return why;
    A.host.status(t('model.split.done', { n: parts.length, name: base }));
    return null;
  }

  function askSplit(key) {
    const base_ = projectedBase(key);
    const v = H && (base_ ? { base: base_ } : viewOf(key));
    if (!v || !canDepend(key, H.R.copies)) return;
    if (v.base) return askSplitView(key, v.base);
    const { field, dialog, btn } = H;
    const base = H.anyName(key);
    const radio = (value, label) => { const r = el('input', { type: 'radio', name: 'bc-split-by', value, 'data-split-by': value }); r.checked = value === 'grid'; return el('label', { className: 'bc-dup-mode' }, r, el('span', {}, label)); };
    const count = (value, attr) => el('input', { type: 'number', min: '1', max: '12', step: '1', className: 'bc-input', value: String(value), [attr]: '' });
    const across = count(2, 'data-split-across'), down = count(1, 'data-split-down');
    const boxes = R.boxes.map((b) => { const c = el('input', { type: 'checkbox', 'data-split-box': b.id }); c.checked = true; return el('label', { className: 'bc-dup-mode' }, c, el('span', {}, b.name)); });
    dialog({ 'data-split-dialog': '' }, t('model.split.title', { name: base }),
      [el('fieldset', { className: 'bc-dup-modes' }, el('legend', {}, t('model.split.by')), radio('grid', t('model.split.grid')), field(t('model.split.across'), across), field(t('model.split.down'), down),
        R.boxes.length ? radio('boxes', t('model.split.boxes')) : null, ...boxes), el('p', { className: 'bc-muted' }, t('model.split.note'))],
      [btn('ok', t('model.split.ok'), { 'data-split-ok': '' }, true), btn('cancel', t('model.gp.cancel'))],
      (what) => {
        if (what !== 'ok') return null;
        const dlg = A.root.querySelector('[data-split-dialog]');
        const sc = A.sceneFor(v.levelId, v.kind, v.callout), T = sc.turn || 0;
        let parts;
        if (dlg.querySelector('[data-split-by]:checked')?.value === 'boxes') {
          const ids = [...dlg.querySelectorAll('[data-split-box]')].filter((c) => c.checked).map((c) => c.dataset.splitBox);
          const range = A.viewRange();
          parts = ids.map((id) => boxById(id)).filter(Boolean).map((b) => ({ name: b.name, crop: cropFor(b, v.levelId, T === A.turnOf(range) ? range : { turnBy: 'angle', turnDeg: T }), box: b.id }));
        } else {
          const cells = gridCells(extent(sc), Number(across.value), Number(down.value));
          if (cells.length < 2) return t('model.split.one');
          parts = cells.map((cell, i) => ({ name: t('model.split.part', { n: i + 1 }), crop: storedCrop(cell, T) }));
        }
        return makeParts(key, base, parts);
      });
  }

  // -------------------------------------------------------------------------------------------- what a plan draws
  /** Grid lines that follow a box are cut to it (and not drawn on levels outside its range). */
  function cutGrids(scene) {
    if (!scene.grids?.length || ![...R.show.keys()].some((k) => k.startsWith('grid:'))) return;
    const guid = levels().find((l) => l.id === A.S.level)?.guid, T = scene.turn || 0, room = 7 * annoK('grid') * (scene.scale || 100);
    scene.grids = scene.grids.map((g) => {
      const box = boxById(R.show.get('grid:' + g.tag));
      if (!box) return g;
      if (!levelInRange(box, levels(), guid)) return null;
      const seg = clipToBox(g.a, g.b, inPlan(box));
      if (!seg) return null;
      // inside a crop, an end with a bubble stops far enough short of the crop's edge for the bubble to stay on the drawing
      if (scene.crop) {
        for (const [i, mark] of [[0, 'start'], [1, 'end']]) {
          if (g.bubbles !== 'both' && g.bubbles !== mark) continue;
          const p = turnPt(seg[i], T), q = turnPt(seg[1 - i], T), len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / len, (p[1] - q[1]) / len];
          let d = Infinity;
          for (const k of [0, 1]) if (Math.abs(u[k]) > 1e-9) d = Math.min(d, ((u[k] > 0 ? scene.crop[k + 2] : scene.crop[k]) - p[k]) / u[k]);
          if (d > -1 && d < room && len > 2 * room) seg[i] = unturnPt([p[0] - u[0] * (room - d), p[1] - u[1] * (room - d)], T);
        }
      }
      return { ...g, a: seg[0], b: seg[1] };
    }).filter(Boolean);
  }
  /** The match lines of the view shown: a dependent view's own, or all of its dependents' on the parent. */
  function addMatchLines(scene) {
    if (!H) return;
    const copies = H.R.copies, me = A.S.callout ? copies.find((c) => c.id === A.S.callout) : null;
    const guid = levels().find((l) => l.id === A.S.level)?.guid;
    const parent = me?.mode === 'dependent' ? me.of : A.S.callout ? (me?.mode === 'own' ? 'callout:' + me.id : null) : (A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + guid;
    const kids = parent ? copies.filter((c) => c.mode === 'dependent' && c.of === parent) : [];
    if (kids.length < 2) return;
    const T = scene.turn || 0;
    const parts = kids.map((c) => ({ id: c.id, rect: viewCrop(H.rangeOf(A.S.level, A.S.kind, c.id)?.crop || null, T) })).filter((p) => p.rect);
    const scale = scene.scale || 100, mine = me?.mode === 'dependent' ? me.id : null;
    const ref = (id) => {
      const s = H.R.sheets.find((x) => x.views.some((v) => v.kind === 'callout' && v.ref === id));
      return s ? (s.number || s.title) : copies.find((c) => c.id === id)?.name || '';
    };
    for (const m of matchLines(parts)) {
      if (mine && m.a !== mine && m.b !== mine) continue;
      // on a part's own drawing the line and its words sit just inside that part's crop
      const k = m.axis, side = mine ? (m.a === mine ? -1 : 1) : 0;
      const move = (p, mm) => { const q = p.slice(); q[k] += side * mm * scale; return unturnPt(q, T); };
      const a = move(m.p0, 0.4), b = move(m.p1, 0.4), len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const lines = [];
      for (let s = 0; s < len; s += 13 * scale) for (const [from, to] of [[0, 8], [10, 11]]) if (s + from * scale < len) { const e = Math.min(len, s + to * scale); lines.push([a[0] + u[0] * (s + from * scale), a[1] + u[1] * (s + from * scale), a[0] + u[0] * e, a[1] + u[1] * e]); }
      const text = mine ? t('model.split.match.see', { ref: ref(m.a === mine ? m.b : m.a) }) : t('model.split.match.both', { a: ref(m.a), b: ref(m.b) });
      const at = move([(m.p0[0] + m.p1[0]) / 2, (m.p0[1] + m.p1[1]) / 2], 3.5), rot = (k === 0 ? 90 : 0) - T;
      scene.symbols.push({ key: null, mark: true, matchline: true, lw: 2, lines, texts: [{ p: at, h: 2.8 * scale, rot, text }] });
      (scene.labels ||= []).push({ p: at, rot, along: true, text });
    }
  }
  function decorate(scene) {
    if (scene.draftingView) return;
    if (H?.R.copies.some((c) => c.id === A.S.callout && c.mode === 'dependent')) scene.depCrop = true;   // a CAD export cuts it to its crop
    try { cutGrids(scene); addMatchLines(scene); } catch (e) { console.error(e); }
  }

  A = modelUi.extend({
    tools: ['scopebox'],
    hint: (name) => (name === 'scopebox' ? (R.a ? 'model.hint.sb2' : 'model.hint.sb') : null),
    typed: () => false,
    move(p, e) { if (A.S.tool === 'scopebox') R.hover = A.snapAt(p, e).p; },
    click(p, e) {
      if (A.S.tool !== 'scopebox') return;
      const q = A.snapAt(p, e).p;
      if (!R.a) { R.a = q; const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.sb2'); return; }
      draw(R.a, q);
    },
    escape() {
      if (A.S.tool === 'scopebox') { R.a = null; A.setTool('select'); return true; }
      if (A.S.tool === 'select' && R.pick) { R.pick = null; return true; }
      return false;
    },
    key(e) {
      if (A.S.tool !== 'select' || !R.pick || (e.key !== 'Delete' && e.key !== 'Backspace')) return false;
      const b = boxById(R.pick); R.pick = null; run(deleteScopeBox(b.id), 'model.verb.deleted', b.name); return true;
    },
    toolChanged(name) { if (name !== 'scopebox') { R.a = null; R.hover = null; } if (name !== 'select') R.pick = null; const m = A.root.querySelector('[data-annot-tools]'); if (m?.open && name === 'scopebox') m.open = false; },
    refresh() { read(); },
    selectClick(p) {
      if (!A.S.data || drafting() || rcp()) return false;
      const hit = shown().find((b) => onOutline(p, inPlan(b)));
      if (!hit) { if (R.pick) { R.pick = null; A.drawOverlay(); } return false; }
      R.pick = hit.id;
      A.host.select([]);
      A.host.status(t('model.sb.picked', { name: hit.name }));
      A.drawOverlay();
      return true;
    },
    down(p) {
      if (A.S.tool !== 'select' || !R.pick || rcp() || drafting()) return false;
      const rec = boxById(R.pick);
      if (!rec) return false;
      const box = inPlan(rec), k = boxCorners(box);
      let grip = k.findIndex((q) => near(p, q));
      if (grip < 0) grip = near(p, handleAt(box), 11) ? 'turn' : near(p, box.c, 11) ? 'move' : null;
      if (grip === null) return false;
      D = { grip, box, from: grip === 'move' ? box.c.slice() : p, at: null };
      return true;
    },
    drag(p, e) { if (D) D.at = dragged(p, e); },
    up(p, e, { moved, cancel }) {
      const d = D; D = null;
      if (!d || cancel || moved <= 4 || !d.at) return;
      save(R.pick, d.at);
    },
    overlay(o) {
      if (!A.S.data || drafting() || rcp()) return;
      for (const rec of shown()) {
        const picked = rec.id === R.pick, box = picked && D?.at ? D.at : inPlan(rec), k = boxCorners(box);
        k.forEach((a, i) => { const z = k[(i + 1) % 4]; (picked ? o.lines : o.dashed).push([a[0], a[1], z[0], z[1]]); });
        if (picked) {
          const h = handleAt(box), mid = [(k[2][0] + k[3][0]) / 2, (k[2][1] + k[3][1]) / 2];
          o.lines.push([mid[0], mid[1], h[0], h[1]]);
          o.grips = [...k.map((q) => ({ p: q, kind: 'end' })), { p: box.c, kind: 'mid' }, { p: h, kind: 'mid' }];
          o.hud = { p: k[3], text: rec.name + '  ' + L(box.w) + ' × ' + L(box.h) };   // i18n-ignore: name, width × depth
        }
      }
      if (A.S.tool === 'scopebox' && R.a && R.hover) {
        const T = activeTurn(), r = pageRect(R.a, R.hover, T), c = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map((q) => unturnPt(q, T));
        c.forEach((a, i) => { const z = c[(i + 1) % 4]; o.lines.push([a[0], a[1], z[0], z[1]]); });
        o.hud = { p: R.hover, text: L(r[2] - r[0]) + ' × ' + L(r[3] - r[1]) };   // i18n-ignore: width × height
      }
    },
    browserGroups({ group, row, small, icon }) {
      if (!A.S.data) return [];
      const rows = R.boxes.map((b) => row({ 'data-pb-scopebox': b.id }, b.name, () => edit(b.id)));
      return [group('scopeboxes', t('model.sb.title'), rows.length, rows.length ? rows : [el('li', { className: 'bc-pb-tag' }, t('model.sb.none'))], [small({ 'data-pb-newscopebox': '' }, t('model.sb.new'), () => { if (!A.S.on) modelUi.show(true); A.setTool('scopebox'); }, 'bi-plus-lg')])];
    },
    /** views-ui.js: hands over its dialogs and views, takes the parts that sit in them. */
    scopeViews(helpers) { H = helpers; return { read, boxById, showIn: () => R.show, cropFor, cropFields, applyCrop, decorate, askSplit }; },
    /** model-grids-ui.js (Properties › Show in) and elev-edit-ui.js (a level line's span along the view). */
    scopeList: () => R.boxes.map((b) => ({ id: b.id, name: b.name })),
    scopeOf: (key) => (boxById(R.show.get(key)) ? R.show.get(key) : ''),
    scopeSet: (key, box) => run(setShowIn([[key, box]]), 'model.verb.changed', key.slice(key.indexOf(':') + 1)),
    levelSpan(guid, right) { read(); const b = boxById(R.show.get('level:' + guid)); return b ? boxSpan(boxInPlan(b, matrix(levels().find((l) => l.guid === guid)?.id)), right) : null; },
  });
  if (typeof window !== 'undefined') window.bimcraftScopeBoxes = { state: R, api: { edit, askSplit, read } };   // for tests
  return { state: R };
}
