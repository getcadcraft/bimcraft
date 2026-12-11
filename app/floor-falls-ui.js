/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-falls-ui.js — Falls on a floor by outline (0.14 MW.152), called by model-floors-ui.js (it owns the extension, the floors
 * read and the click drawing; R.drainFor = the floor a drain is being clicked on): the Properties part (Add a drain: one click,
 * Add a channel drain: two; the drains with Remove; Fall, Least thickness, Limit; read-outs and the warning), the plan symbols
 * (point drain: circle and cross; channel: double line; arrows with the fall; ridges dash-dot) and picking the finish itself.
 */
import { readFalls, setFalls, fallsOf } from './floor-falls-model.js';
import { FALLS_DEFAULTS, FALLS_IMPERIAL, FALL_RANGE, LEAST_RANGE, MAX_DRAINS, drainOnFloor, parseFall, ratioText, percentText } from './floor-falls.js';
import { isMetric } from './display-units.js';
import { el } from './ui-util.js';

const shapeOf = (f) => JSON.stringify([f.points, f.openings.map((o) => o.points)]);

/** ctx: { R (the floors' state), api() (the plan's API), W(), L(mm), hint() } */
export function fallsPart({ R, api, W, L, hint }) {
  let before = new Map();   // floor GlobalId → { n drains, shape }, to say when a reshape left drains off the floor
  const t = (...a) => api().t(...a);
  const of = (guid) => R.falls.find((x) => x.host === guid);
  const floorOf = (guid) => R.floors.find((f) => f.guid === guid);
  const defaults = () => (isMetric(api().units()) ? FALLS_DEFAULTS : FALLS_IMPERIAL);
  const meta = () => ({ label: t('falls.title'), verb: t('model.verb.changed') });

  function read() {
    R.falls = [];
    if (!api().ed()) { before = new Map(); return; }
    try { R.falls = readFalls(W()); } catch (e) { console.error(e); }
    const now = new Map(R.floors.map((f) => [f.guid, { n: of(f.guid)?.falls.drains.length || 0, shape: shapeOf(f) }]));
    let gone = 0;
    for (const [g, v] of now) { const was = before.get(g); if (was && was.shape !== v.shape && v.n < was.n) gone += was.n - v.n; }
    before = now;
    if (gone) setTimeout(() => api().host.status(t(gone === 1 ? 'falls.dropped.one' : 'falls.dropped', { n: gone }), true), 0);
  }

  function begin(guid, kind) {
    if ((of(guid)?.falls.drains.length || 0) >= MAX_DRAINS) { api().host.status(t('model.err.falls.many'), true); return; }
    api().setTool('drawfloor');
    R.drainFor = { guid, kind };
    hint();
  }
  /** A click while a drain is being placed: q is already snapped. */
  function click(q) {
    const d0 = R.drainFor, A = api(), f = floorOf(d0.guid);
    if (!f || f.storey !== A.S.level) { R.drainFor = null; R.pts = []; hint(); return; }
    const holes = f.openings.map((o) => o.points);
    let drain;
    if (d0.kind === 'point') drain = { kind: 'point', at: q };
    else {
      if (!R.pts.length) {
        if (!drainOnFloor({ kind: 'point', at: q }, f.points, holes)) { A.host.status(t('model.err.falls.drain'), true); return; }
        R.pts = [q]; hint(); return;
      }
      if (Math.hypot(q[0] - R.pts[0][0], q[1] - R.pts[0][1]) < 50) return;
      drain = { kind: 'channel', a: R.pts[0], b: q };
    }
    if (!drainOnFloor(drain, f.points, holes)) { A.host.status(t('model.err.falls.drain'), true); return; }
    const have = of(f.guid)?.falls;
    const falls = have ? { ...have, drains: [...have.drains, drain] } : { ...defaults(), drains: [drain] };
    R.drainFor = null; R.pts = [];
    A.commit(setFalls(f.guid, falls), meta());
    A.setTool('select');
    A.S.reselect = () => [A.kb() + f.id];
  }

  // ---- plan symbols ----
  const seg = (out, a, b) => out.push([a[0], a[1], b[0], b[1]]);
  function dashDot(out, a, b) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) return;
    const at = (s) => [a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len];
    for (let s = 0; s < len; s += 260) {
      seg(out, at(s), at(Math.min(len, s + 150)));
      if (s + 195 < len) seg(out, at(s + 195), at(Math.min(len, s + 215)));
    }
  }
  function scene(sc) {
    const A = api();
    if (A.S.kind === 'rcp') return;
    for (const x of R.falls) {
      const f = floorOf(x.host);
      if (!f || f.storey !== A.S.level) continue;
      const key = A.kb() + f.id, thin = [], lines = [], m = fallsOf(f, x.falls);
      for (const d of x.falls.drains) {
        if (d.kind === 'point') {
          const [cx, cy] = d.at, r = 60;
          for (let i = 0; i < 16; i++) { const p = (k) => [cx + r * Math.cos(k * Math.PI / 8), cy + r * Math.sin(k * Math.PI / 8)]; seg(lines, p(i), p(i + 1)); }
          seg(lines, [cx - r, cy], [cx + r, cy]); seg(lines, [cx, cy - r], [cx, cy + r]);
        } else {
          const l = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), n = [-(d.b[1] - d.a[1]) / l * 40, (d.b[0] - d.a[0]) / l * 40];
          const p = (q, s) => [q[0] + n[0] * s, q[1] + n[1] * s];
          for (const s of [1, -1]) seg(lines, p(d.a, s), p(d.b, s));
          for (const q of [d.a, d.b]) seg(lines, p(q, 1), p(q, -1));
        }
      }
      for (const a of m.arrows) {
        const half = Math.min(220, a.reach * 0.2), [ux, uy] = a.dir, head = half * 0.45;
        const tip = [a.at[0] + ux * half, a.at[1] + uy * half], tail = [a.at[0] - ux * half, a.at[1] - uy * half];
        seg(thin, tail, tip);
        for (const s of [0.5, -0.5]) seg(thin, tip, [tip[0] - ux * head - uy * head * s, tip[1] - uy * head + ux * head * s]);
        const side = uy > 0 || (uy === 0 && ux < 0) ? 1 : -1;   // the label beside the arrow, above or to its right
        (sc.rooms ||= []).push({ key, label: [ratioText(a.fall)], at: [a.at[0] + uy * side * 160, a.at[1] - ux * side * 160] });
      }
      for (const [a, b] of m.ridges) dashDot(thin, a, b);
      sc.symbols.push({ key, lines, thin, roof: true, falls: true });
    }
  }

  // ---- Properties ----
  function props(f, kit) {
    const A = api(), x = of(f.guid), falls = x?.falls;
    const change = (ch) => A.commit(setFalls(f.guid, { ...falls, ...ch }), meta());
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('falls.title'))), el('dd', { className: 'bc-mp-wide', 'data-mp-falls': '' }, falls ? '' : t('falls.none')));
    kit.field(t('falls.add'), el('span', {},
      kit.button(t('falls.add.point'), 'data-mp-fallspoint', () => begin(f.guid, 'point')), ' ',
      kit.button(t('falls.add.channel'), 'data-mp-fallschannel', () => begin(f.guid, 'channel'))));
    if (falls) {
      let np = 0, nc = 0;
      falls.drains.forEach((d, i) => {
        const name = d.kind === 'point' ? t('falls.drain.n', { n: ++np }) : t('falls.channel.n', { n: ++nc });
        kit.field(name, kit.button(t('falls.remove'), 'data-mp-fallsdel', () => A.commit(setFalls(f.guid, { ...falls, drains: falls.drains.filter((_, j) => j !== i) }), meta())));
      });
      const inp = el('input', { type: 'text', className: 'bc-input', value: ratioText(falls.fall), 'data-mp-fall': '', size: 8 });
      inp.addEventListener('change', () => {
        const v = parseFall(inp.value);
        if (v !== null && v >= FALL_RANGE[0] - 1e-12 && v <= FALL_RANGE[1] + 1e-12) change({ fall: v });
        else { A.host.status(t('model.err.falls.fall'), true); inp.value = ratioText(falls.fall); }
      });
      kit.field(t('falls.fall'), inp, el('span', { className: 'bc-sub', 'data-mp-fallpct': '' }, ' ' + percentText(falls.fall)));
      kit.field(t('falls.least'), kit.lenInput(falls.least, 'data-mp-fallsleast', (mm) => { if (mm >= LEAST_RANGE[0] && mm <= LEAST_RANGE[1]) change({ least: mm }); else A.host.status(t('model.err.falls.least'), true); }, { min: 1 }));
      kit.field(t('falls.limit'), kit.lenInput(falls.limit, 'data-mp-fallslimit', (mm) => { if (mm >= 1 && mm <= 2000) change({ limit: mm }); else A.host.status(t('model.err.falls.limit'), true); }, { min: 1 }));
      const s = fallsOf(f, falls).stats, units = A.units(), o = f.points[0];
      const out = (label, attr, text) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, text));
      out(t('falls.atdrain'), 'data-mp-fallsat', L(s.atDrain));
      out(t('falls.thickest'), 'data-mp-fallsthick', L(s.thickest));
      out(t('falls.highest'), 'data-mp-fallshigh', t('falls.highest.at', { x: L(Math.round(s.highestAt[0] - o[0])), y: L(Math.round(s.highestAt[1] - o[1])) }));
      out(t('falls.volume'), 'data-mp-fallsvol', isMetric(units) ? (s.volume / 1e9).toFixed(3) + ' m³' : (s.volume / 28316846.592).toFixed(2) + ' ft³');   // as the schedule shows it
      if (s.thickest > falls.limit + 0.005) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-fallswarn': '' }, t('falls.warn', { limit: L(falls.limit) })));
    }
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-fallsnote': '' }, t('falls.note')));
  }

  return {
    read, click, scene, props,
    hintKey: () => (R.drainFor ? (R.drainFor.kind === 'point' ? 'model.hint.falls.point' : R.pts.length ? 'model.hint.falls.channel2' : 'model.hint.falls.channel') : null),
    pick(key) { const x = R.falls.find((y) => api().kb() + y.id === key); return x ? { kind: 'floorfalls', guid: x.host, label: t('falls.element') } : null; },
    ownKeys(set, k) { for (const x of R.falls) set.add(k + x.id); },
    /** Delete on the finish itself takes the falls off the floor; the floor stays. */
    removeOp: (items) => items.filter((x) => x.kind === 'floorfalls').map((x) => setFalls(x.guid, null)),
  };
}
