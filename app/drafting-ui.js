/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-ui.js — drafting lines and hatch regions on the plan (0.6 DC.117 (d), session `bim-views_PART_2`), through
 * model-ui.js extend(); mounted by views-ui.js, which says which view is shown (a floor plan, a ceiling plan or a callout).
 * Tools (the model bar's Annotate menu, ui.inc): Line [data-mtool="dline"] (two clicks a line, the next starts where it
 * ended), Polyline [dpoly] (clicks, Enter / double-click ends, a click on its first point closes it), Rectangle [drect] (two
 * corners), Hatch region [dhatch] (the outline's corners — Enter, a double-click or a click on the first corner closes it —, or
 * with "Fill a room" [data-dr-room] one click in a room fills its outline; pattern [data-dr-pattern], scale [data-dr-scale]),
 * Move [dmove] (from Properties: two points). Snaps as the Wall tool does (Shift = square), typed lengths in the Draw bar.
 * MW.236: Masking region [dmask] (corners as a hatch region; [data-dr-edge] draws its edge or not); Properties also has Send to back /
 * Bring to front [data-mp-drback / drfront] and Copy to a drafting view [data-mp-dvcopy]. In a drafting view 1 mm is long enough.
 * MW.657: Insulation line [dinsul] (width [data-dr-width], loop ratio [data-dr-ratio]) and Repeating detail [drepeat] ([data-rp-piece],
 * [data-rp-spacing], [data-rp-fit]) are drawn like a polyline; a selected line, arc or circle offers both in Properties
 * [data-mp-insulalong / repalong]. Properties of one edits it, its Length or its far end [data-mp-drend], and its line style.
 * MW.660: Spline [dspline] (through points or control points [data-dr-splmode]; Enter or a double-click ends, a click on its first
 * point closes it). A picked spline has a square grip on each placed point (drag; click it, then Delete, removes it) and a round one
 * between two points (drag to pull out a new point); Properties: Closed [data-mp-splclosed], Remove the point [data-mp-spldel],
 * pieces of [data-mp-splspacing] and Convert to polyline [data-mp-splpoly].
 * MW.706: Properties of hatch regions: the pattern's Start point X / Y [data-mp-drpx / drpy] and Angle [data-mp-drpang], Align
 * pattern [data-mp-dralign] (tool dalign: click the start point, then an edge for the courses to run along; no edge there = the
 * direction from the start point to the click) and Reset [data-mp-drpreset].
 * Each item is one undo step; Delete and Properties (pattern, scale, Move) through the plan's own selection.
 * IFC: drafting.js. Test hook: window.bimcraftDrafting = { state, api }.
 */
import { itemHidden } from './design-options.js';   // MW.286
import { pageStep, turnPt, unturnPt, activeTurn } from './plan-turn.js';   // MW.246
import { bulgeThrough, bulgePoints, arcPoints, arcThrough, arcFromRadius, readDrafting, addDrafting, changeDrafting, moveDrafting, removeDrafting, orderDrafting, splineToPolyline, draftingItem, PATTERNS } from './drafting.js';
import { placeOf, edgeAngle } from './drafting-pattern.js';   // MW.706
import { splineCurve, sampleCurve, spanMids, MAX_SPLINE_POINTS } from './drafting-spline.js';   // MW.660
import { readPieces, expandPiece, savePiece, placePiece, explodePiece, plainItems, stretchOf, lengthTo, setPieceLength, cleanName } from './drafting-pieces.js';   // MW.562 lane 2
import { loopAt } from './model-rooms.js';
import { insulationLoops, repeatPlaces, pathLength } from './drafting-path.js';   // MW.657
import { ModelWriter } from './model-write.js';
import { fmtLen, parseTyped, parseLen } from './model-units.js';
import { readPatterns, patKey, isPatKey, nameOfKey, patScale } from './hatch-patterns.js';   // MW.658
import { openPatterns } from './hatch-patterns-ui.js';   // MW.658

const TOOLS = ['dline', 'darc', 'dcircle', 'dpoly', 'drect', 'dhatch', 'dmask', 'dmove', 'dalign', 'dpsave', 'dpiece', 'dinsul', 'drepeat', 'dspline'];
const PATH_TOOLS = ['dinsul', 'drepeat'];

export function mountDrafting(modelUi, views) {
  const D = { items: [], pts: [], bulges: [], via: null, arcEdge: false, at: null, pattern: 'diagonal', scale: 1, scaleSet: false, edge: true, room: false, move: null, reselect: null, pieces: [], piece: '', angle: 0, mirror: false, saveGuids: [], width: 100, ratio: 0.4, spacing: 225, fit: false, lib: [], splMode: 'through', pieceLen: 50 };
  const G = { drag: null, sel: null, selGuid: null, swallow: false };   // MW.660: the grips of a picked spline
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data?.levels.find((l) => l.id === A.S.level)?.guid || null;
  const closeTol = () => A.pv()?.pxToMm(10) || 150;
  const fine = () => String(views.viewKey() || '').startsWith('drafting:');   // MW.236: a detail is drawn small
  const shortest = () => (fine() ? 1 : 10);
  // MW.236: until a scale is typed, a pattern in a drafting view is spaced for the view's scale (on paper as in a 1:50 plan)
  // MW.658: a project pattern drawn at paper size (under 50 mm across) starts at the view's scale
  const own = (key) => (isPatKey(key) ? D.lib.find((p) => p.name === nameOfKey(key)) || null : null);
  const patternScale = () => {
    if (D.scaleSet) return D.scale;
    const mine = own(D.pattern);
    if (mine) return Math.min(1000, patScale(mine.lines, A.viewRange?.()?.scale || 50));
    return !fine() ? D.scale : Math.min(50, Math.max(0.1, (A.viewRange?.()?.scale || 50) / 50));
  };
  const patternOptions = () => [...PATTERNS.map((p) => [p.key, t('model.dr.pat.' + p.key)]), ...D.lib.map((p) => [patKey(p.name), p.name])];
  const roomOn = () => D.room && !fine();
  const pieceName = (id) => D.pieces.find((p) => p.id === id)?.name || t('model.dp.gone');
  const nameOf = (d) => d.kind === 'piece' ? pieceName(d.piece) : d.kind === 'insul' ? t('model.dr.insul') : d.kind === 'spline' ? t('model.dr.spline') : d.kind === 'repeat' ? t('model.dr.repeat', { name: pieceName(d.piece) }) : t(d.kind === 'arc' ? 'model.dr.arc' : d.kind === 'circle' ? 'model.dr.circle' : d.kind === 'hatch' ? 'model.dr.hatch' : d.kind === 'mask' ? 'model.dr.mask' : 'model.dr.line');

  const library = () => { const w = W(); try { return w ? readPatterns(w) : []; } catch (e) { return []; } };
  // ---- the options row (ui.inc [data-mopts="dhatch"]) ----
  const $ = (s) => A.root.querySelector(s);
  function bindRow() {
    const pat = $('[data-dr-pattern]'), sc = $('[data-dr-scale]'), room = $('[data-dr-room]');
    if (pat && !pat.dataset.bound) { pat.dataset.bound = '1'; pat.addEventListener('change', () => { D.pattern = pat.value; if (sc) sc.value = String(patternScale()); }); }
    if (pat) D.lib = library();   // FX.1189 (3): a pattern made elsewhere (Project materials, an import) is in the list the moment the tool is picked, not after the view is switched
    if (pat) {   // MW.658: the project's own patterns after the built-in ones (their names are people's words: text only)
      for (const o of [...pat.options]) if (isPatKey(o.value)) o.remove();
      for (const p of D.lib) { const o = document.createElement('option'); o.value = patKey(p.name); o.textContent = p.name; pat.append(o); }
      if (isPatKey(D.pattern) && !own(D.pattern)) D.pattern = 'diagonal';
    }
    const more = $('[data-dr-patterns]');
    if (more && !more.dataset.bound) { more.dataset.bound = '1'; more.addEventListener('click', () => openPatterns(A, { selected: isPatKey(D.pattern) ? nameOfKey(D.pattern) : '', onClose: (name) => { D.lib = library(); if (name) { D.pattern = patKey(name); D.scaleSet = false; } bindRow(); A.drawOverlay(); } })); }
    if (sc && !sc.dataset.bound) { sc.dataset.bound = '1'; sc.addEventListener('change', () => { const v = Number(String(sc.value).replace(',', '.')); if (Number.isFinite(v) && v > 0) { D.scale = Math.min(1000, Math.max(0.1, v)); D.scaleSet = true; } sc.value = String(patternScale()); }); }
    for (const ae of A.root.querySelectorAll('[data-dr-arcedge]')) {   // MW.562 (0.15): the next edge of a hatch or masking region is an arc
      if (!ae.dataset.bound) { ae.dataset.bound = '1'; ae.addEventListener('change', () => { D.arcEdge = ae.checked; D.via = null; bindRow(); A.drawOverlay(); }); }
      ae.checked = D.arcEdge;
    }
    const edge = $('[data-dr-edge]');
    if (edge && !edge.dataset.bound) { edge.dataset.bound = '1'; edge.addEventListener('change', () => { D.edge = edge.checked; }); }
    if (edge) edge.checked = D.edge;
    if (room) room.closest('label').hidden = fine();
    if (room && !room.dataset.bound) { room.dataset.bound = '1'; room.addEventListener('change', () => { D.room = room.checked; D.pts = []; A.drawOverlay(); }); }
    // MW.562: detail pieces: the list, the turn, the mirror, the name to save under
    const pc = $('[data-dp-piece]'), an = $('[data-dp-angle]'), mi = $('[data-dp-mirror]'), nm = $('[data-dp-name]');
    if (pc) {
      if (!D.pieces.some((p) => p.id === D.piece)) D.piece = D.pieces[0]?.id || '';
      pc.replaceChildren(...(D.pieces.length ? D.pieces : [{ id: '', name: t('model.dp.none') }]).map((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; return o; }));   // names are people's words: text only
      pc.value = D.piece;
      if (!pc.dataset.bound) { pc.dataset.bound = '1'; pc.addEventListener('change', () => { D.piece = pc.value; A.drawOverlay(); }); }
    }
    if (an) { if (!an.dataset.bound) { an.dataset.bound = '1'; an.addEventListener('change', () => { const v = Number(String(an.value).replace(',', '.')); D.angle = Number.isFinite(v) ? v : 0; an.value = String(D.angle); A.drawOverlay(); }); } an.value = String(D.angle); }
    if (mi) { if (!mi.dataset.bound) { mi.dataset.bound = '1'; mi.addEventListener('change', () => { D.mirror = mi.checked; A.drawOverlay(); }); } mi.checked = D.mirror; }
    if (nm && !nm.dataset.bound) { nm.dataset.bound = '1'; nm.addEventListener('input', () => { D.name = nm.value; }); }
    const so = $('[data-dp-stretch]');   // MW.562 lane 3
    if (so) { if (!so.dataset.bound) { so.dataset.bound = '1'; so.addEventListener('change', () => { D.stretchOn = so.checked; D.sv = null; hintNow('model.hint.dpsave'); A.drawOverlay(); }); } so.checked = !!D.stretchOn; }
    bindPathRow();
    const sm = $('[data-dr-splmode]');   // MW.660
    if (sm) { if (!sm.dataset.bound) { sm.dataset.bound = '1'; sm.addEventListener('change', () => { D.splMode = sm.value === 'control' ? 'control' : 'through'; A.drawOverlay(); }); } sm.value = D.splMode; }
    if (pat) pat.value = D.pattern;
    if (sc) sc.value = String(patternScale());
    if (room) room.checked = D.room;
  }

  // ---- MW.657: insulation and repeating detail: their options ----
  const lenOf = (text) => { const v = parseTyped(String(text), A.units(), { math: true }); return v?.kind === 'len' && v.len > 0 ? v.len : null; };
  const numOf = (text) => { const v = Number(String(text).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null; };
  function bindOne(sel, read, show, set) {
    const i = $(sel);
    if (!i) return;
    if (!i.dataset.bound) { i.dataset.bound = '1'; i.addEventListener('change', () => { const v = read(i.value); if (v === null) A.host.status(t('model.err.typed'), true); else set(v); i.value = show(); A.drawOverlay(); }); }
    i.value = show();
  }
  function bindPathRow() {
    bindOne('[data-dr-width]', lenOf, () => L(D.width), (v) => { D.width = Math.min(2000, v); });
    bindOne('[data-dr-ratio]', numOf, () => String(D.ratio), (v) => { D.ratio = Math.min(1.5, Math.max(0.2, v)); });
    bindOne('[data-rp-spacing]', lenOf, () => L(D.spacing), (v) => { D.spacing = v; });
    const fit = $('[data-rp-fit]'), pc = $('[data-rp-piece]');
    if (fit) { if (!fit.dataset.bound) { fit.dataset.bound = '1'; fit.addEventListener('change', () => { D.fit = fit.checked; A.drawOverlay(); }); } fit.checked = D.fit; }
    if (!pc) return;
    if (!D.pieces.some((p) => p.id === D.piece)) D.piece = D.pieces[0]?.id || '';
    pc.replaceChildren(...pieceOptions());
    pc.value = D.piece;
    if (!pc.dataset.bound) { pc.dataset.bound = '1'; pc.addEventListener('change', () => { D.piece = pc.value; A.drawOverlay(); }); }
  }
  const pieceOptions = () => (D.pieces.length ? D.pieces : [{ id: '', name: t('model.dp.none') }]).map((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; return o; });
  /** The spec of an insulation line or a repeating detail along a path, from the options as they stand; null (and why) when there is no piece. */
  function alongSpec(kind, path, pathClosed) {
    if (kind === 'insul') return { kind, path, pathClosed, width: D.width, ratio: D.ratio };
    if (!D.pieces.some((p) => p.id === D.piece)) D.piece = D.pieces[0]?.id || '';
    if (!D.piece) { A.host.status(t('model.dp.none'), true); return null; }
    return { kind, path, pathClosed, piece: D.piece, spacing: D.spacing, fit: D.fit };
  }
  function commitAlong(kind, path, pathClosed) {
    const spec = alongSpec(kind, path, pathClosed);
    if (spec) commit(spec, kind === 'insul' ? t('model.dr.insul') : t('model.dr.repeat', { name: pieceName(D.piece) }));
  }

  // ---- making ----
  function commit(spec, label) {
    const view = views.viewKey(), level = levelGuid();
    if (!view || !level) return;
    A.commit(addDrafting({ ...spec, view, level }), { label, verb: t('model.verb.drew') });
  }
  const snap = (p, e) => A.snapFrom(p, e, D.pts[D.pts.length - 1] || null).p;
  function finish(close = false) {
    const tool = A.S.tool, pts = D.pts.slice(), bl = pts.map((_, i) => D.bulges[i] || 0);   // MW.562 (0.15): the edges that are arcs
    D.pts = []; D.bulges = []; D.via = null;
    if (tool === 'dspline') { if (pts.length >= 2) commit({ kind: 'spline', ctl: pts, mode: D.splMode, closed: close && pts.length >= 3 }, t('model.dr.spline')); A.drawOverlay(); return; }
    if (PATH_TOOLS.includes(tool)) { if (pts.length >= 2) commitAlong(tool === 'dinsul' ? 'insul' : 'repeat', pts, close && pts.length >= 3); A.drawOverlay(); return; }
    if (tool === 'dpoly' && pts.length >= 2) commit({ kind: 'lines', pts, closed: close && pts.length >= 3 }, t('model.dr.line'));
    else if (tool === 'dhatch' && pts.length >= 3) commit({ kind: 'hatch', pts, ...(bl.some(Boolean) ? { bulges: bl } : {}), pattern: D.pattern, scale: patternScale() }, t('model.dr.hatch'));
    else if (tool === 'dmask' && pts.length >= 3) commit({ kind: 'mask', pts, ...(bl.some(Boolean) ? { bulges: bl } : {}), edge: D.edge }, t('model.dr.mask'));
    else if ((tool === 'dhatch' || tool === 'dmask') && pts.length) A.host.status(t('model.err.dr.area'), true);
    A.drawOverlay();
  }
  function point(q) {
    const tool = A.S.tool;
    if (tool === 'dline') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const a = D.pts[0];
      if (Math.hypot(q[0] - a[0], q[1] - a[1]) < shortest()) return;
      commit({ kind: 'lines', pts: [a, q] }, t('model.dr.line'));
      D.pts = [q];   // the next line starts where this one ended
      return;
    }
    if (tool === 'darc') {   // MW.562: start, end, then a point on the arc (or a typed radius, see typed())
      const l = D.pts[D.pts.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < shortest()) return;
      if (D.pts.length < 2) { D.pts.push(q); return; }
      const a = arcThrough(D.pts[0], q, D.pts[1]);
      if (!a) { A.host.status(t('model.err.dr.short'), true); return; }
      D.pts = [];
      commit({ kind: 'arc', center: a.c, radius: a.r, a0: a.a0, a1: a.a1 }, t('model.dr.arc'));
      return;
    }
    if (tool === 'dcircle') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const c = D.pts[0], r = Math.hypot(q[0] - c[0], q[1] - c[1]);
      if (r < shortest() / 2) return;
      D.pts = [];
      commit({ kind: 'circle', center: c, radius: r }, t('model.dr.circle'));
      return;
    }
    if (tool === 'drect') {
      if (!D.pts.length) { D.pts = [q]; return; }
      const a = D.pts[0];
      D.pts = [];
      const r = pageBox(a, q);
      if (r.w < shortest() || r.h < shortest()) { A.host.status(t('model.err.dr.short'), true); return; }
      commit({ kind: 'lines', pts: r.pts, closed: true }, t('model.dr.rect'));
      return;
    }
    if ((tool === 'dhatch' || tool === 'dmask') && D.arcEdge && D.pts.length) {   // MW.562 (0.15): an arc edge: a point it passes through, then the corner it ends at
      if (!D.via) { D.via = q; hintNow('model.hint.dharcend'); return; }
      const l = D.pts[D.pts.length - 1], f = D.pts[0], closing = D.pts.length >= 3 && Math.hypot(q[0] - f[0], q[1] - f[1]) <= closeTol(), e = closing ? f : q;
      const b = bulgeThrough(l, D.via, e);
      D.via = null;
      hintNow('model.hint.' + tool);
      if (b === null) { A.host.status(t('model.err.dr.short'), true); return; }
      D.bulges[D.pts.length - 1] = b;
      if (closing) { finish(true); return; }
      D.pts.push(q);
      return;
    }
    if (tool === 'dpoly' || tool === 'dhatch' || tool === 'dmask' || tool === 'dspline' || PATH_TOOLS.includes(tool)) {
      if (tool === 'dspline' && D.pts.length >= MAX_SPLINE_POINTS) return;
      const f = D.pts[0];
      if (f && D.pts.length >= 3 && Math.hypot(q[0] - f[0], q[1] - f[1]) <= closeTol()) { finish(true); return; }
      const l = D.pts[D.pts.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < (fine() ? 0.5 : 1)) return;
      D.pts.push(q);
    }
  }
  // MW.246: a rectangle is square with the page, also in a turned view: its four corners (plan mm) and its page width and height
  function pageBox(a, q) {
    const T = activeTurn(), u = turnPt(a, T), v = turnPt(q, T);
    return { pts: [a, unturnPt([v[0], u[1]], T), q, unturnPt([u[0], v[1]], T)], w: Math.abs(v[0] - u[0]), h: Math.abs(v[1] - u[1]) };
  }
  // ---- MW.562 lane 2: detail pieces ----
  const pickedGuids = () => { const k = A.kb(), keys = new Set(A.selectedKeys()); return D.items.filter((d) => keys.has(k + d.id)).map((d) => d.guid); };
  /** Place the chosen piece at q; Shift turns it square (the angle rounded to a multiple of 90°). A piece with a stretch line then asks
   *  for its length: a second click (where the far end goes) or a typed number (lane 3). */
  const hintNow = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const chosen = (id = D.piece) => D.pieces.find((p) => p.id === id);
  function placeHere(q, e) {
    if (D.place) {   // the second click: the far end (on the first point again: the saved length)
      const p = chosen(D.place.piece);
      if (!p) { D.place = null; return; }
      putPiece(Math.hypot(q[0] - D.place.x, q[1] - D.place.y) <= closeTol() ? 0 : lengthTo(p, D.place, q), true);
      return;
    }
    const p = chosen();
    if (!p) { A.host.status(t('model.dp.none'), true); return; }
    const ang = e?.shiftKey ? Math.round(D.angle / 90) * 90 : D.angle;
    D.place = { piece: p.id, x: q[0], y: q[1], angle: ang, mirror: D.mirror };
    if (!stretchOf(p)) { putPiece(0); return; }
    hintNow('model.hint.dpiece2');
    A.drawOverlay();
  }
  /** Put down the piece being placed at the length `plen` (0: as saved); a length it cannot take is refused and asked again. */
  function putPiece(plen, typedOrClicked = false) {
    const at = D.place, p = at && chosen(at.piece), view = views.viewKey(), level = levelGuid();
    if (!p || !view || !level) { D.place = null; return false; }
    const s0 = stretchOf(p);
    if (typedOrClicked && plen !== 0 && !(s0 && plen >= s0.min)) { A.host.status(t('model.err.dr.plen'), true); return false; }
    D.place = null;
    A.commit(placePiece({ piece: p.id, view, level, at: [at.x, at.y], angle: at.angle, mirror: at.mirror, plen: s0 ? plen || s0.length : 0 }), { label: p.name, verb: t('model.verb.drew') });
    hintNow('model.hint.dpiece');
    A.drawOverlay();
    return true;
  }
  /** The base point of a piece being saved: the picked items go under the typed name (the same name replaces that piece). With
   *  "With a stretch line" two more clicks give the line. */
  function saveHere(q) {
    const w = W(), guids = D.saveGuids.length ? D.saveGuids : pickedGuids();
    if (!w || !guids.length) { A.host.status(t('model.dp.nopick'), true); return; }
    const name = cleanName(D.name);
    if (!name) { A.host.status(t('model.err.dr.pname'), true); return; }
    let stretch;
    if (D.stretchOn) {
      if (!D.sv) { D.sv = { base: q, a: null }; hintNow('model.hint.dpsave2'); A.drawOverlay(); return; }
      if (!D.sv.a) { D.sv.a = q; hintNow('model.hint.dpsave3'); A.drawOverlay(); return; }
      stretch = { line: [D.sv.a, q] };
    }
    const base = D.sv?.base || q;
    const had = D.pieces.some((p) => p.name.toLowerCase() === name.toLowerCase());
    let items = [];
    try { items = plainItems(w, guids); } catch (e) { items = []; }
    if (stretch && !(Math.hypot(q[0] - D.sv.a[0], q[1] - D.sv.a[1]) > 1e-3 && stretchOf({ base, items, stretch }))) {
      D.sv.a = null;
      A.host.status(t('model.err.dr.pstretch'), true);
      hintNow('model.hint.dpsave2');
      return;
    }
    D.sv = null;
    A.commit(savePiece({ name, base, items, stretch }), { label: name, verb: t('model.verb.saved') });
    A.host.status(t(had ? 'model.dp.replaced' : 'model.dp.saved', { name }), false);
    A.setTool('select');
  }
  function fillRoom(p) {
    let loops = null;
    try { loops = A.loopsOf(A.S.level); } catch (e) { loops = null; }
    const lp = loops && (loopAt(loops.rooms, p) || loopAt(loops.outlines, p));
    if (!lp) { A.host.status(t('model.err.noroom'), true); return; }
    commit({ kind: 'hatch', pts: lp.poly, holes: lp.holes || [], pattern: D.pattern, scale: patternScale() }, t('model.dr.hatch'));
  }

  // ---- the plan scene: this view's drafting ----
  function addScene(scene) {
    const key = views.viewKey(), r = A.viewRange?.();
    if (!key || [...(r?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation')) return;
    const k = A.kb();
    const one = (d) => {   // MW.562: a placed piece is several scene items under ONE key, so it picks, highlights and moves as one
      if (d.kind !== 'piece' && d.kind !== 'repeat') return [draftingItem(d, k + d.id)];
      const p = D.pieces.find((x) => x.id === d.piece);
      return p ? expandPiece(p, d).map((it) => draftingItem({ ...it, patLines: own(it.pattern)?.lines || null, guid: d.guid, edge: it.edge, holes: it.holes || [], closed: it.kind === 'circle' || it.kind === 'hatch' || it.kind === 'mask' || !!it.closed, pts: it.pts || arcPoints(it.center, it.radius, it.a0, it.a1) }, k + d.id)) : [];
    };
    scene.drafting = [...(scene.drafting || []), ...D.items.filter((d) => d.view === key && !itemHidden(d, r?.designHidden)).flatMap(one)];   // BK.104: kept what an earlier extension put there (site constraints)
  }
  const strokes = (o, pp) => { for (let i = 1; i < pp.length; i++) o.lines.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); };
  const dashes = (o, pp) => { for (let i = 1; i < pp.length; i++) o.dashed.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); };
  const curveOf = (mode, pts, closed, d) => { const c = splineCurve({ mode, pts, closed, deg: d?.deg, knots: d?.knots }); return c ? sampleCurve(c, Math.max(0.1, A.pv()?.pxToMm(0.5) || 0.1)).pts : []; };

  // ---- MW.660: the grips of one picked spline (Select tool) ----
  function picked1() {
    if (!A.S.on || A.S.tool !== 'select') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const k = A.kb(), d = D.items.find((x) => k + x.id === keys[0]);
    return d && d.kind === 'spline' && d.view === views.viewKey() ? d : null;
  }
  const gripPx = (e) => A.pv()?.pxToMm(e && e.pointerType === 'touch' ? 24 : 9) || 100;
  function gripsOfSpline(d) {
    const room = A.pv()?.pxToMm(30) || 300, n = d.ctl.length;
    const mids = d.mode !== 'exact' && n < MAX_SPLINE_POINTS ? spanMids({ mode: d.mode, pts: d.ctl, closed: d.closed }).filter((m) => { const a = d.ctl[m.after], b = d.ctl[(m.after + 1) % n]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > room; }) : [];
    return [...d.ctl.map((p, i) => ({ p, i, mid: false })), ...mids.map((m) => ({ p: m.p, i: m.after + 1, mid: true }))];
  }
  function removePoint() {
    const d = picked1();
    if (!d || G.sel === null || G.selGuid !== d.guid || G.sel >= d.ctl.length) { A.host.status(t('model.dr.spl.pickpt'), true); return false; }
    if (d.mode === 'exact') { A.host.status(t('model.dr.spl.exactkeep'), true); return false; }   // MW.717
    if (d.ctl.length <= 2) { A.host.status(t('model.err.dr.short'), true); return false; }
    const ctl = d.ctl.filter((_, i) => i !== G.sel);
    G.sel = null;
    change(changeDrafting([d.guid], { ctl }), { label: t('model.dr.spline'), verb: t('model.verb.changed') });
    return true;
  }
  const dragPoint = (g, p, e) => {
    const q = A.snapFrom(p, e, null).p;
    // the curve's own points are snap points too: do not let the grip stick where it was picked up
    return Math.hypot(q[0] - g.at[0], q[1] - g.at[1]) < 0.5 ? p : q;
  };
  window.addEventListener('keydown', (e) => {
    if (!A || e.isComposing || (e.key !== 'Delete' && e.key !== 'Backspace') || e.ctrlKey || e.metaKey || e.altKey || G.sel === null || !picked1()) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog, [data-help-panel], [data-app-settings]') || document.querySelector('dialog[open]')) return;   // i18n-ignore: CSS selectors
    e.preventDefault(); e.stopImmediatePropagation();
    removePoint();
  }, true);

  function overlay(o) {
    const tool = A.S.tool;
    if (tool === 'select') {   // MW.660
      const d = picked1();
      if (!d) return;
      const g = G.drag;
      if (g) {
        strokes(o, curveOf(d.mode, g.ctl, d.closed, d));
        if (d.mode !== 'through') dashes(o, d.closed ? [...g.ctl, g.ctl[0]] : g.ctl);
        o.grips = [...(o.grips || []), ...g.ctl.map((p, i) => ({ p, kind: i === g.i ? 'sel' : 'end' }))];
        return;
      }
      if (d.mode !== 'through') dashes(o, d.closed ? [...d.ctl, d.ctl[0]] : d.ctl);
      o.grips = [...(o.grips || []), ...gripsOfSpline(d).map((x) => ({ p: x.p, kind: x.mid ? 'mid' : (G.sel === x.i && G.selGuid === d.guid ? 'sel' : 'end') }))];
      return;
    }
    if (!TOOLS.includes(tool)) return;
    const at = D.at;
    if (at) o.snap = { p: at, kind: 'free' };
    if (tool === 'dmove') {
      if (D.move?.end && at) { o.dashed.push([D.move.end[0], D.move.end[1], at[0], at[1]]); o.hud = { p: at, text: L(Math.hypot(at[0] - D.move.end[0], at[1] - D.move.end[1])) }; }
      else if (D.move?.a && at) { o.points.push(D.move.a); o.dashed.push([D.move.a[0], D.move.a[1], at[0], at[1]]); o.hud = { p: at, text: L(Math.hypot(at[0] - D.move.a[0], at[1] - D.move.a[1])) }; }
      return;
    }
    if (tool === 'dalign') {   // MW.706
      if (D.align?.a && at) { o.points.push(D.align.a); o.dashed.push([D.align.a[0], D.align.a[1], at[0], at[1]]); }
      return;
    }
    if (tool === 'dhatch' && roomOn()) return;
    if (tool === 'dpiece') {   // the piece where it would stand; while its length is asked, at the length the pointer gives
      const p = D.pieces.find((x) => x.id === (D.place ? D.place.piece : D.piece));
      let place = at && { x: at[0], y: at[1], angle: D.angle, mirror: D.mirror };
      if (p && D.place) {
        const s0 = stretchOf(p), far = at && Math.hypot(at[0] - D.place.x, at[1] - D.place.y) > closeTol();
        const plen = far && s0 ? Math.max(s0.min, lengthTo(p, D.place, at)) : s0?.length || 0;
        place = { ...D.place, plen };
        o.points.push([D.place.x, D.place.y]);
        if (at && plen) o.hud = { p: at, text: t('model.dp.length') + ' ' + L(plen) };
      }
      if (p && place) for (const it of expandPiece(p, place)) {
        const ring = it.kind === 'arc' || it.kind === 'circle' ? arcPoints(it.center, it.radius, it.a0, it.a1) : it.kind === 'lines' && !it.closed ? it.pts : [...it.pts, it.pts[0]];
        for (let i = 1; i < ring.length; i++) o.lines.push([ring[i - 1][0], ring[i - 1][1], ring[i][0], ring[i][1]]);
      }
      return;
    }
    if (tool === 'dpsave') {   // MW.562 lane 3: the base point and the stretch line as far as it is given
      if (D.sv) { o.points.push(D.sv.base); if (D.sv.a) { o.points.push(D.sv.a); if (at) dashes(o, [D.sv.a, at]); } }
      return;
    }
    if (tool === 'dspline') {   // MW.660
      for (const q of D.pts) o.points.push(q);
      const P = at && D.pts.length ? [...D.pts, at] : D.pts;
      if (P.length < 2) return;
      if (D.splMode === 'control') dashes(o, P);
      strokes(o, curveOf(D.splMode, P, false));
      return;
    }
    if (PATH_TOOLS.includes(tool)) {   // MW.657: what would be drawn along the path so far
      for (const q of D.pts) o.points.push(q);
      const path = at && D.pts.length ? [...D.pts, at] : D.pts;
      if (path.length < 2) return;
      const strip = (pp) => { for (let i = 1; i < pp.length; i++) o.lines.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); };
      for (let i = 1; i < path.length; i++) o.dashed.push([path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]]);
      const last = path[path.length - 1];
      if (tool === 'dinsul') strip(insulationLoops(path, false, D));
      else {
        const p = D.pieces.find((x) => x.id === D.piece);
        if (p) for (const it of expandPiece(p, { path, spacing: D.spacing, fit: D.fit }).slice(0, 600)) strip(it.kind === 'arc' || it.kind === 'circle' ? arcPoints(it.center, it.radius, it.a0, it.a1) : it.kind === 'lines' && !it.closed ? it.pts : [...it.pts, it.pts[0]]);
      }
      o.hud = { p: last, text: L(pathLength(path)) + (tool === 'drepeat' ? ' · ' + t('model.dr.copies', { n: repeatPlaces(path, false, { spacing: D.spacing, fit: D.fit }).length }) : '') };   // i18n-ignore: a separator
      return;
    }
    if (tool === 'dcircle' || tool === 'darc') {
      for (const q of D.pts) o.points.push(q);
      const strip = (pp) => { for (let i = 1; i < pp.length; i++) o.lines.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); };
      if (tool === 'dcircle' && D.pts.length && at) { const r = Math.hypot(at[0] - D.pts[0][0], at[1] - D.pts[0][1]); if (r > 0) { strip(arcPoints(D.pts[0], r, 0, 360)); o.dashed.push([D.pts[0][0], D.pts[0][1], at[0], at[1]]); o.hud = { p: at, text: t('model.dr.radius') + ' ' + L(r) }; } }
      else if (tool === 'darc' && D.pts.length === 1 && at) o.dashed.push([D.pts[0][0], D.pts[0][1], at[0], at[1]]);
      else if (tool === 'darc' && D.pts.length === 2 && at) { const a = arcThrough(D.pts[0], at, D.pts[1]); if (a) { strip(arcPoints(a.c, a.r, a.a0, a.a1)); o.hud = { p: at, text: t('model.dr.radius') + ' ' + L(a.r) }; } else o.dashed.push([D.pts[0][0], D.pts[0][1], D.pts[1][0], D.pts[1][1]]); }
      return;
    }
    for (const q of D.pts) o.points.push(q);
    const pts = at ? [...D.pts, at] : D.pts;
    if (tool === 'drect' && D.pts.length && at) { const r = pageBox(D.pts[0], at); for (let i = 0; i < 4; i++) o.lines.push([...r.pts[i], ...r.pts[(i + 1) % 4]]); o.hud = { p: at, text: L(r.w) + ' × ' + L(r.h) }; return; }   // i18n-ignore: width × height
    for (let i = 1; i < pts.length; i++) {
      if ((tool === 'dhatch' || tool === 'dmask') && D.bulges[i - 1] && i <= D.pts.length - 1) { const ch = bulgePoints([pts[i - 1], pts[i]], [D.bulges[i - 1], 0]); for (let j = 1; j < ch.length; j++) o.lines.push([ch[j - 1][0], ch[j - 1][1], ch[j][0], ch[j][1]]); continue; }   // MW.562 (0.15)
      o.lines.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]);
    }
    if ((tool === 'dhatch' || tool === 'dmask') && D.via && D.pts.length && at) { o.points.push(D.via); const a = arcThrough(D.pts[D.pts.length - 1], D.via, at); if (a) { const pp = arcPoints(a.c, a.r, a.a0, a.a1); for (let i = 1; i < pp.length; i++) o.dashed.push([pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1]]); } }
    if ((tool === 'dhatch' || tool === 'dmask') && pts.length >= 3) o.dashed.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
    if (D.pts.length && at) { const l = D.pts[D.pts.length - 1]; o.hud = { p: at, text: L(Math.hypot(at[0] - l[0], at[1] - l[1])) }; }
  }

  /** Drafting has no 3D shape, so the reload after a change drops it from the pick: pick it again once the model is back. */
  function reselectLater(ks) {
    D.reselect = ks;
    const go = (n) => setTimeout(() => {
      if (D.reselect !== ks) return;
      if ((A.S.busy || A.S.reloading || A.S.queue?.length) && n < 600) { go(n + 1); return; }
      D.reselect = null;
      const have = new Set(D.items.map((d) => A.kb() + d.id));
      A.host.select(ks.filter((k) => have.has(k)));
    }, 50);
    go(0);
  }
  const change = (op, meta) => { const ks = A.selectedKeys(); A.commit(op, meta); reselectLater(ks); };

  // ---- MW.706: Align pattern: the start point, then an edge to run along ----
  function edgeNear(q, guids) {
    const key = views.viewKey(), tol = closeTol();
    let best = null, bd = tol;
    // an edge of a region being aligned wins over another item's line at the same place
    for (const mine of [true, false]) {
      for (const d of D.items.filter((x) => x.view === key && guids.includes(x.guid) === mine && x.kind !== 'piece')) {
        for (const ring of [d.pts, ...(d.holes || [])]) for (let i = 0; i + (d.closed ? 0 : 1) < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
          if (!(l2 > 0)) continue;
          const u = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)), at = Math.hypot(q[0] - a[0] - dx * u, q[1] - a[1] - dy * u);
          if (at < bd) { bd = at; best = [a, b]; }
        }
      }
      if (best) return best;
    }
    return null;
  }
  function alignClick(p, e) {
    const al = D.align;
    if (!al?.guids?.length) { A.setTool('select'); return; }
    if (!al.a) { al.a = A.snapFrom(p, e, null).p; hintNow('model.hint.dalign2'); A.drawOverlay(); return; }
    const q = A.snapFrom(p, e, al.a).p, edge = edgeNear(p, al.guids);
    if (!edge && Math.hypot(q[0] - al.a[0], q[1] - al.a[1]) < shortest()) return;
    const angle = edge ? edgeAngle(edge[0], edge[1]) : edgeAngle(al.a, q);
    const k = A.kb(), keys = D.items.filter((d) => al.guids.includes(d.guid)).map((d) => k + d.id);
    D.align = null;
    A.setTool('select');
    A.commit(changeDrafting(al.guids, { patternOrigin: al.a, patternAngle: angle }), { label: t('model.dr.align'), verb: t('model.verb.changed') });
    reselectLater(keys);
  }
  function patternPlaceRows(kit, hatches, guids, one) {
    if (hatches.every((d) => d.pattern === 'solid')) return;
    const first = placeOf(hatches[0]) || { origin: [0, 0], angle: 0 };
    const same = (get) => hatches.every((d) => Math.abs(get(placeOf(d) || { origin: [0, 0], angle: 0 }) - get(first)) < 1e-6);
    const field = (label, attr, shown, read, change_) => {
      const i = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: shown, [attr]: '', size: 9, 'aria-label': label });
      i.defaultValue = shown;
      i.addEventListener('change', () => { const v = read(i.value); if (!Number.isFinite(v)) { A.host.status(t('model.err.typed'), true); i.value = i.defaultValue; return; } change(changeDrafting(guids, change_(v)), one); });
      kit.field(label, i);
    };
    field(t('model.dr.startx'), 'data-mp-drpx', same((x) => x.origin[0]) ? L(first.origin[0]) : '', (s) => parseLen(s, A.units()), (v) => ({ patternOrigin: [v, null] }));
    field(t('model.dr.starty'), 'data-mp-drpy', same((x) => x.origin[1]) ? L(first.origin[1]) : '', (s) => parseLen(s, A.units()), (v) => ({ patternOrigin: [null, v] }));
    field(t('model.dr.angle'), 'data-mp-drpang', same((x) => x.angle) ? String(Math.round(first.angle * 1e4) / 1e4) : '', (s) => (s.trim() ? Number(s.replace(',', '.').replace('°', '')) : NaN), (v) => ({ patternAngle: v }));
    kit.field('', kit.el('span', { className: 'bc-lib-actions' },
      kit.button(t('model.dr.align'), 'data-mp-dralign', () => { A.setTool('dalign'); D.align = { guids, a: null }; hintNow('model.hint.dalign'); }),
      kit.button(t('model.dr.align.reset'), 'data-mp-drpreset', () => change(changeDrafting(guids, { patternOrigin: [0, 0], patternAngle: 0 }), one))));
  }

  // ---- Properties ----
  function props(items, kit) {
    const list = items.map((x) => D.items.find((d) => d.guid === x.guid)).filter(Boolean);
    if (!list.length) return null;
    const guids = list.map((d) => d.guid), hatches = list.filter((d) => d.kind === 'hatch');
    const title = list.length === 1 ? nameOf(list[0]) : t('model.dr.many', { n: list.length });
    const one = kit.one(title);
    if (list.every((d) => d.kind === 'spline')) {   // MW.660
      const d0 = list[0];
      if (list.length === 1) {
        kit.field(t('model.dr.spl.by'), kit.el('span', { 'data-mp-splmode': '' }, t('model.dr.spl.' + d0.mode)));
        kit.field(t('model.dr.spl.points'), kit.el('span', { 'data-mp-splcount': '' }, String(d0.ctl.length)));
        if (d0.ctl.length >= 3 && d0.mode !== 'exact') {
          const shut = kit.el('input', { type: 'checkbox', checked: d0.closed, 'data-mp-splclosed': '' });
          shut.addEventListener('change', () => change(changeDrafting(guids, { closed: shut.checked }), one));
          kit.field('', kit.el('label', {}, shut, ' ' + t('model.dr.spl.closed')));
        }
        if (d0.mode !== 'exact') kit.field('', kit.button(t('model.dr.spl.del'), 'data-mp-spldel', () => removePoint()));   // MW.717: an exact curve's points only move
      }
      const sp = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: L(D.pieceLen), 'data-mp-splspacing': '', size: 7 });
      sp.addEventListener('change', () => { const v = lenOf(sp.value); if (v === null) A.host.status(t('model.err.typed'), true); else D.pieceLen = v; sp.value = L(D.pieceLen); });
      kit.field(t('model.dr.spl.piece'), sp);
      kit.field('', kit.button(t('model.dr.spl.topoly'), 'data-mp-splpoly', () => {
        const v = lenOf(sp.value);
        if (v === null) { A.host.status(t('model.err.typed'), true); return; }
        D.pieceLen = v;
        A.commit(splineToPolyline(guids, v), { label: title, verb: t('model.verb.changed') });
      }));
    }
    const masks = list.filter((d) => d.kind === 'mask');
    const placed = list.filter((d) => d.kind === 'piece');
    if (placed.length === list.length) {   // MW.562: a placed piece: which, turned how, mirrored; Explode; Edit piece
      const ang = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: String(placed[0].angle), 'data-mp-dpangle': '', size: 6 });
      ang.addEventListener('change', () => { const v = Number(String(ang.value).replace(',', '.')); if (Number.isFinite(v)) change(changeDrafting(guids, { angle: v }), one); else ang.value = ang.defaultValue; });
      const mir = kit.el('input', { type: 'checkbox', checked: placed.every((d) => d.mirror), 'data-mp-dpmirror': '' });
      mir.addEventListener('change', () => change(changeDrafting(guids, { mirror: mir.checked }), one));
      kit.field(t('model.dp.piece'), kit.el('span', {}, placed.length === 1 ? pieceName(placed[0].piece) : t('model.dr.many', { n: placed.length })));
      kit.field(t('model.dp.angle'), ang);
      kit.field('', kit.el('label', {}, mir, ' ' + t('model.dp.mirror')));
      const stretches = placed.map((d) => { const p = chosen(d.piece); return p ? stretchOf(p) : null; });
      if (stretches.every(Boolean)) {   // lane 3: the length of these places only
        const now = L(placed[0].plen || stretches[0].length);
        const len = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: now, 'data-mp-dplen': '', size: 7 });
        len.addEventListener('change', () => {
          const v = lenOf(len.value);
          if (v === null || stretches.some((s0) => v < s0.min)) { A.host.status(t(v === null ? 'model.err.typed' : 'model.err.dr.plen'), true); len.value = now; return; }
          change(setPieceLength(guids, v), one);
        });
        kit.field(t('model.dp.length'), len);
      }
      kit.field('', kit.el('span', { className: 'bc-lib-actions' }, kit.button(t('model.dp.explode'), 'data-mp-dpexplode', () => A.commit(explodePiece(guids), { label: title, verb: t('model.verb.exploded') })), kit.button(t('model.dp.edit'), 'data-mp-dpedit', () => { A.commit(explodePiece(guids, { copy: true }), { label: title, verb: t('model.verb.drew') }); A.host.status(t('model.dp.edithint'), false); })));
    }
    // MW.657: insulation and repeating detail
    const setter = (input, read, apply) => input.addEventListener('change', () => { const v = read(input.value); if (v === null) { A.host.status(t('model.err.typed'), true); input.value = input.defaultValue; } else change(changeDrafting(guids, apply(v)), one); });
    const box = (value, attr) => { const i = kit.el('input', { type: 'text', className: 'bc-input bc-num', value, [attr]: '', size: 7 }); i.defaultValue = value; return i; };
    if (list.every((d) => d.kind === 'insul')) {
      const w = box(L(list[0].width), 'data-mp-drwidth'), r = box(String(list[0].ratio), 'data-mp-drratio');
      setter(w, lenOf, (v) => ({ width: v }));
      setter(r, numOf, (v) => ({ ratio: v }));
      kit.field(t('model.dr.width'), w);
      kit.field(t('model.dr.ratio'), r);
    }
    if (list.every((d) => d.kind === 'repeat')) {
      const d0 = list[0];
      const sp = box(L(d0.spacing), 'data-mp-rpspacing'), ang = box(String(d0.angle), 'data-mp-rpangle');
      setter(sp, lenOf, (v) => ({ spacing: v }));
      setter(ang, (s) => { const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) ? v : null; }, (v) => ({ angle: v }));
      const fit = kit.el('input', { type: 'checkbox', checked: list.every((d) => d.fit), 'data-mp-rpfit': '' });
      fit.addEventListener('change', () => change(changeDrafting(guids, { fit: fit.checked }), one));
      const mir = kit.el('input', { type: 'checkbox', checked: list.every((d) => d.mirror), 'data-mp-rpmirror': '' });
      mir.addEventListener('change', () => change(changeDrafting(guids, { mirror: mir.checked }), one));
      kit.field(t('model.dp.piece'), kit.el('span', {}, list.length === 1 ? pieceName(d0.piece) : t('model.dr.many', { n: list.length })));
      kit.field(t('model.dr.spacing'), sp);
      kit.field('', kit.el('label', {}, fit, ' ' + t('model.dr.fit')));
      kit.field(t('model.dp.angle'), ang);
      kit.field('', kit.el('label', {}, mir, ' ' + t('model.dp.mirror')));
      kit.field(t('model.dr.copiesn'), kit.el('span', { 'data-mp-rpcount': '' }, String(list.reduce((n, d) => n + repeatPlaces(d.path, d.pathClosed, d).length, 0))));
    }
    if (list.length === 1 && list[0].path && !list[0].pathClosed) {
      const d0 = list[0], len = box(L(pathLength(d0.path)), 'data-mp-drlength');
      setter(len, lenOf, (v) => ({ length: v }));
      kit.field(t('model.dr.length'), len);
      kit.field('', kit.button(t('model.dr.end'), 'data-mp-drend', () => { const move = { guids, end: d0.path[d0.path.length - 2] }; A.setTool('dmove'); D.move = move; const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.dmoveend'); }));
    }
    if (list.length === 1 && (list[0].kind === 'lines' || list[0].kind === 'arc' || list[0].kind === 'circle' || list[0].kind === 'spline')) {
      const d0 = list[0], shut = d0.kind === 'circle' || ((d0.kind === 'lines' || d0.kind === 'spline') && d0.closed), path = d0.kind === 'circle' ? d0.pts : d0.pts;
      const along = (kind) => commitAlong(kind, path, shut);
      kit.field('', kit.el('span', { className: 'bc-lib-actions' }, kit.button(t('model.dr.insulalong'), 'data-mp-insulalong', () => along('insul')), ...(D.pieces.length ? [kit.button(t('model.dr.repalong'), 'data-mp-repalong', () => along('repeat'))] : [])));
      if (D.pieces.length > 1) { const pc = kit.el('select', { className: 'select-cc', 'data-mp-alongpiece': '' }, ...pieceOptions()); pc.value = D.pieces.some((p) => p.id === D.piece) ? D.piece : D.pieces[0].id; pc.addEventListener('change', () => { D.piece = pc.value; }); kit.field(t('model.dp.pick'), pc); }
    }
    {   // the line style an item belongs to (a drawing's layer, once exploded), and everything in this view that shares it
      const same = list.every((d) => (d.style || '') === (list[0].style || '')) ? list[0].style || '' : '';
      const st = kit.el('input', { type: 'text', className: 'bc-input', value: same, maxLength: 80, 'data-mp-drstyle': '' });
      st.addEventListener('change', () => change(changeDrafting(guids, { style: st.value }), one));
      kit.field(t('model.dr.style'), st);
      if (same) kit.field('', kit.button(t('model.dr.stylepick'), 'data-mp-drstylepick', () => { const k = A.kb(); A.host.select(D.items.filter((d) => d.style === same && d.view === list[0].view).map((d) => k + d.id)); }));
    }
    if (masks.length === list.length) {
      const edge = kit.el('input', { type: 'checkbox', checked: masks.every((d) => d.edge), 'data-mp-dredge': '' });
      edge.addEventListener('change', () => change(changeDrafting(guids, { edge: edge.checked }), one));
      kit.field('', kit.el('label', {}, edge, ' ' + t('model.dr.edge')));
    }
    if (hatches.length === list.length) {
      const same = hatches.every((d) => d.pattern === hatches[0].pattern);
      kit.field(t('model.dr.pattern'), kit.select(patternOptions(), same ? hatches[0].pattern : '', 'data-mp-drpat', (v) => change(changeDrafting(guids, { pattern: v }), one)));
      const sc = kit.el('input', { type: 'text', className: 'bc-input bc-num', value: String(hatches[0].scale), 'data-mp-drscale': '', size: 5 });
      sc.addEventListener('change', () => { const v = Number(String(sc.value).replace(',', '.')); if (Number.isFinite(v) && v > 0) change(changeDrafting(guids, { scale: v }), one); else { A.host.status(t('model.err.dr.scale'), true); sc.value = sc.defaultValue; } });
      kit.field(t('model.dr.scale'), sc);
      patternPlaceRows(kit, hatches, guids, one);   // MW.706
    }
    kit.field(t('model.dr.view'), kit.el('span', {}, views.viewName(list[0].view)));
    kit.field(t('model.dr.move'), kit.button(t('model.dr.move.go'), 'data-mp-drmove', () => { D.move = { guids, a: null }; A.setTool('dmove'); D.move = { guids, a: null }; }));
    kit.field(t('model.dr.order'), kit.el('span', { className: 'bc-lib-actions' }, kit.button(t('model.dr.back'), 'data-mp-drback', () => change(orderDrafting(guids, 'back'), one)), kit.button(t('model.dr.front'), 'data-mp-drfront', () => change(orderDrafting(guids, 'front'), one))));
    kit.field('', kit.button(t('model.dv.copy'), 'data-mp-dvcopy', () => views.copyToDrafting?.()));
    return { title };
  }

  A = modelUi.extend({
    tools: TOOLS,
    draftingViews: true,   // MW.236: these work on a page with no model
    hint: (name) => (name === 'dhatch' && roomOn() ? 'model.hint.dhatchroom' : name === 'dmove' && D.move?.a ? 'model.hint.dmove2' : name === 'dalign' && D.align?.a ? 'model.hint.dalign2' : 'model.hint.' + name),
    typed: (name, text) => {
      if (text === undefined) return name !== 'dmove' && name !== 'dalign';
      if (name === 'dpiece' && D.place) {   // lane 3: the typed length of the piece being placed
        const v = lenOf(text);
        if (v === null) { A.host.status(t('model.err.typed'), true); return false; }
        return putPiece(v, true);
      }
      if (name === 'dpiece') { const v = Number(String(text).replace(',', '.')); if (!Number.isFinite(v)) { A.host.status(t('model.err.typed'), true); return false; } D.angle = v; bindRow(); A.drawOverlay(); return true; }
      if (name === 'dpsave') { D.name = String(text).trim().slice(0, 80); bindRow(); const nm = $('[data-dp-name]'); if (nm) nm.value = D.name; return true; }
      if (name === 'dcircle' && D.pts.length === 1) {   // a number is a radius; d200 / Ø200 is a diameter
        const dia = /^\s*(?:d|ø|Ø)\s*(.+)$/i.exec(text), n = parseTyped(dia ? dia[1] : text, A.units(), { math: true });
        if (!n || n.kind !== 'len' || !(n.len > 0)) { A.host.status(t('model.err.typed'), true); return false; }
        const c = D.pts[0], r = dia ? n.len / 2 : n.len;
        D.pts = [];
        commit({ kind: 'circle', center: c, radius: r }, t('model.dr.circle'));
        A.drawOverlay();
        return true;
      }
      if (name === 'darc' && D.pts.length === 2) {   // a typed radius: the arc bulges to the pointer's side of the chord
        const n = parseTyped(text, A.units(), { math: true });
        if (!n || n.kind !== 'len' || !(n.len > 0)) { A.host.status(t('model.err.typed'), true); return false; }
        const [p0, p1] = D.pts, a = arcFromRadius(p0, p1, n.len, D.at || [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 1]);
        if (!a) { A.host.status(t('model.err.dr.short'), true); return false; }
        D.pts = [];
        commit({ kind: 'arc', center: a.c, radius: a.r, a0: a.a0, a1: a.a1 }, t('model.dr.arc'));
        A.drawOverlay();
        return true;
      }
      const v = parseTyped(text, A.units(), { math: true });
      if (!v) { A.host.status(t('model.err.typed'), true); return false; }
      const last = D.pts[D.pts.length - 1] || null;
      let q = null;
      const along = v.kind === 'len' ? A.trackAlong?.(v.len) : null;   // 0.12 (#1976): a length along the tracking line, from its acquired point
      if (along) q = along;
      else if (v.kind === 'abs') q = [v.x, v.y];
      else if (!last) { A.host.status(t('model.typed.first'), true); return false; }
      else if (v.kind === 'rel') { const d = pageStep([v.dx, v.dy]); q = [last[0] + d[0], last[1] + d[1]]; }   // MW.246
      else if (v.kind === 'polar') { const d = pageStep([v.len * Math.cos(v.angle * Math.PI / 180), v.len * Math.sin(v.angle * Math.PI / 180)]); q = [last[0] + d[0], last[1] + d[1]]; }
      else { const to = D.at || [last[0] + 1, last[1]], d = Math.hypot(to[0] - last[0], to[1] - last[1]) || 1; q = [last[0] + (to[0] - last[0]) / d * v.len, last[1] + (to[1] - last[1]) / d * v.len]; }
      point(q);
      A.drawOverlay();
      return true;
    },
    move(p, e) { D.at = A.S.tool === 'dhatch' && roomOn() ? p.slice() : snap(p, e); },
    click(p, e) {
      const tool = A.S.tool;
      if (tool === 'dmove') {
        const q = A.snapFrom(p, e, D.move?.a || null).p;
        if (!D.move?.guids?.length) { A.setTool('select'); return; }
        if (D.move.end) {   // MW.657: the far end of a path, clicked
          const { guids } = D.move, to = A.snapFrom(p, e, D.move.end).p, k = A.kb(), keys = D.items.filter((d) => guids.includes(d.guid)).map((d) => k + d.id);
          D.move = null;
          A.setTool('select');
          A.commit(changeDrafting(guids, { end: to }), { label: t('model.dr.item'), verb: t('model.verb.changed') });
          reselectLater(keys);
          return;
        }
        if (!D.move.a) { D.move.a = q; const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.dmove2'); return; }
        const { guids, a } = D.move;
        D.move = null;
        A.setTool('select');
        const k = A.kb(), keys = D.items.filter((d) => guids.includes(d.guid)).map((d) => k + d.id);
        A.commit(moveDrafting(guids, q[0] - a[0], q[1] - a[1]), { label: guids.length === 1 ? t('model.dr.item') : t('model.dr.many', { n: guids.length }), verb: t('model.verb.moved') });
        reselectLater(keys);
        return;
      }
      if (tool === 'dalign') { alignClick(p, e); return; }   // MW.706
      if (tool === 'dpiece') { placeHere(snap(p, e), e); return; }
      if (tool === 'dpsave') { saveHere(snap(p, e)); return; }
      if (tool === 'dhatch' && roomOn()) { fillRoom(p); return; }
      point(snap(p, e));
    },
    down(p, e) {   // MW.660
      G.swallow = false;
      const d = picked1();
      if (!d) return false;
      const tol = gripPx(e), near = (g) => Math.hypot(p[0] - g.p[0], p[1] - g.p[1]);
      const g = gripsOfSpline(d).filter((x) => near(x) <= tol).sort((a, b) => (a.mid ? 1 : 0) - (b.mid ? 1 : 0) || near(a) - near(b))[0];
      if (!g) return false;
      const ctl = d.ctl.map((q) => q.slice());
      if (g.mid) ctl.splice(g.i, 0, g.p.slice());
      G.drag = { guid: d.guid, i: g.i, ctl, at: g.p.slice(), insert: g.mid };
      A.host.status(t(g.mid ? 'model.dr.spl.gripnew' : 'model.dr.spl.grip'));
      return true;
    },
    gripAt(p, e) { const d = picked1(); return !!d && gripsOfSpline(d).some((g) => Math.hypot(p[0] - g.p[0], p[1] - g.p[1]) <= gripPx(e)); },
    drag(p, e) { if (G.drag) G.drag.ctl[G.drag.i] = dragPoint(G.drag, p, e); },
    up(p, e, { moved, cancel } = {}) {
      const g = G.drag;
      G.drag = null;
      if (!g || cancel) return;
      G.swallow = true;
      if (moved <= 4) { if (!g.insert) { G.sel = g.i; G.selGuid = g.guid; A.host.status(t('model.dr.spl.sel')); } return; }   // a plain click on a round grip changes nothing
      g.ctl[g.i] = dragPoint(g, p, e);
      G.sel = null;
      change(changeDrafting([g.guid], { ctl: g.ctl }), { label: t('model.dr.spline'), verb: t('model.verb.changed') });
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    picked() { const d = picked1(); if (!d || G.selGuid !== d.guid) { G.sel = null; G.selGuid = d ? d.guid : null; } },
    dbl() { if (A.S.tool === 'dpoly' || A.S.tool === 'dhatch' || A.S.tool === 'dspline' || A.S.tool === 'dmask' || PATH_TOOLS.includes(A.S.tool)) { if (D.pts.length > 1 && Math.hypot(D.pts[D.pts.length - 1][0] - D.pts[D.pts.length - 2][0], D.pts[D.pts.length - 1][1] - D.pts[D.pts.length - 2][1]) < closeTol()) D.pts.pop(); finish(A.S.tool === 'dhatch' || A.S.tool === 'dmask'); } },
    key(e) {
      if (!TOOLS.includes(A.S.tool)) return false;
      if (A.S.tool === 'dpiece' && (e.key === 'r' || e.key === 'R' || e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) {   // R turns a quarter, M mirrors
        if (e.key.toLowerCase() === 'r') D.angle = ((D.angle + 90) % 360 + 360) % 360; else D.mirror = !D.mirror;
        if (D.place) Object.assign(D.place, { angle: D.angle, mirror: D.mirror });
        bindRow(); A.drawOverlay(); return true;
      }
      if ((A.S.tool === 'dhatch' || A.S.tool === 'dmask') && (e.key === 'a' || e.key === 'A') && !e.ctrlKey && !e.metaKey && !e.altKey) { D.arcEdge = !D.arcEdge; D.via = null; bindRow(); hintNow('model.hint.' + A.S.tool); A.drawOverlay(); return true; }   // MW.562 (0.15): A turns the arc edge on and off
      if (e.key === 'Enter' && A.S.tool === 'dpiece' && D.place) { putPiece(0); return true; }
      if (e.key === 'Enter' && D.pts.length) { if (A.S.tool === 'dline') { D.pts = []; A.drawOverlay(); } else finish(A.S.tool === 'dhatch' || A.S.tool === 'dmask'); return true; }
      if (e.key === 'Backspace' && D.pts.length) { if (D.via) D.via = null; else { D.pts.pop(); D.bulges.length = Math.max(0, D.pts.length - 1); } A.drawOverlay(); return true; }
      return false;
    },
    escape() { if (!TOOLS.includes(A.S.tool)) return false; if (D.place || D.sv) { D.place = null; D.sv = null; hintNow('model.hint.' + A.S.tool); A.drawOverlay(); return true; } if (D.pts.length) { D.pts = []; D.bulges = []; D.via = null; return true; } if (A.S.tool === 'dmove' || A.S.tool === 'dalign') { D.move = null; D.align = null; A.setTool('select'); return true; } return false; },
    toolChanged(name) { G.drag = null; G.sel = null; D.pts = []; D.bulges = []; D.via = null; D.at = null; D.place = null; D.sv = null; if (name === 'dpsave') D.saveGuids = pickedGuids(); if (name !== 'dmove') D.move = null; if (name !== 'dalign') D.align = null; bindRow(); const m = A.root.querySelector('[data-annot-tools]'); if (m?.open && TOOLS.includes(name)) m.open = false; },
    overlay,
    scene: (scene) => addScene(scene),
    // MW.717: what Trim and Break may cut: the drafting shown in this view
    draftingHere() {
      const key = views.viewKey(), r = A.viewRange?.();
      if (!key || [...(r?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation')) return [];
      return D.items.filter((d) => d.view === key && !itemHidden(d, r?.designHidden));
    },
    classes: /^IfcAnnotation$/,
    pick(key) {
      const k = A.kb(), d = D.items.find((x) => k + x.id === key);
      return d ? { kind: 'drafting', guid: d.guid, label: nameOf(d) } : null;
    },
    props: (items, kit) => (items.every((x) => x.kind === 'drafting') ? props(items, kit) : null),
    remove(items) { return removeDrafting(items.filter((x) => x.kind === 'drafting').map((x) => x.guid)); },
    refresh() { const w = W(); try { D.items = w ? readDrafting(w) : []; } catch (e) { D.items = []; } try { D.pieces = w ? readPieces(w) : []; } catch (e) { D.pieces = []; } D.lib = library(); },
  });
  const api = { state: D, items: () => D.items };
  if (typeof window !== 'undefined') window.bimcraftDrafting = { state: D, api };   // for tests
  return api;
}
