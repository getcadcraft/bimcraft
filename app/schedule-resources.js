/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file-format column names and kinds (CSV); the page words every message code. */
/**
 * schedule-resources.js — crews, equipment and formwork sets on the 4D schedule (0.13 MW.114, lane 1). No DOM:
 * bin/test-bimcraft.mjs --schedule-resources.
 *
 * A resource is { name, kind: 'crew' | 'equipment' | 'formwork', count (whole, ≥ 0), cost (per day, ≥ 0) }. A task says what it
 * needs in a text cell, "Carpenters:2|Crane:1" ("Carpenters" alone means 1), kept on the task as needs: [{ name, n }].
 *
 *   cleanResources(list)            → the list tidied: kinds checked, whole counts, names unique without regard to case, at most 60
 *   readResourcesCsv(text)          → { resources, errors }     header  Resource,Kind,Count,Cost per day  (commas or semicolons)
 *   writeResourcesCsv(list)         → the CSV text
 *   parseNeeds(cell)                → { needs, bad: [text…] }   a bad part is returned, never thrown
 *   needsText(needs)                → "Carpenters:2|Crane:1"
 *   demand(tasks, resources, o)     → { resources: [{ name, kind, count, days: [{ day, need, over }], peak, overDays, cost, costByDay }],
 *                                       problems: [{ name, tasks }], first, last }
 *                                    a task needs its resources on every day from its start through its finish (as statusAt counts a
 *                                    task under way). o.dates 'given' uses Start/Finish, 'early' the dates plan() works out.
 *                                    Cost is the need (not the count) times the cost per day, summed.
 *   shortages(demand)               → [{ name, from, to, need, count, tasks }] over neighbouring days that are over
 *   level(tasks, resources)         → { moves: [{ uid, name, from, to, days }], left: [shortage…], finish, sameFinish }
 *   histogramSvg(resourceDemand, o) → an SVG: a bar a day, the count as a line, bars over the line marked, on ganttSvg's day scale
 *
 * Levelling, our own plain method: take plan(tasks) and its early dates. Walk the days in order. On a day when a resource is over,
 * look at the tasks that use it that day and still have float, the one with the MOST float first. Push the first one that can be
 * moved later, by the fewest days (at most its float) after which it fits under every count it uses. Run plan() again on the moved
 * Start dates (a Start is a "not before" date, so everything that must follow moves with it and every link stays). A task with float 0
 * is never pushed. If no task can be moved the day is left over and the walk goes on. Earlier days are never made worse by a push, so
 * the walk only goes forward. It stops at the last day or when the passes (tasks × days) run out. The finish of the plan must be
 * the same after as before; if it is not, nothing is moved.
 */
import { csvRows } from './ifc-4d.js';
import { plan } from './schedule-io.js';

export const KINDS = ['crew', 'equipment', 'formwork'];
export const MAX_RESOURCES = 60;
const key = (s) => String(s ?? '').trim().toLowerCase();
const taskId = (t) => String(t.uid ?? t.name);
const whole = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e6) : 0; };
const money = (v) => { const n = Number(String(v ?? '').replace(/\s/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(Math.min(n, 1e12) * 100) / 100 : 0; };

export function cleanResources(list) {
  const out = [], seen = new Set();
  for (const r of Array.isArray(list) ? list : []) {
    const name = String(r?.name ?? '').replace(/[:|;\r\n]/g, ' ').trim().slice(0, 80);
    if (!name || seen.has(key(name))) continue;
    seen.add(key(name));
    out.push({ name, kind: KINDS.includes(r.kind) ? r.kind : 'crew', count: whole(r.count), cost: money(r.cost) });
    if (out.length >= MAX_RESOURCES) break;
  }
  return out;
}

export function readResourcesCsv(text) {
  const rows = csvRows(text), errors = [];
  if (!rows.length) return { resources: [], errors: [{ line: 1, message: 'empty' }] };
  const head = rows[0].cells.map((h) => h.trim().toLowerCase());
  const col = (...n) => head.findIndex((h) => n.includes(h));
  const ci = { name: col('resource', 'name'), kind: col('kind', 'type'), count: col('count', 'how many', 'number'), cost: col('cost per day', 'cost', 'daily cost') };
  if (ci.name < 0 || ci.count < 0) return { resources: [], errors: [{ line: rows[0].line, message: 'rheader' }] };
  const list = [];
  for (const r of rows.slice(1)) {
    const g = (k) => (ci[k] >= 0 ? String(r.cells[ci[k]] ?? '').trim() : '');
    if (!g('name')) { errors.push({ line: r.line, message: 'rname' }); continue; }
    const kind = g('kind').toLowerCase();
    if (g('kind') && !KINDS.includes(kind)) errors.push({ line: r.line, message: 'rkind', task: g('name'), text: g('kind') });
    if (g('count') && !/^\d+$/.test(g('count'))) errors.push({ line: r.line, message: 'rcount', task: g('name'), text: g('count') });
    list.push({ name: g('name'), kind, count: /^\d+$/.test(g('count')) ? +g('count') : 0, cost: g('cost') });
  }
  const resources = cleanResources(list);
  if (list.length > resources.length) errors.push({ line: 0, message: 'rdup' });
  return { resources, errors };
}

const q = (s) => { s = String(s ?? ''); return /[",;\r\n]/.test(s) || /^[=+\-@\t\r]/.test(s) ? '"' + (/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s; };
export function writeResourcesCsv(list) {
  const lines = ['Resource,Kind,Count,Cost per day'];
  for (const r of cleanResources(list)) lines.push([q(r.name), r.kind, r.count, r.cost].join(','));
  return lines.join('\r\n') + '\r\n';
}

const NEED = /^([^:]+?)\s*(?::\s*(\d+))?$/;
export function parseNeeds(cell) {
  const needs = [], bad = [];
  for (const part of String(cell ?? '').split(/[;|]/).map((s) => s.trim()).filter(Boolean)) {
    const m = NEED.exec(part), n = m ? (m[2] === undefined ? 1 : +m[2]) : 0;
    if (!m || !(n >= 1) || n > 1e6) { bad.push(part); continue; }
    const have = needs.find((x) => key(x.name) === key(m[1]));
    if (have) have.n += n; else needs.push({ name: m[1].trim().slice(0, 80), n });
  }
  return { needs, bad };
}
export const needsText = (needs) => (needs || []).map((x) => `${x.name}:${x.n}`).join('|');

export function demand(tasks, resources, { dates = 'given' } = {}) {
  const res = cleanResources(resources);
  let list = tasks || [];
  let spanOf = (t) => [t.start, t.finish];
  if (dates === 'early') { const p = plan(tasks || []); if (!p.errors.some((e) => e.message === 'cycle')) { list = p.tasks; spanOf = (t) => [t.es ?? t.start, t.ef ?? t.finish]; } }
  const used = list.filter((t) => t.needs?.length);
  let first = Infinity, last = -Infinity;
  for (const t of list) { const [a, b] = spanOf(t); if (a < first) first = a; if (b > last) last = b; }
  const problems = new Map();
  const out = res.map((r) => ({ name: r.name, kind: r.kind, count: r.count, days: [], peak: 0, overDays: 0, cost: 0, costByDay: [], unit: r.cost }));
  if (!Number.isFinite(first)) return { resources: out, problems: [], first: null, last: null };
  const N = last - first + 1, idx = new Map(out.map((o, i) => [key(o.name), i]));
  const need = out.map(() => new Array(N).fill(0));
  for (const t of used) {
    const [a, b] = spanOf(t);
    for (const x of t.needs) {
      const i = idx.get(key(x.name));
      if (i === undefined) { const p = problems.get(key(x.name)) || { name: x.name, tasks: [] }; problems.set(key(x.name), p); if (!p.tasks.includes(t.name)) p.tasks.push(t.name); continue; }
      for (let d = a; d <= b; d++) need[i][d - first] += x.n;
    }
  }
  out.forEach((o, i) => {
    let cents = 0;
    for (let k = 0; k < N; k++) {
      const n = need[i][k], over = n > o.count;
      o.days.push({ day: first + k, need: n, over });
      if (n > o.peak) o.peak = n;
      if (over) o.overDays++;
      const c = Math.round(n * o.unit * 100);
      o.costByDay.push(c / 100); cents += c;
    }
    o.cost = cents / 100;
    delete o.unit;
  });
  return { resources: out, problems: [...problems.values()], first, last, used: used.length };
}

/** Neighbouring over days of one resource joined; tasks = those using it in the span (given by the caller's tasks). */
export function shortages(dem, tasks = null, dates = 'given') {
  const out = [];
  let list = tasks;
  if (tasks && dates === 'early') { const p = plan(tasks); if (!p.errors.some((e) => e.message === 'cycle')) list = p.tasks; }
  const sp = (t) => (dates === 'early' ? [t.es ?? t.start, t.ef ?? t.finish] : [t.start, t.finish]);
  for (const r of dem.resources) {
    let cur = null;
    for (const d of r.days) {
      if (d.over) {
        if (cur) { cur.to = d.day; cur.need = Math.max(cur.need, d.need); } else out.push((cur = { name: r.name, from: d.day, to: d.day, need: d.need, count: r.count, tasks: [] }));
      } else cur = null;
    }
  }
  if (list) for (const s of out) s.tasks = list.filter((t) => { const [a, b] = sp(t); return a <= s.to && b >= s.from && (t.needs || []).some((x) => key(x.name) === key(s.name)); }).map((t) => t.name);
  return out;
}

export function level(tasks, resources) {
  const res = cleanResources(resources);
  const pl0 = plan(tasks || []);
  if (pl0.errors.some((e) => e.message === 'cycle') || pl0.finish === null) return { moves: [], left: [], finish: pl0.finish, sameFinish: true, errors: pl0.errors };
  const given = new Map((tasks || []).map((t) => [taskId(t), t.start]));
  const shift = (list, id, by) => list.map((t) => (taskId(t) === id ? { ...t, start: t.start + by, finish: t.finish + by } : t));
  const adopt = (p) => p.tasks.map((t) => ({ ...t, start: t.es, finish: t.ef }));   // what the plan makes of the start dates, kept as the new ones
  let pl = pl0, cur = adopt(pl0);
  const first = Math.min(...cur.map((t) => t.start)), n = cur.length;
  const span = pl0.finish - first + 1, cap = n * span + 10;
  let day = first, passes = 0;
  const use = (t, name) => (t.needs || []).find((y) => key(y.name) === key(name));
  const needOn = (p, r, d, skip = null) => { let sum = 0; for (const t of p.tasks) if (t !== skip && t.es <= d && t.ef >= d) sum += use(t, r.name)?.n || 0; return sum; };
  const overOn = (p, d) => {   // the first resource that is over on day d, with the tasks using it
    for (const r of res) {
      const users = p.tasks.filter((t) => t.es <= d && t.ef >= d && use(t, r.name));
      if (users.reduce((s, t) => s + use(t, r.name).n, 0) > r.count) return { r, users };
    }
    return null;
  };
  // the smallest shift (1 … float days) after which task c fits under every count it uses; 0 when there is none
  const fitShift = (p, c) => {
    const rs = res.filter((r) => use(c, r.name));
    const len = c.ef - c.es + 1, base = rs.map((r) => { const m = new Map(); for (let d = c.es; d <= c.ef + c.float; d++) m.set(d, needOn(p, r, d, c)); return m; });
    for (let k = 1; k <= c.float; k++) {
      let fits = true;
      for (let i = 0; i < rs.length && fits; i++) for (let j = 0; j < len; j++) if (base[i].get(c.es + k + j) + use(c, rs[i].name).n > rs[i].count) { fits = false; break; }
      if (fits) return k;
    }
    return 0;
  };
  while (day <= pl.finish && passes < cap) {
    const o = overOn(pl, day);
    if (!o) { day++; continue; }
    const movable = o.users.filter((t) => t.float > 0).sort((a, b) => b.float - a.float || (taskId(a) < taskId(b) ? -1 : 1));
    let moved = false;
    for (const c of movable) {
      const k = fitShift(pl, c);
      if (k) { cur = shift(cur, taskId(c), k); pl = plan(cur); cur = adopt(pl); moved = true; break; }
    }
    passes++;
    if (!moved) day++;
  }
  const sameFinish = pl.finish === pl0.finish;
  if (!sameFinish) return { moves: [], left: [], finish: pl0.finish, sameFinish: false };
  const moves = [];
  for (const t of pl.tasks) { const id = taskId(t), g = given.get(id); if (t.es !== g) moves.push({ uid: id, name: t.name, from: g, to: t.es, days: t.es - g }); }
  moves.sort((a, b) => a.to - b.to || (a.name < b.name ? -1 : 1));
  const left = shortages(demand(pl.tasks.map((t) => ({ ...t, start: t.es, finish: t.ef })), res, { dates: 'given' }), pl.tasks.map((t) => ({ ...t, start: t.es, finish: t.ef })), 'given');
  return { moves, left, finish: pl.finish, sameFinish: true };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
/** A bar a day on the Gantt chart's day scale (same width, label width, from and to), the count as a line. Colours come from CSS classes. */
export function histogramSvg(r, { width = 960, height = 90, labelW = 220, from = null, to = null } = {}) {
  if (!r || !r.days.length) return '';
  const a = from ?? r.days[0].day, b = to ?? r.days[r.days.length - 1].day + 1;
  const span = Math.max(1, b - a + 1), px = (width - labelW - 10) / span, head = 6, plot = height - head - 4;
  const top = Math.max(r.peak, r.count, 1), Y = (v) => head + plot - (v / top) * plot, X = (d) => labelW + (d - a) * px;
  const s = [`<svg xmlns="http://www.w3.org/2000/svg" class="bc-4d-hist" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="sans-serif" font-size="11" role="img" data-resource="${esc(r.name)}">`,
    `<text x="4" y="${head + 10}" fill="currentColor">${esc(r.name.slice(0, 28))}</text>`,
    `<text x="4" y="${head + 24}" fill="currentColor" class="hn">${r.count} · ${r.peak}</text>`];
  for (const d of r.days) {
    if (!d.need) continue;
    s.push(`<rect class="hb${d.over ? ' is-over' : ''}" x="${X(d.day).toFixed(1)}" y="${Y(d.need).toFixed(1)}" width="${Math.max(1, px - 1).toFixed(1)}" height="${(head + plot - Y(d.need)).toFixed(1)}" data-day="${d.day}" data-need="${d.need}" data-over="${d.over ? 1 : 0}"><title>${esc(r.name)} ${d.need}/${r.count}</title></rect>`);
  }
  s.push(`<line class="hl" x1="${labelW}" x2="${(labelW + span * px).toFixed(1)}" y1="${Y(r.count).toFixed(1)}" y2="${Y(r.count).toFixed(1)}" data-count="${r.count}"/></svg>`);
  return s.join('');
}
