/* SPDX-License-Identifier: Apache-2.0 */
/**
 * modify-ui.js — Move, Align and Distribute on the plan and on what is picked in 3D (0.8 D8.3, session `bim-08`), through
 * model-ui.js `extend()`. The names are CadCraft's (MOVE, ALIGN, DISTRIBUTE); M stays Measure, so Move's key is Shift+M.
 *   Move        [data-mtool="move"]        pick what to move (plan or 3D), click a base point, then a second point — or type a
 *                                          distance (along the pointer's direction), "dx,dy" (@ for relative) or "len<angle"; C
 *                                          switches Copy on and off (copies stay until Esc). Walls take their doors and windows,
 *                                          drawn floors their openings; columns and placed library items move by their point.
 *   Align       [data-mtool="align"]       left / centre / right / top / middle / bottom, to the picked set, its first or last
 *                                          element, or a clicked point; [data-mod-apply="align"]
 *   Distribute  [data-mtool="distribute"]  evenly by centres or by gaps, across or down; [data-mod-apply="distribute"]
 *   Rotate      [data-mtool="rotate"]      0.12.2 FX.716. Shift+R. Pick the elements, click the centre, then click a reference direction and a
 *                                          new direction (15 degree steps; Shift = any angle) or type an angle (anticlockwise plus) and press
 *                                          Enter. C = Copy (the originals stay).
 *   Scale       [data-mtool="scale"]      MW.612. Pick the elements, click the base point, then click a reference length (a second point) and a new
 *                                          length, or type a factor (2, 0.5, 50%) and press Enter; with the reference set, a typed length is the new
 *                                          length. Sizes of walls' thickness, doors, windows, columns and items stay. C = Copy.
 *   Mirror      [data-mtool="mirror"]      Shift+I. Pick the elements, click two points of the mirror line (Alt+click a wall to use it). Copy
 *                                          is ON; C mirrors the originals instead.
 *   Array       [data-mtool="array"]       A row (count and spacing, or the count over a picked total distance) or round a centre (count and
 *                                          angle to fill): plain copies.
 *   Pin / Unpin / Unpin all                act on what is picked, any element (pin.js); [data-mod-pin], and the Modify menu [data-mod-run].
 * Each is ONE model change (model-modify.js / model-xform.js: undo, and Studio Live carry it). Test hook: window.bimcraftModify.
 */
import { pageStep } from './plan-turn.js';   // MW.246
import { ModelWriter } from './model-write.js';
import { readWalls } from './model-walls.js';
import { movables, alignMoves, distributeMoves, moveElements } from './model-modify.js';
import { readLineElements } from './line-elements.js';   // MW.271
import { withShapeCopies } from './wall-shape.js';
import { fmtLen, parseTyped } from './model-units.js';
import { xformElements, arrayElements } from './model-xform.js';
import { snapPoint } from './model-tools.js';   // 0.12.2 FX.718: the 3D pointer snaps too
import { rotation, reflection, scaling, linearCopies, linearFit, radialCopies, angleBetween, snapStep } from './xform.js';
import { setPinned, unpinAll, pinnedGuidsIn } from './pin.js';

export function mountModify(modelUi) {
  const R = { base: null, hover: null, copy: false, side: 'left', to: 'selection', axis: 'h', mode: 'gaps',
    centre: null, ref: null, p1: null, mcopy: true, amode: 'linear', acount: 4, aspac: '', afill: 360, afit: false, rangle: '' };
  let A = null;
  const t = (...a) => A.t(...a);
  const L = (mm) => fmtLen(mm, A.S.units);
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  let overlayFn = null;   // the plan's overlay(o), also what the 3D view draws on its pick plane (MW.481)
  const hintNow = () => {
    refresh3d();
    const sel = selected().length + gridSel().length, tool = A.S.tool;
    if (tool === 'rotate') { hint(!selected().length ? 'model.hint.rotate' : !R.centre ? 'model.hint.rotate1' : !R.ref ? 'model.hint.rotate2' : 'model.hint.rotate3'); return; }
    if (tool === 'scale') { hint(!selected().length ? 'model.hint.scale' : !R.centre ? 'model.hint.scale1' : !R.ref ? 'model.hint.scale2' : 'model.hint.scale3'); return; }
    if (tool === 'mirror') { hint(!selected().length ? 'model.hint.mirror' : !R.p1 ? 'model.hint.mirror1' : 'model.hint.mirror2'); return; }
    if (tool === 'array') { hint(!selected().length ? 'model.hint.array' : R.amode === 'radial' ? 'model.hint.arrayr' : !R.base ? 'model.hint.array1' : 'model.hint.array2'); return; }
    hint(tool === 'move' ? (!sel ? 'model.hint.move' : R.base ? 'model.hint.move2' : 'model.hint.move1') : tool === 'align' ? (R.to === 'point' ? 'model.hint.alignpt' : 'model.hint.align') : 'model.hint.distribute');
  };

  /** What is picked that Move / Align / Distribute can work on, in pick order, with its box in plan mm. */
  function selected() {
    const ed = A?.ed();
    if (!ed) return [];
    const keys = [...(A.host.viewer()?.selection || [])], kb = A.kb();
    if (!keys.length) return [];
    const w = new ModelWriter(ed.W, ed.api, ed.mid), order = new Map(keys.map((k, i) => [k, i]));
    const mine = [];
    for (const e of movables(w)) { const id = w.byGuid(e.guid), hit = (e.ids || [id]).find((i) => i != null && order.has(kb + i)); if (hit != null) mine.push({ ...e, at: order.get(kb + hit) }); }
    return mine.sort((a, b) => a.at - b.at);
  }
  /** MW.271, for Align: what is picked among the other line elements (beams, runs, curtain systems, separators, reference planes). */
  function alignable() {
    const base = selected(), ed = A?.ed(), keys = [...(A.host.viewer()?.selection || [])];
    if (!ed || !keys.length) return base;
    const w = new ModelWriter(ed.W, ed.api, ed.mid), kb = A.kb(), order = new Map(keys.map((k, i) => [k, i])), more = [];
    for (const e of readLineElements(w, A.S.level)) {
      if (e.edgeOnly || ['wall', 'railing', 'grid'].includes(e.kind)) continue;   // walls and railings are in movables
      const hit = [e.id, ...(e.parts || [])].find((i) => order.has(kb + i));
      if (hit === undefined) continue;
      const xs = e.pts.map((p) => p[0]), ys = e.pts.map((p) => p[1]), h = (e.t || 0) / 2, flat = Math.max(...ys) - Math.min(...ys) < 1, up = Math.max(...xs) - Math.min(...xs) < 1;
      more.push({ kind: 'line', guid: e.guid, el: e, at: order.get(kb + hit), box: { minX: Math.min(...xs) - (flat ? 0 : h), minY: Math.min(...ys) - (up ? 0 : h), maxX: Math.max(...xs) + (flat ? 0 : h), maxY: Math.max(...ys) + (up ? 0 : h) } });
    }
    return more.length ? [...base, ...more].sort((p, q) => p.at - q.at) : base;
  }
  // FX.611: the picked grid lines (model-grids-ui.js) move with the same tool; they are not among movables()
  const gridSel = () => window.bimcraftGrids?.pickedAxes?.() || [];
  const snap = (p, e) => { const r = A.snapAt(p, e); R.snapRes = r; return r.p; };   // 0.12.2 FX.718: the whole result, so the plan draws the marker of the kind it snapped to
  const label = (n) => (n === 1 ? t('model.move.one') : t('model.move.n', { n }));

  function run(moves, copy, verb) {
    if (!moves.length) { A.host.status(t('model.move.nothing'), true); return false; }
    A.commit(copy ? withShapeCopies(moveElements(moves, { copy }), moves) : moveElements(moves, { copy }), { label: label(moves.length), verb: t(verb) });   // walls-shape-10 (WT.6): a copied wall keeps its shape and wall openings
    return true;
  }
  function moveBy(d) {
    const sel = selected(), gs = gridSel();
    if (!sel.length && !gs.length) { A.host.status(t('model.move.pick'), true); return false; }
    if (!(Math.abs(d[0]) + Math.abs(d[1]) > 0)) { A.host.status(t('model.move.zero'), true); return false; }
    if (gs.length && !sel.length) { window.bimcraftGrids.moveAxes(d, R.copy); R.base = null; hintNow(); return true; }
    const ok = run(sel.map((e) => ({ guid: e.guid, dx: d[0], dy: d[1] })), R.copy, R.copy ? 'model.verb.copied' : 'model.verb.moved');
    R.base = null; hintNow();
    return ok;
  }
  function align(point = null) {
    const sel = alignable();
    if (sel.length < (R.to === 'point' ? 1 : 2)) { A.host.status(t('model.move.pick2'), true); return false; }
    const m = alignMoves(sel, { side: R.side, to: R.to, point });
    if (!m.size) { A.host.status(t('model.move.aligned')); return true; }
    return run([...m].map(([guid, [dx, dy]]) => ({ guid, dx, dy, el: sel.find((e) => e.guid === guid)?.el })), false, 'model.verb.aligned');
  }
  function distribute() {
    const sel = selected();
    if (sel.length < 3) { A.host.status(t('model.move.pick3'), true); return false; }
    const m = distributeMoves(sel, { axis: R.axis, mode: R.mode });
    if (!m.size) { A.host.status(t('model.move.even')); return true; }
    return run([...m].map(([guid, [dx, dy]]) => ({ guid, dx, dy })), false, 'model.verb.distributed');
  }

  // ---------------------------------------------------------------------------------------------------------- 0.12.2 FX.716
  const doXform = (sel, f, copy, verb) => {
    const guids = sel.map((e) => e.guid), o = xformElements(guids, f, { copy });
    A.commit(copy ? withShapeCopies(o, guids.map((guid) => ({ guid }))) : o, { label: label(guids.length), verb: t(verb) });
    return true;
  };
  /** Rotate the picked elements by `deg` (anticlockwise plus) about the centre. */
  function turn(deg) {
    const sel = selected();
    if (!sel.length) { A.host.status(t('model.rotate.pick'), true); return false; }
    if (!R.centre) { A.host.status(t('model.rotate.centre'), true); return false; }
    if (!Number.isFinite(deg) || Math.abs(deg % 360) < 1e-9) { A.host.status(t('model.rotate.zero'), true); return false; }
    const ok = doXform(sel, rotation(R.centre, deg), R.copy, R.copy ? 'model.verb.copied' : 'model.verb.rotated');
    R.centre = null; R.ref = null; hintNow();
    return ok;
  }
  /** MW.612: Scale the picked elements by k about the base point. Walls (with their doors and windows), floors, columns, beams and the rest go to their scaled places; the sizes of sections stay. */
  function scaleBy(k) {
    const sel = selected();
    if (!sel.length) { A.host.status(t('model.scale.pick'), true); return false; }
    if (!R.centre) { A.host.status(t('model.scale.base'), true); return false; }
    let f;
    try { f = scaling(R.centre, k); } catch (e) { A.host.status(t(e.key || 'model.scale.err.factor'), true); return false; }
    let ok = false;
    try { ok = doXform(sel, f, R.copy, R.copy ? 'model.verb.copied' : 'model.verb.scaled'); } catch (e) { A.host.status(t(e.key || 'model.scale.err.factor'), true); return false; }
    R.centre = null; R.ref = null; hintNow();
    return ok;
  }
  /** The factor the pointer gives: its distance from the base over the reference length. null before the reference is set. */
  const scaleFactor = (h = R.hover) => {
    if (!R.centre || !R.ref || !h) return null;
    const d0 = Math.hypot(R.ref[0] - R.centre[0], R.ref[1] - R.centre[1]), d1 = Math.hypot(h[0] - R.centre[0], h[1] - R.centre[1]);
    return d0 > 1e-6 && d1 > 1e-6 ? d1 / d0 : null;
  };
  /** "2", "x2", "0.5", "50%": a factor; null when it is not one. */
  function parseFactor(text) {
    const m = /^\s*[x×*]?\s*(\d+(?:[.,]\d+)?|[.,]\d+)\s*(%?)\s*$/i.exec(String(text ?? ''));
    if (!m) return null;
    const v = Number(m[1].replace(',', '.'));
    return m[2] ? v / 100 : v;
  }
  /** A typed value: a factor, or (with the reference set) the new length of the reference. */
  function scaleTyped(text) {
    if (!R.centre) { A.host.status(t(selected().length ? 'model.scale.base' : 'model.scale.pick'), true); return false; }
    if (R.ref) {
      const v = parseTyped(String(text ?? ''), A.S.units), d0 = Math.hypot(R.ref[0] - R.centre[0], R.ref[1] - R.centre[1]);
      const len = v && Number.isFinite(v.len) ? v.len : null;
      if (len === null || !(len > 0)) { A.host.status(t('model.scale.err.length'), true); return false; }
      return scaleBy(len / d0);
    }
    const k = parseFactor(text);
    if (k === null) { A.host.status(t('model.scale.err.factor'), true); return false; }
    return scaleBy(k);
  }
  /** Mirror the picked elements about the line p -> q. Copy on (the default): the originals stay. */
  function mirrorAbout(p, q) {
    const sel = selected();
    if (!sel.length) { A.host.status(t('model.mirror.pick'), true); return false; }
    let f;
    try { f = reflection(p, q); } catch (e) { A.host.status(t(e.key || 'model.mirror.err.axis'), true); return false; }
    const ok = doXform(sel, f, R.mcopy, R.mcopy ? 'model.verb.mirrorcopied' : 'model.verb.mirrored');
    R.p1 = null; hintNow();
    return ok;
  }
  /** A wall's centre line under a plan click (Alt+click as the mirror line): [a, b] | null. */
  function wallAxisAt(e) {
    if (!e || e.clientX === undefined) return null;
    const k = A.pv().hit(e.clientX, e.clientY);
    if (k === null || k === undefined) return null;
    const ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), id = k - A.kb();
    const x = movables(w).find((m) => m.kind === 'wall' && w.byGuid(m.guid) === id);
    if (!x) return null;
    const wl = readWalls(w).find((y) => y.guid === x.guid);
    return wl ? [wl.a, wl.b] : null;
  }
  /** The copies an Array makes from the row's settings and `at` (a point or a vector): [transform, …] or null (the reason is said). */
  function arrayCopies(at) {
    const n = Math.floor(Number(R.acount));
    if (!(n >= 2) || n > 500) { A.host.status(t('model.array.err.count'), true); return null; }
    if (R.amode === 'radial') {
      if (!at) { A.host.status(t('model.array.centre'), true); return null; }
      const fill = Number(R.afill);
      if (!Number.isFinite(fill) || Math.abs(fill) < 1e-9) { A.host.status(t('model.array.err.fill'), true); return null; }
      return radialCopies(at, n, fill);
    }
    if (!at || !(Math.abs(at[0]) + Math.abs(at[1]) > 0)) { A.host.status(t('model.array.err.spacing'), true); return null; }
    return R.afit ? linearFit(at, n) : linearCopies(at, n);
  }
  function applyArray(at) {
    const sel = selected();
    if (!sel.length) { A.host.status(t('model.array.pick'), true); return false; }
    const copies = arrayCopies(at);
    if (!copies) return false;
    const guids = sel.map((e) => e.guid), all = copies.flatMap(() => guids);
    A.commit(withShapeCopies(arrayElements(guids, copies), all.map((guid) => ({ guid }))), { label: t('model.array.label', { n: copies.length * guids.length }), verb: t('model.verb.arrayed') });
    R.base = null; hintNow();
    return true;
  }
  /** The spacing the row's text gives: "dx,dy", "@dx,dy", "length<angle" or a length (along X). */
  function typedSpacing(text) {
    const v = parseTyped(text, A.S.units);
    if (!v) return null;
    // MW.246: a spacing is read along the page of the view
    if (v.kind === 'rel') return pageStep([v.dx, v.dy]);
    if (v.kind === 'abs') return pageStep([v.x, v.y]);
    if (v.kind === 'polar') return pageStep([v.len * Math.cos(v.angle * Math.PI / 180), v.len * Math.sin(v.angle * Math.PI / 180)]);
    return pageStep([v.len, 0]);
  }
  // ---- Pin and Unpin: any picked element (not only what Move can move)
  function pickedAnyGuids() {
    const ed = A?.ed();
    if (!ed) return [];
    const keys = [...(A.host.viewer()?.selection || [])], kb = A.kb();
    const w = new ModelWriter(ed.W, ed.api, ed.mid), mov = movables(w), out = [];
    for (const k of keys) {
      const id = k - kb;
      if (!(id > 0)) continue;
      const m = mov.find((e) => (e.ids || [w.byGuid(e.guid)]).includes(id));
      const g = m ? m.guid : w.guidOf(id);
      if (g && !out.includes(g)) out.push(g);
    }
    return out;
  }
  /** How many of what is picked are pinned: { n, pinned } (the Properties tick box). */
  function pinState() {
    const ed = A?.ed(), guids = pickedAnyGuids();
    if (!ed || !guids.length) return { n: 0, pinned: 0 };
    const w = new ModelWriter(ed.W, ed.api, ed.mid), set = new Set(pinnedGuidsIn(w));
    return { n: guids.length, pinned: guids.filter((g) => set.has(g)).length };
  }
  function pinPicked(on) {
    const guids = pickedAnyGuids();
    if (!guids.length) { A.host.status(t('model.pin.pick'), true); return false; }
    A.commit(setPinned(guids, on), { label: label(guids.length), verb: t(on ? 'model.verb.pinned' : 'model.verb.unpinned') });
    return true;
  }
  function unpinEverything() {
    const ed = A?.ed();
    if (!ed || !pinnedGuidsIn(new ModelWriter(ed.W, ed.api, ed.mid)).length) { A.host.status(t('model.pin.err.none'), true); return false; }
    A.commit(unpinAll(), { label: t('model.pin.all'), verb: t('model.verb.unpinned') });
    return true;
  }
  /** Turn Draw on (a tool needs the plan), then run a Modify command by name: the Modify menu, the typed commands, the ribbon. */
  async function runCmd(name) {
    const toggle = A.root.querySelector('[data-model-toggle]');
    if (name === 'pin') return pinPicked(true);
    if (name === 'unpin') return pinPicked(false);
    if (name === 'unpinall') return unpinEverything();
    if (toggle && toggle.getAttribute('aria-pressed') !== 'true') { toggle.click(); await new Promise((r) => requestAnimationFrame(r)); }
    const tool = { move: 'move', copy: 'move', rotate: 'rotate', scale: 'scale', mirror: 'mirror', array: 'array', align: 'align', distribute: 'distribute', trim: 'trim', offset: 'woffset', split: 'wsplit' }[name];
    if (!tool) return false;
    A.setTool(tool);
    if (name === 'copy') setCopy(true);
    return true;
  }
  function setCopy(v) { R.copy = !!v; bindRows(); A.host.status(t(R.copy ? 'model.move.copyon' : 'model.move.copyoff')); A.drawOverlay(); }

  /** D8.3: Move's points inside the 3D view — the pointer meets the plane at the level's height (host.pointer3d). */
  function pick3d(e) {
    const v = A.host.viewer(), id = v && e && e.clientX !== undefined ? v.hitAt(e.clientX, e.clientY)?.id ?? null : null;
    if (id === null) { A.host.status(t('model.move.pick'), true); return; }
    const cur = new Set(v.selection || []);
    if (e.shiftKey || e.ctrlKey || e.metaKey) { if (cur.has(id)) cur.delete(id); else cur.add(id); } else { cur.clear(); cur.add(id); }
    A.host.select([...cur]);
  }
  // 0.12.2 FX.718: the 3D pointer snaps to the plan's points on the level's plane (wall ends and corners, crossings, centres, middles; not "nearest on a wall"): 250 mm reach
  // MW.481: the result keeps its kind, so the marker and its name show at the pointer, as on the plan
  const snap3dRes = (p) => { try { const r = snapPoint(p, A.snapCtx(), { tol: 250 }); return r.kind === 'free' || r.kind === 'on' ? { p, kind: 'free' } : r; } catch (e) { return { p, kind: 'free' }; } };
  const TOOLS3D = ['move', 'rotate', 'scale', 'mirror', 'array'];
  let tag3d = null;
  /** The small tag at the pointer in the 3D view: the snap's name and the number the plan shows beside the pointer. */
  function showTag(text, e) {
    if (!text || !e || e.clientX === undefined) { if (tag3d) tag3d.hidden = true; return; }
    if (!tag3d) {
      tag3d = A.root.ownerDocument.createElement('div'); tag3d.setAttribute('data-pick3d-tag', ''); tag3d.setAttribute('aria-hidden', 'true');
      tag3d.style.cssText = 'position:fixed;z-index:60;pointer-events:none;padding:1px 6px;border-radius:3px;font:12px/1.4 system-ui,sans-serif;background:var(--ink,#1d232b);color:var(--sheet,#fff);white-space:nowrap';
      A.root.ownerDocument.body.appendChild(tag3d);
    }
    tag3d.hidden = false; tag3d.textContent = text; tag3d.style.left = (e.clientX + 14) + 'px'; tag3d.style.top = (e.clientY + 16) + 'px';
  }
  let last3d = null;   // the last pointer event over the 3D view
  /** Draw what the command shows on the plan (its points, lines, the turned or mirrored outlines, the snap marker) on the pick plane of the 3D view. */
  function refresh3d() {
    if (!R.on3d || typeof A.host.overlay3d !== 'function' || !overlayFn) return;
    const o = { lines: [], dashed: [], points: [] };
    try { overlayFn(o); } catch (e) { return; }
    const marks = o.points.map((q) => [q[0], q[1], 60]);
    if (o.snap) marks.push([o.snap.p[0], o.snap.p[1], 130]);
    A.host.overlay3d(A.level()?.elevation ?? 0, { lines: o.lines, dashed: o.dashed, marks });
    const name = o.snap ? t('snap.kind.' + o.snap.kind) : '';
    showTag([name, o.hud?.text].filter(Boolean).join('  '), last3d);
  }
  /** MW.481: the one point pick of the 3D view for Move, Rotate, Mirror and Array: the pointer on the level plane, its snap (marker and name), Shift+click picks an element. */
  const in3d = {
    move(p0, e) {
      last3d = e || last3d;
      if (!p0) { showTag('', null); return; }
      const r = snap3dRes(p0), p = r.p;
      R.hover = [Math.round(p[0]), Math.round(p[1])];
      R.snapRes = { ...r, p: R.hover }; R.shift = !!e?.shiftKey;
      const tool = A.S.tool;
      if (tool === 'rotate' && R.centre && R.ref) { const a = turnAngle(e); if (a !== null) A.host.status(t('model.rotate.angle.now', { a: Math.round(a * 100) / 100 }) + (R.copy ? '  ' + t('model.move.copy') : '')); }
      else if (R.base) A.host.status(L(Math.hypot(R.hover[0] - R.base[0], R.hover[1] - R.base[1])) + (R.copy ? '  ' + t('model.move.copy') : ''));
      refresh3d();
    },
    click(p, e) {
      last3d = e || last3d;
      const tool = A.S.tool;
      if (!p || !selected().length || e.shiftKey || e.ctrlKey || e.metaKey) { pick3d(e); hintNow(); return; }
      const p1 = snap3dRes(p).p, q = [Math.round(p1[0]), Math.round(p1[1])];
      R.shift = !!e.shiftKey; R.hover = q;
      step(tool, q);
    },
    /** a click that misses the plane: the view runs level with the floor */
    refuse(why, e) { last3d = e || last3d; if (selected().length && A.S.tool !== 'move') A.host.status(t('model.pick3d.err.' + (why === 'behind' ? 'behind' : 'level')), true); },
  };
  function sync3d(name) {
    if (typeof A.host.pointer3d !== 'function') return;
    const on = TOOLS3D.includes(name);
    R.on3d = on && A.host.pointer3d(A.level()?.elevation ?? 0, in3d) === true;
    if (!on) { A.host.pointer3d(0, null); A.host.overlay3d?.(0, null); showTag('', null); }
  }

  function bindRows() {
    const q = (s) => A.root.querySelector(s);
    for (const [sel, key] of [['[data-mod-side]', 'side'], ['[data-mod-to]', 'to'], ['[data-mod-axis]', 'axis'], ['[data-mod-mode]', 'mode']]) {
      const f = q(sel); if (f && !f.dataset.bound) { f.dataset.bound = '1'; f.value = R[key]; f.addEventListener('change', () => { R[key] = f.value; hintNow(); A.drawOverlay(); }); }
    }
    for (const b of A.root.querySelectorAll('[data-mod-apply]')) if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => (b.dataset.modApply === 'align' ? align() : distribute())); }
    // Copy: Move's (data-mod-copy), Rotate's and Mirror's (data-mod-copy="rotate" | "mirror")
    for (const c of A.root.querySelectorAll('[data-mod-copy]')) {
      const which = c.dataset.modCopy || 'move';
      if (!c.dataset.bound) { c.dataset.bound = '1'; c.addEventListener('click', () => toggleCopy(which)); }
      c.setAttribute('aria-pressed', (which === 'mirror' ? R.mcopy : R.copy) ? 'true' : 'false');
    }
    // Rotate: the angle box and its button
    const ra = q('[data-rot-angle]');
    if (ra && !ra.dataset.bound) { ra.dataset.bound = '1'; ra.addEventListener('input', () => { R.rangle = ra.value; }); ra.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); turnTyped(ra.value); } }); }
    const rb = q('[data-rot-apply]');
    if (rb && !rb.dataset.bound) { rb.dataset.bound = '1'; rb.addEventListener('click', () => turnTyped(ra ? ra.value : R.rangle)); }
    // Scale: the factor box and its button (MW.612)
    const sf = q('[data-scale-factor]');
    if (sf && !sf.dataset.bound) { sf.dataset.bound = '1'; sf.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); scaleTyped(sf.value); } }); }
    const sb = q('[data-scale-apply]');
    if (sb && !sb.dataset.bound) { sb.dataset.bound = '1'; sb.addEventListener('click', () => scaleTyped(sf ? sf.value : '')); }
    // Array: type, count, spacing, fill, fit
    const am = q('[data-arr-mode]'); if (am && !am.dataset.bound) { am.dataset.bound = '1'; am.value = R.amode; am.addEventListener('change', () => { R.amode = am.value; R.base = null; syncArrayRow(); hintNow(); A.drawOverlay(); }); }
    for (const [sel, key, num] of [['[data-arr-count]', 'acount', true], ['[data-arr-spacing]', 'aspac', false], ['[data-arr-fill]', 'afill', true]]) {
      const f = q(sel);
      if (f && !f.dataset.bound) { f.dataset.bound = '1'; f.value = String(R[key] ?? ''); f.addEventListener('input', () => { R[key] = num ? f.value : f.value; A.drawOverlay(); }); f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); arrayTyped(); } }); }
    }
    const fit = q('[data-arr-fit]'); if (fit && !fit.dataset.bound) { fit.dataset.bound = '1'; fit.checked = R.afit; fit.addEventListener('change', () => { R.afit = fit.checked; A.drawOverlay(); }); }
    const ab = q('[data-arr-apply]'); if (ab && !ab.dataset.bound) { ab.dataset.bound = '1'; ab.addEventListener('click', () => arrayTyped()); }
    syncArrayRow();
    // Pin, Unpin, Unpin all and the Modify menu: act now, on what is picked
    for (const b of A.root.querySelectorAll('[data-mod-pin],[data-mod-run]')) {
      if (b.dataset.bound) continue;
      b.dataset.bound = '1';
      b.addEventListener('click', () => { const name = b.dataset.modPin || b.dataset.modRun; b.closest('details')?.removeAttribute('open'); runCmd(name); });
    }
  }
  function syncArrayRow() {
    const row = A.root.querySelector('[data-mopts="array"]'); if (!row) return;
    const lin = R.amode !== 'radial';
    for (const el of row.querySelectorAll('[data-arr-only]')) el.hidden = (el.dataset.arrOnly === 'linear') !== lin;
  }
  function turnTyped(text) {
    const v = parseAngle(text);
    if (v === null) { A.host.status(t('model.rotate.err.angle'), true); return false; }
    return turn(v);
  }
  function arrayTyped() {
    if (R.amode === 'radial') return applyArray(R.centre);
    const sp = R.aspac ? typedSpacing(R.aspac) : null;
    if (sp) return applyArray(sp);
    if (R.base && R.hover) return applyArray([R.hover[0] - R.base[0], R.hover[1] - R.base[1]]);
    A.host.status(t('model.array.err.spacing'), true); return false;
  }
  /** "30", "-45", "30°", "30d": degrees, anticlockwise plus; null when it is not a number. */
  function parseAngle(text) {
    const m = /^\s*([+-]?\d+(?:[.,]\d+)?)\s*(?:°|d|deg)?\s*$/i.exec(String(text ?? ''));
    return m ? Number(m[1].replace(',', '.')) : null;
  }
  function toggleCopy(which = 'move') {
    if (which === 'mirror') R.mcopy = !R.mcopy; else R.copy = !R.copy;
    const on = which === 'mirror' ? R.mcopy : R.copy;
    bindRows(); A.host.status(t(on ? (which === 'mirror' ? 'model.mirror.copyon' : 'model.move.copyon') : (which === 'mirror' ? 'model.mirror.copyoff' : 'model.move.copyoff'))); A.drawOverlay();
  }
  /** A small pin mark (a diamond with a stem) at the corner of every picked element that is pinned, drawn the same size at any zoom. */
  function drawPins(o) {
    const ed = A.ed();
    if (!ed || !A.pv()) return;
    if (!R.pins) { try { R.pins = new Set(pinnedGuidsIn(new ModelWriter(ed.W, ed.api, ed.mid))); } catch (e) { R.pins = new Set(); } }
    if (!R.pins.size) return;
    const px = A.pv().pxToMm(1) || 1, r = 6 * px;
    for (const e of selected()) {
      if (!R.pins.has(e.guid)) continue;
      const x = (e.box.minX + e.box.maxX) / 2, y = e.box.maxY + 8 * px;   // above the middle of the element, a pin: a diamond on a stem
      o.lines.push([x, y + r, x + r, y + 2 * r], [x + r, y + 2 * r, x, y + 3 * r], [x, y + 3 * r, x - r, y + 2 * r], [x - r, y + 2 * r, x, y + r], [x, y + r, x, y - 4 * px]);
    }
  }
  /** A box (or a point) turned or mirrored: its four corners through `pt`, as dashed lines for the preview. */
  function ghost(o, b, pt) {
    const c = [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]].map(pt);
    for (let i = 0; i < 4; i++) { const p = c[i], q2 = c[(i + 1) % 4]; o.dashed.push([p[0], p[1], q2[0], q2[1]]); }
  }
  /** The angle the rotate preview shows: from the reference direction to the pointer, ANY angle (owner 2026-12-12: "rotate needs to allow any degree, not snapped");
   *  hold Shift for 15 degree steps (it was the other way round). */
  const turnAngle = (e) => {
    if (!R.centre || !R.ref || !R.hover) return null;
    const raw = angleBetween(R.centre, R.ref, R.hover);
    return e?.shiftKey || R.shift ? snapStep(raw, 15) : raw;
  };

  /** One point of Move, Rotate, Mirror or Array — the plan's click and the 3D view's click both land here (MW.481). q = the snapped point in plan mm. */
  function step(tool, q) {
    if (tool === 'move') {
      if (!R.base) { R.base = q; hintNow(); return; }
      moveBy([q[0] - R.base[0], q[1] - R.base[1]]);
    } else if (tool === 'rotate') {
      if (!R.centre) { R.centre = q; hintNow(); A.drawOverlay(); return; }
      if (!R.ref) { if (Math.hypot(q[0] - R.centre[0], q[1] - R.centre[1]) < 1) { A.host.status(t('model.rotate.err.ref'), true); return; } R.ref = q; hintNow(); A.drawOverlay(); return; }
      R.hover = q;
      turn(turnAngle() ?? 0);
    } else if (tool === 'scale') {
      if (!R.centre) { R.centre = q; hintNow(); A.drawOverlay(); return; }
      if (!R.ref) { if (Math.hypot(q[0] - R.centre[0], q[1] - R.centre[1]) < 1) { A.host.status(t('model.scale.err.ref'), true); return; } R.ref = q; hintNow(); A.drawOverlay(); return; }
      const k = scaleFactor(q);
      if (k === null) { A.host.status(t('model.scale.err.ref'), true); return; }
      scaleBy(k);
    } else if (tool === 'mirror') {
      if (!R.p1) { R.p1 = q; hintNow(); A.drawOverlay(); return; }
      mirrorAbout(R.p1, q);
    } else if (tool === 'array') {
      if (R.amode === 'radial') { R.centre = q; applyArray(q); return; }
      if (!R.base) { R.base = q; hintNow(); A.drawOverlay(); return; }
      applyArray([q[0] - R.base[0], q[1] - R.base[1]]);
    }
  }

  const TOOLS = ['move', 'align', 'distribute', 'rotate', 'scale', 'mirror', 'array'];
  A = modelUi.extend({
    tools: TOOLS,
    hint: (name) => 'model.hint.' + name,
    typed: (name, text) => {
      if (name === 'rotate') {
        if (text === undefined) return true;
        return turnTyped(text);
      }
      if (name === 'scale') {
        if (text === undefined) return true;
        return scaleTyped(text);
      }
      if (name === 'array') {
        if (text === undefined) return true;
        const sp = typedSpacing(text);
        if (!sp) { A.host.status(t('model.err.typed'), true); return false; }
        return applyArray(sp);
      }
      if (name !== 'move') return text === undefined ? false : false;
      if (text === undefined) return true;   // the tool takes typed values: the field stays
      const v = parseTyped(text, A.S.units);
      if (!v) { A.host.status(t('model.err.typed'), true); return false; }
      if (v.kind === 'rel') return moveBy(pageStep([v.dx, v.dy]));   // MW.246
      if (v.kind === 'polar') return moveBy(pageStep([v.len * Math.cos(v.angle * Math.PI / 180), v.len * Math.sin(v.angle * Math.PI / 180)]));
      if (v.kind === 'abs') { if (!R.base) { A.host.status(t('model.move.base'), true); return false; } return moveBy([v.x - R.base[0], v.y - R.base[1]]); }
      // a distance: along the direction from the base point to the pointer
      if (!R.base || !R.hover) { A.host.status(t('model.move.base'), true); return false; }
      const dx = R.hover[0] - R.base[0], dy = R.hover[1] - R.base[1], d = Math.hypot(dx, dy) || 1;
      return moveBy([dx / d * v.len, dy / d * v.len]);
    },
    move(p, e) {
      const tool = A.S.tool;
      R.hover = ['move', 'rotate', 'scale', 'mirror', 'array'].includes(tool) || R.to === 'point' ? snap(p, e) : null;
      R.shift = !!e?.shiftKey;
      if (tool === 'rotate' && R.centre && R.ref) { const a = turnAngle(e); if (a !== null) A.host.status(t('model.rotate.angle.now', { a: Math.round(a * 100) / 100 }) + (R.copy ? '  ' + t('model.move.copy') : '')); }
      if (tool === 'scale' && R.centre && R.ref) { const k = scaleFactor(); if (k !== null) A.host.status(t('model.scale.factor.now', { k: Math.round(k * 1000) / 1000 }) + (R.copy ? '  ' + t('model.move.copy') : '')); }
    },
    click(p, e) {
      const tool = A.S.tool;
      const pickFirst = () => {
        const k = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null;
        if (k !== null && k !== undefined) { const cur = new Set(A.host.viewer()?.selection || []); if (e.shiftKey || e.ctrlKey) cur.add(k); else { cur.clear(); cur.add(k); } A.host.select([...cur]); }
        else A.host.status(t(tool === 'rotate' ? 'model.rotate.pick' : tool === 'scale' ? 'model.scale.pick' : tool === 'mirror' ? 'model.mirror.pick' : 'model.array.pick'), true);
        hintNow();
      };
      if (tool === 'move') {
        if (!selected().length && !gridSel().length) { pickFirst(); return; }
        R.shift = !!e?.shiftKey; step(tool, snap(p, e));
      } else if (tool === 'rotate' || tool === 'scale') {
        if (!selected().length) { pickFirst(); return; }
        R.shift = !!e?.shiftKey; step(tool, snap(p, e));
      } else if (tool === 'mirror') {
        if (!selected().length) { pickFirst(); return; }
        if (!R.p1 && e?.altKey) { const ax = wallAxisAt(e); if (ax) { mirrorAbout(ax[0], ax[1]); return; } A.host.status(t('model.mirror.err.nowall'), true); return; }
        step(tool, snap(p, e));
      } else if (tool === 'array') {
        if (!selected().length) { pickFirst(); return; }
        step(tool, snap(p, e));
      } else if (tool === 'align') {
        if (R.to === 'point') align(snap(p, e));
        else if (!selected().length) { const k = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null; if (k !== null) { const cur = new Set(A.host.viewer()?.selection || []); cur.add(k); A.host.select([...cur]); } }
      } else if (tool === 'distribute' && !selected().length) { const k = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null; if (k !== null) A.host.select([k]); }
    },
    escape() {
      const tool = A.S.tool;
      if ((tool === 'rotate' || tool === 'scale') && (R.centre || R.ref)) { if (R.ref) R.ref = null; else R.centre = null; hintNow(); A.drawOverlay(); return true; }
      if (tool === 'mirror' && R.p1) { R.p1 = null; hintNow(); A.drawOverlay(); return true; }
      if (tool === 'array' && R.base) { R.base = null; hintNow(); A.drawOverlay(); return true; }
      if (tool !== 'move' || !R.base) return false;
      R.base = null; hintNow(); return true;
    },
    key(e, low) {
      if (low === 'm' && e.shiftKey && !e.ctrlKey && !e.metaKey) { A.setTool('move'); return true; }   // M stays Measure (bimcraft.js)
      if (low === 'r' && e.shiftKey && !e.ctrlKey && !e.metaKey) { A.setTool('rotate'); return true; }   // 0.12.2: Shift+R = Rotate (R alone still turns a placed item)
      if (low === 's' && e.shiftKey && !e.ctrlKey && !e.metaKey) { A.setTool('scale'); return true; }   // MW.612: Shift+S = Scale (S alone is free for other tools)
      if (low === 'i' && e.shiftKey && !e.ctrlKey && !e.metaKey) { A.setTool('mirror'); return true; }   // Shift+I = Mirror (I alone stays Insert)
      if (low === 'c' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        if (A.S.tool === 'move' || A.S.tool === 'rotate' || A.S.tool === 'scale') { toggleCopy('move'); return true; }
        if (A.S.tool === 'mirror') { toggleCopy('mirror'); return true; }
      }
      if (A.S.tool === 'move' && e.key === 'Enter' && R.base && R.hover) return moveBy([R.hover[0] - R.base[0], R.hover[1] - R.base[1]]) || true;
      return false;
    },
    toolChanged(name) {
      R.base = null; R.hover = null; R.centre = null; R.ref = null; R.p1 = null; sync3d(name);
      if (TOOLS.includes(name)) { bindRows(); hintNow(); }
    },
    overlay: (overlayFn = function (o) {
      const tool = A.S.tool;
      drawPins(o);
      if (R.snapRes && R.hover && TOOLS.includes(tool) && R.snapRes.kind !== 'free' && R.snapRes.p[0] === R.hover[0] && R.snapRes.p[1] === R.hover[1]) o.snap = R.snapRes;
      if (tool === 'rotate' && R.centre) {
        o.points.push(R.centre);
        if (R.hover) o.lines.push([R.centre[0], R.centre[1], R.hover[0], R.hover[1]]);
        if (R.ref) {
          o.lines.push([R.centre[0], R.centre[1], R.ref[0], R.ref[1]]);
          const a = turnAngle() ?? 0, f = rotation(R.centre, a);
          for (const e of selected()) ghost(o, e.box, f.pt);
          if (R.hover) o.hud = { p: R.hover, text: Math.round(a * 100) / 100 + '°' + (R.copy ? '  ' + t('model.move.copy') : '') };   // i18n-ignore: unit mark
        }
        return;
      }
      if (tool === 'scale' && R.centre) {
        o.points.push(R.centre);
        if (R.hover) o.lines.push([R.centre[0], R.centre[1], R.hover[0], R.hover[1]]);
        if (R.ref) {
          o.points.push(R.ref);
          const k = scaleFactor();
          if (k !== null && Math.abs(k - 1) > 1e-6 && k > 0) {
            const f = scaling(R.centre, k);
            for (const e of selected()) ghost(o, e.box, f.pt);
            if (R.hover) o.hud = { p: R.hover, text: '×' + Math.round(k * 1000) / 1000 + (R.copy ? '  ' + t('model.move.copy') : '') };   // i18n-ignore: unit mark
          }
        }
        return;
      }
      if (tool === 'mirror' && R.p1 && R.hover && Math.hypot(R.hover[0] - R.p1[0], R.hover[1] - R.p1[1]) > 1) {
        const f = reflection(R.p1, R.hover);
        o.points.push(R.p1);
        const dx = R.hover[0] - R.p1[0], dy = R.hover[1] - R.p1[1], L2 = Math.hypot(dx, dy), ext = 6000;
        o.lines.push([R.p1[0] - dx / L2 * ext, R.p1[1] - dy / L2 * ext, R.hover[0] + dx / L2 * ext, R.hover[1] + dy / L2 * ext]);
        for (const e of selected()) ghost(o, e.box, f.pt);
        o.hud = { p: R.hover, text: t(R.mcopy ? 'model.mirror.hud.copy' : 'model.mirror.hud.move') };
        return;
      }
      if (tool === 'array') {
        const sel = selected();
        if (!sel.length) return;
        let copies = null;
        if (R.amode === 'radial') { if (R.hover && Number(R.acount) >= 2 && Number(R.afill)) copies = radialCopies(R.hover, Math.min(500, Math.floor(Number(R.acount))), Number(R.afill)); if (copies) o.points.push(R.hover); }
        else {
          const v = R.base && R.hover ? [R.hover[0] - R.base[0], R.hover[1] - R.base[1]] : (R.aspac ? typedSpacing(R.aspac) : null);
          if (R.base) { o.points.push(R.base); if (R.hover) o.lines.push([R.base[0], R.base[1], R.hover[0], R.hover[1]]); }
          if (v && Number(R.acount) >= 2) copies = (R.afit ? linearFit : linearCopies)(v, Math.min(500, Math.floor(Number(R.acount))));
        }
        if (copies) for (const f of copies.slice(0, 60)) for (const e of sel) ghost(o, e.box, f.pt);
        return;
      }
      if (tool !== 'move' || !R.base || !R.hover) return;
      const d = [R.hover[0] - R.base[0], R.hover[1] - R.base[1]];
      o.points.push(R.base);
      o.lines.push([R.base[0], R.base[1], R.hover[0], R.hover[1]]);
      for (const x of gridSel()) o.dashed.push([x.a[0] + d[0], x.a[1] + d[1], x.b[0] + d[0], x.b[1] + d[1]]);
      for (const e of selected()) { const b = e.box; o.dashed.push([b.minX + d[0], b.minY + d[1], b.maxX + d[0], b.minY + d[1]], [b.maxX + d[0], b.minY + d[1], b.maxX + d[0], b.maxY + d[1]], [b.maxX + d[0], b.maxY + d[1], b.minX + d[0], b.maxY + d[1]], [b.minX + d[0], b.maxY + d[1], b.minX + d[0], b.minY + d[1]]); }
      o.hud = { p: R.hover, text: L(Math.hypot(d[0], d[1])) + (R.copy ? '  ' + t('model.move.copy') : '') };
    }),
    refresh() { R.pins = null; bindRows(); },
    picked() { R.pins = null; },
  });
  bindRows();
  // for tests and for the commands when Draw is off: the same actions without the pointer
  window.bimcraftModify = { pinState, state: R, in3d, sync3d, refresh3d, selected, moveBy, align, distribute, turn, scaleBy, mirrorAbout, applyArray, pinPicked, unpinEverything, run: runCmd, pickedAnyGuids, setCopy: (v) => { R.copy = !!v; bindRows(); } };
  return A;
}
