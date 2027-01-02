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
 *                                          length. Sizes of walls' thickness, doors, windows, columns and items stay. C = Copy. Picked notes,
 *                                          dimensions, tags, drafting and pictures are scaled too (scale-extra.js); Shift+click adds or removes
 *                                          one (a picture is picked this way or with a plain click); Select all = the whole floor plan. Tick boxes:
 *                                          [data-scale-sizes] Scale sizes too, [data-scale-text] Scale text height.
 *   Mirror      [data-mtool="mirror"]      Shift+I. Pick the elements, click two points of the mirror line (Alt+click a wall to use it). Copy
 *                                          is ON; C mirrors the originals instead.
 *   Array       [data-mtool="array"]       A row (count and spacing, or the count over a picked total distance) or round a centre (count and
 *                                          angle to fill): plain copies.
 *   Pin / Unpin / Unpin all                act on what is picked, any element (pin.js); [data-mod-pin], and the Modify menu [data-mod-run].
 * In the 3D view (MW.481, MW.819): after Move's base point Right / Left / Up hold the x / y / z axis (pick3d-axis.js; z moves the height
 * settings, model-raise.js), and resting on a snap point tracks from it (bim-track.js) for every command that picks points there.
 * Each is ONE model change (model-modify.js / model-xform.js: undo, and Studio Live carry it). Test hook: window.bimcraftModify.
 */
import { pageStep } from './plan-turn.js';   // MW.246
import { mountNudge } from './nudge-ui.js';   // MW.651: arrow keys nudge the pick
import { ModelWriter } from './model-write.js';
import { readWalls } from './model-walls.js';
import { mountTagArrange, tagArrange } from './tag-arrange-ui.js';   // MW.1706: tags line up too
import { movables, alignMoves, distributeMoves, moveElements } from './model-modify.js';
import { readLineElements } from './line-elements.js';   // MW.271
import { withShapeCopies } from './wall-shape.js';
import { fmtLen, parseTyped } from './model-units.js';
import { xformElements, arrayElements } from './model-xform.js';
import { snapPoint } from './model-tools.js';   // 0.12.2 FX.718: the 3D pointer snaps too
import { rotation, reflection, scaling, linearCopies, linearFit, radialCopies, angleBetween, snapStep } from './xform.js';
import { setPinned, unpinAll, pinnedGuidsIn } from './pin.js';
import { classifyScale, extraCount, leftWords } from './scale-extra.js';   // MW.612: what Scale takes besides the elements
import { readPictures } from './model-picture.js';
import { hit as pictureHit, corners as pictureCorners } from './picture.js';
import { AXIS_OF_KEY, AXIS_KIND, alongAxis, onAxis, typedAlong, dashes } from './pick3d-axis.js';   // MW.819
import { heightless, elementName } from './model-raise.js';
import { kindWord } from './model-xform.js';
import { makeTracker } from './bim-track.js';

const FARTHEST = 1e9;   // mm (1000 km): how far off an Array's last copy may land. Much further and a coordinate no longer holds a wall's length

export function mountModify(modelUi) {
  const R = { base: null, hover: null, copy: false, side: 'left', to: 'selection', axis: 'h', mode: 'gaps',
    centre: null, ref: null, p1: null, axis: null, hs: 0, pics: new Set(), sizes: false, textH: false, mcopy: true, amode: 'linear', acount: 4, aspac: '', afill: 360, afit: false, rangle: '' };
  let A = null;
  const t = (...a) => A.t(...a);
  const L = (mm) => fmtLen(mm, A.S.units);
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  let overlayFn = null;   // the plan's overlay(o), also what the 3D view draws on its pick plane (MW.481)
  const hintNow = () => {
    refresh3d();
    const sel = selected().length + gridSel().length, tool = A.S.tool;
    if (tool === 'rotate') { hint(!selected().length ? 'model.hint.rotate' : !R.centre ? 'model.hint.rotate1' : !R.ref ? 'model.hint.rotate2' : 'model.hint.rotate3'); return; }
    if (tool === 'scale') { hint(!R.centre && !hasScalePick() ? 'model.hint.scale' : !R.centre ? 'model.hint.scale1' : !R.ref ? 'model.hint.scale2' : 'model.hint.scale3'); return; }
    if (tool === 'mirror') { hint(!selected().length ? 'model.hint.mirror' : !R.p1 ? 'model.hint.mirror1' : 'model.hint.mirror2'); return; }
    if (tool === 'array') { hint(!selected().length ? 'model.hint.array' : R.amode === 'radial' ? 'model.hint.arrayr' : !R.base ? 'model.hint.array1' : 'model.hint.array2'); return; }
    if (tool === 'move' && sel && R.base && R.on3d) { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t('model.hint.move2') + ' ' + t('model.hint.move2axis'); return; }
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
      if (hit === undefined || base.some((b) => b.guid === e.guid)) continue;   // FX.1082: a run is in movables now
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
  /** d = [dx, dy] on the plan, or [0, 0, dz] up and down (MW.819). */
  function moveBy(d) {
    const sel = selected(), gs = gridSel(), dz = d[2] || 0;
    if (!sel.length && !gs.length) { A.host.status(t('model.move.pick'), true); return false; }
    if (!(Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(dz) > 0)) { A.host.status(t('model.move.zero'), true); return false; }
    if (dz) return raiseBy(sel, gs, dz);
    if (gs.length && !sel.length) { window.bimcraftGrids.moveAxes(d, R.copy); dropBase(); hintNow(); return true; }
    const ok = run(sel.map((e) => ({ guid: e.guid, dx: d[0], dy: d[1] })), R.copy, R.copy ? 'model.verb.copied' : 'model.verb.moved');
    dropBase(); hintNow();
    return ok;
  }
  const dropBase = () => { R.base = null; R.axis = null; R.hs = 0; };
  /** MW.819: up or down. What has no height setting stays where it is and the status line names it. */
  function raiseBy(sel, gs, dz) {
    const ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), stay = heightless(w, sel);
    const names = [...stay.map((e) => elementName(w, e.guid) || kindWord(e.kind)), ...gs.map((g) => t('model.move.gridname', { tag: g.tag || '' }).trim())];
    const list = names.length > 3 ? t('model.nudge.more', { names: names.slice(0, 3).join(', '), n: names.length - 3 }) : names.join(', ');
    const go = sel.filter((e) => !stay.includes(e));
    if (!go.length) { A.host.status(t('model.move.noheight', { names: list }), true); return false; }
    const ok = run(go.map((e) => ({ guid: e.guid, dx: 0, dy: 0, dz })), R.copy, R.copy ? 'model.verb.copied' : 'model.verb.moved');
    dropBase(); hintNow();
    if (ok && names.length) A.host.status(t('model.move.left', { names: list }), true);
    return ok;
  }
  function align(point = null) {
    const sel = alignable();
    const TG = tagArrange();
    if (TG?.picked().length) return TG.align({ side: R.side, to: R.to, point }, sel);
    if (sel.length < (R.to === 'point' ? 1 : 2)) { A.host.status(t('model.move.pick2'), true); return false; }
    const m = alignMoves(sel, { side: R.side, to: R.to, point });
    if (!m.size) { A.host.status(t('model.move.aligned')); return true; }
    return run([...m].map(([guid, [dx, dy]]) => ({ guid, dx, dy, el: sel.find((e) => e.guid === guid)?.el })), false, 'model.verb.aligned');
  }
  function distribute() {
    const sel = selected();
    const TG = tagArrange();
    if (TG?.picked().length) return TG.distribute({ axis: R.axis, mode: R.mode }, sel);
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
  /** Is the pick everything the 3D view shows (Select all)? Then Scale takes the whole floor plan. */
  function wholePicked() {
    const v = A.host.viewer(), sel = v?.selection;
    if (!sel || sel.size < 2 || typeof v.shownKeys !== 'function') return false;
    for (const k of v.shownKeys()) if (!sel.has(k)) return false;
    return true;
  }
  /** MW.612: what Scale works on: { els (elements), extra (notes, drafting, tags, pictures, lines, grids; what stays, by name) }. */
  function scalePick() {
    const ed = A?.ed();
    if (!ed) return { els: [], extra: null, n: 0 };
    const all = selected(), els = all.filter((e) => e.kind !== 'picture' && !(R.copy && (e.kind === 'tree' || e.kind === 'equipment')));
    const w = new ModelWriter(ed.W, ed.api, ed.mid), kb = A.kb();
    const ids = [...(A.host.viewer()?.selection || [])].map((k) => k - kb).filter((id) => id > 0);
    const extra = classifyScale(w, { ids, level: A.S.level, whole: wholePicked(), pictures: [...R.pics, ...all.filter((e) => e.kind === 'picture').map((e) => e.guid)], elements: els, copy: R.copy });
    if (R.copy && all.some((e) => e.kind === 'tree')) extra.left.push(t('model.scale.left.treecopy'));
    if (R.copy && all.some((e) => e.kind === 'equipment')) extra.left.push(t('model.scale.left.eqcopy'));
    for (const g of gridSel()) if (!R.copy && g.tag && !extra.grids.includes(g.tag)) { extra.grids.push(g.tag); extra.gridStorey ||= w.guidOf(A.S.level); }
    return { els, extra, n: els.length + extraCount(extra) };
  }
  const hasScalePick = () => selected().length > 0 || R.pics.size > 0 || gridSel().length > 0 || scalePick().n > 0;
  /** A picture on this level under the plan point (the one drawn last wins). */
  function pictureAt(p) {
    const ed = A.ed();
    if (!ed || !p) return null;
    const list = readPictures(new ModelWriter(ed.W, ed.api, ed.mid)).filter((x) => x.storey === A.S.level && !x.hidden && x.plane !== 'vertical' && pictureHit(x, p));
    return list.length ? list[list.length - 1] : null;
  }
  /** A click of the Scale tool that picks: an element, a note or a drafting item under the pointer, else a picture. Shift / Ctrl adds or removes. */
  function scalePickClick(p, e) {
    const k = e && e.clientX !== undefined ? A.pv().hit(e.clientX, e.clientY) : null, add = !!(e?.shiftKey || e?.ctrlKey || e?.metaKey);
    const cur = new Set(A.host.viewer()?.selection || []);
    if (k !== null && k !== undefined) {
      if (!add) { cur.clear(); R.pics.clear(); cur.add(k); } else if (cur.has(k)) cur.delete(k); else cur.add(k);
    } else {
      const pic = pictureAt(p);
      if (!pic) { A.host.status(t('model.scale.pick'), true); return; }
      if (!add) { cur.clear(); R.pics.clear(); R.pics.add(pic.guid); } else if (R.pics.has(pic.guid)) R.pics.delete(pic.guid); else R.pics.add(pic.guid);
      A.host.status(t(R.pics.has(pic.guid) ? 'model.scale.picadded' : 'model.scale.picremoved', { name: pic.name }));
    }
    A.host.select([...cur]); hintNow(); A.drawOverlay();
  }
  /** MW.612: Scale the picked elements by k about the base point. Walls (with their doors and windows), floors, columns, beams and the rest go to their scaled places; the sizes of sections stay. */
  function scaleBy(k) {
    const { els, extra, n } = scalePick();
    if (!n) { A.host.status(extra?.left.length ? t('model.scale.left', { what: leftWords(extra.left) }) : t('model.scale.pick'), true); return false; }
    if (!R.centre) { A.host.status(t('model.scale.base'), true); return false; }
    let f;
    try { f = scaling(R.centre, k); } catch (e) { A.host.status(t(e.key || 'model.scale.err.factor'), true); return false; }
    const guids = els.map((e) => e.guid), report = {};
    try {
      const o = xformElements(guids, f, { copy: R.copy, extra, sizes: R.sizes, textHeight: R.textH, report });
      A.commit(R.copy ? withShapeCopies(o, guids.map((guid) => ({ guid }))) : o, { label: label(n), verb: t(R.copy ? 'model.verb.copied' : 'model.verb.scaled') });
    } catch (e) { A.host.status(t(e.key || 'model.scale.err.factor', e.fill), true); return false; }
    R.centre = null; R.ref = null; R.pics.clear(); hintNow();
    const said = [];
    if (report.left?.length) said.push(t('model.scale.left', { what: leftWords([...extra.left, ...report.left]) }));
    else if (extra.left.length) said.push(t('model.scale.left', { what: leftWords(extra.left) }));
    if (report.capped) said.push(t('model.scale.capped', { n: report.capped }));
    if (report.kept) said.push(t('model.scale.kept', { n: report.kept }));
    if (report.spacing) said.push(t('model.scale.spacing'));
    if (said.length) A.host.status(said.join(' '));
    return true;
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
    if (!R.centre) { A.host.status(t(hasScalePick() ? 'model.scale.base' : 'model.scale.pick'), true); return false; }
    if (R.ref) {
      const v = parseTyped(String(text ?? ''), A.S.units, { math: true }), d0 = Math.hypot(R.ref[0] - R.centre[0], R.ref[1] - R.centre[1]);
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
    const n = Number(R.acount);
    if (!Number.isInteger(n)) { A.host.status(t('model.array.err.whole'), true); return null; }
    if (!(n >= 2) || n > 500) { A.host.status(t('model.array.err.count'), true); return null; }
    if (R.amode === 'radial') {
      if (!at) { A.host.status(t('model.array.centre'), true); return null; }
      const fill = Number(R.afill);
      if (!Number.isFinite(fill) || Math.abs(fill) < 1e-9) { A.host.status(t('model.array.err.fill'), true); return null; }
      return radialCopies(at, n, fill);
    }
    if (!at || !(Math.abs(at[0]) + Math.abs(at[1]) > 0)) { A.host.status(t('model.array.err.spacing'), true); return null; }
    if (!(Math.hypot(at[0], at[1]) * (R.afit ? 1 : n - 1) <= FARTHEST)) { A.host.status(t('model.array.err.large'), true); return null; }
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
    const v = parseTyped(text, A.S.units, { math: true });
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
    if (name === 'replace') return window.bimcraftReplace?.open() ?? false;   // FX.1326: Replace… (replace-ui.js)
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
  /** MW.819: the tracked points (small crosses), the dashed lines the pointer is lined up on and the distance along one. */
  function guides3d() {
    const out = { dashed: [], label: '' };
    if (!TK.on || !TOOLS3D.includes(A.S.tool)) return out;
    for (const a of TK.acquired) out.dashed.push([a[0] - 100, a[1], a[0] + 100, a[1]], [a[0], a[1] - 100, a[0], a[1] + 100]);
    const h = TK.hit;
    if (!h) return out;
    for (const r of h.rays) {
      const d = Math.hypot(h.p[0] - r.from[0], h.p[1] - r.from[1]) + 1000;
      out.dashed.push(...dashes(r.from, [r.from[0] + Math.cos(r.ang) * d, r.from[1] + Math.sin(r.ang) * d]));
    }
    if (h.kind === 'one') { let deg = Math.round(h.ang * 180 / Math.PI) % 360; if (deg < 0) deg += 360; out.label = t('model.otrack.hud', { d: L(h.d), a: deg }); }
    return out;
  }
  /** MW.819: the held axis in the drawing tools' colour, and for up / down the picked elements' outlines at the new height. */
  function axis3d() {
    if (!R.axis || !R.base || A.S.tool !== 'move') return {};
    const z = baseZ(), base = [R.base[0], R.base[1], z], reach = Math.max(Math.abs(R.hs) + 1000, 3000);
    const css = getComputedStyle(A.root).getPropertyValue({ x: '--layer-red', y: '--layer-green', z: '--layer-blue' }[R.axis]).trim();
    const color = css || { x: '#c1121f', y: '#2a7f3f', z: '#1f5fbf' }[R.axis];
    const lines3 = [];
    if (R.axis === 'z' && R.hs) for (const e of selected()) { const b = e.box, c = [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]]; for (let i = 0; i < 4; i++) lines3.push([...c[i], z + R.hs, ...c[(i + 1) % 4], z + R.hs]); }
    if (R.hs) lines3.push([...base, ...onAxis(base, R.axis, R.hs)]);
    return { axis: { seg: [...onAxis(base, R.axis, -reach), ...onAxis(base, R.axis, reach)], color }, lines3 };
  }
  /** Draw what the command shows on the plan (its points, lines, the turned or mirrored outlines, the snap marker) on the pick plane of the 3D view. */
  function refresh3d() {
    if (!R.on3d || typeof A.host.overlay3d !== 'function' || !overlayFn) return;
    const o = { lines: [], dashed: [], points: [] };
    try { overlayFn(o); } catch (e) { return; }
    const marks = o.points.map((q) => [q[0], q[1], 60]);
    if (o.snap) marks.push([o.snap.p[0], o.snap.p[1], 130]);
    const extra = guides3d(o);
    A.host.overlay3d(baseZ(), { lines: o.lines, dashed: [...o.dashed, ...extra.dashed], marks, ...axis3d() });
    const name = o.snap && o.snap.kind !== 'track' ? t('snap.kind.' + o.snap.kind) : '';
    const held = R.axis && R.base && A.S.tool === 'move' ? t('m3d.tip.locked_on', { tip: t('m3d.tip.axis_' + R.axis) }) : '';
    showTag([held, name, extra.label, held && R.axis === 'z' ? L(R.hs) : o.hud?.text].filter(Boolean).join('  '), last3d);   // up / down: the height, not the plan length (0)
  }
  // MW.819: object snap tracking in the 3D view (bim-track.js, as on the plan): rest on a snap point, then line up with it along x or y. Off when
  // Tracking was switched off (the model bar's button)
  const trackOn = () => { try { return localStorage.getItem('bimcraft.otrack') !== '0'; } catch { return true; } };
  const TK = makeTracker({ on: true, redraw: () => refresh3d() });
  const snapTracked = (p, e) => { TK.set(trackOn()); return TK.snap(p, snap3dRes(p), { from: R.base || R.centre || R.p1, tol: 250, shift: !!e?.shiftKey }); };
  const baseZ = () => A.level()?.elevation ?? 0;
  /** MW.819: the point of the held axis the pointer means: { p: [x, y], s (signed mm from the base), snap } or { err }. p0 = the plane point, may be null. */
  function axisPick(p0, e) {
    const axis = R.axis, base = [R.base[0], R.base[1], baseZ()];
    const res = p0 && axis !== 'z' ? snapTracked(p0, e) : null;
    let s = null, hit = null;
    if (res && res.kind !== 'free') { s = res.p[axis === 'x' ? 0 : 1] - base[axis === 'x' ? 0 : 1]; hit = res; }
    else { const v = A.host.view3d?.(); if (v && e && e.clientX !== undefined) s = alongAxis(v.ray(e), base, axis); }
    if (s === null) return { err: true };
    s = Math.round(s);
    const q = onAxis(base, axis, s);
    return { p: [q[0], q[1]], s, snap: hit };
  }
  /** A plan point while an axis is held: kept on that line through the base point. */
  const onHeld = (q) => (!R.axis || !R.base || R.axis === 'z' ? q : R.axis === 'x' ? [q[0], R.base[1]] : [R.base[0], q[1]]);
  function sayAxis(s) { A.host.status(t('m3d.tip.locked_on', { tip: t('m3d.tip.axis_' + R.axis) }) + '  ' + L(s) + (R.copy ? '  ' + t('model.move.copy') : '')); }
  /** An arrow key with Move's base point set: hold that axis, or let go when it is held already. */
  function holdAxis(axis) {
    R.axis = R.axis === axis ? null : axis; R.hs = 0;
    if (R.axis) { R.hover = [R.base[0], R.base[1]]; R.snapRes = null; if (lastMove) { const q = axisPick(null, lastMove); if (!q.err) { R.hover = q.p; R.hs = q.s; } } }
    A.host.status(t(R.axis ? 'model.move.axis.' + R.axis : 'model.move.axis.off'));
    refresh3d(); A.drawOverlay();
  }
  let lastMove = null;   // the last pointer move over the 3D view (a key press needs the pointer's ray)
  window.addEventListener('keydown', (e) => {
    const axis = AXIS_OF_KEY[e.key], digit = !!R.axis && /^[0-9.\-]$/.test(e.key);
    if ((!axis && !digit) || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (axis && e.shiftKey) || e.isComposing) return;
    if (!A.S.on || A.S.tool !== 'move' || !R.base || !R.on3d || document.querySelector('dialog[open]')) return;
    const typed = A.root.querySelector('[data-model-typed]');
    if (e.target === typed ? digit || typed.value !== '' : e.target.closest?.('input, textarea, select, [contenteditable="true"], [role="menu"], [role="menubar"], [role="tablist"], [role="listbox"], [role="slider"], [data-help-panel]')) return;   // i18n-ignore: CSS selectors
    if (digit && !typed) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // with an axis held a number goes to the distance box in every layout (the panel layouts do not send it there themselves)
    if (digit) { typed.focus(); typed.value += e.key; return; }
    holdAxis(axis);
  }, true);

  /** MW.481: the one point pick of the 3D view for Move, Rotate, Mirror and Array: the pointer on the level plane, its snap (marker and name), Shift+click picks an element. */
  const in3d = {
    move(p0, e) {
      last3d = e || last3d;
      if (e && e.type !== 'pointerleave') lastMove = e;
      if (A.S.tool === 'move' && R.axis && R.base && e?.type !== 'pointerleave') {   // MW.819: the held axis
        const q = axisPick(p0, e);
        if (q.err) { A.host.status(t('model.move.axis.end'), true); return; }
        R.hover = q.p; R.hs = q.s; R.snapRes = q.snap ? { ...q.snap, p: q.p } : null; R.shift = !!e?.shiftKey;
        sayAxis(q.s); refresh3d();
        return;
      }
      if (!p0) { showTag('', null); return; }
      const r = snapTracked(p0, e), p = r.p;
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
      if (tool === 'move' && R.axis && R.base && !(e.shiftKey || e.ctrlKey || e.metaKey)) { clickAxis(p, e); return; }
      if (!p || !(tool === 'scale' ? hasScalePick() : selected().length) || e.shiftKey || e.ctrlKey || e.metaKey) { pick3d(e); hintNow(); return; }
      const p1 = snapTracked(p, e).p, q = [Math.round(p1[0]), Math.round(p1[1])];
      R.shift = !!e.shiftKey; R.hover = q;
      step(tool, q);
    },
    /** a click that misses the plane: the view runs level with the floor */
    refuse(why, e) { last3d = e || last3d; if (A.S.tool === 'move' && R.axis && R.base) { clickAxis(null, e); return; } if (selected().length && A.S.tool !== 'move') A.host.status(t('model.pick3d.err.' + (why === 'behind' ? 'behind' : 'level')), true); },
  };
  /** The second point on the held axis (a view level with the floor gives no plane point but does give a height). */
  function clickAxis(p0, e) {
    const q = axisPick(p0, e);
    if (q.err) { A.host.status(t('model.move.axis.end'), true); return; }
    moveBy(R.axis === 'z' ? [0, 0, q.s] : [q.p[0] - R.base[0], q.p[1] - R.base[1]]);
  }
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
    for (const [sel, key] of [['[data-scale-sizes]', 'sizes'], ['[data-scale-text]', 'textH']]) {
      const c = q(sel); if (c && !c.dataset.bound) { c.dataset.bound = '1'; c.checked = R[key]; c.addEventListener('change', () => { R[key] = c.checked; if (key === 'sizes' && R[key]) A.host.status(t('model.scale.sizes.on')); }); }
    }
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
    if (String(R.aspac ?? '').trim()) { A.host.status(t('model.err.typed'), true); return false; }   // typed but not read: said as for one typed at the pointer (`typed` below)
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
      if (R.axis === 'z') { A.host.status(t('model.move.plan.z'), true); return; }
      const p = onHeld(q);
      moveBy([p[0] - R.base[0], p[1] - R.base[1]]);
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
  mountTagArrange(modelUi);   // MW.1706: before the tools that draw tags, so a press on a picked tag is heard here first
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
      const minus = R.axis && R.base && /^\s*-/.test(text);
      const v = parseTyped(minus ? String(text).replace(/^\s*-/, '') : text, A.S.units, { math: true });
      if (!v) { A.host.status(t('model.err.typed'), true); return false; }
      if (R.axis && R.base && v.kind === 'len') {   // MW.819: a distance along the held axis
        const s = typedAlong(minus ? -v.len : v.len, R.axis === 'z' ? 0 : R.hs, R.axis);
        return moveBy(R.axis === 'x' ? [s, 0] : R.axis === 'y' ? [0, s] : [0, 0, s]);
      }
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
      if (tool === 'move' && R.axis && R.base && R.hover) { R.hover = onHeld(R.hover); R.hs = R.axis === 'z' ? 0 : R.axis === 'x' ? R.hover[0] - R.base[0] : R.hover[1] - R.base[1]; }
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
      } else if (tool === 'scale') {
        if (!R.centre && (e?.shiftKey || e?.ctrlKey || e?.metaKey || !hasScalePick())) { scalePickClick(p, e); return; }
        R.shift = !!e?.shiftKey; step(tool, snap(p, e));
      } else if (tool === 'rotate') {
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
      if (R.axis) { holdAxis(R.axis); return true; }   // MW.819: Esc lets the axis go first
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
      if (A.S.tool === 'move' && e.key === 'Enter' && R.base && R.hover) return moveBy(R.axis === 'z' ? [0, 0, R.hs] : [R.hover[0] - R.base[0], R.hover[1] - R.base[1]]) || true;
      return false;
    },
    toolChanged(name) {
      // Copy belongs to the command it was switched on in: the next Move, Rotate or Scale starts without it (COPY turns it on again), and the status line no longer says it is on
      if (R.copy) { R.copy = false; A.host.status(''); }
      R.base = null; R.hover = null; R.centre = null; R.ref = null; R.p1 = null; R.axis = null; R.hs = 0; TK.clear(); if (name !== 'scale') R.pics.clear(); sync3d(name);
      if (TOOLS.includes(name)) { bindRows(); hintNow(); }
    },
    overlay: (overlayFn = function (o) {
      const tool = A.S.tool;
      drawPins(o);
      // MW.612: a picture picked for Scale is outlined (a picture has no selection mark of its own outside its tool)
      const picked = tool === 'scale' && R.pics.size && A.ed() ? readPictures(new ModelWriter(A.ed().W, A.ed().api, A.ed().mid)).filter((x) => R.pics.has(x.guid)).map((x) => pictureCorners(x)) : [];
      for (const c of picked) for (let i = 0; i < 4; i++) o.lines.push([c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1]]);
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
            for (const c of picked) for (let i = 0; i < 4; i++) { const a = f.pt(c[i]), b = f.pt(c[(i + 1) % 4]); o.dashed.push([a[0], a[1], b[0], b[1]]); }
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
  mountNudge(A, { selected, gridSel });   // MW.651: arrow keys nudge the pick (nudge-ui.js)
  // for tests and for the commands when Draw is off: the same actions without the pointer
  window.bimcraftModify = { pinState, state: R, in3d, sync3d, refresh3d, selected, moveBy, align, distribute, turn, scaleBy, mirrorAbout, applyArray, pinPicked, unpinEverything, run: runCmd, pickedAnyGuids, setCopy: (v) => { R.copy = !!v; bindRows(); } };
  return A;
}
