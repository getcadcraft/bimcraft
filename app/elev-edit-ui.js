/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-edit-ui.js — edit in an elevation or a section (0.9 SU.1123, session `bim-views-09`), through model-ui.js `extend()`.
 * 0.12 FX.612: an elevation or a section is a VIEW in the plan pane, like a floor plan: a row in the Project browser, its Edit button
 * [data-pb-elevedit=<view key>] and a click on its mark in a floor plan open it in a region [data-ev-dialog] (data-ev-key) laid over the plan,
 * under the model bar, with no pop-up (the old name is kept for the tests). Back to the plan [data-ev-close], a plan row, another level,
 * the plan / ceiling plan switch or a drawing tool close it. The default four elevations have marks on every floor plan (scene() below).
 * The view is the drawing the sheets show, and over it what can be changed:
 *   Select and move [data-ev-tool=select]  drag a wall along the view [data-ev-wall=<GlobalId>], a door or window along its wall and
 *                                          a window up or down [data-ev-opening], a level line up or down [data-ev-level], a note
 *                                          [data-ev-note]; Delete [data-ev-delete] removes the picked one
 *   Wall [data-ev-tool=wall]               sections only: two clicks along the section's plane, on the level under the first click
 *   Door / Window [data-ev-tool=door|window] a click on a wall that faces the view places one there (a window at that height)
 *   Note [data-ev-tool=note]               a click, then the words [data-ev-notetext]: kept in the file, drawn on the view's sheets
 *   Level [data-ev-tool=level]             a click at a height: a new level there, as tall as the gap to the level above
 *   Dimension [data-ev-tool=dim]           two clicks (they catch wall, opening and level edges): a horizontal or vertical dimension
 *                                          [data-ev-dim=<id>], kept in the file and drawn on the view's sheets; pick it and Delete
 * Every change is one undo step (Ctrl+Z works with the panel open); the panel draws again when the model has reloaded.
 * The ops are elev-edit.js. Test hook: window.bimcraftElevEdit = { state, open, close }.
 *
 * walls-shape-10 (WT.6): other modules add to the panel through plug(p) (wall-shape-view-ui.js: profile grips, wall openings, slant,
 * attach top / base, and a wall's own face view `wall:<GlobalId>`). A plug-in may give: frame(key, snap) → a frame for a key of its
 * own (with items(snap)), name(key), buttons(kit) → toolbar buttons, panel() → an element under the toolbar, hint(tool) → words,
 * bounds(b), draw(kit), down(p, e) / move(p, e) / up(e) / dblclick(p, e) / context(p, e) / remove() / escape() → true when it took it.
 */
import { frameOf, viewItemsOf, moveWallInView, moveOpeningInView, moveLevelInView, wallInView, openingInView, levelInView, readViewDims, addViewDim, removeViewDim, snapTargets, snapTo, readViewNotes, addViewNote, changeViewNote, removeViewNote, removeViewItems } from './elev-edit.js';
import { readCallouts } from './views-model.js';   // MW.1486
import { annoState, applyAnnoOnlyView, viewBoxPick, FADE_GREY } from './anno-only.js';   // MW.77: Annotations only in a section or elevation
import { removeWalls, removeOpenings, snapshotModel } from './model-ops.js';
import { hostedOf } from './wall-host.js';   // MW.1653
import { askHosted } from './delete-guard-ui.js';
import { readSectionLines, elevationMarkerOf } from './res-sheets.js';
import { elevationDirs } from './res-views.js';
import { FLOOD_INK } from './comforts-views.js';   // MW.577
import { viewHidden } from './design-options.js';   // MW.286
import { viewSettings } from './scope-views.js';
import { ModelWriter } from './model-write.js';
import { fmtLen } from './model-units.js';
import { altOf, withAlt, wordsIn, sayOnce } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { viewDimUnits } from './view-dim-units.js';
import { el } from './ui-util.js';
import { setViewHand } from './pens.js';
import { lookFaces, lookFill } from './looks.js';   // MW.63: the look this view shows
import { HAND_KEYS, handSegStrokes, handStrokes, passLook } from './hand-lines.js';
import { handContext } from './hand-views.js';   // MW.69: an elevation or a section drawn by hand
import { followed, sets } from './kind-template-store.js';   // MW.289: a view template can set the line style

const CSS = `.bc-ev-host { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; top: 0; display: flex; flex-direction: column; gap: .35rem; padding: .5rem .75rem .6rem; overflow: auto; scrollbar-gutter: stable; color: var(--ink); background: var(--sheet, #fff); }
.bc-ev-host.is-framed > .bc-h, .bc-ev-host.is-framed > .bc-h + .bc-ev-bar ~ .bc-muted:not(.bc-ev-hintrow) { display: none; }
.bc-ev-host.is-framed > .bc-ev-stage { position: absolute; min-height: 0; border: 0; }
.bc-ev-host.is-framed > .bc-ev-bar, .bc-ev-host.is-framed > .bc-ev-hintrow { position: relative; z-index: 2; margin-right: 8rem; }
.bc-ev-host.is-framed > .bc-ev-bar > :not(button), .bc-ev-host.is-framed > .bc-ev-bar ~ :not(.bc-ev-hintrow):not(.bc-ev-stage):not(.bc-ev-notebox):not(.bc-vp-off) { display: none; }
.bc-ev-host > .bc-h { margin: 0; font-size: var(--fs-md, 1rem); }
.bc-plan.is-ev-view .bc-mb-tools, .bc-plan.is-ev-view .bc-modelbar > .bc-modelbar-row:not(.bc-mb-groups) { display: none; }   /* the plan's drawing tools wait while a view is shown: the bar keeps its View group */
.bc-ev-hintrow { margin: 0; height: 2.9em; overflow: auto; flex: none; }
.bc-ev-host > * { flex: none; }
.bc-ev-host > .bc-ev-stage { flex: 1 1 14rem; min-height: 14rem; }
.bc-ev-notebox { display: grid; gap: .35rem; padding: .5rem; border: var(--pen-1, 1px) solid var(--line); background: var(--sheet, #fff); }
.bc-ev-notebox textarea { background: #fff; color: #111; }
.bc-ev-bar { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; margin-bottom: .4rem; }
.bc-ev-stage:focus { outline: none; }
.bc-ev-stage { border: var(--pen-1, 1px) solid var(--line); background: var(--sheet, #fff); position: relative; touch-action: none; }
.bc-ev-stage svg { width: 100%; height: 100%; display: block; }
.bc-ev-stage .ev-ln { stroke: var(--ink, #111); fill: none; vector-effect: non-scaling-stroke; stroke-width: 1; }
.bc-ev-stage .ev-cut { fill: var(--ink-2, #666); opacity: .45; }
.bc-ev-stage .ev-trim-hatch { fill: none; stroke: var(--ink, #222); stroke-width: 1; vector-effect: non-scaling-stroke; }
.bc-ev-stage .ev-hit { fill: transparent; stroke: transparent; vector-effect: non-scaling-stroke; stroke-width: 2; cursor: move; }
.bc-ev-stage .ev-hit:hover, .bc-ev-stage .ev-hit[aria-selected="true"] { stroke: var(--action); fill: color-mix(in srgb, var(--action) 10%, transparent); }
.bc-ev-stage .ev-lv { stroke: var(--ink-2, #666); stroke-dasharray: 6 3; vector-effect: non-scaling-stroke; }
.bc-ev-stage .ev-lvhit { stroke: transparent; stroke-width: 10; vector-effect: non-scaling-stroke; cursor: ns-resize; }
.bc-ev-stage .ev-lvhit:hover, .bc-ev-stage .ev-lvhit[aria-selected="true"] { stroke: color-mix(in srgb, var(--action) 35%, transparent); }
.bc-ev-stage .ev-ghost { fill: none; stroke: var(--action); stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
.bc-ev-stage text { font-family: var(--font, sans-serif); fill: var(--ink, #111); }
.bc-ev-stage .ev-notehit { cursor: move; }
.bc-ev-stage .ev-dimln { stroke: var(--ink-2, #666); vector-effect: non-scaling-stroke; stroke-width: 1; }
.bc-ev-stage .ev-dimhit { stroke: transparent; stroke-width: 10; vector-effect: non-scaling-stroke; cursor: pointer; }
.bc-ev-stage .ev-dim[aria-selected="true"] .ev-dimln { stroke: var(--action); stroke-width: 2; }
.bc-ev-stage svg.ev-ao-fade .ev-ln { stroke: ${FADE_GREY}; }
.bc-ev-stage .ev-st-fade { stroke: ${FADE_GREY}; fill: none; vector-effect: non-scaling-stroke; stroke-width: 1; }
.bc-ev-stage svg.ev-ao-fade .ev-cut { fill: ${FADE_GREY}; opacity: 1; }
.bc-ev-stage text.ev-picked { fill: var(--action); font-weight: 700; }
.bc-ev-stage svg { user-select: none; }`;

export function mountElevEdit(modelUi) {
  if (typeof document !== 'undefined' && !document.getElementById('bc-ev-css')) { const st = document.createElement('style'); st.id = 'bc-ev-css'; st.textContent = CSS; document.head.append(st); }
  const R = { key: null, dlg: null, tool: 'select', sel: null, drag: null, a: null, F: null, items: null, view: null, notes: [], dims: [] };
  let A = null;
  const plugins = [];   // walls-shape-10: see the header
  const plugged = (fn, ...a) => { for (const p of plugins) { try { const r = p[fn]?.(...a); if (r) return r; } catch (e) { console.error(e); } } return null; };
  const t = (...a) => A.t(...a);
  const W = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const icon = (c) => el('i', { className: 'bi ' + c, 'aria-hidden': 'true' });
  const NS = 'http://www.w3.org/2000/svg';
  const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };
  const L = (mm) => fmtLen(mm, A.units());

  function frame() {
    const w = W(), snap = A.S.data || (A.ed() ? snapshotModel(A.ed()) : null);
    if (!w || !snap) return null;
    let sections = [];
    try { sections = readSectionLines(w); } catch (e) { sections = []; }
    let callouts = [];
    if (String(R.key).startsWith('callout:')) { try { callouts = readCallouts(w); } catch (e) { callouts = []; } }   // MW.1486
    return { F: plugged('frame', R.key, snap) || frameOf(R.key, { levels: snap.levels, sections, callouts }), snap, w };
  }
  const hiddenHere = (w) => { try { return viewHidden(w, viewSettings(w, R.key).designChoice); } catch (e) { return new Set(); } };
  /** MW.286: walls and openings of a design option this view does not show are not drawn over it or picked in it. */
  function shownItems(items, w) {
    const gone = hiddenHere(w);
    return gone.size ? { ...items, walls: items.walls.filter((x) => !gone.has(x.guid)), openings: items.openings.filter((o) => !gone.has(o.guid) && !gone.has(o.wall)) } : items;
  }
  /** MW.1486: what a callout's frame holds: walls and openings that reach into it, cut to it, and the levels inside it. */
  function framedItems(items, b) {
    const cut = (o) => (o.x1 > b.x0 && o.x0 < b.x1 && o.y1 > b.y0 && o.y0 < b.y1 ? { ...o, x0: Math.max(o.x0, b.x0), x1: Math.min(o.x1, b.x1), y0: Math.max(o.y0, b.y0), y1: Math.min(o.y1, b.y1) } : null);
    return { ...items, walls: items.walls.map(cut).filter(Boolean), openings: items.openings.map(cut).filter(Boolean), levels: items.levels.filter((l) => l.y >= b.y0 && l.y <= b.y1) };
  }
  /** The drawing of the view: the same projection the sheets use (res-ui.js sheetInput). */
  function viewOf() {
    const input = A.ask('sheetInput');
    if (!input) return null;
    const [kind, ref] = [R.key.slice(0, R.key.indexOf(':')), R.key.slice(R.key.indexOf(':') + 1)];
    const found = ((kind === 'callout' ? input.projCallouts : kind === 'elevation' ? input.elevations : input.sections) || []).find((x) => x.ref === ref);   // MW.1486
    const ph = A.ask('phaseScreen');   // MW.548: the Phases section's view, else the elevation's or section's own
    const raw = plugins.some((p) => { try { return p.uncropped?.(R.key); } catch (e) { return false; } });   // MW.1043: Crop is on: the whole drawing, never given to the sheets
    return (ph && found?.viewFor ? found.viewFor(ph.view, ph.pale) : raw && found?.uncropped ? found.uncropped() : found?.view) || null;
  }
  /** MW.69: this view's Line style and Strength in its bar. */
  function syncHand() {
    const hs = R.dlg?.querySelector('[data-ev-hand]'), hr = R.dlg?.querySelector('[data-ev-handstr]'), w = W();
    if (!hs || !w) return;
    const tpl = followed(w, R.key), by = tpl && sets(tpl, 'hand') ? tpl : null;   // MW.289
    const h = by ? by.settings.hand : handContext(w).hands.get(R.key) || null, on = !!h && h.hand !== 'ruled';
    hs.value = on ? h.hand : '';
    hr.value = String(Math.round((on ? h.strength : 0.6) * 100)); hr.disabled = !on || !!by;
    hs.disabled = !!by; hs.title = hr.title = by ? t('model.vt.mark', { name: by.name }) : t('model.pens.hand.strength');
  }
  function handControls() {
    const hs = el('select', { className: 'bc-mb-select field-cc', 'data-ev-hand': '', 'aria-label': t('model.pens.hand') }, el('option', { value: '' }, t('model.pens.hand.ruled')), ...HAND_KEYS.map((k) => el('option', { value: k }, t('model.pens.hand.' + k))));
    const hr = el('input', { type: 'range', min: 0, max: 100, step: 5, value: 60, 'data-ev-handstr': '', 'aria-label': t('model.pens.hand.strength'), title: t('model.pens.hand.strength') });
    const put = (h) => { if (commit(setViewHand(R.key, h), t('model.pens.hand'))) draw(); };
    hs.addEventListener('change', () => put(hs.value ? { hand: hs.value, strength: Number(hr.value) / 100 } : null));
    hr.addEventListener('change', () => { if (hs.value) put({ hand: hs.value, strength: Number(hr.value) / 100 }); });
    return el('label', { className: 'bc-ev-hand' }, el('span', {}, t('model.pens.hand')), ' ', hs, ' ', hr);
  }
  const hint = (k, fill) => { const h = R.dlg?.querySelector('[data-ev-hint]'); if (h) h.textContent = t(k, fill); };
  const toolHint = () => { const own = plugged('hint', R.tool); if (own) { const h = R.dlg?.querySelector('[data-ev-hint]'); if (h) h.textContent = own; } else hint('model.ev.hint.' + R.tool); };
  function commit(o, label) {
    let why = null;
    try { A.commit(o, { label, verb: t('model.verb.changed'), onError: (e, w) => { why = w; } }); } catch (e) { why = e.key ? t(e.key) : String(e.message || e); }
    if (why) { hint('model.ev.refused', { why }); A.host.status(why, true); }
    return !why;
  }
  /** MW.77: the view's Annotations only state (session only; a wall's own face view has none). */
  const ao = () => annoState(R.key && /^(elevation|section):/.test(R.key) ? R.key : null);
  /** MW.77: is this one of the things a box took? */
  const boxed = (kind, id) => !!R.sel?.many?.[kind].includes(id);
  function draw() {
    if (!R.dlg) return;
    const fr = frame();
    if (!fr?.F) { hint('model.ev.gone'); return; }
    R.F = fr.F; R.items = fr.F.items ? fr.F.items(fr.snap) : shownItems(viewItemsOf(fr.F, fr.snap), fr.w); R.view = fr.F.items ? null : viewOf();
    if (String(R.key).startsWith('callout:') && R.view?.bounds) R.items = framedItems(R.items, R.view.bounds);   // MW.1486: only the framed part
    const detail = !!R.view?.fromDetail;   // FX.854: a detail file's drawing: the model's own elements are not seen here, so they are not picked or drawn in it
    if (detail) R.items = { ...R.items, walls: [], openings: [] };
    R.notes = readViewNotes(fr.w, R.key); R.dims = readViewDims(fr.w, R.key);
    const svg = R.dlg.querySelector('[data-ev-svg]');
    const b = { ...(R.view?.bounds || (() => { const xs = R.items.walls.flatMap((x) => [x.x0, x.x1]), ys = R.items.walls.flatMap((x) => [x.y0, x.y1]); return xs.length ? { x0: Math.min(...xs) - 1000, x1: Math.max(...xs) + 1000, y0: Math.min(0, ...ys) - 1000, y1: Math.max(...ys) + 1000 } : { x0: -5000, x1: 5000, y0: -1000, y1: 6000 }; })()) };
    // dimensions and notes can sit outside the building: the panel's view grows to show them (a dimension's line stands out from what it measures)
    const room = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.05 + 300;
    for (const dm of R.dims) { for (const q of [dm.a, dm.b]) { b.x0 = Math.min(b.x0, q[0] - room); b.x1 = Math.max(b.x1, q[0] + room); b.y0 = Math.min(b.y0, q[1] - room); b.y1 = Math.max(b.y1, q[1] + room); } }
    for (const n of R.notes) { b.x0 = Math.min(b.x0, n.x - room); b.x1 = Math.max(b.x1, n.x + room * 4); b.y0 = Math.min(b.y0, n.y - room); b.y1 = Math.max(b.y1, n.y + room); }
    for (const p of plugins) { try { p.bounds?.(b); } catch (e) { console.error(e); } }
    // MW.577: the flood lines the sheets draw for this view (rsu-sheets.js); the view on screen grows to show them
    const floods = ((R.F.kind === 'unrolled' ? A.ask('sheetInput')?.unrolled?.find((x) => 'unrolled:' + x.ref === R.key)?.view : R.view)?.notes || []).filter((n) => n.t === 'flood');
    if (!R.view?.crop) for (const n of floods) { b.y0 = Math.min(b.y0, n.y); b.y1 = Math.max(b.y1, n.y); }
    const pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.06 + 500;
    const vb = [b.x0 - pad, -(b.y1 + pad), b.x1 - b.x0 + 2 * pad, b.y1 - b.y0 + 2 * pad];
    // MW.1529: framed in a placed view on a sheet: exactly its part of the drawing, turned as it is placed
    const F = R.framed, turned = F?.turn ? 'rotate(' + (-F.turn) + ' ' + F.mid[0] + ' ' + (-F.mid[1]) + ')' : null;
    if (F) vb.splice(0, 4, F.mid[0] - F.span / 2, -F.mid[1] - F.height / 2, F.span, F.height);
    svg.setAttribute('viewBox', vb.join(' '));
    R.vb = vb;
    const Y = (y) => -y;
    const g = S('g');
    let d = '';
    const LV = R.key ? globalThis.bimcraftViewLooks?.legendFor?.(R.key) : null;   // MW.63: a look on: the faces seen (far to near) and the cut in the look's colour, under the lines
    for (const f of lookFaces(R.view, LV)) g.append(S('path', { class: 'ev-look', 'data-ev-look': '', fill: f.color, 'fill-rule': 'evenodd', stroke: 'none', 'pointer-events': 'none', d: f.polys.map((p) => 'M' + p.map((q) => q[0].toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L') + 'Z').join('') }));
    // MW.77: what this view draws, reduced while Annotations only is on; the door, window and finish tools still find the walls they work on
    const st = ao(), on = st.mode !== 'off', modelTool = on && R.tool !== 'select';
    const parts = applyAnnoOnlyView({ lines: R.view?.lines || [], cuts: R.view?.cuts || [], walls: R.items.walls, openings: R.items.openings, levels: R.items.levels, notes: R.notes, dims: R.dims }, st);
    if (modelTool) { parts.walls = R.items.walls; parts.openings = R.items.openings; }
    if (on && (R.sel?.wall || R.sel?.opening)) R.sel = null;
    if (detail && R.sel && !['dim', 'note', 'level', 'many', 'draft', 'vmark', 'symbol'].some((k) => R.sel[k])) R.sel = null;   // FX.854: Delete must not take what is not seen
    svg.classList.toggle('ev-ao-fade', st.mode === 'fade');
    if (on) { svg.dataset.evAo = st.mode; svg.dataset.evAoKind = st.kind; } else { delete svg.dataset.evAo; delete svg.dataset.evAoKind; }
    // MW.760: the sun's shadow on the faces seen, under the lines (sun-shadows-views.js)
    const SH = R.view?.sunShadow;
    if (SH?.loops?.length) { const gray = Math.round(255 * (1 - SH.tone / 100)); g.append(S('path', { class: 'ev-sun', 'data-ev-sun': '', 'pointer-events': 'none', stroke: 'none', fill: 'rgb(' + gray + ',' + gray + ',' + gray + ')', d: SH.loops.map((p) => 'M' + p.map((q) => q[0].toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L') + 'Z').join('') })); }
    // MW.69: drawn by hand (view.hand, the same strokes and seed as the sheets): lines and cut outlines; the cut's fill stays ruled
    const H = R.view?.hand ? { ...R.view.hand, paper: 1 / (R.view.scale > 0 ? R.view.scale : 50) } : null;
    const cued = new Map();   // MW.685: depth cueing: one path a shade, fainter lines first
    const half = new Map();   // MW.486: this view's halftone lines (l[6]), in the shared light gray, under the others
    if (!H) for (const l of parts.lines) if (l[6]) half.set(l[5], (half.get(l[5]) || '') + 'M' + l[0].toFixed(1) + ' ' + Y(l[1]).toFixed(1) + 'L' + l[2].toFixed(1) + ' ' + Y(l[3]).toFixed(1));
    for (const [sh, dd] of half) g.append(S('path', { class: 'ev-ln', 'data-ev-halftone': '', d: dd, style: 'stroke:' + FADE_GREY + ';stroke-opacity:' + sh }));
    if (!H) for (const l of parts.lines) {
      if (l[6]) continue;
      const seg = 'M' + l[0].toFixed(1) + ' ' + Y(l[1]).toFixed(1) + 'L' + l[2].toFixed(1) + ' ' + Y(l[3]).toFixed(1);
      if (l[5] === undefined) d += seg; else cued.set(l[5], (cued.get(l[5]) || '') + seg);
    }
    for (const [sh, dd] of [...cued].sort((a, b) => a[0] - b[0])) g.append(S('path', { class: 'ev-ln', 'data-ev-cue': sh, d: dd, style: 'stroke-opacity:' + sh }));
    // MW.706: a material's surface pattern on the faces seen, under the lines
    for (const sp of R.view?.surfaces || []) { let ds = ''; for (let i = 0; i + 3 < sp.segs.length; i += 4) ds += 'M' + sp.segs[i].toFixed(1) + ' ' + Y(sp.segs[i + 1]).toFixed(1) + 'L' + sp.segs[i + 2].toFixed(1) + ' ' + Y(sp.segs[i + 3]).toFixed(1); if (ds) g.append(S('path', { class: 'ev-sf', 'data-ev-surface': sp.side, 'data-ev-surface-guid': sp.guid, d: ds, style: 'stroke:' + sp.color + ';fill:none;stroke-width:1;vector-effect:non-scaling-stroke;pointer-events:none' })); }
    if (d) g.append(S('path', { class: 'ev-ln', d }));
    // MW.622: linked models as their look says in this view: lines and cut outlines, each group in its pen
    for (const gp of R.view?.linkLines || []) { let dd = ''; for (const l of gp.lines) dd += 'M' + l[0].toFixed(1) + ' ' + Y(l[1]).toFixed(1) + 'L' + l[2].toFixed(1) + ' ' + Y(l[3]).toFixed(1); if (dd) g.append(S('path', { class: 'ev-link', 'data-ev-link': gp.name, 'data-ev-link-kind': gp.kind, d: dd, style: 'fill:none;vector-effect:non-scaling-stroke;stroke:' + (gp.pale ? '#c9cdd2' : gp.color || 'currentColor') + ';stroke-width:' + (gp.mm ? Math.max(1, gp.mm * 4).toFixed(2) : gp.pale ? 1 : 1.25) })); }
    for (const gp of R.view?.linkCuts || []) for (const lp of gp.loops) { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); if (q.length > 2) g.append(S('polygon', { class: 'ev-link', 'data-ev-link': gp.name, 'data-ev-link-kind': gp.kind, points: q.map((p) => p[0].toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), style: 'fill:none;vector-effect:non-scaling-stroke;stroke:' + (gp.pale ? '#c9cdd2' : gp.color || 'currentColor') + ';stroke-width:' + (gp.mm ? Math.max(1, gp.mm * 4).toFixed(2) : gp.pale ? 1 : 2) })); }
    // MW.623: Structure, fade others (load-bearing.js applyStructureView): what carries no load, thin grey, no fill
    let df = '';
    for (const l of R.view?.fadedLines || []) df += 'M' + l[0].toFixed(1) + ' ' + Y(l[1]).toFixed(1) + 'L' + l[2].toFixed(1) + ' ' + Y(l[3]).toFixed(1);
    if (df) g.append(S('path', { class: 'ev-st-fade', 'data-ev-structure-faded': '', d: df }));
    for (const c of R.view?.fadedCuts || []) for (const lp of c.loops || []) {
      const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]);
      if (q.length > 2) g.append(S('polygon', { class: 'ev-st-fade', 'data-ev-structure-faded': '', points: q.map((p) => p[0].toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ') }));
    }
    for (const c of parts.cuts) for (const lp of c.loops || []) {
      const pts = [];
      // walls-shape-10: a cut's loop comes as points [[x, y]…] (res-views.js chain) or as flat numbers; a section that cut a wall threw here
      if (Array.isArray(lp[0])) for (const q of lp) pts.push(q[0].toFixed(1) + ',' + Y(q[1]).toFixed(1));
      else for (let i = 0; i + 1 < lp.length; i += 2) pts.push(lp[i].toFixed(1) + ',' + Y(lp[i + 1]).toFixed(1));
      const shown = c.ht || c.seeAlpha != null;   // MW.486
      if (pts.length > 2) g.append(S('polygon', { class: 'ev-cut', points: pts.join(' '), ...(shown ? { 'data-ev-shown': c.ht ? 'halftone' : 'seethrough', style: (c.ht ? 'fill:' + FADE_GREY + ';stroke:' + FADE_GREY + ';' : '') + (c.seeAlpha != null ? 'fill-opacity:' + c.seeAlpha + ';stroke-opacity:' + c.seeAlpha : '') } : lookFill(LV, c.key) ? { style: 'fill:' + lookFill(LV, c.key), 'data-ev-look-cut': '' } : {}) }));
    }
    // MW.624: a swept trim or a drawn-profile member cut by the section: its hatch by material over the cut shape
    for (const c of parts.cuts) if (c.trim) for (const ly of c.layers || []) {
      let dh = '';
      for (let i = 0; i + 3 < (ly.hatch || []).length; i += 4) dh += 'M' + ly.hatch[i].toFixed(1) + ' ' + Y(ly.hatch[i + 1]).toFixed(1) + 'L' + ly.hatch[i + 2].toFixed(1) + ' ' + Y(ly.hatch[i + 3]).toFixed(1);
      if (dh) g.append(S('path', { class: 'ev-trim-hatch', 'data-ev-trim-hatch': '', d: dh }));
    }
    if (H) {
      const draw = (strokes, w, shade = 1, ht = false) => {
        for (const pass of [0, 1]) {
          const P = passLook(H.hand, pass), dd = strokes.filter((s) => s.pass === pass).map((s) => 'M' + s.pts.map((q) => q[0].toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L')).join('');
          if (dd) g.append(S('path', { class: 'ev-ln', 'data-ev-handln': '', d: dd, style: 'stroke-width:' + (w * P.wMul).toFixed(2) + ';opacity:' + (P.alpha * shade).toFixed(2) + (ht ? ';stroke:' + FADE_GREY : '') }));
        }
      };
      for (const ht of [true, false]) for (const sh of new Set(parts.lines.filter((l) => !!l[6] === ht).map((l) => l[5] ?? 1))) draw(parts.lines.filter((l) => !!l[6] === ht && (l[5] ?? 1) === sh).flatMap((l) => handSegStrokes(l.slice(0, 4), H)), 1, sh, ht);   // MW.685: a shade at a time
      for (const c of parts.cuts) draw((c.loops || []).flatMap((lp) => handStrokes(Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]), true, H)), 1.75, c.seeAlpha ?? 1, !!c.ht);
    }
    syncHand();
    const fs = Math.max(120, vb[2] / 90);
    const alt = altOf(null, fr.snap.dimAlt, A.units()), L2 = withAlt(L, alt);   // 0.13 MU.2: the second unit, as on the sheets
    for (const lv of parts.levels) {
      const span = R.F.kind === 'unrolled' ? null : A.ask('levelSpan', lv.guid, R.F.right), x1 = span ? span[0] : vb[0], x2 = span ? span[1] : vb[0] + vb[2];   // MW.656: a level shown only inside a scope box
      g.append(S('line', { class: 'ev-lv', x1, x2, y1: Y(lv.y), y2: Y(lv.y) }));
      const tx = S('text', { class: boxed('levels', lv.guid) ? 'ev-picked' : null, x: x1 + fs * 0.4, y: Y(lv.y) - fs * 0.3, 'font-size': fs }); tx.textContent = lv.name + '  ' + L2(lv.y + R.F.base); g.append(tx);
      g.append(S('line', { class: 'ev-lvhit', 'data-ev-level': lv.guid, x1, x2, y1: Y(lv.y), y2: Y(lv.y), 'aria-selected': R.sel?.level === lv.guid || boxed('levels', lv.guid) ? 'true' : 'false' }));
    }
    for (const n of floods) {   // MW.577: dashed in blue, its words at the right end (the level names stand at the left)
      g.append(S('line', { 'data-ev-flood': n.y, x1: vb[0], x2: vb[0] + vb[2], y1: Y(n.y), y2: Y(n.y), 'pointer-events': 'none', style: 'stroke:' + FLOOD_INK + ';stroke-width:1.5;stroke-dasharray:10 5;vector-effect:non-scaling-stroke' }));
      const tx = S('text', { 'data-ev-floodtext': '', x: vb[0] + vb[2] - fs * 0.4, y: Y(n.y) - fs * 0.3, 'font-size': fs, 'text-anchor': 'end', 'pointer-events': 'none', style: 'fill:' + FLOOD_INK }); tx.textContent = n.text; g.append(tx);
    }
    for (const w of parts.walls) g.append(S('rect', { class: 'ev-hit', 'data-ev-wall': w.guid, x: w.x0, y: Y(w.y1), width: Math.max(1, w.x1 - w.x0), height: Math.max(1, w.y1 - w.y0), 'aria-selected': R.sel?.wall === w.guid ? 'true' : 'false' }));
    for (const o of parts.openings) g.append(S('rect', { class: 'ev-hit', 'data-ev-opening': o.guid, 'data-ev-kind': o.kind, x: o.x0, y: Y(o.y1), width: Math.max(1, o.x1 - o.x0), height: Math.max(1, o.y1 - o.y0), 'aria-selected': R.sel?.opening === o.guid ? 'true' : 'false' }));
    for (const n of parts.notes) { const tx = S('text', { class: boxed('notes', n.id) ? 'ev-notehit ev-picked' : 'ev-notehit', 'data-ev-note': n.id, x: n.x, y: Y(n.y), 'font-size': fs * 1.1, 'font-weight': R.sel?.note === n.id ? '700' : '400' }); tx.textContent = n.text; g.append(tx); }
    const unitOf = parts.dims.length ? viewDimUnits(R.F, fr.snap, { skip: hiddenHere(fr.w) }) : null, drawing = A.units();   // 0.13 MU.3: a dimension on an element with units of its own
    for (const dm of parts.dims) {
      const horiz = dm.a[1] === dm.b[1], o = vb[2] * 0.03 * (dm.off >= 0 ? 1 : -1), tk = fs * 0.5;
      const A = horiz ? [dm.a[0], dm.a[1] + o] : [dm.a[0] - o, dm.a[1]], B = horiz ? [dm.b[0], dm.b[1] + o] : [dm.b[0] - o, dm.b[1]];
      const sel = R.sel?.dim === dm.id || boxed('dims', dm.id);
      dm.line = [A, B];   // MW.77: where its line is drawn, for the box
      const dg = S('g', { 'data-ev-dim': dm.id, class: 'ev-dim', 'aria-selected': sel ? 'true' : 'false' });
      dg.append(S('line', { class: 'ev-dimhit', x1: A[0], y1: Y(A[1]), x2: B[0], y2: Y(B[1]) }), S('line', { class: 'ev-dimln', x1: dm.a[0], y1: Y(dm.a[1]), x2: A[0], y2: Y(A[1]) }), S('line', { class: 'ev-dimln', x1: dm.b[0], y1: Y(dm.b[1]), x2: B[0], y2: Y(B[1]) }), S('line', { class: 'ev-dimln', x1: A[0], y1: Y(A[1]), x2: B[0], y2: Y(B[1]) }));
      for (const q of [A, B]) dg.append(S('line', { class: 'ev-dimln', x1: q[0] - tk, y1: Y(q[1]) + tk, x2: q[0] + tk, y2: Y(q[1]) - tk }));
      const tx = S('text', { x: (A[0] + B[0]) / 2, y: Y((A[1] + B[1]) / 2) - fs * 0.3, 'font-size': fs, 'text-anchor': 'middle', 'font-weight': sel ? '700' : '400' }); const said = { text: withAlt(unitFmt(unitOf(dm), drawing, L), alt)(dm.len), alt }; sayOnce([said]); tx.textContent = wordsIn(said, (s) => s.length * fs * 0.55, dm.len);
      dg.append(tx); g.append(dg);
    }
    for (const n of (R.view?.notes || []).filter((x) => x.t === 'match')) {   // MW.701: where this view's dependents meet, as the sheets draw it
      g.append(S('line', { class: 'ev-lv', 'data-ev-match': '', x1: n.a[0], y1: Y(n.a[1]), x2: n.b[0], y2: Y(n.b[1]), style: 'stroke-width:2;stroke:var(--ink,#111)' }));
      const at = [(n.a[0] + n.b[0]) / 2 + (n.axis === 0 ? fs : 0), (n.a[1] + n.b[1]) / 2 + (n.axis === 1 ? fs : 0)];
      const tx = S('text', { 'data-ev-matchtext': '', x: at[0], y: Y(at[1]), 'font-size': fs, 'text-anchor': 'middle', transform: n.axis === 0 ? 'rotate(-90 ' + at[0] + ' ' + Y(at[1]) + ')' : null }); tx.textContent = n.text; g.append(tx);
    }
    for (const p of plugins) if ((!on && !detail) || p.annotation || (!on && p.guides)) { try { p.draw?.({ g, vb, fs, Y }); } catch (e) { console.error(e); } }   // MW.77: what a plug-in draws is the model's
    const ghosts = S('g', { 'data-ev-ghost': '' });
    if (turned) for (const n of [g, ghosts]) n.setAttribute('transform', turned);   // MW.1529
    g.setAttribute('data-ev-world', '');
    svg.replaceChildren(g, ghosts);
    R.dlg.querySelector('[data-ev-tool="wall"]').disabled = R.F.kind !== 'section' || detail;
    for (const k of ['door', 'window', 'note', 'level', 'dim']) { const b0 = R.dlg.querySelector('[data-ev-tool="' + k + '"]'); if (b0) b0.disabled = R.F.kind === 'wall' || (detail && (k === 'door' || k === 'window')) || (R.F.kind === 'unrolled' && k !== 'note' && k !== 'dim'); }   // a wall's own face view: its shape only
    toolHint();
  }
  const at = (e) => { const svg = R.dlg.querySelector('[data-ev-svg]'), m = (svg.querySelector('[data-ev-world]') || svg).getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, -p.y]; };
  const snap10 = (v) => Math.round(v / 10) * 10;
  // MW.331 (guides-views-ui.js): guide lines are snap targets for the dimension tool, for a section's wall and for what is dragged
  const snapT = () => { const T = snapTargets(R.items); for (const p of plugins) { try { const x = p.targets?.(); if (x) { T.xs.push(...x.xs); T.ys.push(...x.ys); } } catch (e) { console.error(e); } } return T; };
  const gsnap = (v, axis) => { for (const p of plugins) { try { const r = p.snapTo?.(v, axis); if (typeof r === 'number') return r; } catch (e) { console.error(e); } } return snap10(v); };
  const adjusted = (dx, dy) => { for (const p of plugins) { try { const r = p.adjust?.(R.sel, R.items, dx, dy); if (r) return r; } catch (e) { console.error(e); } } return { dx, dy }; };
  function down(e) {
    const p = at(e), tg = e.target;
    e.currentTarget.closest?.('.bc-ev-stage')?.focus({ preventScroll: true });
    const only = R.tool === 'select' && ao().mode !== 'off';   // MW.77: Select takes annotations only
    if (only && e.shiftKey && e.button === 0) { e.preventDefault(); window.getSelection?.()?.removeAllRanges(); R.box = { from: p, at: p }; e.currentTarget.setPointerCapture?.(e.pointerId); return; }   // MW.77: Shift + drag: the annotations in a box
    const detail = R.tool === 'select' && !!R.view?.fromDetail;   // FX.854
    if (only || detail ? plugins.some((x) => (x.annotation || (!only && x.guides)) && x.down?.(p, e)) : plugged('down', p, e)) return;   // MW.689: a view's drafting is annotation
    if (R.tool === 'select') {
      const dim = tg.closest?.('[data-ev-dim]')?.dataset.evDim, wall = tg.closest?.('[data-ev-wall]')?.dataset.evWall, op = tg.closest?.('[data-ev-opening]')?.dataset.evOpening, lv = tg.closest?.('[data-ev-level]')?.dataset.evLevel, nt = tg.closest?.('[data-ev-note]')?.dataset.evNote;
      R.sel = dim ? { dim } : op ? { opening: op } : wall ? { wall } : nt ? { note: nt } : lv ? { level: lv } : null;
      if (R.sel && !R.sel.dim) { R.drag = { from: p, at: p }; e.currentTarget.setPointerCapture?.(e.pointerId); }
      draw();
      return;
    }
    if (R.tool === 'wall') {
      if (!R.a) { R.a = p; hint('model.ev.hint.wall2'); return; }
      const a = R.a; R.a = null;
      commit(wallInView(R.F, A.S.data, { x0: gsnap(a[0], 'x'), x1: gsnap(p[0], 'x'), y: a[1] }), t('model.tool.wall'));
      return;
    }
    if (R.tool === 'door' || R.tool === 'window') {
      const wall = tg.closest?.('[data-ev-wall]')?.dataset.evWall;
      if (!wall) { hint('model.ev.hint.pickwall'); return; }
      commit(openingInView(R.F, A.S.data, { wall, x: p[0], y: R.tool === 'window' ? Math.max(0, p[1] - 600) : 0, typeKey: R.tool === 'window' ? 'win-fixed' : 'door-single', sizeName: A.sizeName }), t(R.tool === 'window' ? 'model.tool.window' : 'model.tool.door'));
      return;
    }
    if (R.tool === 'note') askNote(null, p);
    if (R.tool === 'level') {
      const n = (R.items.levels.length || 0) + 1;
      commit(levelInView(R.F, A.S.data, { y: p[1], name: t('model.ev.level.name', { n }) }), t('model.ev.what.newlevel'));
      return;
    }
    if (R.tool === 'dim') {
      const T = snapT(), q = [snapTo(p[0], T.xs), snapTo(p[1], T.ys)];
      if (!R.a) { R.a = q; hint('model.ev.hint.dim2'); return; }
      const a = R.a; R.a = null;
      if (commit(addViewDim({ view: R.key, a, b: q }), t('model.ev.what.dim'))) setTool('dim');
    }
  }
  function move(e) {
    const p = at(e);
    const ghost = R.dlg?.querySelector('[data-ev-ghost]');
    if (R.box) { R.box.at = p; const f = R.box.from; ghost?.replaceChildren(S('rect', { class: 'ev-ghost', 'data-ev-box': '', x: Math.min(f[0], p[0]), y: -Math.max(f[1], p[1]), width: Math.abs(p[0] - f[0]), height: Math.abs(p[1] - f[1]) })); return; }
    if (plugged('move', p, e)) return;
    if (R.tool === 'wall' && R.a && ghost) { ghost.replaceChildren(S('line', { class: 'ev-ghost', x1: R.a[0], y1: -R.a[1], x2: p[0], y2: -R.a[1] })); hint('model.ev.len', { len: L(Math.abs(p[0] - R.a[0])) }); return; }
    if (R.tool === 'dim' && R.a && ghost) {
      const T = snapT(), q = [snapTo(p[0], T.xs), snapTo(p[1], T.ys)], horiz = Math.abs(q[0] - R.a[0]) >= Math.abs(q[1] - R.a[1]);
      ghost.replaceChildren(S('line', { class: 'ev-ghost', x1: R.a[0], y1: -R.a[1], x2: horiz ? q[0] : R.a[0], y2: horiz ? -R.a[1] : -q[1] }));
      hint('model.ev.len', { len: L(horiz ? Math.abs(q[0] - R.a[0]) : Math.abs(q[1] - R.a[1])) }); return;
    }
    if (R.tool === 'level' && ghost) { ghost.replaceChildren(S('line', { class: 'ev-ghost', x1: R.vb[0], x2: R.vb[0] + R.vb[2], y1: -snap10(p[1]), y2: -snap10(p[1]) })); hint('model.ev.atheight', { h: L(snap10(p[1]) + R.F.base) }); return; }
    if (!R.drag || !ghost) return;
    R.drag.at = p;
    const { dx, dy } = adjusted(snap10(p[0] - R.drag.from[0]), snap10(p[1] - R.drag.from[1]));
    const it = R.sel.wall ? R.items.walls.find((x) => x.guid === R.sel.wall) : R.sel.opening ? R.items.openings.find((x) => x.guid === R.sel.opening) : null;
    if (it) ghost.replaceChildren(S('rect', { class: 'ev-ghost', x: it.x0 + dx, y: -(it.y1 + (R.sel.opening && it.kind === 'window' ? dy : 0)), width: it.x1 - it.x0, height: it.y1 - it.y0 }));
    else if (R.sel.level) ghost.replaceChildren(S('line', { class: 'ev-ghost', x1: R.vb[0], x2: R.vb[0] + R.vb[2], y1: -((R.items.levels.find((l) => l.guid === R.sel.level)?.y || 0) + dy), y2: -((R.items.levels.find((l) => l.guid === R.sel.level)?.y || 0) + dy) }));
    hint(R.sel.level ? 'model.ev.dy' : 'model.ev.dx', { dx: L(dx), dy: L(dy) });
  }
  function up(e) {
    if (R.box) {
      const { from: a, at: b } = R.box; R.box = null;
      const st = ao(), took = viewBoxPick(applyAnnoOnlyView({ levels: R.items.levels, notes: R.notes, dims: R.dims }, st), [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
      const n = took.dims.length + took.notes.length + took.levels.length;
      R.sel = n ? { many: took } : null;
      draw();
      hint('ao.boxed', { n });
      return;
    }
    if (plugged('up', e)) return;
    if (!R.drag) return;
    const d = R.drag; R.drag = null;
    const { dx, dy } = adjusted(snap10(d.at[0] - d.from[0]), snap10(d.at[1] - d.from[1]));
    if (!dx && !dy) return;
    const snap = A.S.data;
    if (R.sel?.wall && dx) commit(moveWallInView(R.F, snap, R.sel.wall, dx), t('model.ev.what.wall'));
    else if (R.sel?.opening) commit(moveOpeningInView(R.F, snap, R.sel.opening, dx, dy), t('model.ev.what.opening'));
    else if (R.sel?.level && dy) commit(moveLevelInView(snap, R.sel.level, dy), t('model.ev.what.level'));
    else if (R.sel?.note) { const n = R.notes.find((x) => x.id === R.sel.note); if (n) commit(changeViewNote(n.id, { x: n.x + dx, y: n.y + dy }), t('model.ev.what.note')); }
  }
  function remove() {
    if (plugged('remove')) return;
    const s = R.sel;
    if (!s) { hint('model.ev.hint.nothing'); return; }
    if (s.many) {   // MW.77: what a box took: the dimensions and notes go in one step; a level is not deleted here
      const { dims, notes, levels } = s.many;
      if (!dims.length && !notes.length) { hint('model.ev.nolevel'); return; }
      R.sel = null;
      if (commit(removeViewItems({ dims, notes }), t('ao.what')) && levels.length) hint('model.ev.nolevel');
      return;
    }
    const hosted = s.wall ? hostedOf(A.S.data?.walls || [], [s.wall]) : [];
    if (hosted.length) {   // MW.1653: the walls hosted on it go too, or are set free
      askHosted(hosted.length).then((what) => { if (what !== null) { commit(removeWalls(what === 'delete' ? [s.wall, ...hosted] : [s.wall]), t('model.ev.what.wall')); R.sel = null; } });
      return;
    }
    if (s.wall) commit(removeWalls([s.wall]), t('model.ev.what.wall'));
    else if (s.opening) commit(removeOpenings([s.opening]), t('model.ev.what.opening'));
    else if (s.note) commit(removeViewNote(s.note), t('model.ev.what.note'));
    else if (s.dim) commit(removeViewDim(s.dim), t('model.ev.what.dim'));
    else { hint('model.ev.nolevel'); return; }
    R.sel = null;
  }
  /** The note's words, asked in a box inside the view (no pop-up): [data-ev-notedlg] with the text [data-ev-notetext], OK [data-ev-noteok]. */
  const noteBox = () => R.dlg?.querySelector('[data-ev-notedlg]') || null;
  function askNote(id, p) {
    const n = id ? R.notes.find((x) => x.id === id) : null;
    noteBox()?.remove();
    const box = el('textarea', { className: 'bc-input', rows: 3, 'data-ev-notetext': '', maxLength: 400 }, n?.text || '');
    const done = (ok) => {
      const v = box.value.trim(); form.remove();
      R.dlg?.querySelector('.bc-ev-stage')?.focus({ preventScroll: true });
      if (!ok || !v) return;
      if (n) commit(changeViewNote(n.id, { text: v }), t('model.ev.what.note')); else commit(addViewNote({ view: R.key, x: snap10(p[0]), y: snap10(p[1]), text: v }), t('model.ev.what.note'));
    };
    const form = el('div', { className: 'bc-ev-notebox', 'data-ev-notedlg': '', role: 'group', 'aria-label': t('model.ev.note') }, el('h3', { className: 'bc-h' }, t('model.ev.note')), box,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ev-noteok': '', onClick: () => done(true) }, t('model.co.ok')), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-notecancel': '', onClick: () => done(false) }, t('model.gp.cancel'))));
    form.setAttribute('open', '');
    R.dlg.querySelector('.bc-ev-bar').after(form);
    box.focus();
  }
  function setTool(name) {
    R.tool = name; R.a = null; R.drag = null; R.box = null;
    for (const b of R.dlg.querySelectorAll('[data-ev-tool]')) b.setAttribute('aria-pressed', b.dataset.evTool === name ? 'true' : 'false');
    R.dlg.querySelector('[data-ev-ghost]')?.replaceChildren();
    for (const p of plugins) { try { p.toolChanged?.(name); } catch (e) { console.error(e); } }
    if (ao().mode !== 'off') draw();   // MW.77: the walls come back to be picked for a tool that works on them
    toolHint();
  }
  const sigNow = () => [A.S.on ? 1 : 0, A.S.level, A.S.kind, A.S.callout || ''].join('|');
  const announce = () => { try { A.root.dispatchEvent(new CustomEvent('bc-elev-view', { detail: { key: R.key } })); } catch (e) { /* none */ } };
  let ro = null;
  function open(key, { sel = null } = {}) {
    if (!A.ed()) { A.host.status(t('model.needs.ifc'), true); return; }
    close(true);
    if (!A.S.on) modelUi.show(true);
    const wrap = A.root.querySelector('[data-plan-wrap]');
    if (!A.S.on || !wrap) { A.host.status(t('model.needs.ifc'), true); return; }
    if (A.S.tool && A.S.tool !== 'select') A.setTool('select');   // a plan tool does not carry into a view
    R.key = key; R.sel = sel; R.tool = 'select'; R.sig = sigNow();
    const name = plugged('name', key) || globalThis.bimcraftViews?.api?.anyName?.(key) || key;
    const tool = (k, ic) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': k, 'aria-pressed': k === 'select' ? 'true' : 'false', onClick: () => setTool(k) }, icon(ic), ' ' + t('model.ev.tool.' + k));
    const stage = el('div', { className: 'bc-ev-stage', tabindex: '-1' });   // focusable, so a click in the view sends Delete and Esc to the view's keys
    const svg = S('svg', { 'data-ev-svg': '', preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': t('model.ev.title', { name }) });
    stage.append(svg);
    svg.addEventListener('pointerdown', down);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', up);
    svg.addEventListener('dblclick', (e) => { if (plugged('dblclick', at(e), e)) return; const nt = e.target.closest?.('[data-ev-note]')?.dataset.evNote; if (nt) askNote(nt, null); });
    svg.addEventListener('contextmenu', (e) => { if (plugged('context', at(e), e)) e.preventDefault(); });
    // 0.12 FX.612: the view sits in the plan pane (a region over the plan, under the model bar), not in a pop-up
    const host = el('section', { className: 'bc-ev-host', 'data-ev-dialog': '', 'data-ev-key': key, role: 'region', 'aria-labelledby': 'bc-ev-h' },
      el('h2', { className: 'bc-h', id: 'bc-ev-h' }, t('model.ev.title', { name })),
      el('div', { className: 'bc-ev-bar' }, tool('select', 'bi-cursor'), tool('wall', 'bi-bricks'), tool('door', 'bi-door-open'), tool('window', 'bi-window'), tool('note', 'bi-fonts'), tool('level', 'bi-layers'), tool('dim', 'bi-rulers'),
        ...plugins.flatMap((p) => p.buttons?.({ setTool, icon }) || []),
        /^(elevation|section):/.test(key) ? handControls() : null,
        /^(elevation|section):/.test(key) && globalThis.bimcraftViewLooks ? el('label', { className: 'bc-ev-hand' }, el('span', {}, t('color.view.title')), ' ', globalThis.bimcraftViewLooks.control(key)) : null,   // MW.63
        /^(elevation|section):/.test(key) && globalThis.bimcraftViewFilters ? globalThis.bimcraftViewFilters.panel(key) : null,   // MW.876: the view's Filters list
        el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-ev-delete': '', onClick: remove }, icon('bi-trash'), ' ' + t('model.ev.delete')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-close': '', onClick: () => close() }, icon('bi-arrow-left'), ' ' + t('model.ev.backplan'))),
      el('p', { className: 'bc-muted bc-ev-hintrow' }, el('span', { 'data-ev-hint': '', 'aria-live': 'polite' })),   // a row of its own, two lines tall: a longer hint must not move the drawing under a drag
      ...plugins.map((p) => p.panel?.()).filter(Boolean),
      stage, el('p', { className: 'bc-muted' }, t('model.ev.note.lede')));
    host.setAttribute('open', '');
    const place = () => { if (host.classList.contains('is-framed')) return; const bar = A.root.querySelector('[data-modelbar]'), b = bar?.getBoundingClientRect(), w = wrap.getBoundingClientRect(); host.style.paddingTop = (b && b.height ? Math.max(8, b.bottom - w.top + 6) : 8) + 'px'; };   // covers the plan; its first row starts under the model bar
    wrap.append(host);
    wrap.classList.add('is-ev-view');
    R.dlg = host;
    place();
    const bar = A.root.querySelector('[data-modelbar]');
    if (typeof ResizeObserver !== 'undefined' && bar) { ro = new ResizeObserver(place); ro.observe(bar); ro.observe(wrap); }
    draw();
    announce();
    window.bimcraftViewDisplay?.refreshProps();   // MW.486
  }
  /** Back to the plan: the view goes, the plan under it is as it was. */
  function close(quiet = false) {
    const d = R.dlg;
    if (!d) return;
    ro?.disconnect(); ro = null;
    R.framed = null; R.dlg = null; R.key = null; R.sig = null; R.drag = null; R.a = null; R.box = null;
    d.closest('.bc-plan')?.classList.remove('is-ev-view');
    d.remove();
    queueMicrotask(() => window.bimcraftViewDisplay?.refreshProps());   // MW.486: Properties' This view is the plan's again
    if (!quiet) { announce(); try { A.redrawOverlay?.(); } catch (e) { /* none */ } }
  }
  // the view's own keys (the plan's keys wait while it has the focus: this runs in the window's capture phase, before the plan's)
  window.addEventListener('keydown', (e) => {
    if (!R.dlg || !R.dlg.contains(e.target)) return;
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName), nb = noteBox();
    if (e.key === 'Escape') {
      if (R.framed && !(nb && nb.contains(e.target)) && R.tool === 'select' && !R.a) {   // MW.1529: with nothing to end here, Esc leaves the placed view (viewport-activate.js)
        if (R.sel) { e.preventDefault(); R.sel = null; draw(); }
        return;
      }
      e.preventDefault(); e.stopPropagation();
      if (nb && nb.contains(e.target)) { nb.remove(); R.dlg.querySelector('.bc-ev-stage')?.focus({ preventScroll: true }); }
      else if (plugged('escape')) { /* a plug-in took it */ }
      else if (R.tool !== 'select' || R.a) setTool('select');
      else close();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); e.stopPropagation(); document.querySelector('[data-undo]')?.click(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !inField) { e.preventDefault(); e.stopPropagation(); remove(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !inField) e.stopPropagation();   // a letter is not a plan tool here
  }, true);
  // ---- FX.612: elevation marks on the floor plans ----
  /** The four default elevations as marks outside the building box (north looks south, so its mark stands on the north side). */
  function defaultMarks() {
    const Sx = A.S, walls = Sx.data?.walls || [];
    if (!Sx.on || Sx.kind === 'rcp' || Sx.callout || !walls.length) return [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const w of walls) for (const q of [w.a, w.b]) { if (!q) continue; const h = (w.t || 0) / 2; x0 = Math.min(x0, q[0] - h); x1 = Math.max(x1, q[0] + h); y0 = Math.min(y0, q[1] - h); y1 = Math.max(y1, q[1] + h); }
    if (![x0, y0, x1, y1].every(Number.isFinite)) return [];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
    const r = Math.min(800, Math.max(300, Math.hypot(hx, hy) * 0.03)), k = r / 300, gap = 1500 + r;   // grows with the building, so it stays readable zoomed out
    return Object.entries(elevationDirs).map(([side, d]) => {
      const half = Math.abs(d[0]) * hx + Math.abs(d[1]) * hy, m = [cx - d[0] * (half + gap), cy - d[1] * (half + gap)], n = [-d[1], d[0]];
      const ring = [];
      for (let i = 0; i < 24; i++) { const a0 = i * Math.PI / 12, a1 = (i + 1) * Math.PI / 12; ring.push([m[0] + Math.cos(a0) * r, m[1] + Math.sin(a0) * r, m[0] + Math.cos(a1) * r, m[1] + Math.sin(a1) * r]); }
      const tip = [m[0] + d[0] * 620 * k, m[1] + d[1] * 620 * k], p1 = [m[0] + d[0] * 150 * k + n[0] * 260 * k, m[1] + d[1] * 150 * k + n[1] * 260 * k], p2 = [m[0] + d[0] * 150 * k - n[0] * 260 * k, m[1] + d[1] * 150 * k - n[1] * 260 * k];
      const e = 320 * k, name = t('res.sh.elev.' + side);
      return { side, key: 'elevmark:' + side, m, r, ring, tip, p1, p2, box: [m[0] - e, m[1] - e, m[0] + e, m[1] + e], letter: Array.from(name)[0]?.toUpperCase() || side[0].toUpperCase() };
    });
  }
  /** A placed elevation marker of this level (Elevation tool), as { guid, at }. */
  function placedMarks() {
    try { const w = W(); return w ? readSectionLines(w).filter((s) => s.kind === 'elevation' && s.storey === A.S.level).map((s) => ({ guid: s.guid, at: elevationMarkerOf(s).at })) : []; } catch (e) { return []; }
  }

  A = modelUi.extend({
    elevationEditButton: (key) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', 'data-pb-elevedit': key, title: t('model.ev.open'), 'aria-label': t('model.ev.open'), onClick: () => open(key) }, icon('bi-pencil-square')),
    elevationOpen: (key) => { open(key); return true; },
    elevationClose: () => { close(); return true; },
    elevationKey: () => R.key,
    // MW.1529: the view worked on through a placed view on a sheet (viewport-activate.js): its drawing laid in a frame
    elevationFrame: () => ({
      ready: (key) => !!R.dlg && R.key === key,
      busy: () => R.tool !== 'select' || !!R.a || !!R.sel || !!noteBox(),
      take: () => { R.dlg.classList.add('is-framed'); return { host: R.dlg, surface: R.dlg.querySelector('.bc-ev-stage'), top: () => R.dlg.querySelector('.bc-ev-hintrow').getBoundingClientRect().bottom }; },
      frame: (side, f) => { R.framed = f; draw(); },
      release: (side) => { side.host.classList.remove('is-framed'); if (R.dlg === side.host) { R.framed = null; close(); } },
    }),
    elevationRedraw: () => { if (R.dlg) draw(); return true; },   // MW.77: the Annotations only switch changed
    refresh() { if (R.dlg && R.sig !== sigNow()) { close(); return; } if (R.dlg && !R.drag) draw(); },
    // the plan draws a mark for each default elevation (the same circle and pointer a placed elevation has, the pointer filled)
    scene(scene) {
      for (const mk of defaultMarks()) {
        scene.symbols.push({ key: mk.key, mark: true, legend: 'elevation', lines: [...mk.ring, [mk.p1[0], mk.p1[1], mk.tip[0], mk.tip[1]], [mk.p2[0], mk.p2[1], mk.tip[0], mk.tip[1]], [mk.p1[0], mk.p1[1], mk.p2[0], mk.p2[1]]], solid: [[mk.p1, mk.p2, mk.tip]], dashed: [], poly: [[mk.box[0], mk.box[1]], [mk.box[2], mk.box[1]], [mk.box[2], mk.box[3]], [mk.box[0], mk.box[3]]] });
        scene.rooms.push({ key: mk.key, at: mk.m, label: [mk.letter] });
        const ref = A.ask('sheetRefText', 'elevation:' + mk.side);   // MW.669: "view / sheet", under the circle on the side away from the pointer
        if (ref) { const d = elevationDirs[mk.side], off = mk.r * (1.5 + Math.abs(d[0])); scene.rooms.push({ key: mk.key, at: [mk.m[0] - d[0] * off, mk.m[1] - d[1] * off], label: [ref] }); }
      }
    },
    // a click on a mark with Select opens that elevation as a view (Ctrl or Shift keeps the old pick: a placed marker is selected to change it)
    selectClick(p, e) {
      if (e && (e.ctrlKey || e.metaKey || e.shiftKey)) return false;
      // m-1711: what the plan would pick here decides: a grid line (or anything else of the model) drawn over the mark keeps its click; the mark's own key opens it
      const k = e && e.clientX !== undefined ? A.pv?.()?.hit(e.clientX, e.clientY) : undefined;
      if (typeof k === 'string' && k.startsWith('elevmark:')) { open('elevation:' + k.slice(9)); return true; }
      for (const pm of placedMarks()) if (Math.hypot(p[0] - pm.at[0], p[1] - pm.at[1]) <= 360) { open('section:' + pm.guid); return true; }
      if (k !== undefined && k !== null) return false;
      for (const mk of defaultMarks()) if (p[0] >= mk.box[0] && p[0] <= mk.box[2] && p[1] >= mk.box[1] && p[1] <= mk.box[3]) { open('elevation:' + mk.side); return true; }
      return false;
    },
  });
  // the plan's own controls take the pane back: another level, the plan / ceiling plan switch, a drawing tool
  const backToPlan = (e) => { if (R.dlg && !R.dlg.contains(e.target) && e.target.closest?.('[data-model-level], [data-model-viewkind], [data-mtool]')) close(); }; // i18n-ignore: CSS selector
  A.root.addEventListener('click', backToPlan);
  A.root.addEventListener('change', backToPlan);
  /** walls-shape-10: add a plug-in (see the header); → what it may use. */
  const plug = (p) => { plugins.push(p); return { R, A, S, L, at, snap10, draw, commit, setTool, hintText: (s0) => { const h = R.dlg?.querySelector('[data-ev-hint]'); if (h) h.textContent = s0; }, writer: W }; };
  window.addEventListener('bimcraft-look', () => { if (R.dlg) draw(); });   // MW.63
  window.bimcraftElevEdit = { state: R, open, close, draw, plug };
  return { open, close, plug };
}
