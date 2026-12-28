/* SPDX-License-Identifier: Apache-2.0 */
/**
 * issue-markups-ui.js (MW.1659): the Markup row of the Issues panel (and of the sheet dialog), and the drawing over sheets, plans,
 * sections, elevations and the 3D view. One overlay serves them all: a host says where its view is on screen and how a screen point
 * becomes a view point and back (issue-markups-3d.js is the 3D host). Rules and drawing: issue-markups.js.
 *
 * The issues and their markups are kept in the model (project property set CadCraft_Issues), so each change is one undo step and is in
 * the saved IFC and in autosave. Test hook: window.bimcraftIssueMarkups.
 */
import { el } from './ui-util.js';
import { ids } from './ifc-util.js';
import * as WebIFC from './ifc/api.js';
import { ModelWriter } from './model-write.js';
import { fmtLen } from './model-units.js';
import { newGuid } from './bcf.js';
import { PSET, KINDS, STAMPS, issuesText, readIssuesText, markupItems, setMarkupSource } from './issue-markups.js';
import { kw } from './issue-markups-words.js';
import { threeDHost } from './issue-markups-3d.js';

const CSS = `.bc-mk-row { display: flex; flex-wrap: wrap; gap: .3rem; align-items: center; margin: .35rem 0; }
.bc-mk-row .bc-mk-words { flex: 1 1 9rem; min-width: 7rem; width: auto; }
.bc-mk-row select.select-cc { width: auto; flex: 0 0 auto; }
.bc-mk-row input[type=color] { width: 2.4rem; height: 1.9rem; padding: 0; }
.bc-mk-row [aria-pressed="true"] { outline: 2px solid var(--action); }
.bc-mk-ov { position: absolute; overflow: hidden; pointer-events: none; z-index: 3; touch-action: none; }
.bc-mk-ov .bc-mk-shape { pointer-events: visiblePainted; cursor: pointer; }
.bc-mk-ov.is-drawing { pointer-events: all; cursor: crosshair; }
.bc-mk-ov .is-selected { filter: drop-shadow(0 0 2px #1668d0) drop-shadow(0 0 2px #1668d0); }
.bc-mk-ov text { font-family: Helvetica, Arial, sans-serif; }
.bc-mk-ov, .bc-mk-ov * { user-select: none; }`;
const NS = 'http://www.w3.org/2000/svg';
const PX_MM = 3.78;   // CSS pixels in a millimetre
const KEEP_PRINT = 'bimcraft.markups.print';
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

export function mountIssueMarkups(ctx) {
  const { ST, status, renderIssues, frameC, authorOf, accountName, captureViewpoint } = ctx;
  if (typeof document !== 'undefined' && !document.getElementById('bc-mk-css')) document.head.append(el('style', { id: 'bc-mk-css' }, CSS));
  const M = { tool: null, color: '#d01818', words: '', stamp: 'approved', sel: null, draft: null, drag: null, hidden: new Set(), hideAll: false, print: true };
  try { M.print = localStorage.getItem(KEEP_PRINT) !== '0'; } catch (e) { /* this page only */ }
  const rows = new Set();
  const units = () => ST.modelUi?.unitsNow?.() || 'mm';
  const current = () => ST.issues.find((x) => x.guid === ST.currentIssue) || null;
  const shown = () => (M.hideAll ? [] : ST.issues.filter((x) => !M.hidden.has(x.guid)).flatMap((x) => x.markups || []));
  const issueOf = (id) => ST.issues.find((x) => (x.markups || []).some((m) => m.id === id));
  const label = (m) => (m.kind === 'dimcheck' ? fmtLen(m.len || 0, units()) : '');

  // ---- kept in the model ----
  let lastText = '', lastTag = null, stored = false, busy = false;
  const writer = () => {
    if (ST.mode !== 'ifc' || !ST.editor || ST.editor.mid === null || ST.editor.mid === undefined) return null;
    try { return new ModelWriter(ST.editor.W, ST.editor.api, ST.editor.mid); } catch (e) { return null; }   // the model is closing or being read again
  };
  function read() {
    const w = writer(), pj = w ? ids(w.api, w.mid, 'IFCPROJECT')[0] : undefined;
    return pj === undefined ? '' : String(w.readPset(pj, PSET)?.issues || '');
  }
  /** The model was opened, undone or redone: its issues come back (pictures made in this session are kept). */
  function load() {
    if (busy || !writer()) return;
    let text;
    try { text = read(); } catch (e) { console.error(e); return; }
    const opened = ST.modelTag !== lastTag;
    lastTag = ST.modelTag;
    if (!opened && text === lastText) return;
    if (opened && !text && !stored) { lastText = ''; return; }   // a model with none of its own: what is in the list stays
    const pictures = new Map(ST.issues.flatMap((x) => x.viewpoints.map((v) => [v.guid, v.snapshot])));
    ST.issues = readIssuesText(text);
    for (const tp of ST.issues) for (const v of tp.viewpoints) v.snapshot = pictures.get(v.guid) || null;
    lastText = issuesText(ST.issues) === text ? text : issuesText(ST.issues);
    stored = !!text; M.sel = null;
    renderIssues();
  }
  /** Put the list in the model when it changed: one undo step. */
  function save(what = 'mk.undo.issues') {
    if (busy || !writer()) return;
    if (ST.modelTag !== lastTag) load();
    const text = issuesText(ST.issues);
    if (text === lastText) return;
    busy = true;
    try {
      ST.editor.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((w) => {
        const pj = ids(w.api, w.mid, 'IFCPROJECT')[0];
        w.upsertPset(pj, PSET, [['issues', 'IFCTEXT', text]]);
        return { id: pj, ids: [] };
      }), { label: kw(what), verb: kw('mk.undo.verb') });
      lastText = text; stored = true;
      ctx.afterEdit?.();
    } catch (e) { console.error(e); status(String(e.message || e), true); } finally { busy = false; }
  }
  window.addEventListener('bimcraft-changes', () => queueMicrotask(load));
  const changed = (what) => { save(what); redrawSheet(); paint(true); };
  /** The sheet on screen: a closed sheet window can stay in the page, so the one that shows is taken. */
  const sheetStage = () => [...document.querySelectorAll('[data-sh-dialog] [data-sh-stage]')].find((n) => n.getClientRects().length && n.getBoundingClientRect().width > 8) || null;
  const redrawSheet = () => sheetStage()?.bcRedraw?.();

  // ---- the row ----
  function row() {
    const box = el('div', { className: 'bc-mk-row', 'data-mk-row': '', role: 'group', 'aria-label': kw('mk.row') });
    const fill = () => {
      const tp = current(), sel = M.sel && issueOf(M.sel)?.markups.find((m) => m.id === M.sel);
      const words = el('input', { type: 'text', className: 'bc-input bc-mk-words', 'data-mk-words': '', maxLength: 500, placeholder: kw('mk.words'), 'aria-label': kw('mk.words'), value: sel ? sel.text : M.words });
      words.addEventListener('input', () => { if (!M.sel) M.words = words.value; });
      words.addEventListener('change', () => { if (M.sel) edit(M.sel, { text: words.value.trim() }); });
      const color = el('input', { type: 'color', 'data-mk-color': '', 'aria-label': kw('mk.color'), title: kw('mk.color'), value: sel ? sel.color : M.color });
      color.addEventListener('change', () => { if (M.sel) edit(M.sel, { color: color.value }); else M.color = color.value; });
      const stamp = el('select', { className: 'select-cc', 'data-mk-stampword': '', 'aria-label': kw('mk.stampword') }, [...STAMPS, 'typed'].map((v) => el('option', { value: v }, kw('mk.stamp.' + v))));
      stamp.value = M.stamp;
      stamp.addEventListener('change', () => { M.stamp = stamp.value; });
      const btn = (attr, text, on, extra = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr[0]]: attr[1], onClick: on, ...extra }, text);
      const print = el('input', { type: 'checkbox', 'data-mk-print': '' });
      print.checked = M.print;
      print.addEventListener('change', () => { M.print = print.checked; try { localStorage.setItem(KEEP_PRINT, M.print ? '1' : '0'); } catch (e) { /* this page only */ } redrawSheet(); refreshRows(); });
      box.replaceChildren(el('strong', {}, kw('mk.row')),
        ...KINDS.filter((k) => k !== 'line').map((k) => btn(['data-mk-tool', k], kw('mk.' + k), () => setTool(M.tool === k ? null : k), { 'aria-pressed': String(M.tool === k), disabled: !tp })),
        stamp, words, color,
        btn(['data-mk-delete', ''], kw('mk.delete'), () => remove(M.sel), { disabled: !sel }),
        btn(['data-mk-hide', ''], kw(tp && M.hidden.has(tp.guid) ? 'mk.show' : 'mk.hide'), () => { if (!current()) return; const g = ST.currentIssue; if (M.hidden.has(g)) M.hidden.delete(g); else M.hidden.add(g); M.sel = null; redrawSheet(); refreshRows(); paint(true); }, { disabled: !tp }),
        btn(['data-mk-hideall', ''], kw(M.hideAll ? 'mk.showall' : 'mk.hideall'), () => { M.hideAll = !M.hideAll; M.sel = null; redrawSheet(); refreshRows(); paint(true); }),
        el('label', { title: kw('mk.print.title') }, print, ' ', kw('mk.print')));
    };
    box.bcFill = fill;
    fill();
    rows.add(box);
    return box;
  }
  function refreshRows() { for (const r of rows) { if (!r.isConnected && r.bcSeen) { rows.delete(r); continue; } if (r.isConnected) r.bcSeen = true; r.bcFill(); } }
  function setTool(k) {
    if (k && !current()) { status(kw('mk.need.issue'), true); return; }
    M.tool = k; M.draft = null; M.drag = null; M.sel = null;
    refreshRows(); paint(true);
    if (k) status(kw('mk.how.' + k));
  }
  function edit(id, ch) {
    const tp = issueOf(id);
    if (!tp) return;
    replace(tp, { ...tp, markups: tp.markups.map((m) => (m.id === id ? { ...m, ...ch } : m)) });
    changed('mk.undo.label'); renderIssues();
  }
  function remove(id) {
    const tp = id && issueOf(id);
    if (!tp) return;
    replace(tp, { ...tp, markups: tp.markups.filter((m) => m.id !== id) });
    M.sel = null; changed('mk.undo.label'); renderIssues(); status(kw('mk.deleted'));
  }
  const replace = (was, next) => { const i = ST.issues.indexOf(was); if (i >= 0) ST.issues[i] = { ...next, modified: nowIso() }; };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (M.tool || M.sel)) { if (M.draft) M.draft = null; else if (M.tool) setTool(null); else { M.sel = null; refreshRows(); } paint(true); return; }
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || !M.sel || e.target.closest?.('input, textarea, select')) return;
    e.preventDefault(); e.stopPropagation(); remove(M.sel);
  }, true);

  // ---- the hosts ----
  /** Each: { id, key | world, el (the view on screen), view(cx, cy, first) → a point | null, client(point) → [cx, cy] | null, len(a, b) → mm, pxMm(point) → screen px per view unit, extent(), name() } */
  function hosts() {
    const out = [];
    const seen = (n) => n && n.isConnected && n.getBoundingClientRect().width > 8 && n.getClientRects().length > 0;
    const stage = sheetStage();
    if (stage) { out.push(sheetHost(stage)); return out; }   // the dialog covers everything else
    const ev = window.bimcraftElevEdit?.state;
    const evStage = ev?.dlg?.querySelector('.bc-ev-stage');
    if (seen(evStage)) { const h = elevHost(ev, evStage); if (h) out.push(h); }
    else { const h = planHost(); if (h && seen(h.el)) out.push(h); }
    const d = threeDHost({ ST, frameC });
    if (d && seen(d.el)) out.push(d);
    return out;
  }
  function sheetHost(stage) {
    const svg = stage.querySelector('svg'), [, , pw, ph] = (svg?.getAttribute('viewBox') || '0 0 420 297').split(/\s+/).map(Number);
    const rect = () => stage.querySelector('svg').getBoundingClientRect(), id = stage.dataset.shId || '';
    return {
      id: 'sheet', key: id ? 'sheet:' + id : null, el: svg,
      view: (cx, cy) => { const r = rect(); return [(cx - r.left) / r.width * pw, ph - (cy - r.top) / r.height * ph]; },
      client: ([x, y]) => { const r = rect(); return [r.left + x / pw * r.width, r.top + (ph - y) / ph * r.height]; },
      len: (a, b) => {   // on a placed view with a scale: the model's distance
        const within = (v, p) => p[0] >= v.box[0] && p[0] <= v.box[2] && p[1] >= v.box[1] && p[1] <= v.box[3];
        const v = (stage.bcViews || []).find((x) => x.ratio > 0 && within(x, a) && within(x, b));
        return Math.hypot(b[0] - a[0], b[1] - a[1]) * (v ? v.ratio : 1);
      },
      s: () => 1, extent: () => [0, 0, pw, ph], name: () => kw('mk.view.sheet', { name: stage.dataset.shName || id }),
    };
  }
  function elevHost(ev, stage) {
    const world = stage.querySelector('[data-ev-world]');
    if (!world || !/^(elevation|section):/.test(ev.key)) return null;
    const ctm = () => stage.querySelector('[data-ev-world]').getScreenCTM();
    const view = (cx, cy) => { const p = new DOMPoint(cx, cy).matrixTransform(ctm().inverse()); return [p.x, -p.y]; };
    const client = ([x, y]) => { const p = new DOMPoint(x, -y).matrixTransform(ctm()); return [p.x, p.y]; };
    const kind = ev.key.split(':')[0];
    return { id: 'elev', key: ev.key, el: stage, view, client, len: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), s: () => mmUnits(view, stage),
      extent: () => extentOf(view, stage), name: () => kw('mk.view.' + kind, { name: window.bimcraftViews?.api?.anyName?.(ev.key) || ev.key.slice(kind.length + 1) }) };
  }
  function planHost() {
    const ui = ST.modelUi, r = ui?.on && ui.planRect?.(), key = r && window.bimcraftViews?.api?.viewKey?.();
    if (!r || !key || !/^(plan|rcp):/.test(key)) return null;
    const canvas = ctx.root.querySelector('[data-plan-canvas]');
    const view = (cx, cy) => ui.planPoint(cx, cy);
    const client = (p) => {   // the plan's screen mapping is a similarity: worked out from three of its own points
      const b = canvas.getBoundingClientRect(), o = view(b.left, b.top), x = view(b.left + 100, b.top), y = view(b.left, b.top + 100);
      if (!o || !x || !y) return null;
      const ax = (x[0] - o[0]) / 100, ay = (x[1] - o[1]) / 100, bx = (y[0] - o[0]) / 100, by = (y[1] - o[1]) / 100, det = ax * by - bx * ay, dx = p[0] - o[0], dy = p[1] - o[1];
      return [b.left + (dx * by - dy * bx) / det, b.top + (dy * ax - dx * ay) / det];
    };
    const kind = key.split(':')[0];
    return { id: 'plan', key, el: canvas, view, client, len: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), s: () => mmUnits(view, canvas),
      extent: () => extentOf(view, canvas), name: () => kw('mk.view.' + kind, { name: window.bimcraftViews?.api?.anyName?.(key) || '' }) };
  }
  /** View units in a paper millimetre at the zoom on screen. */
  const mmUnits = (view, n) => { const b = n.getBoundingClientRect(), a = view(b.left, b.top), c = view(b.left + 100, b.top); return a && c ? Math.hypot(c[0] - a[0], c[1] - a[1]) / 100 * PX_MM : 1; };
  const extentOf = (view, n) => { const b = n.getBoundingClientRect(), a = view(b.left, b.top), c = view(b.right, b.bottom); return a && c ? [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1])].map(Math.round) : null; };
  const mine = (h) => shown().filter((m) => (h.world ? m.anchor.world : m.anchor.view === h.key));

  // ---- drawing on screen ----
  const overlays = new Map();   // host id → { svg, sig }
  const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
  /** Items in screen pixels (y up) → SVG nodes. */
  function svgOf(items, ox = 0, oy = 0) {
    const X = (v) => (v - ox).toFixed(1), Y = (v) => (-v - oy).toFixed(1);
    return items.map((it) => {
      if (it.t === 'line') return S('polyline', { fill: 'none', stroke: it.color, 'stroke-width': it.px, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', points: it.pts.map((q) => X(q[0]) + ',' + Y(q[1])).join(' ') });
      if (it.t === 'fill') return S('path', { fill: it.color, d: it.polys.map((p) => 'M' + p.map((q) => X(q[0]) + ',' + Y(q[1])).join('L') + 'Z').join('') });
      const n = S('text', { x: X(it.x), y: Y(it.y), 'font-size': it.h.toFixed(1), fill: it.color, 'font-weight': it.bold ? 700 : 400, 'text-anchor': it.align === 'left' ? 'start' : it.align === 'right' ? 'end' : 'middle' });
      n.textContent = it.s;
      return n;
    });
  }
  function screenItems(h, m) {
    const pts = m.pts.map((p) => h.client(p));
    if (pts.some((p) => !p)) return null;
    const up = pts.map(([x, y]) => [x, -y]);
    let pxMm = PX_MM, outline = up;
    if (!h.world) { const a = h.client([0, 0]), b = h.client([1000, 0]); pxMm = m.s * Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000; }
    const items = markupItems(m, { pts: outline, s: Math.max(1.5, Math.min(14, pxMm)), label: label(m) });
    for (const it of items) if (it.t === 'line') it.px = Math.max(1.5, Math.min(6, it.w * pxMm)).toFixed(2);
    return items;
  }
  function paint(force = false) {
    let list = [];
    try { list = hosts(); } catch (e) { console.error(e); }
    const alive = new Set();
    for (const h of list) {
      const draw = !!M.tool, marks = mine(h).map((m) => [m, screenItems(h, m)]).filter(([, i]) => i);
      if (M.draft && M.draft.host === h.id) { const m = preview(h); const i = m && screenItems(h, m); if (i) marks.push([m, i]); }
      if (!marks.length && !draw) continue;
      alive.add(h.id);
      const r = h.el.getBoundingClientRect(), parent = h.el.parentElement;
      let o = overlays.get(h.id);
      if (!o || !o.svg.isConnected || o.svg.parentElement !== parent) { o?.svg.remove(); o = { svg: overlay(h.id), sig: '' }; if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative'; parent.append(o.svg); overlays.set(h.id, o); }
      o.host = h;
      const p = parent.getBoundingClientRect(), place = [r.left - p.left - parent.clientLeft + parent.scrollLeft, r.top - p.top - parent.clientTop + parent.scrollTop, r.width, r.height].map((v) => v.toFixed(1));
      const sig = JSON.stringify([place, r.left.toFixed(1), r.top.toFixed(1), draw, M.sel, marks.map(([m, i]) => [m.id, i])]);
      if (sig === o.sig && !force) continue;
      o.sig = sig;
      Object.assign(o.svg.style, { left: place[0] + 'px', top: place[1] + 'px', width: place[2] + 'px', height: place[3] + 'px' });
      o.svg.classList.toggle('is-drawing', draw);
      o.svg.replaceChildren(...marks.map(([m, items]) => { const g = S('g', { class: 'bc-mk-shape' + (m.id === M.sel ? ' is-selected' : ''), 'data-mk-id': m.id, 'data-mk-kind': m.kind }); g.append(...svgOf(items, r.left, r.top)); return g; }));
    }
    for (const [id, o] of overlays) if (!alive.has(id)) { o.svg.remove(); overlays.delete(id); }
  }
  let ticking = 0;
  function tick() {
    ticking = requestAnimationFrame(tick);
    if (!M.tool && !M.draft && !overlays.size && !shown().length) return;
    paint();
  }
  if (typeof requestAnimationFrame === 'function' && !window.bimcraftLookFrame) ticking = requestAnimationFrame(tick);
  window.addEventListener('scroll', () => { if (overlays.size || M.tool) paint(); }, true);   // a scrolled view takes its drawing along at once

  // ---- pointer ----
  function overlay(id) {
    const svg = S('svg', { class: 'bc-mk-ov', 'data-mk-ov': id });
    const hostNow = () => overlays.get(id)?.host;
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    svg.addEventListener('pointerdown', (e) => {
      const h = hostNow(), hit = e.target.closest?.('[data-mk-id]')?.getAttribute('data-mk-id');
      if (!h || e.button) return;
      stop(e);
      if (!M.tool) {   // select, then drag to move
        if (!hit) return;
        const m = issueOf(hit)?.markups.find((x) => x.id === hit);
        if (!m) return;
        M.sel = hit; ST.currentIssue = issueOf(hit).guid;
        const from = h.view(e.clientX, e.clientY, m.pts[0]);
        M.drag = from ? { id: hit, from, pts: m.pts, moved: false, px: [e.clientX, e.clientY] } : null;
        renderIssues(); refreshRows(); paint(true);
      } else down(h, e);
      try { svg.setPointerCapture(e.pointerId); } catch (x) { /* the pointer is gone */ }
    });
    svg.addEventListener('pointermove', (e) => {
      const h = hostNow();
      if (!h) return;
      if (M.drag) {
        const to = h.view(e.clientX, e.clientY, M.drag.pts[0]);
        if (!to || (!M.drag.moved && Math.hypot(e.clientX - M.drag.px[0], e.clientY - M.drag.px[1]) < 4)) return;
        M.drag.moved = true;
        const tp = issueOf(M.drag.id), m = tp?.markups.find((x) => x.id === M.drag.id);
        if (m) m.pts = M.drag.pts.map((p) => p.map((v, i) => v + to[i] - M.drag.from[i]));
        paint(true);
      } else if (M.draft && M.draft.host === h.id) {
        const q = h.view(e.clientX, e.clientY, M.draft.pts[0]);
        if (!q) return;
        if (M.draft.kind === 'freehand') { if (M.draft.down && Math.hypot(e.clientX - M.draft.px[0], e.clientY - M.draft.px[1]) > 3) { M.draft.pts.push(q); M.draft.px = [e.clientX, e.clientY]; } } else M.draft.at = q;
        if (M.draft.down && Math.hypot(e.clientX - M.draft.start[0], e.clientY - M.draft.start[1]) > 6) M.draft.dragged = true;
        paint(true);
      }
    });
    svg.addEventListener('pointerup', (e) => {
      const h = hostNow();
      stop(e);
      if (M.drag) { const moved = M.drag.moved; M.drag = null; if (moved) { const tp = issueOf(M.sel); if (tp) replace(tp, tp); changed('mk.undo.label'); renderIssues(); } return; }
      const d = M.draft;
      if (!h || !d || d.host !== h.id || !d.down) return;
      d.down = false;
      if (d.kind === 'freehand') { if (d.pts.length > 1) finish(h); else M.draft = null; }
      else if (d.dragged) { const q = h.view(e.clientX, e.clientY, d.pts[0]); if (q) { d.pts = [d.pts[0], q]; finish(h); } }
      paint(true);
    });
    svg.addEventListener('dblclick', stop);
    svg.addEventListener('click', stop);
    svg.addEventListener('wheel', (e) => {   // the view under it zooms as before
      const target = hostNow()?.el;
      if (!target) return;
      stop(e);
      (hostNow().id === 'elev' ? target.querySelector('[data-ev-svg]') : target).dispatchEvent(new WheelEvent('wheel', e));
    }, { passive: false });
    return svg;
  }
  function down(h, e) {
    const q = h.view(e.clientX, e.clientY, M.draft?.host === h.id ? M.draft.pts[0] : null);
    if (!h.world && !h.key) { status(kw('mk.need.sheet'), true); return; }
    if (!q) { status(kw('mk.need.point'), true); return; }
    const kind = M.tool;
    if (kind === 'text' || kind === 'stamp') { M.draft = { host: h.id, kind, pts: [q] }; finish(h); return; }
    if (M.draft && M.draft.host === h.id && kind !== 'freehand') { M.draft.pts = [M.draft.pts[0], q]; finish(h); return; }   // the second click
    M.draft = { host: h.id, kind, pts: [q], at: q, down: true, dragged: false, start: [e.clientX, e.clientY], px: [e.clientX, e.clientY] };
    paint(true);
  }
  const stampWord = () => (M.stamp === 'typed' ? M.words.trim() : kw('mk.stamp.' + M.stamp));
  function build(h, pts) {
    const kind = M.draft.kind;
    const m = { id: 'mk-' + newGuid(), kind, anchor: h.world ? { world: true } : { view: h.key }, pts: h.world && kind === 'cloud' && pts.length === 2 ? h.corners(pts[0], pts[1]) : pts,
      text: kind === 'stamp' ? stampWord() : M.words.trim(), author: authorOf() || accountName() || 'BimCraft', date: nowIso(), color: M.color, s: h.world ? 1 : h.s() };
    if (kind === 'dimcheck') m.len = h.len(pts[0], pts[pts.length - 1]);
    return m;
  }
  function preview(h) {
    const d = M.draft, pts = d.kind === 'freehand' ? d.pts : [d.pts[0], d.at || d.pts[0]];
    return pts.length < 2 ? null : { ...build(h, pts), id: 'draft' };
  }
  function finish(h) {
    const d = M.draft, tp = current();
    if (!tp) { M.draft = null; status(kw('mk.need.issue'), true); return; }
    if ((d.kind === 'text' && !M.words.trim()) || (d.kind === 'stamp' && !stampWord())) { M.draft = null; status(kw('mk.need.words'), true); return; }
    const m = build(h, d.pts);
    M.draft = null;
    let next = { ...tp, markups: [...(tp.markups || []), m] };
    M.hidden.delete(tp.guid); M.hideAll = false;
    // a view of the issue for this view, made with the first markup drawn on it
    let view = h.world ? null : next.viewpoints.find((v) => v.view2d?.key === h.key);
    if (!h.world && !view) {
      view = { ...captureViewpoint(), snapshot: null, view2d: { key: h.key, extent: h.extent(), name: h.name() } };
      next = { ...next, viewpoints: [...next.viewpoints, view] };
    }
    replace(tp, next);
    M.words = '';
    changed('mk.undo.label'); renderIssues(); refreshRows();
    status(kw('mk.added', { title: tp.title || '' }));
    if (view) setTimeout(() => picture2d(h.key).then((png) => { if (png) { setPicture(view.guid, png); renderIssues(); } }), 120);
  }
  const setPicture = (guid, png) => { for (const tp of ST.issues) for (const v of tp.viewpoints) if (v.guid === guid) v.snapshot = png; };

  // ---- pictures with the markups drawn in ----
  const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const svgImage = (node, w, h) => {
    node.setAttribute('xmlns', NS); node.setAttribute('width', w); node.setAttribute('height', h); node.removeAttribute('style');
    return loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(node)));
  };
  const png = (canvas) => Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (c) => c.charCodeAt(0));
  async function compose(base, markups, w, h) {
    const k = Math.min(1, 1200 / w), out = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) }), g = out.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
    if (base) g.drawImage(base, 0, 0, out.width, out.height);
    const top = S('svg', { viewBox: `0 0 ${w} ${h}` });
    top.append(...markups);
    g.drawImage(await svgImage(top, out.width, out.height), 0, 0);
    return png(out);
  }
  /** The open 2D view `key` as a picture with its markups; null when it is not on screen. */
  async function picture2d(key) {
    try {
      const h = hosts().find((x) => x.key === key);
      if (!h) return null;
      const r = h.el.getBoundingClientRect();
      let base = null;
      if (h.id === 'plan') base = h.el;
      else {
        const src = h.id === 'sheet' ? h.el : h.el.querySelector('[data-ev-svg]'), copy = src.cloneNode(true);
        if (h.id === 'elev') {   // its look comes from the page's style sheet: written onto the copy
          const from = src.querySelectorAll('*'), to = copy.querySelectorAll('*');
          from.forEach((n, i) => { const c = getComputedStyle(n); for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family', 'vector-effect']) to[i].style.setProperty(p, c.getPropertyValue(p)); });
        }
        base = await svgImage(copy, r.width, r.height);
      }
      const marks = mine(h).flatMap((m) => svgOf(screenItems(h, m) || [], r.left, r.top));
      return await compose(base, marks, r.width, r.height);
    } catch (e) { console.warn('issue markups: the picture could not be made:', e); return null; }   // i18n-ignore: a console note
  }
  /** A camera view's picture with the 3D markups drawn in; the camera is put back. */
  async function picture3d(vp, markups) {
    const v = ST.viewer, world = markups.filter((m) => m.anchor.world);
    if (!v || !vp.camera || (vp.snapshot && !world.length) || v.canvas.getBoundingClientRect().width < 8) return null;
    const taken = threeDHost({ ST, frameC }).at(vp.camera, () => {
      const h = threeDHost({ ST, frameC }), r = v.canvas.getBoundingClientRect(), url = v.snapshot();
      return { url, r, marks: world.flatMap((m) => svgOf(screenItems(h, m) || [], r.left, r.top)) };
    });
    try { return await compose(await loadImage(taken.url), taken.marks, taken.r.width, taken.r.height); } catch (e) { console.warn('issue markups: the picture could not be made:', e); return null; }   // i18n-ignore: a console note
  }
  /** Before BCF is written: every view has its picture, with the markups drawn in. */
  async function pictures(topics) {
    for (const tp of topics) {
      for (const vp of tp.viewpoints) {
        if (vp.view2d) {
          if (vp.snapshot) continue;
          const open = await showView(vp.view2d);
          if (!open) continue;
          await new Promise((ok) => setTimeout(ok, 700));
          const made = await picture2d(vp.view2d.key);
          closeView(vp.view2d);
          if (made) { vp.snapshot = made; setPicture(vp.guid, made); }
        } else if (!vp.snapshot || (tp.markups || []).some((m) => m.anchor.world)) {
          const made = await picture3d(vp, tp.markups || []);
          if (made) { vp.snapshot = made; setPicture(vp.guid, made); }
        }
      }
    }
  }

  // ---- an issue's 2D view ----
  async function showView({ key, extent }) {
    const [kind, ref] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (kind === 'sheet') {
      const views = window.bimcraftViews;
      if (!views?.api?.openSheet) return false;
      views.api.render?.();   // the sheets are read from the model again
      if (!views.state.sheets.some((x) => x.id === ref)) return false;
      views.api.openSheet(ref);
      return true;
    }
    if (kind === 'elevation' || kind === 'section') {
      ST.modelUi?.show?.(true);
      window.bimcraftElevEdit?.open(key);
      return !!window.bimcraftElevEdit?.state.dlg;
    }
    const level = ST.modelUi?.levelByGuid?.(ref);
    if (level === null || level === undefined) return false;
    window.bimcraftElevEdit?.close?.();
    ST.modelUi.show(true);
    ST.modelUi.setViewKind?.(kind);
    if (extent) ST.modelUi.centerPlan(level, [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2], Math.max(1000, Math.max(extent[2] - extent[0], extent[3] - extent[1]) / 2));
    else ST.modelUi.ensurePlan(level);
    return true;
  }
  function closeView({ key }) { if (key.startsWith('sheet:')) sheetStage()?.closest('[data-sh-dialog]')?.close?.(); }

  /** A view captured while a section or elevation is open, or with the plan alone on screen, is that 2D view. */
  function capture2d(vp) {
    const h = hosts().find((x) => x.id === 'elev' && x.key) || (ST.modelUi?.planOnly?.() ? hosts().find((x) => x.id === 'plan') : null);
    if (!h) return vp;
    const view = { ...vp, snapshot: null, view2d: { key: h.key, extent: h.extent(), name: h.name() } };
    setTimeout(() => picture2d(h.key).then((png) => { if (png) { setPicture(view.guid, png); renderIssues(); } }), 120);
    return view;
  }

  // ---- what printing and CAD output take ----
  setMarkupSource(() => (M.print ? { markups: shown(), label } : null));
  /** A plan's markups as items in model mm, for planPdf, planSheet and planCad. */
  const planItems = (key) => (M.print && key ? shown().filter((m) => m.anchor.view === key).flatMap((m) => markupItems(m, { label: label(m) })) : []);

  const api = {
    row, refreshRows, planItems, capture2d, showView, pictures, save, load, setTool, remove, edit, picture2d,
    state: M, paint,
    /** The sheet dialog drew its sheet. */
    sheetDrawn(stage, D, views) { stage.dataset.shId = D.id || ''; stage.dataset.shName = (D.number || '') + (D.title ? ' ' + D.title : ''); stage.bcViews = views; },
    hostList: () => hosts().map((h) => ({ id: h.id, key: h.key || null })),
    client: (hostId, p) => hosts().find((h) => h.id === hostId)?.client(p) || null,
    stop: () => cancelAnimationFrame(ticking),
    count: () => ST.issues.reduce((n, x) => n + (x.markups?.length || 0), 0),
    hit3d: (x, y) => !!threeDHost({ ST, frameC })?.view(x, y),
    all: () => ST.issues.flatMap((x) => x.markups || []),
  };
  window.bimcraftIssueMarkups = api;
  return api;
}
