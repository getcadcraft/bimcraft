/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-walls.js: model-ui.js's 18 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiWalls(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { pageStep, activeTurn } from './plan-turn.js';   // MW.246
import { isDraftingId } from './drafting-views.js';   // MW.236
import { arcMid, bulgeThrough, BULGE_MAX, wallGeom, bulgeFromHeight, arcHeight, flatPoly, arcLength } from './model-arcs.js';
import { snapPoint, closesChain, loopSide, wallPath } from './model-tools.js';
import { t } from './i18n.js';
import { typeThickness, typeName, locationLine, wallOutlines } from './model-walls.js';
import { drawWalls, drawWallPath, changeWalls } from './model-ops.js';
import { placementReference, placementPath } from './wall-placement.js';
import { wallSnapLines, lineKind, pathLines, locationStrip, locationLegend } from './wall-snap.js';   // MW.1711
import { locationOffset, CORELESS_LINE } from './model-walls.js';
import { parseLen, parseTyped, fmtLen, fmtAngle, lenWhy } from './model-units.js';
import { fitOffset } from './model-openings.js';
import { taperedRow, freeFacePoints } from './wall-taper.js';   // FX.1069: the thickness grips' preview

export function mountMuiWalls(mc) {
  const { MS, root, ui, S, exts, extTool, commit, host, mergeJournals } = mc;

  // ---- drawing walls ----
  const stacked = (run) => exts.find((x) => x.stackRun)?.stackRun(run) || run;   // MW.823: with a stacked wall chosen, what is drawn becomes a stack
  /** Walls to snap to: a curved wall gives its ends and the middle of its arc as points (it has no straight face). */
  function snapWalls(list, points) {
    const pts = points.slice(), walls = [];
    // MW.1711: the location line and the layers ride along for the Wall tool's snaps (snapAt); other tools' snaps do not read them
    for (const w of list) { if (w.bulge) pts.push(w.a, w.b, arcMid(w.a, w.b, w.bulge)); else walls.push({ a: w.a, b: w.b, t: w.t, justification: w.justification, extSide: w.extSide, assembly: w.assembly, ts: w.ts }); }
    return { walls, points: pts };
  }
  function snapCtx() {
    const dv = isDraftingId(S.callout);   // MW.236: a drafting view snaps to what is drawn in it, never to the model it does not show
    const ctx = snapWalls(dv ? [] : [...mc.wallsHere().filter((x) => !S.designHidden?.has(x.guid)), ...S.queuedSegs()], S.chain ? S.chain.points : []);
    for (const x of exts) if (!dv || x.draftingViews) x.snapCtx?.(ctx);   // 0.6 DF.16: grid lines and their crossings (model-grids-ui.js)
    return ctx;
  }

  function snapAt(p, e, trackBase) {   // trackBase (0.14 #2596): the fixed end of a grid line being dragged: its line counts where it crosses a tracked one
    const from = S.chain?.points[S.chain.points.length - 1] || null;
    const sctx = snapCtx();
    if (S.tool === 'wall') sctx.wallLines = (w) => wallSnapLines(w, S.wall.reference);   // MW.1711: core and layer lines, in the order of the line drawn with
    const res = snapPoint(p, sctx, { tol: MS.pv.pxToMm(mc.SNAP_PX), from, ortho: !!e?.shiftKey, round: from ? mc.round() : 0, align: S.tool === 'wall' });
    return mc.TR ? mc.TR.snap(p, res, { from: trackBase || from, tol: MS.pv.pxToMm(mc.SNAP_PX), shift: !!e?.shiftKey }) : res;   // 0.12 (#1976): object snap tracking (bim-track.js)
  }
  // FX.81: the readout box steps aside when the wall being drawn (or the pointer) runs under it
  function dodgeCoords(p, e) {
    const c = host.coords?.(); if (!c?.dodge) return;
    if (S.tool !== 'wall' || !S.chain || e?.clientX == null) { c.dodge(null); return; }
    const r = ui.canvas.getBoundingClientRect(), path = [];
    const last = S.chain.points[S.chain.points.length - 1];
    if (last) { const q = MS.pv.toScreen(last); path.push({ x: r.left + q.x, y: r.top + q.y }); }
    path.push({ x: e.clientX, y: e.clientY });
    // keep clear of the Draw bar and of every toolbar or control that lies over the plan (the View toolbar sits over its top edge)
    const obs = ui.bar ? [ui.bar.getBoundingClientRect()] : [];
    // (the toolbars are not inside the plan's wrap, they lie over it: the whole toolbar counts, not only its buttons)
    for (const n of document.querySelectorAll('.bc-toolbar, .bc-modelbar, [data-plan-wrap] :is(button, select, input, a[href])')) {
      if (n === ui.bar || ui.bar?.contains(n) || n.closest('[data-coords]') || n.closest('[hidden]')) continue;
      const q = n.getBoundingClientRect();
      if (q.width > 0 && q.height > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) obs.push(q);
    }
    c.dodge(path, obs);
  }
  function onMove(p, e) {
    // 0.6 DF.15: where the pointer is. 0.12 DOME.11: and what it is on (the plan's own hit test, the one a click uses), in every tool
    let under = null;
    if (e?.clientX != null && host.coords?.()?.plan) { try { under = MS.pv.hit(e.clientX, e.clientY); } catch { under = null; } }
    host.coords?.()?.plan(p, mc.level(), S.planM, under);
    dodgeCoords(p, e);
    if (S.drag?.kind === 'grip') { S.drag.at = mc.gripMove(S.drag, p, e); drawOverlay(); return; }
    if (S.drag?.kind === 'ext') { S.drag.x.drag?.(p, e); drawOverlay(); return; }
    if (S.drag) {
      const o = S.drag.op;
      S.hover = mc.hoverOpening(p, o.kind, o.width);
      if (S.hover && S.hover.wall.guid === o.wallGuid) S.hover.face = o.face;
      if (!S.drag.moved) { S.drag.moved = true; mc.buildScene(); }   // the symbol leaves its place while it is dragged
      drawOverlay();
      return;
    }
    if (S.placeHook) { S.placeHook.move(p, e); drawOverlay(); return; }   // a Library item being placed in the plan (bimcraft.js startPlacing, where: 'plan')
    if (extTool(S.tool)) { extTool(S.tool).move?.(p, e); drawOverlay(); return; }
    if (S.tool === 'door' || S.tool === 'window') { S.last = { raw: p }; S.hover = mc.hoverOpening(p, S.tool, S.open[S.tool].width); drawOverlay(); return; }
    if (S.tool === 'floor' || S.tool === 'ceiling' || S.tool === 'roof') { S.hover = mc.hoverSlab(p, S.tool); drawOverlay(); return; }
    if (S.tool === 'select') { const k = MS.pv.hit(e.clientX ?? 0, e.clientY ?? 0); if (k !== MS.pv.hover) { MS.pv.hover = k; MS.pv.render(); } return; }
    S.last = { raw: p, snap: snapAt(p, e), shift: !!e?.shiftKey };
    drawOverlay();
  }
  function onClick(p, e) {
    if (!mc.canDraw()) return;
    if (S.placeHook) { if (isDraftingId(S.callout)) { host.status(t('model.dv.nomodeltool'), true); return; } S.placeHook.click(p, e); drawOverlay(); return; }
    if (S.tool === 'select') {
      // 0.14 MW.488 (marker-name-ui.js): a click on the NAME of a section, elevation or callout marker waits a moment, so a double-click can type the name there
      if (e && !e.__late && !(e.ctrlKey || e.metaKey || e.shiftKey) && exts.some((x) => x.markerAt?.(p, e))) {
        clearTimeout(S.mkTimer);
        S.mkTimer = setTimeout(() => { S.mkTimer = 0; onClick(p, { clientX: e.clientX, clientY: e.clientY, ctrlKey: false, metaKey: false, shiftKey: false, __late: true }); }, 280);
        return;
      }
      if (exts.some((x) => x.selectClick?.(p, e))) return;   // 0.6 DC.117 (c): a callout's tag opens it (views-ui.js)
      let k = e && e.clientX !== undefined ? MS.pv.hit(e.clientX, e.clientY) : null;
      if (typeof k === 'string' && k.startsWith('elevmark:')) k = null;   // m-1711: a default elevation mark is not a model element (a plain click opens it, elev-edit-ui.js)
      const add = e && (e.ctrlKey || e.metaKey || e.shiftKey);
      if (k === null) { if (!add) host.select([]); return; }
      const cur = new Set(mc.selectedKeys());
      if (add) { if (cur.has(k)) cur.delete(k); else cur.add(k); host.select([...cur]); } else host.select([k]);
      return;
    }
    if (extTool(S.tool)) { extTool(S.tool).click?.(p, e); drawOverlay(); return; }
    if (S.tool === 'floor' || S.tool === 'ceiling' || S.tool === 'roof') {
      const h = mc.hoverSlab(p, S.tool);
      if (!h) { host.status(t(S.tool === 'roof' || S.slab[S.tool]?.mode === 'building' ? 'model.err.nobuilding2' : 'model.err.noroom'), true); return; }
      mc.placeSlab(h, S.tool);
      return;
    }
    if (S.tool === 'door' || S.tool === 'window') {
      const h = mc.hoverOpening(p, S.tool, S.open[S.tool].width);
      if (!h && S.open[S.tool].lib) { mc.placeFree(p, S.tool); return; }   // a Library door / window may stand on its own until a wall comes
      if (!h) { host.status(t('model.hint.' + S.tool)); return; }
      mc.placeHere(h, S.tool);
      return;
    }
    const s = snapAt(p, e);
    if (S.tool === 'wall') wallPoint(s.p);
  }
  function onDbl(p, e) {
    if (S.tool === 'wall') endChain();
    else if (S.tool === 'select') { clearTimeout(S.mkTimer); S.mkTimer = 0; exts.some((x) => x.selectDbl?.(p, e)); }   // 0.14 MW.488: the name at a marker
    else extTool(S.tool)?.dbl?.(p, e);
  }
  /** The location line drawn with, as the wall stores it (Wall › Reference): centre, a face or a core line. */
  const justOf = (ref, type = null) => {
    const just = lineKind(ref);
    return type && CORELESS_LINE[just] && !type.layers?.some((l) => l.core) ? CORELESS_LINE[just] : just;   // no core: the finish line stands in
  };
  /**
   * A curved wall (0.6 round 2, Wall › Shape: Arc): its start, its end, then a point on the arc (or a typed arc height). Drawn
   * on a face (Reference), its centre line is that arc moved over by half its thickness (the same turn). The chain goes on
   * from its end.
   */
  function arcPoint(q, bulgeTyped = null) {
    const pts = S.chain.points, a = pts[pts.length - 1];
    if (!S.arcEnd) { if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 10) return; S.arcEnd = q; drawOverlay(); return; }
    const b = S.arcEnd;
    let bg = bulgeTyped ?? bulgeThrough(a, q, b);
    if (!(Math.abs(bg) <= BULGE_MAX)) { host.status(t('comforts.err.arc'), true); return; }
    if (Math.abs(bg) < 1e-6) bg = 0;
    const type = mc.projectWallType(S.wall.typeKey), th = typeThickness(type);
    const above = mc.levelAbove();
    const top = mc.drawTop(above);
    const side = S.wall.side;   // 0.6.1 FIX-061-WALL-SIDE: the Outside select counts on the centre line too (it was always left)
    const seg = arcCentre(a, b, bg, type);
    S.arcEnd = null;
    const closing = closesChain(pts, b, 1);
    pts.push(b);
    commit(stacked(drawWalls({ storey: mc.level().guid, segs: [{ a: seg.a, b: seg.b, bulge: bg, justification: justOf(S.wall.reference, type) }], typeKey: S.wall.typeKey, extSide: side, ...top })),
      { label: typeName(type), verb: t('model.verb.drew'), preview: [{ ...seg, t: th, bulge: bg }], chain: S.chain });
    if (closing) { const n = S.chain.guids.length + 1; endChain(); host.status(t('model.room.closed', { n })); }
    drawOverlay();
  }
  /** The centre line of an arc drawn on a face or a core line: the same turn, its ends moved square to it by that line's distance. */
  function arcCentre(a, b, bg, type) {
    const off = -locationOffset(justOf(S.wall.reference, type), typeThickness(type), S.wall.side, type);
    if (!off) return { a, b };
    const g = wallGeom({ a, b, bulge: bg });   // a straight "arc" (no height) moves over the same way
    return { a: g.at(0, off), b: g.at(g.L, off) };
  }
  function wallPoint(q) {
    if (!S.chain) { S.chain = { points: [q], guids: [] }; drawOverlay(); return; }
    if (S.wall.shape === 'arc') { arcPoint(q); return; }
    const pts = S.chain.points, a = pts[pts.length - 1];
    if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 1) return;
    const closing = closesChain(pts, q, 1);
    const b = closing ? pts[0] : q;
    const type = mc.projectWallType(S.wall.typeKey);
    // Live straight placement uses all six existing location lines and the chosen exterior orientation.
    // Legacy three-reference and curved behavior remains unchanged in the established layout.
    if (root.classList.contains('ws-active') || S.wall.reference.startsWith('core')) {
      let spec;
      const side = S.wall.side;
      try { spec = placementReference(S.wall.reference, type, side); } catch (e) { host.status(e.message, true); return; }
      const above = mc.levelAbove();
      if (S.wall.top === 'level' && !above) { host.status(t('model.err.notop'), true); return; }
      const top = S.wall.top === 'level' ? { topLevel: above.guid } : { height: S.wall.height };
      const set = drawSet();   // 0.9 WT.3: placement offset, join on / off (wall-tools-ui.js)
      const segs = placementPath(set.shift([...pts, b]), type, S.wall.reference, side);
      pts.push(b);
      commit(stacked(drawWallPath({ storey: mc.level().guid, points: set.shift(pts.slice()), guids: S.chain.guids, typeKey: S.wall.typeKey,
        thickness: spec.thickness, reference: S.wall.reference, extSide: side, axisOffset: spec.axisOffset, justification: spec.justification, ...top, ...set.join })),
        { label: typeName(type), verb: t('model.verb.drew'), preview: [segs.at(-1)], chain: S.chain });
      if (closing) endChain();
      drawOverlay(); return;
    }
    const above = mc.levelAbove();
    const top = mc.drawTop(above);
    const seg = { a, b, t: typeThickness(type) };
    // closing a room: every wall of the chain gets its outside to the outside of the loop
    // the Outside select (left / right of the way you draw) — on the centre line too (0.6.1 FIX-061-WALL-SIDE: it was always
    // left there); closing a room drawn on the centre line still puts every wall's outside to the outside of the loop
    const side = S.wall.reference === 'center' && closing ? loopSide(pts) : S.wall.side;
    const flips = closing ? S.chain.guids.slice() : [];
    pts.push(b);
    const run = S.wall.reference === 'center'
      ? drawWalls({ storey: mc.level().guid, segs: [{ a, b }], typeKey: S.wall.typeKey, extSide: side, ...top })
      : drawWallPath({ storey: mc.level().guid, points: pts.slice(), guids: S.chain.guids, typeKey: S.wall.typeKey, thickness: seg.t, reference: S.wall.reference, extSide: side, justification: justOf(S.wall.reference), ...top });   // 0.6 round 2: the face drawn on stays the wall's location line
    // 0.9 WT.3: a placement offset or Join off: the chain goes through drawWallPath (it re-solves the chain's corners on the offset line)
    const set = drawSet(), offAxis = set.offset ? set.offset + (S.wall.reference === 'center' ? 0 : seg.t / 2 * (S.wall.reference === 'outside' ? -1 : 1) * (side === 'left' ? 1 : -1)) : undefined;
    const run2 = !set.offset && !set.join.joinOff ? run : drawWallPath({ storey: mc.level().guid, points: pts.slice(), guids: S.chain.guids, typeKey: S.wall.typeKey, thickness: seg.t, reference: S.wall.reference, extSide: side, axisOffset: offAxis, justification: justOf(S.wall.reference), ...top, ...set.join });
    const op = closing && flips.length && S.wall.reference === 'center' ? chainClose(run2, flips, side) : run2;
    commit(stacked(op), { label: typeName(type), verb: t('model.verb.drew'), preview: S.wall.reference === 'center' && !set.offset ? [seg] : wallPath([a, b], seg.t, S.wall.reference, side, offAxis), chain: S.chain });
    if (closing) { endChain(); host.status(t('model.room.closed', { n: flips.length + 1 })); }
    drawOverlay();
  }
  /** The closing wall and the outside of every wall in the chain, as one change. */
  function chainClose(run, guids, side) {
    return (editor) => {
      const r = run(editor);
      const r2 = changeWalls(guids, { extSide: side })(editor);
      return { ...r, journal: mergeJournals(r.journal, r2.journal) };
    };
  }
  function endChain() { S.arcEnd = null; if (S.chain) { S.chain = null; drawOverlay(); } }
  /** 0.9 WT.3 Set: what the Wall row's placement offset and Join on / off ask of the walls drawn (wall-tools-ui.js answers drawSet()). */
  function drawSet() {
    const x = exts.find((e) => e.drawSet), d = x?.drawSet?.() || {};
    const offset = Number.isFinite(d.offset) ? d.offset : 0;
    return { offset, join: d.joinOff ? { joinOff: { a: true, b: true } } : {}, shift: (pts) => (offset && x?.shiftPoints ? x.shiftPoints(pts, offset) : pts) };
  }

  function applyTyped(text) {
    if (S.tool === 'select') return false;
    if (extTool(S.tool)) return !!extTool(S.tool).typed?.(S.tool, text);
    if (S.tool === 'door' || S.tool === 'window') {
      // a distance from the nearer end of the wall face the preview shows
      const d = parseLen(text, S.units), h = S.hover, o = S.open[S.tool];
      if (h?.roof) return false;   // 0.14 MW.221: a roof window is placed by the pointer
      if (!h || !Number.isFinite(d) || d < 0) { host.status(h ? lenWhy(t) : t('model.typed.wall'), true); return false; }
      const [e0, e1] = h.ends, nearStart = h.s < (e0 + e1) / 2;
      const offset = nearStart ? e0 + d : e1 - d - o.width, fit = fitOffset(h.wall, o.width, offset);
      if (fit === null || Math.abs(fit - offset) > 0.5) { host.status(t('model.err.nofit'), true); return false; }
      if (!h.keeps(fit)) { host.status(t('model.err.clearrun'), true); return false; }
      mc.placeHere({ ...h, offset: fit, ok: true }, S.tool);
      return true;
    }
    // 0.6 round 2: a curved wall's arc height (to the side the pointer is on), once its end is set
    if (S.tool === 'wall' && S.wall.shape === 'arc' && S.chain && S.arcEnd) {
      const h = parseLen(text, S.units), a = S.chain.points[S.chain.points.length - 1], b = S.arcEnd;
      if (!Number.isFinite(h)) { host.status(lenWhy(t), true); return false; }
      const p = S.last?.snap?.p, side = p ? Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) || 1 : 1;
      arcPoint(b, bulgeFromHeight(a, b, side * Math.abs(h)));
      return true;
    }
    const v = parseTyped(text, S.units, { math: true });
    if (!v) { host.status(t('model.err.typed'), true); return false; }
    const pts = S.chain?.points;
    const last = pts ? pts[pts.length - 1] : null;
    let q = null;
    const along = v.kind === 'len' ? mc.TR?.along(v.len) : null;   // 0.12 (#1976): a length along the tracking line, from its acquired point
    if (along) q = along;
    else if (v.kind === 'abs') q = [v.x, v.y];
    else if (!last) { host.status(t('model.typed.first'), true); return false; }
    else if (v.kind === 'rel') { const d = pageStep([v.dx, v.dy]); q = [last[0] + d[0], last[1] + d[1]]; }   // MW.246: a step and an angle are read along the page
    else if (v.kind === 'polar') { const d = pageStep([v.len * Math.cos(v.angle * Math.PI / 180), v.len * Math.sin(v.angle * Math.PI / 180)]); q = [last[0] + d[0], last[1] + d[1]]; }
    else {
      // a length along the direction the pointer shows (its snapped direction), else along X
      const to = S.last?.snap?.p || [last[0] + 1, last[1]];
      const d = Math.hypot(to[0] - last[0], to[1] - last[1]) || 1;
      q = [last[0] + (to[0] - last[0]) / d * v.len, last[1] + (to[1] - last[1]) / d * v.len];
    }
    if (S.tool === 'wall') wallPoint(q);
    return true;
  }

  /**
   * MW.1711: the straight walls a click at `b` makes, worked out exactly as wallPoint() does: `path` their centre lines (location
   * line, outside and the typed Offset applied), `line` the location line through the clicked points (moved by Offset).
   */
  function plannedStraight(pts, b, type) {
    const set = drawSet(), side = S.wall.side, ref = S.wall.reference, t0 = typeThickness(type), points = [...pts, b];
    let path;
    if (root.classList.contains('ws-active') || ref.startsWith('core')) path = placementPath(set.shift(points), type, ref, side);
    else path = wallPath(points, t0, ref, side, set.offset ? set.offset + (ref === 'center' ? 0 : t0 / 2 * (ref === 'outside' ? -1 : 1) * (side === 'left' ? 1 : -1)) : undefined);
    return { path, line: set.shift(points), join: set.join };
  }

  function drawOverlay() {
    if (!MS.pv) return;
    const o = { walls: [], lines: [], dashed: [], points: [], dims: [], symbols: [] };
    for (const q of S.queuedSegs()) o.walls.push(...[outlineOf(q)]);
    const lst = S.last;
    if (S.tool === 'wall' && lst?.snap) { o.snap = lst.snap; o.dashed.push(...(lst.snap.guides || [])); }
    if (S.tool === 'wall' && S.chain && S.wall.shape === 'arc') {
      // 0.6 round 2: a curved wall — the chord to its end, then the arc through the pointer
      const pts = S.chain.points, a = pts[pts.length - 1], p = lst?.snap?.p;
      for (const q of pts) o.points.push(q);
      if (S.arcEnd) o.points.push(S.arcEnd);
      if (p && S.arcEnd) {
        const bg = Math.max(-BULGE_MAX, Math.min(BULGE_MAX, bulgeThrough(a, p, S.arcEnd))), th = typeThickness(mc.projectWallType(S.wall.typeKey));
        const c = arcCentre(a, S.arcEnd, bg, mc.projectWallType(S.wall.typeKey));
        o.walls.push(previewOutline({ a: c.a, b: c.b, t: th, bulge: Math.abs(bg) < 1e-6 ? 0 : bg }));
        const g = wallGeom({ a, b: S.arcEnd, bulge: bg });
        locationStrip(o, pathLines([a, S.arcEnd], [Math.abs(bg) < 1e-6 ? 0 : bg]));
        o.hud = { p, text: fmtLen(g.L, S.units) + (g.arc ? '  R ' + fmtLen(g.arc.R, S.units) : '') + '\n' + t('comforts.hud.archeight', { h: fmtLen(Math.abs(arcHeight(a, S.arcEnd, bg)), S.units) }) };
      } else if (p) {
        locationStrip(o, [[a[0], a[1], p[0], p[1]]]);
        o.hud = { p, text: fmtLen(Math.hypot(p[0] - a[0], p[1] - a[1]), S.units) + '\n' + t('comforts.hud.arcend') };
      }
    } else if (S.tool === 'wall' && S.chain) {
      const pts = S.chain.points, a = pts[pts.length - 1];
      for (const q of pts) o.points.push(q);
      if (lst) {
        const b = lst.snap.p, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const type0 = mc.projectWallType(S.wall.typeKey);   // 0.10 FX.190: a just-saved type is not readable while the model reloads: no preview that frame
        if (L >= 1 && type0) {
          const type = type0, seg = { a, b, t: typeThickness(type) };
          const plan = plannedStraight(pts, b, type);
          o.walls.push(previewOutline({ ...(plan.path.at(-1) || seg), off: plan.join.joinOff }));
          locationStrip(o, pathLines(plan.line));
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + activeTurn();
          o.hud = { p: b, text: fmtLen(L, S.units) + '  ' + fmtAngle(ang) + (closesChain(pts, b, 1) ? '\n' + t('model.hud.close') : '') };
          o.dims.push({ a, b, off: seg.t / 2 + MS.pv.pxToMm(18), text: fmtLen(L, S.units) });
        }
      }
    } else if (S.tool === 'wall' && lst?.snap) o.hud = { p: lst.snap.p, text: t('model.hud.start') };   // lst.snap: the Door / Window tool leaves a last point with no snap (0.10 bk-r3-shell: switching from it to Wall threw here)
    if (S.hover && (S.tool === 'door' || S.tool === 'window')) mc.openingPreview(S.hover, { kind: S.tool, ...S.open[S.tool] }, o);
    if (S.hover && (S.tool === 'floor' || S.tool === 'ceiling' || S.tool === 'roof')) mc.slabPreview(S.hover, S.tool, o);
    if (S.hover && S.drag?.kind === 'opening') mc.openingPreview(S.hover, { ...S.drag.op }, o);
    // the picked wall's grips; while one is dragged, the wall where it would go (joined to the others) and its length
    const gw = S.tool === 'select' && !isDraftingId(S.callout) ? mc.gripWall() : null;
    if (gw) o.grips = mc.gripsOf(gw).map((g) => ({ p: g.p, kind: g.end === 'mid' || g.end === 'bend' || g.end === 'ta' || g.end === 'tb' ? 'mid' : 'end' }));
    // 0.6 round 2: a wall drawn on a face shows that face (its location line) dashed when picked
    if (gw && gw.justification && gw.justification !== 'center') { const ll = locationLine(gw), pts = flatPoly([[...ll.a, ll.bulge], ll.b]); for (let i = 0; i + 1 < pts.length; i++) o.dashed.push([...pts[i], ...pts[i + 1]]); if (ll.bulge) o.dashed.push([...pts[pts.length - 1], ...ll.b]); }
    if (S.drag?.kind === 'grip' && S.drag.at) {
      const m = S.drag.at, w = S.drag.wall;
      const walls = mc.wallsHere().filter((x) => x.guid !== w.guid).map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, ts: x.ts, te: x.te, fix: x.fix }));
      const tr0 = m.taper ? taperedRow(w, m.taper.ts, m.taper.te) : null;   // FX.1069: a thickness grip: the wall as it will be
      walls.push(tr0 ? { key: '*', a: tr0.a, b: tr0.b, t: tr0.t, ts: tr0.ts, te: tr0.te, fix: tr0.fix } : { key: '*', a: m.a, b: m.b, t: w.t, bulge: m.bulge ?? w.bulge, ts: w.ts, te: w.te, fix: w.fix });
      // 0.9 FX.22: a square move shows the joined walls going with it
      if (m.plan) for (const x of walls) { const q = m.plan.get(x.key); if (q) { x.a = q.a; x.b = q.b; } }
      const outlines = wallOutlines(walls), poly = outlines.get('*');
      if (m.plan) for (const g of m.plan.keys()) { const q = outlines.get(g); if (q) o.walls.push(q); }
      if (poly) o.walls.push(poly);
      const L = arcLength(m.a, m.b, m.bulge ?? w.bulge);
      if (m.taper) { const endP = S.drag.end === 'ta' ? freeFacePoints(tr0).a : freeFacePoints(tr0).b; o.hud = { p: endP, text: S.drag.typed || fmtLen(m.by, S.units) + (m.held ? ' (' + t('wall.taper.held') + ')' : '') }; }   // FX.1069: the value while dragging
      else o.dims.push({ a: m.a, b: m.b, off: w.t / 2 + MS.pv.pxToMm(18), text: fmtLen(L, S.units) });
      if (m.taper) { /* the hud above */ } else if (S.drag.typed) o.hud = { p: [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2], text: S.drag.typed };
      else if (S.drag.end === 'mid') o.hud = { p: [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2], text: fmtLen(m.plan ? Math.abs(m.by) : Math.hypot(m.a[0] - w.a[0], m.a[1] - w.a[1]), S.units) };
      if (m.snap && m.snap.kind !== 'free') o.snap = { p: S.drag.end === 'mid' || S.drag.end === 'bend' || m.taper ? m.snap.p : (S.drag.end === 'a' ? m.a : m.b), kind: m.snap.kind };
    }
    for (const x of exts) if (!isDraftingId(S.callout) || x.draftingViews) x.overlay?.(o);
    if (!isDraftingId(S.callout)) S.placeHook?.overlay?.(o);
    if (S.dropGhost?.poly) { o.walls.push(S.dropGhost.poly); if (S.dropGhost.text) o.hud = { p: S.dropGhost.at, text: S.dropGhost.text }; }
    if (S.fixedMark && MS.pv) { const q = S.fixedMark, r = MS.pv.pxToMm(7); o.symbols.push({ lines: [[q[0] - r, q[1] - r, q[0] + r, q[1] + r], [q[0] - r, q[1] + r, q[0] + r, q[1] - r]], arcs: [{ c: q, r, a0: 0, a1: 2 * Math.PI }] }); }   // 0.9 FX.67: the side that holds
    if (S.hiEdge) o.lines.push(S.hiEdge);   // a roof's wall row hovered in Properties (RC.1)
    if (o.guideSegs?.some((g) => g.location)) locationLegend(S.tool, ui.hint, t('wall.locline.hint'));
    MS.pv.setOverlay(o);
  }
  /** The preview wall joined to the walls already there (so a corner looks as it will). */
  function previewOutline(seg) {
    const walls = mc.wallsHere().map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix }));
    S.queuedSegs().forEach((q, i) => walls.push({ key: 'q' + i, a: q.a, b: q.b, t: q.t, bulge: q.bulge }));
    walls.push({ key: '*', ...seg });
    return wallOutlines(walls).get('*') || outlineOf(seg);
  }
  function outlineOf(seg) {
    if (seg.bulge) return wallOutlines([{ key: '*', ...seg }]).get('*') || [];
    const L = Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]) || 1, n = [-(seg.b[1] - seg.a[1]) / L * seg.t / 2, (seg.b[0] - seg.a[0]) / L * seg.t / 2];
    return [[seg.a[0] - n[0], seg.a[1] - n[1]], [seg.b[0] - n[0], seg.b[1] - n[1]], [seg.b[0] + n[0], seg.b[1] + n[1]], [seg.a[0] + n[0], seg.a[1] + n[1]]];
  }

  return { snapWalls, snapCtx, snapAt, onMove, onClick, onDbl, endChain, applyTyped, drawOverlay };
}
