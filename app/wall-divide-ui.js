/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-divide-ui.js — Divide on BimCraft's plan (0.14 MW.272): the tool's options row, the cut marks with each piece's length before
 * anything changes, Enter (or Divide) to accept, and Rejoin of all the picked pieces. The maths and the ops are wall-divide.js.
 *   Walls › Divide, or Modify › Divide Element: pick a wall first or click one. Mounted by wall-tools-ui.js.
 * Test hook: window.bimcraftDivide = { state, opts, plan }.
 */
import { dividePlan, coursePlan, crossingOpenings, hostedOn, divideWall, courseWall, rejoinPieces, rejoinOrder, divideLine, pathLength, pointAlong } from './wall-divide.js';
import { wallLength, station } from './walls/cut.js';
import { wallGeom } from './model-arcs.js';
import { fmtLen, parseLen, lenWhyKey } from './model-units.js';
import { isMetric } from './display-units.js';
import { ModelWriter } from './model-write.js';
import { el } from './ui-util.js';

export function mountDivide(modelUi, { free = () => false, wallAt, otherAt = () => null }) {
  let A = null;
  // length and course in mm; null = not typed yet (1200 mm, or 4 ft with feet and inches)
  const O = { mode: 'count', n: 2, panel: null, course: null, remainder: 'end', stack: 'top', gap: 0 };
  const R = { guid: null, hosted: [], at: null, other: null };   // other: a beam, run, railing or other line element picked (no openings, no courses, no gap)
  const t = (k, v) => A.t(k, v);
  const mine = () => A.S.tool === 'wdivide';
  const L = (mm) => fmtLen(mm, A.units());
  const usual = () => (isMetric(A.units()) ? 1200 : 1219.2);
  const wall = () => (R.guid ? A.wallsHere().find((w) => w.guid === R.guid) || null : null);
  const status = (k, v, err = false) => A.host.status(t(k, v), err);
  const lengthSpec = () => ({ mode: O.mode, n: O.n, panel: O.panel ?? usual(), remainder: O.remainder, gap: O.gap, free: free() });
  const courseSpec = () => ({ course: O.course ?? usual(), remainder: O.stack });

  function readHosted() {
    const w = wall(), ed = A.ed();
    try { R.hosted = w && ed ? hostedOn(new ModelWriter(ed.W, ed.api, ed.mid), w) : []; } catch (e) { R.hosted = []; }
  }
  /** What Divide would do to the chosen wall now: { w, pieces… } or { w, error, fill }. */
  function planNow() {
    if (R.other) {
      const e = R.other, w = { kind: e.kind, a: e.a, b: e.b, t: e.t || 0 };
      if (O.mode === 'courses') return { w, error: 'walls.err.div.other' };
      try { return { w, other: true, ...dividePlan(pathLength(e), { ...lengthSpec(), gap: 0 }, []) }; } catch (err) { return { w, error: err.key || 'walls.err.small', fill: err.fill }; }
    }
    const w = wall();
    if (!w) return null;
    try {
      if (O.mode !== 'courses') return { w, ...dividePlan(wallLength(w), lengthSpec(), R.hosted) };
      if (w.shape || w.half) return { w, error: 'walls.err.div.shape' };
      const c = coursePlan(w.height, courseSpec().course, O.stack);
      const cross = crossingOpenings(c.courses, R.hosted);
      return cross.length ? { w, ...c, error: 'walls.err.div.crosses', fill: { names: cross.map((o) => o.name).join(', ') } } : { w, ...c };
    } catch (e) { return { w, error: e.key || 'walls.err.small', fill: e.fill }; }
  }
  function summary(p) {
    if (!p) return t('walls.divide.pick');
    if (p.error) return t(p.error, p.fill);
    if (p.courses) return p.courses.length < 2 ? t('walls.err.div.nothing') : t('walls.divide.courses.sum', { n: p.courses.length, list: p.courses.map((c) => L(c.z1 - c.z0)).join(' + ') });
    if (!p.cuts.length) return t('walls.err.div.nothing');
    return [t('walls.divide.sum', { n: p.pieces.length }), p.moved.length ? t('walls.divide.moved', { n: p.moved.length }) : '', p.merged ? t('walls.divide.merged', { n: p.merged }) : ''].filter(Boolean).join(' · ');
  }
  function accept() {
    const p = planNow();
    if (!p || p.error || (p.courses ? p.courses.length < 2 : !p.cuts.length)) { A.host.status(summary(p), true); return; }
    if (R.other) {
      const e = R.other;
      R.other = null;
      A.commit(divideLine(e, lengthSpec(), A.mergeJournals), { label: t('walls.tool.divide'), verb: t('walls.verb.divided'), select: [] });
      show(); A.drawOverlay();
      return;
    }
    const guid = R.guid, courses = !!p.courses;
    R.guid = null; R.hosted = [];
    A.commit(courses ? courseWall(guid, courseSpec()) : divideWall(guid, lengthSpec()), { label: t('walls.tool.divide'), verb: t('walls.verb.divided'), select: [] });
    show(); A.drawOverlay();
  }
  function chooseOther(e) { R.guid = null; R.hosted = []; R.other = e; show(); A.drawOverlay(); }
  function choose(guid) { R.other = null; R.guid = guid; readHosted(); show(); A.drawOverlay(); }

  // ---- the options row ----
  const field = (label, control, attr) => el('label', { className: 'bc-mb-field', ...(attr ? { [attr]: '' } : {}) }, el('span', {}, label + ' '), control);
  const select = (attr, label, options) => el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': label }, ...options.map(([v, text]) => el('option', { value: v }, text)));
  const input = (attr, label) => el('input', { type: 'text', className: 'bc-input bc-num', size: 7, [attr]: '', 'aria-label': label, autocomplete: 'off' });
  let row = null, ui = null;
  function build(bar) {
    const mode = select('data-divide-mode', t('walls.divide.mode'), [['count', t('walls.divide.mode.count')], ['length', t('walls.divide.mode.length')], ['courses', t('walls.divide.mode.courses')]]);
    const n = input('data-divide-n', t('walls.divide.n')), size = input('data-divide-size', t('walls.divide.length')), gap = input('data-divide-gap', t('walls.split.gap'));
    const rem = select('data-divide-remainder', t('walls.divide.remainder'), [['end', t('walls.divide.rem.end')], ['start', t('walls.divide.rem.start')], ['both', t('walls.divide.rem.both')], ['spread', t('walls.divide.rem.spread')]]);
    const stack = select('data-divide-stack', t('walls.divide.remainder'), [['top', t('walls.divide.rem.top')], ['bottom', t('walls.divide.rem.bottom')]]);
    const go = el('button', { type: 'button', className: 'bc-tool', 'data-divide-go': '' }, t('walls.divide.go'));
    const info = el('span', { className: 'bc-muted', 'data-divide-info': '', 'aria-live': 'polite' });
    const sizeLabel = el('span', {});
    ui = { mode, n, size, sizeLabel, gap, rem, stack, info, nField: field(t('walls.divide.n'), n), sizeField: el('label', { className: 'bc-mb-field' }, sizeLabel, size), remField: field(t('walls.divide.remainder'), rem), stackField: field(t('walls.divide.remainder'), stack), gapField: field(t('walls.split.gap'), gap) };
    row = el('div', { className: 'bc-modelbar-row', 'data-mopts': 'wdivide', hidden: true }, field(t('walls.divide.mode'), mode), ui.nField, ui.sizeField, ui.remField, ui.stackField, ui.gapField, go, info);
    const read = () => {
      O.mode = mode.value; O.remainder = rem.value; O.stack = stack.value;
      const count = Number(n.value.trim());
      if (Number.isInteger(count) && count >= 2) O.n = count; else status('walls.err.div.count', null, true);
      const mm = size.value.trim() ? parseLen(size.value, A.units()) : NaN;
      if (mm > 0) { if (size.dataset.of === 'courses') O.course = mm; else O.panel = mm; } else if (size.value.trim()) status(lenWhyKey().key, lenWhyKey().vars, true);
      const g = gap.value.trim() ? parseLen(gap.value, A.units()) : 0;
      if (g >= 0) O.gap = g; else status(lenWhyKey().key, lenWhyKey().vars, true);
      show(); A.drawOverlay();
    };
    for (const x of [mode, rem, stack, n, size, gap]) x.addEventListener('change', read);
    for (const x of [n, size, gap]) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); read(); accept(); } });
    go.addEventListener('click', accept);
    bar.append(row);
  }
  /** The row says what the options are: only the fields the mode reads. */
  function show() {
    if (!ui) return;
    const m = O.mode, courses = m === 'courses';
    ui.mode.value = m; ui.rem.value = O.remainder; ui.stack.value = O.stack;
    ui.nField.hidden = m !== 'count'; ui.sizeField.hidden = m === 'count'; ui.remField.hidden = m !== 'length'; ui.stackField.hidden = !courses; ui.gapField.hidden = courses;
    ui.sizeLabel.textContent = t(courses ? 'walls.divide.course' : 'walls.divide.length') + ' ';
    ui.size.setAttribute('aria-label', t(courses ? 'walls.divide.course' : 'walls.divide.length'));
    ui.size.dataset.of = m;
    for (const [i, v] of [[ui.n, String(O.n)], [ui.size, L((courses ? O.course : O.panel) ?? usual())], [ui.gap, L(O.gap)]]) if (document.activeElement !== i) i.value = v;
    ui.info.textContent = summary(planNow());
  }

  // ---- the marks on the plan ----
  function overlay(o) {
    if (!mine()) return;
    const p = planNow();
    if (!p) { const w = R.at && wallAt(R.at); if (w) o.lines.push([...w.a, ...w.b]); return; }
    if (p.other) {
      const e = R.other, px = (n) => A.pv().pxToMm(n), reach = (e.t || 0) / 2 + px(9);
      const at = (s) => pointAlong(e, s), tick = (s) => { const q = at(s - 1), r = at(s + 1), d = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, nx = -(r[1] - q[1]) / d, ny = (r[0] - q[0]) / d, c = at(s); return [c[0] - nx * reach, c[1] - ny * reach, c[0] + nx * reach, c[1] + ny * reach]; };
      o.hud = { p: at(pathLength(e) / 2), text: summary(p) };
      if (p.error) { o.lines.push([...e.a, ...e.b]); return; }
      p.cuts.forEach((s) => o.lines.push(tick(s)));
      for (const x of p.pieces) o.dims.push({ a: at(x.s0), b: at(x.s1), off: (e.t || 0) / 2 + px(18), text: L(x.s1 - x.s0) });
      return;
    }
    const w = p.w, g = wallGeom(w), px = (n) => A.pv().pxToMm(n), reach = w.t / 2 + px(9);
    o.hud = { p: g.at(g.L / 2, -(w.t / 2 + px(40))), text: summary(p) };
    if (p.error || p.courses) { o.lines.push([...w.a, ...w.b]); return; }
    p.cuts.forEach((s, i) => {
      for (const q of O.gap > 0 ? [s - O.gap / 2, s + O.gap / 2] : [s]) o.lines.push([...g.at(q, -reach), ...g.at(q, reach)]);
      if (p.moved.includes(i)) o.symbols.push({ lines: [], arcs: [{ c: g.at(s, 0), r: reach + px(2), a0: 0, a1: 2 * Math.PI }] });   // a cut moved off an opening is ringed
    });
    for (const x of p.pieces) o.dims.push({ a: g.at(x.s0), b: g.at(x.s1), off: w.t / 2 + px(18), text: L(x.s1 - x.s0) });
  }

  /** Rejoin chosen with the pieces already picked: all of them back into one wall at once. */
  function rejoinPicked() {
    const guids = modelUi.wallsPicked?.() || [];
    if (guids.length < 2) return;
    const walls = guids.map((g) => A.wallsHere().find((w) => w.guid === g)).filter(Boolean);
    if (walls.length !== guids.length || !rejoinOrder(walls)) { status('walls.err.div.rejoinall', null, true); return; }
    A.commit(rejoinPieces(guids, A.mergeJournals), { label: t('walls.tool.rejoin'), verb: t('model.verb.joined'), select: [] });
  }

  let before = null;
  A = modelUi.extend({
    tools: ['wdivide'],
    hint: (name) => (name === 'wdivide' ? 'walls.hint.divide' : null),
    move(p) { R.at = p; },
    click(p) {
      if (!mine()) return;
      const w = wallAt(p), h = !w && otherAt(p);
      if (w) choose(w.guid); else if (h) chooseOther(h.el); else status('model.err.trim.nowall', null, true);
    },
    typed(name, text) {   // a length typed at the pointer is the panel or course length, a number the count; then Enter again accepts
      if (name !== 'wdivide' || text === undefined) return true;
      const s = String(text).trim();
      if (!s) { accept(); return true; }
      if (O.mode === 'count') { const n = Number(s); if (!Number.isInteger(n) || n < 2) { status('walls.err.div.count', null, true); return false; } O.n = n; }
      else { const mm = parseLen(s, A.units()); if (!(mm > 0)) { status(lenWhyKey().key, lenWhyKey().vars, true); return false; } if (O.mode === 'courses') O.course = mm; else O.panel = mm; }
      show(); A.drawOverlay(); return true;
    },
    key(e) { if (!mine() || e.key !== 'Enter' || !(R.guid || R.other)) return false; accept(); return true; },
    escape() { if (!mine() || !(R.guid || R.other)) return false; R.guid = null; R.other = null; R.hosted = []; show(); return true; },
    toolChanged(name) {
      const was = before; before = name;
      if (name === 'wrejoin' && was !== 'wrejoin') { rejoinPicked(); return; }
      if (name !== 'wdivide') return;
      if (was !== 'wdivide') { const picked = modelUi.wallsPicked?.() || []; R.other = null; R.guid = picked.length === 1 ? picked[0] : null; readHosted(); }
      setTimeout(() => { show(); const h = A.root.querySelector('[data-model-hint]'); if (h && mine()) h.textContent = t('walls.hint.divide'); A.drawOverlay(); });
    },
    refresh() { if (R.other && mine()) show(); else if (R.guid && mine()) { readHosted(); show(); } },
    overlay,
  });
  const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
  if (bar) build(bar);
  if (typeof window !== 'undefined') window.bimcraftDivide = { state: R, opts: O, plan: planNow, accept };   // for tests
  return { state: R, opts: O };
}
