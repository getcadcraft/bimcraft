/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-plan-ui.js: the "Lay out rooms" window (MW.1750), opened under the brief's rooms table (stages/stages-ui.js): the list with an
 * optional width and depth per room, the outline, wall and door types and the entrance, a preview that follows the typing, and Place.
 * room-plan.js lays out, room-plan-bim.js writes the model. Lengths are metres or feet in the boxes, millimetres to the model.
 *   openRoomPlan({ host (mountStages' host: editor, modelUi, dialogRoot), brief (readBrief), commit(op, label), say(text, isError) })
 * Test hook: window.bimcraftRoomPlan = { plan, error }.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { snapshotModel } from './model-ops.js';
import { wallTypes, typeName } from './model-walls.js';
import { DOOR_TYPES, openingTypeName } from './model-openings.js';
import { getDisplayUnits, isMetric, fmtLen, fmtArea, parseLen } from './model-units.js';
import { planForModel, placeRoomPlan, wallsInside, errorFill, DEFAULT_TYPES } from './room-plan-bim.js';
import { parseRoomLines } from './room-plan.js';

const CSS = new URL('./room-plan.css', import.meta.url).href;
const FT2 = 0.09290304;
const SVG = 'http://www.w3.org/2000/svg';
const s$ = (tag, attrs = {}, text = null) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); if (text !== null) n.textContent = text; return n; };

export function openRoomPlan({ host, brief, commit, say }, keep = null) {
  const ed = host.editor?.();
  if (!ed) { say(t('roomplan.nolevel'), true); return; }
  const levels = snapshotModel(ed).levels, mu = host.modelUi?.();
  const level = levels.find((l) => l.id === mu?.levelNow?.()) || levels.find((l) => Math.abs(l.elevation) < 1) || levels[0];
  if (!level) { say(t('roomplan.nolevel'), true); return; }
  if (!document.querySelector('link[data-roomplan-css]')) document.head.append(el('link', { rel: 'stylesheet', href: CSS, 'data-roomplan-css': true }));
  const W = () => new ModelWriter(host.editor().W, host.editor().api, host.editor().mid);
  const units = mu?.unitsNow?.() || getDisplayUnits();
  const metric = isMetric(units), lenUnit = metric ? 'm' : 'ft', areaUnit = metric ? 'm²' : 'ft²';
  const lenShow = metric ? 'm' : 'ftin', lenRead = metric ? 'm' : 'ftdec';
  const areaText = (m2) => fmtArea(m2 * 1e6, units);
  const lenText = (mm) => (metric ? (Math.round(mm / 10) / 100).toFixed(2) + ' m' : fmtLen(mm, 'ftin'));
  const num = (v) => String(Math.round(v * 100) / 100);
  const areaIn = (m2) => num(metric ? m2 : m2 / FT2);
  const readNum = (s) => Number(String(s).trim().replace(',', '.').replace(/\s*(m2|m²|ft2|ft²|sqm|sqft)$/i, ''));
  const readArea = (s) => (String(s).trim() ? readNum(s) * (metric ? 1 : FT2) : '');   // square metres
  const readLen = (s) => (String(s).trim() ? parseLen(String(s).trim(), lenRead) : '');   // millimetres

  const S = keep || {
    rows: (brief.rooms || []).map((r) => ({ name: r.name, count: String(r.count), area: r.target_m2 ? areaIn(r.target_m2) : '', width: '', depth: '' })),
    outline: 'auto', ow: '', od: '', outer: mu?.wallDefault?.(), inner: DEFAULT_TYPES.inner, door: DEFAULT_TYPES.door, entrance: '', x: '0', y: '0', anyway: false,
  };
  const types = wallTypes(W());
  if (!types.some((x) => x.key === S.outer && x.exterior)) S.outer = DEFAULT_TYPES.outer;

  const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide bc-roomplan', 'aria-labelledby': 'bc-rp-h', 'data-rp-dlg': true });
  const tbody = el('tbody', {});
  const figure = el('div', { 'data-rp-preview': true }), notes = el('div', { 'data-rp-notes': true, 'aria-live': 'polite' });
  const placeBtn = el('button', { type: 'button', className: 'bc-btn btn-plot btn-sm-cc', 'data-rp-place': true }, t('roomplan.place'));
  let timer = 0, ready = null;
  const later = () => { clearTimeout(timer); ready = null; placeBtn.disabled = true; timer = setTimeout(draw, 250); };

  const box = (value, attr, set, extra = {}) => {
    const i = el('input', { type: 'text', className: 'bc-input', value, [attr]: true, ...extra });
    i.addEventListener('input', () => { set(i.value); later(); });
    return i;
  };
  const pick = (attr, options, value, set, redraw = later) => {
    const n = el('select', { className: 'bc-input select-cc', [attr]: true }, options.map(([v, l]) => el('option', { value: v }, l)));
    n.value = value;
    n.addEventListener('change', () => { set(n.value); redraw(); });
    return n;
  };
  const field = (key, ctl, vars) => el('label', {}, el('span', { className: 'bc-muted' }, t(key, vars)), ctl);

  const entrance = el('select', { className: 'bc-input select-cc', 'data-rp-entrance': true });
  entrance.addEventListener('change', () => { S.entrance = entrance.value; later(); });
  function fillEntrance() {
    const names = [...new Set(S.rows.map((r) => r.name.trim()).filter(Boolean))];
    entrance.replaceChildren(el('option', { value: '' }, t('roomplan.entrance.auto')), ...names.map((n) => el('option', { value: n }, n)));
    if (!names.includes(S.entrance)) S.entrance = '';
    entrance.value = S.entrance;
  }
  function fillRows() {
    tbody.replaceChildren(...S.rows.map((r, i) => {
      const cell = (k, attr, cls) => el('td', { className: cls || '' }, box(r[k], attr, (v) => { r[k] = v; if (k === 'name') fillEntrance(); }, { 'aria-label': t('roomplan.h.' + k, { unit: k === 'area' ? areaUnit : lenUnit }) }));
      return el('tr', { 'data-rp-row': true }, cell('name', 'data-rp-name'), cell('count', 'data-rp-count', 'rp-num'), cell('area', 'data-rp-area', 'rp-num'), cell('width', 'data-rp-width', 'rp-num'), cell('depth', 'data-rp-depth', 'rp-num'),
        el('td', {}, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', title: t('roomplan.row.remove'), 'aria-label': t('roomplan.row.remove'), 'data-rp-remove': true, onClick: () => { S.rows.splice(i, 1); fillRows(); fillEntrance(); later(); } }, '×')));
    }));
  }
  const options = () => ({
    storey: level.guid,
    rooms: S.rows.filter((r) => r.name.trim() || r.area.trim() || r.width.trim()).map((r) => {
      const sized = r.width.trim() || r.depth.trim();
      return { name: r.name, count: r.count.trim() === '' ? 1 : Number(r.count), area: sized ? undefined : readArea(r.area), width: readLen(r.width), depth: readLen(r.depth) };
    }),
    outline: S.outline === 'typed' ? { width: readLen(S.ow) || NaN, depth: readLen(S.od) || NaN } : null,
    entrance: S.entrance, outerType: S.outer, innerType: S.inner, doorType: S.door,
    at: [readLen(S.x) || 0, readLen(S.y) || 0],
  });

  function preview(plan) {
    const W_ = plan.outline.width, D = plan.outline.depth, font = Math.max(W_, D) / 42, ti = plan.wall.inner, to = plan.wall.outer;
    const svg = s$('svg', { viewBox: [-font / 2, -font / 2, W_ + font, D + font].join(' '), role: 'img', 'aria-label': t('roomplan.preview.label') });
    const Y = (y) => D - y;
    svg.append(s$('rect', { x: 0, y: 0, width: W_, height: D, fill: 'currentColor', 'fill-opacity': 0.7 }));
    for (const room of plan.rooms) {
      const r = room.rect, g = s$('g', { 'data-rp-room': room.name, 'data-rp-within': room.within ? 1 : 0 });
      g.append(s$('title', {}, t('roomplan.given', { name: room.name, area: areaText(room.given.area), w: lenText(room.given.width * 1000), d: lenText(room.given.depth * 1000) })));
      g.append(s$('rect', { x: r.x, y: Y(r.y + r.depth), width: r.width, height: r.depth, fill: 'var(--sheet, #fff)' }));
      if (!room.within) g.append(s$('rect', { x: r.x + 0.04, y: Y(r.y + r.depth) + 0.04, width: r.width - 0.08, height: r.depth - 0.08, fill: '#c0392b', 'fill-opacity': 0.18, stroke: '#c0392b', 'stroke-width': 0.05, 'stroke-dasharray': '0.25 0.15' }));
      const cx = r.x + r.width / 2, cy = Y(r.y + r.depth / 2);
      const size = Math.min(font, r.width / Math.max(6, room.name.length * 0.62));
      g.append(s$('text', { x: cx, y: cy - size * 0.15, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 600, fill: 'currentColor' }, room.name));
      g.append(s$('text', { x: cx, y: cy + size * 0.95, 'text-anchor': 'middle', 'font-size': size * 0.85, fill: 'currentColor' }, areaText(room.given.area)));
      svg.append(g);
    }
    for (const d of plan.doors) {
      const outer = d.from < 0, th = (outer ? to : ti) + 0.02, horiz = d.axis === 'x';
      const x = horiz ? d.s0 : d.at - th / 2, y = horiz ? Y(d.at) - th / 2 : Y(d.s0 + d.width);
      svg.append(s$('rect', { x, y, width: horiz ? d.width : th, height: horiz ? th : d.width, fill: 'var(--sheet, #fff)', stroke: 'currentColor', 'stroke-width': 0.03, 'data-rp-door': outer ? 'outside' : 'inside' }));
    }
    figure.replaceChildren(svg);
  }
  function draw() {
    clearTimeout(timer);
    const note = (text, bad = false, attr = null) => el('p', { className: bad ? 'rp-bad' : 'bc-muted', ...(attr ? { [attr]: true } : {}) }, text);
    let plan, opts;
    try {
      opts = options();
      plan = planForModel(W(), opts).plan;
    } catch (e) {
      ready = null; placeBtn.disabled = true; figure.replaceChildren();
      const text = e.key ? t(e.key, errorFill(e.fill, areaText)) : String(e.message || e);
      notes.replaceChildren(note(text, true, 'data-rp-error'));
      window.bimcraftRoomPlan = { plan: null, error: e.key || e.message };
      return;
    }
    preview(plan);
    const there = wallsInside(W(), level.guid, opts.at, plan.outline);
    const list = [note(t('roomplan.size', { w: lenText(plan.outline.width * 1000), d: lenText(plan.outline.depth * 1000), area: areaText(plan.outline.width * plan.outline.depth) }), false, 'data-rp-size'),
      plan.outside.length ? note(t('roomplan.outside', { list: plan.outside.join(', ') }), true, 'data-rp-outside') : note(t('roomplan.within'), false, 'data-rp-within-all')];
    if (plan.unreached.length) list.push(note(t('roomplan.unreached', { list: plan.unreached.join(', ') }), true, 'data-rp-unreached'));
    if (there) {
      const c = el('input', { type: 'checkbox', checked: S.anyway, 'data-rp-anyway': true });
      c.addEventListener('change', () => { S.anyway = c.checked; placeBtn.disabled = !c.checked; });
      list.push(note(t('roomplan.overlap', { n: there }), true, 'data-rp-overlap'), el('label', {}, c, ' ', t('roomplan.overlap.ok')));
    }
    notes.replaceChildren(...list);
    ready = { ...opts, overlap: there > 0 && S.anyway };
    placeBtn.disabled = there > 0 && !S.anyway;
    window.bimcraftRoomPlan = { plan, error: null };
  }

  placeBtn.addEventListener('click', () => {
    if (!ready) return;
    const o = placeRoomPlan(ready);
    if (!commit(o, t('roomplan.undo'))) { return; }
    const n = o.result().rooms.length;
    const { outline } = o.result().plan, at = ready.at;
    dlg.close();
    mu?.edited?.();   // the plan draws the new walls and rooms, framed
    mu?.centerPlan?.(level.id, [at[0] + outline.width * 500, at[1] + outline.depth * 500], Math.max(outline.width, outline.depth) * 650, true);
    say(t('roomplan.placed', { n, level: level.name }));
  });

  const paste = el('textarea', { className: 'bc-input', rows: 4, 'data-rp-paste': true });
  const pasteNote = el('p', { className: 'bc-muted' });
  const usePaste = () => {
    // areas are typed in the window's unit; lengths are turned into the boxes' unit
    const got = parseRoomLines(paste.value, { area: readNum, length: (s) => readLen(s) / (metric ? 1000 : 304.8) });
    if (got.rooms.length) {
      S.rows = got.rooms.map((r) => ({ name: r.name, count: String(r.count), area: r.area ? num(r.area) : '', width: r.width ? String(Math.round(r.width * 1000) / 1000) : '', depth: r.depth ? String(Math.round(r.depth * 1000) / 1000) : '' }));
      fillRows(); fillEntrance(); later();
    }
    pasteNote.textContent = got.skipped.length ? t('roomplan.paste.skipped', { n: got.skipped.length }) : '';
  };

  const typed = el('div', { className: 'rp-grid' }, field('roomplan.outline.width', box(S.ow, 'data-rp-ow', (v) => { S.ow = v; }), { unit: lenUnit }), field('roomplan.outline.depth', box(S.od, 'data-rp-od', (v) => { S.od = v; }), { unit: lenUnit }));
  const showTyped = () => { typed.hidden = S.outline !== 'typed'; typed.style.display = typed.hidden ? 'none' : ''; };
  showTyped();
  const th = (k, unit) => el('th', {}, t('roomplan.h.' + k, { unit }));
  const form = el('div', {},
    el('table', { 'data-rp-rooms': true }, el('thead', {}, el('tr', {}, th('name'), th('count'), th('area', areaUnit), th('width', lenUnit), th('depth', lenUnit), el('th', {}))), tbody),
    el('p', {}, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-rp-add': true, onClick: () => { S.rows.push({ name: '', count: '1', area: '', width: '', depth: '' }); fillRows(); tbody.lastElementChild?.querySelector('input')?.focus(); later(); } }, t('roomplan.row.add'))),
    el('details', { 'data-rp-pastebox': true }, el('summary', {}, t('roomplan.paste')), el('p', { className: 'bc-muted' }, t('roomplan.paste.help')), paste,
      el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-rp-paste-use': true, onClick: usePaste }, t('roomplan.paste.use')), pasteNote),
    el('div', { className: 'rp-grid' },
      field('roomplan.outline', pick('data-rp-outline', [['auto', t('roomplan.outline.auto')], ['typed', t('roomplan.outline.typed')]], S.outline, (v) => { S.outline = v; showTyped(); })),
      field('roomplan.entrance', entrance),
      field('roomplan.outer', pick('data-rp-outer', types.map((x) => [x.key, typeName(x)]), S.outer, (v) => { S.outer = v; })),
      field('roomplan.inner', pick('data-rp-inner', types.map((x) => [x.key, typeName(x)]), S.inner, (v) => { S.inner = v; })),
      field('roomplan.door', pick('data-rp-door-type', DOOR_TYPES.filter((x) => !x.garage).map((x) => [x.key, openingTypeName(x)]), S.door, (v) => { S.door = v; })),
      field('roomplan.at.x', box(S.x, 'data-rp-x', (v) => { S.x = v; }), { unit: lenUnit }),
      field('roomplan.at.y', box(S.y, 'data-rp-y', (v) => { S.y = v; }), { unit: lenUnit })),
    typed);
  if (mu?.setPlaceHook) form.append(el('p', {}, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-rp-pickat': true, onClick: () => {
    dlg.close();
    if (!mu.ensurePlan(level.id)) { openRoomPlan({ host, brief, commit, say }, S); return; }
    const back = (p) => { mu.setPlaceHook(null); window.removeEventListener('keydown', onKey, true); if (p) { S.x = num(p[0] / (metric ? 1000 : 304.8)); S.y = num(p[1] / (metric ? 1000 : 304.8)); } openRoomPlan({ host, brief, commit, say }, S); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(null); } };
    window.addEventListener('keydown', onKey, true);
    say(t('roomplan.pick.hint'));
    mu.setPlaceHook({ move: () => {}, click: (p) => back(p), overlay: () => {} });
  } }, t('roomplan.pick'))));

  dlg.append(el('h2', { className: 'bc-h', id: 'bc-rp-h' }, t('roomplan.title')), el('p', { className: 'bc-sub' }, t('roomplan.lede')),
    el('div', { className: 'rp-cols' }, form, el('div', {}, figure, notes)),
    el('div', { className: 'bc-dlg-actions' }, el('button', { type: 'button', className: 'bc-btn btn-line btn-sm-cc', 'data-rp-cancel': true, onClick: () => dlg.close() }, t('roomplan.cancel')), placeBtn));
  dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); });
  fillRows(); fillEntrance();
  (host.dialogRoot || document.body).append(dlg);
  dlg.showModal();
  draw();
}
