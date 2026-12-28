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
import { markContext, readViewMarks, saveViewMarks, removeViewMarks, seenElements, placeMarks, markAll, markLike, nudgeLike, moveViewMarks, textOf, sizeOf, ratioOf, defaultViewOffset, boxOfMark, numberPlan, stepSpec, applyViewMarks, keyOfMarked, VIEW_MARK_OF } from './elev-marks.js';
import { alignTags, distributeTags, straighten, catchLeader } from './tag-arrange.js';   // MW.1706
import { nudgeRun, planStep, BURST_MS, ARROWS } from './nudge.js';
import { openRclickMenu } from './rclick-menu.js';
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
.bc-evm select { background: #fff; color: #111; }
.bc-ev-stage .ev-vm-guide { stroke: var(--action); stroke-dasharray: 5 4; stroke-width: 1; vector-effect: non-scaling-stroke; opacity: .7; pointer-events: none; }`;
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
  const pickedIds = () => R().sel?.vmarks || (R().sel?.vmark ? [R().sel.vmark] : []);   // MW.1706: several, with Ctrl or Shift
  const picked = () => (pickedIds().length === 1 ? T.marks.find((m) => m.id === R().sel.vmark) || null : null);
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
    const g = S('g', { class: cls, ...(id ? { 'data-ev-vmark': id, 'data-ev-vmark-of': m.of, 'data-ev-vmark-el': m.el, ...(m.of === 'step' ? { 'data-ev-vmark-step': m.step } : {}), 'aria-selected': pickedIds().includes(id) ? 'true' : 'false' } : {}) });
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

  // ------------------------------------------------------------------------------------------------ MW.1706: several marks at once
  const ap = { side: 'left', axis: 'h', mode: 'gaps' };
  let burst = null, bursts = 0;
  const pickedPlaced = () => pickedIds().map((id) => T.placed.find((m) => m.id === id)).filter(Boolean);
  const itemsOf = (list) => list.map((m) => { const [x0, y0, x1, y1] = boxOfMark(m); return { key: m.id, box: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }; });
  /** The drawn leader of a placed mark: { from, tip }, or null. */
  const leadOf = (m, by = [0, 0]) => { const c = [m.x + by[0], m.y + by[1]]; return m.leader && m.to && leaderLine(c, m.to, m.size.w, m.size.h) ? { from: c, tip: m.to } : null; };
  const countWords = (n) => A().t('annos.arr.count', { n });
  function moveMarks(moves, label) {
    const list = [...moves].filter(([, d]) => Math.hypot(d[0], d[1]) > 0.4).map(([id, by]) => ({ id, by }));
    if (list.length) commit(moveViewMarks(list), label || countWords(list.length));
  }
  function arrange(kind) {
    read();
    const items = itemsOf(pickedPlaced()), need = kind === 'distribute' ? 3 : 2;
    if (items.length < need) { A().host.status(A().t(kind === 'distribute' ? 'model.move.pick3' : 'model.move.pick2'), true); return; }
    const moves = kind === 'distribute' ? distributeTags(items, { axis: ap.axis, mode: ap.mode }) : alignTags(items, { side: ap.side });
    if (!moves.size) { A().host.status(A().t(kind === 'distribute' ? 'model.move.even' : 'model.move.aligned')); return; }
    moveMarks(moves);
  }
  function straightenMarks() {
    read();
    const list = pickedPlaced(), moves = new Map();
    if (!list.length) { A().host.status(a('arr.pick'), true); return; }
    let done = 0, none = 0;
    for (const m of list) {
      const L = leadOf(m), s = L && straighten(L.from, L.tip);
      if (!s) { none++; continue; }
      done++; moves.set(m.id, s.d);
    }
    moveMarks(moves);
    A().host.status([a('arr.straightened', { n: done }), none ? a('arr.noleader', { n: none }) : ''].filter(Boolean).join(', '));
  }
  function nudgeMarks(key, times) {
    const ids = pickedIds();
    const d = planStep(key, 0, T.ratio * times);
    const now = performance.now(), sig = ids.slice().sort().join(' ');
    if (!burst || burst.sig !== sig || now - burst.at > BURST_MS) burst = { key: 'vmnudge:' + (++bursts) + ':' + Date.now(), sig, done: [0, 0] };
    burst.at = now;
    A().commit(nudgeRun(burst, d, (by) => moveViewMarks(ids.map((id) => ({ id, by })))), { label: countWords(ids.length), verb: A().t('model.verb.moved'), coalesce: burst.key, coalesceMs: Number.MAX_SAFE_INTEGER });
  }
  window.addEventListener('keydown', (e) => {
    if (!ARROWS[e.key] || !ok() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || R().tool !== 'select' || !pickedIds().length) return;
    if (!R().dlg.contains(e.target) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault();
    nudgeMarks(e.key, e.shiftKey ? 10 : 1);
  }, true);
  // the model bar's Align and Distribute, and Straighten leaders, act on the marks picked in the view that is open
  window.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-mtool="align"], [data-mtool="distribute"], [data-mod-apply], [data-tag-straighten]');
    if (!b || !ok() || !pickedIds().length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const root = A().root;
    if (b.hasAttribute('data-tag-straighten')) { straightenMarks(); return; }
    if (b.dataset.modApply) {
      ap.side = root.querySelector('[data-mod-side]')?.value || ap.side; ap.axis = root.querySelector('[data-mod-axis]')?.value || ap.axis;
      arrange(b.dataset.modApply); return;
    }
    R().dlg.querySelector(b.dataset.mtool === 'align' ? '[data-evm-align-side]' : '[data-evm-dist-axis]')?.focus();
    b.closest('details')?.removeAttribute('open');
  }, true);
  const arrangeControls = () => [
    select(['left', 'center', 'right', 'top', 'middle', 'bottom'].map((v) => [v, t('model.align.' + v)]), ap.side, (v) => { ap.side = v; }, 'data-evm-align-side'),
    button(t('model.align.apply'), 'data-evm-align', () => arrange('align')),
    select([['h', t('model.dist.h')], ['v', t('model.dist.v')]], ap.axis, (v) => { ap.axis = v; }, 'data-evm-dist-axis'),
    button(t('model.dist.apply'), 'data-evm-dist', () => arrange('distribute')),
  ];
  function rmenu(p, e) {
    const id = e.target.closest?.('[data-ev-vmark]')?.dataset.evVmark;
    if (!id || R().tool !== 'select') return false;
    if (!pickedIds().includes(id)) { R().sel = { vmark: id, vmarks: [id] }; K.draw(); }
    const run = { 'modify.align': () => R().dlg.querySelector('[data-evm-align-side]')?.focus(), 'modify.distribute': () => arrange('distribute'), 'annot.leader.straighten': straightenMarks };
    openRclickMenu({ x: e.clientX, y: e.clientY, ids: Object.keys(run), label: t('rclick.aria.object'), kind: 'object', run: (cmd) => run[cmd]?.() });
    return true;
  }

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
    const tool = R().tool, m = tool === 'select' ? picked() : null, many = tool === 'select' && pickedIds().length > 1;
    const sig = [tool, m ? JSON.stringify([m.id, m.shape, m.src, m.leader, m.going, m.rise]) : many ? 'many' : '', T.example || ''].join('|');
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
      } else if (many) {   // MW.1706
        kids.push(...arrangeControls(), button(a('tool.straighten'), 'data-evm-straighten', straightenMarks));
      } else if (m && m.of === 'step') {   // MW.601
        kids.push(check(m.going, t('stairno.going'), (v) => change(m, { going: v }), 'data-evm-going'), check(m.rise, t('stairno.rise'), (v) => change(m, { rise: v }), 'data-evm-rise'),
          field(a('mark.prop.shape'), select(shapes(false), m.shape, (v) => change(m, { shape: v }), 'data-evm-shape')),
          check(m.leader, a('mark.prop.leader'), (v) => change(m, { leader: v }), 'data-evm-leader'));
      } else if (m) {
        kids.push(field(a('mark.prop.shape'), select(shapes(false), m.shape, (v) => change(m, { shape: v }), 'data-evm-shape')),
          field(a('mark.prop.src'), select(srcChoices(m.of), srcFor(m.of, m.src), (v) => change(m, { src: v }), 'data-evm-src')),
          check(m.leader, a('mark.prop.leader'), (v) => change(m, { leader: v }), 'data-evm-leader'),
          button(a('mark.like'), 'data-evm-like', () => { T.example = m.id; T.over = null; K.setTool('vlike'); K.draw(); }),
          button(a('tool.straighten'), 'data-evm-straighten', straightenMarks));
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
      let ids = pickedIds().slice();
      if (e.ctrlKey || e.metaKey || e.shiftKey) {   // MW.1706: add or take away
        ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
        R().sel = ids.length ? { vmark: ids.at(-1), vmarks: ids } : null;
      } else {
        if (!ids.includes(id)) ids = [id];
        R().sel = { vmark: id, vmarks: ids };
        T.drag = { id, ids, from: p, at: p, by: [0, 0], caught: false };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      e.currentTarget.closest?.('.bc-ev-stage')?.focus({ preventScroll: true });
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
  function move(p, e) {
    if (!T.drag) return false;
    const d = T.drag, svg = R().dlg.querySelector('[data-ev-svg]');
    d.at = p;
    let by = [p[0] - d.from[0], p[1] - d.from[1]];
    d.caught = false;
    svg.querySelector('.ev-vm-guide')?.remove();
    const m = T.placed.find((x) => x.id === d.id), L = !e?.altKey && m && leadOf(m);
    const ctm = (svg.querySelector('[data-ev-world]') || svg).getScreenCTM();
    if (L && ctm) {
      const c = catchLeader(L.from, L.tip, by, 0, Math.min(6 / (Math.hypot(ctm.a, ctm.b) || 1), 0.1 * Math.hypot(L.tip[0] - L.from[0] - by[0], L.tip[1] - L.from[1] - by[1])));   // a few px, never more than about 6 degrees
      if (c) { by = c.by; d.caught = true; }
    }
    d.by = by;
    for (const id of d.ids) svg.querySelector('[data-ev-vmark="' + CSS_ID(id) + '"]')?.setAttribute('transform', 'translate(' + by[0] + ' ' + -by[1] + ')');
    if (d.caught) {   // a faint guide along the line the leader caught; the drawing is y up, the SVG y down
      const g = svg.querySelector('[data-ev-vmark="' + CSS_ID(d.id) + '"]'), Y = (v) => -v, from = [L.from[0] + by[0], L.from[1] + by[1]], k = 1.6;
      g?.parentNode.append(K.S('line', { class: 'ev-vm-guide', x1: L.tip[0] + (from[0] - L.tip[0]) * k, y1: Y(L.tip[1] + (from[1] - L.tip[1]) * k), x2: from[0] + (L.tip[0] - from[0]) * k, y2: Y(from[1] + (L.tip[1] - from[1]) * k) }));
    }
    return true;
  }
  function up() {
    if (!T.drag) return false;
    const d = T.drag; T.drag = null;
    const by = d.caught ? d.by : [Math.round(d.by[0] / 10) * 10, Math.round(d.by[1] / 10) * 10];
    if (by[0] || by[1]) moveMarks(d.ids.map((id) => [id, by]), t('evmark.undo.change'));
    else { R().sel = { vmark: d.id, vmarks: [d.id] }; K.draw(); }   // a plain click on one of several: that one alone
    return true;
  }
  function remove() {
    const ids = pickedIds();
    if (!ids.length) return false;
    R().sel = null;
    commit(removeViewMarks(ids), t('evmark.undo.remove'));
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
    draw, down, move, up, remove, context: rmenu,
    escape() { return false; },
  });
  window.bimcraftElevMarks = {
    marks: () => T.placed.map((m) => ({ id: m.id, of: m.of, el: m.el, ...(m.of === 'step' ? { step: m.step, gone: !!m.gone } : {}), x: m.x, y: m.y, to: m.to, offset: m.offset, shape: m.shape, leader: m.leader, text: m.text, box: boxOfMark(m) })),
    seen: () => T.seen.map((e) => ({ guid: e.guid, of: e.of, x: e.x, y: e.y, ...(e.of === 'step' ? { step: e.step, box: e.box } : {}) })),
    plan: () => { const P = R().tool === 'vlike' ? likePlan() : null; return P && { n: P.specs.length, bad: P.bad.size }; },
  };
  return true;
}
