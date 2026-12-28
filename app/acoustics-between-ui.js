/* SPDX-License-Identifier: Apache-2.0 */
/**
 * acoustics-between-ui.js — the "Between two rooms" fold of Room acoustics (MW.1276): how loud speech from one room is in the next, through the
 * wall they share. The pairs come from acoustics-model.js roomPairs(), the arithmetic is between.js (lib/acoustics), the listening room's
 * absorption is the reverberation table's. Nothing here changes the model; the choices are kept with the other Room acoustics choices.
 *
 *   betweenFold({ state, keep, render, rooms, pairs(), download, fileName() }) → <details>
 *     state = { open, from, to, walls: { [construction]: { type, h, R: [6 strings] } }, doors: { [pairKey]: true }, doorR, bg }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { getDisplayUnits, fmtM2 } from './model-units.js';
import { massLawBands, MATERIALS as WALLS } from './insul.js';
import { OCTAVES, VOICE_DBA, SPEECH_SPECTRUM, A_WEIGHT, DOOR_R, compositeR, levelDifference, speechLevels, audibility, octaveFromThirds } from './between.js';
import { cell } from './acoustics-panels.js';

const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return NaN; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
// the panel is narrow: each field sits under its words, the whole width
const label = (text, ctl) => { ctl.style.width = '100%'; ctl.style.minWidth = '0'; return el('label', { className: 'bc-4d-grouplabel', style: 'display:flex;flex-direction:column;align-items:stretch' }, el('span', {}, text), ctl); };
const d1 = (v) => (Number.isFinite(v) ? String(Math.round(v)) : '–');
const hz = (f) => (f >= 1000 ? f / 1000 + ' k' : String(f));
const roomName = (r) => r.levelName + ' · ' + r.name;

/** The construction a person gave a wall, else what the model says of it: a wall of one layer of a material we have preselects it. */
export function wallChoice(state, w) {
  return state.walls[w.key] || { type: w.mat && WALLS[w.mat] ? w.mat : 'typed', h: w.mat && WALLS[w.mat] ? String(w.t) : '', R: [] };
}
/** The mass law's values for a chosen material and thickness (null where it does not estimate). */
export function estimateR(c) {
  const h = num(c.h) / 1000;
  return c.type !== 'typed' && WALLS[c.type] && h > 0 ? massLawBands({ ...WALLS[c.type], h }).bands.map((b) => b.R) : OCTAVES.map(() => null);
}
/** A typed value wins over the estimate; nothing else fills a band. */
export function wallR(c) {
  const est = estimateR(c);
  return OCTAVES.map((_, i) => { const v = num(c.R?.[i]); return Number.isFinite(v) && v >= 0 ? v : est[i]; });
}

/** One direction through one pair: → { R, D, normal, raised, diff, doorShare, missing } or { nores: true }. */
export function throughPair(state, pair, listening) {
  if (!listening?.res?.ok) return { nores: true };
  const counted = !!state.doors[pair.key], doorR = Number.isFinite(num(state.doorR)) && num(state.doorR) >= 0 ? num(state.doorR) : DOOR_R;
  const parts = [], doors = [];
  for (const w of pair.walls) {
    const off = counted ? pair.openings.filter((o) => o.kind === 'door' && o.wall === w.guid) : [];
    const a = off.reduce((s, o) => s + o.area_m2, 0);
    parts.push({ area: Math.max(0, w.area_m2 - a), R: wallR(wallChoice(state, w)) });
    if (a > 0) doors.push({ area: Math.min(a, w.area_m2), R: doorR });
  }
  const R = compositeR([...parts, ...doors]), S = pair.area_m2, A = listening.res.bands.map((b) => b.A);
  const D = levelDifference({ R, S, A }), normal = speechLevels(D, 'normal'), raised = speechLevels(D, 'raised');
  let doorShare = 0;
  if (doors.length && normal.dBA !== null) {
    let all = 0, through = 0;
    OCTAVES.forEach((_, i) => {
      const weight = Math.pow(10, (VOICE_DBA.normal + SPEECH_SPECTRUM[i] + A_WEIGHT[i] - 10 * Math.log10(A[i] / S)) / 10);
      for (const p of parts) if (p.area > 0) all += weight * p.area * Math.pow(10, -p.R[i] / 10);
      for (const p of doors) { const e = weight * p.area * Math.pow(10, -p.R / 10); all += e; through += e; }
    });
    doorShare = through / all;
  }
  return { R, D, normal, raised, diff: normal.dBA === null ? null : VOICE_DBA.normal - normal.dBA, doorShare, missing: OCTAVES.filter((_, i) => R[i] === null) };
}

/** Every pair once, in its louder direction, the loudest first; pairs that cannot be worked out last. */
export function pairRows(state, pairs, rooms) {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const rows = pairs.map((p) => {
    const a = byId.get(p.a), b = byId.get(p.b);
    const ab = { pair: p, from: a, to: b, res: throughPair(state, p, b) }, ba = { pair: p, from: b, to: a, res: throughPair(state, p, a) };
    return (ba.res.normal?.dBA ?? -Infinity) > (ab.res.normal?.dBA ?? -Infinity) ? ba : ab;
  });
  return rows.sort((x, y) => (y.res.normal?.dBA ?? -Infinity) - (x.res.normal?.dBA ?? -Infinity));
}

const background = (state) => (Number.isFinite(num(state.bg)) ? num(state.bg) : 35);
const word = (level, bg) => { const k = audibility(Math.round(level), bg); return k ? t('eg49.bt.w.' + k) : ''; };
const wallText = (state, pair) => [...new Set(pair.walls.map((w) => { const c = wallChoice(state, w); return c.type === 'typed' ? t('eg49.bt.typed') : t('eg49.i.mat.' + c.type) + ' ' + c.h + ' mm'; }))].join(' + ');
const doorText = (state, pair) => (!pair.openings.some((o) => o.kind === 'door') ? t('eg49.bt.door.no') : state.doors[pair.key] ? t('eg49.bt.door.counted') : t('eg49.bt.door.not'));

export function pairsCsv(state, rows) {
  const bg = background(state);
  const out = [[t('eg49.bt.from'), t('eg49.bt.to'), t('eg49.bt.col.area'), t('eg49.bt.wall'), t('eg49.bt.col.door'), t('eg49.bt.col.diff'), t('eg49.bt.col.normal'), t('eg49.bt.col.raised'), t('eg49.bt.bg'), t('eg49.bt.col.words')]];
  for (const x of rows) {
    const n = x.res.normal?.dBA, r = x.res.raised?.dBA, has = n !== null && n !== undefined;
    out.push([roomName(x.from), roomName(x.to), x.pair.area_m2.toFixed(2), wallText(state, x.pair), doorText(state, x.pair),
      has ? String(Math.round(x.res.diff)) : '', has ? String(Math.round(n)) : '', has ? String(Math.round(r)) : '', String(bg),
      has ? t('eg49.bt.say', { n: word(n, bg), r: word(r, bg) }) : t(x.res.nores ? 'eg49.nores' : 'eg49.bt.nofig')]);
  }
  return '﻿' + out.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function betweenFold(ctx) {
  const { state, keep, render } = ctx;
  const d = el('details', { className: 'bc-find-details', 'data-eg49-between': '', open: !!state.open }, el('summary', { className: 'bc-h' }, t('eg49.bt.title')));
  d.addEventListener('toggle', () => { if (d.open !== !!state.open) { state.open = d.open; if (d.open) render(); } });
  if (!state.open) return d;
  const pairs = ctx.pairs(), byId = new Map(ctx.rooms.map((r) => [r.id, r]));
  const add = (...n) => d.append(...n.filter(Boolean));
  const change = () => { keep(); render(); };
  add(el('p', { className: 'bc-muted' }, t('eg49.bt.intro')));
  if (!pairs.length) { add(el('p', { className: 'bc-note', 'data-eg49-bt-none': '' }, t('eg49.bt.none'))); return d; }
  const sel = (attrs, opts, value) => { const s = el('select', { className: 'select-cc', ...attrs }, opts.map(([v, l]) => el('option', { value: String(v) }, l))); s.value = String(value); return s; };
  const input = (attr, value, text, set, extra = {}) => { const i = el('input', { className: 'bc-input', type: 'text', inputMode: 'decimal', value: value ?? '', 'aria-label': text, ...attr, ...extra }); i.addEventListener('change', () => { set(i.value); change(); }); return i; };
  const neighbours = (id) => ctx.rooms.filter((r) => pairs.some((p) => (p.a === id && p.b === r.id) || (p.b === id && p.a === r.id)));
  const talkers = ctx.rooms.filter((r) => neighbours(r.id).length);
  if (!talkers.some((r) => r.id === state.from)) state.from = talkers[0].id;
  const listeners = neighbours(state.from);
  if (!listeners.some((r) => r.id === state.to)) state.to = listeners[0].id;
  const from = sel({ 'data-eg49-bt-from': '' }, talkers.map((r) => [r.id, roomName(r)]), state.from);
  from.addEventListener('change', () => { state.from = from.value; change(); });
  const to = sel({ 'data-eg49-bt-to': '' }, listeners.map((r) => [r.id, roomName(r)]), state.to);
  to.addEventListener('change', () => { state.to = to.value; change(); });
  const pair = pairs.find((p) => (p.a === state.from && p.b === state.to) || (p.b === state.from && p.a === state.to));
  add(label(t('eg49.bt.from'), from), label(t('eg49.bt.to'), to), el('p', { 'data-eg49-bt-area': '' }, t('eg49.bt.area', { a: fmtM2(pair.area_m2, getDisplayUnits()) })));

  // the wall (one choice for each construction in the shared stretch; walls of the same type and thickness share it)
  const seen = new Set();
  for (const w of pair.walls) {
    if (seen.has(w.key)) continue;
    seen.add(w.key);
    const c = wallChoice(state, w), put = (patch) => { state.walls[w.key] = { ...c, R: [...(c.R || [])], ...patch }; };
    const type = sel({ 'data-eg49-bt-wall': '' }, [['typed', t('eg49.bt.typed')], ...Object.keys(WALLS).map((k) => [k, t('eg49.i.mat.' + k)])], c.type);
    type.addEventListener('change', () => { put({ type: type.value, h: c.h || String(w.t) }); change(); });
    add(label(t('eg49.bt.wall.t', { t: w.t }), type));
    add(el('p', { className: 'bc-muted', 'data-eg49-bt-shared': '' }, t('eg49.bt.shared')));
    if (c.type !== 'typed') add(label(t('eg49.i.mass.h'), input({ 'data-eg49-bt-h': '' }, c.h, t('eg49.i.mass.h'), (v) => put({ h: v }))));
    const est = estimateR(c);
    add(el('p', { className: 'bc-muted' }, t(c.type === 'typed' ? 'eg49.bt.r.typed' : 'eg49.bt.r.est')),
      el('div', { style: 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.25rem' }, ...OCTAVES.map((f, i) => label(hz(f) + ' Hz', input({ 'data-eg49-bt-r': String(i) }, c.R?.[i] ?? '', t('eg49.bt.r.band', { f }), (v) => { const R = [...(c.R || [])]; R[i] = v; put({ R }); }, { placeholder: est[i] === null ? '' : String(Math.round(est[i] * 10) / 10) })))));
    const thirds = el('textarea', { className: 'bc-input', rows: '2', 'data-eg49-bt-thirds': '', 'aria-label': t('eg49.bt.thirds') });
    const bad = el('p', { className: 'bc-note', role: 'alert', 'data-eg49-bt-thirds-bad': '' });
    thirds.addEventListener('change', () => {
      if (!thirds.value.trim()) return;
      const oct = octaveFromThirds(thirds.value.split(/[\s,;]+/).filter(Boolean).map(Number));
      if (!oct) { bad.textContent = t('eg49.i.bad'); return; }
      put({ R: oct.map((v) => String(Math.round(v * 10) / 10)) }); change();
    });
    add(label(t('eg49.bt.thirds'), thirds), bad);
  }

  const hasDoor = pair.openings.some((o) => o.kind === 'door');
  if (hasDoor) {
    const tick = el('input', { type: 'checkbox', checked: !!state.doors[pair.key], 'data-eg49-bt-door': '' });
    tick.addEventListener('change', () => { if (tick.checked) state.doors[pair.key] = true; else delete state.doors[pair.key]; change(); });
    add(el('label', { className: 'bc-4d-grouplabel', style: 'display:flex;align-items:center;gap:.4rem;justify-content:flex-start' }, tick, el('span', {}, t('eg49.bt.door.tick'))));
    if (state.doors[pair.key]) add(label(t('eg49.bt.door.r'), input({ 'data-eg49-bt-doorr': '' }, state.doorR ?? String(DOOR_R), t('eg49.bt.door.r'), (v) => { state.doorR = v; })));
  }
  if (pair.openings.some((o) => o.kind === 'window')) add(el('p', { className: 'bc-note', 'data-eg49-bt-window': '' }, t('eg49.bt.window')));
  add(label(t('eg49.bt.bg'), input({ 'data-eg49-bt-bg': '' }, state.bg ?? '35', t('eg49.bt.bg'), (v) => { state.bg = v; })));

  const bg = background(state), x = throughPair(state, pair, byId.get(state.to));
  if (x.nores) add(el('p', { className: 'bc-note' }, t('eg49.nores')));
  else {
    // one row for each band: the panel is too narrow for six columns
    add(el('table', { className: 'bc-qto-table', 'data-eg49-bt-bands': '', style: 'width:100%;table-layout:fixed;font-size:.85em' },
      el('thead', {}, el('tr', {}, ...['eg49.bt.col.band', 'eg49.bt.row.r', 'eg49.bt.row.d', 'eg49.bt.row.normal'].map((k) => el('th', { style: 'white-space:normal;overflow-wrap:anywhere;padding-inline:.2rem' }, t(k))))),
      el('tbody', {}, ...OCTAVES.map((f, i) => el('tr', {}, el('th', {}, hz(f) + ' Hz'), el('td', {}, d1(x.R[i])), el('td', { 'data-eg49-bt-d': '' }, d1(x.D[i])), el('td', {}, d1(x.normal.bands[i])))))));
    if (x.normal.dBA === null) add(el('p', { className: 'bc-note', 'data-eg49-bt-missing': '' }, t('eg49.bt.missing', { f: x.missing.join(', ') })));
    else {
      add(el('p', { 'data-eg49-bt-diff': '' }, t('eg49.bt.diff', { d: Math.round(x.diff) })),
        el('p', { 'data-eg49-bt-levels': '' }, t('eg49.bt.levels', { n: Math.round(x.normal.dBA), r: Math.round(x.raised.dBA), room: byId.get(state.to).name })),
        el('p', { 'data-eg49-bt-say': '' }, t('eg49.bt.say', { n: word(x.normal.dBA, bg), r: word(x.raised.dBA, bg) })),
        state.doors[pair.key] && x.doorShare > 0.5 ? el('p', { className: 'bc-note', 'data-eg49-bt-weak': '' }, t('eg49.bt.weak')) : null);
    }
  }
  add(el('p', { className: 'bc-muted', 'data-eg49-bt-limit': '' }, t('eg49.bt.limit')));

  const rows = pairRows(state, pairs, ctx.rooms);
  const heads = [t('eg49.bt.from'), t('eg49.bt.to'), t('eg49.bt.col.area'), t('eg49.bt.wall'), t('eg49.bt.col.door'), t('eg49.bt.col.diff'), t('eg49.bt.col.normal'), t('eg49.bt.col.raised'), t('eg49.bt.col.words')];
  const body = rows.map((y) => {
    const n = y.res.normal?.dBA, has = n !== null && n !== undefined;
    return el('tr', { 'data-eg49-bt-pair': y.pair.key }, el('td', {}, roomName(y.from)), el('td', {}, roomName(y.to)), el('td', {}, fmtM2(y.pair.area_m2, getDisplayUnits())), el('td', {}, wallText(state, y.pair)), el('td', {}, doorText(state, y.pair)),
      el('td', {}, has ? d1(y.res.diff) : '–'), el('td', {}, has ? d1(n) : '–'), el('td', {}, has ? d1(y.res.raised.dBA) : '–'),
      el('td', {}, has ? t('eg49.bt.say', { n: word(n, bg), r: word(y.res.raised.dBA, bg) }) : t(y.res.nores ? 'eg49.nores' : 'eg49.bt.nofig')));
  });
  add(el('p', { className: 'bc-h' }, t('eg49.bt.all')), el('p', { className: 'bc-muted' }, t('eg49.bt.all.note')),
    el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-bt-all': '' }, el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', {}, h)))), el('tbody', {}, ...body))),
    el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-bt-csv': '', onClick: () => {
      const nm = String((ctx.fileName && ctx.fileName()) || 'model').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'model';
      ctx.download(nm + '-between-rooms.csv', pairsCsv(state, rows), 'text/csv;charset=utf-8');
    } }, t('eg49.bt.csv'))));
  return d;
}
