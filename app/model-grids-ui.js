/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-grids-ui.js — grids and columns on the plan (0.6 DF.16, session `bim-draw`), through model-ui.js `extend()`:
 *   Grid    [data-mtool="grid"]    click two points: a grid line (labelled the next number or letter of the lines it runs
 *                                  along); click a line to pick it (label, delete); "Place a grid…" [data-grid-place] opens
 *                                  a dialog (numbered and lettered lines: how many, spacing, first label, how far past, turn),
 *                                  then a click puts its first crossing (1 / A); Bubbles [data-grid-bubbles] for the grid;
 *                                  Dimensions [data-grid-dims] (0.9 D9.2): the spacings and overall size on every plan;
 *                                  a picked line: "From line X" [data-grid-space] (0.10.1) types its spacing
 *   Column  [data-mtool="column"]  click: a column there (snaps to grid crossings, walls); "At every grid crossing"
 *                                  [data-col-grid]; shape, width, depth, top (the level above / a fixed height)
 * Every level's plan draws the building's grid (scene.grids, model-planview.js) and the Draw tools snap to its lines and
 * crossings (snapCtx). A picked column shows its shape, size and top in Properties; Delete removes it.
 * IFC: model-grids.js, model-columns.js. Test hook: window.bimcraftGrids = { state, api }.
 * 0.12 FX.478 (suggestion #1982): the Column tool also places steel sections ([data-col-shape] "Steel section", then family
 * [data-col-family] and size [data-col-section] from the section catalogue), names the material of a rectangular or round column
 * ([data-col-material]) and takes a base offset ([data-col-base]; negative = the column starts below its level). Properties
 * shows the same, with the top offset of a column that runs to the level above.
 */
import { registerTempDims } from './tempdims-ui.js';
import { addAlt, altOf } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { gridLayout, gridSnap, gridDims, gridSpacing, gridSpacingMove, readGrids, toPlan, placeGrid, changeGridAxis, moveGridAxes, removeGridAxes, changeGrid, BUBBLES } from './model-grids.js';
import { COLUMN_DEFAULTS, readColumns, placeColumns, changeColumn, removeColumns } from './model-columns.js';
import { ModelWriter } from './model-write.js';
import { headBook, setHeadUse } from './anno-heads.js';   // MW.698: grid types and their heads
import { openHeadTypes, useOptions } from './anno-heads-ui.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';
import { memberSpec, sectionLoops, sectionFamilies, sectionNames, sectionLabel, sectionRecord, memberProfiles } from './struct-types.js';   // 0.12 FX.478
import { fillFamilies, fillSizes, familyOf, firstOf } from './struct-ui.js';
import { tagArrange } from './tag-arrange-ui.js';   // MW.1706
import { dragSelect } from './input-mouse.js';   // m-1711: a plain left drag picks by window when the setting says so
import { columnLook } from './through-show.js';   // MW.711: columns of other levels on this plan

export function mountGrids(modelUi) {
  const R = {
    keep: null,         // FX.611: tags of the picked lines to pick again after a reload
    rename: null,       // FX.611: { old: new } while a rename reloads
    grids: [],          // readGrids in the shown level's plan (own + other programs')
    cols: [],           // readColumns of the model
    a: null,            // grid tool: the first point of a line being drawn
    pick: null,         // grid tool: the tag of the picked line (our grid)
    placing: null,      // a layout from the dialog, waiting for its click
    hover: null,        // the last snapped point
    col: { ...COLUMN_DEFAULTS, section: 'W10X49' },
    lay: { nu: 4, su: 6000, fu: '1', nv: 3, sv: 6000, fv: 'A', extend: 1500, angle: 0 },
  };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const dimAlt = () => altOf(null, A.S.data?.dimAlt, A.units());
  const own = () => R.grids.find((g) => g.own) || null;
  const allAxes = () => R.grids.flatMap((g) => g.axes.map((x) => ({ ...x, own: g.own, bubbles: g.bubbles, jog: g.jog })));
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const hintNow = () => hint(A.S.tool === 'column' ? 'model.hint.column' : R.placing ? 'model.hint.gridplace' : R.a ? 'model.hint.grid2' : 'model.hint.grid');

  function read() {
    const ed = A.ed();
    if (!ed || !A.S.level) { R.grids = []; R.cols = []; return; }
    try { const w = W(); R.grids = toPlan(w, A.S.level, readGrids(w)); R.cols = readColumns(w); } catch (e) { R.grids = []; R.cols = []; }
    try { R.book = R.grids.length ? headBook(W()) : null; } catch (e) { console.error(e); R.book = null; }   // MW.698
    if (R.pick && !own()?.axes.some((x) => x.tag === R.pick)) R.pick = null;
  }
  /** The grid line under plan point p (within 8 px), ours first. */
  function axisAt(p) {
    const tol = A.pv().pxToMm(8), moved = A.pv().gridHeadAt?.(p[0], p[1]);
    let best = null;
    for (const x of allAxes()) {
      const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l2 = d[0] * d[0] + d[1] * d[1];
      const s = Math.max(0, Math.min(1, ((p[0] - x.a[0]) * d[0] + (p[1] - x.a[1]) * d[1]) / l2));
      const q = [x.a[0] + d[0] * s, x.a[1] + d[1] * s], e = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (e <= tol && (!best || (x.own && !best.x.own) || e < best.e)) best = { x, e };
    }
    return best?.x || (moved && allAxes().find((x) => x.tag === moved.tag)) || null;
  }
  const snap = (p, e) => A.snapAt(p, e).p;
  // ---- FX.611: a grid line of ours is a pickable thing (select, window, Move, Delete, grips, Properties) ----
  // Its pick key is the model key of its IfcGridAxis (real id, no mesh), so every tool that works on a pick works on it. A change
  // writes the grid again (new ids): R.keep remembers which lines were picked and settled() picks them again.
  const keyOf = (x) => (x.own && x.axisId != null ? A.kb() + x.axisId : null);
  const axisByKey = (key) => allAxes().find((x) => x.own && keyOf(x) === key) || null;
  const pickedAxes = () => { const sel = A.host.viewer()?.selection; return sel ? [...sel].map(axisByKey).filter(Boolean) : []; };
  const oneAxis = () => { const p = pickedAxes(); return p.length === 1 ? p[0] : null; };
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const unit = (ax) => { const l = Math.hypot(ax.b[0] - ax.a[0], ax.b[1] - ax.a[1]) || 1; return [(ax.b[0] - ax.a[0]) / l, (ax.b[1] - ax.a[1]) / l]; };
  const midOf = (ax) => [(ax.a[0] + ax.b[0]) / 2, (ax.a[1] + ax.b[1]) / 2];
  /** The nearest parallel line each side of `ax`, as temporary dimensions across the gap (they show while one line is picked or dragged). */
  function neighbourDims(ax, at) {
    const out = [], d = unit(ax), n = [-d[1], d[0]], mid = midOf(at || ax), s0 = mid[0] * n[0] + mid[1] * n[1];
    let lo = null, hi = null;
    for (const x of allAxes()) {
      if (x.tag === ax.tag && x.own === ax.own) continue;
      const e = unit(x);
      if (Math.abs(e[0] * d[1] - e[1] * d[0]) >= 0.01) continue;
      const sx = x.a[0] * n[0] + x.a[1] * n[1];
      if (sx < s0 - 0.5 && (!lo || sx > lo.s)) lo = { s: sx, side: -1 };
      if (sx > s0 + 0.5 && (!hi || sx < hi.s)) hi = { s: sx, side: 1 };
    }
    for (const q of [lo, hi]) if (q) { const k = q.s - s0, b = [mid[0] + n[0] * k, mid[1] + n[1] * k]; out.push({ a: mid, b, off: A.pv().pxToMm(16), text: L(Math.abs(k)), value: Math.abs(k), side: q.side, n }); }
    return out;
  }
  // FX.732: the picked line's two distances are figures to click and type (tempdims-ui.js): the line moves square to itself, the other lines stay,
  // the walls locked to it follow (changeGridAxis)
  registerTempDims(() => {
    const ax = A.S.tool === 'select' && A.S.on && A.S.kind !== 'rcp' && !D ? oneAxis() : null;
    if (!ax) return [];
    return neighbourDims(ax, null).map((q) => ({ id: 'grid' + q.side, a: q.a, b: q.b, off: q.off, text: q.text, value: q.value, min: 1,
      apply: (mm) => { const k = -q.side * (mm - q.value); A.commit(changeGridAxis(ax.tag, { a: [ax.a[0] + q.n[0] * k, ax.a[1] + q.n[1] * k], b: [ax.b[0] + q.n[0] * k, ax.b[1] + q.n[1] * k], storey: A.level().guid }), { label: t('model.grid'), verb: t('model.verb.moved') }); } }));
  });
  const segHitsBox = (a, b, x0, y0, x1, y1) => {
    const inside = (q) => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1;
    if (inside(a) || inside(b)) return true;
    const cross = (p, q, r, s) => { const d = [q[0] - p[0], q[1] - p[1]], e = [s[0] - r[0], s[1] - r[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) return false; const u = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / den, v = ((r[0] - p[0]) * d[1] - (r[1] - p[1]) * d[0]) / den; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
    return cross(a, b, [x0, y0], [x1, y0]) || cross(a, b, [x1, y0], [x1, y1]) || cross(a, b, [x1, y1], [x0, y1]) || cross(a, b, [x0, y1], [x0, y0]);
  };
  /** Window (left to right: wholly inside) and crossing (right to left: touching) pick of the grid lines and walls of this level. */
  function windowPick(from, to, add) {
    const x0 = Math.min(from[0], to[0]), x1 = Math.max(from[0], to[0]), y0 = Math.min(from[1], to[1]), y1 = Math.max(from[1], to[1]);
    const crossing = to[0] < from[0], inBox = (q) => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1;
    const hit = (a, b) => (crossing ? segHitsBox(a, b, x0, y0, x1, y1) : inBox(a) && inBox(b));
    const keys = [];
    for (const x of allAxes()) { const k = keyOf(x); if (k !== null && hit(x.a, x.b)) keys.push(k); }
    for (const w of (A.S.data?.walls || [])) if (w.storey === A.S.level && hit(w.a, w.b)) keys.push(A.kb() + w.id);
    if (!keys.length) keys.push(...(tagArrange()?.inBox(x0, y0, x1, y1, crossing) || []));   // MW.1706: a window with only tags in it picks them
    const cur = add ? [...(A.host.viewer()?.selection || [])] : [];
    A.host.select([...new Set([...cur, ...keys])]);
    A.host.status(t('model.grid.window', { n: keys.length }));
  }
  let D = null;   // a grip or a window being dragged (select tool)
  function gripAt(ax, p, e) {
    const d = unit(ax), n = [-d[1], d[0]];
    if (D.end === 'mid') {
      const raw = (p[0] - D.from[0]) * n[0] + (p[1] - D.from[1]) * n[1], s0 = A.snapAt(p, e), caught = s0.kind && s0.kind !== 'free' && s0.kind !== 'angle';
      const by = caught ? (s0.p[0] - D.from[0]) * n[0] + (s0.p[1] - D.from[1]) * n[1] : Math.round(raw / 10) * 10;
      return { a: [ax.a[0] + n[0] * by, ax.a[1] + n[1] * by], b: [ax.b[0] + n[0] * by, ax.b[1] + n[1] * by], by, snap: caught ? s0 : null };
    }
    const q = A.snapAt(p, e, D.end === 'a' ? ax.b : ax.a).p;   // 0.14 #2596: tracking lines (F11), also from the line's other end
    return D.end === 'a' ? { a: q, b: ax.b } : { a: ax.a, b: q };
  }
  /** The layout from the dialog with its first crossing at p. */
  const layoutAt = (p) => gridLayout({ origin: p, angle: R.lay.angle, u: { count: R.lay.nu, spacing: R.lay.su, first: R.lay.fu }, v: { count: R.lay.nv, spacing: R.lay.sv, first: R.lay.fv }, extend: R.lay.extend });

  // ---- the option rows (ui.inc [data-mopts="grid"], [data-mopts="column"]) ----
  function bindRows() {
    const root = A.root, units = A.units();
    const place = root.querySelector('[data-grid-place]');
    if (place && !place.dataset.bound) {
      place.dataset.bound = '1';
      place.addEventListener('click', () => openPlace());
      if (!root.querySelector('[data-grid-heads]')) {   // MW.698
        const hb = el('button', { type: 'button', className: place.className, 'data-grid-heads': '' }, t('heads.open'));
        hb.addEventListener('click', () => openHeadTypes(A, { kind: 'grid' }));
        place.after(hb);
      }
      root.querySelector('[data-grid-bubbles]')?.addEventListener('change', (e) => { if (own()) A.commit(changeGrid({ bubbles: e.target.value }), { label: t('model.grid'), verb: t('model.verb.changed') }); });
      root.querySelector('[data-grid-dims]')?.addEventListener('change', (e) => { if (own()) A.commit(changeGrid({ dims: e.target.checked }), { label: t('model.grid'), verb: t('model.verb.changed') }); else { e.target.checked = false; A.host.status(t('model.err.grid.none'), true); } });
      const tag = root.querySelector('[data-grid-tag]');
      tag?.addEventListener('change', () => { const v = tag.value.trim(); if (R.pick && v && v !== R.pick) { const old = R.pick; R.pick = v; A.commit(changeGridAxis(old, { tag: v }), { label: t('model.grid'), verb: t('model.verb.renamed') }); } });
      root.querySelector('[data-grid-del]')?.addEventListener('click', () => deletePicked());
      // 0.9 WT.7: move the picked line by a typed distance, square to itself (+ = to its left); walls locked to it follow (wall-tools.js)
      const mv = root.querySelector('[data-grid-move]');
      mv?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); mv.blur(); } });
      mv?.addEventListener('change', () => {
        const raw = mv.value.trim(), mm = parseLen(raw, A.units()), ax = R.grids.flatMap((g) => g.axes).find((x) => x.tag === R.pick);
        mv.value = '';
        if (!ax || !Number.isFinite(mm) || !mm) { if (raw) A.host.status(lenWhy(t), true); return; }
        const L0 = Math.hypot(ax.b[0] - ax.a[0], ax.b[1] - ax.a[1]) || 1, n = [-(ax.b[1] - ax.a[1]) / L0 * mm, (ax.b[0] - ax.a[0]) / L0 * mm];
        A.commit(changeGridAxis(R.pick, { a: [ax.a[0] + n[0], ax.a[1] + n[1]], b: [ax.b[0] + n[0], ax.b[1] + n[1]], storey: A.level().guid }), { label: t('model.grid'), verb: t('model.verb.moved') });
      });
      // 0.10.1 (support #1509): the picked line's distance from its neighbour, as a number to type; the line moves square to itself
      const sp = root.querySelector('[data-grid-space]');
      sp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sp.blur(); } });
      sp?.addEventListener('change', () => {
        const axes = own()?.axes || [], mm = parseLen(sp.value.trim(), A.units()), to = R.pick ? gridSpacingMove(axes, R.pick, mm) : null;
        if (!to) { A.host.status(lenWhy(t), true); bindRows(); return; }
        A.commit(changeGridAxis(R.pick, { ...to, storey: A.level().guid }), { label: t('model.grid'), verb: t('model.verb.moved') });
      });
    }
    const bub = root.querySelector('[data-grid-bubbles]');
    if (bub && !bub.options.length) bub.replaceChildren(...BUBBLES.map((b) => el('option', { value: b }, t('model.grid.bub.' + b))));
    if (bub) bub.value = own()?.bubbles || 'both';
    const gd = root.querySelector('[data-grid-dims]'); if (gd) { gd.checked = !!own()?.dims; gd.disabled = !own(); }
    const pickRow = root.querySelector('[data-grid-picked]');
    if (pickRow) { pickRow.hidden = !R.pick; const tg = root.querySelector('[data-grid-tag]'); if (tg && document.activeElement !== tg) tg.value = R.pick || ''; }
    const spRow = root.querySelector('[data-grid-space-row]');
    if (spRow) {
      const g = R.pick ? gridSpacing(own()?.axes || [], R.pick) : null, sp = spRow.querySelector('[data-grid-space]');
      spRow.hidden = !g;
      if (g) { spRow.querySelector('[data-grid-space-label]').textContent = t('model.grid.space', { tag: g.from }); if (document.activeElement !== sp) sp.value = L(g.gap); }
    }
    // columns
    const shape = root.querySelector('[data-col-shape]');
    if (shape && !shape.dataset.bound) {
      shape.dataset.bound = '1';
      shape.addEventListener('change', () => { R.col.shape = shape.value; bindRows(); A.drawOverlay(); });
      // 0.12 FX.478: steel section, material, base offset
      root.querySelector('[data-col-family]')?.addEventListener('change', (e) => { R.col.section = firstOf(e.target.value); bindRows(); A.drawOverlay(); });
      root.querySelector('[data-col-section]')?.addEventListener('change', (e) => { R.col.section = e.target.value; A.drawOverlay(); });
      root.querySelector('[data-col-material]')?.addEventListener('change', (e) => { R.col.material = e.target.value; });
      root.querySelector('[data-col-profile]')?.addEventListener('change', (e) => { R.col.profileId = e.target.value; A.drawOverlay(); });   // MW.624
      const base = root.querySelector('[data-col-base]');
      base?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); base.blur(); } });
      base?.addEventListener('change', () => { const mm = parseLen(base.value, A.units()); if (Number.isFinite(mm)) R.col.baseOffset = mm; else A.host.status(lenWhy(t), true); base.value = L(R.col.baseOffset || 0); });
      const len = (sel, key, min) => { const i = root.querySelector(sel); i?.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (mm >= min) R.col[key] = mm; else A.host.status(lenWhy(t), true); i.value = L(R.col[key]); A.drawOverlay(); }); };
      len('[data-col-width]', 'width', 50); len('[data-col-depth]', 'depth', 50); len('[data-col-height]', 'height', 300);
      root.querySelector('[data-col-top]')?.addEventListener('change', (e) => { R.col.top = e.target.value; bindRows(); });
      root.querySelector('[data-col-grid]')?.addEventListener('click', () => columnsAtCrossings());
    }
    const set = (sel, v) => { const i = root.querySelector(sel); if (i && document.activeElement !== i) i.value = v; };
    set('[data-col-width]', L(R.col.width)); set('[data-col-depth]', L(R.col.depth)); set('[data-col-height]', L(R.col.height));
    const steel = R.col.shape === 'steel', drawn = R.col.shape === 'profile';
    // MW.624: a profile drawn in the Profile view as the column's section
    const cp = root.querySelector('[data-col-profile]');
    if (cp) {
      let list = []; try { const e = A.ed(); list = e && e.mid != null ? memberProfiles(new ModelWriter(e.W, e.api, e.mid)) : []; } catch (err) { list = []; }
      if (!R.col.profileId || !list.some((p) => p.id === R.col.profileId)) R.col.profileId = list[0]?.id || '';
      const sig = list.map((p) => p.id + p.name).join('|');
      if (cp.dataset.n !== sig) { cp.dataset.n = sig; cp.replaceChildren(...list.map((p) => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; return o; })); }
      cp.value = R.col.profileId; cp.closest('label').hidden = !drawn;
    }
    const dep = root.querySelector('[data-col-depth]'); if (dep) dep.closest('label').hidden = R.col.shape === 'round' || steel || drawn;
    const wid = root.querySelector('[data-col-width]'); if (wid) wid.closest('label').hidden = steel || drawn;
    const fam = root.querySelector('[data-col-family]'), sec = root.querySelector('[data-col-section]'), mat = root.querySelector('[data-col-material]');
    if (fam) { fam.closest('label').hidden = !steel; fillFamilies(fam, familyOf(R.col.section)); }
    if (sec) { sec.closest('label').hidden = !steel; fillSizes(sec, familyOf(R.col.section), sectionRecord(R.col.section)?.name); }
    if (mat) { mat.closest('label').hidden = steel; mat.value = R.col.material === 'timber' ? 'timber' : 'concrete'; }
    set('[data-col-base]', L(R.col.baseOffset || 0));
    if (shape) shape.value = R.col.shape;
    const h = root.querySelector('[data-col-height]'); if (h) h.closest('label').hidden = (R.col.top || 'level') !== 'fixed';
    void units;
  }
  function deletePicked() {
    if (!R.pick) return false;
    const tg = R.pick; R.pick = null;
    A.commit(removeGridAxes([tg]), { label: t('model.grid'), verb: t('model.verb.deleted') });
    bindRows();
    return true;
  }
  /** Columns at every crossing of the grid on this level's plan (none where one already stands). */
  function columnsAtCrossings() {
    const pts = gridSnap(allAxes()).points.filter((q) => !R.cols.some((c) => c.storey === A.S.level && Math.hypot(c.at[0] - q[0], c.at[1] - q[1]) < 1));
    if (!pts.length) { A.host.status(t(allAxes().length ? 'model.col.allthere' : 'model.col.nogrid'), true); return; }
    A.commit(placeColumns({ storey: levelGuid(), points: pts, ...colSpec() }), { label: t('model.col.n', { n: pts.length }), verb: t('model.verb.placed') });
  }
  const colSpec = () => {
    const above = A.levelAbove();
    const toLevel = (R.col.top || 'level') !== 'fixed' && above;
    const steel = R.col.shape === 'steel';
    return { shape: R.col.shape, profileId: R.col.shape === 'profile' ? R.col.profileId : undefined, width: R.col.width, depth: R.col.shape === 'round' ? R.col.width : R.col.depth, topLevel: toLevel ? above.guid : '', height: R.col.height,
      section: steel ? R.col.section : '', material: steel ? 'steel' : (R.col.material || 'concrete'), baseOffset: R.col.baseOffset || 0 };
  };

  // ---- "Place a grid…" ----
  function openPlace() {
    const u = A.units(), f = R.lay;
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
    const num = (v, attr) => el('input', { type: 'number', className: 'bc-input', value: String(v), min: '0', max: '60', step: '1', [attr]: '' });
    const txt = (v, attr) => el('input', { type: 'text', className: 'bc-input', value: v, [attr]: '', maxLength: 40 });
    const nu = num(f.nu, 'data-gp-nu'), su = txt(L(f.su), 'data-gp-su'), fu = txt(f.fu, 'data-gp-fu');
    const nv = num(f.nv, 'data-gp-nv'), sv = txt(L(f.sv), 'data-gp-sv'), fv = txt(f.fv, 'data-gp-fv');
    const ex = txt(L(f.extend), 'data-gp-extend'), an = el('input', { type: 'number', className: 'bc-input', value: String(f.angle), step: 'any', 'data-gp-angle': '' });
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-gp-h', 'data-grid-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-gp-h' }, t('model.gp.title')),
        el('p', { className: 'bc-muted' }, t('model.gp.lede')),
        el('fieldset', {}, el('legend', {}, t('model.gp.numbered')), field(t('model.gp.count'), nu), field(t('model.gp.spacing'), su), field(t('model.gp.first'), fu)),
        el('fieldset', {}, el('legend', {}, t('model.gp.lettered')), field(t('model.gp.count'), nv), field(t('model.gp.spacing'), sv), field(t('model.gp.first'), fv)),
        field(t('model.gp.extend'), ex), field(t('model.gp.angle'), an), err,
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-gp-ok': '' }, t('model.gp.ok')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    const spacings = (s) => { const parts = String(s).split(/[,;]+/).map((x) => x.trim()).filter(Boolean); const v = parts.map((x) => parseLen(x, u)); return v.length && v.every((x) => x >= 100) ? (v.length === 1 ? v[0] : v) : null; };
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') return;
      const s1 = spacings(su.value), s2 = spacings(sv.value), e1 = parseLen(ex.value, u), a1 = Number(an.value);
      const c1 = Math.floor(Number(nu.value)), c2 = Math.floor(Number(nv.value));
      if (!(c1 >= 0 && c2 >= 0 && c1 + c2 > 0 && c1 <= 60 && c2 <= 60) || !s1 || !s2 || !(e1 >= 0) || !Number.isFinite(a1) || !fu.value.trim() || !fv.value.trim()) { e.preventDefault(); err.textContent = t('model.gp.bad'); return; }
      Object.assign(R.lay, { nu: c1, su: s1, fu: fu.value.trim(), nv: c2, sv: s2, fv: fv.value.trim(), extend: e1, angle: a1 });
      R.placing = true; R.a = null; R.pick = null; hintNow(); bindRows();
    });
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    nu.focus();
  }

  /** Properties of picked grid lines (FX.611): the label, the spacing from the nearest line, a move square to the line, its length. */
  function gridProps(items, kit) {
    const axes = items.map((x) => allAxes().find((a) => a.own && a.tag === x.tag)).filter(Boolean);
    if (!axes.length) return null;
    // MW.698: the grid type of the picked line(s)
    if (R.book) {
      const ids = axes.map((x) => R.book.use.grid[x.tag] || ''), same = ids.every((v) => v === ids[0]), opts = useOptions(t, R.book, 'grid');
      kit.field(t('heads.type.grid'), kit.select(same ? opts : [['-', t('model.prop.mixed')], ...opts], same ? ids[0] : '-', 'data-mp-gridtype', (v) => { if (v !== '-') { R.keep = axes.map((x) => x.tag); A.commit(setHeadUse('grid', R.keep, v), { ...kit.one(t('model.grid')), verb: t('model.verb.changed') }); } }),
        kit.button(t('heads.open'), 'data-mp-headtypes', () => openHeadTypes(A, { kind: 'grid' })));
    }
    // MW.1248: crowded heads moved apart on plans: a setting of the whole grid, on until unticked; last, so the fields above stay where they were
    const jogField = () => {
      const g = own();
      if (!g) return;
      const box = el('input', { type: 'checkbox', 'data-mp-gridjog': '' });
      box.checked = g.jog !== false;
      box.addEventListener('change', () => { R.keep = axes.map((x) => x.tag); A.commit(changeGrid({ jog: box.checked }), { ...kit.one(t('model.grid')), verb: t('model.verb.changed') }); });
      kit.field(t('model.grid.jog'), box);
    };
    if (axes.length > 1) { jogField(); return { title: t('model.grid.lines', { n: axes.length }) }; }
    const ax = axes[0], tag = ax.tag, own1 = own(), meta = kit.one(t('model.grid'));
    const tg = el('input', { type: 'text', className: 'bc-input', value: tag, maxLength: 20, 'data-mp-gridtag': '' });
    tg.addEventListener('change', () => { const v = tg.value.trim(); if (!v || v === tag) { tg.value = tag; return; } R.rename = { [tag]: v }; R.keep = [tag]; A.commit(changeGridAxis(tag, { tag: v }), { ...meta, verb: t('model.verb.renamed') }); });
    tg.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tg.blur(); } });
    kit.field(t('model.grid.label'), tg);
    // MW.656: where this line shows: everywhere, or only inside a scope box
    const boxes = A.ask('scopeList') || [];
    if (boxes.length) kit.field(t('model.sb.showin'), kit.select([['', t('model.sb.showin.all')], ...boxes.map((b) => [b.id, b.name])], A.ask('scopeOf', 'grid:' + tag) || '', 'data-mp-gridshowin', (v) => A.ask('scopeSet', 'grid:' + tag, v)));
    const g = own1 ? gridSpacing(own1.axes, tag) : null;
    if (g) kit.field(t('model.grid.space', { tag: g.from }), kit.lenInput(g.gap, 'data-mp-gridspace', (mm) => {
      const to = gridSpacingMove(own1.axes, tag, mm);
      if (!to) { A.host.status(lenWhy(t), true); return; }
      A.commit(changeGridAxis(tag, { ...to, storey: levelGuid() }), { ...meta, verb: t('model.verb.moved') });
    }, { min: 1 }));
    const mv = kit.lenInput(NaN, 'data-mp-gridmove', (mm) => {
      if (!mm) return;
      const d = unit(ax);
      A.commit(changeGridAxis(tag, { a: [ax.a[0] - d[1] * mm, ax.a[1] + d[0] * mm], b: [ax.b[0] - d[1] * mm, ax.b[1] + d[0] * mm], storey: levelGuid() }), { ...meta, verb: t('model.verb.moved') });
    }, { any: true });
    mv.placeholder = t('model.grid.move.hint');
    kit.field(t('model.grid.move'), mv);
    kit.field(t('model.prop.length'), kit.lenInput(Math.hypot(ax.b[0] - ax.a[0], ax.b[1] - ax.a[1]), 'data-mp-gridlen', (mm) => {
      const d = unit(ax);
      A.commit(changeGridAxis(tag, { b: [ax.a[0] + d[0] * mm, ax.a[1] + d[1] * mm], storey: levelGuid() }), { ...meta, verb: t('model.verb.changed') });
    }, { min: 10 }));
    jogField();
    return { title: t('model.grid.line', { tag }) };
  }

  /** A column's section outline(s) in plan mm, turned by its angle. */
  function footprint(c) {
    const hw = c.width / 2, hd = (c.shape === 'round' ? c.width : c.depth) / 2;
    let loops = null;
    if (c.shape === 'steel' || c.shape === 'profile') { try { const e = A.ed(); loops = sectionLoops(memberSpec(c, new ModelWriter(e.W, e.api, e.mid))); } catch (err) { /* not in the catalogue: its box */ } }
    if (!loops?.length) loops = [c.shape === 'round' ? Array.from({ length: 32 }, (_, i) => [hw * Math.cos(i / 32 * Math.PI * 2), hw * Math.sin(i / 32 * Math.PI * 2)]) : [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]];
    const a = (c.angle || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    return loops.map((l) => l.map(([x, y]) => [c.at[0] + x * co - y * si, c.at[1] + x * si + y * co]));
  }
  /**
   * MW.711: columns of other levels this plan shows (Show on levels). 'cut' goes where the level's own columns are drawn and picked
   * (scene.cut); 'lighter' and 'outline' go with the walls running through (scene.through), which are never picked.
   * No `guid` on these rows: the view's display rules then read the class from the element itself.
   */
  function throughColumns(scene) {
    const levels = A.S.data?.levels || [];
    if (levels.length < 2 || !R.cols.length) return;
    const vr = A.viewRange(), k = A.kb();
    if (vr.hiddenClasses?.has('IfcColumn')) return;
    for (const c of R.cols) {
      if (vr.hiddenGuids?.has(c.guid)) continue;
      const look = columnLook(c, A.S.level, levels, vr.cut);
      if (!look) continue;
      const loops = footprint(c), from = levels.find((l) => l.id === c.storey)?.name || '';
      if (look === 'cut') {
        const flat = loops.map((l) => [...l, l[0]].flat()), segs = [];
        for (const l of loops) l.forEach((p, i) => { const q = l[(i + 1) % l.length]; segs.push(p[0], p[1], q[0], q[1]); });
        scene.cut = [...(scene.cut || []), { key: k + c.id, segs: Float64Array.from(segs), loops: flat, from, homeLevel: c.storey }];
      } else scene.through = [...(scene.through || []), { as: look, key: k + c.id, poly: loops[0], pieces: loops, from }];
    }
  }

  A = modelUi.extend({
    tools: ['grid', 'column'],
    hint: (name) => (name === 'column' ? 'model.hint.column' : 'model.hint.grid'),
    typed: () => false,
    classes: /^IfcColumn$/,
    snapCtx(ctx) { const g = gridSnap(allAxes()); ctx.lines = g.lines; ctx.gridPoints = [...g.points, ...allAxes().flatMap((x) => [x.a, x.b])]; },   // FX.611: a grid line's ends can be snapped to and tracked from, as a wall's can
    move(p, e) { R.hover = snap(p, e); },
    click(p, e) {
      const q = snap(p, e);
      if (A.S.tool === 'column') {
        A.commit(placeColumns({ storey: levelGuid(), points: [q], ...colSpec() }), { label: t('model.col'), verb: t('model.verb.placed') });
        return;
      }
      if (R.placing) {
        const axes = layoutAt(q);
        R.placing = null;
        A.commit(placeGrid({ storey: levelGuid(), axes }), { label: t('model.grid'), verb: t('model.verb.placed') });
        hintNow(); return;
      }
      if (!R.a) {
        const ax = axisAt(p);
        if (ax) {
          if (!ax.own) { A.host.status(t('model.grid.foreign'), true); return; }
          R.pick = ax.tag; bindRows(); hintNow(); return;
        }
        R.pick = null; R.a = q; bindRows(); hintNow(); return;
      }
      const a = R.a; R.a = null;
      if (Math.hypot(q[0] - a[0], q[1] - a[1]) < 10) { A.host.status(t('model.err.grid.short'), true); hintNow(); return; }   // 0.10 BK.73: 10 mm, as model-grids.js
      A.commit(placeGrid({ storey: levelGuid(), axes: [{ a, b: q }] }), { label: t('model.grid'), verb: t('model.verb.drew') });
      hintNow();
    },
    escape() {
      if (A.S.tool !== 'grid' || !(R.a || R.pick || R.placing)) return false;
      R.a = null; R.pick = null; R.placing = null; bindRows(); hintNow();
      return true;
    },
    key(e, low) {
      if (A.S.tool === 'grid' && (e.key === 'Delete' || e.key === 'Backspace') && R.pick) return deletePicked();
      return false;
    },
    toolChanged() { R.a = null; R.pick = null; R.placing = null; R.hover = null; bindRows(); const m = A.root.querySelector('[data-res-tools]'); if (m?.open) m.open = false; },
    refresh() {
      const keep = pickedAxes().map((x) => x.tag);   // FX.611: before the grid is read again (a change writes new ids)
      if (keep.length) R.keep = keep;
      read(); bindRows();
    },
    settled() {   // after the model reloaded: the lines that were picked are picked again
      const tags = R.keep; R.keep = null;
      if (!tags?.length || !A.ed()) return;
      const want = tags.map((g) => R.rename?.[g] || g), keys = allAxes().filter((x) => x.own && want.includes(x.tag)).map(keyOf).filter((k) => k !== null);
      R.rename = null;
      if (keys.length) A.host.select(keys);
    },
    scene(scene) {
      throughColumns(scene);
      scene.grids = allAxes().map((x) => ({ tag: x.tag, a: x.a, b: x.b, bubbles: x.bubbles, ...(x.jog === false ? { jog: false } : {}), sel: x.own && x.tag === R.pick, key: keyOf(x), style: (x.own && R.book?.grid(x.tag)) || undefined }));   // MW.698: style = its grid type
      // 0.9 D9.2: the grid's dimensions (spacings + overall), when its Dimensions box is ticked
      const g = own();
      if (g?.dims && A.S.kind !== 'rcp') scene.dims = [...(scene.dims || []), ...addAlt(gridDims(g.axes, L), dimAlt())];
    },
    overlay(o) {
      if (A.S.tool === 'select') {
        const ax = oneAxis();
        if (ax) {   // FX.611: grips at the ends and the middle, and the distances to the lines either side while it is picked or dragged
          const at = D?.kind === 'grip' ? D.at : null, shown = at ? { ...ax, a: at.a, b: at.b } : ax;
          o.grips = [{ p: shown.a, kind: 'end' }, { p: shown.b, kind: 'end' }, { p: midOf(shown), kind: 'mid' }];
          if (at) { o.dashed.push([at.a[0], at.a[1], at.b[0], at.b[1]]); o.hud = { p: midOf(shown), text: L(Math.hypot(at.b[0] - at.a[0], at.b[1] - at.a[1])) }; }
          if (at) o.dims.push(...addAlt(neighbourDims(ax, shown), dimAlt()));   // dragged: these are the moving figures; picked: tempdims-ui.js draws them, clickable
        }
        if (D?.kind === 'window') {
          const [a, b] = [D.from, D.to];
          o.dashed.push([a[0], a[1], b[0], a[1]], [b[0], a[1], b[0], b[1]], [b[0], b[1], a[0], b[1]], [a[0], b[1], a[0], a[1]]);
        }
      }
      if (A.S.tool === 'grid') {
        if (R.hover) o.snap = { p: R.hover, kind: 'grid' };
        if (R.placing && R.hover) {
          for (const x of layoutAt(R.hover)) o.dashed.push([x.a[0], x.a[1], x.b[0], x.b[1]]);
          o.hud = { p: R.hover, text: t('model.hud.gridplace', { n: R.lay.nu + R.lay.nv }) };
        } else if (R.a && R.hover) {
          o.lines.push([R.a[0], R.a[1], R.hover[0], R.hover[1]]);
          o.points.push(R.a);
          o.hud = { p: R.hover, text: L(Math.hypot(R.hover[0] - R.a[0], R.hover[1] - R.a[1])) };
        } else if (R.hover) {
          const ax = axisAt(R.hover);
          if (ax) o.hud = { p: R.hover, text: t(ax.own ? 'model.hud.gridpick' : 'model.grid.foreign2', { tag: ax.tag }) };
        }
      } else if (A.S.tool === 'column' && R.hover) {
        const c = colSpec(), hw = c.width / 2, hd = c.depth / 2, p = R.hover;
        if (c.shape === 'profile') { try { const e = A.ed(); o.walls.push(...sectionLoops(memberSpec(c, new ModelWriter(e.W, e.api, e.mid))).map((l) => l.map((q) => [p[0] + q[0], p[1] + q[1]]))); } catch (err) { /* no such profile */ } }
        else if (c.shape === 'steel') { try { o.walls.push(sectionLoops(memberSpec(c))[0].map((q) => [p[0] + q[0], p[1] + q[1]])); } catch (err) { /* not in the catalogue */ } }
        else if (c.shape === 'round') { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([p[0] + hw * Math.cos(a), p[1] + hw * Math.sin(a)]); } o.walls.push(pts); }
        else o.walls.push([[p[0] - hw, p[1] - hd], [p[0] + hw, p[1] - hd], [p[0] + hw, p[1] + hd], [p[0] - hw, p[1] + hd]]);
        o.snap = A.snapAt(p, null);
      }
    },
    /** MW.45 Create similar: the picked column as the reader gives it, and the Column tool taking a column's settings. */
    similarSource(it) { const c = it?.kind === 'column' ? R.cols.find((x) => x.guid === it.guid) : null; return c ? { ...c, kind: 'column' } : null; },
    applySimilar(s) { Object.assign(R.col, s); bindRows(); A.drawOverlay(); },
    pick(key) {
      const gx = axisByKey(key);
      if (gx) return { kind: 'grid', guid: 'grid:' + gx.tag, tag: gx.tag, label: t('model.grid.line', { tag: gx.tag }) };
      const k = A.kb(), c = R.cols.find((x) => k + x.id === key);
      return c ? { kind: 'column', guid: c.guid, label: t('model.col') } : null;
    },
    props(items, kit) {
      const F = kit.len || L;   // 0.13 MU.3: the picked element's own units
      if (items.every((x) => x.kind === 'grid')) return gridProps(items, kit);
      if (!items.every((x) => x.kind === 'column')) return null;
      const cs = items.map((x) => R.cols.find((c) => c.guid === x.guid)).filter(Boolean);
      if (!cs.length) return null;
      const one = cs.length === 1, c0 = cs[0];
      const run = (ch) => { const ops = cs.map((c) => changeColumn(c.guid, ch)); A.commit((ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: A.mergeJournals(r.journal, r2.journal) } : r2; } return r; }, kit.one(t('model.col'))); };
      // 0.9 D9.1: several columns that differ show an empty field ("Mixed"), never the first one's value
      const sameShape = cs.every((c) => c.shape === c0.shape), same = (f) => cs.every((c) => Math.abs(f(c) - f(c0)) < 0.5);
      const shapeOpts = [['rect', t('model.col.rect')], ['round', t('model.col.round')], ['steel', t('struct.col.steel')]];
      // 0.12 FX.478: to a steel section (the one it had, else W10X49) and back to concrete (12" square when it was steel)
      kit.field(t('model.col.shape'), kit.select(sameShape ? shapeOpts : [['', t('model.prop.mixed')], ...shapeOpts], sameShape ? c0.shape : '', 'data-mp-colshape', (v) => {
        if (v === 'steel') run({ shape: 'steel', section: sectionRecord(c0.section)?.name || 'W10X49', material: 'steel' });
        else if (v) runEach((c) => (c.shape === 'steel' ? { shape: v, section: '', material: 'concrete', width: COLUMN_DEFAULTS.width, depth: COLUMN_DEFAULTS.depth } : { shape: v }));
      }));
      const steelAll = sameShape && c0.shape === 'steel';
      if (steelAll) {
        const fam = familyOf(c0.section), sameSec = cs.every((c) => c.section === c0.section), sizes = sectionNames(fam).map((n) => [n, sectionLabel(n)]);
        kit.field(t('struct.section.family'), kit.select(sectionFamilies().map((f) => [f.id, f.id + ' (' + f.source.toUpperCase() + ')']), fam, 'data-mp-colfamily', (v) => run({ section: firstOf(v) })));
        kit.field(t('struct.section'), kit.select(sameSec ? sizes : [['', t('model.prop.mixed')], ...sizes], sameSec ? sectionRecord(c0.section)?.name : '', 'data-mp-colsection', (v) => { if (v) run({ section: v }); }));
      } else if (cs.every((c) => c.shape !== 'steel')) {
        const sameMat = cs.every((c) => c.material === c0.material), mats = [['concrete', t('struct.mat.concrete')], ['timber', t('struct.mat.timber')]];
        kit.field(t('struct.col.material'), kit.select(sameMat ? mats : [['', t('model.prop.mixed')], ...mats], sameMat ? c0.material : '', 'data-mp-colmaterial', (v) => { if (v) run({ material: v }); }));
      }
      if (!steelAll) kit.field(t(!sameShape ? 'model.col.size' : c0.shape === 'round' ? 'model.col.diameter' : 'model.col.width'), kit.lenInput(cs.every((c) => Math.abs(c.width - c0.width) < 0.5) ? c0.width : NaN, 'data-mp-colwidth', (mm) => run({ width: mm }), { min: 50 }));
      if (sameShape && c0.shape === 'rect') kit.field(t('model.col.depth'), kit.lenInput(cs.every((c) => Math.abs(c.depth - c0.depth) < 0.5) ? c0.depth : NaN, 'data-mp-coldepth', (mm) => run({ depth: mm }), { min: 50 }));
      const above = A.S.data.levels[A.S.data.levels.findIndex((l) => l.id === c0.storey) + 1];
      const sameTop = cs.every((c) => !!c.topLevel === !!c0.topLevel);
      const topOpts = [['level', t('model.col.top.level')], ['fixed', t('model.col.top.fixed')]];
      // each column keeps its own level: "to the level above" means the level above ITS level; a fixed height keeps its own height
      const topOf = (c) => { const i = A.S.data.levels.findIndex((l) => l.id === c.storey); return A.S.data.levels[i + 1] || null; };
      const runEach = (chOf) => { const ops = cs.map((c) => changeColumn(c.guid, chOf(c))); A.commit((ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: A.mergeJournals(r.journal, r2.journal) } : r2; } return r; }, kit.one(t('model.col'))); };
      kit.field(t('model.col.top'), kit.select(sameTop ? topOpts : [['', t('model.prop.mixed')], ...topOpts], sameTop ? (c0.topLevel ? 'level' : 'fixed') : '', 'data-mp-coltop', (v) => { if (v) runEach((c) => (v === 'level' && topOf(c) ? { topLevel: topOf(c).guid, topOffset: 0 } : { topLevel: '', height: c.h })); }));
      // Height: typed once, every picked column ends up that tall (one following its level gets the offset that makes it so)
      kit.field(t('model.col.height'), kit.lenInput(same((c) => c.h) ? c0.h : NaN, 'data-mp-colheight', (mm) => runEach((c) => (c.topLevel ? { topOffset: c.topOffset + mm - c.h } : { height: mm })), { min: 300 }));
      // 0.12 FX.478: where the column starts (from its level; negative = below it) and, under a level, how far its top is from it
      {   // MW.516: Base: At the level | On the ground (the base is the finished ground under the column, kept right when the ground changes)
        const sameG = cs.every((c) => !!c.onGround === !!c0.onGround), baseOpts = [['level', t('model.col.base.level')], ['ground', t('model.col.base.ground')]];
        kit.field(t('model.col.base'), kit.select(sameG ? baseOpts : [['', t('model.prop.mixed')], ...baseOpts], sameG ? (c0.onGround ? 'ground' : 'level') : '', 'data-mp-colbasemode', (v) => { if (v) run({ onGround: v === 'ground' }); }));
      }
      kit.field(t('struct.col.baseoffset'), kit.lenInput(same((c) => c.baseOffset || 0) ? (c0.baseOffset || 0) : NaN, 'data-mp-colbase', (mm) => run({ baseOffset: mm, onGround: false }), { any: true }));
      if (sameTop && c0.topLevel) kit.field(t('struct.col.topoffset'), kit.lenInput(same((c) => c.topOffset || 0) ? (c0.topOffset || 0) : NaN, 'data-mp-coltopoffset', (mm) => run({ topOffset: mm }), { any: true }));
      if (one) kit.rows.push(el('dt', {}, t('model.col.at')), el('dd', {}, F(c0.at[0]) + ', ' + F(c0.at[1])));
      if (one && c0.typeName) kit.rows.push(el('dt', {}, t('struct.sch.type')), el('dd', { 'data-mp-coltype': '' }, c0.typeName));
      return { title: one ? t('model.col') : t('model.elements', { n: cs.length }) };
    },
    remove(items) {
      const g = items.filter((x) => x.kind === 'column').map((x) => x.guid), tags = items.filter((x) => x.kind === 'grid').map((x) => x.tag);
      const a = g.length ? removeColumns(g) : null, b = tags.length ? removeGridAxes(tags) : null;
      if (a && b) return (ed) => { const r1 = a(ed), r2 = b(ed); return { ...r2, journal: A.mergeJournals(r1.journal, r2.journal) }; };
      return a || b;
    },
    // FX.611: grips on a picked line, and Shift + drag for a window / crossing pick (left to right: wholly inside, right to left: touching)
    down(p, e) {
      if (A.S.tool !== 'select') return false;
      const ax = oneAxis();
      if (ax) {
        const tol = A.pv().pxToMm(9), grips = [{ end: 'a', p: ax.a }, { end: 'b', p: ax.b }, { end: 'mid', p: midOf(ax) }];
        const g = grips.find((x) => Math.hypot(p[0] - x.p[0], p[1] - x.p[1]) <= tol);
        if (g) { A.tracker?.clear(); D = { kind: 'grip', tag: ax.tag, end: g.end, from: p, at: null }; A.host.status(t(g.end === 'mid' ? 'model.grid.grip.mid' : 'model.grid.grip.end')); return true; }
      }
      // m-1711: or a plain left drag, when Settings › BimCraft says a drag on empty space selects (mouse and pen; a finger still pans); Ctrl adds to the pick
      const byDrag = dragSelect() && e && e.pointerType !== 'touch' && !e.shiftKey;
      if (((e?.shiftKey && !(e.ctrlKey || e.metaKey)) || byDrag) && A.pv().hit(e.clientX, e.clientY) === null) { D = { kind: 'window', from: p, to: p }; return true; }
      return false;
    },
    drag(p, e) {
      if (!D) return;
      if (D.kind === 'window') { D.to = p; return; }
      const ax = allAxes().find((x) => x.own && x.tag === D.tag);
      if (ax) D.at = gripAt(ax, p, e);
    },
    up(p, e, { moved, cancel }) {
      const d = D; D = null;
      if (d?.kind === 'grip') A.tracker?.clear();   // the tracking points last for one drag
      if (!d || cancel || moved <= 4) return;
      if (d.kind === 'window') { windowPick(d.from, p, !!(e?.ctrlKey || e?.metaKey)); return; }
      if (!d.at) return;
      if (Math.hypot(d.at.b[0] - d.at.a[0], d.at.b[1] - d.at.a[1]) < 10) { A.host.status(t('model.err.grid.short'), true); return; }
      A.commit(changeGridAxis(d.tag, { a: d.at.a, b: d.at.b, storey: levelGuid() }), { label: t('model.grid'), verb: t('model.verb.moved') });
    },
  });
  if (typeof window !== 'undefined') window.bimcraftGrids = { state: R, api: A, pickedAxes, moveAxes: (d, copy, meta = null, wrap = null) => { const p = pickedAxes(), tags = p.length ? p.map((x) => x.tag) : (meta ? window.bimcraftGrids.lastAxes || [] : []); if (!tags.length) return false; window.bimcraftGrids.lastAxes = tags; const storey = levelGuid(), make = (v) => moveGridAxes(tags.map((tag) => ({ tag, d: v })), { storey, copy }); A.commit(wrap ? wrap(make) : make(d), meta || { label: t('model.grid'), verb: t(copy ? 'model.verb.copied' : 'model.verb.moved') }); return true; }, neighbourDims };   // for tests
  return { state: R };
}
