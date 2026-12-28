/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-hours-ui.js (MW.581): the "Sun hours" section of BimCraft's Daylight tab: how long the direct sun reaches each room's floor
 * grid or the site's ground, for a day or the 21st of every month. The engine is sun-hours.js (DOM-free); the grid is the daylight
 * grid's (daylight-bim-sky.js roomGrid: same spacing and height). A design aid on a clear sky, not a compliance calculation: the
 * section says so. The result is rebuilt on Run (nothing is saved with the model); the inputs are this browser's
 * (localStorage `bimcraft.sunhours`). The map is drawn in the panel (plan) and, when the viewer is there, over the model (3D overlay).
 *
 *   sunHoursSection(host, ctx) → [elements]    ctx = the Daylight tab's (gathered(), render(), busy(on))
 *   host.viewer() / host.place([x, y, z] mm) are optional (the 3D overlay).
 */
import { boxReader } from './model-units.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { siteOf, roomGrid } from './daylight-bim-sky.js';
import { SKY } from './daylight-bim-sky-ui.js';
import { DEFAULTS, blockersOf, siteGrid, runDay, runYear, pointsCsv, monthDates } from './sun-hours.js';
import { glassPlates } from './curtain-panes.js';   // MW.1634: the sun passes a curtain system's glass panes

const KEY = 'bimcraft.sunhours';
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); n.append(...kids.filter(Boolean)); return n; };
/** Hour bands of the map: [from, to, colour]. */
export const BANDS = [[0, 1, '#eef2f7'], [1, 2, '#fde68a'], [2, 4, '#fbbf24'], [4, 6, '#f97316'], [6, Infinity, '#b91c1c']];
const bandOf = (h) => BANDS.findIndex(([a, b]) => h >= a - 1e-9 && h < b - 1e-9);
const bandColor = (h) => BANDS[Math.max(0, bandOf(h))][2];
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

const SH = { scope: 'rooms', room: 'all', mode: 'day', date: '12-21', step: DEFAULTS.step, target: DEFAULTS.target, spacing: DEFAULTS.siteSpacing, month: 12, loaded: false,
  result: null, running: false, stop: false, progress: null };
function load() {
  if (SH.loaded) return;
  SH.loaded = true;
  let o = null;
  try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { o = null; }
  if (!o) return;
  if (o.scope === 'site' || o.scope === 'rooms') SH.scope = o.scope;
  if (o.mode === 'year' || o.mode === 'day') SH.mode = o.mode;
  if (/^\d{2}-\d{2}$/.test(o.date || '')) SH.date = o.date;
  const n = (k, lo, hi) => { const x = Number(o[k]); if (Number.isFinite(x) && x >= lo && x <= hi) SH[k] = x; };
  n('step', 1, 60); n('target', 0, 24); n('spacing', 0.25, 10);
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ scope: SH.scope, mode: SH.mode, date: SH.date, step: SH.step, target: SH.target, spacing: SH.spacing })); } catch { /* private window */ } };
export const SUNHOURS = SH;

function paintOverlay(host, groups, res, mapKey) {
  const v = host.viewer?.();
  if (!v?.setOverlay || !host.place) return;
  try {
    for (let b = 0; b < BANDS.length; b++) v.setOverlay('sunhours-' + b, null);
    if (!res) return;
    const per = BANDS.map(() => []);
    const half = (g) => g.spacing / 2;
    for (const g of groups) {
      const r = mapKey(g); if (!r) continue;
      const h = half(g), h0 = g.drop ?? 0.03;
      g.points.forEach((p, i) => {
        const q = [[p[0] - h, p[1] - h], [p[0] + h, p[1] - h], [p[0] + h, p[1] + h], [p[0] - h, p[1] + h]].map(([x, y]) => host.place([x * 1000, y * 1000, ((g.surface?.(x, y) ?? null) !== null ? g.surface(x, y) + 0.04 : p[2] - h0) * 1000]));   // on a terrain each corner sits on the ground
        per[bandOf(r.hours[i])].push(new Float32Array([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]]));
      });
    }
    per.forEach((faces, b) => { if (faces.length) v.setOverlay('sunhours-' + b, { faces, color: BANDS[b][2], opacity: 0.85, onTop: true }); });
    window.bimcraftSunHoursOverlay = per.map((f) => f.length);   // tests: faces drawn per band
    const bx = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };   // tests: where they are, in the viewer's metres
    for (const faces of per) for (const f of faces) for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], f[i + k]); bx.max[k] = Math.max(bx.max[k], f[i + k]); }
    window.bimcraftSunHoursBox = bx;
  } catch { /* no viewer yet: the plan in the panel stays */ }
}

function planOf(group, hours, blockers, label) {
  const floor = group.floor?.flat() || [], pts = group.points;
  const xs = (floor.length ? floor.map((p) => p[0]) : pts.map((p) => p[0])), ys = (floor.length ? floor.map((p) => p[1]) : pts.map((p) => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0 || 1, h = y1 - y0 || 1, pad = Math.max(w, h) * 0.04;
  const X = (x) => x - x0 + pad, Y = (y) => y1 - y + pad, half = group.spacing / 2;
  const kids = pts.map((p, i) => svg('rect', { x: (X(p[0]) - half).toFixed(3), y: (Y(p[1]) - half).toFixed(3), width: group.spacing.toFixed(3), height: group.spacing.toFixed(3), fill: bandColor(hours[i]), 'data-h': hours[i].toFixed(2), 'data-sh-cell': '' }));
  for (const [a, b] of group.edges || []) kids.push(svg('line', { x1: X(a[0]).toFixed(3), y1: Y(a[1]).toFixed(3), x2: X(b[0]).toFixed(3), y2: Y(b[1]).toFixed(3), stroke: 'currentColor', 'stroke-width': '1.5', 'vector-effect': 'non-scaling-stroke' }));
  for (const b of blockers || []) {   // the site map: what stands on it, as outlines
    if (b.box.hi[0] < x0 || b.box.lo[0] > x1 || b.box.hi[1] < y0 || b.box.lo[1] > y1 || b.box.hi[2] - b.box.lo[2] < 0.5) continue;
    kids.push(svg('rect', { x: X(b.box.lo[0]).toFixed(3), y: Y(b.box.hi[1]).toFixed(3), width: (b.box.hi[0] - b.box.lo[0]).toFixed(3), height: (b.box.hi[1] - b.box.lo[1]).toFixed(3), fill: 'none', stroke: '#475569', 'stroke-width': '1', 'vector-effect': 'non-scaling-stroke' }));
  }
  return svg('svg', { xmlns: SVG, viewBox: `0 0 ${(w + 2 * pad).toFixed(3)} ${(h + 2 * pad).toFixed(3)}`, width: '100%', role: 'img', 'aria-label': label, 'data-sh-map': '' }, ...kids);
}
function legend() {
  return el('p', { className: 'bc-muted as-legend', 'data-sh-legend': '' }, ...BANDS.map(([a, b, c]) => {
    const k = el('span', { className: 'as-key' }), sw = el('span', { 'aria-hidden': 'true' });
    Object.assign(sw.style, { display: 'inline-block', width: '.75rem', height: '.75rem', marginRight: '.25rem', verticalAlign: '-.1rem', border: '1px solid currentColor', background: c });
    k.append(sw, b === Infinity ? t('sh.band.over', { a }) : t('sh.band', { a, b })); k.style.marginRight = '.6rem'; k.style.display = 'inline-block'; return k;
  }));
}

async function savePng(host, node, name) {
  const s = new XMLSerializer().serializeToString(node), vb = node.getAttribute('viewBox').split(' ').map(Number);
  const W = 900, H = Math.max(60, Math.round(W * vb[3] / vb[2]));
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg', '<svg color="#111827"')); });
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  host.download(name, new Uint8Array(await blob.arrayBuffer()), 'image/png');
}

export function sunHoursSection(host, ctx) {
  load();
  const g = ctx.gathered();
  if (!g) return [];
  if (SH.gref !== g) { SH.gref = g; if (!SH.running) SH.result = null; }   // the model was read again: an older result is no longer its
  const e = host.editor(), I = SKY.inputs || {};
  const site0 = e ? siteOf(e.api, e.mid) : null;
  const site = site0 ? { ...site0, tz: I.tz === '' || I.tz === undefined ? undefined : Number(I.tz) }
    : (I.lat !== '' && I.lat !== undefined && I.lon !== '' && I.lon !== undefined ? { lat: Number(I.lat), lon: Number(I.lon), north: [0, 1], tz: I.tz === '' || I.tz === undefined ? undefined : Number(I.tz) } : null);
  const rooms = g.rooms.filter((r) => g.prods?.get(r.id));
  const sel = (k, opts, on) => el('select', { className: 'bc-input fa-input', 'data-sh-in': k, onchange: (ev) => { on(ev.target.value); save(); ctx.render(); } },
    ...opts.map(([v, text]) => { const o = el('option', { value: String(v) }, text); if (String(v) === String(SH[k])) o.selected = true; return o; }));
  const num = (k, step, lo, hi) => el('label', { className: 'fa-field' }, el('span', {}, t('sh.in.' + k)),
    el('input', { type: k === 'spacing' ? 'text' : 'number', step, min: String(lo), max: String(hi), className: 'bc-input fa-input', value: String(SH[k]), 'data-sh-in': k,
      onchange: (ev) => { const r = k === 'spacing' && ev.target.value.trim() !== '' ? boxReader(t)(ev.target.value, 'm') : null; if (r && r.ok) ev.target.value = String(Math.round(r.value * 1e6) / 1e6); const x = Number(ev.target.value); if (Number.isFinite(x) && x >= lo && x <= hi) { SH[k] = x; save(); } else ev.target.value = String(SH[k]); } }));

  function groupsNow() {
    const out = [];
    if (SH.scope === 'site') {
      const sg = siteGrid(g.prods, { spacing: SH.spacing });
      if (sg.points.length) out.push({ key: 'site', name: t('sh.site'), points: sg.points, spacing: sg.spacing, floor: [], edges: [], site: true, box: sg.box, drop: 0, surface: sg.surface });
      return out;
    }
    for (const r of rooms) {
      if (SH.room !== 'all' && String(r.id) !== String(SH.room)) continue;
      const gr = roomGrid(r, g.prods, { height: I.height ?? DEFAULTS.height, border: I.border ?? 0.5, spacing: I.spacing === '' || I.spacing === undefined ? null : I.spacing });
      out.push({ key: String(r.id), name: [r.name, r.longName].filter(Boolean).join(' ') || '#' + r.id, id: r.id, guid: r.guid, points: gr.points, spacing: gr.spacing || 0.5, floor: gr.floor, edges: gr.edges, drop: (I.height ?? DEFAULTS.height) - 0.02 });
    }
    return out;
  }
  async function run() {
    if (SH.running) return;
    if (!site) { host.status(t('day.sun.no-site'), true); return; }
    const groups = groupsNow();
    if (!groups.some((x) => x.points.length)) { host.status(t('sh.no-points'), true); return; }
    SH.running = true; SH.stop = false; SH.result = null; ctx.busy(true); ctx.render();
    const blockers = blockersOf(g.prods, e?.api ? glassPlates(e.api, e.mid) : null);
    const hooks = { stopped: () => SH.stop, tick: async (d, n) => { const msg = t('sh.working', { p: Math.round((d / n) * 100) }); SH.progress = msg; const p = document.querySelector('[data-sh-progress]'); if (p) p.textContent = msg; host.status(msg); await new Promise((r) => setTimeout(r, 0)); } };
    try {
      const date = '2026-' + SH.date;
      const res = SH.mode === 'year' ? await runYear(groups, blockers, site, 2026, SH.step, SH.target, hooks) : { months: [await runDay(groups, blockers, site, date, SH.step, SH.target, hooks)] };
      SH.result = { groups, months: res.months, mode: SH.mode, date, step: SH.step, target: SH.target, blockers: SH.scope === 'site' ? blockers : null, scope: SH.scope };
      SH.month = SH.mode === 'year' ? SH.month : 1;
      host.status(t('sh.done', { n: groups.reduce((s, x) => s + x.points.length, 0) }));
    } catch (err) { host.status(err.message === 'stopped' ? t('sh.stopped') : t('sh.failed', { why: t('sh.err.' + err.message) === 'sh.err.' + err.message ? String(err.message) : t('sh.err.' + err.message) }), err.message !== 'stopped'); }
    SH.running = false; SH.progress = null; ctx.busy(false); ctx.render();
  }
  const R = SH.result;
  const monthIx = R ? (R.mode === 'year' ? Math.max(0, Math.min(11, SH.month - 1)) : 0) : 0;
  const monthName = (m) => new Date(Date.UTC(2026, m, 21)).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });
  const mapKey = (gr) => R?.months[monthIx]?.groups.find((x) => x.key === gr.key);
  const openKey = R ? (R.groups.find((x) => x.key === SH.pick) || R.groups[0]) : null;
  if (R) setTimeout(() => paintOverlay(host, R.groups, R, mapKey), 0); else setTimeout(() => paintOverlay(host, [], null, null), 0);

  const csv = () => {
    const rows = [];
    R.months.forEach((m, mi) => R.groups.forEach((gr) => { const r = m.groups.find((x) => x.key === gr.key); gr.points.forEach((p, i) => rows.push({ area: gr.name, date: m.date, p, h: r.hours[i] })); }));
    const head = { area: t('sh.csv.area'), date: t('sh.csv.date'), x: 'X (m)', y: 'Y (m)', z: 'Z (m)', hours: t('sh.csv.hours') };
    host.download(String(host.fileName() || 'model').replace(/\.ifc$/i, '') + ' sun-hours.csv', pointsCsv(rows, head), 'text/csv');
  };
  const png = () => { const n = document.querySelector('[data-sh-map]'); if (n) savePng(host, n, String(host.fileName() || 'model').replace(/\.ifc$/i, '') + ' sun-hours.png').catch(() => host.status(t('sh.failed', { why: 'png' }), true)); };

  const body = [];
  body.push(el('p', { className: 'bc-muted' }, t('sh.intro')));
  body.push(el('p', { className: 'bc-muted day-not', 'data-sh-not': '' }, t('sh.not')));
  if (!site) body.push(el('p', { className: 'fa-warn', 'data-sh-nosite': '' }, t('day.sun.no-site')));
  body.push(el('div', { className: 'as-form' },
    sel('scope', [['rooms', t('sh.scope.rooms')], ['site', t('sh.scope.site')]], (v) => { SH.scope = v; SH.result = null; }),
    SH.scope === 'rooms' ? sel('room', [['all', t('sh.room.all')], ...rooms.map((r) => [r.id, [r.name, r.longName].filter(Boolean).join(' ') || '#' + r.id])], (v) => { SH.room = v; SH.result = null; }) : num('spacing', '0.25', 0.25, 10),
    sel('mode', [['day', t('sh.mode.day')], ['year', t('sh.mode.year')]], (v) => { SH.mode = v; SH.result = null; }),
    SH.mode === 'day' ? el('label', { className: 'fa-field' }, el('span', {}, t('day.sky.in.date')), el('input', { type: 'date', className: 'bc-input fa-input', value: '2026-' + SH.date, 'data-sh-in': 'date', onchange: (ev) => { const m = /^\d{4}-(\d{2}-\d{2})$/.exec(ev.target.value); if (m) { SH.date = m[1]; save(); } } })) : null,
    num('step', '1', 1, 60), num('target', '0.5', 0, 24)));
  body.push(el('p', { className: 'bc-muted' }, t('sh.side')));
  body.push(el('div', { className: 'fa-head' },
    el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-sh-run': '', disabled: SH.running || !site, onclick: run }, t('sh.btn.run')),
    SH.running ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-stop': '', onclick: () => { SH.stop = true; } }, t('sh.btn.stop')) : null,
    R ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-csv': '', onclick: csv }, t('sh.btn.csv')) : null,
    R ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-png': '', onclick: png }, t('sh.btn.png')) : null));
  if (SH.running) body.push(el('p', { className: 'bc-muted', 'data-sh-progress': '', role: 'status' }, SH.progress || t('sh.working', { p: 0 })));
  if (R) {
    const m0 = R.months[monthIx];
    body.push(el('p', { className: 'bc-muted', 'data-sh-sum': '' }, R.mode === 'year' ? t('sh.sum.year', { step: R.step, target: R.target }) : t('sh.sum.day', { date: R.date, step: R.step, target: R.target, n: m0.samples })));
    body.push(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-sh-table': '' },
      el('thead', {}, el('tr', {}, el('th', {}, t('day.col.room')), el('th', {}, t('sh.col.mean')), el('th', {}, t('sh.col.min')), el('th', {}, t('sh.col.over', { target: R.target })))),
      el('tbody', {}, ...R.groups.map((gr) => { const r = m0.groups.find((x) => x.key === gr.key), s = r.stats; return el('tr', { 'data-sh-row': gr.key, className: gr.key === openKey?.key ? 'is-on' : '', onclick: () => { SH.pick = gr.key; ctx.render(); } },
        el('td', {}, gr.name), el('td', {}, f1(s.mean) + ' h'), el('td', {}, f1(s.min) + ' h'), el('td', {}, Math.round(s.over * 100) + ' %')); })))));
    if (R.mode === 'year') {
      body.push(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-sh-year-table': '' },
        el('thead', {}, el('tr', {}, el('th', {}, t('day.col.room')), ...monthDates(2026).map((d, i) => el('th', { 'data-sh-month': i + 1 }, monthName(i))))),
        el('tbody', {}, ...R.groups.map((gr) => el('tr', { 'data-sh-year-row': gr.key }, el('td', {}, gr.name), ...R.months.map((mo, i) => el('td', { 'data-sh-mean': i + 1 }, f1(mo.groups.find((x) => x.key === gr.key).stats.mean)))))))));
      body.push(el('label', { className: 'fa-field' }, el('span', {}, t('sh.map.month')), el('select', { className: 'bc-input fa-input', 'data-sh-month-pick': '', onchange: (ev) => { SH.month = Number(ev.target.value); ctx.render(); } },
        ...monthDates(2026).map((d, i) => { const o = el('option', { value: String(i + 1) }, monthName(i)); if (i + 1 === SH.month) o.selected = true; return o; }))));
    }
    const grp = openKey, res = mapKey(grp);
    if (grp && res && grp.points.length) {
      body.push(el('figure', { className: 'as-figure' }, planOf(grp, res.hours, R.blockers, t('sh.map.label', { name: grp.name, mean: f1(res.stats.mean) })), legend()));
    }
    body.push(el('p', { className: 'bc-muted day-not' }, t('sh.not')));
  }
  return [el('details', { className: 'as-cobie', 'data-day-sunhours': '', open: SH.open || !!R || SH.running, ontoggle: (ev) => { SH.open = ev.target.open; } }, el('summary', {}, t('sh.h')), ...body)];
}
