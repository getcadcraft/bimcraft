/* SPDX-License-Identifier: Apache-2.0 */
/**
 * people-ui.js — People in the building (0.8 EG.48, session bim-sim_PART_2): a <details> under Room program in the left panel (ui.inc data-eg48).
 * The cores are people-model.js / people-sim.js (DOM-free, tools/bimcraft-test/people-test.mjs). Evacuation or a normal day's arrivals, the
 * result in numbers, the queues at each door and stair, a plan that plays the run, and the findings as shared Problems. Nothing here changes
 * the model.
 *
 *   mountPeople(host) → { render(), run(), last() } | null
 *   host = { root, editor(), status(text, isError), download(name, data, type), problems?: window.ccProblems, planAt?(level id, [x, y] mm, half mm) }
 */
import { el } from './ui-util.js';
import { getDisplayUnits, localizeQuantities } from './model-units.js';   // GH.3-A: results in the picked unit
const Q = (s) => localizeQuantities(s, getDisplayUnits());
import { t } from './i18n.js';
import { runPeople, roomCounts, exitWidthCheck, occupancyFor } from './people-model.js';
import { rules } from './rules-hook.js';   // MW.1491: the ticked packs' occupancy figure
import { readScenarios, writeScenarios, cleanScenarios, resolveLoads, MAX_SCENARIOS } from './exit-widths.js';   // MW.1296
import { ModelWriter } from './model-write.js';
import { op } from './model-ops.js';
import { mountPeople3d } from './people-3d.js';   // 0.8 EG.48 (bim-sim_PART_3): the walkers in the 3D view
import { STATES } from './people-sim.js';

const num = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const label = (text, ctl) => el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, text), ctl);
const SAVE = 'bimcraft.people';
const fmt = (v, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '–' : String(Math.round(v * 10 ** d) / 10 ** d));

export function mountPeople(host) {
  const box = host.root?.querySelector('[data-eg48]');
  if (!box) return null;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) { saved = {}; }
  const S = { scenario: saved.scenario || 'evacuate', m2: saved.m2 || '10', pre0: saved.pre0 || '10', pre1: saved.pre1 || '60', win: saved.win || '600', limit: saved.limit || '', avail: saved.avail || '', seed: saved.seed || '1',
    shut: new Set(), loads: saved.loads || {}, in3d: !!saved.in3d, wmm: saved.wmm || '', wsel: '', wopen: false, wcountsOpen: false, wresult: null, run: null, level: '', frame: 0, playing: false, speed: 8 };
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify({ scenario: S.scenario, m2: S.m2, pre0: S.pre0, pre1: S.pre1, win: S.win, limit: S.limit, avail: S.avail, seed: S.seed, loads: S.loads, in3d: S.in3d, wmm: S.wmm })); } catch (e) { /* private window */ } };
  let src = null, timer = 0, canvas = null;
  // PERF.75: playback paced by requestAnimationFrame (one draw per painted frame, nothing while the tab is hidden);
  // `everyMs` keeps the old setInterval's pace: `step(n)` gets the whole number of intervals that went by.
  const playEvery = (everyMs, step) => {
    let id = 0, last = performance.now(), acc = 0;
    const loop = (now) => {
      acc = Math.min(acc + now - last, everyMs * 8); last = now;
      const n = Math.floor(acc / everyMs);
      id = requestAnimationFrame(loop);
      if (n > 0) { acc -= n * everyMs; step(n); }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  };
  const stopTimer = () => { if (timer) timer(); timer = 0; };
  const post = (list) => { try { src ||= (host.problems || window.ccProblems)?.source?.({ id: 'bimcraft.people', kind: 'engine', label: t('eg48.title') }); src?.set(list); } catch { /* the shell's Problems are not loaded */ } };

  // a count the person typed for a room (a number, 0 allowed); a blank box leaves the room to the factor
  const loadsMap = () => { const m = {}; for (const [k, v] of Object.entries(S.loads)) if (String(v).trim() !== '' && Number.isFinite(num(v)) && num(v) >= 0) m[k] = Math.floor(num(v)); return m; };
  const p3 = host.viewer ? mountPeople3d({ viewer: host.viewer, place: host.place }) : null;
  function options() {
    const o = { scenario: S.scenario, m2PerPerson: num(S.m2) > 0 ? num(S.m2) : 10, seed: Math.max(1, Math.floor(num(S.seed)) || 1), blocked: [...S.shut], loads: loadsMap() };
    if (S.scenario === 'evacuate') { const a = Math.max(0, num(S.pre0) || 0), b = Math.max(a, num(S.pre1) || a); o.premove = [a, b]; } else o.window = Math.max(1, num(S.win) || 600);
    if (num(S.limit) > 0) o.travelLimit = num(S.limit);
    if (num(S.avail) > 0) o.availableTime = num(S.avail);
    return o;
  }
  function run() {
    const ed = host.editor();
    if (!ed) { host.status(t('eg48.nomodel'), true); return null; }
    let r;
    try { r = runPeople(ed, { ...options(), t, guidOf: (id) => id }); } catch (err) { host.status(String(err?.message || err), true); return null; }
    if (!r.scene.openings.length || !r.scene.rooms.length) { S.run = null; host.status(t('eg48.empty'), true); render(); return null; }
    S.run = r; S.frame = 0; S.playing = false;
    if (!r.levels.find((l) => l.guid === S.level)) S.level = r.levels[0]?.guid || '';
    post(r.problems);
    host.status(t(S.scenario === 'evacuate' ? 'eg48.done.evac' : S.scenario === 'exchange' ? 'eg48.done.exchange' : 'eg48.done.arrive', { n: r.out.results.finished, all: r.out.results.people, s: fmt(r.out.results.totalTime) }));
    render();
    return r;
  }
  const nameOf = (r) => {
    const names = new Map();
    let d = 0, s = 0;
    for (const o of r.scene.openings) {
      const lv = r.scene.rooms[o.end[0].room]?.levelName || '';
      names.set(o.id, o.kind === 'stair' ? t('eg48.stair', { n: ++s }) : t(o.exit ? 'eg48.exit' : 'eg48.door', { n: ++d, level: lv }));
    }
    return names;
  };

  function table(head, rows, attr) {
    return el('div', { style: 'overflow-x:auto' }, el('table', { className: 'bc-qto-table', ...attr }, el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))), el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c) => el('td', {}, c)))))));
  }

  function summary(r) {
    const R = r.out.results, names = nameOf(r), rows = [];
    rows.push(el('p', { 'data-eg48-sum': '' }, t('eg48.sum', { all: R.people, n: R.finished, total: fmt(R.totalTime), t50: fmt(R.t50), t90: fmt(R.t90) })));
    if (R.stuck) rows.push(el('p', { className: 'bc-note', 'data-eg48-stuck': '' }, t('eg48.stuck', { n: R.stuck })));
    if (R.unfinished) rows.push(el('p', { className: 'bc-note' }, t('eg48.unfinished', { n: R.unfinished })));
    rows.push(el('p', { className: 'bc-muted' }, Q(t('eg48.walk', { mean: fmt(R.meanWalked), max: fmt(R.maxWalked), wait: fmt(R.meanWait) }))));
    if (R.bottleneck) rows.push(el('p', { 'data-eg48-bottleneck': '' }, t('eg48.bottleneck', { name: names.get(R.bottleneck) || R.bottleneck })));
    const open = R.openings.filter((x) => x.passed > 0 || S.shut.has(x.id));
    if (open.length) {
      rows.push(table([t('eg48.col.opening'), t('eg48.col.passed'), t('eg48.col.queue'), t('eg48.col.wait'), t('eg48.col.cap'), t('eg48.col.shut')],
        open.map((x) => {
          const cb = el('input', { type: 'checkbox', 'data-eg48-shut': x.id, 'aria-label': t('eg48.shut') }); cb.checked = S.shut.has(x.id);
          cb.addEventListener('change', () => { if (cb.checked) S.shut.add(x.id); else S.shut.delete(x.id); });
          return [names.get(x.id) || x.id, String(x.passed), String(x.peakQueue), fmt(x.maxWait) + ' s', fmt(x.capacity, 2) + '/s', cb];
        }), { 'data-eg48-openings': '' }));
      rows.push(el('p', { className: 'bc-muted' }, t('eg48.shuthint')));
    }
    const far = new Map(r.travel.map((x) => [x.id, x]));
    const rr = R.rooms.filter((x) => x.people > 0 || (far.get(x.id) && far.get(x.id).reachable));
    if (rr.length) {
      rows.push(table([t('eg48.col.room'), t('eg48.col.people'), t('eg48.col.clear'), t('eg48.col.walked'), t('eg48.col.far')],
        rr.map((x) => [x.name, String(x.people), x.clearT === null ? '–' : fmt(x.clearT) + ' s', Q(fmt(x.maxWalked) + ' m'), far.get(x.id)?.reachable ? Q(fmt(far.get(x.id).maxM) + ' m') : t('eg48.noroute')]), { 'data-eg48-rooms': '' }));
    }
    for (const p of r.problems.slice(0, 12)) rows.push(el('p', { className: 'bc-note', 'data-eg48-problem': p.code }, (p.severity === 'error' ? '⛔ ' : p.severity === 'warning' ? '⚠ ' : 'ℹ ') + Q(p.text)));
    rows.push(el('p', { className: 'bc-muted' }, t('eg48.model')));
    return rows;
  }

  // ---- the plan that plays the run
  function colors() {
    const cs = getComputedStyle(host.root);
    const get = (v, d) => cs.getPropertyValue(v).trim() || d;
    return { ink: get('--ink', '#222'), grid: get('--grid', '#ccc'), walk: get('--action', '#2a6fdb'), queue: get('--layer-orange', '#d9822b'), stair: get('--layer-violet', '#7a4fd6'), wait: get('--ink-2', '#888'), door: get('--layer-green', '#2a9d5c') };
  }
  function draw() {
    const r = S.run;
    if (!canvas || !r) return;
    const rooms = r.scene.rooms.map((x, i) => ({ x, i })).filter((q) => q.x.level === S.level);
    const c = canvas, ctx = c.getContext('2d'), W = c.width = c.clientWidth * (window.devicePixelRatio || 1), H = c.height = c.clientHeight * (window.devicePixelRatio || 1), col = colors();
    ctx.clearRect(0, 0, W, H);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { x } of rooms) for (const p of x.poly) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    if (!isFinite(x0)) return;
    const pad = 12 * (window.devicePixelRatio || 1), k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1));
    const X = (v) => pad + (v - x0) * k, Y = (v) => H - pad - (v - y0) * k;
    ctx.lineWidth = Math.max(1, (window.devicePixelRatio || 1));
    ctx.strokeStyle = col.ink;
    for (const { x } of rooms) { ctx.beginPath(); x.poly.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.stroke(); }
    ctx.fillStyle = col.door;
    for (const o of r.scene.openings) for (const e of o.end) { const rm = r.scene.rooms[e.room]; if (rm && rm.level === S.level) { ctx.fillRect(X(e.p[0]) - 3, Y(e.p[1]) - 3, 6, 6); break; } }
    const f = r.out.frames[Math.min(S.frame, r.out.frames.length - 1)];
    if (!f) return;
    const on = new Set(rooms.map((q) => q.i));
    const rad = Math.max(2, 0.25 * k * 1000 * 0.5 + 1.5);
    for (let i = 0; i < f.x.length; i++) {
      const st = f.st[i];
      if (st === STATES.done || st === STATES.pending) continue;
      const rmi = f.room[i];
      if (rmi >= 0 && !on.has(rmi)) continue;
      if (rmi < 0 && st !== STATES.stair) continue;
      ctx.fillStyle = st === STATES.queue ? col.queue : st === STATES.stair ? col.stair : st === STATES.wait ? col.wait : col.walk;
      ctx.beginPath(); ctx.arc(X(f.x[i]), Y(f.y[i]), rad, 0, 6.283); ctx.fill();
    }
  }
  function draw3d() {
    if (!p3) return;
    const r = S.run;
    if (!S.in3d || !r) { if (p3.shown()) p3.hide(); return; }
    const f = r.out.frames[Math.min(S.frame, r.out.frames.length - 1)];
    try { p3.show(f, f ? f.x.length : 0); } catch (e) { /* the 3D view is not ready */ }
  }
  function playback(r) {
    const frames = r.out.frames, last = Math.max(0, frames.length - 1);
    const lv = el('select', { className: 'select-cc', 'data-eg48-level': '' }, r.levels.map((l) => el('option', { value: l.guid }, l.name)));
    lv.value = S.level;
    lv.addEventListener('change', () => { S.level = lv.value; draw(); });
    canvas = el('canvas', { className: 'bc-people-plan', 'data-eg48-plan': '', role: 'img', 'aria-label': t('eg48.plan.alt'), style: 'width:100%;height:16rem;border:1px solid var(--grid)' });
    const slider = el('input', { type: 'range', min: 0, max: last, value: S.frame, 'data-eg48-time': '', 'aria-label': t('eg48.time') });
    const clock = el('span', { className: 'bc-muted', 'data-eg48-clock': '' }, '');
    const tick = () => { clock.textContent = fmt(frames[Math.min(S.frame, last)]?.t || 0) + ' s'; slider.value = S.frame; draw(); draw3d(); };
    slider.addEventListener('input', () => { S.frame = Number(slider.value); tick(); });
    const play = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg48-play': '' }, t('eg48.play'));
    const stop = () => { S.playing = false; stopTimer(); play.textContent = t('eg48.play'); };
    play.addEventListener('click', () => {
      if (S.playing) { stop(); return; }
      if (S.frame >= last) S.frame = 0;
      S.playing = true; play.textContent = t('eg48.pause');
      timer = playEvery(1000 / Math.max(1, S.speed), (n) => { S.frame = Math.min(last, S.frame + n); tick(); if (S.frame >= last) stop(); });
    });
    const legend = el('p', { className: 'bc-muted' }, t('eg48.legend'));
    setTimeout(tick, 0);
    return el('div', { 'data-eg48-playback': '' }, label(t('eg48.level'), lv), canvas, el('div', { className: 'bc-find-row' }, play, slider, clock), legend);
  }

  function csv() {
    const r = S.run;
    if (!r) return;
    // i18n-ignore-start — the CSV's column headings are text written into a file
    const names = nameOf(r), q = (v) => '"' + String(v).replace(/"/g, '""') + '"', rows = [['kind', 'name', 'passed', 'peak queue', 'longest wait s', 'capacity per s']];
    for (const x of r.out.results.openings) rows.push([x.kind, names.get(x.id) || x.id, x.passed, x.peakQueue, x.maxWait, x.capacity]);
    rows.push([], ['room', 'people', 'all out s', 'longest walked m', 'farthest from an exit m']);
    const far = new Map(r.travel.map((x) => [x.id, x]));
    for (const x of r.out.results.rooms) rows.push([x.name, x.people, x.clearT ?? '', x.maxWalked, far.get(x.id)?.maxM ?? '']);
    // i18n-ignore-end
    host.download('people-' + S.scenario + '.csv', rows.map((a) => a.map(q).join(',')).join('\n'), 'text/csv');
  }

  // ---- MW.1296: Exit widths by scenario (the core is exit-widths.js). The scenarios are kept in the project file; the width per person in this browser.
  const writer = () => { const e = host.editor(); return new ModelWriter(e.W, e.api, e.mid); };
  let wsrc = null;
  const wpost = (list) => { try { wsrc ||= (host.problems || window.ccProblems)?.source?.({ id: 'bimcraft.exitwidths', kind: 'engine', label: t('eg48.w.title') }); wsrc?.set(list); } catch { /* the shell's Problems are not loaded */ } };
  const roomList = () => roomCounts(host.editor(), { m2PerPerson: num(S.m2) > 0 ? num(S.m2) : 10 });
  /** The file's scenarios, else one made from the values in this browser (nothing is written until the person adds or changes one). */
  function scenarios(rooms = roomList()) {
    const stored = readScenarios(writer());
    if (stored.length) return stored;
    const names = new Map(rooms.map((r) => [r.id, r.name])), loads = {};
    for (const [id, n] of Object.entries(loadsMap())) if (names.has(id)) loads[id] = { room: names.get(id), n };
    const m2 = num(S.m2);
    return cleanScenarios([{ name: t('eg48.w.day'), m2PerPerson: m2 >= 0.5 && m2 <= 200 ? m2 : 10, loads }]);
  }
  /** One change to the scenarios = one undo step. */
  function store(list) {
    try {
      const clean = cleanScenarios(list);
      host.editor().modelChange(op((w) => { writeScenarios(w, clean); return { id: null, ids: [] }; }), { label: t('eg48.w.change'), verb: t('model.verb.changed') });
    } catch (err) { host.status(err?.key ? t(err.key) : String(err?.message || err), true); render(); return false; }
    S.wresult = null; wpost([]);
    host.afterEdit?.();
    render();
    return true;
  }
  const doorName = (res, id, levelName) => { const n = res.names.get(id); return n ? t(n.exit ? 'eg48.exit' : 'eg48.door', { n: n.n, level: levelName }) : id; };
  const pt = (at) => Q(fmt(at[0] / 1000, 2) + ' m') + ', ' + Q(fmt(at[1] / 1000, 2) + ' m');
  const findingText = (res, sc, f) => Q(f.kind === 'short'
    ? t('eg48.w.p.short', { scenario: sc.name, door: doorName(res, f.id, f.levelName), n: f.people, mm: f.short_mm, at: pt(f.at) })
    : t('eg48.w.p.noway', { scenario: sc.name, room: f.name, level: f.levelName, n: f.people, at: pt(f.at) }));
  function check() {
    if (!host.editor()) { host.status(t('eg48.nomodel'), true); return null; }
    const per = num(S.wmm);
    if (!(String(S.wmm).trim() !== '' && per > 0)) { S.wresult = null; wpost([]); render(); host.status(t('eg48.w.nowidth'), true); return null; }
    let res;
    try {
      const list = scenarios();
      res = exitWidthCheck(host.editor(), { mmPerPerson: per, scenarios: list });
      res.occupancy = occupancyFor(host.editor(), { scenarios: list, mmPerPerson: per, packLimit: rules()?.occupantLimit?.() || null });   // MW.1491
    } catch (err) { host.status(err?.key ? t(err.key) : String(err?.message || err), true); return null; }
    if (!res.scene.rooms.length || !res.scene.openings.length) { S.wresult = null; wpost([]); render(); host.status(t('eg48.empty'), true); return null; }
    res.mmPerPerson = per; S.wresult = res;
    const problems = [];
    for (const sc of res.results) for (const f of sc.findings) {
      let at = null;
      try { at = host.place?.([f.at[0], f.at[1], f.z + 1000]); } catch (e) { at = null; }
      problems.push({ code: 'people.exit.' + f.kind, severity: f.kind === 'noway' ? 'error' : 'warning', part: sc.name + '|' + (f.id || f.room), text: findingText(res, sc, f),
        about: f.id ? [{ kind: 'element', id: f.id }] : [], source: { kind: 'check', name: 'bimcraft.exitwidths' }, where: at ? { space: '3d', at: [at.x ?? at[0], at.y ?? at[1], at.z ?? at[2]] } : undefined });
    }
    wpost(problems);
    render();
    host.status(t(problems.length ? 'eg48.w.done' : 'eg48.w.done.ok', { n: problems.length }));
    return res;
  }
  function widthCsv() {
    const res = S.wresult;
    if (!res) return;
    // i18n-ignore-start — the CSV's column headings are text written into a file
    const q = (v) => '"' + String(v).replace(/"/g, '""') + '"', rows = [['scenario', 'kind', 'name', 'level', 'people', 'needed mm', 'clear mm', 'result']];
    for (const sc of res.results) {
      for (const r of sc.rooms) rows.push([sc.name, 'room', r.name, r.levelName, r.people, '', '', r.people && !r.reachable ? 'no way out' : '']);
      for (const r of sc.rows) rows.push([sc.name, r.exit ? 'exit' : 'door', doorName(res, r.id, r.levelName), r.levelName, r.people, r.needed_mm, r.clear_mm, r.ok ? 'OK' : 'short by ' + r.short_mm + ' mm']);
    }
    rows.push([], ['scenario', 'room', 'level', 'area m2', 'people', 'm2 per person', 'limit m2 per person', 'limit from', 'doors let out', 'result']);   // MW.1491
    for (const sc of res.occupancy?.results || []) for (const r of sc.rows) rows.push([sc.name, r.name, r.levelName, Math.round(r.area_m2 * 100) / 100, r.people, r.m2_each === null ? '' : Math.round(r.m2_each * 100) / 100, r.limit_m2 ?? '', r.limit_from ? (r.limit_from.kind === 'scenario' ? 'scenario' : r.limit_from.pack + ' ' + r.limit_from.clause).trim() : '', r.lets_out ?? '', r.findings.join(' ') || 'OK']);
    rows.push([], [t('eg48.w.warning')]);
    // i18n-ignore-end
    host.download('exit-widths.csv', rows.map((a) => a.map(q).join(',')).join('\n'), 'text/csv');
  }
  function widths() {
    const sum = el('summary', {}, t('eg48.w.title'));
    const det = el('details', { 'data-eg48-w': '', open: S.wopen ? '' : null }, sum);
    det.addEventListener('toggle', () => { S.wopen = det.open; });
    let rooms, list;
    try { rooms = roomList(); list = scenarios(rooms); } catch (err) { det.append(el('p', { className: 'bc-note' }, String(err?.message || err))); return det; }
    let at = list.findIndex((s) => s.name === S.wsel);
    if (at < 0) { at = 0; S.wsel = list[0].name; }
    const cur = list[at], { loads, dropped } = resolveLoads(cur.loads, rooms);
    const change = (fn) => {   // on the file as it is now, so an Undo made since the panel was drawn is kept
      const now = scenarios(), i = now.findIndex((s) => s.name === cur.name);
      if (i < 0) { render(); return false; }
      fn(now, i);
      return store(now);
    };
    const sel = el('select', { className: 'select-cc', 'data-eg48-w-sel': '' }, list.map((s) => el('option', { value: s.name }, s.name)));
    sel.value = cur.name;
    sel.addEventListener('change', () => { S.wsel = sel.value; render(); });
    const m2 = el('input', { className: 'bc-input', style: 'width:5rem', value: String(cur.m2PerPerson), inputmode: 'decimal', 'data-eg48-w-m2': '', 'aria-label': t('eg48.w.m2') });
    m2.addEventListener('change', () => change((now, i) => { now[i] = { ...now[i], m2PerPerson: num(m2.value) }; }));
    const minm2 = el('input', { className: 'bc-input', style: 'width:5rem', value: cur.minM2PerPerson ? String(cur.minM2PerPerson) : '', inputmode: 'decimal', 'data-eg48-w-minm2': '', 'aria-label': t('eg48.w.minm2') });   // MW.1491
    minm2.addEventListener('change', () => change((now, i) => { now[i] = { ...now[i], minM2PerPerson: minm2.value.trim() === '' ? '' : num(minm2.value) }; }));
    const name = el('input', { className: 'bc-input', maxlength: '60', 'data-eg48-w-name': '', 'aria-label': t('eg48.w.newname') });
    const add = () => {
      const n = name.value.trim();
      if (!n) { host.status(t('eg48.w.err.name'), true); return; }
      let now;
      try { now = scenarios(); } catch (err) { host.status(String(err?.message || err), true); return; }
      const before = S.wsel; S.wsel = n;
      if (!store([...now, { name: n, m2PerPerson: cur.m2PerPerson, minM2PerPerson: cur.minM2PerPerson, loads: {} }])) S.wsel = before;
    };
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') add(); });
    const counts = el('details', { 'data-eg48-w-counts-box': '', open: S.wcountsOpen ? '' : null }, el('summary', {}, t('eg48.counts', { n: rooms.length })),
      el('p', { className: 'bc-muted' }, t('eg48.w.counts.hint')),
      table([t('eg48.col.room'), t('eg48.col.level'), t('eg48.col.count')], rooms.map((r) => {
        const auto = r.occupied ? Math.floor(r.area_m2 / cur.m2PerPerson) : 0;
        const i = el('input', { className: 'bc-input', style: 'width:4.5rem', type: 'number', min: '0', step: '1', value: loads[r.id] ?? '', placeholder: String(auto), 'data-eg48-w-count': r.id, 'data-room': r.name, 'aria-label': t('eg48.count.for', { room: r.name }) });
        i.addEventListener('change', () => change((now, k) => {
          const kept = Object.fromEntries(Object.entries(resolveLoads(now[k].loads, rooms).loads).map(([id, n]) => [id, { room: rooms.find((x) => x.id === id).name, n }]));
          if (i.value === '') delete kept[r.id]; else kept[r.id] = { room: r.name, n: num(i.value) };
          now[k] = { ...now[k], loads: kept };
        }));
        return [r.name, r.levelName, i];
      }), { 'data-eg48-w-counts': '' }));
    counts.addEventListener('toggle', () => { S.wcountsOpen = counts.open; });
    const mm = el('input', { className: 'bc-input', value: S.wmm, inputmode: 'decimal', 'data-eg48-w-mm': '', 'aria-label': t('eg48.w.mm') });
    mm.addEventListener('input', () => { S.wmm = mm.value; keep(); });
    mm.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') check(); });
    det.append(...[el('p', { className: 'bc-muted' }, t('eg48.w.intro')), label(t('eg48.w.scenario'), sel), label(t('eg48.w.m2'), m2), label(t('eg48.w.minm2'), minm2),
      dropped.length ? el('p', { className: 'bc-note', 'data-eg48-w-dropped': '' }, t('eg48.w.dropped', { rooms: dropped.join(', ') })) : null,
      counts, label(t('eg48.w.newname'), name),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg48-w-add': '', disabled: list.length >= MAX_SCENARIOS ? '' : null, onClick: add }, t('eg48.w.add')),
        list.length > 1 ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg48-w-remove': '', onClick: () => change((now, i) => { now.splice(i, 1); }) }, t('eg48.w.remove')) : null),
      label(t('eg48.w.mm'), mm),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg48-w-check': '', onClick: () => check() }, t('eg48.w.check')),
        S.wresult ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg48-w-save': '', onClick: widthCsv }, t('eg48.save')) : null),
      !(num(S.wmm) > 0) ? el('p', { className: 'bc-muted', 'data-eg48-w-nowidth': '' }, t('eg48.w.nowidth')) : null].filter(Boolean));
    if (S.wresult) det.append(...widthResult(S.wresult));
    return det;
  }
  /** MW.1491: the rooms' occupancy under the exits table; a click on a row brings the plan to that room. */
  function occupancy(all, sc) {
    const area = (m2) => fmt(m2) + ' m²';
    const limit = (r) => (r.limit_m2 ? area(r.limit_m2) + ' · ' + (r.limit_from.kind === 'scenario' ? t('eg48.o.from.scenario') : [r.limit_from.pack, r.limit_from.clause].filter(Boolean).join(' ')) : '–');
    const result = (r) => el('span', { 'data-eg48-o-result': r.findings.join(' ') || 'ok' }, r.findings.length ? '⚠ ' + r.findings.map((k) => t('eg48.o.r.' + k)).join(', ') : t('eg48.w.ok'));
    const tbl = table([t('eg48.col.room'), t('eg48.col.level'), t('eg48.col.area'), t('eg48.col.people'), t('eg48.o.col.each'), t('eg48.o.col.limit'), t('eg48.o.col.lets'), t('eg48.w.col.result')],
      sc.rows.map((r) => [r.name, r.levelName, area(r.area_m2), String(r.people), r.m2_each === null ? '–' : area(r.m2_each), limit(r), r.lets_out === null ? '–' : String(r.lets_out), result(r)]), { 'data-eg48-o': '' });
    const trs = (tbl.matches?.('table') ? tbl : tbl.querySelector('table')).querySelectorAll('tbody tr');
    trs.forEach((tr, i) => {
      const r = sc.rows[i], go = () => host.planAt?.(all.levels.find((l) => l.id === r.level)?.eid, r.at, Math.max(2000, Math.sqrt(r.area_m2 * 1e6)));
      tr.style.cursor = 'pointer'; tr.tabIndex = 0; tr.dataset.eg48ORoom = r.name;
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); go(); } });
    });
    const out = [el('p', {}, el('strong', {}, t('eg48.o.title'))), el('p', { className: 'bc-muted' }, t('eg48.o.hint')), tbl];
    for (const f of sc.findings) out.push(el('p', { className: 'bc-note', 'data-eg48-o-finding': f.kind }, Q(t('eg48.o.p.' + f.kind, { room: f.name, level: f.levelName, n: f.people, max: f.kind === 'limit' ? f.allowed : f.lets }))));
    return out;
  }
  function widthResult(res) {
    const out = [el('p', { className: 'bc-muted' }, Q(t('eg48.w.used', { mm: res.mmPerPerson })))];
    for (const sc of res.results) {
      const block = el('div', { 'data-eg48-w-block': sc.name }, el('p', {}, el('strong', {}, t('eg48.w.block', { name: sc.name, n: sc.people }))),
        table([t('eg48.col.room'), t('eg48.col.level'), t('eg48.col.people')], sc.rooms.map((r) => [r.name, r.levelName, r.people && !r.reachable ? r.people + ' · ' + t('eg48.noroute') : String(r.people)]), { 'data-eg48-w-rooms': '' }),
        table([t('eg48.w.col.door'), t('eg48.col.people'), t('eg48.w.col.needed'), t('eg48.w.col.clear'), t('eg48.w.col.result')],
          sc.rows.map((r) => [doorName(res, r.id, r.levelName), String(r.people), Q(r.needed_mm + ' mm'), Q(r.clear_mm + ' mm'),
            el('span', { 'data-eg48-w-result': r.ok ? 'ok' : 'short' }, r.ok ? t('eg48.w.ok') : '⚠ ' + Q(t('eg48.w.short', { mm: r.short_mm })))]), { 'data-eg48-w-doors': '' }));
      for (const f of sc.findings) block.append(el('p', { className: 'bc-note', 'data-eg48-w-finding': f.kind }, findingText(res, sc, f)));
      const occ = res.occupancy?.results.find((x) => x.name === sc.name);
      if (occ) block.append(...occupancy(res.occupancy, occ));
      out.push(block);
    }
    out.push(el('p', { className: 'bc-muted', 'data-eg48-w-warning': '' }, t('eg48.w.warning')));
    return out;
  }

  function render() {
    stopTimer();
    const ed = host.editor();
    if (!ed) { box.replaceChildren(el('p', { className: 'bc-muted' }, t('eg48.nomodel'))); return; }
    const sc = el('select', { className: 'select-cc', 'data-eg48-scenario': '' }, [['evacuate', t('eg48.sc.evac')], ['arrive', t('eg48.sc.arrive')], ['exchange', t('eg48.sc.exchange')]].map(([v, l]) => el('option', { value: v }, l)));
    sc.value = S.scenario;
    sc.addEventListener('change', () => { S.scenario = sc.value; S.run = null; keep(); render(); });
    const field = (k, text) => { const i = el('input', { className: 'bc-input', value: S[k], 'data-eg48-field': k, 'aria-label': text }); i.addEventListener('input', () => { S[k] = i.value; keep(); }); return label(text, i); };
    const counts = (() => {
      let list = [];
      try { list = roomCounts(ed, { m2PerPerson: num(S.m2) > 0 ? num(S.m2) : 10, loads: loadsMap() }); } catch (e) { list = []; }
      if (!list.length) return null;
      const det = el('details', { 'data-eg48-counts-box': '', open: S.countsOpen ? '' : null }, el('summary', {}, t('eg48.counts', { n: list.length })),
        el('p', { className: 'bc-muted' }, t('eg48.counts.hint')),
        table([t('eg48.col.room'), t('eg48.col.level'), t('eg48.col.area'), t('eg48.col.count')], list.map((x) => {
          const i = el('input', { className: 'bc-input', type: 'number', min: '0', step: '1', value: S.loads[x.id] ?? '', placeholder: String(x.auto), 'data-eg48-count': x.id, 'aria-label': t('eg48.count.for', { room: x.name }) });
          i.addEventListener('input', () => { if (i.value === '') delete S.loads[x.id]; else S.loads[x.id] = i.value; keep(); });
          return [x.name, x.levelName, fmt(x.area_m2) + ' m²', i];
        }), { 'data-eg48-counts': '' }));
      det.addEventListener('toggle', () => { S.countsOpen = det.open; });
      return det;
    })();
    const rows = [el('p', { className: 'bc-muted' }, t('eg48.intro')), label(t('eg48.scenario'), sc), field('m2', t('eg48.m2')), counts,
      ...(S.scenario === 'evacuate' ? [field('pre0', t('eg48.pre0')), field('pre1', t('eg48.pre1'))] : [field('win', t('eg48.win'))]),
      field('limit', t('eg48.limit')), field('avail', t('eg48.avail')), field('seed', t('eg48.seed')),
      ...(p3 ? [(() => { const cb = el('input', { type: 'checkbox', 'data-eg48-3d': '' }); cb.checked = S.in3d; cb.addEventListener('change', () => { S.in3d = cb.checked; keep(); draw3d(); }); return el('label', { className: 'bc-4d-grouplabel' }, cb, el('span', {}, t('eg48.in3d'))); })()] : []),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-eg48-run': '', onClick: () => run() }, t('eg48.run')),
        S.run ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-eg48-save': '', onClick: () => csv() }, t('eg48.save')) : null)];
    if (S.run) rows.push(...summary(S.run), playback(S.run));
    rows.push(widths());
    box.replaceChildren(...rows.filter(Boolean));
  }
  window.addEventListener('bimcraft-units', () => { try { render(); } catch (e) { /* GH.3-A: the tab has nothing to show yet */ } });   // results follow the display unit
  return { render, run, check, lastCheck: () => S.wresult, last: () => S.run, shown3d: () => !!p3?.shown(), hide3d: () => p3?.hide(), set3d: (on) => { S.in3d = !!on; draw3d(); }, setShut: (ids) => { S.shut = new Set(ids); } };
}
