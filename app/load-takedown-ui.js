/* SPDX-License-Identifier: Apache-2.0 */
/**
 * load-takedown-ui.js — the "Gravity load takedown" block of the Analysis tab (MW.573): the table per level and support, the
 * footings, live loads by room use, the weights used, the shared areas colored on the plan, CSV, and the loads put on the frame
 * analysis. load-takedown.js does the sharing, load-takedown-read.js reads the model.
 *
 *   mountTakedown(host) → { block() → element, changed() }
 *   host = { editor() → IfcEditor | null, W, shown(), rerender(), afterEdit(), status(text, isError), download(name, data, type), fileName(),
 *            frame() → { analysis, elements, concreteFloors, fromRecords } | null }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { takedown } from './load-takedown.js';
import { readTakedownInput, setRoomUse, setUseLoad, setWeight, planFrameLoads, putOnFrame, writePut } from './load-takedown-read.js';
import { setPlanOverlay } from './plan-overlay-hook.js';
import { analysedLengths } from './analysis-bim.js';
import { cleanAnalysis } from './frame/frame-panel.js';
import { tableCsv } from './ifc-qto.js';
import { getDisplayUnits, isMetric } from './model-units.js';

const OWNER = 'load-takedown';
const KIP = 4.4482216152605;                    // kN
const PSF = 4.4482216152605 / 0.09290304 / 1000; // kN/m²
const FT2 = 0.09290304;                         // m²
/** The color of the support with this place in the list (golden angle, so neighbors differ). */
export const colorOf = (i) => `hsl(${Math.round((i * 137.508) % 360)}, 68%, 52%)`;

export function unitsOf(metric) {
  return metric
    ? { force: 'kN', area: 'm²', load: 'kN/m²', F: (kN) => kN, A: (mm2) => mm2 / 1e6, Q: (q) => q, toQ: (v) => v }
    : { force: 'kip', area: 'ft²', load: 'psf', F: (kN) => kN / KIP, A: (mm2) => mm2 / 1e6 / FT2, Q: (q) => q / PSF, toQ: (v) => v * PSF };
}
const f2 = (v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));

/** The two tables, in the units asked for: { levels: { head, rows: [{ cells, id | null, level }] }, feet: { head, rows: [[…]] } }. */
export function takedownTables(read, result, U) {
  const order = [...read.levels].sort((a, b) => b.elevation - a.elevation);
  const head = [t('takedown.col.level'), t('takedown.col.support'), t('takedown.col.area', { u: U.area }), t('takedown.col.dead', { u: U.force }), t('takedown.col.live', { u: U.force }),
    t('takedown.col.total-dead', { u: U.force }), t('takedown.col.total-live', { u: U.force }), t('takedown.col.total', { u: U.force })];
  const rows = [];
  for (const l of order) {
    const here = read.input.supports.filter((s) => s.level === l.guid);
    if (!here.length) continue;
    const sum = [0, 0, 0, 0, 0];
    for (const s of here) {
      const r = result.supports.get(s.id);
      [r.area, r.dead, r.live, r.totalDead, r.totalLive].forEach((v, i) => { sum[i] += v; });
      rows.push({ id: s.id, level: l.guid, cells: [l.name, read.names.get(s.id).mark, f2(U.A(r.area)), f2(U.F(r.dead)), f2(U.F(r.live)), f2(U.F(r.totalDead)), f2(U.F(r.totalLive)), f2(U.F(r.totalDead + r.totalLive))] });
    }
    // a level's total adds what its own floor shares and self weight give; the running totals are per support, not added up
    rows.push({ id: null, level: l.guid, cells: [l.name, t('takedown.level-total'), f2(U.A(sum[0])), f2(U.F(sum[1])), f2(U.F(sum[2])), f2(U.F(sum[3])), f2(U.F(sum[4])), f2(U.F(sum[3] + sum[4]))] });
  }
  const names = new Map(read.levels.map((l) => [l.guid, l.name]));
  const feet = {
    head: [t('takedown.col.footing'), t('takedown.col.level'), t('takedown.col.total-dead', { u: U.force }), t('takedown.col.total-live', { u: U.force }), t('takedown.col.total', { u: U.force }), t('takedown.col.pressure', { u: U.load })],
    rows: result.footings.map((f) => { const m = read.footings.get(f.id); return [m.mark, names.get(m.level) || '', f2(U.F(f.dead)), f2(U.F(f.live)), f2(U.F(f.total)), f.pressure === null ? '—' : f2(U.Q(f.pressure))]; }),
  };
  return { levels: { head, rows }, feet };
}

export function findingText(f, read, U) {
  const level = read.levels.find((l) => l.guid === f.level)?.name || '';
  if (f.code === 'floor-no-support') return t('takedown.find.floor', { name: read.floors.get(f.id)?.name || '', level });
  const mark = read.names.get(f.id)?.mark || '';
  return t('takedown.find.' + f.code, { mark, level, load: f2(U.F(f.kN || 0)) + ' ' + U.force });
}

/** A level's shared areas as a picture for the plan: the floors carried by the level's supports, else the floors of the level. */
function pictureOf(read, result, levelGuid, color) {
  const byId = new Map(read.input.supports.map((s) => [s.id, s]));
  const carriedBy = (fl) => fl.supportIds.some((id) => byId.get(id).level === levelGuid);
  let floors = result.floors.filter(carriedBy);
  if (!floors.length) floors = result.floors.filter((fl) => fl.level === levelGuid && fl.supportIds.length);
  if (!floors.length || typeof document === 'undefined') return null;
  const x0 = Math.min(...floors.map((f) => f.x0)), y0 = Math.min(...floors.map((f) => f.y0));
  const x1 = Math.max(...floors.map((f) => f.x0 + f.nx * f.cell)), y1 = Math.max(...floors.map((f) => f.y0 + f.ny * f.cellY));
  const k = 2000 / Math.max(x1 - x0, y1 - y0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil((x1 - x0) * k)); canvas.height = Math.max(1, Math.ceil((y1 - y0) * k));
  const g = canvas.getContext('2d');
  const marks = new Map();   // support id → [sum x, sum y, cells]
  for (const fl of floors) {
    for (let j = 0; j < fl.ny; j++) {
      const top = (y1 - fl.y0 - (j + 1) * fl.cellY) * k;
      for (let i = 0; i < fl.nx;) {
        const o = fl.owner[j * fl.nx + i];
        let n = i + 1;
        while (n < fl.nx && fl.owner[j * fl.nx + n] === o) n++;
        if (o >= 0) {
          const id = fl.supportIds[o];
          g.fillStyle = color.get(id);
          const u = Math.floor((fl.x0 + i * fl.cell - x0) * k), v = Math.floor(top);
          g.fillRect(u, v, Math.ceil((fl.x0 + n * fl.cell - x0) * k) - u, Math.ceil(top + fl.cellY * k) - v);
          const m = marks.get(id) || [0, 0, 0];
          m[0] += (fl.x0 + (i + n) / 2 * fl.cell) * (n - i); m[1] += (fl.y0 + (j + 0.5) * fl.cellY) * (n - i); m[2] += n - i;
          marks.set(id, m);
        }
        i = n;
      }
    }
  }
  const size = Math.round(Math.max(canvas.width, canvas.height) / 28);
  g.font = 'bold ' + size + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size / 5; g.strokeStyle = '#fff'; g.fillStyle = '#000'; g.lineJoin = 'round';
  for (const [id, [sx, sy, n]] of marks) {
    const s = byId.get(id);
    // the mark sits in the middle of its area, a column's a little off its own symbol
    let px = sx / n, py = sy / n;
    if (s.kind === 'column' && Math.hypot(px - s.a[0], py - s.a[1]) < 500) { px += 450; py += 450; }
    const u = (px - x0) * k, v = (y1 - py) * k;
    g.strokeText(read.names.get(id).mark, u, v); g.fillText(read.names.get(id).mark, u, v);
  }
  return { canvas, bounds: [x0, y0, x0 + canvas.width / k, y1], opacity: 0.55, ids: [...marks.keys()] };
}

export function mountTakedown(host) {
  let open = false, colors = false;
  let cache = null;            // { read, result, color }
  let drawn = new Set();       // level guids that have a picture
  const ed = () => host.editor();

  function compute() {
    const e = ed();
    if (!e || e.mid === null || e.mid === undefined) return null;
    if (cache && cache.editor === e) return cache;
    const read = readTakedownInput(host.W, e.api, e.mid);
    const result = takedown(read.input);
    const color = new Map(read.input.supports.map((s, i) => [s.id, colorOf(i)]));
    cache = { editor: e, read, result, color };
    if (typeof window !== 'undefined') window.bimcraftTakedown = { read, result };   // test hook
    return cache;
  }
  function paint() {
    const now = new Set(), shown = [];
    if (open && colors && ed()) {
      try {
        const c = compute();
        for (const l of c?.read.levels || []) {
          const pic = pictureOf(c.read, c.result, l.guid, c.color);
          if (!pic) continue;
          setPlanOverlay(OWNER, l.guid, pic);
          now.add(l.guid);
          shown.push({ level: l.name, marks: pic.ids.map((id) => c.read.names.get(id).mark) });
        }
      } catch (err) { console.error(err); }
    }
    for (const g of drawn) if (!now.has(g)) setPlanOverlay(OWNER, g, null);
    drawn = now;
    if (typeof window !== 'undefined') window.bimcraftTakedownOverlay = shown;   // test hook
  }
  /** One undo step, then the model is read again. */
  function change(label, run) {
    const e = ed();
    if (!e) return false;
    try { e.modelChange(run, { label, verb: null }); }
    catch (err) { host.status(err.key ? t(err.key) : err.message, true); return false; }
    cache = null;
    host.afterEdit();
    return true;
  }

  const table = (head, rows, attrs, rowsAttrs = () => ({})) => el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table fa-table', ...attrs },   // i18n-ignore: CSS
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...rows.map((r, i) => el('tr', rowsAttrs(i), ...r.map((x) => (x instanceof Node ? el('td', {}, x) : el('td', {}, x))))))));
  const button = (text, run, attrs = {}) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs }, text); b.addEventListener('click', run); return b; };
  const numberBox = (value, placeholder, attrs, commit) => {
    const box = el('input', { type: 'number', step: 'any', min: '0', className: 'bc-input fa-input', value, placeholder, ...attrs });
    box.addEventListener('change', () => { const s = box.value.trim(), n = Number(s); if (s !== '' && !(Number.isFinite(n) && n >= 0)) { host.status(t('takedown.err.number'), true); return; } commit(s === '' ? null : n); });
    return box;
  };
  const sub = (text) => el('h4', { className: 'fa-head' }, text);

  function liveBlock(c, U) {
    const uses = [...new Set([...c.read.rooms.map((r) => r.use).filter(Boolean), ...Object.keys(c.read.settings.live)])].sort((a, b) => a.localeCompare(b));
    const rooms = c.read.rooms;
    const levelName = (g) => c.read.levels.find((l) => l.guid === g)?.name || '';
    const out = [sub(t('takedown.live.head')), el('p', { className: 'bc-muted' }, t('takedown.live.note', { load: f2(U.Q(c.read.input.live)) + ' ' + U.load }))];
    if (!rooms.length) out.push(el('p', { className: 'bc-muted' }, t('takedown.live.no-rooms')));
    else {
      out.push(el('datalist', { id: 'bc-td-uses' }, ...uses.map((u) => el('option', { value: u }))));
      out.push(table([t('takedown.col.room'), t('takedown.col.level'), t('takedown.col.use')], rooms.map((r) => {
        const box = el('input', { type: 'text', maxlength: '60', list: 'bc-td-uses', className: 'bc-input fa-input', value: r.use, 'data-td-room-use': r.name, 'aria-label': t('takedown.col.use') + ' ' + r.name });
        box.addEventListener('change', () => change(t('takedown.undo.use'), setRoomUse(r.guid, box.value)));
        return [r.name, levelName(r.level), box];
      }), { 'data-td-rooms': '' }));
    }
    if (uses.length) {
      out.push(table([t('takedown.col.use'), t('takedown.col.live-load', { u: U.load })], uses.map((u) => [u,
        numberBox(c.read.settings.live[u] === undefined ? '' : String(Number(U.Q(c.read.settings.live[u]).toPrecision(12))), f2(U.Q(c.read.input.live)),
          { 'data-td-use-load': u, 'aria-label': t('takedown.col.live-load', { u: U.load }) + ' ' + u }, (n) => change(t('takedown.undo.live'), setUseLoad(u, n === null ? null : U.toQ(n))))]), { 'data-td-uses': '' }));
    }
    return out;
  }

  function weightBlock(c, U) {
    const list = [...[...c.read.floors], ...[...c.read.walls].map(([id, f]) => [id, { ...f, name: t('takedown.wall', { mark: f.name }) }])];
    if (!list.length) return [];
    const levelName = (g) => c.read.levels.find((l) => l.guid === g)?.name || '';
    return [sub(t('takedown.weight.head')), el('p', { className: 'bc-muted' }, t('takedown.weight.note')),
      table([t('takedown.col.element'), t('takedown.col.level'), t('takedown.col.weight', { u: U.load })], list.map(([id, f]) => [f.name, levelName(f.level),
        numberBox(f.own ? String(Number(U.Q(f.dead).toPrecision(12))) : '', f2(U.Q(f.dead)), { 'data-td-weight': id, 'aria-label': t('takedown.col.weight', { u: U.load }) + ' ' + f.name },
          (n) => change(t('takedown.undo.weight'), setWeight(id, n === null ? null : U.toQ(n))))]), { 'data-td-weights': '' }),
      ...(c.read.input.dead ? [el('p', { className: 'bc-muted' }, t('takedown.weight.extra', { load: f2(U.Q(c.read.input.dead)) + ' ' + U.load }))] : [])];
  }

  function csv() {
    const c = compute();
    if (!c) return;
    const tables = takedownTables(c.read, c.result, unitsOf(isMetric(getDisplayUnits())));
    const text = tableCsv(tables.levels.head, tables.levels.rows.map((r) => r.cells)) + '\r\n' + tableCsv(tables.feet.head, tables.feet.rows);
    const name = String(host.fileName() || 'model').replace(/\.ifc$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 80) || 'model';
    host.download(name + '-load-takedown.csv', '﻿' + text, 'text/csv');
    if (typeof window !== 'undefined') window.bimcraftTakedownCsv = text;   // test hook
  }

  function toFrame() {
    const e = ed(), c = compute(), f = host.frame();
    if (!e || !c || !f) return;
    if (f.fromRecords) { host.status(t('takedown.frame.records'), true); return; }
    const elements = f.elements.filter((x) => !(f.analysis.leave || []).includes(x.gid));
    const planned = planFrameLoads(c.result, c.read, analysedLengths(elements, f.analysis.locks || []), new Set(elements.filter((x) => x.a[2] > x.b[2]).map((x) => x.gid)));
    if (!planned.loads.length && !c.read.settings.put.length) { host.status(t('takedown.frame.none'), true); return; }
    const next = putOnFrame(f.analysis, planned.loads, c.read.settings.put, { dead: t('frame.case.dead'), live: t('frame.case.live') });
    if (change(t('takedown.undo.frame'), writePut(JSON.stringify(cleanAnalysis(next.settings)), next.put))) host.status(t('takedown.frame.done', { n: planned.loads.length }));
  }

  function body() {
    if (!ed()) return [el('p', { className: 'bc-muted' }, t('frame.ui.needs-ifc'))];
    let c;
    try { c = compute(); } catch (err) { console.error(err); return [el('p', { className: 'fa-error' }, t('takedown.err.read'))]; }
    if (!c) return [el('p', { className: 'bc-muted' }, t('frame.ui.needs-ifc'))];
    const metric = isMetric(getDisplayUnits()), U = unitsOf(metric);
    const out = [el('p', { className: 'bc-muted' }, t('takedown.rule'))];
    if (c.read.otherWalls) out.push(el('p', { className: 'bc-muted', 'data-td-walls': '' }, t('takedown.walls', { n: c.read.otherWalls })));
    if (c.read.curved) out.push(el('p', { className: 'bc-muted' }, t('takedown.curved')));
    if (!c.read.input.supports.length || !c.read.input.floors.length) { out.push(el('p', { className: 'bc-muted', 'data-td-empty': '' }, t('takedown.empty'))); return out; }
    const box = el('input', { type: 'checkbox', 'data-td-colors': '' });
    box.checked = colors;
    box.addEventListener('change', () => { colors = box.checked; paint(); host.rerender(); });
    out.push(el('label', {}, box, ' ', t('takedown.colors')));
    if (c.result.findings.length) out.push(el('ul', { 'data-td-findings': '' }, ...c.result.findings.map((f) => el('li', { 'data-td-finding': f.code }, findingText(f, c.read, U)))));
    const tables = takedownTables(c.read, c.result, U);
    const marked = (row) => (colors && row.id ? el('span', {}, el('span', { style: 'display:inline-block;width:.8em;height:.8em;margin-right:.3em;background:' + c.color.get(row.id), 'aria-hidden': 'true' }), row.cells[1]) : row.cells[1]);   // i18n-ignore: CSS
    out.push(sub(t('takedown.supports')), table(tables.levels.head, tables.levels.rows.map((r) => [r.cells[0], marked(r), ...r.cells.slice(2)]), { 'data-td-table': '' },
      (i) => (tables.levels.rows[i].id ? { 'data-td-row': tables.levels.rows[i].cells[1], 'data-td-level': tables.levels.rows[i].cells[0] } : { 'data-td-total': tables.levels.rows[i].cells[0], style: 'font-weight:600' })));   // i18n-ignore: CSS
    out.push(sub(t('takedown.footings')));
    if (tables.feet.rows.length) out.push(table(tables.feet.head, tables.feet.rows, { 'data-td-feet': '' }, (i) => ({ 'data-td-foot': tables.feet.rows[i][0] })), el('p', { className: 'bc-muted' }, t('takedown.feet-note')));
    else out.push(el('p', { className: 'bc-muted' }, t('takedown.no-footings')));
    out.push(el('p', {}, button(t('takedown.csv'), csv, { 'data-td-csv': '' }), ' ', button(t('takedown.frame.button'), toFrame, { 'data-td-frame': '' })));
    out.push(el('p', { className: 'bc-muted' }, t('takedown.frame.note')));
    if (host.frame()?.concreteFloors) out.push(el('p', { className: 'bc-muted', 'data-td-plates': '' }, t('takedown.frame.plates')));
    out.push(...liveBlock(c, U), ...weightBlock(c, U));
    return out;
  }

  function block() {
    const toggle = button(t(open ? 'takedown.hide' : 'takedown.show'), () => { open = !open; cache = null; paint(); host.rerender(); }, { 'data-td-open': '', 'aria-expanded': String(open) });
    return el('div', { className: 'fa-block', 'data-takedown': '' }, el('h3', { className: 'fa-head' }, t('takedown.title')), el('p', { className: 'bc-muted' }, t('takedown.aid')), el('p', {}, toggle), ...(open ? body() : []));
  }
  return {
    block,
    /** After every edit, undo or new model. */
    changed() { cache = null; if (open && colors) paint(); else if (drawn.size) paint(); },
  };
}
