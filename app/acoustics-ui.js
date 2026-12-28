/* SPDX-License-Identifier: Apache-2.0 */
/**
 * acoustics-ui.js — Room acoustics (0.8 EG.49, session bim-sim_PART_2): a <details> under People in the building (ui.inc data-eg49). The reverberation
 * time of every room by octave band (Sabine and Eyring) from the room's size and the finishes the person picks, a target they may set, and
 * listening: a voice, a clap or music (or the person's own sound file) played through an impulse response computed for the selected room.
 * The cores are acoustics-model.js, acoustics.js and acoustics-ir.js (DOM-free, tools/bimcraft-test/acoustics-test.mjs). The one thing written into the model is the reverberation
 * times the person types (acoustics-readings.js, 0.16 MW.1315).
 *
 *   mountAcoustics(host) → { render(), rooms(), play(kind) } | null
 *   host = { root, editor(), status(text, isError), download(name, data, type), problems?: window.ccProblems }
 */
import { el } from './ui-util.js';
import { getDisplayUnits, localizeQuantities, fmtM2, areaMark } from './model-units.js';   // GH.3-A: results in the picked unit
const Q = (s) => localizeQuantities(s, getDisplayUnits());
import { t } from './i18n.js';
import { acousticsRooms, acousticsGeometry, roomPairs, DEFAULT_FINISHES } from './acoustics-model.js';
import { traceRoom, echogramMetrics } from './geo.js';
import { insideRoom } from './simplify.js';
import { MATERIALS, materialKeys, BANDS, rtProblems, reverb } from './acoustics.js';
import { synthIR, drySample, listen, wavBytes } from './acoustics-ir.js';
import { allBands, parseWav, compare } from './metrics.js';
import { boxReverb } from './room-reverb.js';   // lib/acoustics/stat.js, served under another name: content blockers block ".../stat.js?" (#2112)
import { boxModes, schroederFrequency, modalGap } from './modes.js';
import { cleanPanels, cleanPanel, panelAlpha, panelExtras, scheduleRows, scheduleCsv, panelProblems, sameMounting } from './acoustics-panels.js';   // 0.16 MW.1079
import { airborneRating, impactRating, MATERIALS as WALLS, massLawBands } from './insul.js';
import { betweenFold } from './acoustics-between-ui.js';   // MW.1276: speech through the wall between two rooms
import { cleanReadings, toMeasured, roomSets, saveSetsOp, readRecords, MAX_SETS } from './acoustics-readings.js';   // 0.16 MW.1315

const SAVE = 'bimcraft.acoustics';
const num = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const label = (text, ctl) => el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, text), ctl);
const f2 = (v) => (Number.isFinite(v) ? (Math.round(v * 100) / 100).toFixed(2) : '–');

export function mountAcoustics(host) {
  const box = host.root?.querySelector('[data-eg49]');
  if (!box) return null;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) { saved = {}; }
  const S = { target: saved.target || '', T: saved.T || '20', RH: saved.RH || '50', finishes: saved.finishes || {}, defaults: saved.defaults || {}, room: '', sound: saved.sound || 'speech', dist: saved.dist || '4', people: saved.people || {}, pos: saved.pos || {}, panels: Object.fromEntries(Object.entries(saved.panels || {}).map(([k, v]) => [k, cleanPanels(v)])), pedit: null, place: '', dryFile: null, dryName: '' };
  S.bt = { open: false, from: '', to: '', bg: '35', ...(saved.bt || {}), walls: { ...(saved.bt?.walls || {}) }, doors: { ...(saved.bt?.doors || {}) } };
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify({ target: S.target, T: S.T, RH: S.RH, finishes: S.finishes, defaults: S.defaults, sound: S.sound, dist: S.dist, people: S.people, pos: S.pos, panels: S.panels, bt: S.bt })); } catch (e) { /* private window */ } };
  let ctx = null, node = null, src = null, last = [];
  const post = (list) => { try { src ||= (host.problems || window.ccProblems)?.source?.({ id: 'bimcraft.acoustics', kind: 'engine', label: t('eg49.title') }); src?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const settings = () => ({ env: { T: num(S.T) || 20, RH: num(S.RH) || 50 }, defaults: S.defaults, rooms: withPanels(), people: peopleMap() });
  // 0.16 MW.1079: each room's panels add their absorption beside the finishes (the saved finishes are not touched)
  const withPanels = () => { const m = {}; for (const k of new Set([...Object.keys(S.finishes), ...Object.keys(S.panels)])) { const ex = panelExtras(S.panels[k] || [], MATERIALS); m[k] = { ...(S.finishes[k] || {}), ...(ex.length ? { extra: [...((S.finishes[k] || {}).extra || []), ...ex] } : {}) }; } return m; };
  let psrc = null;
  const postPanels = (list) => { try { psrc ||= (host.problems || window.ccProblems)?.source?.({ id: 'bimcraft.acoustics.panels', kind: 'engine', label: t('eg49.pn.title') }); psrc?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const peopleMap = () => { const m = {}; for (const [k, v] of Object.entries(S.people)) if (Number.isFinite(num(v)) && num(v) > 0) m[k] = Math.floor(num(v)); return m; };
  const compute = () => { const ed = host.editor(); last = ed ? acousticsRooms(ed, settings()) : []; return last; };
  const sel = (attrs, opts, value) => { const s = el('select', { className: 'select-cc', ...attrs }, opts.map(([v, l]) => el('option', { value: String(v) }, l))); s.value = String(value); return s; };
  const mats = (kind) => materialKeys(kind).map((k) => [k, t('ac.mat.' + k)]);

  function notes(res) {
    return (res.notes || []).map((n) => el('p', { className: 'bc-note', 'data-eg49-note': n.key }, t(n.key, n)));
  }
  function detail(r) {
    const rows = [];
    const set = { ...DEFAULT_FINISHES, ...S.defaults, ...(S.finishes[r.id] || {}) };
    const pick = (k, kind, text) => {
      const s = sel({ 'data-eg49-finish': k }, mats(kind), set[k]);
      s.addEventListener('change', () => { S.finishes[r.id] = { ...(S.finishes[r.id] || {}), [k]: s.value }; keep(); render(); });
      return label(text + ' (' + t('eg49.src.' + (r.finishSource?.[k] || 'default')) + ')', s);
    };
    rows.push(el('p', { 'data-eg49-room': '' }, Q(t('eg49.roomline', { name: r.name, area: r.area_m2, h: r.height_m, v: r.volume_m3 }))));
    rows.push(pick('floor', 'floor', t('eg49.floor')), pick('wall', 'wall', t('eg49.walls')), pick('ceiling', 'ceiling', t('eg49.ceiling')));
    const ppl = el('input', { className: 'bc-input', type: 'number', min: '0', step: '1', value: S.people[r.id] ?? '', 'data-eg49-people': '', 'aria-label': t('eg49.people') });
    ppl.addEventListener('change', () => { if (ppl.value === '') delete S.people[r.id]; else S.people[r.id] = ppl.value; keep(); render(); });
    rows.push(label(t('eg49.people'), ppl));
    const extras = (r.spec.extra || []).filter((e) => e.n);
    if (extras.length) rows.push(el('p', { className: 'bc-muted', 'data-eg49-extras': '' }, extras.map((e) => t('eg49.extra.' + e.name, { n: e.n })).join('; ')));
    rows.push(panelsBlock(r));
    if (!r.res.ok) { rows.push(el('p', { className: 'bc-note' }, t('eg49.nores'))); return rows; }
    const head = ['', ...BANDS.map((f) => (f >= 1000 ? f / 1000 + ' k' : String(f)))];
    const row = (name, vals, attr) => el('tr', attr || {}, el('th', {}, name), ...vals.map((v) => el('td', {}, f2(v))));
    rows.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-bands': '' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))),
      el('tbody', {}, row(t('eg49.sabine'), r.res.bands.map((b) => b.sabine)), row(t('eg49.eyring'), r.res.bands.map((b) => b.eyring)), row(t('eg49.answer'), r.res.bands.map((b) => b.T), { 'data-eg49-answer': '' }), row(t('eg49.alpha'), r.res.bands.map((b) => b.alpha))))));
    rows.push(el('p', { 'data-eg49-mid': '' }, Q(t('eg49.mid', { t: f2(r.res.mid.T), mfp: f2(r.res.meanFreePath) }))));
    rows.push(...notes(r.res), el('p', { className: 'bc-muted' }, t('eg49.model')));
    return rows;
  }

  // 0.16 MW.1079: acoustic panels per room, how each was rated and how it is mounted. The check compares what the person typed; no report is read.
  const AREAF = { m: 1, cm: 1e-4, mm: 1e-6, in: 0.00064516, ftin: 0.09290304, ftdec: 0.09290304 };
  const metricLen = (u) => u === 'm' || u === 'cm' || u === 'mm';
  const areaF = () => AREAF[getDisplayUnits()] || 1;
  const lenF = () => (metricLen(getDisplayUnits()) ? 1 : 25.4);   // mm per typed unit: millimeters or inches
  const lenMk = () => (metricLen(getDisplayUnits()) ? 'mm' : 'in');
  const rnd = (v, d) => (Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d) : '');
  const KW = () => ({ direct: t('eg49.pn.m.direct'), gap: t('eg49.pn.m.gap'), hung: t('eg49.pn.m.hung'), unknown: t('eg49.pn.m.unknown') });
  const mountText = (m) => (m.kind === 'gap' || m.kind === 'hung' ? KW()[m.kind] + ' ' + rnd(m.mm / lenF(), 1) + ' ' + lenMk() : KW()[m.kind]);
  const ICON = { same: '✓', differs: '⚠', unknown: '?' };
  const checkEl = (c) => el('span', { className: 'bc-pn-check', 'data-eg49-pn-check': c }, ICON[c] + ' ' + t('eg49.pn.c.' + c));
  const meanOf = (p) => { const a = panelAlpha(p, MATERIALS); return a ? f2(Math.round((a[1] + a[2] + a[3] + a[4]) / 4 / 0.05) * 0.05) : '–'; };
  function panelEditor(r) {
    const e = S.pedit, p = e.panel || {}, k = {};
    const inp = (key, value, extra = {}) => { const i = el('input', { className: 'bc-input', type: 'text', inputMode: 'decimal', value, 'data-eg49-pn-f': key, 'aria-label': extra.label || key }); k[key] = i; return i; };
    const nameI = el('input', { className: 'bc-input', type: 'text', maxLength: '80', value: p.name || '', 'data-eg49-pn-f': 'name', 'aria-label': t('eg49.pn.name') }); k.name = nameI;
    const surf = sel({ 'data-eg49-pn-f': 'surface' }, ['wall', 'ceiling', 'free'].map((x) => [x, t('eg49.pn.s.' + x)]), p.surface || 'wall'); k.surface = surf;
    const area = inp('area', p.area_m2 ? rnd(p.area_m2 / areaF(), 2) : '', { label: t('eg49.pn.area', { u: areaMark(getDisplayUnits()) }) });
    const fin = sel({ 'data-eg49-pn-f': 'finish' }, [['', t('eg49.pn.finish.none')], ...Object.keys(MATERIALS).map((m) => [m, t('ac.mat.' + m)])], p.finish || ''); k.finish = fin;
    const figs = BANDS.map((f, i) => { const x = inp('a' + i, p.alpha ? String(p.alpha[i]) : '', { label: f + ' Hz' }); return label(f + ' Hz', x); });
    const mount = (pre, m, text) => {
      m = m || { kind: 'unknown' };
      const kd = sel({ 'data-eg49-pn-f': pre + 'k' }, ['direct', 'gap', 'hung', 'unknown'].map((x) => [x, t('eg49.pn.m.' + x)]), m.kind); k[pre + 'k'] = kd;
      const d = inp(pre + 'mm', m.mm ? rnd(m.mm / lenF(), 1) : '', { label: t('eg49.pn.dist', { u: lenMk() }) });
      const sync = () => { d.disabled = !(kd.value === 'gap' || kd.value === 'hung'); }; kd.addEventListener('change', sync); sync();
      return [label(text, kd), label(t('eg49.pn.dist', { u: lenMk() }), d)];
    };
    const src = el('input', { className: 'bc-input', type: 'text', maxLength: '120', value: p.source || '', 'data-eg49-pn-f': 'source', 'aria-label': t('eg49.pn.source') }); k.source = src;
    const err = el('p', { className: 'bc-note', role: 'alert', 'data-eg49-pn-error': '' });
    const numP = (v) => num(v);
    const save = () => {
      const o = (key) => k[key].value.trim();
      const as = BANDS.map((f, i) => o('a' + i)), anyA = as.some((x) => x !== ''), allA = as.every((x) => x !== '');
      if (anyA && !allA) { err.textContent = t('eg49.pn.bad.figs'); return; }
      const mt = (pre) => { const kind = o(pre + 'k'); const m = { kind }; if (kind === 'gap' || kind === 'hung') m.mm = numP(o(pre + 'mm')) * lenF(); return m; };
      const raw = { id: p.id, name: o('name'), surface: o('surface'), area_m2: numP(o('area')) * areaF(), alpha: anyA ? as.map(numP) : null, finish: o('finish') || null, rated: mt('r'), built: mt('b'), source: o('source') };
      const c = cleanPanel(raw);
      if (!c) { err.textContent = t('eg49.pn.bad'); return; }
      const list = (S.panels[r.id] || []).slice(), at = list.findIndex((x) => x.id === c.id);
      if (at >= 0) list[at] = c; else if (list.length < 60) list.push(c); else { err.textContent = t('eg49.pn.many'); return; }
      S.panels[r.id] = list; S.pedit = null; keep(); render();
    };
    
    return el('div', { className: 'bc-pn-editor', 'data-eg49-pn-editor': '', role: 'group', 'aria-label': t('eg49.pn.editor') },
      label(t('eg49.pn.name'), nameI), label(t('eg49.pn.surface'), surf), label(t('eg49.pn.area', { u: areaMark(getDisplayUnits()) }), area),
      el('p', { className: 'bc-muted' }, t('eg49.pn.figs.hint')), label(t('eg49.pn.finish'), fin), ...figs,
      ...mount('r', p.rated, t('eg49.pn.rated')), ...mount('b', p.built, t('eg49.pn.built')), label(t('eg49.pn.source'), src), err,
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg49-pn-save': '', onClick: save }, t('eg49.pn.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-pn-cancel': '', onClick: () => { S.pedit = null; render(); } }, t('eg49.pn.cancel'))));
  }
  function panelsBlock(r) {
    const list = S.panels[r.id] || [], editing = S.pedit && S.pedit.room === r.id;
    const rowsEl = list.map((p) => el('tr', { 'data-eg49-pn-row': p.id },
      el('td', {}, p.name), el('td', {}, t('eg49.pn.s.' + p.surface)), el('td', {}, fmtM2(p.area_m2, getDisplayUnits())), el('td', {}, meanOf(p)), el('td', {}, mountText(p.rated)), el('td', {}, mountText(p.built)), el('td', {}, checkEl(sameMounting(p.rated, p.built))),
      el('td', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-pn-edit': p.id, onClick: () => { S.pedit = { room: r.id, panel: p }; render(); } }, t('eg49.pn.edit')),
        ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-pn-remove': p.id, onClick: () => { S.panels[r.id] = list.filter((x) => x !== p); if (!S.panels[r.id].length) delete S.panels[r.id]; keep(); render(); } }, t('eg49.pn.remove')))));
    const head = [t('eg49.pn.name'), t('eg49.pn.surface'), t('eg49.pn.col.area'), t('eg49.pn.col.mean'), t('eg49.pn.rated'), t('eg49.pn.built'), t('eg49.pn.check'), ''];
    const d = el('details', { className: 'bc-find-details', 'data-eg49-panels': '', open: editing || (S.pnOpen === undefined ? list.length > 0 : S.pnOpen) }, el('summary', { className: 'bc-h' }, t('eg49.pn.title')),
      el('p', { className: 'bc-muted' }, t('eg49.pn.intro')),
      list.length ? el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-pn-table': '' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...rowsEl))) : el('p', { className: 'bc-muted' }, t('eg49.pn.none')),
      editing ? panelEditor(r) : el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-pn-add': '', onClick: () => { S.pedit = { room: r.id, panel: null }; render(); } }, t('eg49.pn.add'))));
    d.addEventListener('toggle', () => { S.pnOpen = d.open; });
    return d;
  }
  const csvLabels = () => ({ head: [t('eg49.pn.h.level'), t('eg49.pn.h.room'), t('eg49.pn.name'), t('eg49.pn.surface'), t('eg49.pn.h.area'), ...BANDS.map((f) => f + ' Hz'), t('eg49.pn.col.mean'), t('eg49.pn.rated'), t('eg49.pn.built'), t('eg49.pn.check'), t('eg49.pn.source')],
    surface: { wall: t('eg49.pn.s.wall'), ceiling: t('eg49.pn.s.ceiling'), free: t('eg49.pn.s.free') }, mounting: KW(), check: { same: t('eg49.pn.c.same'), differs: t('eg49.pn.c.differs'), unknown: t('eg49.pn.c.unknown') } });
  function scheduleBlock(rows) {
    const head = [t('eg49.pn.h.level'), t('eg49.pn.h.room'), t('eg49.pn.name'), t('eg49.pn.surface'), t('eg49.pn.col.area'), t('eg49.pn.col.mean'), t('eg49.pn.rated'), t('eg49.pn.built'), t('eg49.pn.check'), t('eg49.pn.source')];
    const body = rows.map((x) => el('tr', { 'data-eg49-pn-sched-row': x.id }, el('td', {}, x.level), el('td', {}, x.room), el('td', {}, x.panel), el('td', {}, t('eg49.pn.s.' + x.surface)), el('td', {}, fmtM2(x.area_m2, getDisplayUnits())),
      el('td', {}, x.mean == null ? '–' : f2(x.mean)), el('td', {}, mountText(x.rated)), el('td', {}, mountText(x.built)), el('td', {}, checkEl(x.check)), el('td', {}, x.source)));
    return el('div', { 'data-eg49-pn-schedule': '' }, el('p', { className: 'bc-h' }, t('eg49.pn.sched')),
      rows.length ? el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-pn-sched': '' }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...body))) : el('p', { className: 'bc-muted' }, t('eg49.pn.sched.none')),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-pn-csv': '', disabled: !rows.length, onClick: () => {
        const nm = String((host.fileName && host.fileName()) || 'model').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'model';
        host.download(nm + '-acoustic-panels.csv', scheduleCsv(rows, csvLabels()), 'text/csv;charset=utf-8');
      } }, t('eg49.pn.csv'))));
  }

  async function audioCtx() { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') await ctx.resume(); return ctx; }
  function dry(sr) { return S.dryFile && S.sound === 'file' ? S.dryFile : drySample(S.sound, sr); }
  // 0.8 EG.49 (bim-sim_PART_3): a source and a listener the person places on the room's plan (mm in the plan; the room's low corner is the origin of the IR's box)
  const lowCorner = (r) => [Math.min(...r.poly.map((p) => p[0])), Math.min(...r.poly.map((p) => p[1]))];
  const toBox = (r, p, z) => { const [x0, y0] = lowCorner(r); return [(p[0] - x0) / 1000, (p[1] - y0) / 1000, z]; };
  function makeIR(r, sr) {
    const pos = S.pos[r.id] || {};
    return synthIR(r.res, { sr, distance: Math.max(0.5, num(S.dist) || 4), seed: 1, box: r.box, source: pos.src ? toBox(r, pos.src, 1.5) : null, listener: pos.lis ? toBox(r, pos.lis, 1.2) : null });
  }
  function placer(r) {
    const c = el('canvas', { 'data-eg49-plan': '', role: 'img', 'aria-label': t('eg49.plan.alt'), style: 'width:100%;height:11rem;border:1px solid var(--grid);cursor:crosshair' });
    const [x0, y0] = lowCorner(r), x1 = Math.max(...r.poly.map((p) => p[0])), y1 = Math.max(...r.poly.map((p) => p[1])), pos = S.pos[r.id] || {};
    const geom = () => { const dpr = window.devicePixelRatio || 1, W = c.clientWidth * dpr, H = c.clientHeight * dpr, pad = 10 * dpr, k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1)); return { dpr, W, H, pad, k }; };
    const draw = () => {
      const { dpr, W, H, pad, k } = geom(), ctx = c.getContext('2d'), cs = getComputedStyle(host.root), ink = cs.getPropertyValue('--ink').trim() || '#222';
      c.width = W; c.height = H; ctx.clearRect(0, 0, W, H); ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, dpr);
      const X = (v) => pad + (v - x0) * k, Y = (v) => H - pad - (v - y0) * k;
      ctx.beginPath(); r.poly.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.stroke();
      const dot = (p, color, ch) => { if (!p) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 6 * dpr, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = (9 * dpr) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ch, X(p[0]), Y(p[1]) + 3 * dpr); };
      if (pos.src && pos.lis) { ctx.setLineDash([4 * dpr, 4 * dpr]); ctx.beginPath(); ctx.moveTo(X(pos.src[0]), Y(pos.src[1])); ctx.lineTo(X(pos.lis[0]), Y(pos.lis[1])); ctx.stroke(); ctx.setLineDash([]); }
      dot(pos.src, '#d9822b', 'S'); dot(pos.lis, '#2a6fdb', 'L');
    };
    c.addEventListener('click', (e) => {
      if (!S.place) return;
      const b = c.getBoundingClientRect(), { dpr, H, pad, k } = geom(), px = (e.clientX - b.left) * dpr, py = (e.clientY - b.top) * dpr;
      const p = [x0 + (px - pad) / k, y0 + (H - pad - py) / k];
      S.pos[r.id] = { ...(S.pos[r.id] || {}), [S.place]: p.map(Math.round) }; S.place = ''; keep(); render();
    });
    setTimeout(draw, 0);
    const btn = (k, text) => el('button', { type: 'button', className: (S.place === k ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', 'data-eg49-place': k, onClick: () => { S.place = S.place === k ? '' : k; render(); } }, text);
    const d = pos.src && pos.lis ? Math.hypot(pos.src[0] - pos.lis[0], pos.src[1] - pos.lis[1]) / 1000 : null;
    return el('div', { 'data-eg49-placer': '' }, el('p', { className: 'bc-h' }, t('eg49.place.title')), el('p', { className: 'bc-muted' }, t(S.place ? 'eg49.place.click' : 'eg49.place.hint')), c,
      el('div', { className: 'bc-find-row' }, btn('src', t('eg49.place.src')), btn('lis', t('eg49.place.lis')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-place-clear': '', onClick: () => { delete S.pos[r.id]; S.place = ''; keep(); render(); } }, t('eg49.place.clear'))),
      pos.src && pos.lis ? el('p', { 'data-eg49-placed': '' }, Q(t('eg49.place.dist', { d: f2(Math.max(0.3, d)) }))) : null);
  }
  function stopNow() { try { node?.stop(); } catch (e) { /* already stopped */ } node = null; }
  async function play(inRoom) {
    const r = last.find((x) => x.id === S.room);
    if (!r?.res.ok) { host.status(t('eg49.nores'), true); return; }
    const c = await audioCtx(), sr = c.sampleRate > 48000 ? 48000 : c.sampleRate, d = dry(sr), x = inRoom ? listen(d, makeIR(r, sr).ir) : d;
    const buf = c.createBuffer(1, x.length, sr);
    buf.copyToChannel(x, 0);
    stopNow();
    node = c.createBufferSource(); node.buffer = buf; node.connect(c.destination); node.start();
    host.status(t(inRoom ? 'eg49.playing.room' : 'eg49.playing.dry', { name: r.name }));
  }
  function saveIR(inRoom) {
    const r = last.find((x) => x.id === S.room);
    if (!r?.res.ok) return;
    const sr = 44100, ir = makeIR(r, sr), data = inRoom ? listen(dry(sr), ir.ir) : ir.ir;
    host.download((inRoom ? 'in-' : 'impulse-') + r.name.replace(/[^\w-]+/g, '_') + '.wav', wavBytes(data, sr), 'audio/wav');
  }

  // 0.16 MW.1315: reverberation times typed from a meter, kept in the model with the room (one undo step each)
  let drawn = '';   // the readings the panel last showed, so an edit, undo or redo elsewhere redraws only when they changed
  const stamp = () => { const ed = host.editor(); try { return ed ? JSON.stringify(readRecords(ed)) : ''; } catch (e) { return ''; } };
  function storeSets(r, sets, undoLabel) {
    const ed = host.editor();
    if (!ed) return false;
    try { ed.modelChange(saveSetsOp(last, r, sets), { label: undoLabel, verb: null }); } catch (e) { host.status(e.key ? t(e.key) : e.message, true); return false; }
    host.afterEdit?.();
    return true;
  }
  function typedForm(r, sets) {
    const boxes = BANDS.map((f) => el('input', { className: 'bc-input', type: 'text', inputMode: 'decimal', 'data-eg49-rd-band': String(f), 'aria-label': t('eg49.m.typed.band', { f }) }));
    const date = el('input', { className: 'bc-input', type: 'date', 'data-eg49-rd-date': '', 'aria-label': t('eg49.m.typed.date') });
    const note = el('input', { className: 'bc-input', type: 'text', maxLength: '80', 'data-eg49-rd-note': '', 'aria-label': t('eg49.m.typed.note') });
    const err = el('p', { className: 'bc-note', role: 'alert', 'data-eg49-rd-error': '' });
    const add = () => {
      const c = cleanReadings({ t: boxes.map((b) => b.value), date: date.value, note: note.value });
      if (!c.ok) { err.textContent = t('eg49.m.typed.bad.' + c.why); return; }
      if (sets.length >= MAX_SETS) { err.textContent = t('eg49.m.typed.many', { n: MAX_SETS }); return; }
      (S.rdPick ||= {})[r.id] = c.set.id;
      if (storeSets(r, [...sets, c.set], t('eg49.m.typed.undo.add'))) render();
    };
    const out = [el('p', { className: 'bc-h' }, t('eg49.m.typed.title')), el('p', { className: 'bc-muted' }, t('eg49.m.typed.intro')),
      el('div', { 'data-eg49-rd-row': '', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(4.5rem,1fr));gap:.25rem' },
        ...boxes.map((b, i) => { const l = label(BANDS[i] + ' Hz', b); l.style.cssText = 'display:flex;flex-direction:column;align-items:stretch;min-width:0'; b.style.cssText = 'width:100%;min-width:0'; return l; })),
      label(t('eg49.m.typed.date'), date), label(t('eg49.m.typed.note'), note), err,
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-rd-add': '', onClick: add }, t('eg49.m.typed.add')))];
    if (sets.length) {
      const name = (x, i) => [x.date, x.note].filter(Boolean).join(' · ') || t('eg49.m.typed.set', { n: i + 1 });
      const pick = sel({ 'data-eg49-rd-pick': '' }, sets.map((x, i) => [x.id, name(x, i)]), picked(r, sets).id);
      pick.addEventListener('change', () => { (S.rdPick ||= {})[r.id] = pick.value; render(); });
      out.push(label(t('eg49.m.typed.pick'), pick), el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg49-rd-remove': '', onClick: () => {
        const gone = picked(r, sets).id;
        if (storeSets(r, sets.filter((x) => x.id !== gone), t('eg49.m.typed.undo.remove'))) render();
      } }, t('eg49.m.typed.remove'))));
    }
    return el('div', { 'data-eg49-rd': '' }, ...out);
  }
  const picked = (r, sets) => sets.find((x) => x.id === S.rdPick?.[r.id]) || sets[sets.length - 1] || null;

  // ISO 3382-1 measures of the computed response, beside a measured one (0.8 XE.3 S1)
  function measures(r) {
    const keys = ['t30', 't20', 'edt', 'c50', 'c80', 'd50'], fmt = (k, v) => (v == null ? '–' : k === 'd50' ? v.toFixed(2) : k.startsWith('c') ? v.toFixed(1) : v.toFixed(2));
    const calc = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg49-measures': '', onClick: () => { try { S.pred = allBands(makeIR(r, 44100).ir, 44100); S.predRoom = r.id; } catch (e) { S.pred = null; } render(); } }, t('eg49.m.calc'));
    const file = el('input', { type: 'file', accept: '.wav,audio/wav', 'data-eg49-meas-file': '', 'aria-label': t('eg49.m.load') });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try { const w = parseWav(new Uint8Array(await f.arrayBuffer())); S.meas = allBands(w.x, w.sr, { noise: 'auto' }); S.measName = f.name; render(); } catch (e) { host.status(t('eg49.m.bad'), true); }
    });
    const out = [el('p', { className: 'bc-h' }, t('eg49.m.title')), el('p', { className: 'bc-muted' }, t('eg49.m.intro')), el('div', { className: 'bc-find-row' }, calc), label(t('eg49.m.load'), file)];
    let sets = [];
    try { sets = roomSets(host.editor(), last, r); } catch (e) { console.error(e); }
    out.push(typedForm(r, sets));
    const typed = picked(r, sets);
    if (S.pred && S.predRoom === r.id) {
      const cmp = S.meas ? compare(S.pred, S.meas) : [], bad = new Set(cmp.filter((c) => !c.within).map((c) => c.key + c.f));
      const head = el('tr', {}, el('th', {}, ''), ...BANDS.map((b) => el('th', {}, b + ' Hz')));
      const rows = [];
      const tm = typed ? toMeasured(typed) : null, tbad = new Set(tm ? compare(S.pred, tm).filter((c) => !c.within).map((c) => c.f) : []);
      for (const k of keys) {
        rows.push(el('tr', { 'data-eg49-m': k + '-pred' }, el('th', {}, t('eg49.m.k.' + k) + ' ' + t('eg49.m.pred')), ...S.pred.bands.map((b) => el('td', {}, fmt(k, b[k])))));
        if (S.meas) {
          rows.push(el('tr', { 'data-eg49-m': k + '-meas' }, el('th', {}, t('eg49.m.k.' + k) + ' ' + t('eg49.m.meas')), ...S.meas.bands.map((b) => el('td', {}, fmt(k, b[k])))));
          rows.push(el('tr', { 'data-eg49-m': k + '-diff' }, el('th', {}, t('eg49.m.diff')), ...S.pred.bands.map((b, i) => { const d = S.pred.bands[i][k] != null && S.meas.bands[i][k] != null ? S.pred.bands[i][k] - S.meas.bands[i][k] : null; return el('td', {}, (d == null ? '–' : (d > 0 ? '+' : '') + fmt(k, d)) + (bad.has(k + b.f) ? ' ⚠' : '')); })));
        }
        if (k === 't30' && tm) {
          rows.push(el('tr', { 'data-eg49-m': 't30-typed' }, el('th', {}, t('eg49.m.typed.row')), ...tm.bands.map((b) => el('td', {}, fmt(k, b.t30)))));
          rows.push(el('tr', { 'data-eg49-m': 't30-tdiff' }, el('th', {}, t('eg49.m.typed.diff')), ...S.pred.bands.map((b, i) => { const d = b.t30 != null && tm.bands[i].t30 != null ? b.t30 - tm.bands[i].t30 : null; return el('td', {}, (d == null ? '–' : (d > 0 ? '+' : '') + fmt(k, d)) + (tbad.has(b.f) ? ' ⚠' : '')); })));
        }
      }
      out.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-mtable': '' }, el('thead', {}, head), el('tbody', {}, ...rows))));
    }
    out.push(el('p', { className: 'bc-muted' }, t('eg49.m.note')));
    return out;
  }
  // The room's real shape, ray-traced (0.11 XE.3 S2, sound-11): simplify.js turns the plan, its walls' finishes and its openings into a closed model of
  // convex surfaces; geo.js traces rays from the source to the listener the person placed. Energy only, above the Schroeder frequency; scattering 0.1 is an assumption.
  function traced(r) {
    const out = [el('p', { className: 'bc-h' }, t('eg49.g.title')), el('p', { className: 'bc-muted' }, t('eg49.g.intro'))];
    const tol = el('input', { className: 'bc-input', type: 'number', min: '0', step: '10', value: S.gtol ?? '50', 'data-eg49-gtol': '', 'aria-label': t('eg49.g.tol') });
    tol.addEventListener('change', () => { S.gtol = tol.value; });
    const res = S.geo && S.geo.room === r.id ? S.geo : null;
    const go = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg49-trace': '', onClick: () => {
      go.disabled = true; go.textContent = t('eg49.g.busy');
      setTimeout(() => { try { S.geo = { room: r.id, ...runTrace(r, Math.max(0, num(tol.value) || 0) / 1000) }; } catch (e) { S.geo = { room: r.id, error: String(e && e.message || e) }; } render(); }, 20);
    } }, t('eg49.g.run'));
    out.push(label(t('eg49.g.tol'), tol), el('div', { className: 'bc-find-row' }, go));
    if (res?.error) out.push(el('p', { className: 'bc-note', 'data-eg49-g-error': '' }, res.error));
    if (res && !res.error) {
      out.push(el('p', { 'data-eg49-g-model': '' }, Q(t('eg49.g.model', { n: res.surfaces, v: f2(res.volume), corners: res.corners, removed: res.removed, ms: res.ms, rays: res.rays }))));
      for (const n of res.notes) out.push(el('p', { className: 'bc-muted', 'data-eg49-g-note': n.key }, t(n.key, n)));
      const head = el('tr', {}, el('th', {}, ''), ...BANDS.map((b) => el('th', {}, b + ' Hz')));
      const row = (k, name, vals, fmt) => el('tr', { 'data-eg49-g': k }, el('th', {}, name), ...vals.map((v) => el('td', {}, v == null || !Number.isFinite(v) ? '–' : fmt(v))));
      out.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-gtable': '' }, el('thead', {}, head), el('tbody', {},
        row('t30', t('eg49.g.t30'), res.bands.map((b) => b.t30 ?? b.t20), f2), row('edt', t('eg49.g.edt'), res.bands.map((b) => b.edt), f2),
        row('c80', t('eg49.g.c80'), res.bands.map((b) => b.c80), (v) => v.toFixed(1)), row('d50', t('eg49.g.d50'), res.bands.map((b) => b.d50), (v) => v.toFixed(2)),
        row('same', t('eg49.g.same'), res.same, f2), row('stat', t('eg49.g.stat'), r.res.ok ? r.res.bands.map((b) => b.T) : BANDS.map(() => null), f2)))));
      out.push(el('p', { className: 'bc-muted' }, t('eg49.g.note')));
    }
    return out;
  }
  function runTrace(r, tolM) {
    const g = acousticsGeometry(r, { tol: tolM });
    if (!g.ok) return { error: t(g.reason === 'nomaterial' ? 'eg49.g.nomat' : g.reason === 'open' ? 'eg49.g.open' : 'eg49.nores', { key: g.key || '' }) };
    const pos = S.pos[r.id] || {}, xs = g.poly.map((p) => p[0]), ys = g.poly.map((p) => p[1]);
    const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const src = pos.src ? toBox(r, pos.src, 1.5) : [mid[0] - (Math.max(...xs) - Math.min(...xs)) / 4, mid[1], 1.5], lis = pos.lis ? toBox(r, pos.lis, 1.2) : [mid[0] + (Math.max(...xs) - Math.min(...xs)) / 4, mid[1], 1.2];
    const z = (p) => [p[0], p[1], Math.min(p[2], g.z1 - 0.3)];
    // a point placed on or past a wall is moved in along the line to the middle of the nearest floor piece (convex, so its middle is inside), and the panel says so
    const pieces = g.surfaces.filter((f) => f.part === 'floor').map((f) => [f.pts.reduce((a2, q) => a2 + q[0], 0) / f.pts.length, f.pts.reduce((a2, q) => a2 + q[1], 0) / f.pts.length]);
    const pull = (p, margin) => {
      if (insideRoom(g, p, margin)) return { p, moved: false };
      const c = pieces.slice().sort((u, v) => Math.hypot(u[0] - p[0], u[1] - p[1]) - Math.hypot(v[0] - p[0], v[1] - p[1]))[0];
      for (let k = 1; k <= 40; k++) { const q = [p[0] + (c[0] - p[0]) * k / 40, p[1] + (c[1] - p[1]) * k / 40, p[2]]; if (insideRoom(g, q, margin)) return { p: q, moved: true }; }
      return null;
    };
    const ps = pull(z(src), 0.25), pl = pull(z(lis), 0.3);
    if (!ps || !pl) return { error: t('eg49.g.outside') };
    const notes = ps.moved || pl.moved ? [{ key: 'eg49.g.moved' }] : [];
    const T = r.res.ok ? Math.max(...r.res.bands.map((b) => b.T)) : 1, rays = 8000, t0 = Date.now();
    const eg = traceRoom(g, ps.p, pl.p, { rays, sr: 4000, tmax: Math.min(3, Math.max(0.6, 1.2 * T)), radius: 0.3, seed: 1, env: { T: num(S.T) || 20, RH: num(S.RH) || 50 } });
    const same = reverb(g.spec, { T: num(S.T) || 20, RH: num(S.RH) || 50 });
    return { bands: echogramMetrics(eg), same: same.ok ? same.bands.map((b) => b.T) : BANDS.map(() => null), surfaces: g.surfaces.length, volume: g.volume_m3, corners: g.poly.length, removed: g.removed.vertices, notes: [...notes, ...g.notes], ms: Date.now() - t0, rays };
  }
  // ISO 717 ratings and the mass law (0.8 XE.3 S3, first part)
  function insulation() {
    const ta = el('textarea', { className: 'bc-input', rows: '2', 'data-eg49-rvals': '', 'aria-label': t('eg49.i.vals'), value: S.rvals || '' });
    ta.addEventListener('change', () => { S.rvals = ta.value; });
    const kind = sel({ 'data-eg49-rkind': '' }, [['air', t('eg49.i.kind.air')], ['imp', t('eg49.i.kind.imp')]], S.rkind || 'air');
    kind.addEventListener('change', () => { S.rkind = kind.value; });
    const res = el('p', { 'data-eg49-rating': '' });
    const rate = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg49-rate': '', onClick: () => {
      try {
        const v = ta.value.split(/[\s,;]+/).filter(Boolean).map(Number);
        if (kind.value === 'imp') { const x = impactRating(v); res.textContent = t('eg49.i.imp', { lnw: x.Lnw, ci: x.CI }); } else { const x = airborneRating(v); res.textContent = t('eg49.i.air', { rw: x.Rw, c: x.C, ctr: x.Ctr }); }
      } catch (e) { res.textContent = t('eg49.i.bad'); }
    } }, t('eg49.i.rate'));
    const mat = sel({ 'data-eg49-wall-mat': '' }, Object.keys(WALLS).map((k) => [k, t('eg49.i.mat.' + k)]), S.wmat || 'gypsum'), th = el('input', { className: 'bc-input', type: 'number', min: '1', step: '1', value: S.wh || '12.5', 'data-eg49-wall-h': '', 'aria-label': t('eg49.i.mass.h') });
    const ml = el('div', { 'data-eg49-mass': '' });
    const mass = () => {
      S.wmat = mat.value; S.wh = th.value;
      const h = num(th.value) / 1000;
      if (!(h > 0)) { ml.replaceChildren(); return; }
      const m = massLawBands({ ...WALLS[mat.value], h });
      ml.replaceChildren(el('p', {}, t('eg49.i.mass.fc', { fc: Math.round(m.fc), m: Math.round(m.m * 10) / 10 })),
        el('p', {}, m.bands.map((b) => b.f + ' Hz: ' + (b.R == null ? t('eg49.i.mass.none') : Math.round(b.R * 10) / 10 + ' dB')).join('; ')));
    };
    mat.addEventListener('change', mass); th.addEventListener('input', mass); mass();
    return [el('p', { className: 'bc-h' }, t('eg49.i.title')), el('p', { className: 'bc-muted' }, t('eg49.i.intro')), label(t('eg49.i.kind'), kind), label(t('eg49.i.vals'), ta), el('div', { className: 'bc-find-row' }, rate), res,
      el('p', { className: 'bc-h' }, t('eg49.i.mass.title')), label(t('eg49.i.mass.mat'), mat), label(t('eg49.i.mass.h'), th), ml, el('p', { className: 'bc-muted' }, t('eg49.i.mass.note'))];
  }

  // Uneven absorption and room modes of a box room (0.8 XE.3 S2 stat / S6 modes, ind_PART_4). Box rooms only; the person types the box, the finishes come from the list.
  function boxShape(r) {
    if (!S.bx) { const h = 2.7, a = r.volume_m3 / h; S.bx = String(Math.round(Math.sqrt(a * 1.4) * 10) / 10); S.by = String(Math.round(a / Math.sqrt(a * 1.4) * 10) / 10); S.bz = String(h); S.bf = S.bf || 'carpet'; S.bc = S.bc || 'ceiling-board'; S.bw = S.bw || 'plaster'; }
    const inp = (k, key) => { const i = el('input', { className: 'bc-input', value: S[k], 'data-eg49-box': k, 'aria-label': t(key) }); i.addEventListener('change', () => { S[k] = i.value; keep(); render(); }); return label(t(key), i); };
    const pick = (k, kind, key) => { const c = sel({ 'data-eg49-box-mat': k }, materialKeys(kind).map((m) => [m, t('ac.mat.' + m)]), S[k]); c.addEventListener('change', () => { S[k] = c.value; keep(); render(); }); return label(t(key), c); };
    const lx = num(S.bx), ly = num(S.by), lz = num(S.bz), out = [el('p', { className: 'bc-h' }, t('eg49.u.title')), el('p', { className: 'bc-muted' }, t('eg49.u.intro')),
      inp('bx', 'eg49.u.lx'), inp('by', 'eg49.u.ly'), inp('bz', 'eg49.u.lz'), pick('bf', 'floor', 'eg49.u.floor'), pick('bc', 'ceiling', 'eg49.u.ceil'), pick('bw', 'wall', 'eg49.u.wall')];
    if (!(lx > 0 && ly > 0 && lz > 0)) return out;
    const a = (k) => MATERIALS[S[k]].alpha, res = boxReverb({ lx, ly, lz, pairs: { floor: a('bf'), ceiling: a('bc'), west: a('bw'), east: a('bw'), south: a('bw'), north: a('bw') } }, { T: num(S.T), RH: num(S.RH) });
    if (!res.ok) return out;
    const head = el('tr', {}, el('th', {}, ''), ...BANDS.map((b) => el('th', {}, b + ' Hz')));
    out.push(el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-utable': '' }, el('thead', {}, head),
      el('tbody', {}, ...['sabine', 'eyring', 'fitzroy', 'arau'].map((k) => el('tr', { 'data-eg49-u': k }, el('th', {}, t('eg49.u.k.' + k)), ...res.bands.map((b) => el('td', {}, f2(b[k])))))))));
    if (res.notes.length) out.push(el('p', { className: 'bc-muted', 'data-eg49-u-uneven': '' }, t('eg49.u.uneven')));
    const mid = (res.bands[2].arau + res.bands[3].arau) / 2, fs = schroederFrequency(mid, res.V), modes = boxModes({ lx, ly, lz }, { fmax: Math.max(120, Math.ceil(fs)) });
    out.push(el('p', { className: 'bc-h' }, t('eg49.u.modes')), el('p', { 'data-eg49-schroeder': '' }, t('eg49.u.fs', { fs: Math.round(fs), t: f2(mid) })),
      el('p', { 'data-eg49-modes': '' }, modes.slice(0, 12).map((m) => m.n.join('') + ' ' + (Math.round(m.f * 10) / 10) + ' Hz').join('; ')),
      el('p', { className: 'bc-muted' }, t('eg49.u.modes.note', { gap: f2(modalGap(modes, 120)) })));
    return out;
  }

  const between = (rooms) => betweenFold({ state: S.bt, keep, render, rooms, pairs: () => roomPairs(host.editor(), rooms), download: host.download, fileName: host.fileName });

  function render() {
    const ed = host.editor();
    drawn = stamp();
    if (!ed) { box.replaceChildren(el('p', { className: 'bc-muted' }, t('eg49.nomodel'))); return; }
    const rooms = compute();
    if (!rooms.length) { box.replaceChildren(el('p', { className: 'bc-muted' }, t('eg49.norooms'))); post([]); postPanels([]); return; }
    if (!rooms.find((r) => r.id === S.room)) S.room = rooms[0].id;
    const field = (k, text) => { const i = el('input', { className: 'bc-input', value: S[k], 'data-eg49-field': k, 'aria-label': text }); i.addEventListener('change', () => { S[k] = i.value; keep(); render(); }); return label(text, i); };
    const rs = sel({ 'data-eg49-select': '' }, rooms.map((r) => [r.id, r.levelName + ' · ' + r.name]), S.room);
    rs.addEventListener('change', () => { S.room = rs.value; render(); });
    const tgt = num(S.target) > 0 ? num(S.target) : null;
    post(rtProblems(rooms, { target: tgt, t }));
    const prow = scheduleRows(rooms, S.panels, MATERIALS);
    postPanels(panelProblems(prow, t));
    const r = rooms.find((x) => x.id === S.room);
    const out = [el('p', { className: 'bc-muted' }, t('eg49.intro')), field('target', t('eg49.target')), field('T', t('eg49.temp')), field('RH', t('eg49.rh')),
      el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', 'data-eg49-rooms': '' }, el('thead', {}, el('tr', {}, ...[t('eg49.col.room'), t('eg49.col.vol'), t('eg49.col.mid'), t('eg49.col.vs')].map((h) => el('th', {}, h)))),
        el('tbody', {}, ...rooms.map((x) => el('tr', { 'data-eg49-row': x.id }, el('td', {}, x.levelName + ' · ' + x.name), el('td', {}, Q(String(x.volume_m3) + ' m³')), el('td', {}, x.res.ok ? f2(x.res.mid.T) + ' s' : '–'),
          el('td', {}, !x.res.ok || !tgt ? '' : x.res.mid.T > tgt ? '⚠ ' + t('eg49.over') : '✓')))))),
      scheduleBlock(prow), label(t('eg49.pick'), rs), ...detail(r)];
    // listening
    const snd = sel({ 'data-eg49-sound': '' }, [['speech', t('eg49.snd.speech')], ['clap', t('eg49.snd.clap')], ['music', t('eg49.snd.music')], ...(S.dryFile ? [['file', t('eg49.snd.file', { name: S.dryName })]] : [])], S.sound);
    snd.addEventListener('change', () => { S.sound = snd.value; keep(); });
    const file = el('input', { type: 'file', accept: 'audio/*', 'data-eg49-file': '', 'aria-label': t('eg49.snd.load') });
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const c = await audioCtx(), buf = await c.decodeAudioData(await f.arrayBuffer());
        const m = new Float32Array(buf.length), chs = buf.numberOfChannels;
        for (let k = 0; k < chs; k++) { const d = buf.getChannelData(k); for (let i = 0; i < m.length; i++) m[i] += d[i] / chs; }
        S.dryFile = m.length > buf.sampleRate * 20 ? m.slice(0, buf.sampleRate * 20) : m; S.dryName = f.name; S.sound = 'file'; render();
      } catch (e) { host.status(t('eg49.snd.bad'), true); }
    });
    const btn = (attr, text, fn, cls = 'btn-line') => el('button', { type: 'button', className: cls + ' btn-sm-cc', ...attr, onClick: fn }, text);
    out.push(placer(r), el('p', { className: 'bc-h' }, t('eg49.listen')), label(t('eg49.sound'), snd), label(t('eg49.snd.load'), file), ...(S.pos[r.id]?.src && S.pos[r.id]?.lis ? [] : [field('dist', t('eg49.dist'))]),
      el('div', { className: 'bc-find-row' }, btn({ 'data-eg49-dry': '' }, t('eg49.play.dry'), () => play(false)), btn({ 'data-eg49-room-play': '' }, t('eg49.play.room'), () => play(true), 'btn-plot'), btn({ 'data-eg49-stop': '' }, t('eg49.stop'), stopNow)),
      el('div', { className: 'bc-find-row' }, btn({ 'data-eg49-save-ir': '' }, t('eg49.save.ir'), () => saveIR(false)), btn({ 'data-eg49-save-room': '' }, t('eg49.save.room'), () => saveIR(true))),
      el('p', { className: 'bc-muted' }, t('eg49.ir.model')), ...measures(r), ...traced(r), ...boxShape(r), ...insulation(), between(rooms));
    box.replaceChildren(...out.filter(Boolean));
  }
  window.addEventListener('bimcraft-units', () => { try { render(); } catch (e) { /* GH.3-A: the tab has nothing to show yet */ } });   // results follow the display unit
  return { render, rooms: () => last, play: (inRoom) => play(inRoom), readingsChanged: () => { if (stamp() !== drawn) render(); } };
}
