/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-trace-ui.js — from a traced drawing to walls, on the plan (0.6 DF.23, session `bim-draw`), through model-ui.js
 * `extend()`. Build › From a drawing… `[data-trace-open]` opens a dialog `[data-trace-dialog]`: the drawings kept on this
 * level (each with Remove), then "Choose a drawing…" (DWG or DXF, read by bimcraft.js's own readers: cc-dwg in a worker,
 * dxf-model.js) → its layers (tick the walls' layers), how the lines are drawn (both faces / centre lines / one face, walls to
 * its left or right), the wall type and top, its blocks (each a door or window type, or left out), its units, where it goes
 * (its own coordinates, or its lower-left corner on the plan's origin) and "Keep the drawing as an underlay" — with a running
 * count of the walls, doors and windows it will make. Make → model-trace.js traceDrawing (one undo step).
 * Every level's plan draws its underlays as thin lines (scene.below). Test hook: window.bimcraftTrace = { state, open, parts }.
 * 0.13 FX.884 (model-underlay.js): the Draw tools snap to a shown underlay's ends, middles, lines, crossings and points; it is shown
 * and hidden from the model tree, the Project Browser (Drawings under the plans) and a view's settings; a DWG or DXF dropped on a plan
 * offers "under the plan" (no walls) or "open the drawing"; Where it goes adds survey coordinates; Move or turn… [data-trace-place]
 * moves it by numbers or by points clicked on the plan (tool 'underlayplace').
 */
import { drawingParts, wallsFromLines, openingsFromInserts, traceDrawing, readUnderlays, removeUnderlays, moveUnderlay } from './model-trace.js';
import { underlayParts, underlayIndex, mapPlacement, shift, place, placeFlat, boundsOf, insUnitMm, US_FOOT_MM } from './model-underlay.js';
import { readGeoref } from './ifc-geo.js';
import { explodeUnderlay, packDetail, MAX_ITEMS } from './drafting-explode.js';   // MW.657
import { WALL_TYPES, wallType, typeThickness } from './model-walls.js';
import { DOOR_TYPES, WINDOW_TYPES, openingTypeName } from './model-openings.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { el } from './ui-util.js';
import { createPlans } from './model-plans-ui.js';   // 0.7 DC.116 (session trace): a PDF or a scan, page by page, one level each

const UNIT_CHOICES = [['', null], ['mm', 1], ['cm', 10], ['m', 1000], ['in', 25.4], ['ft', 304.8], ['ftUS', US_FOOT_MM], ['km', 1e6]];
const FAR_MM = 1e7;   // 10 km from the model's origin: not where a building is drawn
const CSS = `
.bc-trace { width: min(34rem, calc(100vw - 2rem)); }
.bc-trace fieldset { border: 0; padding: 0; margin: .5rem 0; display: grid; gap: .3rem; }
.bc-trace legend { float: none; width: auto; font-size: var(--fs-sm, .875rem); font-weight: 600; margin: 0 0 .2rem; padding: 0; }
.bc-trace-row { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; font-size: var(--fs-sm, .875rem); }
.bc-trace-row > span:first-of-type { min-width: 8rem; }
.bc-trace-row .select-cc { max-width: 16rem; }
.bc-trace-list { list-style: none; padding: 0; margin: 0 0 .5rem; display: grid; gap: .3rem; }
.bc-trace-list li { display: flex; gap: .5rem; align-items: center; justify-content: space-between; }
`;

export function mountTrace(modelUi, o) {
  if (!document.getElementById('bc-trace-css')) { const st = el('style', { id: 'bc-trace-css' }); st.textContent = CSS; document.head.append(st); }
  // cache: what the file's points read to (readUnderlays); segs / index: the drawn list and the snap grid of each; placing: Move or turn by points
  const R = { underlays: [], cache: new Map(), segs: new Map(), index: new Map(), parts: null, file: null, seen: '', placing: null, hover: null };
  let A = null, plans = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  function read() {
    if (!A.ed()) { R.underlays = []; return; }
    try { R.underlays = readUnderlays(W(), R.cache); } catch (e) { R.underlays = []; }
  }
  const keyOf = (u) => A.kb() + u.id;
  const treeHidden = (u) => !!A.host.viewer()?.vis?.hidden.has(keyOf(u));
  /** Is it drawn in the view shown? Not when hidden by the tree or the Hide button, by the view's Annotations switch, or one by one in its settings. */
  function visible(u) {
    if (treeHidden(u)) return false;
    const r = A.viewRange();
    return !r?.hiddenGuids?.has?.(u.guid) && ![...(r?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation');
  }
  const here = () => R.underlays.filter((u) => u.storey === A.S.level);
  /** The nearest of every shown underlay's ends, middles, lines and points (model-tools.js snapPoint's `near`). */
  function snapNear(p, tol) {
    const out = { pts: [], segs: [] };
    here().forEach((u, n) => {
      if (!visible(u) || R.placing?.skip === u.guid) return;
      let near = R.index.get(u.key);
      if (!near) { near = underlayIndex(u); R.index.set(u.key, near); }
      const r = near(p, tol);
      for (const q of r.pts) out.pts.push(q);
      for (const sg of r.segs) out.segs.push({ ...sg, src: n + ':' + sg.src });
    });
    return out;
  }
  /** The tree or the Hide button changed what is shown: draw the plan again, tick the browser's boxes. */
  function visChanged() {
    if (!A) return;
    const now = R.underlays.map((u) => (treeHidden(u) ? '0' : '1')).join('');
    for (const c of A.root.querySelectorAll('[data-pb-drawingshow]')) { const u = R.underlays.find((x) => x.guid === c.dataset.pbDrawingshow); if (u) c.checked = !treeHidden(u); }
    if (now === R.seen) return;
    R.seen = now;
    if (A.S.on && A.S.data && !A.S.reloading) A.buildScene();
  }

  async function open({ file = null, underlayOnly = false } = {}) {
    const dlg = el('dialog', { className: 'bc-dialog bc-trace', 'aria-labelledby': 'bc-trace-h', 'data-trace-dialog': '' });
    const body = el('div', { 'data-trace-body': '' });
    const close = () => dlg.close();
    const kept = underlayOnly ? [] : here();
    const list = el('ul', { className: 'bc-trace-list', 'data-trace-underlays': '' }, ...kept.map((u) => el('li', {}, el('span', {}, u.name || u.source),
      el('span', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-trace-explode': u.guid, title: t('model.trace.explode.title', { n: MAX_ITEMS }), onClick: () => { close(); explode(u); } }, t('model.trace.explode')), ' ',
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-trace-place': u.guid, onClick: () => { close(); placeDialog(u); } }, t('model.trace.place')), ' ',
        el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-trace-remove': u.guid, onClick: () => { close(); remove(u); } }, t('model.trace.remove'))))));
    const pick = el('input', { type: 'file', accept: '.dwg,.dxf,.pdf,.png,.jpg,.jpeg,.tif,.tiff', hidden: true, 'data-trace-file': '' });
    const choose = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-trace-choose': '', onClick: () => pick.click() }, t('model.trace.choose'));
    pick.addEventListener('change', async () => { if (pick.files[0]) await load(pick.files[0], body, dlg, underlayOnly); });
    dlg.append(el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-trace-h' }, t(underlayOnly ? 'model.trace.attach.title' : 'model.trace.title')),
      el('p', { className: 'bc-muted' }, t(underlayOnly ? 'model.trace.attach.lede' : 'model.trace.lede')),
      underlayOnly ? null : el('p', { className: 'bc-muted' }, t('model.trace.plans.lede')),
      kept.length ? el('div', {}, el('h3', { className: 'bc-sub' }, t('model.trace.kept')), list) : null,
      underlayOnly ? pick : el('p', {}, choose, pick), body,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    if (file) await load(file, body, dlg, underlayOnly);
    return dlg;
  }
  const remove = (u) => A.commit(removeUnderlays([u.guid]), { label: u.name, verb: t('model.verb.deleted') });
  /** MW.657: the drawing's linework, words and hatches as drafting items of the plan shown (the drawing stays under it). */
  function explode(u) {
    const view = globalThis.bimcraftViews?.api?.viewKey?.(), level = levelGuid();
    if (!view || !level) return;
    let r = null;
    const make = explodeUnderlay({ guid: u.guid, view, level });
    A.commit((ed) => { r = make(ed); return r; }, { label: u.name, verb: t('model.verb.exploded') });
    if (!r) return;
    A.host.status(t('model.trace.exploded', { n: r.items, w: r.texts, name: u.name })
      + (r.cut ? ' ' + t('model.trace.explode.cut', { n: r.cut, max: MAX_ITEMS }) : '') + (r.short ? ' ' + t('model.trace.explode.short', { n: r.short }) : '')
      + (u.detail ? '' : ' ' + t('model.trace.explode.old')), !!r.cut, true);
  }

  /** Read the chosen drawing and show its choices. */
  async function load(file, body, dlg, underlayOnly = false) {
    if (!/\.(dwg|dxf)$/i.test(file.name)) { plans ||= createPlans(A, { root: A.root.closest('main') || A.root }); return plans.load(file, body, dlg); }   // a PDF or a scan: DC.116
    body.replaceChildren(el('p', { className: 'bc-muted' }, t('model.trace.reading', { name: file.name })));
    let model;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      model = await o.readDrawing(bytes, /\.dxf$/i.test(file.name) ? 'dxf' : 'dwg');
    } catch (e) { body.replaceChildren(el('p', { className: 'bc-input-err', role: 'alert' }, t('model.trace.unread', { why: e.message || e }))); return; }
    R.file = file; R.model = model;
    // 0.10 BK.8 (units on import): a drawing that states no units is asked about before its lines are read as walls (the shell's one
    // dialog, remembered per file); it was read as millimeters. The Drawing units list below still changes it.
    let unitMm = 0;
    if (!insUnitMm(model.header?.INSUNITS) && window.ccImportUnits) {
      const a = await window.ccImportUnits.resolve({ file, format: /\.dxf$/i.test(file.name) ? 'DXF' : 'DWG', stated: null, choices: ['mm', 'cm', 'm', 'in', 'ft'], say: (s) => A.host.status(s) });
      if (!a) { body.replaceChildren(el('p', { className: 'bc-input-err', role: 'alert' }, t('model.trace.nounits', { name: file.name }))); return; }
      unitMm = UNIT_CHOICES.find((c) => c[0] === a.unit)?.[1] || 0;
    }
    render(body, dlg, unitMm, underlayOnly);
  }

  /** The model's map conversion as a drawing → plan transform for this level, or null when the file has none. */
  function surveyPlacement(near) {
    try { const ed = A.ed(); return mapPlacement(readGeoref(ed.api, ed.mid), A.storeyMatrix(A.S.level), near); } catch (e) { return null; }
  }

  function render(body, dlg, unitMm, underlayOnly = false) {
    const parts = R.parts = drawingParts(R.model, { unitMm });
    const under = underlayParts(R.model, { unitMm: parts.unitMm });
    const bounds = parts.bounds || boundsOf(under), all = boundsOf(under) || bounds;
    const survey = all ? surveyPlacement([all.x0, all.y0]) : null;
    const far = !!all && Math.hypot(all.x0, all.y0) > FAR_MM;
    const units = A.units(), L = (mm) => fmtLen(mm, units);
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
    // layers: the walls' layers ticked when their names say so
    const layerBoxes = parts.layers.filter((l) => l.segs).map((l) => {
      const cb = el('input', { type: 'checkbox', checked: /wall|mur|muro|wand|partition/i.test(l.name), 'data-trace-layer': l.name });
      return el('label', { className: 'bc-trace-row' }, cb, ' ', el('span', {}, l.name), ' ', el('span', { className: 'bc-sub' }, t('model.trace.lines', { n: l.segs }) + (l.curved ? ' ' + t('model.trace.curved', { n: l.curved }) : '')));
    });
    const how = el('select', { className: 'select-cc', 'data-trace-mode': '' }, ...['pairs', 'center', 'left', 'right'].map((m) => el('option', { value: m }, t('model.trace.mode.' + m))));
    const wt = el('select', { className: 'select-cc', 'data-trace-type': '' }, ...WALL_TYPES.map((x) => el('option', { value: x.key }, t('model.wt.' + x.key) + ' (' + L(typeThickness(x)) + ')')));
    const above = A.levelAbove();
    const top = el('select', { className: 'select-cc', 'data-trace-top': '' }, el('option', { value: 'level', disabled: !above }, t('model.wall.top.level')), el('option', { value: 'fixed', selected: !above }, t('model.wall.top.fixed')));
    const unitSel = el('select', { className: 'select-cc', 'data-trace-units': '' }, ...UNIT_CHOICES.map(([k, mm]) => el('option', { value: k, selected: k ? mm === unitMm : !unitMm }, k ? unitLabel(mm) : t('model.trace.units.auto', { u: unitLabel(parts.unitMm) }))));
    unitSel.addEventListener('change', () => { const c = UNIT_CHOICES.find((x) => x[0] === unitSel.value); render(body, dlg, c?.[1] || 0, underlayOnly); });
    const where = el('select', { className: 'select-cc', 'data-trace-where': '' }, el('option', { value: 'own' }, t('model.trace.where.own')), el('option', { value: 'origin' }, t('model.trace.where.origin')),
      survey ? el('option', { value: 'map' }, t('model.trace.where.map')) : null);
    where.value = far ? (survey ? 'map' : 'origin') : 'own';
    const farNote = el('p', { className: 'bc-muted', 'data-trace-far': '' });
    const keep = el('input', { type: 'checkbox', checked: true, 'data-trace-underlay': '' });
    const types = [['', t('model.trace.block.skip')], ...DOOR_TYPES.map((x) => [x.key, openingTypeName(x)]), ...WINDOW_TYPES.map((x) => [x.key, openingTypeName(x)])];
    const blockRows = parts.blocks.map((b) => {
      const guess = /door|puerta|tür|porte|\bdr\b/i.test(b.name) ? 'door-single' : /win|ventana|fenster|fen[eê]tre/i.test(b.name) ? 'win-casement' : '';
      const s = el('select', { className: 'select-cc', 'data-trace-block': b.name }, ...types.map(([k, label]) => el('option', { value: k, selected: k === guess }, label)));
      return el('label', { className: 'bc-trace-row' }, el('span', {}, b.name + ' (' + b.count + ')'), ' ', s);
    });
    const count = el('p', { className: 'bc-sub', 'data-trace-count': '', role: 'status' });
    const holds = el('p', { className: 'bc-sub', 'data-trace-holds': '' }, keptText(under));
    const make = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-trace-make': '' }, t(underlayOnly ? 'model.trace.attach' : 'model.trace.make'));
    /** What the choices make now. */
    const plan = () => {
      const layers = underlayOnly ? [] : [...body.querySelectorAll('[data-trace-layer]')].filter((x) => x.checked).map((x) => x.dataset.traceLayer);
      let segs = layers.flatMap((l) => parts.segs.get(l) || []);
      const T = where.value === 'map' && survey ? survey : where.value === 'origin' && bounds ? shift(-bounds.x0, -bounds.y0) : shift(0, 0);
      const mv = (s) => placeFlat(T, s);
      segs = segs.map(mv);
      const type = wallType(wt.value), tt = typeThickness(type);
      const r = wallsFromLines(segs, { mode: how.value, t: tt, maxT: Math.max(600, tt * 2) });
      if (how.value !== 'pairs') for (const x of r.walls) x.t = tt;
      const map = {};
      if (!underlayOnly) for (const s of body.querySelectorAll('[data-trace-block]')) if (s.value) map[s.dataset.traceBlock] = { typeKey: s.value };
      const turn = Math.atan2(T.b, T.a) * 180 / Math.PI;
      const boxOf = (b) => { const q = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => place(T, x, y)); return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))]; };
      const ins = parts.inserts.map((i) => { const [x, y] = place(T, i.x, i.y); return { ...i, x, y, rot: i.rot + turn, box: i.box && boxOf(i.box) }; });
      const ops = openingsFromInserts(ins, map, r.walls);
      let underlay = null;
      if ((underlayOnly || keep.checked) && (under.lines.length || under.curves.length || under.points.length)) {
        underlay = { name: R.file.name, units: unitCode(parts.unitMm), lines: under.lines.map(mv), curves: under.curves.map(mv), points: under.points.map((q) => place(T, q[0], q[1])),
          detail: packDetail(under, (q) => place(T, q[0], q[1]), mv, turn) };
      }
      return { walls: r.walls, left: r.left.length, openings: ops, underlay, typeKey: type.key, layers };
    };
    const update = () => {
      const p = plan();
      count.textContent = underlayOnly ? '' : t('model.trace.will', { w: p.walls.length, o: p.openings.length }) + (p.left ? ' ' + t('model.trace.left', { n: p.left }) : '');
      farNote.textContent = far && where.value === 'own' ? t('model.trace.far', { d: Math.round(Math.hypot(all.x0, all.y0) / 1e6) }) : '';
      holds.hidden = !underlayOnly && !keep.checked;
      make.disabled = !p.walls.length && !p.underlay;
    };
    body.replaceChildren(
      el('p', {}, el('strong', {}, R.file.name), ' ', el('span', { className: 'bc-sub' }, t('model.trace.size', { w: bounds ? L(bounds.x1 - bounds.x0) : '?', h: bounds ? L(bounds.y1 - bounds.y0) : '?' }))),
      field(t('model.trace.units'), unitSel),
      underlayOnly ? '' : el('fieldset', {}, el('legend', {}, t('model.trace.layers')), ...(layerBoxes.length ? layerBoxes : [el('p', { className: 'bc-muted' }, t('model.trace.nolines'))])),
      ...(underlayOnly ? [] : [field(t('model.trace.mode'), how), field(t('model.wall.type'), wt), field(t('model.wall.top'), top)]),
      !underlayOnly && parts.blocks.length ? el('fieldset', {}, el('legend', {}, t('model.trace.blocks')), ...blockRows) : '',
      field(t('model.trace.where'), where), farNote,
      underlayOnly ? '' : el('label', { className: 'bc-trace-row' }, keep, ' ', t('model.trace.underlay')),
      holds, count, el('p', {}, make));
    body.onchange = update;
    update();
    make.addEventListener('click', () => {
      const p = plan();
      dlg.close();
      const hgt = A.S.data.levels.find((l) => l.id === A.S.level)?.height || 3000;
      A.commit(traceDrawing({ storey: levelGuid(), walls: p.walls, openings: p.openings, typeKey: p.typeKey, topLevel: top.value === 'level' && above ? above.guid : '', height: hgt, underlay: p.underlay }),
        { label: R.file.name, verb: t('model.verb.made') });
      const cut = p.underlay && under.cut ? ' ' + t('model.trace.cut', { n: under.cut }) : '';
      if (!p.walls.length && !p.openings.length) A.host.status(t('model.trace.attached', { name: R.file.name }) + cut, !!cut, true);
      else A.host.status(t('model.trace.done', { w: p.walls.length, o: p.openings.length, name: R.file.name }) + ' ' + t('verify.recognised') + cut, false, true);   // 0.10 BK.64
      if (underlayOnly) { R.fitAfter = boundsOf(p.underlay); frame(R.fitAfter); }   // bring the drawing into view, wherever it landed
    });
  }
  /** Show these plan bounds, and keep them (the view is not framed again as if nobody had moved it). */
  function frame(bb) { const pv = A.pv(); if (!pv || !bb) return; pv.fit(bb); pv.userMoved = true; }
  const unitCode = (mm) => (UNIT_CHOICES.find((x) => x[1] && Math.abs(x[1] - mm) < 1e-9)?.[0]) || String(mm) + ' mm';
  const unitLabel = (mm) => { const c = unitCode(mm); return c === 'ftUS' ? t('model.trace.unit.ftus') : c; };
  /** What the underlay will hold, what it leaves out, and what is past its size limit. */
  function keptText(u) {
    const left = ['text', 'hatch', 'dimension', 'xref', 'off', 'other'].filter((k) => u.left[k]).map((k) => t('model.trace.skip.' + k, { n: u.left[k] }));
    return t('model.trace.holds', { l: u.lines.length, c: u.curves.length, p: u.points.length })
      + (left.length ? ' ' + t('model.trace.skipped', { list: left.join(', ') }) : '') + (u.left.text || u.left.hatch || u.left.dimension ? ' ' + t('model.trace.explodable') : '') + (u.cut ? ' ' + t('model.trace.cut', { n: u.cut }) : '');
  }

  /** A DWG or DXF dropped while a plan is showing. True: dealt with here (attached, or put down); false: open it as a drawing. */
  async function offerDrop(file) {
    if (!modelUi.planRect() || !A.ed()) return false;
    const lv = A.S.data?.levels.find((l) => l.id === A.S.level);
    const choice = await new Promise((done) => {
      const dlg = el('dialog', { className: 'bc-dialog bc-trace', 'aria-labelledby': 'bc-drop-h', 'data-trace-drop': '' },
        el('form', { method: 'dialog' },
          el('h2', { className: 'bc-h', id: 'bc-drop-h' }, file.name),
          el('p', {}, t('model.trace.drop.text', { level: lv?.name || '' })),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'attach', 'data-trace-drop-attach': '' }, t('model.trace.drop.attach')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'open', 'data-trace-drop-open': '' }, t('model.trace.drop.open')),
            el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
      dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue || 'cancel'); });
      A.root.append(dlg);
      dlg.showModal();
    });
    if (choice === 'open') return false;
    if (choice === 'attach') await open({ file, underlayOnly: true });
    return true;
  }

  // ---- move and turn, afterwards ----
  function placeDialog(u) {
    modelUi.ensurePlan(u.storey);
    const units = A.units(), L = (mm) => fmtLen(mm, units);
    const input = (key, value) => el('input', { type: 'text', className: 'bc-input', ['data-ul-' + key]: '', value });
    const dx = input('dx', L(0)), dy = input('dy', L(0)), ang = input('angle', '0');
    const err = el('p', { className: 'bc-input-err', role: 'alert' });
    const dlg = el('dialog', { className: 'bc-dialog bc-trace', 'aria-labelledby': 'bc-ul-h', 'data-ul-dialog': '' });
    const button = (key, label, fn, primary = false) => el('button', { type: 'button', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', ['data-ul-' + key]: '', onClick: fn }, label);
    const field = (label, i) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), i);
    const apply = () => {
      const x = parseLen(dx.value, units), y = parseLen(dy.value, units), a = Number(String(ang.value).replace(',', '.').replace('°', ''));
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(a)) { err.textContent = lenWhy(t); return; }
      dlg.close();
      const bb = boundsOf(u);
      if (x || y || a) move(u, { dx: x, dy: y, angle: a, about: bb ? [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2] : null });
    };
    const pick = (mode) => { dlg.close(); startPlacing(u, mode); };
    dlg.append(el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-ul-h' }, t('model.trace.place.title', { name: u.name || u.source })),
      field(t('model.trace.place.dx'), dx), field(t('model.trace.place.dy'), dy), field(t('model.trace.place.angle'), ang), err,
      el('p', { className: 'bc-lib-actions' }, button('apply', t('model.trace.place.apply'), apply, true), button('pickmove', t('model.trace.place.pickmove'), () => pick('move')), button('pickturn', t('model.trace.place.pickturn'), () => pick('turn')),
        el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('model.gp.cancel')))));
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
  }
  const move = (u, change) => A.commit(moveUnderlay(u.guid, change), { label: u.name || u.source, verb: t('model.verb.changed') });
  const placeHint = () => { const c = R.placing, h = A.root.querySelector('[data-model-hint]'); if (h && c) h.textContent = t('model.hint.underlay.' + c.mode + c.pts.length); };
  function startPlacing(u, mode) {
    if (!A.S.on) return;
    A.setTool('underlayplace');
    R.placing = { guid: u.guid, mode, pts: [], skip: null };
    placeHint();
  }
  /** Move: a point of the drawing, then where it goes. Turn: the center, a point of the drawing, then where that point's direction goes. */
  function placeClick(p, e) {
    const c = R.placing, u = c && R.underlays.find((x) => x.guid === c.guid);
    if (!u) { A.setTool('select'); return; }
    const q = A.snapAt(p, e).p;
    if (c.pts.length && Math.hypot(q[0] - c.pts[0][0], q[1] - c.pts[0][1]) < 1e-6) return;
    c.pts.push(q);
    c.skip = c.mode === 'move' || c.pts.length > 1 ? c.guid : null;   // the target never snaps to the drawing being moved
    if (c.pts.length < (c.mode === 'move' ? 2 : 3)) { placeHint(); return; }
    const [a, b, d] = c.pts;
    A.setTool('select');   // before the change: nothing redraws while the model rebuilds
    if (c.mode === 'move') move(u, { dx: b[0] - a[0], dy: b[1] - a[1] });
    else move(u, { angle: (Math.atan2(d[1] - a[1], d[0] - a[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) * 180 / Math.PI, about: a });
  }

  /** The Project Browser's group (views-ui.js): each drawing with its level, a Shown box, Move or turn and Remove. */
  function underlayGroups({ group, icon }) {
    read();
    if (!R.underlays.length) return null;
    const rows = R.underlays.map((u) => {
      const show = el('input', { type: 'checkbox', 'data-pb-drawingshow': u.guid, 'aria-label': t('model.pb.drawing.show', { name: u.name }), title: t('model.pb.drawing.show', { name: u.name }) });
      show.checked = !treeHidden(u);
      show.addEventListener('change', () => { o.setShown(keyOf(u), show.checked); visChanged(); });
      const act = (key, label, ic, fn) => el('button', { type: 'button', className: 'bc-pb-ic btn-icon-cc', ['data-pb-drawing' + key]: u.guid, title: label, 'aria-label': label, onClick: fn }, icon(ic));
      return el('li', { 'data-pb-drawing': u.guid }, show,
        el('button', { type: 'button', className: 'bc-pb-go', title: u.name, onClick: () => { if (modelUi.ensurePlan(u.storey)) frame(boundsOf(u)); } }, u.name || u.source),
        el('span', { className: 'bc-pb-tag' }, A.S.data?.levels.find((l) => l.id === u.storey)?.name || ''),
        act('place', t('model.trace.place'), 'bi-arrows-move', () => placeDialog(u)),
        act('remove', t('model.trace.remove'), 'bi-trash', () => remove(u)));
    });
    return [group('drawings', t('model.pb.drawings'), rows.length, rows)];
  }

  A = modelUi.extend({
    tools: ['underlayplace'],
    hint: () => 'model.hint.underlay.move0',
    typed: () => false,
    refresh() { read(); R.seen = R.underlays.map((u) => (treeHidden(u) ? '0' : '1')).join(''); },
    settled() { if (R.fitAfter) { frame(R.fitAfter); R.fitAfter = null; } },
    scene(sc) {
      const k = A.kb();
      for (const u of here()) {
        if (!visible(u)) continue;
        let segs = R.segs.get(u.key);
        if (!segs) { segs = []; for (const f of u.lines) for (let i = 0; i + 3 < f.length; i += 2) segs.push(f[i], f[i + 1], f[i + 2], f[i + 3]); R.segs.set(u.key, segs); }
        sc.below.push({ key: k + u.id, segs, pts: u.points });
      }
    },
    snapCtx(ctx) { if (here().length) ctx.near = snapNear; },
    underlayGroups,
    underlaysOn: (levelId) => R.underlays.filter((u) => u.storey === levelId),
    move(p, e) { R.hover = A.snapAt(p, e).p; },
    click: placeClick,
    escape() { if (A.S.tool !== 'underlayplace') return false; R.placing = null; A.setTool('select'); return true; },
    toolChanged(name) { if (name !== 'underlayplace') R.placing = null; R.hover = null; },
    overlay(ov) {
      const c = R.placing;
      if (A.S.tool !== 'underlayplace' || !c) return;
      if (R.hover) ov.snap = { p: R.hover, kind: 'end' };
      for (const p of c.pts) ov.points.push(p);
      if (c.pts.length && R.hover) ov.lines.push([c.pts[0][0], c.pts[0][1], R.hover[0], R.hover[1]]);
      if (c.pts.length > 1) ov.lines.push([c.pts[0][0], c.pts[0][1], c.pts[1][0], c.pts[1][1]]);
    },
  });
  A.root.querySelector('[data-trace-open]')?.addEventListener('click', () => { const m = A.root.querySelector('[data-res-tools]'); if (m) m.open = false; if (!A.S.on) return; open(); });
  if (typeof window !== 'undefined') window.bimcraftTrace = { state: R, open, offerDrop, snapNear, get parts() { return R.parts; } };   // for tests
  return { state: R, open, offerDrop, visChanged, shown: (u) => (A ? visible(u) : true) };   // shown: is this drawing drawn now (Design checks, Against the drawing)
}
