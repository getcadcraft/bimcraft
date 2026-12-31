/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-annos-ui.js: the tools of the Annotate menu on the plan (0.12.2 FX.717, lane `dims`): Dimension between any two points, Chain,
 * Dimension this wall, Angular dimension, Spot level, Text and Leader. The model and the drawing are plan-annos.js; this is the pointer.
 *
 *   dimPts      click a point, click a second point, click where the line goes
 *   dimChain    click point after point, Enter or a double click ends the row, click where the line goes
 *   dimWall     click a wall, click on the side the chain goes (its ends, door and window edges, and the overall length)
 *   dimAngle    click two walls (or three points), click where the arc goes
 *   spot        click a point
 *   annoSymbol  choose one of your annotation symbols and its angle in the options row, click where it goes (MW.748)
 *   noteText    click where the text starts, type it
 *   noteLeader  click what it points at, click where the text starts, type it
 * Each end picks up what is under the pointer and remembers it: a door or window edge, a wall face or end, a column, a grid line.
 */
import { partyControl } from './party-ui.js';   // MW.1639
import { tw } from './party-words.js';
import { isOthers, partyName, hidePrivate, printable } from './party-private.js';
import { itemHidden } from './design-options.js';   // MW.286
import { el } from './ui-util.js';
import { spellable } from './spelling.js';   // MW.404
import { isDraftingId } from './drafting-views.js';   // MW.236
import { ModelWriter } from './model-write.js';
import { measuresOwn } from './object-units.js';   // 0.13 MU.3: units per object
import { WALL_REFERENCES, referencePoint } from './wall-dimensions.js';
import { wallFaces, faceLabel } from './wall-faces.js';   // FX.1266: Tab steps through the faces of the wall under the pointer
import { wallGeom } from './model-arcs.js';
import { locationOffset } from './model-walls.js';
import { fmtLen, parseLen, parseTyped, UNITS } from './model-units.js';
import { TAG_SHAPES, NOTE_FIELDS } from './tag-style.js';   // MW.638: note frames and fields
import { readAllDims, setDimUnits, mixedNote, dimFmt, altFields } from './dim-units.js';   // 0.13 MU.1: units per dimension
import { altOf, readDrawingAlt } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { planSymbolScale } from './anno-scale-bim.js';
import { kindOn } from './snap-core.js';   // 0.12.2 FX.718
import './plan-annos-ctx.js';
import { registerTagStore, previewOf } from './tag-arrange-ui.js';   // MW.1706
import { activeTurn } from './plan-turn.js';   // MW.246
import {
  readPlanAnnos, extraContext, refPoint, annoGeometry, columnPoints, lineCross, savePlanAnno, savePlanAnnos, removePlanAnnos,
  fmtDeg, spotWords, addRef, removeRef, moveRef, dimFrame,
} from './plan-annos.js';
import './dim-points-words.js';   // MW.1698
import { registerRclick } from './rclick-context.js';
import { markFrame, markText, markRef, refGuid, offsetOf, defaultOffset, defaultShape, markExample, markTargets, markSpecs, markClashes, markNudge, markAllPlan, markSrcOf, srcFor, longestPiece, isRun, MARK_SHAPES, MARK_OF, SERVICE_OF, SERVICE_SRC } from './plan-marks.js';   // MW.85
import { symbolFamilies, symbolLookup, symbolTextOf, SYMBOL_TEXT_MAX } from './anno-symbols.js';   // MW.748
import { addReady } from './anno-symbols-ready.js';
import { openReadySymbols } from './anno-symbols-ui.js';

const TOOLS = ['dimPts', 'dimChain', 'dimWall', 'dimAngle', 'spot', 'noteText', 'noteLeader', 'tagMark', 'tagLike', 'tagAll', 'tagTread', 'annoSymbol', 'dimAddPt', 'dimRemPt'];
const PT_TOOLS = ['dimAddPt', 'dimRemPt'];   // MW.1698: points in and out of a picked dimension
const isDimRec = (d) => !!d && !d.issue && (d.kind === 'dim' || d.kind === 'chain');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l] : null; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const REFS_AUTO = ['exterior', 'interior', 'center', 'coreExterior', 'coreInterior', 'coreCenter'];

// 0.12.2 FX.718: which snap kind (snap-core.js) each thing a dimension end can be picked on belongs to: the markers and the on / off switches are the plan's
const SNAP_OF = { wallend: 'end', wallface: 'on', openedge: 'edge', opencentre: 'centre', colcentre: 'centre', colcorner: 'end', gridcross: 'grid', gridline: 'on' };
export function mountPlanAnnos(modelUi) {
  let A, items = [];
  const ctxCache = new Map();
  const opt = { axis: 'aligned', ref: 'auto', overall: true, openings: true, spotZ: 0, spotRel: false, prefix: '', suffix: '', side: 1, markShape: 'auto', markSrc: 'mark', markLeader: true, treadGoing: true, treadRise: true, allDoor: true, allWindow: true, allWall: true, allWallSrc: 'core', allDuct: false, allPipe: false, allTerminal: false, allFixture: false, allEquipment: false, allScope: 'view', allMinRun: 600, symFamily: '', symRot: 0, ...savedAll() };
  // MW.85: Tag like this one: the example mark, the ticks, the scope; `over` = places Nudge chose (element guid -> offset)
  const tm = { example: null, like: { place: true, leader: true, shape: true, text: true, scope: 'view', replace: false }, over: new Map() };
  let st = null;   // the tool's pending picks
  /** MW.607: the ticked kinds, the scope and the shortest run to tag are remembered between visits (this browser only). */
  function savedAll() { try { const v = JSON.parse(localStorage.getItem('bimcraft.tagall') || 'null'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => /^all(Door|Window|Wall|Duct|Pipe|Terminal|Fixture|Equipment)$/.test(k) ? typeof x === 'boolean' : k === 'allScope' ? x === 'view' || x === 'selection' : k === 'allMinRun' && Number.isFinite(x) && x >= 0)) : {}; } catch (e) { return {}; } }
  const keepAll = () => { try { localStorage.setItem('bimcraft.tagall', JSON.stringify(Object.fromEntries(Object.entries(opt).filter(([k]) => /^all(Door|Window|Wall|Duct|Pipe|Terminal|Fixture|Equipment|Scope|MinRun)$/.test(k))))); } catch (e) { /* not kept */ } };
  const resetSt = () => { st = { refs: [], phase: 'points', wall: null, angle: [], pts: [], hover: null, at: null, tip: null, drag: null, tab: null }; };   // tab: { wall, idx } while Tab chose a face
  resetSt();
  const t = (k, v) => A.t('annos.' + k, v), L = (mm) => fmtLen(mm, A.units());
  const level = () => A.S.data?.levels.find((l) => l.id === A.S.level);
  const view = () => globalThis.bimcraftViews?.api?.viewKey?.() || (A.S.callout ? 'callout:' + A.S.callout : (A.S.kind === 'rcp' ? 'rcp:' : 'plan:') + level()?.guid);
  const writer = () => { const ed = A.ed(); if (!ed || ed.mid === null || ed.mid === undefined) return null; try { return new ModelWriter(ed.W, ed.api, ed.mid); } catch (e) { return null; } };
  const ratio = () => A.viewRange?.()?.scale || planSymbolScale(A.units());
  const onDraft = () => isDraftingId(A.S.callout);   // MW.236: a drafting view has no model to pick: every point is a free one
  // 0.13 MU.2: a drafting view has no model to read for its context, but the drawing's second unit holds there too
  const draftAlt = () => { if (!ctxCache.has('alt')) { const w = writer(); ctxCache.set('alt', w ? readDrawingAlt(w) : ''); } return ctxCache.get('alt'); };
  const ctxFor = (storey) => {
    if (onDraft()) return { storey, walls: [], openings: [], levels: A.S.data?.levels || [], columns: [], grids: [], symbolGeom: symbolLookup(writer()), dimAlt: draftAlt() };
    if (!ctxCache.has(storey)) {
      const w = writer(), D = A.S.data;
      ctxCache.set(storey, w && D ? { storey, walls: D.walls || [], openings: D.openings || [], levels: D.levels || [], ownUnits: D.ownUnits, ...extraContext(w, storey) } : { storey, walls: [], openings: [], levels: [], columns: [], grids: [] });
    }
    return ctxCache.get(storey);
  };
  const hiddenClass = () => [...(A.viewRange()?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation');
  const specOf = (d) => { const { id, guid, storey, geometry, issue, ...spec } = d; return spec; };
  // MW.748: the reload after a change keeps only picks the 3D view knows, and an annotation is lines in the plan: pick it again after it
  let repick = null;
  const othersNote = (d) => { const w = d.privateTo ? writer() : null; return !!w && isOthers(w, d.privateTo); };   // MW.1639: read only
  const resave = (d, patch, label) => othersNote(d) ? A.host.status(tw('party.readonly', { name: partyName(writer(), d.privateTo) }), true) : (repick = d.kind === 'symbol' || (patch && 'privateTo' in patch) ? [A.kb() + d.id] : null, A.commit(savePlanAnno({ ...specOf(d), ...patch, guid: d.guid, level: level().guid }), { label: label || t('title.' + d.kind), verb: A.t('model.verb.changed') }));
  const geomOf = (rec, extra = {}) => annoGeometry({ ...rec, storey: rec.storey ?? A.S.level }, ctxFor(rec.storey ?? A.S.level), { ratio: ratio(), units: A.units(), fmt: L, turn: activeTurn(), ...extra });

  // ---------------------------------------------------------------------------------------------------------- what is under the pointer
  const wallsHere = () => (onDraft() ? [] : (A.S.data?.walls || []).filter((w) => w.storey === A.S.level));
  const refsFor = () => (opt.ref === 'auto' ? REFS_AUTO : [opt.ref]);
  const label = (kind, extra) => t('pick.' + kind, extra);
  /** FX.1266: the wall whose body the pointer is over → { wall, s (0..1 along it), L } | null */
  function wallUnder(p, ctx, level0, tol) {
    let best = null;
    for (const w of wallsHere()) {
      let g; try { g = wallGeom(w); } catch (err) { continue; }
      const s = Math.max(0, Math.min(1, g.param(p).s / g.L)), q = referencePoint({ wall: w.guid, reference: 'center', station: s }, ctx.walls, level0);
      if (!q) continue;
      const d = len(sub(q, p));
      if (d <= w.t / 2 + tol && (!best || d < best.d)) best = { wall: w, s, L: g.L, d };
    }
    return best;
  }
  /** The face Tab chose, at the pointer: a corner of the wall when the pointer is at an end, else the point of that face nearest the pointer. */
  function tabPick(p, ctx, level0, tol) {
    const u = wallUnder(p, ctx, level0, tol);
    if (!u || u.wall.guid !== st.tab.wall) return null;
    const f = wallFaces(u.wall)[st.tab.idx];
    if (!f) return null;
    const end = u.s * u.L <= tol ? 0 : (1 - u.s) * u.L <= tol ? 1 : null, station = end === null ? u.s : end;
    const R = { k: 'w', wall: u.wall.guid, reference: f.reference, station }, q = referencePoint(R, ctx.walls, level0);
    return q ? { ref: R, p: q, kind: end === null ? 'wallface' : 'wallend', snapKind: end === null ? 'on' : 'end', d: 0, pri: 0, reference: f.reference, tabbed: true, wallRow: u.wall } : null;
  }
  /** Tab / Shift+Tab: the next face of the wall under the pointer; returns false when no wall with two faces or more is there. */
  function stepFace(dir) {
    const p = st.at;
    if (!p || st.phase !== 'points') return false;
    const ctx = ctxFor(A.S.level), tol = A.pv().pxToMm(12), u = wallUnder(p, ctx, A.S.level, tol), faces = u ? wallFaces(u.wall) : [];
    if (faces.length < 2) return false;
    let i = st.tab && st.tab.wall === u.wall.guid ? st.tab.idx : -1;
    if (i < 0) {   // start from the face now picked, else from the one nearest the pointer
      const cur = pickAt(p, null, { free: false });
      i = cur?.ref?.k === 'w' && cur.ref.wall === u.wall.guid ? faces.findIndex((f) => f.reference === cur.ref.reference) : -1;
      if (i < 0) { let dm = Infinity; faces.forEach((f, j) => { const q = referencePoint({ wall: u.wall.guid, reference: f.reference, station: u.s }, ctx.walls, A.S.level), d = q ? len(sub(q, p)) : Infinity; if (d < dm) { dm = d; i = j; } }); }
    }
    i = (Math.max(i, 0) + dir + faces.length) % faces.length;
    st.tab = { wall: u.wall.guid, idx: i };
    A.host.status(t('pick.tabface', { face: faceLabel(A.t, u.wall, faces[i].reference), i: i + 1, n: faces.length }));
    A.drawOverlay();
    return true;
  }
  /** The face drawn along the whole wall, so the person sees which one Tab is on. */
  function faceLine(wall, reference) {
    const out = [];
    try { const n = wall.bulge ? 32 : 1; for (let i = 0; i < n; i++) { const a = referencePoint({ wall: wall.guid, reference, station: i / n }, [wall]), b = referencePoint({ wall: wall.guid, reference, station: (i + 1) / n }, [wall]); if (a && b) out.push([...a, ...b]); } } catch (err) { /* none */ }
    return out;
  }
  /** The best thing at p: { ref, p, kind } — features (an edge, an end, a centre) before lines, lines before a free point. */
  function pickAt(p, e, { free = true } = {}) {
    const ctx = ctxFor(A.S.level), pv = A.pv(), tol = pv.pxToMm(12), level0 = A.S.level;
    let best = null;
    const consider = (ref, q, kind, pri, extra) => {
      if (!q || !kindOn(SNAP_OF[kind] || 'end')) return;   // 0.12.2 FX.718: the same on / off switches as every tool
      const d = len(sub(q, p));
      if (d > tol) return;
      if (!best || pri < best.pri || (pri === best.pri && d < best.d)) best = { ref, p: q, kind, snapKind: SNAP_OF[kind] || 'end', d, pri, ...extra };
    };
    const near = (w) => { const m = w.t / 2 + tol; return p[0] >= Math.min(w.a[0], w.b[0]) - m - Math.abs(w.bulge || 0) * len(sub(w.b, w.a)) && p[0] <= Math.max(w.a[0], w.b[0]) + m + Math.abs(w.bulge || 0) * len(sub(w.b, w.a)) && p[1] >= Math.min(w.a[1], w.b[1]) - m - Math.abs(w.bulge || 0) * len(sub(w.b, w.a)) && p[1] <= Math.max(w.a[1], w.b[1]) + m + Math.abs(w.bulge || 0) * len(sub(w.b, w.a)); };
    if (st.tab) { const r = tabPick(p, ctx, level0, tol); if (r) return r; st.tab = null; }
    const walls = wallsHere();
    for (const w of walls) {
      if (!near(w)) continue;
      for (const reference of refsFor()) {
        for (const station of [0, 1]) { const R = { k: 'w', wall: w.guid, reference, station }; consider(R, referencePoint(R, ctx.walls, level0), 'wallend', 1, { reference }); }
        let st1 = 0.5;
        try { const g = wallGeom(w); st1 = Math.max(0, Math.min(1, g.param(p).s / g.L)); } catch (err) { st1 = 0.5; }
        const R = { k: 'w', wall: w.guid, reference, station: st1 }, q = referencePoint(R, ctx.walls, level0);
        consider(R, q, 'wallface', 2, { reference });
      }
    }
    if (opt.openings !== false) {
      for (const o of ctx.openings) {
        if (o.storey !== level0) continue;
        const wl = ctx.walls.find((x) => x.guid === o.wallGuid);
        if (!wl || !near({ ...wl, a: wl.a, b: wl.b, t: wl.t + o.width, bulge: wl.bulge })) continue;
        for (const edge of ['s', 'c', 'e']) for (const reference of refsFor().slice(0, 3)) { const R = { k: 'o', open: o.guid, edge, reference }; consider(R, refPoint(R, ctx, level0)?.p, edge === 'c' ? 'opencentre' : 'openedge', 1, { open: o.kind }); }
      }
    }
    for (const c of ctx.columns) {
      if (c.storey !== level0 || len(sub(c.at, p)) > Math.max(c.width, c.depth || 0) + tol) continue;
      const pts = columnPoints(c);
      pts.forEach((q, i) => { const R = { k: 'c', col: c.guid, at: i === 0 ? 'c' : String(i - 1) }; consider(R, q, i === 0 ? 'colcentre' : 'colcorner', 1); });
    }
    const gr = ctx.grids;
    for (let i = 0; i < gr.length; i++) for (let j = i + 1; j < gr.length; j++) { const X = lineCross(gr[i].a, gr[i].b, gr[j].a, gr[j].b); if (X) consider({ k: 'x', grids: [gr[i].tag, gr[j].tag] }, X, 'gridcross', 1, { tags: gr[i].tag + ' / ' + gr[j].tag }); }
    for (const g of gr) {
      const d = sub(g.b, g.a), l2 = dot(d, d);
      if (l2 < 1) continue;
      const s = Math.max(0, Math.min(1, dot(sub(p, g.a), d) / l2));
      consider({ k: 'g', grid: g.tag, s }, [g.a[0] + d[0] * s, g.a[1] + d[1] * s], 'gridline', 2, { tag: g.tag });
    }
    if (best) return best;
    if (!free) return null;
    const sn = A.snapAt(p, e), q = sn?.p || p;
    return { ref: { k: 'p', p: [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100] }, p: q, kind: 'free', snapKind: sn?.kind || 'free', d: 0, pri: 3 };
  }
  const withCache = (r) => ({ ...r.ref, ...(r.ref.k === 'p' ? {} : { c: r.p.map((v) => Math.round(v * 100) / 100) }) });
  const hudText = (r) => label(r.kind, { ref: r.reference ? faceLabel(A.t, wallsHere().find((w) => w.guid === r.ref?.wall), r.reference) : '', tag: r.tag || r.tags || '', what: r.open ? t('open.' + r.open) : '' });
  const wallAt = (p) => {
    const tol = A.pv().pxToMm(12);
    let best = null;
    for (const w of wallsHere()) {
      if (w.bulge) continue;
      const d = len(sub(w.b, w.a)); if (d < 1) continue;
      const s = Math.max(0, Math.min(1, dot(sub(p, w.a), sub(w.b, w.a)) / (d * d)));
      const q = [w.a[0] + (w.b[0] - w.a[0]) * s, w.a[1] + (w.b[1] - w.a[1]) * s], dist = len(sub(p, q));
      if (dist <= Math.max(tol, w.t / 2) && (!best || dist < best.dist)) best = { wall: w, dist };
    }
    return best?.wall || null;
  };
  
  // ---------------------------------------------------------------------------------------------------------- building a record
  const base = () => ({ view: view(), level: level()?.guid });
  /** The offset that puts a dimension line through `p`, for a record with the line at 0. */
  function offsetThrough(rec, p) {
    const g = geomOf({ ...rec, offset: 0, overall: false });
    const d = g?.dims?.[0];
    if (!d) return 0;
    const u = unit(sub(d.b, d.a)) || [1, 0], n = [-u[1], u[0]];
    let off = dot(sub(p, d.a), n);
    const min = 2 * ratio();
    if (Math.abs(off) < min) off = off < 0 ? -min : min;
    return Math.round(off * 10) / 10;
  }
  const pseudo = () => {
    if (st.tool === 'dimPts' && st.refs.length === 2) return { kind: 'dim', ...base(), axis: opt.axis, refs: st.refs, offset: 0 };
    if (st.tool === 'dimChain' && st.refs.length >= 2) return { kind: 'chain', ...base(), axis: opt.axis, refs: st.refs, offset: 0, overall: opt.overall };
    return null;
  };
  function wallChain(wall, p) {
    const ctx = ctxFor(A.S.level);
    const g = wallGeom(wall), u = unit(sub(wall.b, wall.a)), n = [-u[1], u[0]];
    const side = dot(sub(p, wall.a), n) >= 0 ? 1 : -1;
    // the face on the side clicked
    let reference = 'center', bestOff = null;
    for (const r of ['exterior', 'interior']) { const off = locationOffset(r, wall.t, wall.extSide, wall.assembly); if (Number.isFinite(off) && off * side > 0 && (bestOff === null || Math.abs(off) > Math.abs(bestOff))) { reference = r; bestOff = off; } }
    const refs = [{ k: 'w', wall: wall.guid, reference, station: 0 }];
    const ops = opt.openings ? ctx.openings.filter((o) => o.wallGuid === wall.guid).sort((a, b) => a.offset - b.offset) : [];
    for (const o of ops) { refs.push({ k: 'o', open: o.guid, edge: 's', reference }, { k: 'o', open: o.guid, edge: 'e', reference }); }
    refs.push({ k: 'w', wall: wall.guid, reference, station: 1 });
    const cached = refs.map((r) => ({ ...r, c: (refPoint(r, ctx, A.S.level)?.p || [0, 0]).map((v) => Math.round(v * 100) / 100) }));
    const rec = { kind: 'chain', ...base(), axis: 'aligned', refs: cached, offset: 0, overall: opt.overall };
    return { rec, reference, side, g };
  }

  // ---------------------------------------------------------------------------------------------------------- committing
  function commitRec(rec, labelKey) { A.commit(savePlanAnno(rec), { label: t('title.' + labelKey), verb: A.t('model.verb.drew') }); }
  function placeAt(p) {   // the last click of a dimension tool: where the line goes
    const rec = pseudo();
    if (!rec) return;
    commitRec({ ...rec, offset: offsetThrough(rec, p) }, rec.kind === 'dim' ? 'dim' : 'chain');
    resetSt(); st.tool = A.S.tool; hint();
  }
  function askText(initial, done) {
    const area = el('textarea', { rows: 4, className: 'bc-input', 'data-anno-text': '', 'aria-label': t('text.label') }); area.value = initial || ''; spellable(area, 'words');
    const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-anno-text-ok': '' }, t('text.ok'));
    const no = el('button', { type: 'button', className: 'btn-line btn-sm-cc' }, t('text.cancel'));
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('text.title') }, el('h2', {}, t('text.title')), el('p', {}, t('text.lede')), area, el('p', {}, ok, ' ', no));
    let result = null;
    ok.addEventListener('click', () => { result = area.value.trim(); dlg.close(); });
    no.addEventListener('click', () => dlg.close());
    area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ok.click(); } });
    dlg.addEventListener('close', () => { dlg.remove(); done(result); });
    A.root.append(dlg); dlg.showModal(); area.focus();
  }
  function hint() { const h = A.root.querySelector('[data-model-hint]'); if (h && TOOLS.includes(A.S.tool)) h.textContent = t(('hint.' + A.S.tool + (st.step || '')).toLowerCase()); }
  const step = (s) => { st.step = s ? '.' + s : ''; hint(); };

  // ---------------------------------------------------------------------------------------------------------- the tools
  function click(p, e) {
    const tool = A.S.tool; st.tool = tool;
    if (PT_TOOLS.includes(tool)) { pointClick(p, e); return; }   // MW.1698
    if (tool === 'dimPts' || tool === 'dimChain') {
      if (st.phase === 'place') { placeAt(p); return; }
      const r = pickAt(p, e);
      const last = st.refs[st.refs.length - 1], lp = last ? refPoint(last, ctxFor(A.S.level), A.S.level)?.p : null;
      if (lp && len(sub(lp, r.p)) < 0.5) { if (tool === 'dimChain' && st.refs.length >= 2) endPoints(); return; }   // the second click of a double click
      {   // FX.1266: two faces of one wall in an Aligned dimension are measured square to the wall (from the same place along it), as its thickness or its core
        const f = st.refs[0];
        if (tool === 'dimPts' && st.refs.length === 1 && opt.axis === 'aligned' && f?.k === 'w' && r.ref.k === 'w' && f.wall === r.ref.wall && f.reference !== r.ref.reference) {
          const R = { ...r.ref, station: f.station }, q = referencePoint(R, ctxFor(A.S.level).walls, A.S.level);
          if (q) { r.ref = R; r.p = q; }
        }
      }
      st.refs.push(withCache(r)); st.tab = null;
      if (tool === 'dimPts' && st.refs.length === 2) {
        const g = geomOf({ ...pseudo(), offset: 0 });
        if (!g) { st.refs.pop(); A.host.status(t('coincident'), true); return; }
        st.phase = 'place'; step('place');
      } else step(st.refs.length ? 'next' : '');
      return;
    }
    if (tool === 'dimWall') {
      if (st.wall) { const { rec } = wallChain(st.wall, p); commitRec({ ...rec, offset: offsetThrough(rec, p) }, 'chain'); resetSt(); st.tool = tool; step(''); return; }
      const w = wallAt(p);
      if (!w) { A.host.status(t('pickwall'), true); return; }
      st.wall = w; step('place'); return;
    }
    if (tool === 'dimAngle') { angleClick(p, e); return; }
    if (tool === 'spot') {
      const r = pickAt(p, e);
      commitRec({ kind: 'spot', ...base(), ref: withCache(r), z: opt.spotZ, rel: opt.spotRel, prefix: opt.prefix, suffix: opt.suffix, side: opt.side }, 'spot');
      return;
    }
    if (tool === 'annoSymbol') {
      symbolChoices();
      if (!opt.symFamily) { A.host.status(t('symbol.make'), true); return; }
      commitRec({ kind: 'symbol', ...base(), p: A.snapAt(p, e)?.p || p, rot: opt.symRot, family: opt.symFamily }, 'symbol');
      return;
    }
    if (tool === 'tagMark') { tagClick(p); return; }
    if (tool === 'tagLike') { likeClick(p); return; }
    if (tool === 'tagTread') { treadClick(p); return; }   // MW.601
    if (tool === 'tagAll') return;   // the panel's button does the work
    if (tool === 'noteText') { const q = A.snapAt(p, e)?.p || p; askText('', (txt) => { if (txt) commitRec({ kind: 'text', ...base(), p: q, text: txt, rot: 0 }, 'text'); }); return; }
    if (tool === 'noteLeader') {
      if (!st.tip) { st.tip = withCache(pickAt(p, e)); step('place'); return; }
      const q = A.snapAt(p, e)?.p || p, tip = st.tip; st.tip = null; step('');
      askText('', (txt) => { if (txt) commitRec({ kind: 'text', ...base(), p: q, text: txt, rot: 0, ref: tip }, 'leader'); });
    }
  }
  // ---------------------------------------------------------------------------------------------------------- MW.1698: points in and out
  const pointOf = (d) => (r) => refPoint(r, ctxFor(d.storey ?? A.S.level), d.storey ?? A.S.level)?.p || null;
  const edited = () => items.find((x) => x.guid === st.edit && x.view === view() && isDimRec(x)) || null;
  /** A result of addRef / removeRef / moveRef as the fields resave lays over the record. */
  const asPatch = (spec) => ({ along: undefined, overall: undefined, ...spec });
  function savePoints(d, spec, key) { resave(d, asPatch(spec), t('dimpt.' + key)); repick = [keyOf(d)]; }
  function startPoints(tool) {
    const d = st.edit && PT_TOOLS.includes(A.S.tool) ? edited() : single();
    if (!isDimRec(d)) { A.host.status(t('dimpt.pick'), true); return; }
    if (tool === 'dimRemPt' && d.refs.length <= 2) { A.host.status(t('dimpt.two'), true); return; }
    A.setTool(tool);
    if (A.S.tool === tool) { st.tool = tool; st.edit = d.guid; }
  }
  /** The point of the dimension whose witness line (or measured point) is under p → { k (drawn order), from, to } | null. */
  function witnessAt(d, p) {
    const F = dimFrame(d, pointOf(d));
    if (!F) return null;
    const tol = A.pv().pxToMm(9);
    let best = null;
    F.order.forEach((i, k) => {
      const from = F.pts[i], foot = [F.origin[0] + F.n[0] * d.offset + F.u[0] * F.s[i], F.origin[1] + F.n[1] * d.offset + F.u[1] * F.s[i]];
      const dir = unit(sub(foot, from)) || F.n, to = [foot[0] + dir[0] * 2 * ratio(), foot[1] + dir[1] * 2 * ratio()];
      const ab = sub(to, from), v = Math.max(0, Math.min(1, dot(sub(p, from), ab) / (dot(ab, ab) || 1))), dist = len(sub(p, [from[0] + ab[0] * v, from[1] + ab[1] * v]));
      if (dist <= tol && (!best || dist < best.dist)) best = { k, from, to, dist };
    });
    return best;
  }
  function pointClick(p, e) {
    const d = edited();
    if (!d) { A.setTool('select'); return; }
    if (A.S.tool === 'dimAddPt') {
      const out = addRef(specOf(d), withCache(pickAt(p, e)), pointOf(d));
      st.tab = null;
      if (out.error) { A.host.status(A.t(out.error), true); return; }
      savePoints(d, out.spec, 'add');
      return;
    }
    const hit = witnessAt(d, p);
    if (!hit) return;
    const out = removeRef(specOf(d), hit.k, pointOf(d));
    if (out.error) { A.host.status(A.t(out.error), true); return; }
    savePoints(d, out.spec, 'remove');
    if (out.spec.refs.length <= 2) A.setTool('select');   // two points are left: the command is done
  }
  function pointOverlay(o) {
    const d = edited();
    if (!d) return;
    const F = dimFrame(d, pointOf(d));
    if (F) o.points.push(...F.pts);
    if (!st.at) return;
    if (A.S.tool === 'dimRemPt') {
      const hit = witnessAt(d, st.at);
      if (hit) { o.lines.push([...hit.from, ...hit.to]); o.hud = { p: st.at, text: t('dimpt.hud') }; }
      return;
    }
    const r = pickAt(st.at, null);
    if (!r) return;
    const out = addRef(specOf(d), withCache(r), pointOf(d)), g = out.spec && geomOf({ ...out.spec, storey: d.storey });
    if (g) o.dims.push(...g.dims);
    o.snap = { p: r.p, kind: r.snapKind || 'free' };
    o.hud = { p: r.p, text: out.error ? A.t(out.error) : hudText(r) };
  }
  /** A dragged point grip: onto another point of the dimension takes it out, onto an element moves it, empty space puts it back. */
  function pointDrop(dr) {
    const d = dr.d, F = dimFrame(d, pointOf(d));
    if (!F) return {};
    const tol = A.pv().pxToMm(9);
    if (F.order.some((i, k) => k !== dr.k && len(sub(F.pts[i], dr.cur)) <= tol)) return { ...removeRef(specOf(d), dr.k, pointOf(d)), key: 'remove' };
    const r = dr.pick;
    if (!r || r.kind === 'free' || len(sub(r.p, F.pts[F.order[dr.k]])) < 0.5) return {};
    return { ...moveRef(specOf(d), dr.k, withCache(r), pointOf(d)), key: 'move' };
  }
  // ---------------------------------------------------------------------------------------------------------- MW.85: marks on doors, windows and walls
  /** The choices for a mark's words; the two material ones are for walls only. */
  const srcChoices = (wall, of = null) => of && SERVICE_OF.includes(of) ? SERVICE_SRC[of].map((v) => [v, t('mark.src.' + v)]) : [['mark', t('mark.src.mark')], ['type', t('mark.src.type')], ...(wall ? [['core', t('mark.src.core')], ['layers', t('mark.src.layers')]] : []), ['keynote', t('mark.src.keynote')]];
  const marksHere = () => items.filter((d) => d.kind === 'mark' && !d.issue && d.view === view());
  const taggedBy = (guid) => marksHere().find((m) => refGuid(m.ref) === guid) || null;
  const markRec = (of, guid, extra = {}) => ({ kind: 'mark', ...base(), of, ref: markRef(of, guid), ...extra });
  /** The door, window or wall under p: an opening first (its width along the wall), else the wall. */
  function elementAt(p) {
    const ctx = ctxFor(A.S.level), tol = A.pv().pxToMm(12);
    let best = null;
    for (const o of ctx.openings) {
      if (o.storey !== A.S.level) continue;
      const f = markFrame({ ref: markRef(o.kind, o.guid), of: o.kind, storey: A.S.level }, ctx);
      if (!f) continue;
      const d = sub(p, f.C), al = Math.abs(dot(d, f.u)), ac = Math.abs(dot(d, f.n));
      if (al <= o.width / 2 + tol && ac <= f.wall.t / 2 + tol && (!best || al + ac < best.d)) best = { of: o.kind, guid: o.guid, frame: f, d: al + ac };
    }
    if (best) return best;
    // MW.607: a duct or pipe run (its section, or a few pixels), an air terminal, fixture or equipment piece (its footprint)
    const S = ctx.services || {}, sec = (x) => ({ of: x.of, guid: x.guid, frame: markFrame({ ref: markRef(x.of, x.guid), of: x.of, storey: A.S.level }, ctx) });
    let sv = null;
    for (const r of S.runs || []) {
      if (r.storey !== A.S.level) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i], ab = sub(b, a), l2 = dot(ab, ab);
        if (l2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)), d = len(sub(p, [a[0] + ab[0] * k, a[1] + ab[1] * k]));
        if (d <= (r.half || 100) + tol && (!sv || d < sv.d)) sv = { ...sec(r), d };
      }
    }
    for (const x of S.devices || []) {
      if (x.storey !== A.S.level) continue;
      const d = len(sub(p, x.p));
      if (d <= (x.half || 300) + tol && (!sv || d < sv.d)) sv = { ...sec(x), d };
    }
    if (sv && sv.frame) return sv;
    const w = wallAt(p);
    if (!w) return null;
    const f = markFrame({ ref: markRef('wall', w.guid), of: 'wall', storey: A.S.level }, ctx);
    return f ? { of: 'wall', guid: w.guid, frame: f } : null;
  }
  const newMarkSpec = (e) => {
    const r = ratio();
    return markRec(e.of, e.guid, { src: e.of === 'wall' ? markSrcOf(opt.markSrc) : SERVICE_OF.includes(e.of) ? srcFor(e.of, opt.markSrc === 'type' || opt.markSrc === 'keynote' ? opt.markSrc : SERVICE_SRC[e.of][0]) : opt.markSrc === 'type' || opt.markSrc === 'keynote' ? opt.markSrc : 'mark', shape: opt.markShape === 'auto' ? defaultShape(e.of) : opt.markShape, offset: defaultOffset(e.frame, r), leader: opt.markLeader });
  };
  function tagClick(p) {
    const e = elementAt(p);
    if (!e) { A.host.status(t('mark.pick'), true); return; }
    if (taggedBy(e.guid)) { A.host.status(t('mark.already'), true); return; }
    commitRec(newMarkSpec(e), 'mark');
  }
  // MW.601: a tag on one stair tread. The step under p: a stair of this level first, else one that shows here from another.
  function treadAt(p) {
    const inside = (poly) => { let on = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };
    const hits = [], up = (ctxFor(A.S.level).levels || []).slice().sort((x, y) => x.elevation - y.elevation), at = up.findIndex((l) => l.id === A.S.level), below = at > 0 ? up[at - 1].id : null;
    for (const S of (ctxFor(A.S.level).stairs || []).filter((x) => x.storey === A.S.level || x.storey === below)) for (const st of S.steps) if (st.poly && inside(st.poly)) hits.push({ stair: S, step: st });
    return hits.find((h) => h.stair.storey === A.S.level) || hits[0] || null;
  }
  const treadMarkOf = (stair, step) => marksHere().find((m) => m.of === 'step' && m.ref.el === stair && m.ref.step === step) || null;
  function treadClick(p) {
    const hit = treadAt(p);
    if (!hit) { A.host.status(A.t('stairno.pick'), true); return; }
    const rec = { kind: 'mark', ...base(), of: 'step', ref: { k: 's', el: hit.stair.guid, step: hit.step.k }, at: [0, 0], src: 'mark', shape: opt.markShape === 'auto' ? 'none' : opt.markShape, going: opt.treadGoing, rise: opt.treadRise, leader: opt.treadGoing || opt.treadRise || opt.markLeader, offset: [0, 0] };
    const f = markFrame({ ...rec, storey: A.S.level }, ctxFor(A.S.level));
    if (!f) return;
    rec.at = f.C.slice(); rec.offset = defaultOffset(f, ratio());
    const old = treadMarkOf(hit.stair.guid, hit.step.k);
    commitRec(old ? { ...rec, guid: old.guid, offset: old.offset } : rec, 'mark');
  }
  const selGuids = () => {
    const keys = new Set(A.selectedKeys()), ctx = ctxFor(A.S.level), out = new Set();
    for (const o of ctx.openings) if (keys.has(A.kb() + o.id)) out.add(o.guid);
    for (const w of ctx.walls) if (keys.has(A.kb() + w.id)) out.add(w.guid);
    for (const x of [...(ctx.services?.runs || []), ...(ctx.services?.devices || [])]) if (keys.has(A.kb() + x.id)) out.add(x.guid);
    return out;
  };
  function likePlan() {
    const ex = tm.example && markExample(tm.example);
    if (!ex || !level()) return null;
    const ctx = ctxFor(A.S.level), storey = A.S.level;
    const r = markTargets({ ctx, storey, example: ex, tags: marksHere(), scope: tm.like.scope, selected: selGuids(), replace: tm.like.replace });
    const sp = markSpecs({ items: r.items, example: ex, parts: tm.like, view: view(), level: level().guid, ctx, ratio: ratio(), storey });
    const all = [...sp.place, ...sp.move];
    for (const s of all) { const ov = tm.over.get(refGuid(s.ref)); if (ov) s.offset = ov; }
    const changing = new Set(all.map((s) => refGuid(s.ref)));
    const fixed = marksHere().filter((m) => !changing.has(refGuid(m.ref))).map((m) => ({ ...specOf(m) }));
    const list = all.map((s) => ({ key: refGuid(s.ref), spec: s }));
    const bad = markClashes(list, fixed, ctx, storey, ratio(), activeTurn());
    return { place: sp.place, move: sp.move, all, list, fixed, bad, left: r.left, ctx, storey };
  }
  function likeClick(p) {
    const tol = A.pv().pxToMm(10);
    let hit = null;
    for (const d of marksHere()) {
      const g = geomOf(d); if (!g) continue;
      for (const s of g.pick) { const a = [s[0], s[1]], b = [s[2], s[3]], ab = sub(b, a), l2 = dot(ab, ab) || 1, u = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)); if (len(sub(p, [a[0] + ab[0] * u, a[1] + ab[1] * u])) <= tol) { hit = d; break; } }
      if (hit) break;
    }
    if (!hit || hit.of === 'step') { A.host.status(t(tm.example ? 'like.pickmark' : 'like.untagged'), true); return; }
    tm.example = hit; tm.over.clear(); A.host.status(t('like.picked', { text: markText(hit, markFrame({ ...hit, storey: A.S.level }, ctxFor(A.S.level))) }));
    likeInfo();
  }
  function likeApply() {
    const pl = likePlan();
    if (!pl || !pl.all.length) { A.host.status(t('like.nothing'), true); return; }
    A.commit(savePlanAnnos(pl.all), { label: t('like.undo', { n: pl.all.length }), verb: A.t('model.verb.drew') });
    tm.over.clear();
  }
  function likeNudge() {
    const pl = likePlan(); if (!pl) return;
    const r = markNudge(pl.list, pl.fixed, pl.ctx, pl.storey, ratio(), activeTurn());
    for (const x of r.list) if (r.moved.includes(x.key)) tm.over.set(x.key, x.spec.offset);
    A.host.status(t('like.nudged', { moved: r.moved.length, stuck: r.stuck.length })); likeInfo(); A.drawOverlay();
  }
  // "Tag all untagged in this view": every door, window and wall of the level that has no mark yet, in one undo step
  const ALL_KINDS = ['door', 'window', 'wall', 'duct', 'pipe', 'terminal', 'fixture', 'equipment'];
  const allKinds = () => ALL_KINDS.filter((k) => opt['all' + k[0].toUpperCase() + k.slice(1)]);
  const allPlan = () => {
    if (!level()) return { specs: [], counts: {}, skipped: {} };
    const ctx = ctxFor(A.S.level), P = markAllPlan({ ctx, storey: A.S.level, tags: marksHere(), kinds: allKinds(), wallSrc: opt.allWallSrc, src: opt.allWallSrc === 'keynote' || opt.markSrc === 'keynote' ? 'keynote' : opt.markSrc === 'type' ? 'type' : 'mark', shape: opt.markShape, leader: opt.markLeader, view: view(), level: level().guid, ratio: ratio(), minRun: opt.allMinRun, scope: opt.allScope, selected: selGuids() });
    // the clash nudge of the like tool: a tag that meets another tag or a wall takes the nearest free place
    const list = P.specs.map((sp, k) => ({ key: String(k), spec: sp })), fixed = marksHere().map((m) => ({ ...specOf(m), storey: A.S.level }));
    const r = list.length ? markNudge(list, fixed, ctx, A.S.level, ratio(), activeTurn()) : { list: [] };
    return { ...P, specs: r.list.map((x) => x.spec) };
  };
  /** "3 ducts, 2 pipes …" for the kinds with a count, and what was skipped for being short. */
  const allWords = (P) => {
    const n = ALL_KINDS.filter((k) => P.counts[k] > 0 || (k in P.counts && !Object.values(P.counts).some((v) => v > 0))).map((k) => t('all.n.' + k, { n: P.counts[k] }));
    const sk = ALL_KINDS.reduce((a, k) => a + (P.skipped[k] || 0), 0);
    const nk = ALL_KINDS.reduce((a, k) => a + (P.noKeynote?.[k] || 0), 0);   // MW.1093: with Keynote chosen, elements that have none are left out and counted
    return n.join(', ') + (sk ? ' ' + t('all.skipped', { n: sk, len: L(opt.allMinRun) }) : '') + (nk ? ' ' + t('all.nokey', { n: nk }) : '');
  };
  let allEl = null;
  function allInfo() {
    if (!allEl) return;
    const P = allPlan();
    allEl.textContent = P.specs.length || Object.keys(P.counts).length ? t('all.info2', { text: allWords(P) }) : t('all.none.ticked');
  }
  function allApply() {
    const P = allPlan();
    if (!P.specs.length) { A.host.status(allKinds().length ? t('all.nothing') : t('all.none.ticked'), true); return; }
    A.commit(savePlanAnnos(P.specs), { label: t('all.undo', { n: P.specs.length }), verb: A.t('model.verb.drew') });
    A.host.status(t('all.done2', { n: P.specs.length, text: allWords(P) })); allInfo();
  }
  let infoEl = null;
  function likeInfo() {
    if (!infoEl) return;
    const pl = likePlan();
    infoEl.textContent = !tm.example ? t('like.none') : t('like.info', { n: pl.place.length, m: pl.move.length, k: pl.bad.size, left: pl.left });
  }
  function endPoints() {
    if (st.refs.length < 2) { A.host.status(t('chain.few'), true); return; }
    st.phase = 'place'; step('place');
  }
  function angleClick(p, e) {
    const ctx = ctxFor(A.S.level);
    if (st.phase === 'place') {
      const rec = anglePseudo(p);
      if (!rec) { A.host.status(t('angle.parallel'), true); return; }
      commitRec(rec, 'angle'); resetSt(); st.tool = 'dimAngle'; step(''); return;
    }
    if (!st.pts.length) {
      const w = wallAt(p);
      if (w && st.angle.length < 2) {
        if (st.angle[0]?.guid === w.guid) return;
        st.angle.push(w);
        if (st.angle.length === 2) { if (!lineCross(st.angle[0].a, st.angle[0].b, w.a, w.b)) { st.angle.pop(); A.host.status(t('angle.parallel'), true); return; } st.phase = 'place'; step('place'); } else step('wall2');
        return;
      }
      if (st.angle.length) return;
    }
    const r = pickAt(p, e); st.pts.push(withCache(r));
    if (st.pts.length === 3) { st.phase = 'place'; step('place'); } else step('pts' + st.pts.length);
    void ctx;
  }
  function anglePseudo(p) {
    if (st.angle.length === 2) {
      const [w1, w2] = st.angle, V = lineCross(w1.a, w1.b, w2.a, w2.b);
      if (!V) return null;
      const u1 = unit(sub(w1.b, w1.a)), u2 = unit(sub(w2.b, w2.a));
      const d = sub(p, V);
      return { kind: 'angle', ...base(), mode: 'walls', walls: [w1.guid, w2.guid], signs: [dot(d, u1) >= 0 ? 1 : -1, dot(d, u2) >= 0 ? 1 : -1], r: Math.max(len(d), 3 * ratio()) };
    }
    if (st.pts.length === 3) { const V = refPoint(st.pts[0], ctxFor(A.S.level), A.S.level)?.p; if (!V) return null; return { kind: 'angle', ...base(), mode: 'pts', refs: st.pts, r: Math.max(len(sub(p, V)), 3 * ratio()) }; }
    return null;
  }
  const reset = () => { const had = st.refs.length || st.wall || st.angle.length || st.pts.length || st.tip; resetSt(); st.tool = A.S.tool; step(''); return !!had; };

  // ---------------------------------------------------------------------------------------------------------- overlay
  function overlay(o) {
    const tool = A.S.tool, at = st.at;
    const sel = single();
    if (sel && A.S.tool === 'select') showGrips(o, sel);
    if (PT_TOOLS.includes(tool)) { pointOverlay(o); return; }   // MW.1698
    if (st.drag) { const patch = st.drag.what === 'pt' ? pointDrop(st.drag).spec && asPatch(pointDrop(st.drag).spec) : dragPatch(st.drag); const g = geomOf({ ...st.drag.d, ...patch }); if (g) { o.dims.push(...g.dims); (o.annos ||= []).push({ prims: g.prims }); } return; }
    if (tool === 'tagLike') {   // the preview: new marks the way the example is set, a cross on the ones that would clash
      const pl = likePlan();
      if (!pl) return;
      for (const s of pl.all) {
        const g = geomOf({ ...s, storey: A.S.level }); if (!g) continue;
        const prims = g.prims.map((q) => (q.t === 'poly' || q.t === 'arc' ? { ...q, dash: [1.2, 0.8] } : q));
        if (pl.bad.has(refGuid(s.ref))) { const c = g.handle, r = g.capMm; prims.push({ t: 'poly', pts: [[c[0] - r, c[1] - r], [c[0] + r, c[1] + r]], w: 0.35 }, { t: 'poly', pts: [[c[0] - r, c[1] + r], [c[0] + r, c[1] - r]], w: 0.35 }); }
        (o.annos ||= []).push({ prims });
      }
      return;
    }
    if (tool === 'annoSymbol') {
      if (st.at && opt.symFamily) { const g = geomOf({ kind: 'symbol', ...base(), p: A.snapAt(st.at, null)?.p || st.at, rot: opt.symRot, family: opt.symFamily }); if (g) (o.annos ||= []).push({ prims: g.prims }); }
      return;
    }
    if (tool === 'tagTread') { const h = st.at && treadAt(st.at); if (h) o.hud = { p: st.at, text: A.t('stairno.hud', { n: h.step.k }) }; return; }
    if (tool === 'tagMark') { if (st.at) { const e = elementAt(st.at); if (e) { o.points.push(e.frame.C); o.hud = { p: e.frame.C, text: taggedBy(e.guid) ? t('mark.already') : t('mark.hud.' + e.of) }; } } return; }
    if (!TOOLS.includes(tool)) return;
    const ctx = ctxFor(A.S.level);
    for (const r of st.refs) { const q = refPoint(r, ctx, A.S.level)?.p; if (q) o.points.push(q); }
    for (const r of st.pts) { const q = refPoint(r, ctx, A.S.level)?.p; if (q) o.points.push(q); }
    if (st.tip) { const q = refPoint(st.tip, ctx, A.S.level)?.p; if (q) o.points.push(q); }
    for (const w of st.angle) o.lines.push([...w.a, ...w.b]);
    if (!at) return;
    const place = st.phase === 'place' || (tool === 'dimWall' && st.wall) || (tool === 'noteLeader' && st.tip);
    if (!place || tool === 'dimAngle') {
      if (tool === 'dimWall') { const w = wallAt(at); if (w) { o.lines.push([...w.a, ...w.b]); o.hud = { p: at, text: t('pick.wall') }; } return; }
      if (tool === 'dimAngle' && st.phase !== 'place') {
        const w = !st.pts.length ? wallAt(at) : null;
        if (w) { o.lines.push([...w.a, ...w.b]); o.hud = { p: at, text: t('pick.wall') }; return; }
      }
      if (tool !== 'dimAngle' || st.phase !== 'place') {
        const r = pickAt(at, null);
        if (r) {
          o.snap = { p: r.p, kind: r.snapKind || 'free' };
          const wr = r.ref?.k === 'w' ? wallsHere().find((w) => w.guid === r.ref.wall) : null;
          o.hud = { p: r.p, text: hudText(r) + (wr && !st.tab && r.kind === 'wallface' && wallFaces(wr).length > 3 ? ' · ' + t('pick.tabmore') : '') };
          if (wr && (r.kind === 'wallface' || r.kind === 'wallend')) o.lines.push(...faceLine(wr, r.reference));   // FX.1266: the face along the whole wall
        }
        const last = st.refs[st.refs.length - 1];
        const lp = last ? refPoint(last, ctx, A.S.level)?.p : null;
        if (lp && r) o.dashed.push([...lp, ...r.p]);
        return;
      }
    }
    if (tool === 'dimPts' || tool === 'dimChain') {
      const rec = pseudo();
      if (rec) { const g = geomOf({ ...rec, offset: offsetThrough(rec, at) }); if (g) o.dims.push(...g.dims); }
    } else if (tool === 'dimWall' && st.wall) {
      const { rec } = wallChain(st.wall, at), g = geomOf({ ...rec, offset: offsetThrough(rec, at) });
      if (g) o.dims.push(...g.dims);
    } else if (tool === 'dimAngle') {
      const rec = anglePseudo(at), g = rec && geomOf(rec);
      if (g) (o.annos ||= []).push({ prims: g.prims });
    } else if (tool === 'noteLeader' && st.tip) {
      const q = A.snapAt(at, null)?.p || at, g = geomOf({ kind: 'text', ...base(), p: q, text: t('text.preview'), rot: 0, ref: st.tip });
      if (g) (o.annos ||= []).push({ prims: g.prims });
    }
  }
  function move(p, e) {
    st.at = p; st.tool = A.S.tool;
    if (A.S.tool === 'spot' || A.S.tool === 'noteText') {
      const r = pickAt(p, e);
      A.S.hover = null; st.preview = r;
    }
  }
  const spotText = (r) => { const lv = level(); return (opt.prefix ? opt.prefix + ' ' : '') + spotWords((opt.spotRel ? 0 : lv?.elevation || 0) + opt.spotZ, A.units(), null, altOf(null, ctxFor(A.S.level).dimAlt, A.units())) + (opt.suffix ? ' ' + opt.suffix : ''); };
  // a preview for the one-click tools
  const baseOverlay = overlay;
  function overlayAll(o) {
    baseOverlay(o);
    if (A.S.tool === 'tagLike') likeInfo();
    const tool = A.S.tool;
    if ((tool === 'spot' || tool === 'noteText') && st.at) {
      const r = pickAt(st.at, null);
      if (r) { o.snap = { p: r.p, kind: r.snapKind || 'free' }; o.hud = { p: r.p, text: tool === 'spot' ? spotText(r) + ' · ' + hudText(r) : hudText(r) }; }
    }
  }

  // ---------------------------------------------------------------------------------------------------------- selecting, grips, properties
  const keyOf = (d) => A.kb() + d.id;
  const single = () => { const keys = A.selectedKeys(); if (keys.length !== 1) return null; return items.find((d) => keyOf(d) === keys[0] && d.view === view()) || null; };
  function gripsOf(d) {
    const g = geomOf(d); if (!g || othersNote(d)) return [];
    if (d.kind === 'dim' || d.kind === 'chain') { const e0 = g.dims.find((x) => !x.overall) || g.dims[0]; const u = unit(sub(e0.b, e0.a)) || [1, 0], n = [-u[1], u[0]]; const F = dimFrame(d, pointOf(d)); return [{ p: [(e0.a[0] + e0.b[0]) / 2 + n[0] * e0.off, (e0.a[1] + e0.b[1]) / 2 + n[1] * e0.off], kind: 'mid', what: 'off' }, ...(F ? F.order.map((i, k) => ({ p: F.pts[i], kind: 'end', what: 'pt', k })) : [])]; }   // MW.1698: a grip on each measured point
    if (d.kind === 'angle') return [{ p: g.handle, kind: 'mid', what: 'r' }];
    if (d.kind === 'spot') return [{ p: g.P, kind: 'end', what: 'ref' }];
    if (d.kind === 'symbol') return [{ p: d.p, kind: 'end', what: 'p' }];
    if (d.kind === 'mark') return [{ p: g.handle, kind: 'mid', what: 'markAt' }];
    if (d.kind === 'text') return [{ p: d.p, kind: 'end', what: 'p' }, ...(g.tip ? [{ p: g.tip, kind: 'end', what: 'tip' }] : [])];
    return [];
  }
  function showGrips(o, d) { (o.grips ||= []).push(...gripsOf(d)); }
  function dragPatch(dr) {
    const { d, what, cur } = dr;
    if (what === 'off') return { offset: offsetThrough({ ...specOf(d), storey: d.storey }, cur) };
    if (what === 'r') { const V = geomOf(d)?.V; return V ? { r: Math.max(len(sub(cur, V)), 2 * ratio()) } : {}; }
    if (what === 'markAt') { const f = geomOf(d)?.frame; return f ? { offset: offsetOf(f, cur) } : {}; }
    if (what === 'p') return { p: dr.snap || cur };
    if (what === 'body') return { p: [d.p[0] + cur[0] - dr.from[0], d.p[1] + cur[1] - dr.from[1]] };
    if (what === 'ref' || what === 'tip') return what === 'ref' ? { ref: withCache(dr.pick) } : { ref: withCache(dr.pick) };
    return {};
  }
  function down(p, e) {
    const d = single();
    if (!d || A.S.tool !== 'select') return false;
    const tol = A.pv().pxToMm(9);
    let gr = gripsOf(d).find((x) => len(sub(x.p, p)) <= tol);
    if (!gr && d.kind === 'symbol') {   // MW.748: a picked symbol is dragged by any part of it
      const box = geomOf(d)?.box, xs = box?.map((q) => q[0]), ys = box?.map((q) => q[1]);
      if (box && p[0] >= Math.min(...xs) && p[0] <= Math.max(...xs) && p[1] >= Math.min(...ys) && p[1] <= Math.max(...ys)) gr = { what: 'body' };
    }
    if (!gr) return false;
    st.drag = { d, what: gr.what, k: gr.k, cur: p, from: p, moved: false };
    return true;
  }
  function drag(p, e) {
    const dr = st.drag; if (!dr) return;
    dr.cur = p; dr.moved = true;
    if (dr.what === 'p') dr.snap = A.snapAt(p, e)?.p || p;
    if (dr.what === 'ref' || dr.what === 'tip' || dr.what === 'pt') dr.pick = pickAt(p, e);
  }
  function up(p, e, { moved, cancel } = {}) {
    const dr = st.drag; st.drag = null;
    if (!dr || cancel || !(moved ?? dr.moved)) return;
    drag(p, e);
    if (dr.what === 'pt') { const out = pointDrop(dr); if (out.error) A.host.status(A.t(out.error), true); else if (out.spec) savePoints(dr.d, out.spec, out.key); return; }   // MW.1698
    resave(dr.d, dragPatch(dr));
  }
  function describe(r) {
    if (!r) return '';
    if (r.k === 'p') return t('ref.free');
    if (r.k === 'w') return A.t('dimension.ref.' + String(r.reference).toLowerCase()) + (r.station === 0 || r.station === 1 ? ' · ' + t('ref.end') : '');
    if (r.k === 'o') return t('ref.open.' + r.edge) + ' · ' + A.t('dimension.ref.' + String(r.reference).toLowerCase());
    if (r.k === 'c') return t(r.at === 'c' ? 'ref.colcentre' : 'ref.colcorner');
    if (r.k === 'g') return t('ref.grid', { tag: r.grid });
    if (r.k === 'x') return t('ref.gridcross', { tag: r.grids.join(' / ') });
    return '';
  }
  /** 0.13 MU.1: Units for one dimension (asks first when the drawing would start mixing units) and the drawing's mixed-units line. */
  function unitsFields(d, k) {
    const w = writer(); const recs = w ? readAllDims(w) : [];
    const opts = [['', measuresOwn(d, A.S.data) ? A.t('objunits.follow') : A.t('mixu.drawing', { u: A.t('model.units.' + A.units()) })], ...UNITS.map((u) => [u, A.t('model.units.' + u)])];   // MU.3
    k.field(A.t('mixu.units'), k.select(opts, UNITS.includes(d.units) ? d.units : '', 'data-pa-units', (v) => setDimUnits({ A, t: A.t, recs, rec: d, units: v, save: (u) => resave(d, { units: u || undefined }) })));
    altFields({ A, t: A.t, k, rec: d, drawingAlt: w ? readDrawingAlt(w) : '', save: (v) => resave(d, { alt: v || undefined }) });   // 0.13 MU.2
    const note = mixedNote({ A, t: A.t, el, recs });
    if (note) k.field('', note);
  }
  // 0.13 MU.3: a dimension written in the units of what it measures: its value rows say the figures as drawn
  function ownUnitKit(k, g) {
    const words = (list) => list.map((x) => x.text).join(' + ');
    const rows = { [t('prop.value')]: words(g.dims.filter((x) => !x.overall)), [t('prop.overall')]: words(g.dims.filter((x) => x.overall)) };
    return { ...k, field: (label, node) => k.field(label, rows[label] ? el('span', {}, rows[label]) : node) };
  }
  /** MW.1698: every point of the dimension along its line, what it is tied to, a remove button each, and Add point. */
  function pointsField(d, k) {
    const F = dimFrame(d, pointOf(d));
    const list = el('div', { 'data-pa-points': '', style: 'max-height: 14rem; overflow-y: auto' });
    (F ? F.order : d.refs.map((_, i) => i)).forEach((i, n) => {
      const x = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pa-ptremove': String(n), title: t('dimpt.removen', { n: n + 1 }), 'aria-label': t('dimpt.removen', { n: n + 1 }) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }));
      x.addEventListener('click', () => { const out = removeRef(specOf(d), n, pointOf(d)); if (out.error) A.host.status(A.t(out.error), true); else savePoints(d, out.spec, 'remove'); });
      list.append(el('div', { 'data-pa-point': '', style: 'display: flex; gap: .5rem; align-items: center; justify-content: space-between' }, el('span', {}, t('dimpt.point', { n: n + 1 }) + ': ' + describe(d.refs[i])), x));
    });
    k.field('', list);
    k.field('', k.button(t('dimpt.add'), 'data-pa-ptadd', () => startPoints('dimAddPt')));
  }
  function props(selected, k) {
    const ds = selected.map((s) => items.find((d) => d.guid === s.guid)).filter(Boolean);
    if (ds.length !== 1) return ds.length ? { title: t('title.many', { n: ds.length }) } : null;
    const d = ds[0], g = geomOf(d), title = t('title.' + d.kind);
    const text = (attr, value, onChange, tag = 'input') => { const i = el(tag, { className: 'bc-input', [attr]: '' }); if (tag === 'textarea') i.rows = 3; spellable(i, tag === 'textarea' ? 'words' : 'code'); i.value = value; i.addEventListener('change', () => onChange(i.value)); return i; };
    if (othersNote(d)) { k.field(t('prop.text'), el('span', { 'data-pa-othertext': '' }, d.text || '')); k.field('', partyControl({ writer, value: d.privateTo })); return { title }; }   // MW.1639
    if (!g) { k.field(t('prop.value'), el('span', {}, t('prop.missing'))); return { title }; }
    if (g.dims?.some((x) => x.units)) k = ownUnitKit(k, g);   // 0.13 MU.3
    if (d.kind === 'dim' || d.kind === 'chain') {
      const segs = g.dims.filter((x) => !x.overall);
      const F = dimFmt(d.units, A.units(), altOf(d, ctxFor(d.storey ?? A.S.level).dimAlt, A.units()));   // 0.13 MU.1: in the dimension's own units; MU.2: with its second unit
      k.field(t('prop.value'), el('span', {}, d.kind === 'dim' ? F(g.dims[0].value) : segs.map((x) => F(x.value)).join(' + ')));
      if (d.kind === 'chain' && g.dims.some((x) => x.overall)) k.field(t('prop.overall'), el('span', {}, F(g.dims.find((x) => x.overall).value)));
      unitsFields(d, k);
      k.field(t('prop.offset'), k.lenInput(d.offset, 'data-pa-offset', (mm) => resave(d, { offset: mm }), { any: true }));
      k.field(t('prop.direction'), k.select(['aligned', 'x', 'y'].map((v) => [v, A.t('dimension.axis.' + v)]), d.axis, 'data-pa-axis', (v) => resave(d, { axis: v })));
      if (d.kind === 'chain') { const c = el('input', { type: 'checkbox', checked: !!d.overall, 'data-pa-overall': '' }); c.addEventListener('change', () => resave(d, { overall: c.checked })); k.field('', el('label', {}, c, ' ' + t('prop.overall.on'))); }
      pointsField(d, k);
    } else if (d.kind === 'angle') {
      k.field(t('prop.value'), el('span', {}, fmtDeg(g.value)));
      k.field(t('prop.radius'), k.lenInput(d.r, 'data-pa-radius', (mm) => resave(d, { r: mm })));
      k.field(t('prop.between'), el('span', {}, d.mode === 'walls' ? t('prop.walls') : t('prop.points')));
    } else if (d.kind === 'spot') {
      k.field(t('prop.value'), el('span', {}, g.text));
      unitsFields(d, k);
      k.field(t('prop.spotz'), k.lenInput(d.z || 0, 'data-pa-z', (mm) => resave(d, { z: mm }), { any: true }));
      k.field(t('prop.from'), k.select([['abs', t('spot.abs')], ['rel', t('spot.rel')]], d.rel ? 'rel' : 'abs', 'data-pa-rel', (v) => resave(d, { rel: v === 'rel' })));
      k.field(t('prop.prefix'), text('data-pa-prefix', d.prefix || '', (v) => resave(d, { prefix: v })));
      k.field(t('prop.suffix'), text('data-pa-suffix', d.suffix || '', (v) => resave(d, { suffix: v })));
      k.field(t('prop.side'), k.select([['1', t('side.right')], ['-1', t('side.left')]], String(d.side === -1 ? -1 : 1), 'data-pa-side', (v) => resave(d, { side: Number(v) })));
      k.field(t('prop.at'), el('span', {}, describe(d.ref)));
    } else if (d.kind === 'symbol') {
      const fams = symbolChoices();
      k.field(t('symbol.family'), k.select(fams.map((f) => [f.key, f.name]), d.family, 'data-pa-symfam', (v) => resave(d, { family: v })));
      k.field(t('symbol.angle'), text('data-pa-symrot', String(d.rot || 0), (v) => { const n = Number(String(v).replace(',', '.')); if (Number.isFinite(n)) resave(d, { rot: n }); }));
      k.field('', k.button(t('symbol.turn'), 'data-pa-symturn', () => resave(d, { rot: (d.rot || 0) + 90 })));
      const own = writer() ? symbolTextOf(writer(), d.family) : null;
      if (own !== null) { const box = text('data-pa-symtext', d.text || own, (v) => resave(d, { text: v.trim() === own ? undefined : v.trim() })); box.maxLength = SYMBOL_TEXT_MAX; k.field(t('symbol.text'), box); }
    } else if (d.kind === 'text') {
      k.field(t('prop.text'), text('data-pa-text', d.text, (v) => { if (v.trim()) resave(d, { text: v.trim() }); }, 'textarea'));
      { const box = partyControl({ writer, value: d.privateTo || '', status: A.host.status, onChange: (privateTo) => resave(d, { privateTo }) }); if (box) k.field('', box); }   // MW.1639
      k.field(t('prop.frame'), k.select([['', t('frame.none')], ...TAG_SHAPES.map((v) => [v, t('frame.' + v)])], d.frame || '', 'data-pa-frame', (v) => resave(d, { frame: v || undefined })));   // MW.638
      k.field(t('prop.field'), k.select([['', t('field.pick')], ...NOTE_FIELDS.map((v) => [v, t('field.' + v)])], '', 'data-pa-field', (v) => { if (!v) return; const ta = A.root.querySelector('[data-pa-text]'); if (ta) { const at = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, at) + '{' + v + '}' + ta.value.slice(ta.selectionEnd ?? at); ta.dispatchEvent(new Event('change')); } }));
      k.field(t('prop.rotation'), text('data-pa-rot', String(d.rot || 0), (v) => { const n = Number(v); if (Number.isFinite(n)) resave(d, { rot: n }); }));
      if (d.ref) { k.field(t('prop.points'), el('span', {}, describe(d.ref))); k.field('', k.button(t('prop.noleader'), 'data-pa-noleader', () => { const { ref, ...rest } = specOf(d); A.commit(savePlanAnno({ ...rest, guid: d.guid, level: level().guid }), { label: title, verb: A.t('model.verb.changed') }); })); }
    }
    if (d.kind === 'mark') {
      const f = g.frame;
      k.field(t('prop.value'), el('span', {}, g.text));
      const tick = (key, label, attr) => { const i = el('input', { type: 'checkbox', checked: !!d[key], [attr]: '' }); i.addEventListener('change', () => resave(d, { [key]: i.checked })); k.field('', el('label', {}, i, ' ' + label)); };
      if (d.of === 'step') { tick('going', A.t('stairno.going'), 'data-pa-mgoing'); tick('rise', A.t('stairno.rise'), 'data-pa-mrise'); }   // MW.601
      else k.field(t('mark.prop.src'), k.select(srcChoices(d.of === 'wall', d.of), srcFor(d.of, markSrcOf(d.src)), 'data-pa-msrc', (v) => resave(d, { src: v })));
      k.field(t('mark.prop.shape'), k.select(MARK_SHAPES.map((v) => [v, t('mark.shape.' + v)]), d.shape, 'data-pa-mshape', (v) => resave(d, { shape: v })));
      const c = el('input', { type: 'checkbox', checked: !!d.leader, 'data-pa-mleader': '' }); c.addEventListener('change', () => resave(d, { leader: c.checked })); k.field('', el('label', {}, c, ' ' + t('mark.prop.leader')));
      k.field(t('mark.prop.along'), k.lenInput(d.offset[0], 'data-pa-malong', (mm) => resave(d, { offset: [mm, d.offset[1]] }), { any: true }));
      k.field(t('mark.prop.across'), k.lenInput(d.offset[1], 'data-pa-macross', (mm) => resave(d, { offset: [d.offset[0], mm] }), { any: true }));
      if (d.of !== 'step') k.field('', k.button(t('mark.like'), 'data-pa-mlike', () => { tm.example = d; tm.over.clear(); A.root.querySelector('[data-mtool="tagLike"]')?.click(); }));
      void f;
      return { title };
    }
    k.field('', k.button(A.t('model.dv.copy'), 'data-mp-dvcopy', () => globalThis.bimcraftViews?.api?.copyToDrafting?.()));   // MW.236
    return { title };
  }

  // ---------------------------------------------------------------------------------------------------------- the extension
  // MW.748: the project's annotation symbols, listed in the options row
  let symSel = null;
  function symbolChoices() {
    const w = writer(), fams = w ? symbolFamilies(w) : [];
    if (!fams.some((f) => f.key === opt.symFamily)) opt.symFamily = fams[0]?.key || '';
    if (symSel) {
      symSel.replaceChildren(...fams.map((f) => el('option', { value: f.key }, f.name)));
      if (!fams.length) symSel.append(el('option', { value: '' }, t('symbol.none')));
      symSel.value = opt.symFamily;
    }
    return fams;
  }
  function addReadyDialog() {
    const w = writer(); if (!w) return;
    openReadySymbols({ root: A.root, t: (k, v) => A.t(k, v), writer: w, status: (m, bad) => A.host.status(m, bad), add: (keys) => {
      const had = new Set(symbolChoices().map((f) => f.key));
      const fresh = keys.filter((k) => !had.has(k));
      if (!fresh.length) return;
      A.commit(addReady(fresh, (k) => A.t(k)), { label: A.t('annos.ready.title'), verb: A.t('model.verb.changed') });   // commit answers nothing: the list is read again here and when the change has settled
      opt.symFamily = fresh[0];
      symbolChoices();
      A.host.status(t('ready.added', { n: fresh.length }));
    } });
  }

  // MW.1706: the plan marks and text notes as tag-arrange-ui.js lines them up
  /** The record as if it were moved by `by` (plan mm). */
  function movedRec(d, by, g = null) {
    if (d.kind === 'text') return { ...d, p: [d.p[0] + by[0], d.p[1] + by[1]] };
    const G = g || geomOf(d);
    return G?.frame ? { ...d, offset: offsetOf(G.frame, [G.handle[0] + by[0], G.handle[1] + by[1]]) } : d;
  }
  const middle = (box) => [box.reduce((s, q) => s + q[0], 0) / box.length, box.reduce((s, q) => s + q[1], 0) / box.length];
  registerTagStore('annos', () => {
    if (hiddenClass()) return [];
    const kb = A.kb(), out = [], gone = A.viewRange()?.designHidden, hide = hidePrivate();
    for (const d of items.filter((x) => !x.issue && (x.kind === 'mark' || x.kind === 'text') && x.view === view() && !itemHidden(x, gone) && !(hide && x.privateTo) && !othersNote(x))) {
      const g = geomOf(d);
      if (!g?.box) continue;
      let box = g.box;
      if (d.kind === 'mark' && d.shape === 'hex') box = g.prims.find((q) => q.t === 'poly' && q.pts.length === 7)?.pts.slice(0, 6) || box;   // the hexagon itself, not its square
      out.push({
        key: kb + d.id, store: 'anno', guid: d.guid, kind: d.kind, box, pos: d.kind === 'text' ? d.p : g.handle,
        at: (by) => {
          const G = by[0] || by[1] ? geomOf(movedRec(d, by, g)) : g;
          return G?.tip && G.from ? { from: d.kind === 'text' ? G.from : middle(G.box), tip: G.tip } : null;
        },
      });
    }
    return out;
  });

  const extension = {
    tools: TOOLS, classes: /^IfcAnnotation$/i,
    draftingViews: true,   // MW.236
    hint: (name) => ('annos.hint.' + name).toLowerCase(),
    typed: (name, text) => {
      if (text === undefined) return name !== 'noteText';
      const q = parseTyped(text, A.units(), { math: true });
      if (q?.kind !== 'abs') { A.host.status(t('coordinates'), true); return false; }
      click([q.x, q.y], null); A.drawOverlay(); return true;
    },
    settled() { const ks = repick; repick = null; if (ks) A.host.select(ks); if (A.S.tool === 'annoSymbol') symbolChoices(); },
    refresh() { ctxCache.clear(); const w = writer(); items = w ? readPlanAnnos(w) : []; },
    ownKeys(set, k) { for (const d of items) set.add(k + d.id); },
    scene(scene) {
      if (hiddenClass()) return;
      const sc = ratio(), kb = A.kb();
      scene.annoRatio = sc;
      const gone = A.viewRange()?.designHidden;   // MW.286: items of a design option the view does not show
      const hide = hidePrivate(), pw = writer();   // MW.1639: "Hide private notes"; noprint = left off every print
      for (const d of items.filter((x) => !x.issue && x.view === view() && !itemHidden(x, gone) && !(hide && x.privateTo))) {
        const by = previewOf(kb + d.id);   // MW.1706: tags dragged together
        const g = geomOf(by ? movedRec(d, by) : d, { key: kb + d.id, turn: scene.turn || 0 });   // MW.246: this view's turn (a sheet may build another view than the screen's)
        if (!g) continue;
        (scene.dims ||= []).push(...g.dims.map((x) => ({ ...x, anno: true })));   // MW.77: a drawn dimension (Annotations only picks these, not the wall's own)
        if (g.prims.length) (scene.annos ||= []).push({ key: kb + d.id, guid: d.guid, kind: d.kind, prims: g.prims, pick: g.pick, ...(d.privateTo && !(pw && printable(pw, d.privateTo)) ? { noprint: true } : {}) });
      }
    },
    pick(key) { const d = items.find((x) => keyOf(x) === key); return d ? { guid: d.guid, label: t('title.' + d.kind) } : null; },
    props,
    remove(selected) { const mine = selected.filter((s) => { const d = items.find((x) => x.guid === s.guid); return !d || !othersNote(d); }); if (mine.length < selected.length) A.host.status(tw('party.readonly', { name: partyName(writer(), items.find((x) => x.guid === selected.find((s) => !mine.includes(s)).guid).privateTo) }), true); return removePlanAnnos(mine.map((s) => s.guid)); },
    move, click, down, drag, up,
    dbl() { if (A.S.tool === 'dimChain' && st.phase === 'points') endPoints(); },
    key(e, low) {
      if (PT_TOOLS.includes(A.S.tool) && e.key === 'Enter') { A.setTool('select'); return true; }
      if (e.key === 'Tab' && (A.S.tool === 'dimPts' || A.S.tool === 'dimChain' || A.S.tool === 'dimAddPt')) return stepFace(e.shiftKey ? -1 : 1);   // FX.1266
      if (e.key === 'Enter' && A.S.tool === 'dimChain' && st.phase === 'points' && st.refs.length) { endPoints(); return true; } return false; },
    escape() { if (PT_TOOLS.includes(A.S.tool)) { A.setTool('select'); return true; } if (!TOOLS.includes(A.S.tool)) return false; return reset(); },
    toolChanged(name) { resetSt(); st.tool = name; if (TOOLS.includes(name)) hint(); if (name === 'annoSymbol') symbolChoices(); if (name === 'tagAll') allInfo(); if (name === 'tagLike') { const d = single(); if (d && d.kind === 'mark' && d.of !== 'step') { tm.example = d; tm.over.clear(); } likeInfo(); } },
    overlay: overlayAll,
  };
  A = modelUi.extend(extension);
  // MW.1698: the two commands: the command search and the right-click menu press these
  for (const [name, tool] of [['add', 'dimAddPt'], ['remove', 'dimRemPt']]) A.root.querySelector(`[data-dimpt="${name}"]`)?.addEventListener('click', () => startPoints(tool));
  const dimAt = (key) => isDimRec(items.find((d) => keyOf(d) === key && d.view === view()));
  registerRclick('dimpoints', (c) => (c.count === 1 && dimAt(c.keys[0]) ? { group: 'context', ids: ['annot.addpoint', 'annot.removepoint'] } : []), { order: 15 });

  // ---------------------------------------------------------------------------------------------------------- the options rows
  const select = (choices, value, change) => { const s = el('select', { className: 'bc-mb-select field-cc' }, ...choices.map(([v, text]) => el('option', { value: v, selected: v === value }, text))); s.addEventListener('change', () => change(s.value)); return s; };
  const axisSel = () => { const s = select(['aligned', 'x', 'y'].map((v) => [v, A.t('dimension.axis.' + v)]), opt.axis, (v) => { opt.axis = v; reset(); }); s.setAttribute('aria-label', A.t('dimension.direction')); return s; };
  const refSel = () => { const s = select([['auto', t('opt.auto')], ...WALL_REFERENCES.map((r) => [r, A.t('dimension.ref.' + r.toLowerCase())])], opt.ref, (v) => { opt.ref = v; }); s.setAttribute('aria-label', t('opt.measure')); return s; };
  const check = (key, label) => { const c = el('input', { type: 'checkbox', checked: !!opt[key] }); c.addEventListener('change', () => { opt[key] = c.checked; }); return el('label', {}, c, ' ' + label); };
  const field = (label, input) => el('label', {}, label + ' ', input);
  const row = (tool, ...kids) => el('div', { className: 'bc-modelbar-row', 'data-mopts': tool, hidden: true }, ...kids);
  const treadTick = (key, label, attr) => { const c = el('input', { type: 'checkbox', checked: !!opt[key], [attr]: '' }); c.addEventListener('change', () => { opt[key] = c.checked; }); return el('label', {}, c, ' ' + label); };
  const rows = [
    row('tagTread', treadTick('treadGoing', A.t('stairno.going'), 'data-tread-going'), treadTick('treadRise', A.t('stairno.rise'), 'data-tread-rise')),
    row('dimPts', field(A.t('dimension.direction'), axisSel()), field(t('opt.measure'), refSel())),
    row('dimChain', field(A.t('dimension.direction'), axisSel()), field(t('opt.measure'), refSel()), check('overall', t('opt.overall'))),
    row('dimWall', check('overall', t('opt.overall')), check('openings', t('opt.openings'))),
    row('dimAngle'),
    row('spot',
      field(t('opt.spotz'), (() => { const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 8, value: L(opt.spotZ), 'data-pa-spotz': '' }); i.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm)) opt.spotZ = mm; i.value = L(opt.spotZ); }); return i; })()),
      field(t('prop.from'), select([['abs', t('spot.abs')], ['rel', t('spot.rel')]], opt.spotRel ? 'rel' : 'abs', (v) => { opt.spotRel = v === 'rel'; })),
      field(t('prop.prefix'), (() => { const i = el('input', { type: 'text', className: 'bc-input', size: 6, 'data-pa-prefix-opt': '' }); i.addEventListener('change', () => { opt.prefix = i.value.trim(); }); return i; })()),
      field(t('prop.suffix'), (() => { const i = el('input', { type: 'text', className: 'bc-input', size: 6, 'data-pa-suffix-opt': '' }); i.addEventListener('change', () => { opt.suffix = i.value.trim(); }); return i; })()),
      field(t('prop.side'), select([['1', t('side.right')], ['-1', t('side.left')]], '1', (v) => { opt.side = Number(v); }))),
    row('noteText'), row('noteLeader'),
    (() => {
      symSel = el('select', { className: 'bc-mb-select field-cc', 'data-pa-symopt': '' });
      symSel.addEventListener('change', () => { opt.symFamily = symSel.value; A.drawOverlay(); });
      const rot = el('input', { type: 'number', className: 'bc-input bc-num', step: 'any', size: 6, value: '0', 'data-pa-symrot-opt': '' });
      rot.addEventListener('change', () => { const n = Number(rot.value); if (Number.isFinite(n)) opt.symRot = ((n % 360) + 360) % 360; rot.value = String(opt.symRot); });
      const lib = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pa-symlib': '' }, t('symbol.families'));
      lib.addEventListener('click', () => window.bimcraftFamilies?.api?.openList());
      const ready = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pa-symready': '' }, t('ready.add'));
      ready.addEventListener('click', addReadyDialog);
      return row('annoSymbol', field(t('symbol.family'), symSel), field(t('symbol.angle'), rot), lib, ready);
    })(),
    row('tagMark', field(t('mark.prop.shape'), select([['auto', t('mark.shape.auto')], ...MARK_SHAPES.map((v) => [v, t('mark.shape.' + v)])], opt.markShape, (v) => { opt.markShape = v; })), field(t('mark.prop.src'), select(srcChoices(true), opt.markSrc, (v) => { opt.markSrc = v; })), check('markLeader', t('mark.prop.leader'))),
    (() => {
      const all = (key, label, attr) => { const c = el('input', { type: 'checkbox', checked: !!opt[key], [attr]: '' }); c.addEventListener('change', () => { opt[key] = c.checked; keepAll(); allInfo(); }); return el('label', {}, c, ' ' + label); };
      const ascope = select([['view', t('all.scope.view')], ['selection', t('all.scope.selection')]], opt.allScope, (v) => { opt.allScope = v; keepAll(); allInfo(); });
      ascope.setAttribute('data-all-scope', ''); ascope.setAttribute('aria-label', t('all.scope'));
      const amin = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, value: L(opt.allMinRun), 'data-all-minrun': '', 'aria-label': t('all.minrun') });
      amin.addEventListener('change', () => { const mm = parseLen(amin.value, A.units()); if (Number.isFinite(mm) && mm >= 0) { opt.allMinRun = mm; keepAll(); } amin.value = L(opt.allMinRun); allInfo(); });
      const wsrc = select([['mark', t('mark.src.mark')], ['type', t('mark.src.type')], ['core', t('mark.src.core')], ['layers', t('mark.src.layers')], ['keynote', t('mark.src.keynote')]], opt.allWallSrc, (v) => { opt.allWallSrc = v; allInfo(); });
      wsrc.setAttribute('data-all-wallsrc', ''); wsrc.setAttribute('aria-label', t('all.wallsrc'));
      allEl = el('span', { 'data-all-info': '', 'aria-live': 'polite' }, '');
      const go = el('button', { type: 'button', className: 'btn-plot btn-xs-cc', 'data-all-ok': '' }, t('all.ok')); go.addEventListener('click', allApply);
      return row('tagAll', all('allDoor', t('all.doors'), 'data-all-door'), all('allWindow', t('all.windows'), 'data-all-window'), all('allWall', t('all.walls'), 'data-all-wall'),
        all('allDuct', t('all.ducts'), 'data-all-duct'), all('allPipe', t('all.pipes'), 'data-all-pipe'), all('allTerminal', t('all.terminals'), 'data-all-terminal'), all('allFixture', t('all.fixtures'), 'data-all-fixture'), all('allEquipment', t('all.equipment'), 'data-all-equipment'),
        field(t('all.scope'), ascope), field(t('all.minrun'), amin), field(t('all.wallsrc'), wsrc),
        field(t('mark.prop.shape'), select([['auto', t('mark.shape.auto')], ...MARK_SHAPES.map((v) => [v, t('mark.shape.' + v)])], opt.markShape, (v) => { opt.markShape = v; })), check('markLeader', t('mark.prop.leader')), go, allEl);
    })(),
    (() => {
      const chk = (key, label, attr) => { const c = el('input', { type: 'checkbox', checked: !!tm.like[key], [attr]: '' }); c.addEventListener('change', () => { tm.like[key] = c.checked; tm.over.clear(); likeInfo(); A.drawOverlay(); }); return el('label', {}, c, ' ' + label); };
      const scope = select([['view', t('like.scope.view')], ['type', t('like.scope.type')], ['selection', t('like.scope.selection')]], 'view', (v) => { tm.like.scope = v; tm.over.clear(); likeInfo(); A.drawOverlay(); });
      scope.setAttribute('data-like-scope', ''); scope.setAttribute('aria-label', t('like.scope'));
      infoEl = el('span', { 'data-like-info': '', 'aria-live': 'polite' }, t('like.none'));
      const nudge = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-like-nudge': '' }, t('like.nudge')); nudge.addEventListener('click', likeNudge);
      const go = el('button', { type: 'button', className: 'btn-plot btn-xs-cc', 'data-like-ok': '' }, t('like.ok')); go.addEventListener('click', likeApply);
      return row('tagLike', chk('place', t('like.part.place'), 'data-like-place'), chk('leader', t('like.part.leader'), 'data-like-leader'), chk('shape', t('like.part.shape'), 'data-like-shape'), chk('text', t('like.part.text'), 'data-like-text'), scope, chk('replace', t('like.replace'), 'data-like-replace'), nudge, go, infoEl);
    })(),
  ];
  const anchor = A.root.querySelector('[data-mopts="wallDimension"]') || A.root.querySelector('[data-mopts="wall"]');
  for (const r of rows.reverse()) anchor?.after(r);
  // the tool buttons: ui.inc has them (default toolbar); close the menu after a pick, as the other Annotate buttons do
  const menu = A.root.querySelector('[data-annot-tools] .bc-mb-menu');
  for (const b of A.root.querySelectorAll('[data-annot-tools] [data-mtool]')) b.addEventListener('click', () => { const d = b.closest('details'); if (d) d.open = false; });
  void menu;
  modelUi.extend({});
  globalThis.bimcraftAnnos = { dimAt, marks: () => marksHere().map((d) => { const g = geomOf(d); const sg = g?.pick?.[0]; return { guid: d.guid, element: refGuid(d.ref), of: d.of, offset: d.offset, shape: d.shape, leader: !!d.leader, text: g?.text || null, handle: g?.handle || null, top: g?.top || null, pick: sg ? [(sg[0] + sg[2]) / 2, (sg[1] + sg[3]) / 2] : null, C: g?.C || null }; }), like: () => ({ example: tm.example?.guid || null, plan: (() => { const p = likePlan(); return p && { n: p.place.length, m: p.move.length, bad: [...p.bad], offsets: p.all.map((s) => [refGuid(s.ref), s.offset, s.shape, s.leader]) }; })() }), items: () => items.map((a) => ({ kind: a.kind, guid: a.guid, n: (a.refs || []).length, text: a.text || null, mode: a.mode || null, offset: a.offset ?? null, refs: a.refs || null })), grips: () => { const d = single(); return d ? gripsOf(d).map((g) => g.p) : []; }, state: () => st, opt };   // for the browser tests
  return { state: () => st, opt, pickAt };
}
