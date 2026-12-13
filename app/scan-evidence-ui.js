/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scan-evidence-ui.js: the evidence behind a recognised wall, in the page (MW.591). The figures are scan-evidence.js; this is the adapter.
 *
 *   mountEvidence({ modelUi, t, status, slice: () => { xy, n } | null, source: () => { kind, file }, viewer: () => viewer | null }) → api
 *
 * Where a person finds it:
 *   Properties › Evidence behind this element [data-evidence]: source, points, coverage, mean and largest distance, the day it was taken, and a
 *     small picture [data-evidence-pic] of the points along the wall (the plan slice is needed for the picture while the cloud is open).
 *   Schedules › Evidence [data-evidence-sched]: every wall that carries a mark or figures, weakest first (unchecked, out of date, weak, good);
 *     the schedule's CSV and print are the same table.
 *   Scan menu › Refresh the evidence [data-evidence-refresh] (the figures taken again from the slice for every wall that has them: one undo
 *     step) and Color by evidence [data-evidence-color] (the 3D view painted good / weak / none / out of date, with its legend [data-evidence-legend]).
 * The figures are kept in the wall's property set CadCraft_Evidence (written with the wall, saved in the IFC).
 * Test hook: window.bimcraftEvidence = { list(), refresh(), color(on), band(id) }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { EVIDENCE_PSET, evidenceFor, fromRows, rows, band as bandOf, geomKey, report, csv } from './scan-evidence.js';
import { recordOf } from './verify-model.js';

const COLORS = { good: '#2e9e5b', weak: '#e0a21b', none: '#9aa3ad', stale: '#c24e8a' };
export function mountEvidence({ modelUi, t, status, slice = () => null, source = () => ({ kind: 'scan', file: '' }), viewer = () => null, today = () => new Date().toISOString().slice(0, 10) }) {
  let A = null, paintOn = false;
  const T = (k, v) => t('evidence.' + k, v);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const memo = new Map();   // guid → the points along the wall taken when it was drawn or refreshed (this tab only; the file keeps the figures)

  /** Every wall with figures or a mark: { id, guid, name, rec, wall, ver }. */
  function list() {
    const w = W(), D = A.S.data;
    if (!w || !D) return [];
    const out = [];
    for (const x of D.walls) {
      let ps = null, ver = null;
      try { ps = w.readPset(x.id, EVIDENCE_PSET); ver = recordOf(w, x.id); } catch (e) { continue; }
      if (!ps && !ver) continue;
      const guid = x.guid || w.guidOf(x.id), rec = ps ? fromRows(ps) : null;
      if (rec && memo.has(guid)) rec.sample = memo.get(guid);
      out.push({ id: x.id, guid, name: (x.name || T('wall')) + ' (' + (D.levels.find((l) => l.id === x.storey)?.name || '') + ')', rec, wall: { a: x.a, b: x.b, thickness: x.t }, storey: x.storey });
    }
    return out;
  }
  const bandOfItem = (x) => bandOf(x.rec, x.wall);
  const pct = (v) => Math.round(v * 100) + ' %';

  function picture(rec, wall, pts) {
    const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) || 1, cw = 240, ch = 60, k = cw / L;
    const c = el('canvas', { width: cw, height: ch, className: 'bc-evidence-pic', 'data-evidence-pic': '', role: 'img', 'aria-label': T('pic.label') });
    const g = c.getContext('2d');
    if (!g) return c;
    const cs = getComputedStyle(document.documentElement), ink = cs.getPropertyValue('--bc-ink').trim() || '#444';
    const h = (wall.thickness || 0) / 2, y = (p) => ch / 2 + Math.max(-ch / 2 + 2, Math.min(ch / 2 - 2, p * k));
    g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(0.5, y(-h), cw - 1, Math.max(1, y(h) - y(-h)));   // the wall's own two faces
    g.fillStyle = COLORS.good;
    for (const [s, p] of pts || []) g.fillRect(Math.round(s * k) - 1, Math.round(y(p)) - 1, 2, 2);
    g.fillStyle = ink; g.font = '10px sans-serif'; g.textBaseline = 'top';
    g.fillText((pts && pts.length) ? T('pic.points', { n: rec.points }) : T('pic.none'), 3, 2);
    return c;
  }
  function decorate(container, ids) {
    container.querySelector('[data-evidence]')?.remove();
    if (!ids || ids.length !== 1) return;
    const x = list().find((y) => y.id === ids[0]);
    if (!x) return;
    const b = bandOfItem(x), r = x.rec;
    let pts = r?.sample || [];
    const sl = slice();
    if (r && b !== 'stale' && sl?.n) { try { pts = evidenceFor(sl.xy, sl.n, x.wall, { tol: r.tolMm || 50 }).sample; } catch (e) { /* keep the memo */ } }
    const rowsEl = [el('dt', {}, T('state')), el('dd', { 'data-evidence-state': b }, T('band.' + b))];
    if (r && r.points !== undefined) {
      const kind = T('source.' + r.source.kind) + (r.source.file ? ': ' + r.source.file : '') + (r.source.page ? ' p.' + r.source.page : '');
      rowsEl.push(el('dt', {}, T('source')), el('dd', {}, kind),
        el('dt', {}, T('points')), el('dd', { 'data-evidence-points': '' }, String(r.points)),
        el('dt', {}, T('coverage')), el('dd', { 'data-evidence-coverage': '' }, pct(r.coverage)),
        el('dt', {}, T('mean')), el('dd', {}, r.meanMm + ' mm'),
        el('dt', {}, T('max')), el('dd', { 'data-evidence-max': '' }, r.maxMm + ' mm (' + T('tol', { tol: r.tolMm }) + ')'),
        el('dt', {}, T('at')), el('dd', {}, r.at || '-'));
      if (b === 'stale') rowsEl.push(el('dt', {}, ''), el('dd', { className: 'bc-card-alert' }, T('stale.note')));
    }
    const kids = [el('summary', {}, T('title') + ': ' + T('band.' + b)), el('dl', { className: 'bc-dl' }, ...rowsEl)];
    if (r) kids.push(picture(r, x.wall, pts));
    kids.push(el('p', { className: 'bc-muted' }, T('about')));
    const block = el('details', { className: 'bc-set', 'data-evidence': '', open: !!r }, ...kids);
    const after = container.querySelector('[data-verify]') || container.querySelector('[data-cls]') || container.querySelector('.bc-prop-name, [data-pick-count]');
    if (after) after.after(block); else container.append(block);
  }

  /** The figures taken again from the slice for every wall that has them (one undo step); an edited wall gets its new geometry. */
  function refresh() {
    const sl = slice();
    if (!sl?.n) { status(T('err.noslice'), true); return 0; }
    const items = list().filter((x) => x.rec && x.rec.points !== undefined && x.storey === A.S.level);
    if (!items.length) { status(T('err.none'), true); return 0; }
    const src = source(), at = today();
    const made = items.map((x) => ({ guid: x.guid, rec: evidenceFor(sl.xy, sl.n, x.wall, { tol: x.rec.tolMm || 50, source: { ...x.rec.source, ...src, kind: x.rec.source.kind === 'scan' ? 'scan' : src.kind }, at }) }));
    let why = null;
    A.commit(op((w) => { for (const m of made) { const id = w.byGuid(m.guid); if (id) w.upsertPset(id, EVIDENCE_PSET, rows(m.rec)); } return { ids: [] }; }),
      { label: T('undo'), verb: t('model.verb.changed'), onError: (e, text) => { why = e.key ? t(e.key) : text || e.message; } });
    if (why) { status(why, true); return 0; }
    for (const m of made) memo.set(m.guid, m.rec.sample);
    status(T('refreshed', { n: made.length }));
    return made.length;
  }

  function schedule() {
    const rep = report(list()), c = { good: 0, weak: 0, none: 0, stale: 0 };
    for (const x of rep) c[x.band]++;
    const f = (x, k) => (x.rec && x.rec.points !== undefined ? x.rec[k] : '');
    return { title: T('sch.title'), head: [T('sch.element'), T('state'), T('points'), T('coverage'), T('mean'), T('max'), T('tolhead'), T('source'), T('at')],
      rows: rep.map((x) => [x.name, T('band.' + x.band), f(x, 'points'), x.rec ? pct(x.rec.coverage) : '', f(x, 'meanMm'), f(x, 'maxMm'), f(x, 'tolMm'), x.rec ? T('source.' + x.rec.source.kind) : '', x.rec?.at || '']),
      ids: rep.map((x) => x.id), total: [t('model.sch.total'), T('sch.total', c), '', '', '', '', '', '', ''], note: T('sch.note') };
  }

  /** 3D: good / weak / none / out of date. Elements with no mark stay as they are drawn (they are not recognised from a scan). */
  function color(on) {
    const v = viewer();
    paintOn = on === undefined ? !paintOn : !!on;
    const box = A.root.querySelector('[data-evidence-legend]'), btn = A.root.querySelector('[data-evidence-color]');
    if (!v) { paintOn = false; return false; }
    if (!paintOn) { v.setColors(null); window.dispatchEvent(new Event('bimcraft-look')); box?.replaceChildren(); if (box) box.hidden = true; btn?.setAttribute('aria-pressed', 'false'); return false; }
    const m = new Map(), n = { good: 0, weak: 0, none: 0, stale: 0 };
    for (const x of list()) { const b = bandOfItem(x); n[b]++; m.set(A.kb() + x.id, COLORS[b]); }
    v.setColors(m); window.dispatchEvent(new Event('bimcraft-look'));
    if (box) {
      box.hidden = false;
      box.replaceChildren(...['good', 'weak', 'none', 'stale'].map((k) => el('li', { 'data-evidence-band': k }, el('span', { className: 'bc-sw', style: 'display:inline-block;width:.8em;height:.8em;margin-inline-end:.4em;background:' + COLORS[k] }), T('band.' + k) + ' (' + n[k] + ')')));
    }
    btn?.setAttribute('aria-pressed', 'true');
    status(T('colored', { n: m.size }));
    return true;
  }

  A = modelUi.extend({
    refresh() {
      const sel = A.root.querySelector('[data-msched-kind]');
      let any = false;
      try { any = list().some((x) => x.rec); } catch (e) { any = false; }
      if (sel && any && !sel.querySelector('option[value="evidence"]')) sel.append(el('option', { value: 'evidence', 'data-evidence-sched': '' }, T('sch.title')));
      if (paintOn) color(true);
    },
    schedules() { let any = false; try { any = list().some((x) => x.rec); } catch (e) { any = false; } return any ? { evidence: schedule() } : {}; },
    scheduleKeys(kind, i) { const rep = kind === 'evidence' ? report(list()) : null; return rep && rep[i] ? [A.kb() + rep[i].id] : []; },
  });
  A.root.querySelector('[data-evidence-refresh]')?.addEventListener('click', () => refresh());
  A.root.querySelector('[data-evidence-color]')?.addEventListener('click', () => color());
  const api = { decorate, refresh, color, list, memo, csv: () => csv(list()), band: (id) => { const x = list().find((y) => y.id === id); return x ? bandOfItem(x) : 'none'; } };
  if (typeof window !== 'undefined') window.bimcraftEvidence = api;
  return api;
}
export { geomKey };
