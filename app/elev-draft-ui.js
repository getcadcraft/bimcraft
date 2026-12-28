/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-draft-ui.js — the drafting row of an elevation or a section, a plug-in of elev-edit-ui.js (MW.689). The items are drafting.js's
 * (the plan's), keyed to the view; the geometry is elev-draft.js. Tools [data-ev-tool]: dline (chained), dpoly, drect, darc (start, end,
 * a point on it), dcircle, dhatch, dmask (corners; Enter, a double-click or the first corner closes), dtrim (the edge, then the line on
 * the part to keep), dmove and dcopy (two points). With Select: click an item (Shift adds), drag it, Delete. Pattern [data-evdr-pattern],
 * scale [data-evdr-scale], for picked hatch regions the pattern's angle and start point [data-evdr-pang / px / py, data-evdr-preset]
 * (MW.706), mask edge [data-evdr-edge], line weight [data-evdr-weight] and type [data-evdr-dash] (they also change what is
 * picked). Points catch the view's line work, level lines and other items; Shift keeps a segment level or upright.
 * Test hook: window.bimcraftElevDraft = { state, items(), edges() }.
 */
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';   // MW.706
import { ModelWriter } from './model-write.js';
import { PATTERNS, arcThrough, arcPoints, moveDrafting, removeDrafting, changeDrafting, isUpright } from './drafting.js';
import { readPatterns, patKey } from './hatch-patterns.js';
import { projectedBox } from './projected-views.js';
import { viewSettings } from './scope-views.js';   // MW.701: a view cropped by a scope box
import { kindOn } from './snap-core.js';
import { WEIGHTS, DASHES, penHex } from './pens.js';
import { penDash, penMm } from './pen-colors.js';
import { edgesOf, itemSegments, snapPoint, hitItem, trimExtend, addItem, copyItems, trimItem, penItems, viewItemsDrafting, itemsBox } from './elev-draft.js';

const CSS = `.bc-ev-stage .ev-dr-ln { fill: none; stroke: var(--ink, #111); vector-effect: non-scaling-stroke; stroke-width: 1.5; pointer-events: none; }
.bc-ev-stage .ev-dr-pat { fill: none; stroke: var(--ink, #111); vector-effect: non-scaling-stroke; stroke-width: .7; pointer-events: none; }
.bc-ev-stage .ev-dr-solid { fill: var(--ink-2, #666); opacity: .6; stroke: none; pointer-events: none; }
.bc-ev-stage .ev-dr-mask { fill: var(--sheet, #fff); stroke: none; pointer-events: none; }
.bc-ev-stage .ev-dr-sel { fill: none; stroke: var(--action); vector-effect: non-scaling-stroke; stroke-width: 3; pointer-events: none; }
.bc-ev-stage .ev-dr-snap { fill: none; stroke: var(--action); vector-effect: non-scaling-stroke; stroke-width: 1.5; pointer-events: none; }
.bc-evdr label { display: inline-flex; gap: .3rem; align-items: center; margin: 0; }
.bc-evdr input[type="text"] { width: 4.5rem; }`;
const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
const TOOLS = [['dline', 'bi-slash-lg'], ['dpoly', 'bi-bezier2'], ['drect', 'bi-square'], ['darc', 'bi-arrow-clockwise'], ['dcircle', 'bi-circle'], ['dhatch', 'bi-grid-3x3'], ['dmask', 'bi-square-fill'], ['dtrim', 'bi-scissors'], ['dmove', 'bi-arrows-move'], ['dcopy', 'bi-copy']];
const MINE = new Set(TOOLS.map((x) => x[0]));
const MIN = 1;   // mm: a detail is drawn small

export function mountElevDraft(EV) {
  if (!EV?.plug) return null;
  if (!document.getElementById('bc-evdr-css')) { const st = document.createElement('style'); st.id = 'bc-evdr-css'; st.textContent = CSS; document.head.append(st); }
  const T = { pts: [], edge: null, drag: null, items: [], pattern: 'diagonal', scale: 1, maskEdge: true, weight: 0, dash: 'solid', snap: null, row: null, ctl: null, key: null, lastClose: null };
  let K = null;
  const A = () => K.A, R = () => K.R;
  const t = (k, v) => A().t(k, v);
  const W = () => (A().ed() ? new ModelWriter(A().ed().W, A().ed().api, A().ed().mid) : null);
  const ok = () => !!R().dlg && (isUpright(R().key) || /^callout:/.test(R().key)) && !!R().F;   // MW.1486
  const say = (key, fill) => K.hintText(t(key, fill));
  const selected = () => (R().sel?.draft || []).filter((g) => T.items.some((it) => it.guid === g));
  const svg = () => R().dlg?.querySelector('[data-ev-svg]');
  /** View mm per screen pixel. */
  const px = () => { const m = svg()?.getScreenCTM(); return m && m.a > 0 ? 1 / m.a : 10; };
  const edges = () => edgesOf(R().view);
  const levelYs = () => (R().items?.levels || []).map((l) => l.y);
  const level = () => A().S.data?.levels.find((l) => l.id === R().F.storey)?.guid || null;
  const frame = () => ({ o: R().F.o, right: R().F.right });
  const pen = () => ({ weight: T.weight || null, dash: T.dash, color: '' });
  const commit = (o, what) => K.commit(o, what);

  function refresh() {
    const w = W();
    if (!w || !ok()) { T.items = []; return; }
    try { T.items = viewItemsDrafting(w, R().key, projectedBox(viewSettings(w, R().key))); } catch (e) { console.error(e); T.items = []; }
  }
  function snapAt(p, e, { skip = null, from = null } = {}) {
    const hit = snapPoint(p, { edges: edges(), levels: levelYs(), items: T.items, tol: 10 * px(), kinds: (k) => kindOn(k === 'mid' ? 'mid' : k === 'end' ? 'end' : 'on'), skip });
    let q = hit ? hit.p : [Math.round(p[0]), Math.round(p[1])];
    if (e?.shiftKey && from) q = Math.abs(q[0] - from[0]) >= Math.abs(q[1] - from[1]) ? [q[0], from[1]] : [from[0], q[1]];
    T.snap = hit ? q : null;
    return q;
  }
  const spec = (kind, more) => ({ kind, ...more, view: R().key, level: level(), frame: frame() });
  const nameOf = (kind) => t(kind === 'hatch' ? 'model.dr.hatch' : kind === 'mask' ? 'model.dr.mask' : kind === 'arc' ? 'model.dr.arc' : kind === 'circle' ? 'model.dr.circle' : 'model.dr.line');
  const make = (kind, more) => commit(addItem(spec(kind, more), pen()), nameOf(kind));

  function finish(close) {
    const tool = R().tool, pts = T.pts.slice();
    T.pts = [];
    if (tool === 'dpoly' && pts.length >= 2) make('lines', { pts, closed: close && pts.length >= 3 });
    else if ((tool === 'dhatch' || tool === 'dmask') && pts.length >= 3) make(tool === 'dhatch' ? 'hatch' : 'mask', { pts, pattern: T.pattern, scale: T.scale, edge: T.maskEdge });
    else if (pts.length && (tool === 'dhatch' || tool === 'dmask')) say('model.err.dr.area');
    K.draw();
  }

  function moveBy(a, b, copy) {
    const guids = selected(), dx = b[0] - a[0], dy = b[1] - a[1];
    if (!guids.length || Math.hypot(dx, dy) < MIN) return;
    if (!copy) { commit(moveDrafting(guids, dx, dy), t('model.dr.item')); return; }
    const had = new Set(T.items.map((it) => it.guid));
    if (!commit(copyItems(guids, dx, dy, { level: level(), frame: frame() }), t('evdr.tool.dcopy'))) return;
    refresh();
    R().sel = { draft: T.items.filter((it) => !had.has(it.guid)).map((it) => it.guid) };
    K.draw();
  }

  /** The edge under p: a drafting side, a line of the drawing or a level line. */
  function edgeAt(p) {
    const tol = 8 * px();
    let best = null;
    const offer = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, u = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
      const d = Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u);
      if (d <= tol && (!best || d < best.d)) best = { d, seg: [a, b] };
    };
    for (const it of T.items) for (const [a, b] of itemSegments(it)) offer(a, b);
    for (const [a, b] of edges()) offer(a, b);
    for (const y of levelYs()) offer([p[0] - 1, y], [p[0] + 1, y]);
    return best?.seg || null;
  }

  function down(p, e) {
    if (!ok() || e.button > 0) return false;
    const tool = R().tool;
    if (tool === 'select') {
      const it = hitItem(T.items, p, 8 * px());
      if (!it) { if (R().sel?.draft) R().sel = null; return false; }
      const have = R().sel?.draft || [];
      R().sel = { draft: e.shiftKey ? (have.includes(it.guid) ? have.filter((g) => g !== it.guid) : [...have, it.guid]) : have.includes(it.guid) ? have : [it.guid] };
      const skip = new Set(R().sel.draft);
      // caught by its nearest corner, so that corner is what lands on a snap
      const corners = itemSegments(it).flat().filter((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 10 * px()).sort((m, n) => Math.hypot(p[0] - m[0], p[1] - m[1]) - Math.hypot(p[0] - n[0], p[1] - n[1]));
      T.drag = { from: corners[0] || p, grab: p, at: null, skip };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      K.draw();
      return true;
    }
    if (!MINE.has(tool)) return false;
    if (tool === 'dmove' || tool === 'dcopy') {
      if (!selected().length) {
        const it = hitItem(T.items, p, 8 * px());
        if (!it) { say('evdr.pick'); return true; }
        R().sel = { draft: [it.guid] }; K.draw(); say('evdr.hint.' + tool); return true;
      }
      const q = snapAt(p, e, { from: T.pts[0] });
      if (!T.pts.length) { T.pts = [q]; say('evdr.hint.to'); return true; }
      const a = T.pts[0]; T.pts = [];
      moveBy(a, q, tool === 'dcopy');
      return true;
    }
    if (tool === 'dtrim') {
      if (!T.edge) { T.edge = edgeAt(p); if (!T.edge) say('evdr.noedge'); else { K.draw(); say('evdr.hint.dtrim2'); } return true; }
      const lines = T.items.filter((x) => x.kind === 'lines' && !x.closed && !x.arc && !x.spline), it = hitItem(lines, p, 8 * px());
      if (!it) { say('evdr.openline'); return true; }
      const pts = trimExtend(it.lines[0], T.edge, p);
      if (!pts) { say('evdr.noreach'); return true; }
      const edge = T.edge; T.edge = null;
      if (commit(trimItem(it.guid, pts), t('evdr.tool.dtrim'))) say('evdr.hint.dtrim'); else T.edge = edge;
      return true;
    }
    const last = T.pts[T.pts.length - 1] || null, q = snapAt(p, e, { from: last });
    if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < MIN) return true;
    if (tool === 'dline') {
      if (!last) { T.pts = [q]; return true; }
      make('lines', { pts: [last, q] });
      T.pts = [q];
    } else if (tool === 'drect') {
      if (!last) { T.pts = [q]; return true; }
      T.pts = [];
      if (Math.abs(q[0] - last[0]) >= MIN && Math.abs(q[1] - last[1]) >= MIN) make('lines', { pts: [last, [q[0], last[1]], q, [last[0], q[1]]], closed: true });
      else say('model.err.dr.short');
    } else if (tool === 'dcircle') {
      if (!last) { T.pts = [q]; return true; }
      T.pts = [];
      make('circle', { center: last, radius: Math.hypot(q[0] - last[0], q[1] - last[1]) });
    } else if (tool === 'darc') {
      if (T.pts.length < 2) { T.pts.push(q); return true; }
      const a = arcThrough(T.pts[0], q, T.pts[1]);
      if (!a) { say('model.err.dr.short'); return true; }
      T.pts = [];
      make('arc', { center: a.c, radius: a.r, a0: a.a0, a1: a.a1 });
    } else {
      const first = T.pts[0];
      if (first && T.pts.length >= 3 && Math.hypot(q[0] - first[0], q[1] - first[1]) <= 10 * px()) { finish(true); return true; }
      T.pts.push(q);
    }
    return true;
  }

  function ghost(nodes) { R().dlg?.querySelector('[data-ev-ghost]')?.replaceChildren(...nodes); }
  const path = (pts, closed) => S('path', { class: 'ev-ghost', d: 'M' + pts.map((q) => q[0] + ' ' + -q[1]).join('L') + (closed ? 'Z' : '') });
  const marker = () => (T.snap ? [S('circle', { class: 'ev-dr-snap', 'data-evdr-snap': '', cx: T.snap[0], cy: -T.snap[1], r: 6 * px() })] : []);
  function move(p, e) {
    if (!ok()) return false;
    const tool = R().tool;
    if (tool === 'select') {
      if (!T.drag) return false;
      if (!T.drag.at && Math.hypot(p[0] - T.drag.grab[0], p[1] - T.drag.grab[1]) < 4 * px()) return true;
      const aim = [T.drag.from[0] + p[0] - T.drag.grab[0], T.drag.from[1] + p[1] - T.drag.grab[1]];
      T.drag.at = snapAt(aim, e, { skip: T.drag.skip, from: T.drag.from });
      const dx = T.drag.at[0] - T.drag.from[0], dy = T.drag.at[1] - T.drag.from[1];
      ghost([...T.items.filter((it) => T.drag.skip.has(it.guid)).flatMap((it) => it.lines.map((l) => path(l.map((q) => [q[0] + dx, q[1] + dy]), it.closed))), ...marker()]);
      return true;
    }
    if (!MINE.has(tool)) return false;
    const last = T.pts[T.pts.length - 1] || null, q = snapAt(p, e, { from: last }), nodes = [];
    if (tool === 'dtrim') { const s = T.edge || edgeAt(p); if (s) nodes.push(S('line', { class: 'ev-dr-sel', 'data-evdr-edgeline': '', x1: s[0][0], y1: -s[0][1], x2: s[1][0], y2: -s[1][1] })); ghost(nodes); return true; }
    if (last) {
      if (tool === 'drect') nodes.push(path([last, [q[0], last[1]], q, [last[0], q[1]]], true));
      else if (tool === 'dcircle') nodes.push(path(arcPoints(last, Math.max(MIN, Math.hypot(q[0] - last[0], q[1] - last[1])), 0, 360), true));
      else if (tool === 'darc' && T.pts.length === 2) { const a = arcThrough(T.pts[0], q, T.pts[1]); if (a) nodes.push(path(arcPoints(a.c, a.r, a.a0, a.a1))); }
      else if (tool === 'dmove' || tool === 'dcopy') { const dx = q[0] - last[0], dy = q[1] - last[1]; for (const it of T.items) if (selected().includes(it.guid)) for (const l of it.lines) nodes.push(path(l.map((m) => [m[0] + dx, m[1] + dy]), it.closed)); }
      else nodes.push(path([...T.pts, q]));
    }
    ghost([...nodes, ...marker()]);
    return true;
  }
  function up() {
    const d = T.drag;
    if (!d) return false;
    T.drag = null; T.snap = null; ghost([]);
    if (d.at) moveBy(d.from, d.at, false);
    return true;
  }
  function remove() {
    if (!ok()) return false;
    if (MINE.has(R().tool) && T.pts.length) { T.pts.pop(); ghost([]); return true; }
    const guids = selected();
    if (!guids.length) return false;
    R().sel = null;
    commit(removeDrafting(guids), t('model.dr.item'));
    return true;
  }

  function draw({ g, Y }) {
    syncRow();
    refresh();
    if (!ok() || !T.items.length && !T.edge) return;
    const sel = new Set(selected()), layer = S('g', { 'data-evdr': '' });
    const d = (l, closed) => 'M' + l.map((q) => q[0].toFixed(2) + ' ' + Y(q[1]).toFixed(2)).join('L') + (closed ? 'Z' : '');
    for (const it of T.items) {
      const ig = S('g', { 'data-evdr-item': it.guid, 'data-evdr-kind': it.arc ? (it.closed ? 'circle' : 'arc') : it.kind });
      const color = it.pen?.color ? 'stroke:' + penHex(it.pen.color) + ';' : '';
      if ((it.solid || it.mask) && it.rings) ig.append(S('path', { class: it.mask ? 'ev-dr-mask' : 'ev-dr-solid', 'fill-rule': 'evenodd', d: it.rings.map((r) => d(r, true)).join('') }));
      if (it.segs?.length) { let s = ''; for (let i = 0; i + 3 < it.segs.length; i += 4) s += d([[it.segs[i], it.segs[i + 1]], [it.segs[i + 2], it.segs[i + 3]]]); ig.append(S('path', { class: 'ev-dr-pat', style: color || null, d: s })); }
      const outline = (it.lines || []).filter((l) => l.length > 1).map((l) => d(l, it.closed)).join('');
      if (!it.noEdge && outline) { const dash = penDash(it.pen?.dash); ig.append(S('path', { class: 'ev-dr-ln', d: outline, style: color + (it.pen?.w ? 'stroke-width:' + Math.max(1, it.pen.w * 1.2) + ';' : '') + (dash ? 'stroke-dasharray:' + dash.map((v) => v * 3).join(' ') : '') || null })); }
      if (sel.has(it.guid) && outline) ig.append(S('path', { class: 'ev-dr-sel', 'data-evdr-selected': '', d: outline }));
      layer.append(ig);
    }
    if (T.edge) layer.append(S('line', { class: 'ev-dr-sel', 'data-evdr-edgeline': '', x1: T.edge[0][0], y1: Y(T.edge[0][1]), x2: T.edge[1][0], y2: Y(T.edge[1][1]) }));
    g.insertBefore(layer, g.querySelector(':scope > [data-ev-note], :scope > [data-ev-dim]'));   // under the view's notes and dimensions, as on a sheet
  }

  function syncRow() {
    if (!T.row) return;
    T.row.hidden = !isUpright(R().key) && !/^callout:/.test(R().key);
    if (T.key !== R().key) { T.key = R().key; T.pts = []; T.edge = null; T.drag = null; }
    const w = W();
    let own = [];
    try { own = w ? readPatterns(w) : []; } catch (e) { own = []; }
    const list = [...PATTERNS.map((p) => [p.key, t('model.dr.pat.' + p.key)]), ...own.map((p) => [patKey(p.name), p.name])];
    const sig = list.map((x) => x.join(':')).join('|');
    if (T.ctl.pattern.dataset.sig !== sig) { T.ctl.pattern.dataset.sig = sig; T.ctl.pattern.replaceChildren(...list.map(([value, name]) => el('option', { value }, name))); }
    if (!list.some((x) => x[0] === T.pattern)) T.pattern = 'diagonal';
    T.ctl.pattern.value = T.pattern;
    T.ctl.scale.value = String(T.scale);
    const picked = selected().map((g) => T.items.find((it) => it.guid === g)).filter((it) => it?.kind === 'hatch');   // MW.706
    T.ctl.place.hidden = !picked.length || picked.every((it) => it.solid);
    if (!T.ctl.place.hidden) {
      const at = picked[0].placed || { origin: [0, 0], angle: 0 };
      for (const [i, v] of [[T.ctl.pang, String(Math.round(at.angle * 1e4) / 1e4)], [T.ctl.px, fmtLen(at.origin[0], A().units())], [T.ctl.py, fmtLen(at.origin[1], A().units())]]) if (document.activeElement !== i) i.value = v;
    }
    T.ctl.edge.checked = T.maskEdge;
    T.ctl.weight.value = String(T.weight);
    T.ctl.dash.value = T.dash;
  }
  function panel() {
    const tool = ([k, ic]) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': k, 'aria-pressed': 'false', onClick: () => K.setTool(k) }, el('i', { className: 'bi ' + ic, 'aria-hidden': 'true' }), ' ' + t('evdr.tool.' + k));
    const pattern = el('select', { className: 'select-cc', 'data-evdr-pattern': '', 'aria-label': t('model.dr.pattern') });
    const scale = el('input', { type: 'text', className: 'bc-input bc-num', 'data-evdr-scale': '', 'aria-label': t('model.dr.scale'), inputMode: 'decimal' });
    const edge = el('input', { type: 'checkbox', 'data-evdr-edge': '' });
    const weight = el('select', { className: 'select-cc', 'data-evdr-weight': '', 'aria-label': t('evdr.weight') }, el('option', { value: '0' }, t('evdr.weight.view')), ...WEIGHTS.map((w) => el('option', { value: String(w) }, t('evdr.weight.mm', { v: penMm(w).toFixed(2) }))));
    const dash = el('select', { className: 'select-cc', 'data-evdr-dash': '', 'aria-label': t('evdr.dash') }, ...DASHES.map((v) => el('option', { value: v }, t('evdr.dash.' + v))));
    const box = (attr, key) => el('input', { type: 'text', className: 'bc-input bc-num', [attr]: '', 'aria-label': t(key), size: 8 });
    const pang = box('data-evdr-pang', 'model.dr.angle'), bx = box('data-evdr-px', 'model.dr.startx'), by = box('data-evdr-py', 'model.dr.starty');   // MW.706
    const reset = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-evdr-preset': '' }, t('model.dr.align.reset'));
    const place = el('span', { className: 'bc-evdr-place', hidden: true }, el('label', {}, t('model.dr.angle'), pang), el('label', {}, t('model.dr.startx'), bx), el('label', {}, t('model.dr.starty'), by), reset);
    T.ctl = { pattern, scale, edge, weight, dash, place, pang, px: bx, py: by };
    const pickedHatch = () => selected().filter((g) => T.items.find((it) => it.guid === g)?.kind === 'hatch');
    const put = (input, read, ch) => input.addEventListener('change', () => { const v = read(input.value), g = pickedHatch(); if (!Number.isFinite(v)) { say('model.err.typed'); K.draw(); return; } if (g.length) commit(changeDrafting(g, ch(v)), t('model.dr.hatch')); });
    put(pang, (s) => (s.trim() ? Number(s.replace(',', '.').replace('°', '')) : NaN), (v) => ({ patternAngle: v }));
    put(bx, (s) => parseLen(s, A().units()), (v) => ({ patternOrigin: [v, null] }));
    put(by, (s) => parseLen(s, A().units()), (v) => ({ patternOrigin: [null, v] }));
    reset.addEventListener('click', () => { const g = pickedHatch(); if (g.length) commit(changeDrafting(g, { patternOrigin: [0, 0], patternAngle: 0 }), t('model.dr.hatch')); });
    pattern.addEventListener('change', () => { T.pattern = pattern.value; const g = pickedHatch(); if (g.length) commit(changeDrafting(g, { pattern: T.pattern }), t('model.dr.hatch')); });
    scale.addEventListener('change', () => { const v = Number(String(scale.value).replace(',', '.')); if (!(Number.isFinite(v) && v > 0)) { say('model.err.dr.scale'); scale.value = String(T.scale); return; } T.scale = Math.min(1000, Math.max(0.1, v)); scale.value = String(T.scale); const g = pickedHatch(); if (g.length) commit(changeDrafting(g, { scale: T.scale }), t('model.dr.hatch')); });
    edge.addEventListener('change', () => { T.maskEdge = edge.checked; const g = selected().filter((x) => T.items.find((it) => it.guid === x)?.kind === 'mask'); if (g.length) commit(changeDrafting(g, { edge: T.maskEdge }), t('model.dr.mask')); });
    const repen = () => { const g = selected(); if (g.length) commit(penItems(R().key, g, pen()), t('evdr.weight')); };
    weight.addEventListener('change', () => { T.weight = Number(weight.value) || 0; repen(); });
    dash.addEventListener('change', () => { T.dash = dash.value; repen(); });
    T.row = el('div', { className: 'bc-ev-bar bc-evdr', 'data-evdr-row': '', role: 'group', 'aria-label': t('evdr.row') }, ...TOOLS.map(tool),
      el('label', {}, t('model.dr.pattern'), pattern), el('label', {}, t('model.dr.scale'), scale), place, el('label', {}, edge, ' ' + t('model.dr.edge')), el('label', {}, t('evdr.weight'), weight), el('label', {}, t('evdr.dash'), dash));
    return T.row;
  }

  K = EV.plug({
    annotation: true,
    panel,
    hint: (tool) => (MINE.has(tool) ? t('evdr.hint.' + tool) : null),
    bounds: (b) => { refresh(); const x = itemsBox(T.items); if (x) { b.x0 = Math.min(b.x0, x.x0); b.y0 = Math.min(b.y0, x.y0); b.x1 = Math.max(b.x1, x.x1); b.y1 = Math.max(b.y1, x.y1); } },
    draw, down, move, up, remove,
    dblclick: () => {
      const tool = R().tool;
      if (!ok() || !(tool === 'dpoly' || tool === 'dhatch' || tool === 'dmask')) return false;
      const n = T.pts.length;
      if (n > 1 && Math.hypot(T.pts[n - 1][0] - T.pts[n - 2][0], T.pts[n - 1][1] - T.pts[n - 2][1]) <= 10 * px()) T.pts.pop();
      finish(tool !== 'dpoly');
      return true;
    },
    toolChanged: () => { T.pts = []; T.edge = null; T.drag = null; T.snap = null; },
    escape: () => { if (!T.pts.length && !T.edge) return false; T.pts = []; T.edge = null; T.snap = null; ghost([]); K.draw(); return true; },
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !R().dlg?.contains(e.target) || !MINE.has(R().tool) || !T.pts.length || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault(); e.stopPropagation();
    if (R().tool === 'dline') { T.pts = []; ghost([]); } else finish(R().tool === 'dhatch' || R().tool === 'dmask');
  }, true);
  window.bimcraftElevDraft = { state: T, items: () => T.items, edges, kit: K };
  return { state: T };
}
