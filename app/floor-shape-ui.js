/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-shape-ui.js — "Shape the slab" on a floor or flat roof drawn by outline (MW.1655), mounted by model-floors-ui.js: the
 * Properties part (underside, least thickness, add a point or a line, corner and point heights, copy and paste of the points), the plan
 * marks, and the grips of the shape points: drag to move, click for a box to type the height, Delete removes. One undo step per edit.
 * The geometry is floor-shape.js. Test hook: window.bimcraftShape.
 */
import { changeDrawnFloor } from './model-floors.js';
import { SHAPE_DEFAULTS, checkShape, cannotShape, solidOf, LEAST_MIN } from './floor-shape.js';
import { MAX_POINTS, MAX_LINES, onFloor } from './floor-falls.js';
import { copyFloor, pasteOnFloor, copied } from './slab-points.js';
import { isMetric } from './display-units.js';
import { parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';
import { shapeWords } from './shape-words.js';

const NEXT_DEFAULT = -40;

export function mountFloorShape(modelUi, R, { W, L, hint }) {
  shapeWords();
  let A = null, box = null;
  const G = { sel: null, grab: null, to: null };   // sel: { guid, i }
  const t = (...a) => A.t(...a);
  const say = (s, bad) => A.host.status(s, bad);
  const floorOf = (guid) => R.floors.find((f) => f.guid === guid);
  R.shapeNext ||= {};
  const nextH = (guid) => R.shapeNext[guid] ?? NEXT_DEFAULT;
  const numbered = (ref) => t(ref[0] === 'p' ? 'heights.point.n' : 'heights.corner.n', { n: Number(ref.slice(1)) + 1 });
  /** Why a shape does not hold, in words. */
  function why(err) {
    const what = err.what === 'edge' ? t('heights.edge') : err.what === 'line' ? t('heights.line.n', { n: err.n }) : numbered((err.what === 'point' ? 'p' : 'c') + (err.n - 1));
    return err.key === 'shape.err.thin' ? t('shape.err.thin.at', { what, have: L(Math.round(err.have)) }) : t(err.key, { what });
  }
  /** Check the shape against its floor and write it: one undo step. false (with the reason said) when it does not hold. */
  function commit(guid, shape, after) {
    const f = floorOf(guid);
    if (!f) return false;
    let next = null;
    if (shape) {
      const r = checkShape(shape, f);
      if (r.err) { say(why(r.err), true); return false; }
      next = { ...r.clean, rings: [f.points, f.openings.map((o) => o.points)] };
    }
    A.commit(changeDrawnFloor(guid, { shape: next }), { label: t('shape.title'), verb: t('model.verb.changed') });
    A.S.reselect = () => { const now = floorOf(guid); return now ? [A.kb() + now.id] : null; };
    if (after) setTimeout(() => say(after), 300);
    return true;
  }
  const base = (f) => ({ ...SHAPE_DEFAULTS, ...(f.shape || {}) });

  // ------------------------------------------------------------------------------------------------------------ clicks in the plan
  function begin(guid, kind) {
    A.setTool('drawfloor');
    R.shapeFor = { guid, kind, from: null };
    hint();
  }
  const done = () => { R.shapeFor = null; A.setTool('select'); };
  const refAt = (f, s, q) => {
    let best = null;
    const tryRef = (ref, p) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 350 && (!best || d < best.d)) best = { ref, d }; };
    s.points.forEach((x, i) => tryRef('p' + i, x.p));
    f.points.forEach((c, i) => tryRef('c' + i, c));
    return best?.ref || null;
  };
  function click(q) {
    const m = R.shapeFor, f = floorOf(m.guid);
    if (!f || f.storey !== A.S.level) { R.shapeFor = null; hint(); return; }
    const s = base(f);
    if (m.kind === 'point') {
      if (s.points.length >= MAX_POINTS) { say(t('model.err.heights.many', { what: t('heights.points') }), true); return; }
      commit(f.guid, { ...s, points: [...s.points, { p: q, h: nextH(f.guid) }] });
      return;   // the tool stays on: more points can be clicked; Esc leaves
    }
    if (m.kind === 'line') {
      const ref = refAt(f, s, q);
      if (!ref) { say(t('heights.noref'), true); return; }
      if (!m.from) { m.from = ref; hint(); return; }
      if (ref === m.from) return;
      if (s.lines.length >= MAX_LINES) { say(t('model.err.heights.many', { what: t('heights.line.n', { n: '' }) }), true); return; }
      if (commit(f.guid, { ...s, lines: [...s.lines, { a: m.from, b: ref }] })) done();
      else { m.from = null; hint(); }
      return;
    }
    // paste, the base point picked
    const set = copied();
    if (!set) { say(t('shape.err.nothing'), true); done(); return; }
    const r = pasteOnFloor(set, f, q);
    if (r.err) { say(t(r.err), true); return; }
    const guid = f.guid;
    done();
    commit(guid, r.shape, [t('shape.pasted', { n: r.pasted }), r.left ? t('shape.paste.left', { n: r.left }) : '', set.from === 'ground' ? t('shape.paste.zero') : ''].filter(Boolean).join(' '));
  }

  // ------------------------------------------------------------------------------------------------------------ grips
  /** The picked shaped floor on this plan. */
  function cur() {
    if (!A || A.S.tool !== 'select' || A.S.kind === 'rcp') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    return R.floors.find((f) => f.shape && f.storey === A.S.level && A.kb() + f.id === keys[0]) || null;
  }
  const hitAt = (f, p, e) => {
    const tol = A.pv().pxToMm(e && e.pointerType === 'touch' ? 24 : 9);
    return f.shape.points.findIndex((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) <= tol);
  };
  function closeBox() { const b = box; box = null; b?.remove(); }
  /** A small box at the grip to type the point's height. */
  function openBox(f, i, e) {
    closeBox();
    const inp = el('input', { type: 'text', className: 'bc-input bc-num', 'data-shape-box': '', size: 8, value: L(f.shape.points[i].h), 'aria-label': t('shape.box') });
    Object.assign(inp.style, { position: 'fixed', left: (e?.clientX ?? 100) + 14 + 'px', top: (e?.clientY ?? 100) - 14 + 'px', width: '7em', zIndex: 1000 });
    const guid = f.guid;
    inp.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') closeBox();
      else if (ev.key === 'Enter') {
        ev.preventDefault();
        const mm = parseLen(inp.value, A.units()), now = floorOf(guid);
        if (!Number.isFinite(mm)) { say(lenWhy(t), true); return; }
        closeBox();
        if (now?.shape) commit(guid, { ...now.shape, points: now.shape.points.map((q, k) => (k === i ? { ...q, h: mm } : q)) });
      } else if (ev.key === 'Delete' && !inp.value) { closeBox(); removePoint(guid, i); }
    });
    inp.addEventListener('blur', () => { if (box === inp) closeBox(); });
    box = inp;
    A.root.append(inp);
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }
  function removePoint(guid, i) {
    const f = floorOf(guid);
    if (!f?.shape?.points[i]) return;
    const ren = (r) => (r[0] === 'p' ? (Number(r.slice(1)) === i ? null : 'p' + (Number(r.slice(1)) > i ? Number(r.slice(1)) - 1 : Number(r.slice(1)))) : r);
    G.sel = null; closeBox();
    commit(guid, { ...f.shape, points: f.shape.points.filter((_, k) => k !== i), lines: f.shape.lines.map((l) => ({ a: ren(l.a), b: ren(l.b) })).filter((l) => l.a && l.b) });
  }
  window.addEventListener('keydown', (e) => {
    if (!A || !A.S.on || e.isComposing || !G.sel || (e.key !== 'Delete' && e.key !== 'Backspace') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog') || document.querySelector('dialog[open]')) return;   // i18n-ignore: CSS selectors
    const f = cur();
    if (!f || f.guid !== G.sel.guid) return;
    e.preventDefault(); e.stopImmediatePropagation();
    removePoint(f.guid, G.sel.i);
  }, true);

  // ------------------------------------------------------------------------------------------------------------ Properties
  function props(f, kit) {
    const s = f.shape ? base(f) : null;
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('shape.title'))), el('dd', { className: 'bc-mp-wide', 'data-mp-shape': '' }, s ? '' : t('shape.none')));
    const no = cannotShape(f);
    if (no) { kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-shapeno': '' }, t(no))); return; }
    const paste = () => kit.button(t('shape.paste'), 'data-mp-shapepaste', () => { if (!copied()) { say(t('shape.err.nothing'), true); return; } begin(f.guid, 'paste'); });
    if (!s) {
      kit.field('', el('span', {}, kit.button(t('shape.start'), 'data-mp-shapeon', () => commit(f.guid, { ...SHAPE_DEFAULTS, corners: f.points.map(() => null) })), ' ', paste()));
      return;
    }
    const put = (ch) => commit(f.guid, { ...s, ...ch });
    kit.field(t('shape.under'), kit.select([['follow', t('shape.under.follow')], ['flat', t('shape.under.flat')]], s.under, 'data-mp-shapeunder', (v) => { if (!put({ under: v })) A.renderProps?.(); }));
    if (s.under === 'flat') kit.field(t('falls.least'), kit.lenInput(s.least, 'data-mp-shapeleast', (mm) => { if (mm >= LEAST_MIN) put({ least: mm }); else say(t('shape.err.least'), true); }, { min: 1 }));
    kit.field(t('heights.next'), kit.lenInput(nextH(f.guid), 'data-mp-shapenext', (mm) => { R.shapeNext[f.guid] = mm; }, { any: true }));
    kit.field(t('falls.add'), el('span', {},
      kit.button(t('heights.add.point'), 'data-mp-shapeadd', () => begin(f.guid, 'point')), ' ',
      kit.button(t('heights.add.line'), 'data-mp-shapeline', () => begin(f.guid, 'line'))));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('heights.corners'))), el('dd', { className: 'bc-mp-wide' }, ''));
    f.points.forEach((c, i) => kit.field(numbered('c' + i), kit.lenInput(s.corners[i] ?? 0, 'data-mp-shapecorner-' + i, (mm) => put({ corners: f.points.map((_, k) => (k === i ? mm : s.corners[k] ?? null)) }), { any: true })));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('heights.points'))), el('dd', { className: 'bc-mp-wide' }, s.points.length ? '' : t('heights.nopoints')));
    s.points.forEach((q, i) => kit.field(numbered('p' + i) + ' (' + L(Math.round(q.p[0] - f.points[0][0])) + ', ' + L(Math.round(q.p[1] - f.points[0][1])) + ')', el('span', {},
      kit.lenInput(q.h, 'data-mp-shapepoint-' + i, (mm) => put({ points: s.points.map((y, k) => (k === i ? { ...y, h: mm } : y)) }), { any: true }), ' ',
      kit.button(t('falls.remove'), 'data-mp-shapedel', () => removePoint(f.guid, i)))));
    s.lines.forEach((l, i) => kit.field(t('heights.line.n', { n: i + 1 }), el('span', {}, t('heights.line.ends', { a: numbered(l.a), b: numbered(l.b) }) + ' ',
      kit.button(t('falls.remove'), 'data-mp-shapelinedel', () => put({ lines: s.lines.filter((_, k) => k !== i) })))));
    const sol = solidOf(f);
    kit.rows.push(el('dt', {}, t('shape.thinnest')), el('dd', { 'data-mp-shapethin': '' }, L(Math.round(sol.thinnest))),
      el('dt', {}, t('shape.volume')), el('dd', { 'data-mp-shapevol': '' }, isMetric(A.units()) ? (sol.volume / 1e9).toFixed(3) + ' m³' : (sol.volume / 28316846.592).toFixed(2) + ' ft³'));   // i18n-ignore: units
    kit.field('', el('span', {},
      kit.button(t('shape.copy'), 'data-mp-shapecopy', () => { const set = copyFloor(floorOf(f.guid)); if (set) say(t('shape.copied', { n: set.points.length })); }), ' ', paste(), ' ',
      kit.button(t('shape.stop'), 'data-mp-shapeoff', () => commit(f.guid, null))));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('shape.note')));
  }

  // ------------------------------------------------------------------------------------------------------------ the plan
  const seg = (out, a, b) => out.push([a[0], a[1], b[0], b[1]]);
  function scene(sc) {
    if (A.S.kind === 'rcp') return;
    for (const f of R.floors) {
      if (!f.shape || f.storey !== A.S.level) continue;
      const lines = [], thin = [], key = A.kb() + f.id;
      const mark = (at, h, dx, dy) => (sc.rooms ||= []).push({ key, label: [(h > 0 ? '+' : '') + L(Math.round(h))], at: [at[0] + dx, at[1] + dy] });
      for (const q of f.shape.points) {
        const [cx, cy] = q.p, r = 50;
        seg(lines, [cx - r, cy - r], [cx + r, cy + r]); seg(lines, [cx - r, cy + r], [cx + r, cy - r]);
        mark(q.p, q.h, 0, 150);
      }
      f.shape.corners.forEach((h, i) => { if (h) mark(f.points[i], h, 0, 150); });
      const at = (r) => (r[0] === 'p' ? f.shape.points[Number(r.slice(1))]?.p : f.points[Number(r.slice(1))]);
      for (const l of f.shape.lines) { const a = at(l.a), b = at(l.b); if (a && b) seg(thin, a, b); }
      sc.symbols.push({ key, lines, thin, roof: true });
    }
  }

  A = modelUi.extend({
    gripAt(p, e) { const f = cur(); return !!f && hitAt(f, p, e) >= 0; },
    down(p, e) {
      const f = cur();
      if (!f) return false;
      const i = hitAt(f, p, e);
      if (i < 0) { G.sel = null; closeBox(); return false; }
      G.grab = { guid: f.guid, i }; G.to = null; G.swallow = false;
      return true;
    },
    drag(p, e) { if (G.grab) { const sn = A.snapFrom(p, e, null); G.to = sn.p; } },
    up(p, e, { moved, cancel }) {
      const g = G.grab;
      G.grab = null;
      if (!g) return;
      const f = floorOf(g.guid);
      if (cancel || !f?.shape) { G.to = null; return; }
      G.swallow = true;
      if (moved <= 4) { G.sel = g; G.to = null; openBox(f, g.i, e); A.drawOverlay(); return; }
      const q = G.to || p;
      G.to = null; G.sel = g;
      commit(g.guid, { ...f.shape, points: f.shape.points.map((x, k) => (k === g.i ? { ...x, p: q } : x)) });
    },
    selectClick() { if (G.swallow) { G.swallow = false; return true; } return false; },
    picked() { const f = cur(); if (!f || G.sel?.guid !== f.guid) { G.sel = null; closeBox(); } },
    toolChanged() { G.grab = null; G.sel = null; closeBox(); },
    scene,
    overlay(o) {
      const f = cur();
      if (!f || !f.shape) return;
      o.grips = [...(o.grips || []), ...f.shape.points.map((q, i) => ({ p: G.grab?.i === i && G.to ? G.to : q.p, kind: G.sel?.i === i ? 'sel' : 'end' }))];
      if (G.grab && G.to) o.points.push(G.to);
    },
  });
  if (typeof window !== 'undefined') window.bimcraftShape = { state: G, floors: () => R.floors };
  return {
    click, props,
    hintKey: () => (R.shapeFor ? (R.shapeFor.kind === 'point' ? 'model.hint.heights.point' : R.shapeFor.kind === 'line' ? (R.shapeFor.from ? 'model.hint.heights.line2' : 'model.hint.heights.line') : 'shape.hint.paste') : null),
  };
}
