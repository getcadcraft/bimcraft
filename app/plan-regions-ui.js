/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-regions-ui.js — the Plan region tool on BimCraft's floor plan (MW.685), through model-ui.js extend(). Geometry:
 * plan-regions.js; the file: views-model.js (the view's Regions); the drawing: mui-data.js makeScene.
 *   Tool [data-mtool="planregion"] (command model.planregion, typed PLANREGION) with its row [data-mopts="planregion"]:
 *     click the corners; click the first one again, press Enter or double-click to close. Cut height [data-pr-cut], top
 *     [data-pr-top] (empty = the level's height), bottom [data-pr-bottom], depth below [data-pr-depth]: they apply to the
 *     picked region, else to the next one drawn. Click an outline to pick it: drag a corner or the middle square, Delete
 *     removes it. Copy to plans [data-pr-copy] adds the picked one (none picked: all) to other levels' floor plans.
 *   The outlines are drawn on the screen only, while the tool is on: never in the plan's scene, so no print, PDF or export has them.
 *   They belong to the view: a level's floor plan, or an own copy of it. A callout or linked copy shows its parent's.
 */
import { readPlanViews, setPlanView, copyPlanRegions } from './views-model.js';
import { readCopies, saveCopy } from './view-copies.js';
import { ModelWriter } from './model-write.js';
import { regionProblem, regionsOverlap, inOutline } from './plan-regions.js';
import { fmtLen, parseLen } from './model-units.js';
import { el } from './ui-util.js';

const FIELDS = ['cut', 'top', 'bottom', 'depth'];

export function mountPlanRegions(modelUi) {
  const R = { pts: null, hover: null, pick: null, drag: null, next: {} };
  let A = null, row = null, note = null, inputs = {}, delBtn = null, copyBtn = null;
  const t = (...a) => A.t(...a);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const on = () => A.S.tool === 'planregion';
  const levels = () => A.S.data?.levels || [];
  const near = (p, q, px = 9) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= A.pv().pxToMm(px);

  /** Where this view's regions are kept: { list, range, copy } | null (a ceiling plan, callout or linked copy has none of its own). */
  function store() {
    const w = W(), lv = A.level();
    if (!w || !lv || A.S.kind !== 'plan') return null;
    try {
      if (A.S.callout) {
        const c = readCopies(w).find((x) => x.id === A.S.callout);
        return c?.mode === 'own' && c.range ? { list: c.range.regions || [], range: c.range, copy: c.id, guid: lv.guid, height: lv.height } : null;
      }
      const v = readPlanViews(w).get(lv.id);
      return { list: v?.regions || [], range: v || A.viewRange(), copy: null, guid: lv.guid, height: lv.height };
    } catch (e) { return null; }
  }
  function commit(op, verb) {
    try { A.commit(op, { label: t('model.pr.what'), verb: t(verb) }); return true; } catch (e) { A.host.status(e.key ? t(e.key) : String(e.message || e), true); return false; }
  }
  const save = (s, list, verb = 'model.verb.changed') => commit(s.copy ? saveCopy(s.copy, { range: { regions: list } }) : setPlanView(s.guid, { regions: list }), verb);
  const picked = (s) => s?.list.find((r) => r.id === R.pick) || null;
  /** The heights the next region gets: what was typed in the row, else the view's own. */
  function heights(s) {
    const v = s.range || {};
    return { cut: v.cut ?? 1200, top: 0, bottom: v.bottom ?? 0, depth: v.depth ?? 50, ...R.next };
  }
  const why = (r, s) => { const p = regionProblem(r, s.height); return p ? t('model.pr.err.' + p) : null; };

  // ---------------------------------------------------------------------------------------------- the options row
  function sync() {
    if (!row || !on()) return;
    const s = store(), r = picked(s), v = s ? r || heights(s) : null;
    for (const k of FIELDS) {
      inputs[k].disabled = !s;
      if (document.activeElement !== inputs[k]) inputs[k].value = !v || (k === 'top' && !(v.top > 0)) ? '' : fmtLen(v[k], A.units());
    }
    delBtn.disabled = !r;
    copyBtn.disabled = !s?.list.length || levels().length < 2;
    const overlap = !!s && s.list.some((a, i) => s.list.slice(i + 1).some((b) => regionsOverlap(a, b)));
    note.textContent = !s ? t('model.pr.notplan') : overlap ? t('model.pr.overlap') : r ? t('model.pr.picked') : t('model.pr.count', { n: s.list.length });
  }
  function typed(k) {
    const s = store();
    if (!s) return;
    const text = inputs[k].value.trim(), mm = text === '' && k === 'top' ? 0 : parseLen(text, A.units());
    if (!Number.isFinite(mm)) { A.host.status(t('model.err.length'), true); sync(); return; }
    const r = picked(s);
    if (!r) { R.next[k] = mm; sync(); return; }
    if (Math.abs(r[k] - mm) < 0.005) return;
    const nv = { ...r, [k]: mm }, bad = why(nv, s);
    if (bad) { A.host.status(bad, true); inputs[k].blur(); sync(); return; }
    save(s, s.list.map((x) => (x.id === r.id ? nv : x)));
  }
  function remove() {
    const s = store(), r = picked(s);
    if (!r) return;
    R.pick = null;
    if (save(s, s.list.filter((x) => x.id !== r.id), 'model.verb.deleted')) A.host.status(t('model.pr.deleted'));
    A.drawOverlay(); sync();
  }
  function copyDialog() {
    const s = store();
    if (!s?.list.length) return;
    const what = picked(s) ? [picked(s)] : s.list;
    const boxes = levels().filter((l) => l.guid !== s.guid).slice().reverse().map((l) => { const c = el('input', { type: 'checkbox', value: l.guid, 'data-pr-to': l.guid }); return { c, row: el('label', { className: 'd-block' }, c, ' ', l.name) }; });
    const dlg = el('dialog', { className: 'bc-dialog', 'data-pr-dialog': '', 'aria-labelledby': 'bc-pr-h' });
    const close = () => { dlg.close(); dlg.remove(); };
    const cancel = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pr-cancel': '' }, t('dialog.cancel'));
    const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-pr-ok': '' }, t('model.pr.copy.ok'));
    cancel.addEventListener('click', close);
    ok.addEventListener('click', () => {
      const to = boxes.filter((b) => b.c.checked).map((b) => b.c.value);
      close();
      if (to.length && commit(copyPlanRegions(what, to), 'model.verb.changed')) A.host.status(t('model.pr.copied', { n: what.length, plans: to.length }));
    });
    dlg.append(el('h2', { className: 'bc-h', id: 'bc-pr-h' }, t('model.pr.copy.h', { n: what.length })), ...boxes.map((b) => b.row), el('div', { className: 'bc-narr-row' }, ok, cancel));
    A.root.append(dlg);
    dlg.addEventListener('cancel', () => dlg.remove());
    dlg.showModal();
  }
  function build() {
    const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
    const field = (k) => {
      const i = el('input', { type: 'text', size: '7', className: 'bc-input', ['data-pr-' + k]: '' });
      i.addEventListener('change', () => typed(k));
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); typed(k); i.blur(); } });
      inputs[k] = i;
      return el('label', { className: 'bc-mb-field' }, el('span', {}, t('model.pr.f.' + k)), i);
    };
    delBtn = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pr-del': '' }, t('model.pr.delete'));
    copyBtn = el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-pr-copy': '' }, t('model.pr.copy'));
    delBtn.addEventListener('click', remove);
    copyBtn.addEventListener('click', copyDialog);
    note = el('span', { className: 'bc-muted', 'data-pr-note': '', role: 'status' });
    row = el('div', { className: 'bc-modelbar-row', 'data-mopts': 'planregion', hidden: true }, ...FIELDS.map(field), delBtn, copyBtn, note);
    bar?.append(row);
  }

  // ---------------------------------------------------------------------------------------------- drawing and grips
  function finish() {
    const s = store(), pts = R.pts;
    if (!pts || !s) { R.pts = null; return; }
    let n = 1; while (s.list.some((r) => r.id === 'r' + n)) n++;
    const r = { id: 'r' + n, pts, ...heights(s) }, bad = why(r, s);
    if (bad) { A.host.status(bad, true); return; }
    R.pts = null;
    const overlaps = s.list.some((x) => regionsOverlap(x, r));
    R.pick = r.id;
    if (save(s, [...s.list, r], 'model.verb.made')) A.host.status(t(overlaps ? 'model.pr.overlap' : 'model.pr.made', { h: fmtLen(r.cut, A.units()) }));
    A.drawOverlay(); sync();
  }
  const middle = (pts) => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
  function outlineAt(p, list) {
    const tol = A.pv().pxToMm(6);
    return [...list].reverse().find((r) => r.pts.some((a, i) => {
      const z = r.pts[(i + 1) % r.pts.length], d = [z[0] - a[0], z[1] - a[1]], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1)));
      return Math.hypot(p[0] - a[0] - d[0] * u, p[1] - a[1] - d[1] * u) <= tol;
    })) || null;
  }
  function dragged(p, e) {
    const q = A.snapAt(p, e).p, d = R.drag;
    if (d.grip === 'move') return d.region.pts.map((x) => [x[0] + p[0] - d.from[0], x[1] + p[1] - d.from[1]]);
    return d.region.pts.map((x, i) => (i === d.grip ? q : x));
  }

  A = modelUi.extend({
    tools: ['planregion'],
    hint: (name) => (name === 'planregion' ? 'model.hint.planregion' : null),
    typed: () => false,
    move(p, e) { if (on()) R.hover = A.snapAt(p, e).p; },
    click(p, e) {
      if (!on()) return;
      const s = store();
      if (!s) { A.host.status(t('model.pr.notplan'), true); return; }
      const q = A.snapAt(p, e).p;
      if (R.pts) {
        // on the first corner, or on the spot that snapped to it (the same place clicked again)
        if (R.pts.length >= 3 && (near(p, R.pts[0]) || near(q, R.pts[0], 3))) { finish(); return; }
        if (!near(q, R.pts[R.pts.length - 1], 3)) R.pts.push(q);
        return;
      }
      const hit = outlineAt(p, s.list);
      if (hit) { R.pick = hit.id; sync(); return; }
      if (R.pick) { R.pick = null; sync(); return; }
      R.pts = [q];
    },
    dbl() { if (on() && R.pts) finish(); },
    toolDown(p) {
      const s = store(), r = picked(s);
      if (!on() || R.pts || !r) return false;
      let grip = r.pts.findIndex((q) => near(p, q));
      if (grip < 0 && near(p, middle(r.pts))) grip = 'move';
      if (grip === -1) return false;
      R.drag = { grip, region: r, from: p, pts: r.pts };
      return true;
    },
    drag(p, e) { if (R.drag) R.drag.pts = dragged(p, e); },
    up(p, e, { moved, cancel }) {
      const d = R.drag;
      R.drag = null;
      if (!d || cancel || moved <= 4) return;
      const s = store();
      if (!s) return;
      const nv = { ...d.region, pts: dragged(p, e) }, bad = why(nv, s);
      if (bad) { A.host.status(bad, true); return; }
      save(s, s.list.map((x) => (x.id === nv.id ? nv : x)));
      sync();
    },
    escape() {
      if (!on()) return false;
      if (R.pts) { R.pts = null; return true; }
      if (R.pick) { R.pick = null; sync(); return true; }
      A.setTool('select');
      return true;
    },
    key(e) {
      if (!on()) return false;
      if (e.key === 'Enter' && R.pts) { finish(); return true; }
      if (e.key === 'Backspace' && R.pts) { R.pts.pop(); if (!R.pts.length) R.pts = null; A.drawOverlay(); return true; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && R.pick) { remove(); return true; }
      return false;
    },
    overlay(o) {
      if (!on()) return;
      const s = store();
      for (const r of s?.list || []) {
        const sel = r.id === R.pick, pts = sel && R.drag ? R.drag.pts : r.pts;
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; (sel ? o.lines : o.dashed).push([a[0], a[1], b[0], b[1]]); }
        if (sel) { (o.grips ||= []).push(...pts.map((p) => ({ p, kind: 'sel' })), { p: middle(pts), kind: 'move' }); o.hud = { p: pts[0], text: t('model.pr.tag', { h: fmtLen(r.cut, A.units()) }) }; }
      }
      if (R.pts) {
        for (let i = 0; i + 1 < R.pts.length; i++) o.lines.push([...R.pts[i], ...R.pts[i + 1]]);
        for (const q of R.pts) o.points.push(q);
        if (R.hover) o.dashed.push([...R.pts[R.pts.length - 1], ...R.hover]);
      }
    },
    toolChanged(name) { if (name !== 'planregion') { R.pts = null; R.pick = null; R.drag = null; R.hover = null; } else setTimeout(() => { sync(); A.drawOverlay(); }, 0); },
    refresh() { R.drag = null; if (on()) setTimeout(() => { if (R.pick && !picked(store())) R.pick = null; sync(); }, 0); },
  });
  build();
  globalThis.bimcraftPlanRegions = { state: R, list: () => store()?.list || [], inOutline };
}
