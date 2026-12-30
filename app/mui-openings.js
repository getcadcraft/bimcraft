/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mui-openings.js: model-ui.js's 13 bindings for this topic, moved out of mountModel() unchanged (0.11 PERF.78, perf-finish-11 bimcraft: one module per panel section; no behaviour change).
 * mountMuiOpenings(ctx) is called once by mountModel(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables mountModel() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { isDraftingId } from './drafting-views.js';   // MW.236
import { wallGeom, wallMap, arcMid, BULGE_MAX, bulgeThrough } from './model-arcs.js';
import { fitOffset, clearOffset, openingSymbol, openingTypeName, openingType } from './model-openings.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { familyFor } from './family-model.js';
import { t } from './i18n.js';
import { placeLibraryOpening, placeOpening, changeWall, changeWallsBy, changeOpening } from './model-ops.js';
import { adopt } from './favourite-families.js';   // MW.750
import { recordFor, copyName, addedText } from './favourite-families-ui.js';   // MW.750
import { snapPoint } from './model-tools.js';
import { squareSnap, squareDistance, squareMove } from './wall-square.js';
import { peersOf } from './design-option-read.js';   // MW.286
import { endDrag } from './walls/reline.js';
import { freeFacePoints, normalAtEnd, thicknessFor, taperedRow, taperOf, minThickness, TAPER_MAX, TAPER_MIN } from './wall-taper.js';   // FX.1069: a wall thicker at one end: its free-face grips

export function mountMuiOpenings(ctx) {
  const { TR, MS, S, exts, kb, famW, libraryPlaced, sizeName, wallsHere, throughHere, riseOver, selectedKeys, buildScene, snapWalls, drawOverlay, commit, host } = ctx;

  // ---- doors and windows: which wall, where along it ----
  /**
   * The wall under (or beside) plan point p and where an opening `width` wide would go, centred on p: → { wall, offset,
   * face, ok, ends: [x0, x1] (the face's ends along the wall, for the distances), s (along), side } | null.
   * Doors swing to the side the pointer is on; windows sit on the wall's outside.
   */
  function hoverOpening(p, kind, width) {
    if (kind === 'window' && S.tool === 'window' && !S.drag && S.open.window.typeKey === 'win-roof') return exts.map((x) => x.roofHover?.(p)).find(Boolean) || null;   // 0.14 MW.221: onto a roof, not a wall
    const tol = MS.pv.pxToMm(16);
    let best = null;
    for (const w of [...wallsHere(), ...throughHere()].filter((x) => !S.designHidden?.has(x.guid))) {   // MW.286: not a wall the view does not show   // 0.7 BIM-MLWALL: walls running through this level take doors and windows too
      const L = w.len, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], n = [-u[1], u[0]];
      const rx = p[0] - w.a[0], ry = p[1] - w.a[1], q = w.bulge ? wallGeom(w).param(p) : null;   // a curved wall: along its arc
      const s = q ? q.s : rx * u[0] + ry * u[1], d = q ? q.off : rx * n[0] + ry * n[1];
      if (s < -tol || s > L + tol) continue;
      const score = Math.max(0, Math.abs(d) - w.t / 2);
      if (score <= tol && (!best || score < best.score)) best = { w, s, d, score };
    }
    if (!best) return null;
    const w = best.w, step = ctx.round();
    let offset = best.s - width / 2;
    if (Math.abs(best.s - w.len / 2) <= tol) offset = (w.len - width) / 2;   // the middle of the wall snaps
    else offset = Math.round(offset / step) * step;
    const fit = fitOffset(w, width, offset);
    // the walls joined at the ends: the opening stops against them, or does not go in (a dragged one that already reaches in may stay)
    const held = S.drag?.op, o = held || S.open[kind];
    const sill = held ? held.sill : (kind === 'window' ? o.sill : 0) + (w.storey === S.level ? 0 : riseOver(w.storey));
    const clear = fit === null ? null : clearOffset(S.data.walls, w, { offset: fit, width, sill, height: o.height }, { was: held?.wallGuid === w.guid ? held : null, slide: true });
    const face = S.open[kind]?.face || (kind === 'door' ? (best.d >= 0 ? 'left' : 'right') : w.extSide);   // MW.86: a side clicked in the options picture holds until "Follow the pointer"
    const keeps = (at) => clearOffset(S.data.walls, w, { offset: at, width, sill, height: o.height }) !== null;   // a typed distance is kept or refused, not moved
    return { wall: w, offset: clear ?? fit ?? offset, face, ok: clear !== null, why: fit === null ? 'model.err.nofit' : 'model.err.clearrun', ends: faceEnds(w, face), s: best.s, keeps };
  }
  /** Where the given face of a wall starts and ends along it (its joined outline), mm from the wall's start. */
  function faceEnds(w, face) {
    const poly = S.outlines.get(w.guid);
    if (!poly) return [0, w.len];
    const u = [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], sgn = face === 'right' ? -1 : 1;
    const toL = w.bulge ? wallMap(w).toL : ([x, y]) => [(x - w.a[0]) * u[0] + (y - w.a[1]) * u[1], -(x - w.a[0]) * u[1] + (y - w.a[1]) * u[0]];
    const xs = poly.map(toL).filter(([, y]) => Math.abs(y - sgn * w.t / 2) < 0.5).map(([x]) => x);
    return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : [0, w.len];
  }
  /** The preview: the symbol where it would go and its distances to both ends of that face. */
  function openingPreview(h, spec, o) {
    if (h.roof) { for (const x of exts) x.roofOverlay?.(h, o); return; }
    const w = h.wall, op = { kind: spec.kind, typeKey: spec.typeKey, width: spec.width, height: spec.height, sill: spec.sill || 0, hand: spec.hand, face: h.face, offset: h.offset, detail: spec.detail };
    o.symbols.push(openingSymbol(op, w));
    const u = [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], n = [-u[1], u[0]], sgn = h.face === 'right' ? -1 : 1;
    const P = w.bulge ? (x) => wallGeom(w).at(x, sgn * w.t / 2) : (x) => [w.a[0] + u[0] * x + n[0] * sgn * w.t / 2, w.a[1] + u[1] * x + n[1] * sgn * w.t / 2];
    const off = sgn * MS.pv.pxToMm(22);
    const [e0, e1] = h.ends;
    if (h.offset - e0 > 0.5) o.dims.push({ a: P(e0), b: P(h.offset), off, text: fmtLen(h.offset - e0, S.units) });
    if (e1 - h.offset - op.width > 0.5) o.dims.push({ a: P(h.offset + op.width), b: P(e1), off, text: fmtLen(e1 - h.offset - op.width, S.units) });
    o.hud = { p: P(h.offset + op.width / 2), text: h.ok ? (spec.lib?.item.name || recordFor(spec.family)?.family.name || familyFor(famW(), spec.family || spec.typeKey)?.name || openingTypeName(openingType(spec.typeKey))) + '  ' + fmtLen(op.width, S.units) + ' × ' + fmtLen(op.height, S.units) : t(h.why || 'model.err.nofit') };
  }
  function placeHere(h, kind) {
    const o = S.open[kind];
    if (h.roof) { for (const x of exts) x.roofPlace?.(h); return; }
    if (!h.ok) { host.status(t(h.why || 'model.err.nofit'), true); return; }
    if (o.lib) {   // 2026-11-02: a Library door / window, its own size and mesh
      const sill = (kind === 'window' ? o.sill : 0) + (h.wall.storey === S.level ? 0 : riseOver(h.wall.storey));
      const name = o.lib.item.name;
      commit(placeLibraryOpening(o.lib.item, { wall: h.wall.guid, typeKey: o.typeKey, offset: h.offset, sill, hand: o.hand, face: h.face, width: o.width, height: o.height }, o.lib.opts),
        { label: name, verb: t('model.verb.placed') });
      libraryPlaced(name);
      return;
    }
    const type = openingType(o.typeKey);
    const rec = recordFor(o.family), keys = {};   // MW.750: a favourite not in the project yet is copied in by this same step
    const fam = rec ? rec.family : familyFor(famW(), o.family || o.typeKey);
    let got = null;
    commit(placeOpening({ wall: h.wall.guid, typeKey: o.typeKey, family: o.family || o.typeKey, values: o.values || {}, detail: o.detail, style: o.style, sizeName: sizeName({ Width: o.width, Height: o.height }), offset: h.offset, width: o.width, height: o.height, sill: (kind === 'window' ? o.sill : 0) + (h.wall.storey === S.level ? 0 : riseOver(h.wall.storey)), hand: o.hand, face: h.face }, rec ? (w) => { got = adopt(w, rec, copyName, keys); return { family: got.key, typeKey: got.base || o.typeKey }; } : null),
      { label: fam?.name || openingTypeName(type), verb: t('model.verb.placed') });
    if (got?.clash) host.status(addedText(got), false, true);
  }
  // dragging a door or window along its wall (or onto another one) with Select
  /** The picked drawn wall, when exactly one is picked (its grips show). */
  function gripWall() {
    const keys = selectedKeys();
    if (keys.length !== 1) return null;
    const x = wallsHere().find((w) => kb() + w.id === keys[0]) || null;
    // MW.823: a stacked wall is dragged by its lowest step (its line); the others follow
    return x?.stack?.k > 0 ? wallsHere().find((w) => w.stack?.id === x.stack.id && w.stack.k === 0) || x : x;
  }
  // a curved wall's middle grip bends it (through the point it is dragged to); a straight wall's moves it (0.6 round 2)
  // FX.1069: a straight wall whose type lets walls vary also has a grip on the free face at each end ('ta', 'tb'): dragged square to the wall, it sets the thickness there
  const varies = (w) => !w.bulge && w.assembly?.mayVary !== false;
  const gripsOf = (w) => [{ p: w.a, end: 'a' }, { p: w.b, end: 'b' }, w.bulge ? { p: arcMid(w.a, w.b, w.bulge), end: 'bend' } : { p: [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], end: 'mid' },
    ...(varies(w) ? (() => { const f = freeFacePoints(w); return [{ p: f.a, end: 'ta' }, { p: f.b, end: 'tb' }]; })() : [])];
  function onDown(p, e) {
    // 0.14 MW.265: a drawing tool that is dragged (Draw a room) takes the press itself
    if (S.tool !== 'select' && MS.pv) { const x = exts.find((q) => q.toolDown && q.tools?.includes(S.tool)); if (x?.toolDown(p, e)) { S.drag = { kind: 'ext', x }; return true; } }
    if (S.tool !== 'select' || !MS.pv) return false;
    const dv = isDraftingId(S.callout);   // MW.236: no wall grips or door drags over a page with no model
    for (const x of exts) if ((!dv || x.draftingViews) && x.down?.(p, e)) { S.drag = { kind: 'ext', x }; return true; }
    if (dv) return false;   // 0.6 round 2: an extension's grips (moving a library item)
    const gw = gripWall();
    if (gw) {
      const tol = MS.pv.pxToMm(9);
      const g = gripsOf(gw).filter((x) => Math.hypot(p[0] - x.p[0], p[1] - x.p[1]) <= tol).sort((x, y) => Math.hypot(p[0] - x.p[0], p[1] - x.p[1]) - Math.hypot(p[0] - y.p[0], p[1] - y.p[1]))[0];   // the nearest one: the thickness grips stand close to the end grips on a thin wall
      if (g) { TR.clear(); S.drag = { kind: 'grip', wall: gw, end: g.end, from: p, key: kb() + gw.id, typed: '' }; if (g.end !== 'bend') host.status(t(g.end === 'mid' ? 'model.grip.mid' : g.end === 'ta' || g.end === 'tb' ? 'wall.taper.grip' : 'model.grip.end')); return true; }
    }
    {   // MW.321: a wall drawn here from another level ('cut'): its grips do not move it; say whose it is (Properties has the button to go there)
      const keys = selectedKeys(), aw = keys.length === 1 ? (S.data?.walls || []).find((w) => w.storey !== S.level && kb() + w.id === keys[0]) : null;
      if (aw) {
        const tol = MS.pv.pxToMm(9);
        if (gripsOf(aw).some((x) => Math.hypot(p[0] - x.p[0], p[1] - x.p[1]) <= tol)) { host.status(t('through.err.home', { name: S.data.levels.find((l) => l.id === aw.storey)?.name || '' }), true); return true; }
      }
    }
    const k = MS.pv.hit(e.clientX, e.clientY);
    const o = k !== null ? (S.data?.openings || []).find((x) => kb() + x.id === k) : null;
    if (!o) return false;
    S.drag = { kind: 'opening', op: o, key: k, from: p, moved: false };
    return true;
  }
  /** Where a wall grip dragged to `p` puts the wall: { a, b } (snapped; a middle grip moves the whole wall). */
  function gripMove(d, p, e) {
    const w = d.wall;
    const others = snapWalls(wallsHere().filter((x) => x.guid !== w.guid), []);
    for (const x of exts) x.snapCtx?.(others);   // 0.12.2 FX.718: the same list as every tool (grid lines, columns, door and window points …)
    if (d.end === 'ta' || d.end === 'tb') return thicknessMove(d, p, e, others);
    if (d.end === 'bend') {
      const s0 = snapPoint(p, others, { tol: MS.pv.pxToMm(ctx.SNAP_PX) });
      const bg = Math.max(-BULGE_MAX, Math.min(BULGE_MAX, bulgeThrough(w.a, s0.p, w.b)));
      return { a: w.a, b: w.b, bulge: Math.abs(bg) < 1e-6 ? 0 : bg, snap: s0 };
    }
    if (d.end === 'mid') {
      if (e?.altKey) { const s0 = snapPoint(p, others, { tol: MS.pv.pxToMm(ctx.SNAP_PX), from: d.from, ortho: !!e?.shiftKey, step: 90, round: ctx.round() }); const dx = s0.p[0] - d.from[0], dy = s0.p[1] - d.from[1]; return { a: [w.a[0] + dx, w.a[1] + dy], b: [w.b[0] + dx, w.b[1] + dy], snap: s0, disjoin: true }; }   // 0.9 FX.67: Alt breaks its joins
      if (!e?.ctrlKey && !e?.metaKey) return gripSquare(d, p);   // 0.9 FX.22: square to itself; Ctrl for a free move
      const s0 = snapPoint(p, others, { tol: MS.pv.pxToMm(ctx.SNAP_PX), from: d.from, ortho: !!e?.shiftKey, step: 90, round: ctx.round() });
      const dx = s0.p[0] - d.from[0], dy = s0.p[1] - d.from[1];
      return { a: [w.a[0] + dx, w.a[1] + dy], b: [w.b[0] + dx, w.b[1] + dy], snap: s0 };
    }
    const fixed = d.end === 'a' ? w.b : w.a;
    let s1 = snapPoint(p, others, { tol: MS.pv.pxToMm(ctx.SNAP_PX), from: fixed, ortho: !!e?.shiftKey, round: ctx.round() });
    s1 = TR.snap(p, s1, { from: fixed, tol: MS.pv.pxToMm(ctx.SNAP_PX), shift: !!e?.shiftKey });   // 0.14 #2596: object snap tracking, as while drawing the wall (F11): rest on a point, then line the end up with it
    if (!e?.shiftKey && (s1.kind === 'free' || s1.kind === 'angle')) s1 = squareSnap(S.data.walls, w, fixed, p, { round: ctx.round() }) || s1;   // 0.9 FX.22: square to the wall it is joined to, whatever way the building turns
    const free = d.end === 'a' ? { a: s1.p, b: w.b, snap: s1 } : { a: w.a, b: s1.p, snap: s1 };
    if (e?.altKey) return { ...free, disjoin: true };   // Alt: the joins at this wall break, as on the middle grip (FX.67)
    if (e?.ctrlKey || e?.metaKey || w.bulge) return free;   // Ctrl: a free drag, the joined wall's end comes with it (it turns)
    // FX.63 (wall tool spec, solver step 2): the joined walls keep their direction; their ends slide along their own lines to this wall's new line
    try { const plan = endDrag(peersOf(S.data.walls, w), w.guid, d.end, s1.p), m = plan.get(w.guid); if (m) return { a: m.a, b: m.b, snap: s1, plan, reline: { end: d.end, to: s1.p } }; } catch (err) { /* no square answer: the free drag below */ }
    return free;
  }
  /**
   * FX.1069: a thickness grip dragged to `p`: the thickness at that end is the distance from the held face to the free face, square to the wall.
   * The free face catches drawn linework (other walls' faces, grid and guide lines, the underlaid drawing's lines): where the normal to the wall at that end
   * crosses such a line, and the points the other snaps find (an end, a middle, a crossing). → { a, b, taper: { ts, te }, snap, by (the thickness) }
   */
  function thicknessMove(d, p, e, others) {
    const w = d.wall, end = d.end === 'ta' ? 'a' : 'b', N = normalAtEnd(w, end), tol = MS.pv.pxToMm(ctx.SNAP_PX);
    const tOf = (q) => (q[0] - N.o[0]) * N.d[0] + (q[1] - N.o[1]) * N.d[1];
    const cands = [];
    const segs = [...(others.lines || []), ...(others.guideLines || [])];
    const under = others.near ? others.near(p, tol * 2) : null;
    if (under) segs.push(...under.segs);
    for (const f of others.nearMore || []) { try { segs.push(...f(p, tol * 2).segs); } catch (err) { /* no lines there */ } }
    for (const poly of S.outlines ? [...S.outlines.entries()].filter(([g]) => g !== w.guid).map(([, q]) => q) : []) for (let i = 0; i < poly.length; i++) segs.push({ a: poly[i], b: poly[(i + 1) % poly.length] });
    for (const sg of segs) {   // where the normal through the held face at this end meets a line
      const r = N.d, q = [sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]], den = r[0] * q[1] - r[1] * q[0];
      if (Math.abs(den) < 1e-9 * (Math.hypot(...q) + 1)) continue;
      const tt = ((sg.a[0] - N.o[0]) * q[1] - (sg.a[1] - N.o[1]) * q[0]) / den, uu = ((sg.a[0] - N.o[0]) * r[1] - (sg.a[1] - N.o[1]) * r[0]) / den;
      if (uu < -1e-9 || uu > 1 + 1e-9 || tt <= 0) continue;
      const at = [N.o[0] + r[0] * tt, N.o[1] + r[1] * tt], dd = Math.hypot(at[0] - p[0], at[1] - p[1]);
      if (dd <= tol) cands.push({ t: tt, d: dd, kind: 'on', p: at });
    }
    const s0 = snapPoint(p, others, { tol, from: N.o });
    if (s0 && s0.kind !== 'free' && s0.kind !== 'angle' && s0.kind !== 'ortho') { const tt = tOf(s0.p); if (tt > 0) cands.push({ t: tt, d: Math.hypot(s0.p[0] - p[0], s0.p[1] - p[1]) + tol * 0.01, kind: s0.kind, p: [N.o[0] + N.d[0] * tt, N.o[1] + N.d[1] * tt] }); }
    cands.sort((x, y) => x.d - y.d);
    const best = cands[0], raw = tOf(p), step = ctx.round();
    let th = best ? best.t : Math.round(raw / step) * step;
    const lo = Math.max(TAPER_MIN, minThickness(w.assembly?.layers)), ok = th >= lo && th <= TAPER_MAX;
    th = Math.min(TAPER_MAX, Math.max(lo, th));
    th = Math.round(th * 10) / 10;
    const ts = d.end === 'ta' ? th : (w.ts || w.t), te = d.end === 'tb' ? th : (w.te || w.t);
    const at = [N.o[0] + N.d[0] * th, N.o[1] + N.d[1] * th];
    return { a: w.a, b: w.b, taper: { ts, te }, by: th, held: !ok, snap: best ? { p: at, kind: best.kind } : null };
  }
  /** 0.9 FX.22: the middle grip's move, square to the wall: other walls' points and parallel faces still catch it, else round steps. */
  function gripSquare(d, p) {
    const w = d.wall, ends = [w.a, w.b], joined = (x) => [x.a, x.b].some((q) => ends.some((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) <= 1));
    const s0 = TR.snap(p, snapPoint(p, snapWalls(wallsHere().filter((x) => x.guid !== w.guid && !joined(x)), []), { tol: MS.pv.pxToMm(ctx.SNAP_PX) }), { tol: MS.pv.pxToMm(ctx.SNAP_PX) });   // 0.14 #2596: a tracking line catches the wall's line too
    const inLine = s0.kind === 'on' && s0.wall && Math.abs(squareDistance(w, [s0.wall.b[0] - s0.wall.a[0], s0.wall.b[1] - s0.wall.a[1]])) < 1;
    const caught = s0.kind === 'end' || s0.kind === 'mid' || s0.kind === 'grid' || s0.kind === 'track' || inLine;
    const raw = squareDistance(w, [(caught ? s0.p : p)[0] - d.from[0], (caught ? s0.p : p)[1] - d.from[1]]);
    return gripSquareBy(d, caught ? raw : Math.round(raw / ctx.round()) * ctx.round(), caught ? s0 : null, raw);
  }
  function gripSquareBy(d, by, snap = null, raw = by) {
    try { const plan = squareMove(peersOf(S.data.walls, d.wall), d.wall.guid, by), m = plan.get(d.wall.guid); return { a: m.a, b: m.b, snap, plan, by, raw }; }
    catch { return d.at || null; }   // past a joined wall's far end: it stays at the last place that worked
  }
  /** 0.9 FX.22: a distance typed while a grip is held, along the way it is being dragged. → the move, or null (said why). */
  function gripTyped(d) {
    const mm = parseLen(d.typed, S.units), w = d.wall, at = d.at;
    if (!Number.isFinite(mm)) { host.status(lenWhy(t), true); return null; }
    if (d.end === 'ta' || d.end === 'tb') return { a: w.a, b: w.b, taper: { ts: d.end === 'ta' ? mm : (w.ts || w.t), te: d.end === 'tb' ? mm : (w.te || w.t) }, by: mm };   // FX.1069: a typed thickness at that end
    if (!at) { host.status(t('model.grip.nodir'), true); return null; }
    if (d.end === 'mid' && at.plan) {
      if (!at.raw) { host.status(t('model.grip.nodir'), true); return null; }
      return gripSquareBy({ ...d, at: null }, Math.sign(at.raw) * mm);
    }
    const from = d.end === 'mid' ? w.a : d.end === 'a' ? w.b : w.a, to = d.end === 'mid' ? at.a : d.end === 'a' ? at.a : at.b;
    const v = [to[0] - from[0], to[1] - from[1]], len = Math.hypot(v[0], v[1]);
    if (!len) { host.status(t('model.grip.nodir'), true); return null; }
    const q = [from[0] + v[0] / len * mm, from[1] + v[1] / len * mm];
    if (d.end === 'mid') { const dx = q[0] - w.a[0], dy = q[1] - w.a[1]; return { a: q, b: [w.b[0] + dx, w.b[1] + dy] }; }
    if (at.reline) { try { const plan = endDrag(peersOf(S.data.walls, w), w.guid, d.end, q), m = plan.get(w.guid); if (m) return { a: m.a, b: m.b, plan, reline: { end: d.end, to: q } }; } catch (err) { /* the free result below */ } }   // FX.63
    return d.end === 'a' ? { a: q, b: w.b } : { a: w.a, b: q };
  }
  function gripCommit(d, m) {
    if (m.taper) { commit(changeWall(d.wall.guid, { taper: { ...m.taper, fix: taperedRow(d.wall, m.taper.ts, m.taper.te).fix } }), { label: t('model.wall'), verb: t('model.verb.changed'), select: [d.key] }); return; }   // FX.1069: one undo step; a thickness the type cannot take is refused with its message
    if (Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) < 10) { host.status(t('model.err.short'), true); drawOverlay(); return; }
    if (d.end === 'bend') { commit(changeWall(d.wall.guid, { bulge: m.bulge }), { label: t('model.wall'), verb: t('model.verb.changed'), select: [d.key] }); return; }
    const meta = { label: t('model.wall'), verb: t('model.verb.moved'), select: [d.key] };
    if (m.reline) { const { end, to } = m.reline; commit(changeWallsBy(d.wall.guid, (walls) => endDrag(walls, d.wall.guid, end, to)), meta); return; }   // FX.63
    if (m.plan) { const by = m.by; commit(changeWallsBy(d.wall.guid, (walls) => squareMove(walls, d.wall.guid, by)), meta); return; }
    if (m.disjoin) { commit(changeWall(d.wall.guid, { a: m.a, b: m.b }, { carryJoined: false }), { ...meta, verb: t('walls.verb.disjoined') }); return; }   // 0.9 FX.67: joins broken, the wall keeps its id
    commit(changeWall(d.wall.guid, d.end === 'a' ? { a: m.a } : d.end === 'b' ? { b: m.b } : { a: m.a, b: m.b }), meta);
  }
  function onUp(p, e, { moved, cancel }) {
    const d = S.drag;
    S.drag = null;
    if (!d) return;
    if (d.kind === 'grip') TR.clear();   // the tracking points last for one drag
    if (d.kind === 'ext') { d.x.up?.(p, e, { moved, cancel }); drawOverlay(); return; }
    if (d.kind === 'grip') {
      const m = !cancel && d.typed ? gripTyped(d) : d.at;
      if (cancel || (moved <= 4 && !d.typed) || !m) { drawOverlay(); return; }
      gripCommit(d, m);
      return;
    }
    if (cancel || moved <= 4 || !S.hover) { S.hover = null; buildScene(); return; }
    const h = S.hover;
    S.hover = null;
    if (!h.ok) { host.status(t(h.why || 'model.err.nofit'), true); buildScene(); return; }
    const ch = { offset: h.offset };
    if (h.wall.guid !== d.op.wallGuid) { ch.wall = h.wall.guid; if (d.op.kind === 'door') ch.face = h.face; }
    host.select([d.key]);
    commit(changeOpening(d.op.guid, ch), { label: openingTypeName(openingType(d.op.typeKey)), verb: t('model.verb.moved'), select: [d.key] });
  }

  return { hoverOpening, faceEnds, openingPreview, placeHere, gripWall, gripsOf, onDown, gripMove, gripTyped, gripCommit, onUp };
}
