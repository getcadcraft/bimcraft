/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-marks-ui.js (MW.712): the mark tools of an elevation or a section, a plug-in of elev-edit-ui.js. The model is elev-marks.js.
 *   Mark [data-ev-tool=vmark]          click a door, window, wall, duct, pipe, air terminal, fixture or piece of equipment
 *   Tag like this one [data-ev-tool=vlike]   click a mark set right: the others of its kind in the view get the same (preview first)
 *   Tag all untagged [data-ev-tool=vall]     tick the kinds, then the button
 *   Tag tread [data-ev-tool=vtread]    MW.601: click a stair step: its number, with the going and rise when ticked
 *   Number risers [data-ev-tool=vrisers]  MW.601: pick which (every riser, every fifth, first and last), then click a stair
 * With Select: click a mark to pick it, drag it, Delete removes it. The options row is [data-evm-row]; a mark is [data-ev-vmark=<id>].
 * Test hook: window.bimcraftElevMarks = { marks(), seen(), plan() }; a stair step in them has `step`, one seen also `box`.
 */
import { el } from './ui-util.js';
import { isEditView } from './elev-edit.js';
import { markContext, readViewMarks, saveViewMarks, removeViewMarks, seenElements, placeMarks, markAll, markLike, nudgeLike, textOf, sizeOf, ratioOf, defaultViewOffset, boxOfMark, numberPlan, stepSpec, applyViewMarks, keyOfMarked, VIEW_MARK_OF } from './elev-marks.js';
import { STEP_CHOICES } from './stair-steps.js';
import { markPaper, markOutline, leaderLine } from './elev-mark-items.js';
import { MARK_SHAPES, SERVICE_OF, SERVICE_SRC, srcFor, markSrcOf, defaultShape } from './plan-marks.js';

const CSS = `.bc-ev-stage .ev-vm { cursor: move; }
.bc-ev-stage .ev-vm path, .bc-ev-stage .ev-vm line { stroke: var(--ink, #111); vector-effect: non-scaling-stroke; stroke-width: 1; fill: none; }
.bc-ev-stage .ev-vm path.ev-vm-box { fill: var(--sheet, #fff); }
.bc-ev-stage .ev-vm path.ev-vm-none { stroke: transparent; fill: transparent; }
.bc-ev-stage .ev-vm[aria-selected="true"] path, .bc-ev-stage .ev-vm[aria-selected="true"] line { stroke: var(--action); stroke-width: 2.5; }
.bc-ev-stage .ev-vm-new { pointer-events: none; opacity: .75; }
.bc-ev-stage .ev-vm-new path, .bc-ev-stage .ev-vm-new line { stroke-dasharray: 4 3; }
.bc-ev-stage .ev-vm-clash path, .bc-ev-stage .ev-vm-clash line { stroke: var(--danger, #c1121f); }
.bc-evm label { display: inline-flex; gap: .3rem; align-items: center; margin: 0; }
.bc-evm select { background: #fff; color: #111; }`;
const TOOLS = [['vmark', 'bi-tag'], ['vlike', 'bi-tags'], ['vall', 'bi-tags-fill'], ['vtread', 'bi-bar-chart-steps'], ['vrisers', 'bi-list-ol']];
const MINE = new Set(TOOLS.map((x) => x[0]));
const KEYS = { door: 'doors', window: 'windows', wall: 'walls', duct: 'ducts', pipe: 'pipes', terminal: 'terminals', fixture: 'fixtures', equipment: 'equipment' };

export function mountElevMarks(EV) {
  if (!EV?.plug) return null;
  if (!document.getElementById('bc-evm-css')) { const st = document.createElement('style'); st.id = 'bc-evm-css'; st.textContent = CSS; document.head.append(st); }
  const T = {
    row: null, info: null, ctx: null, data: null, marks: [], seen: [], placed: [], ratio: 100, drag: null, example: null, over: null, shownFor: '',
    shape: 'auto', src: 'mark', leader: true, kinds: { door: true, window: true, wall: true }, wallSrc: 'mark',
    like: { place: true, leader: true, shape: true, text: true, scope: 'view', replace: false },
    tread: { going: true, rise: true }, every: 'all',
  };
  let K = null;
  const R = () => K.R, A = () => K.A;
  const t = (k, v) => A().t(k, v), a = (k, v) => A().t('annos.' + k, v);
  const ok = () => !!R().dlg && isEditView(R().key) && !!R().F;
  const say = (words) => K.hintText(words);
  const picked = () => T.marks.find((m) => m.id === R().sel?.vmark) || null;
  const context = () => {
    const data = A().S.data;
    if (T.data !== data || !T.ctx) { T.data = data; T.ctx = markContext(K.writer()); }
    return T.ctx;
  };
  /** What the view shows now: its marks, the elements seen (those the view hides left out) and where each mark stands. */
  function read() {
    T.marks = []; T.seen = []; T.placed = [];
    if (!ok()) return false;
    const w = K.writer();
    if (!w || !A().S.data) return false;
    const walls = new Set(R().items.walls.map((x) => x.guid)), openings = new Set(R().items.openings.map((x) => x.guid));
    T.marks = readViewMarks(w, R().key);
    T.seen = seenElements(R().F, A().S.data, context(), { bounds: R().view?.bounds || null })
      .filter((e) => (e.of === 'step' || SERVICE_OF.includes(e.of) ? true : e.of === 'wall' ? walls.has(e.guid) : openings.has(e.guid)));
    T.ratio = ratioOf(R().view);
    T.placed = placeMarks(T.marks, T.seen, context(), T.ratio);
    return true;
  }
  /** The elevation's own door and window tags on the sheets that stay after this: new marks keep clear of them. */
  const ownTags = (going) => (R().view?.notes || []).filter((n) => n.t === 'tag' && !going.includes(n.of)).map((n) => {
    const s = sizeOf(n.s, 'circle', T.ratio);
    return [n.x - s.w / 2, n.y - s.h / 2, n.x + s.w / 2, n.y + s.h / 2];
  });

  // ------------------------------------------------------------------------------------------------ drawing
  function markNode(m, Y, cls, id = null) {
    const S = K.S, paper = markPaper(m.text, m.shape), k = T.ratio, w = paper.w * k, h = paper.h * k, c = [m.x, m.y];
    const g = S('g', { class: cls, ...(id ? { 'data-ev-vmark': id, 'data-ev-vmark-of': m.of, 'data-ev-vmark-el': m.el, ...(m.of === 'step' ? { 'data-ev-vmark-step': m.step } : {}), 'aria-selected': R().sel?.vmark === id ? 'true' : 'false' } : {}) });
    const lead = m.leader && m.to ? leaderLine(c, m.to, w, h) : null;
    if (lead) g.append(S('line', { x1: lead[0][0], y1: Y(lead[0][1]), x2: lead[1][0], y2: Y(lead[1][1]) }));
    const ring = markOutline(m.shape, c, w, h);
    const pts = ring || markOutline('box', c, w, h);
    g.append(S('path', { class: ring ? 'ev-vm-box' : 'ev-vm-none', d: 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L') + 'Z' }));
    const tx = S('text', { x: c[0], y: Y(c[1] - 0.36 * paper.mm * k), 'font-size': paper.mm * k, 'font-weight': '700', 'text-anchor': 'middle' });
    tx.textContent = m.text; g.append(tx);
    return g;
  }
  function likePlan() {
    if (!T.example) return null;
    const ex = T.marks.find((m) => m.id === T.example);
    if (!ex) { T.example = null; return null; }
    let plan = markLike({ seen: T.seen, marks: T.marks, ctx: context(), example: ex, parts: T.like, scope: T.like.scope, replace: T.like.replace, ratio: T.ratio, key: R().key });
    if (T.over && plan.specs.length === T.over.length) {
      plan = { ...plan, specs: T.over, items: plan.items.map((it, i) => ({ ...it, offset: T.over[i].offset })), bad: new Set() };
    }
    return plan;
  }
  function draw({ g, Y }) {
    if (!read()) return;
    for (const m of T.placed) g.append(markNode(m, Y, 'ev-vm', m.id));
    if (R().tool === 'vlike') {
      const plan = likePlan();
      if (!plan) return;
      const by = new Map(T.seen.map((e) => [e.guid, e]));
      for (const s of plan.specs) {
        const e = by.get(s.el), text = textOf(s, e, context());
        g.append(markNode({ ...s, x: e.x + s.offset[0], y: e.y + s.offset[1], to: [e.x, e.y], text }, Y, 'ev-vm ev-vm-new' + (plan.bad.has(s.el) ? ' ev-vm-clash' : '')));
      }
    }
    if (!T.drag) fill();   // the row must not appear (and move the drawing) under a drag
  }

  // ------------------------------------------------------------------------------------------------ actions
  const commit = (op, label) => K.commit(op, label);
  function elementAt(p) {
    const tol = 100;
    const inside = (e) => Math.abs(p[0] - e.x) <= e.w / 2 + tol && Math.abs(p[1] - e.y) <= e.h / 2 + tol;
    const I = R().items, seen = new Map(T.seen.map((e) => [e.guid, e]));
    const box = (list) => list.find((x) => seen.has(x.guid) && p[0] >= x.x0 && p[0] <= x.x1 && p[1] >= x.y0 && p[1] <= x.y1);
    const o = box(I.openings);
    if (o) return seen.get(o.guid);
    const s = T.seen.filter((e) => SERVICE_OF.includes(e.of) && inside(e)).sort((x, y) => Math.hypot(p[0] - x.x, p[1] - x.y) - Math.hypot(p[0] - y.x, p[1] - y.y))[0];
    if (s) return s;
    const w = box(I.walls);
    return w ? seen.get(w.guid) : null;
  }
  function markOne(p) {
    const e = elementAt(p);
    if (!e) { say(a('mark.pick')); return; }
    if (T.marks.some((m) => m.el === e.guid)) { say(a('mark.already')); return; }
    const spec = { view: R().key, of: e.of, el: e.guid, shape: T.shape === 'auto' ? defaultShape(e.of) : T.shape, src: srcFor(e.of, markSrcOf(T.src)), leader: T.leader, offset: [0, 0] };
    const text = textOf(spec, e, context());
    if (!text) { say(t('evmark.notext')); return; }
    spec.offset = defaultViewOffset(e, sizeOf(text, spec.shape, T.ratio));
    commit(saveViewMarks([spec]), t('evmark.undo.one'));
  }
  // ------------------------------------------------------------------------------------------------ MW.601: stair steps
  /** The step whose tread or riser is under p: the nearest middle of those whose box holds it. */
  function stepAt(p) {
    const tol = 60, mid = (e) => Math.hypot(p[0] - (e.box[0] + e.box[2]) / 2, p[1] - (e.box[1] + e.box[3]) / 2);
    return T.seen.filter((e) => e.of === 'step' && p[0] >= e.box[0] - tol && p[0] <= e.box[2] + tol && p[1] >= e.box[1] - tol && p[1] <= e.box[3] + tol)
      .sort((x, y) => mid(x) - mid(y))[0] || null;
  }
  function tagTread(p) {
    const e = stepAt(p);
    if (!e) { say(t('stairno.pick')); return; }
    const old = T.marks.find((m) => keyOfMarked(m) === keyOfMarked(e));   // a step has one mark: a plain number becomes the tag
    const spec = stepSpec(e, { key: R().key, going: T.tread.going, rise: T.tread.rise, leader: T.tread.going || T.tread.rise, shape: T.shape === 'auto' ? 'none' : T.shape, ratio: T.ratio });
    commit(saveViewMarks([old ? { ...spec, id: old.id } : spec]), t('stairno.undo.tag'));
  }
  function numberStair(p) {
    const e = stepAt(p);
    if (!e) { say(t('stairno.picks')); return; }
    const P = numberPlan({ marks: T.marks, seen: T.seen, key: R().key, stair: e.guid, choice: T.every, ratio: T.ratio });
    if (!P.specs.length && !P.remove.length) { say(t('stairno.nothing')); return; }
    if (commit(applyViewMarks(P.specs, P.remove), t('stairno.undo.number'))) { const done = t('stairno.done', { n: P.n }); say(done); A().host.status(done); }
  }
  function likeApply() {
    const plan = likePlan();
    if (!plan || !plan.specs.length) { say(plan ? a('like.nothing') : a('like.none')); return; }
    const n = plan.specs.length;
    T.over = null;
    if (commit(saveViewMarks(plan.specs), a('like.undo', { n }))) { K.setTool('select'); A().host.status(t('evmark.done', { n })); }
  }
  function likeNudge() {
    const plan = likePlan();
    if (!plan) return;
    const r = nudgeLike(plan);
    T.over = r.specs; K.draw();
    say(a('like.nudged', { moved: r.moved, stuck: r.stuck }));
  }
  const allKinds = () => VIEW_MARK_OF.filter((k) => T.kinds[k]);
  const allPlan = () => markAll({ seen: T.seen, marks: T.marks, ctx: context(), key: R().key, kinds: allKinds(), shape: T.shape, wallSrc: T.wallSrc, leader: T.leader, ratio: T.ratio, taken: ownTags(allKinds()) });
  const words = (P) => VIEW_MARK_OF.filter((k) => P.counts[k] > 0).map((k) => a('all.n.' + k, { n: P.counts[k] })).join(', ') + (P.skipped ? ' ' + a('all.skipped', { n: P.skipped, len: K.L(600) }) : '') + (P.noKeynote ? ' ' + a('all.nokey', { n: P.noKeynote }) : '');
  function allApply() {
    const P = allPlan();
    if (!P.specs.length) { say(allKinds().length ? a('all.nothing') : a('all.none.ticked')); return; }
    const done = a('all.done2', { n: P.specs.length, text: words(P) });
    if (commit(saveViewMarks(P.specs), a('all.undo', { n: P.specs.length }))) { say(done); A().host.status(done); }
  }
  const change = (m, ch) => { commit(saveViewMarks([{ ...m, ...ch }]), t('evmark.undo.change')); };

  // ------------------------------------------------------------------------------------------------ the options row
  const select = (choices, value, on, attr) => { const s = el('select', { className: 'bc-mb-select field-cc', [attr]: '' }, ...choices.map(([v, text]) => el('option', { value: v, selected: v === value }, text))); s.addEventListener('change', () => on(s.value)); return s; };
  const check = (value, label, on, attr) => { const c = el('input', { type: 'checkbox', checked: !!value, [attr]: '' }); c.addEventListener('change', () => on(c.checked)); return el('label', {}, c, ' ' + label); };
  const field = (label, input) => el('label', {}, label, ' ', input);
  const button = (label, attr, on, cls = 'btn-line') => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: on }, label);
  const shapes = (auto) => [...(auto ? [['auto', a('mark.shape.auto')]] : []), ...MARK_SHAPES.map((v) => [v, a('mark.shape.' + v)])];
  const srcChoices = (of) => (SERVICE_OF.includes(of) ? SERVICE_SRC[of] : ['mark', 'type', ...(of === 'wall' ? ['core', 'layers'] : []), 'keynote']).map((v) => [v, a('mark.src.' + v)]);
  /** The row under the bar: built when the tool or the picked mark changes (a field keeps its focus otherwise), its count each time. */
  function fill() {
    if (!T.row) return;
    const tool = R().tool, m = tool === 'select' ? picked() : null;
    const sig = [tool, m ? JSON.stringify([m.id, m.shape, m.src, m.leader, m.going, m.rise]) : '', T.example || ''].join('|');
    if (sig !== T.shownFor) {
      T.shownFor = sig;
      const kids = [];
      T.info = el('span', { 'data-evm-info': '', 'aria-live': 'polite' });
      if (tool === 'vmark') {
        kids.push(field(a('mark.prop.shape'), select(shapes(true), T.shape, (v) => { T.shape = v; }, 'data-evm-shape')),
          field(a('mark.prop.src'), select([['mark', a('mark.src.mark')], ['type', a('mark.src.type')], ['core', a('mark.src.core')], ['layers', a('mark.src.layers')], ['keynote', a('mark.src.keynote')]], T.src, (v) => { T.src = v; }, 'data-evm-src')),
          check(T.leader, a('mark.prop.leader'), (v) => { T.leader = v; }, 'data-evm-leader'));
      } else if (tool === 'vlike') {
        const redo = (k, v) => { T.like[k] = v; T.over = null; K.draw(); };
        kids.push(...[['place', 'like.part.place'], ['leader', 'like.part.leader'], ['shape', 'like.part.shape'], ['text', 'like.part.text']].map(([k, key]) => check(T.like[k], a(key), (v) => redo(k, v), 'data-evm-like-' + k)),
          field(a('like.scope'), select([['view', a('like.scope.view')], ['type', a('like.scope.type')]], T.like.scope, (v) => redo('scope', v), 'data-evm-scope')),
          check(T.like.replace, a('like.replace'), (v) => redo('replace', v), 'data-evm-replace'),
          button(a('like.nudge'), 'data-evm-nudge', likeNudge), button(a('like.ok'), 'data-evm-like-ok', likeApply, 'btn-plot'), T.info);
      } else if (tool === 'vall') {
        kids.push(...VIEW_MARK_OF.map((k) => check(T.kinds[k], a('all.' + KEYS[k]), (v) => { T.kinds[k] = v; K.draw(); }, 'data-evm-all-' + k)),
          field(a('all.wallsrc'), select([['mark', a('mark.src.mark')], ['type', a('mark.src.type')], ['core', a('mark.src.core')], ['layers', a('mark.src.layers')], ['keynote', a('mark.src.keynote')]], T.wallSrc, (v) => { T.wallSrc = v; K.draw(); }, 'data-evm-wallsrc')),
          field(a('mark.prop.shape'), select(shapes(true), T.shape, (v) => { T.shape = v; K.draw(); }, 'data-evm-shape')),
          check(T.leader, a('mark.prop.leader'), (v) => { T.leader = v; }, 'data-evm-leader'),
          button(a('all.ok'), 'data-evm-all-ok', allApply, 'btn-plot'), T.info);
      } else if (tool === 'vtread') {
        kids.push(check(T.tread.going, t('stairno.going'), (v) => { T.tread.going = v; }, 'data-evm-going'), check(T.tread.rise, t('stairno.rise'), (v) => { T.tread.rise = v; }, 'data-evm-rise'));
      } else if (tool === 'vrisers') {
        kids.push(field(t('stairno.every'), select(STEP_CHOICES.map((v) => [v, t('stairno.every.' + v)]), T.every, (v) => { T.every = v; }, 'data-evm-every')));
      } else if (m && m.of === 'step') {   // MW.601
        kids.push(check(m.going, t('stairno.going'), (v) => change(m, { going: v }), 'data-evm-going'), check(m.rise, t('stairno.rise'), (v) => change(m, { rise: v }), 'data-evm-rise'),
          field(a('mark.prop.shape'), select(shapes(false), m.shape, (v) => change(m, { shape: v }), 'data-evm-shape')),
          check(m.leader, a('mark.prop.leader'), (v) => change(m, { leader: v }), 'data-evm-leader'));
      } else if (m) {
        kids.push(field(a('mark.prop.shape'), select(shapes(false), m.shape, (v) => change(m, { shape: v }), 'data-evm-shape')),
          field(a('mark.prop.src'), select(srcChoices(m.of), srcFor(m.of, m.src), (v) => change(m, { src: v }), 'data-evm-src')),
          check(m.leader, a('mark.prop.leader'), (v) => change(m, { leader: v }), 'data-evm-leader'),
          button(a('mark.like'), 'data-evm-like', () => { T.example = m.id; T.over = null; K.setTool('vlike'); K.draw(); }));
      }
      // an elevation's sheets tag its doors and windows by themselves: a mark placed here takes that tag's place
      if ((tool === 'vmark' || tool === 'vall') && R().key.startsWith('elevation:')) kids.push(el('span', { className: 'bc-muted', 'data-evm-note': '' }, t('evmark.replaces')));
      T.row.replaceChildren(...kids);
      T.row.hidden = !kids.length;
    }
    if (tool === 'vall' && T.info) { const P = allPlan(); T.info.textContent = !allKinds().length ? a('all.none.ticked') : P.specs.length ? a('all.info2', { text: words(P) }) : a('all.nothing'); }
    if (tool === 'vlike' && T.info) { const P = likePlan(); T.info.textContent = P ? a('like.info', { n: P.specs.filter((s) => !s.id).length, m: P.specs.filter((s) => s.id).length, k: P.bad.size, left: P.left }) : a('like.none'); }
  }

  // ------------------------------------------------------------------------------------------------ the pointer
  const CSS_ID = (s) => String(s).replace(/["\\]/g, '');
  function down(p, e) {
    if (!ok()) return false;
    const tool = R().tool, id = e.target.closest?.('[data-ev-vmark]')?.dataset.evVmark;
    if (tool === 'select') {
      if (!id || e.button !== 0) return false;
      R().sel = { vmark: id };
      T.drag = { id, from: p, at: p };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      K.draw();
      return true;
    }
    if (!MINE.has(tool)) return false;
    if (e.button !== 0) return true;
    if (tool === 'vmark') markOne(p);
    else if (tool === 'vtread') tagTread(p);
    else if (tool === 'vrisers') numberStair(p);
    else if (tool === 'vlike') {
      if (!id || T.marks.find((m) => m.id === id)?.of === 'step') { say(a('like.pickmark')); return true; }
      T.example = id; T.over = null;
      K.draw(); say(a('like.picked', { text: T.placed.find((m) => m.id === id)?.text || '' }));
    }
    return true;
  }
  function move(p) {
    if (!T.drag) return false;
    T.drag.at = p;
    const g = R().dlg.querySelector('[data-ev-vmark="' + CSS_ID(T.drag.id) + '"]');
    g?.setAttribute('transform', 'translate(' + (p[0] - T.drag.from[0]) + ' ' + -(p[1] - T.drag.from[1]) + ')');
    return true;
  }
  function up() {
    if (!T.drag) return false;
    const d = T.drag; T.drag = null;
    const dx = Math.round((d.at[0] - d.from[0]) / 10) * 10, dy = Math.round((d.at[1] - d.from[1]) / 10) * 10;
    const m = T.marks.find((x) => x.id === d.id);
    if (m && (dx || dy)) change(m, { offset: [m.offset[0] + dx, m.offset[1] + dy] });
    else K.draw();
    return true;
  }
  function remove() {
    const id = R().sel?.vmark;
    if (!id) return false;
    R().sel = null;
    commit(removeViewMarks([id]), t('evmark.undo.remove'));
    return true;
  }

  K = EV.plug({
    annotation: true,   // MW.77: marks stay with Annotations only
    buttons({ setTool, icon }) {
      if (!isEditView(R().key)) return [];
      const label = { vmark: t('evmark.tool.mark'), vlike: a('mark.like'), vall: a('tool.tagall'), vtread: t('stairno.tool.tread'), vrisers: t('stairno.tool.number') };
      return TOOLS.map(([k, ic]) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': k, 'aria-pressed': 'false', onClick: () => setTool(k) }, icon(ic), ' ' + label[k]));
    },
    panel() {
      T.row = null; T.shownFor = ''; T.drag = null; T.over = null; T.example = null;
      if (!isEditView(R().key)) return null;
      T.row = el('div', { className: 'bc-ev-bar bc-evm', 'data-evm-row': '', role: 'group', 'aria-label': t('evmark.row'), hidden: true });
      return T.row;
    },
    toolChanged(name) {
      if (name === 'vlike') { const m = picked(); if (m) T.example = m.id; }
      T.over = null;
      if (T.row) queueMicrotask(() => { if (R().dlg) K.draw(); });
    },
    hint: (tool) => (tool === 'vtread' || tool === 'vrisers' ? t('stairno.hint.' + tool) : MINE.has(tool) ? t('evmark.hint.' + tool) : null),
    draw, down, move, up, remove,
    escape() { return false; },
  });
  window.bimcraftElevMarks = {
    marks: () => T.placed.map((m) => ({ id: m.id, of: m.of, el: m.el, ...(m.of === 'step' ? { step: m.step, gone: !!m.gone } : {}), x: m.x, y: m.y, to: m.to, offset: m.offset, shape: m.shape, leader: m.leader, text: m.text, box: boxOfMark(m) })),
    seen: () => T.seen.map((e) => ({ guid: e.guid, of: e.of, x: e.x, y: e.y, ...(e.of === 'step' ? { step: e.step, box: e.box } : {}) })),
    plan: () => { const P = R().tool === 'vlike' ? likePlan() : null; return P && { n: P.specs.length, bad: P.bad.size }; },
  };
  return true;
}
