/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ground-walls-ui.js — the Design checks tab's "Ground along outside walls" group (0.15 MW.688): the check run over the open model, each
 * wall's line with its grades and its profile drawing, "only the selected walls", and the CSV. ground-walls.js does the measuring.
 *
 *   groundWalls({ editor(), selected() → [GlobalId], limits(), redraw() }) → { run(input) → { state, report, names, levels }, signature(), content(result) → [nodes] }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { download } from './util.js';
import { cleanLimits } from './design-checks.js';
import { runGroundWalls, groundCsv, profileScale, GROUND_PROBE } from './ground-walls.js';
import { readGround } from './ground-read.js';
import { getDisplayUnits, lenMark } from './model-units.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...kids); return n; };
const imperial = () => ['ftin', 'ft', 'in'].includes(getDisplayUnits());

export function groundWalls(ctx) {
  let pickedOnly = false, waiting = false;
  const len = (v) => (v === null || v === undefined ? t('dc.gw.noground.short') : lenMark(v, getDisplayUnits()));
  const selection = () => (ctx.selected ? ctx.selected() : []).filter(Boolean);

  function run(input) {
    const ed = ctx.editor(), got = readGround(ed);
    if (got.state === 'loading') {
      if (!waiting) { waiting = true; got.ready.then(() => { waiting = false; ctx.redraw(); }).catch((e) => { waiting = false; console.error(e); }); }
      return { state: 'loading', report: null, names: new Map(), levels: new Map() };
    }
    if (got.state === 'none') return { state: 'none', report: null, names: new Map(), levels: new Map() };
    let picked = null;
    if (pickedOnly) { const walls = new Set(input.walls.map((w) => w.guid)); picked = new Set(selection().filter((g) => walls.has(g))); }
    const report = runGroundWalls({ walls: input.walls, rooms: input.rooms, ground: got.ground, limits: cleanLimits(ctx.limits()).values, picked, foundations: got.foundations });
    // a wall's words: its level and the side of the plan it faces, numbered when two share both
    const levels = new Map(input.walls.map((w) => [w.guid, w.levelName])), names = new Map(), count = new Map();
    const keyOf = (r) => r.storey + '|' + r.side;
    for (const r of report.rows) count.set(keyOf(r), (count.get(keyOf(r)) || 0) + 1);
    const seen = new Map();
    for (const r of report.rows) {
      const k = keyOf(r), i = (seen.get(k) || 0) + 1;
      seen.set(k, i);
      names.set(r.guid, t('dc.gw.wall', { side: t('dc.gw.side.' + r.side), n: count.get(k) > 1 ? ' ' + i : '', level: levels.get(r.guid) || '', len: len(r.len) }));
    }
    for (const f of report.findings) f.vars.name = names.get(f.vars.guid) || '';
    return { state: 'ok', report, names, levels };
  }

  function profile(row, name) {
    const W = 300, H = 96, S = profileScale(row, W, H), xy = (s, z) => S.x(s).toFixed(1) + ',' + S.y(z).toFixed(1);
    // runs of samples that have ground: a gap in the ground is a gap in the drawing
    const runs = (key) => { const out = []; let cur = []; for (const q of row.samples) { if (q[key] === null) { if (cur.length) out.push(cur); cur = []; } else cur.push(q); } if (cur.length) out.push(cur); return out.filter((r) => r.length > 1); };
    const fill = runs('ground').map((r) => svg('polygon', { class: 'bc-gw-earth', points: xy(r[0].s, S.lo) + ' ' + r.map((q) => xy(q.s, q.ground)).join(' ') + ' ' + xy(r[r.length - 1].s, S.lo) }));
    const line = (cls, key) => runs(key).map((r) => svg('polyline', { class: cls, points: r.map((q) => xy(q.s, q[key])).join(' ') }));
    const node = svg('svg', { class: 'bc-gw-profile', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': t('dc.gw.profile.label', { name, lo: len(row.min), hi: len(row.max) }), 'data-ground-profile': row.guid },
      ...fill, ...line('bc-gw-ground', 'ground'), ...line('bc-gw-far', 'far'),
      svg('line', { class: 'bc-gw-floor', x1: S.x(0), x2: S.x(row.len), y1: S.y(0), y2: S.y(0) }),
      svg('polyline', { class: 'bc-gw-base', points: row.samples.map((q) => xy(q.s, q.base)).join(' ') }));
    return node;
  }

  function wallBlock(row, name, level) {
    const flags = row.status.length ? row.status.map((s) => t('dc.gw.flag.' + s)).join(', ') : t('dc.gw.flag.ok');
    const table = el('table', { className: 'bc-gw-table' },
      el('thead', {}, el('tr', {}, ...['along', 'ground', 'base', 'out'].map((k) => el('th', {}, t('dc.gw.col.' + k))))),
      el('tbody', {}, ...row.samples.map((q) => el('tr', { 'data-ground-sample': '' }, ...[q.s, q.ground, q.base, q.far].map((v) => el('td', {}, len(v)))))));
    return el('li', { className: 'bc-gw-wall', 'data-ground-wall': row.guid, 'data-ground-side': row.side, 'data-ground-status': row.status.join(' ') || 'ok', 'data-ground-level': level || '' },
      el('p', { className: 'bc-design-head' }, el('strong', {}, name), ' ', el('span', { className: 'bc-design-level', 'data-ground-flags': '' }, flags)),
      row.min === null ? el('p', { className: 'bc-muted' }, t('dc.gw.noground.wall')) : el('p', { className: 'bc-design-figs', 'data-ground-summary': '' },
        t('dc.gw.summary', { a: len(row.ends[0]), b: len(row.ends[1]), lo: len(row.min), hi: len(row.max), base: len(row.baseMin) })),
      row.missing && row.min !== null ? el('p', { className: 'bc-muted' }, t('dc.gw.missing', { n: row.missing })) : null,
      row.foundation && row.status.includes('hang') ? el('p', { className: 'bc-muted' }, t('dc.gw.foundation')) : null,
      row.min === null ? null : profile(row, name),
      el('details', { className: 'bc-find-details' }, el('summary', {}, t('dc.gw.grades', { n: row.samples.length })), table),
      el('div', { className: 'bc-design-acts' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ground-show': row.guid, onClick: () => ctx.show([row.guid]) }, t('dc.show'))));
  }

  function csv(result) {
    const unit = imperial() ? 'ft' : 'mm', num = (v) => (imperial() ? (v / 304.8).toFixed(3) : String(Math.round(v)));
    const head = ['wall', 'level', 'id', 'along', 'ground', 'base', 'overbase', 'out', 'finding'].map((k) => t('dc.gw.csv.' + k, { unit }));
    const text = groundCsv(result.report.rows, { head, num, name: (r) => result.names.get(r.guid), level: (r) => result.levels.get(r.guid) || '',
      found: (r) => (r.status.length ? r.status.map((s) => t('dc.gw.flag.' + s)).join('; ') : t('dc.gw.flag.ok')) });
    download('﻿' + text, 'ground-along-walls.csv', 'text/csv;charset=utf-8');
  }

  /** The group's own controls and the wall list, under its findings. */
  function content(result) {
    const only = el('input', { type: 'checkbox', className: 'form-check-input', 'data-ground-picked': '' });
    only.checked = pickedOnly;
    only.addEventListener('change', () => { pickedOnly = only.checked; ctx.redraw(); });
    const head = [el('p', { className: 'bc-muted' }, t('dc.gw.note', { probe: len(GROUND_PROBE) }))];
    if (result.state === 'none') return { head, body: [el('p', { className: 'bc-muted', 'data-ground-none': '' }, t('dc.gw.needs'))] };
    if (result.state === 'loading') return { head, body: [el('p', { className: 'bc-muted', 'data-ground-loading': '' }, t('dc.gw.loading'))] };
    const r = result.report;
    head.push(el('label', { className: 'form-check bc-gw-only' }, only, el('span', { className: 'form-check-label' }, t('dc.gw.only'))));
    const body = [];
    if (pickedOnly && !r.rows.length) body.push(el('p', { className: 'bc-muted', 'data-ground-nopick': '' }, t('dc.gw.nopick')));
    else if (!r.rows.length) body.push(el('p', { className: 'bc-muted' }, t('dc.gw.nowalls')));
    if (r.rows.length) {
      body.push(el('ul', { className: 'bc-design-list', 'data-ground-walls': String(r.rows.length) }, ...r.rows.map((row) => wallBlock(row, result.names.get(row.guid), result.levels.get(row.guid)))));
      body.push(el('p', { className: 'bc-muted' }, t('dc.gw.legend')));
      body.push(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ground-csv': '', onClick: () => csv(result) }, t('dc.gw.csv')));
    }
    body.push(el('p', { className: 'bc-muted' }, t('dc.looked', { n: t('dc.gw.counted', { n: r.counted.walls, u: r.counted.upper, o: r.counted.noground }) })));
    return { head, body };
  }

  return { run, content, signature: () => (pickedOnly ? 'p:' + selection().join() : 'all') };
}
