/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view3d-marks-ui.js (MW.1398): Mark, Tag like this one and Tag all untagged in a saved 3D view. The marks are HTML labels over the
 * 3D view with one SVG layer for the leaders, placed again every time the view draws. The model is view3d-marks.js and elev-marks.js.
 * The bar [data-m3d-bar] shows while a saved 3D view is in front; a label is [data-m3d=<id>]. With the plan closed the Annotate
 * commands (and their buttons) come here. No hiding behind other elements, no marks on sheets, pictures or PDF.
 * Test hook: window.bimcraftMarks3d = { view(), marks(), seen(), tool() }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { markContext, readViewMarks, saveViewMarks, removeViewMarks, placeMarks, markAll, markLike, nudgeLike, textOf, sizeOf, key3d } from './elev-marks.js';
import { leaderLine, markOutline } from './elev-mark-items.js';
import { alignTags, distributeTags, straighten, catchLeader } from './tag-arrange.js';   // MW.1706: several marks at once
import { planStep, nudgeRun, BURST_MS, ARROWS } from './nudge.js';
import { mergeJournals } from './trust-agents.js';
import { MARK_OF, MARK_SHAPES, SERVICE_OF, SERVICE_SRC, srcFor, markSrcOf, defaultShape } from './plan-marks.js';
import { PX, CAP, elements3d, seenOnScreen } from './view3d-marks.js';

const CSS = `.bc-m3d-layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 2; }
.bc-m3d-layer > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; }
.bc-m3d-layer > svg line { stroke: var(--ink, #111); stroke-width: 1; }
.bc-m3d-layer > svg circle { fill: var(--ink, #111); }
.bc-m3d { position: absolute; left: 0; top: 0; pointer-events: auto; cursor: move; touch-action: none; user-select: none; color: var(--ink, #111); font: 700 12px/1 system-ui, sans-serif; white-space: nowrap; }
.bc-m3d svg { position: absolute; inset: 0; overflow: visible; }
.bc-m3d svg path { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 1; }
.bc-m3d svg path.none { stroke: transparent; fill: color-mix(in srgb, var(--sheet, #fff) 80%, transparent); }
.bc-m3d span { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
.bc-m3d[aria-selected="true"] svg path { stroke: var(--action, #2f6fd6); stroke-width: 2.5; }
.bc-m3d.new { pointer-events: none; opacity: .75; }
.bc-m3d.new svg path { stroke-dasharray: 4 3; stroke: var(--ink, #111); }
.bc-m3d.clash svg path { stroke: var(--danger, #c1121f); }
.bc-m3d-bar { position: absolute; left: .5rem; top: .5rem; right: 9rem; z-index: 3; display: flex; flex-wrap: wrap; gap: .35rem .6rem; align-items: center; pointer-events: none; font-size: .8125rem; }
.bc-m3d-bar > * { pointer-events: auto; }
.bc-m3d-bar label { display: inline-flex; gap: .3rem; align-items: center; margin: 0; background: var(--sheet, #fff); color: var(--ink, #111); padding: .1rem .35rem; }
.bc-m3d-bar select { background: #fff; color: #111; }
.bc-m3d-bar .name, .bc-m3d-bar .info { background: var(--sheet, #fff); color: var(--ink, #111); padding: .15rem .35rem; }`;
const NS = 'http://www.w3.org/2000/svg';
const CMD = { tagMark: 'mark', tagLike: 'like', tagAll: 'all' };
const KEYS = { door: 'doors', window: 'windows', wall: 'walls', duct: 'ducts', pipe: 'pipes', terminal: 'terminals', fixture: 'fixtures', equipment: 'equipment' };
const svg = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

export function mountView3dMarks(ctx) {
  const { ST, ui, root, status, t } = ctx;
  if (!document.getElementById('bc-m3d-css')) { const s = document.createElement('style'); s.id = 'bc-m3d-css'; s.textContent = CSS; document.head.append(s); }
  const a = (k, v) => t('annos.' + k, v);
  const T = {
    view: null, tool: null, sel: null, example: null, over: null, shape: 'auto', src: 'mark', leader: true, wallSrc: 'mark',
    kinds: { door: true, window: true, wall: true }, like: { place: true, leader: true, shape: true, text: true, scope: 'view', replace: false },
    data: null, marks: [], elements: [], keys: new Map(), boxes: new Map(), boxSig: '', placed: [], seen: [], nodes: new Map(), layer: null, lines: null, bar: null, sig: '', drag: null, capSaid: 0, viewer: null,
  };
  const editor = () => (ST.mode === 'ifc' ? ST.editor : null);
  const front = () => (editor() && ST.viewer ? ctx.viewsUi?.current?.() ?? null : null);
  const drawOn = () => root.querySelector('[data-model-toggle]')?.getAttribute('aria-pressed') === 'true';
  const picked = () => T.marks.find((m) => m.id === T.sel) || null;

  // ------------------------------------------------------------------------------------------------ what the view holds
  /** Read again: after a change of the model, or another view in front. */
  function read() {
    const ed = editor();
    T.marks = []; T.elements = []; T.keys = new Map(); T.boxSig = '';
    if (!ed || T.view === null) { T.data = null; return; }
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid);
      T.data = markContext(w);
      T.marks = readViewMarks(w, key3d(T.view));
      T.elements = elements3d(T.data);
    } catch (e) { console.error(e); T.data = null; return; }
    const keyOf = (guid) => ctx.keysOfGuids([guid])[0];
    if (T.elements.some((e) => keyOf(e.guid) === undefined)) ST.guidKeys = null;   // the index is older than an element
    for (const e of T.elements) { const k = keyOf(e.guid); if (k !== undefined) T.keys.set(e.guid, k); }
  }
  function bounds() {
    const v = ST.viewer, sig = JSON.stringify([ctx.explodeUi?.get?.() ?? null, v.batches.length, v._meshes[0]?.uuid ?? '']);
    if (sig !== T.boxSig) { T.boxSig = sig; T.boxes = v.keyBoundsMap(new Set(T.keys.values())); }
    return T.boxes;
  }
  /** Where each element shown in the view stands on the screen now. Hidden, filtered out, cut away, behind the camera or off the view: not there. */
  function look() {
    const v = ST.viewer, r = v.canvas.getBoundingClientRect(), boxes = bounds();
    const storeyOff = (id) => [...v.layers.values()].some((L) => L.group.visible === false || L.storeyGroups.get(id)?.visible === false);
    const cut = (bb) => v.clip.length && !v.clipUnion && v.clip.some((p) => {
      for (let i = 0; i < 8; i++) if (p.normal.x * (i & 1 ? bb.max : bb.min)[0] + p.normal.y * (i & 2 ? bb.max : bb.min)[1] + p.normal.z * (i & 4 ? bb.max : bb.min)[2] + p.constant >= 0) return false;
      return true;
    });
    return seenOnScreen(T.elements, (e) => {
      const k = T.keys.get(e.guid), bb = boxes.get(k);
      if (!bb || v.vis.state(k) !== 1 || storeyOff(e.storey) || cut(bb)) return null;
      const p = v.project([(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2]);
      if (!p || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) return null;
      return [p.x - r.left, -(p.y - r.top)];
    });
  }

  // ------------------------------------------------------------------------------------------------ drawing
  function labelNode(m, id) {
    const n = el('div', { className: 'bc-m3d', ...(id ? { 'data-m3d': id, role: 'button', tabindex: '0' } : {}) });
    if (id) {
      n.addEventListener('pointerdown', (e) => down(e, id));
      n.addEventListener('pointermove', move);
      n.addEventListener('pointerup', up);
      n.addEventListener('pointercancel', () => { T.drag = null; place(); });
      n.addEventListener('wheel', (e) => { e.preventDefault(); ui.canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(id); } else if (ARROWS[e.key] && !T.tool && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); nudge(e.key, e.shiftKey ? 10 : 1); } });
    }
    return n;
  }
  function paint(n, m) {
    const sig = m.text + '|' + m.shape;
    if (n.dataset.sig !== sig) {
      n.dataset.sig = sig;
      const w = m.size.w, h = m.size.h, c = [w / 2, h / 2], ring = markOutline(m.shape, c, w, h);
      const g = svg('svg', { width: w, height: h, 'aria-hidden': 'true' });
      g.append(svg('path', { class: ring ? 'box' : 'none', d: 'M' + (ring || markOutline('box', c, w, h)).map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z' }));
      n.replaceChildren(g, el('span', {}, m.text));
      n.style.width = w + 'px'; n.style.height = h + 'px';
    }
  }
  function lead(m) {
    if (!(m.leader || Math.hypot(...m.offset) > 8)) return;
    const l = leaderLine([m.x, m.y], m.to, m.size.w, m.size.h);
    if (l) T.lines.append(svg('line', { x1: l[0][0], y1: -l[0][1], x2: l[1][0], y2: -l[1][1], 'data-m3d-leader': m.id || '' }), svg('circle', { cx: m.to[0], cy: -m.to[1], r: 2 }));
  }
  function likePlan() {
    const ex = T.marks.find((m) => m.id === T.example);
    if (!ex) { T.example = null; return null; }
    let plan = markLike({ seen: T.seen, marks: T.marks, ctx: T.data, example: ex, parts: T.like, scope: T.like.scope, replace: T.like.replace, ratio: PX, key: key3d(T.view) });
    if (T.over && plan.specs.length === T.over.length) plan = { ...plan, specs: T.over, items: plan.items.map((it, i) => ({ ...it, offset: T.over[i].offset })), bad: new Set() };
    return plan;
  }
  /** Every time the view draws: the labels and leaders where their elements are now. */
  function place() {
    if (!T.layer || T.view === null || !T.data) return;
    if (!ctx.viewsUi) { T.view = null; hide(); return; }   // the file was closed or another one opened
    const tb = root.querySelector('[data-toolbar]');   // the toolbar lies over the top of the 3D view: the bar goes under it
    const top = Math.max(8, tb?.offsetHeight ? Math.round(tb.getBoundingClientRect().bottom - ui.canvasWrap.getBoundingClientRect().top) + 8 : 8) + 'px';
    if (T.bar.style.top !== top) T.bar.style.top = top;
    T.seen = look();
    const all = placeMarks(T.marks, T.seen, T.data, PX);
    T.placed = all.slice(0, CAP);
    if (all.length > CAP && T.capSaid !== all.length) { T.capSaid = all.length; status(t('mark3d.cap', { n: CAP, m: all.length })); }
    T.lines.replaceChildren();
    const keep = new Set();
    for (const m of T.placed) {
      let n = T.nodes.get(m.id);
      if (!n) { n = labelNode(m, m.id); T.nodes.set(m.id, n); T.layer.append(n); }
      keep.add(m.id);
      const shown = T.drag?.ids.includes(m.id) ? { ...m, x: m.x + T.drag.dx, y: m.y + T.drag.dy, offset: [m.offset[0] + T.drag.dx, m.offset[1] + T.drag.dy] } : m;
      paint(n, shown);
      n.setAttribute('aria-selected', String(T.sel === m.id || pickedIds().includes(m.id) || T.example === m.id));
      n.style.transform = `translate(${Math.round(shown.x - m.size.w / 2)}px, ${Math.round(-shown.y - m.size.h / 2)}px)`;
      lead(shown);
    }
    for (const [id, n] of T.nodes) if (!keep.has(id)) { n.remove(); T.nodes.delete(id); }
    for (const n of T.layer.querySelectorAll('.bc-m3d.new')) n.remove();
    const plan = T.tool === 'like' ? likePlan() : null;
    if (plan) {
      const by = new Map(T.seen.map((e) => [e.guid, e]));
      for (const s of plan.specs.slice(0, CAP)) {
        const e = by.get(s.el), text = textOf(s, e, T.data), m = { ...s, id: '', x: e.x + s.offset[0], y: e.y + s.offset[1], to: [e.x, e.y], text, size: sizeOf(text, s.shape, PX) };
        const n = labelNode(m);
        n.classList.add('new'); if (plan.bad.has(s.el)) n.classList.add('clash');
        paint(n, m);
        n.style.transform = `translate(${Math.round(m.x - m.size.w / 2)}px, ${Math.round(-m.y - m.size.h / 2)}px)`;
        T.layer.append(n); lead(m);
      }
    }
    info();
  }

  // ------------------------------------------------------------------------------------------------ changes
  function commit(op, label) {
    const ed = editor();
    if (!ed) return false;
    try { ed.modelChange(op, { label, verb: '', keepLock: true }); } catch (e) { status(e.key ? t(e.key) : String(e.message || e), true); return false; }
    ctx.renderChanges();   // says bimcraft-changes: read and drawn again there
    return true;
  }
  const change = (m, ch) => commit(saveViewMarks([{ ...m, ...ch }]), t('evmark.undo.change'));
  function remove() {
    const id = T.sel;
    if (!id) return false;
    select(null);
    return commit(removeViewMarks([id]), t('evmark.undo.remove'));
  }
  function markOne(key) {
    const guid = [...T.keys].find(([, k]) => k === key)?.[0], e = T.seen.find((x) => x.guid === guid);
    if (!e) { status(a('mark.pick')); return; }
    if (T.marks.some((m) => m.el === e.guid)) { status(a('mark.already')); return; }
    const spec = { view: key3d(T.view), of: e.of, el: e.guid, shape: T.shape === 'auto' ? defaultShape(e.of) : T.shape, src: srcFor(e.of, markSrcOf(T.src)), leader: T.leader, offset: [0, 0] };
    if (!textOf(spec, e, T.data)) { status(t('evmark.notext')); return; }
    commit(saveViewMarks([spec]), t('evmark.undo.one'));
  }
  function likeApply() {
    const plan = T.data && likePlan();
    if (!plan || !plan.specs.length) { status(plan ? a('like.nothing') : a('like.none')); return; }
    const n = plan.specs.length;
    if (commit(saveViewMarks(plan.specs), a('like.undo', { n }))) { arm(null); status(t('evmark.done', { n })); }
  }
  function likeNudge() {
    const plan = likePlan();
    if (!plan) return;
    const r = nudgeLike(plan);
    T.over = r.specs; place();
    status(a('like.nudged', { moved: r.moved, stuck: r.stuck }));
  }
  const allKinds = () => MARK_OF.filter((k) => T.kinds[k]);
  const allPlan = () => markAll({ seen: T.seen, marks: T.marks, ctx: T.data, key: key3d(T.view), kinds: allKinds(), shape: T.shape, wallSrc: T.wallSrc, leader: T.leader, ratio: PX });
  const words = (P) => MARK_OF.filter((k) => P.counts[k] > 0).map((k) => a('all.n.' + k, { n: P.counts[k] })).join(', ') + (P.noKeynote ? ' ' + a('all.nokey', { n: P.noKeynote }) : '');
  function allApply() {
    const P = T.data && allPlan();
    if (!P?.specs.length) { status(allKinds().length ? a('all.nothing') : a('all.none.ticked')); return; }
    const done = a('all.done2', { n: P.specs.length, text: words(P) });
    if (commit(saveViewMarks(P.specs), a('all.undo', { n: P.specs.length }))) { arm(null); status(done); }
  }

  // ------------------------------------------------------------------------------------------------ several marks (MW.1706)
  const ap = { side: 'left', axis: 'h' };
  let burst = null, bursts = 0;
  const pickedIds = () => (T.sel ? (T.many?.includes(T.sel) ? T.many : [T.sel]) : []);
  const chosen = () => pickedIds().map((id) => T.placed.find((m) => m.id === id)).filter(Boolean);
  const boxesOf = (list) => list.map((m) => { const w = m.size.w / 2, h = m.size.h / 2; return { key: m.id, box: [[m.x - w, m.y - h], [m.x + w, m.y - h], [m.x + w, m.y + h], [m.x - w, m.y + h]] }; });
  const shifted = (moves) => [...moves].map(([id, d]) => { const m = T.marks.find((x) => x.id === id); return m && { ...m, offset: [m.offset[0] + d[0], m.offset[1] + d[1]] }; }).filter(Boolean);
  const moveMarks = (moves) => commit(saveViewMarks(shifted(moves)), t('evmark.undo.change'));   // one step
  function arrange(kind) {
    const items = boxesOf(chosen()), need = kind === 'distribute' ? 3 : 2;
    if (items.length < need) { status(t(kind === 'distribute' ? 'model.move.pick3' : 'model.move.pick2'), true); return; }
    const moves = kind === 'distribute' ? distributeTags(items, { axis: ap.axis, mode: 'gaps' }) : alignTags(items, { side: ap.side });
    if (!moves.size) { status(t(kind === 'distribute' ? 'model.move.even' : 'model.move.aligned')); return; }
    moveMarks(moves);
  }
  function straightenMarks() {
    const moves = new Map();
    let done = 0, none = 0;
    for (const m of chosen()) {
      const s = m.leader && m.to ? straighten([m.x, m.y], m.to, 0) : null;
      if (!s) { none++; continue; }
      done++;
      if (Math.hypot(s.d[0], s.d[1]) > 0.01) moves.set(m.id, s.d);
    }
    if (moves.size) moveMarks(moves);
    status([a('arr.straightened', { n: done }), none ? a('arr.noleader', { n: none }) : ''].filter(Boolean).join(', '));
  }
  /** One paper millimeter (Shift: ten); presses in quick succession are one undo step. */
  function nudge(key, times) {
    const ids = pickedIds().slice(), d = planStep(key, 0, PX * times), ed = editor();
    if (!ids.length || !d || !ed) return;
    const now = performance.now(), sig = ids.slice().sort().join(' ');
    if (!burst || burst.sig !== sig || now - burst.at > BURST_MS) burst = { key: 'm3dnudge:' + (++bursts) + ':' + Date.now(), sig, done: [0, 0] };
    burst.at = now;
    const op = nudgeRun(burst, d, (by) => (e) => saveViewMarks(shifted(new Map(ids.map((id) => [id, by]))))(e));
    try { ed.modelChange(op, { label: t('evmark.undo.change'), verb: '', keepLock: true, coalesce: { key: burst.key, merge: mergeJournals, ms: Number.MAX_SAFE_INTEGER } }); } catch (e) { status(String(e.message || e), true); return; }
    ctx.renderChanges();
    T.nodes.get(T.sel)?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------------------------------------ the pointer
  function down(e, id) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    if (!T.tool && (e.ctrlKey || e.metaKey || e.shiftKey)) {   // MW.1706: add or take away
      const ids = pickedIds(), next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      select(next.at(-1) ?? null, next);
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const ids = !T.tool && pickedIds().includes(id) ? pickedIds() : [id];
    T.drag = { id, ids, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
  }
  function move(e) {
    const d = T.drag;
    if (!d) return;
    const dx = e.clientX - d.x, dy = d.y - e.clientY;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true; d.dx = Math.round(dx); d.dy = Math.round(dy); d.caught = false;
    const m = !e.altKey && T.placed.find((x) => x.id === d.id);
    if (m && m.leader && m.to) {   // a few px, never more than about 6 degrees
      const c = catchLeader([m.x, m.y], m.to, [dx, dy], 0, Math.min(6, 0.1 * Math.hypot(m.to[0] - m.x - dx, m.to[1] - m.y - dy)));
      if (c) { d.dx = c.by[0]; d.dy = c.by[1]; d.caught = true; }
    }
    place();
  }
  function up() {
    const d = T.drag; T.drag = null;
    if (!d) return;
    const m = T.marks.find((x) => x.id === d.id);
    if (d.moved && m) { moveMarks(new Map(d.ids.map((id) => [id, [d.dx, d.dy]]))); select(d.id, d.ids); } else click(d.id);
  }
  function click(id) {
    if (T.tool === 'like') {
      T.example = id; T.over = null; fill(); place();
      status(a('like.picked', { text: T.placed.find((m) => m.id === id)?.text || '' }));
    } else select(id);
  }
  /** A label picked: its shape, words and leader in Properties (the model's own pick is let go). */
  function select(id, ids = id ? [id] : []) {
    const had = T.sel;
    T.sel = id; T.many = ids;
    if (id) {
      if (ST.viewer.selection.size) ST.viewer.select(null);
      T.nodes.get(id)?.focus({ preventScroll: true });
      props();
    } else if (had) ctx.clearProps();
    fill(); place();
  }
  function props() {
    const m = picked(), box = root.querySelector('[data-props]');
    if (!m || !box || pickedIds().length > 1) return;
    ctx.showTab?.('props');
    const row = (label, input) => el('label', { className: 'fa-field' }, el('span', {}, label), input);
    box.replaceChildren(el('div', { 'data-m3d-props': '' },
      el('h3', { className: 'bc-h' }, t('mark3d.props', { text: T.placed.find((x) => x.id === m.id)?.text || '' })),
      row(a('mark.prop.shape'), choose(shapes(false), m.shape, (v) => change(m, { shape: v }), 'data-m3d-pshape')),
      row(a('mark.prop.src'), choose(srcChoices(m.of), srcFor(m.of, m.src), (v) => change(m, { src: v }), 'data-m3d-psrc')),
      check(m.leader, a('mark.prop.leader'), (v) => change(m, { leader: v }), 'data-m3d-pleader'),
      el('div', {}, button(a('mark.like'), 'data-m3d-plike', () => arm('like', m.id)), ' ', button(t('mark3d.delete'), 'data-m3d-pdelete', remove))));
  }

  // ------------------------------------------------------------------------------------------------ the bar
  const choose = (choices, value, on, attr) => { const s = el('select', { className: 'field-cc', [attr]: '' }, ...choices.map(([v, text]) => el('option', { value: v, selected: v === value }, text))); s.addEventListener('change', () => on(s.value)); return s; };
  const check = (value, label, on, attr) => { const c = el('input', { type: 'checkbox', checked: !!value, [attr]: '' }); c.addEventListener('change', () => on(c.checked)); return el('label', {}, c, ' ' + label); };
  const field = (label, input) => el('label', {}, label, ' ', input);
  const button = (label, attr, on, cls = 'btn-line') => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: on }, label);
  const shapes = (auto) => [...(auto ? [['auto', a('mark.shape.auto')]] : []), ...MARK_SHAPES.map((v) => [v, a('mark.shape.' + v)])];
  const srcChoices = (of) => (SERVICE_OF.includes(of) ? SERVICE_SRC[of] : ['mark', 'type', ...(of === 'wall' ? ['core', 'layers'] : []), 'keynote']).map((v) => [v, a('mark.src.' + v)]);
  const WALLSRC = ['mark', 'type', 'core', 'layers', 'keynote'];
  function fill() {
    if (!T.bar) return;
    const sig = [T.view, T.tool, T.sel, T.example, T.leader, pickedIds().length].join('|');
    if (sig === T.sig) return;
    T.sig = sig;
    const tool = (k, attr, label) => { const b = button(label, attr, () => arm(T.tool === k ? null : k)); b.setAttribute('aria-pressed', String(T.tool === k)); if (T.tool === k) b.classList.add('active'); return b; };
    const kids = [el('span', { className: 'name', 'data-m3d-name': '' }, t('mark3d.view', { name: T.view })),
      tool('mark', 'data-m3d-mark', t('evmark.tool.mark')), tool('like', 'data-m3d-like', a('mark.like')), tool('all', 'data-m3d-all', a('tool.tagall'))];
    if (T.tool === 'mark') {
      kids.push(field(a('mark.prop.shape'), choose(shapes(true), T.shape, (v) => { T.shape = v; }, 'data-m3d-shape')),
        field(a('mark.prop.src'), choose(WALLSRC.map((v) => [v, a('mark.src.' + v)]), T.src, (v) => { T.src = v; }, 'data-m3d-src')),
        check(T.leader, a('mark.prop.leader'), (v) => { T.leader = v; }, 'data-m3d-leader'));
    } else if (T.tool === 'like') {
      const redo = (k, v) => { T.like[k] = v; T.over = null; place(); };
      kids.push(...['place', 'leader', 'shape', 'text'].map((k) => check(T.like[k], a('like.part.' + k), (v) => redo(k, v), 'data-m3d-like-' + k)),
        field(a('like.scope'), choose([['view', a('like.scope.view')], ['type', a('like.scope.type')]], T.like.scope, (v) => redo('scope', v), 'data-m3d-scope')),
        check(T.like.replace, a('like.replace'), (v) => redo('replace', v), 'data-m3d-replace'),
        button(a('like.nudge'), 'data-m3d-nudge', likeNudge), button(a('like.ok'), 'data-m3d-like-ok', likeApply, 'btn-plot'));
    } else if (T.tool === 'all') {
      kids.push(...MARK_OF.map((k) => check(T.kinds[k], a('all.' + KEYS[k]), (v) => { T.kinds[k] = v; place(); }, 'data-m3d-all-' + k)),
        field(a('all.wallsrc'), choose(WALLSRC.map((v) => [v, a('mark.src.' + v)]), T.wallSrc, (v) => { T.wallSrc = v; place(); }, 'data-m3d-wallsrc')),
        field(a('mark.prop.shape'), choose(shapes(true), T.shape, (v) => { T.shape = v; place(); }, 'data-m3d-shape')),
        check(T.leader, a('mark.prop.leader'), (v) => { T.leader = v; }, 'data-m3d-leader'),
        button(a('all.ok'), 'data-m3d-all-ok', allApply, 'btn-plot'));
    } else if (T.sel) {   // MW.1706
      if (pickedIds().length > 1) kids.push(
        choose(['left', 'center', 'right', 'top', 'middle', 'bottom'].map((v) => [v, t('model.align.' + v)]), ap.side, (v) => { ap.side = v; }, 'data-m3d-align-side'), button(t('model.align.apply'), 'data-m3d-align', () => arrange('align')),
        choose([['h', t('model.dist.h')], ['v', t('model.dist.v')]], ap.axis, (v) => { ap.axis = v; }, 'data-m3d-dist-axis'), button(t('model.dist.apply'), 'data-m3d-dist', () => arrange('distribute')));
      kids.push(button(a('tool.straighten'), 'data-m3d-straighten', straightenMarks));
      if (pickedIds().length === 1) kids.push(button(t('mark3d.delete'), 'data-m3d-delete', remove));
    }
    if (T.tool === 'like' || T.tool === 'all') kids.push(el('span', { className: 'info', 'data-m3d-info': '', 'aria-live': 'polite' }));
    T.bar.replaceChildren(...kids);
  }
  function info() {
    const out = T.bar?.querySelector('[data-m3d-info]');
    if (!out) return;
    let text;
    if (T.tool === 'all') { const P = allPlan(); text = !allKinds().length ? a('all.none.ticked') : P.specs.length ? a('all.info2', { text: words(P) }) : a('all.nothing'); }
    else { const P = likePlan(); text = P ? a('like.info', { n: P.specs.filter((s) => !s.id).length, m: P.specs.filter((s) => s.id).length, k: P.bad.size, left: P.left }) : a('like.none'); }
    if (out.textContent !== text) out.textContent = text;
  }

  // ------------------------------------------------------------------------------------------------ tools and the view in front
  /** While a tool runs, a click on the model is the tool's (the view still turns by dragging). */
  let ownPick = null;
  function hookPick() {
    const v = ST.viewer;
    if (!v) return;
    if (T.tool === 'mark' && !ownPick) {
      const prev = v.onPick;
      const mine = (sel, o) => { if (o?.key === null || o?.key === undefined) return; v.select(null); ctx.clearProps(); markOne(o.key); };
      v.onPick = mine; ownPick = { v, prev, mine };
    } else if (T.tool !== 'mark' && ownPick) {
      if (ownPick.v.onPick === ownPick.mine) ownPick.v.onPick = ownPick.prev;
      ownPick = null;
    }
  }
  function arm(tool, example = null) {
    const from = picked()?.id || null;
    if (tool && T.sel) select(null);
    T.tool = tool; T.over = null; T.example = tool === 'like' ? example || from : null;
    hookPick(); fill(); place();
    if (tool === 'mark') status(t('evmark.hint.vmark'));
    else if (tool) status(t('evmark.hint.v' + tool));
  }
  function show() {
    const v = ST.viewer;
    if (!T.layer) {
      T.layer = el('div', { className: 'bc-m3d-layer', 'data-m3d-layer': '' });
      T.lines = svg('svg', { 'aria-hidden': 'true' });
      T.layer.append(T.lines);
      T.bar = el('div', { className: 'bc-m3d-bar', 'data-m3d-bar': '', role: 'group', 'aria-label': t('mark3d.bar') });
      ui.canvasWrap.append(T.layer, T.bar);
    }
    if (T.viewer !== v) {   // placed again after every frame of this viewer
      T.viewer = v;
      const draw = v.draw;
      v.draw = function (...args) { const r = draw.apply(this, args); try { place(); } catch (e) { console.error(e); } return r; };
    }
  }
  function hide() {
    if (T.sel) { T.sel = null; ctx.clearProps(); }
    T.tool = null; T.example = null; hookPick();
    T.layer?.remove(); T.bar?.remove(); T.layer = T.bar = T.lines = null; T.nodes = new Map(); T.sig = ''; T.drag = null; T.capSaid = 0;
  }
  function sync() {
    const view = front();
    if (view !== T.view) { if (T.sel) { T.sel = null; ctx.clearProps(); } T.example = null; T.over = null; T.view = view; T.capSaid = 0; }
    if (view === null) { hide(); T.data = null; T.marks = []; T.placed = []; return; }
    read(); show();
    if (T.sel && !picked()) { T.sel = null; ctx.clearProps(); }
    T.sig = ''; fill(); place(); hookPick();
    if (T.sel) props();
  }

  // ------------------------------------------------------------------------------------------------ the commands
  /** The 3D view is what the person is on (the plan is closed): the three commands are this module's. */
  const takes = (name) => !!CMD[name] && !drawOn() && !!editor() && !!ST.viewer && !ST.viewer.box.isEmpty();
  async function run(name) {
    T.view = null; sync();
    if (T.view !== null) { arm(CMD[name]); return; }
    const dlg = el('dialog', { className: 'bc-dialog', 'data-m3d-ask': '', 'aria-labelledby': 'bc-m3d-ask-h' });
    const close = () => { dlg.close(); dlg.remove(); };
    dlg.append(el('h2', { className: 'bc-h', id: 'bc-m3d-ask-h' }, t('mark3d.ask.h')), el('p', {}, t('mark3d.ask')),
      el('div', {}, button(t('mark3d.ask.save'), 'data-m3d-ask-save', async () => {
        close();
        try { const views = await ctx.ensureViews(); if (views.saveCurrent()) { sync(); if (T.view !== null) arm(CMD[name]); } } catch (e) { console.error(e); status(String(e.message || e), true); }
      }, 'btn-plot'), ' ', button(t('mark3d.ask.plan'), 'data-m3d-ask-plan', () => {
        close();
        root.querySelector('[data-model-toggle]')?.click();
        requestAnimationFrame(() => root.querySelector('[data-mtool="' + name + '"]')?.click());
      }), ' ', button(t('dialog.cancel'), 'data-m3d-ask-cancel', close)));
    root.append(dlg);
    dlg.showModal();
  }
  root.addEventListener('click', (e) => {
    const name = e.target.closest?.('[data-mtool]')?.dataset.mtool;
    if (!takes(name)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    run(name);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!T.layer || !(T.sel || T.tool) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], dialog') || !ui.canvasWrap.offsetParent) return;
    if (T.sel && (e.key === 'Delete' || e.key === 'Backspace')) remove();
    else if (e.key === 'Escape') { if (T.tool) arm(null); else select(null); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // a click on the model (not a drag that turns it) lets the picked label go
  let from = null;
  ui.canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  ui.canvas.addEventListener('pointerup', (e) => { if (T.sel && from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) <= 4) { T.sel = null; T.sig = ''; fill(); place(); } });
  window.addEventListener('bimcraft-view3d', sync);
  window.addEventListener('bimcraft-changes', () => { if (front() !== null || T.view !== null) sync(); });
  // what is hidden or shown changes without a change of the model: the view draws again, and place() reads it there
  window.bimcraftMarks3d = {
    takes,
    view: () => T.view,
    tool: () => T.tool,
    marks: () => T.placed.map((m) => ({ id: m.id, of: m.of, el: m.el, x: m.x, y: -m.y, to: [m.to[0], -m.to[1]], offset: m.offset, shape: m.shape, leader: m.leader, text: m.text })),
    stored: () => T.marks.map((m) => ({ ...m })),
    seen: () => T.seen.map((e) => ({ guid: e.guid, of: e.of, x: e.x, y: -e.y, key: T.keys.get(e.guid) })),
  };
  return { sync };
}
