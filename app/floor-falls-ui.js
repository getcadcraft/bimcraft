/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-falls-ui.js — Falls on a floor by outline (0.14 MW.152), called by model-floors-ui.js (it owns the extension, the floors
 * read and the click drawing; R.drainFor = the floor a drain is being clicked on): the Properties part (Add a drain: one click,
 * Add a channel drain: two; the drains with Remove; Fall, Least thickness, Limit; read-outs and the warning), the plan symbols
 * (point drain: circle and cross; channel: double line; arrows with the fall; ridges dash-dot), Slope from an edge (heights) and picking the finish itself.
 */
import { readFalls, setFalls, fallsOf } from './floor-falls-model.js';
import { checkHeights, edgeSlopeCorners, edgeSlopeArrow, HEIGHTS_EDGE, HEIGHTS_EDGE_IMPERIAL, MAX_POINTS } from './floor-falls.js';
import { FALLS_DEFAULTS, FALLS_IMPERIAL, FALL_RANGE, LEAST_RANGE, MAX_DRAINS, drainOnFloor, parseFall, ratioText, percentText } from './floor-falls.js';
import { isMetric } from './display-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { el } from './ui-util.js';

const shapeOf = (f) => JSON.stringify([f.points, f.openings.map((o) => o.points)]);

/** ctx: { R (the floors' state), api() (the plan's API), W(), L(mm), hint() } */
export function fallsPart({ R, api, W, L, hint }) {
  let before = new Map();   // floor GlobalId → { n drains, n points, shape }, to say when a reshape left drains or points off the floor
  R.fallView ||= {};        // floor GlobalId → 'drains' | 'heights': the way the panel shows (the file's mode once there is a finish)
  R.nextH ||= {};           // floor GlobalId → the height the next clicked point gets (mm)
  R.slopeNext ||= {};       // floor GlobalId → { fall, high } as typed for Slope from an edge
  const t = (...a) => api().t(...a);
  const of = (guid) => R.falls.find((x) => x.host === guid);
  const floorOf = (guid) => R.floors.find((f) => f.guid === guid);
  const defaults = () => (isMetric(api().units()) ? FALLS_DEFAULTS : FALLS_IMPERIAL);
  const meta = () => ({ label: t('falls.title'), verb: t('model.verb.changed') });

  /** A height of the finish: in millimeters a slope gives halves and the like (22.5), which L would round off. */
  const H = (mm) => (api().units() === 'mm' && Math.abs(mm - Math.round(mm)) > 0.05 ? String(Number(mm.toFixed(1))) : L(mm));
  const exact = (inp, mm, units) => { inp.value = inp.defaultValue = unitFmt(units, api().units(), H)(mm); return inp; };   // MU.3: a floor in units of its own shows what its box reads

  function read() {
    R.falls = [];
    if (!api().ed()) { before = new Map(); return; }
    try { R.falls = readFalls(W()); } catch (e) { console.error(e); }
    const now = new Map(R.floors.map((f) => [f.guid, { n: of(f.guid)?.falls.drains.length || 0, np: of(f.guid)?.falls.points?.length || 0, nl: of(f.guid)?.falls.lines?.length || 0, shape: shapeOf(f) }]));
    let gone = 0, goneP = 0, goneL = 0;
    for (const [g, v] of now) { const was = before.get(g); if (was && was.shape !== v.shape) { if (v.n < was.n) gone += was.n - v.n; if (v.np < was.np) goneP += was.np - v.np; if (v.nl < was.nl) goneL += was.nl - v.nl; } }
    before = now;
    if (gone) setTimeout(() => api().host.status(t(gone === 1 ? 'falls.dropped.one' : 'falls.dropped', { n: gone }), true), 0);
    else if (goneP) setTimeout(() => api().host.status(t(goneP === 1 ? 'heights.dropped.one' : 'heights.dropped', { n: goneP }) + (goneL ? ' ' + t('heights.dropped.lines', { n: goneL }) : ''), true), 0);
  }

  const defEdge = () => (isMetric(api().units()) ? HEIGHTS_EDGE : HEIGHTS_EDGE_IMPERIAL);
  const what = (e) => (e.what === 'edge' ? t('heights.edge') : e.what === 'point' ? t('heights.point.n', { n: e.n }) : e.what === 'corner' ? t('heights.corner.n', { n: e.n }) : t('heights.line.n', { n: e.n }));
  const hBase = (guid) => {
    const have = of(guid)?.falls;
    return have ? { ...have, mode: 'heights', edge: have.edge ?? defEdge(), points: have.points || [], corners: have.corners || [], lines: have.lines || [] }
      : { ...defaults(), mode: 'heights', drains: [], edge: defEdge(), points: [], corners: [], lines: [] };
  };
  /** Check the heights against the floor and commit them: one undo step. false (with the reason said) when they do not hold. */
  function commitH(guid, next) {
    const A = api(), f = floorOf(guid);
    if (!f) return false;
    const r = checkHeights(next, f.points, f.openings.map((o) => o.points));
    if (r.err) { A.host.status(t(r.err.key, { what: what(r.err) }), true); return false; }
    A.commit(setFalls(guid, next), meta());
    return true;
  }
  const refAt = (f, falls, q) => {
    let best = null;
    const tryRef = (ref, p) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 350 && (!best || d < best.d)) best = { ref, d }; };
    (falls.points || []).forEach((x, i) => tryRef('p' + i, x.p));
    f.points.forEach((c, i) => tryRef('c' + i, c));
    return best?.ref || null;
  };
  /** The fall and high edge height the panel shows: as typed, else those of the slope the floor has, else the defaults. */
  function slopeAsk(guid) {
    const base = hBase(guid), typed = R.slopeNext[guid] || {}, have = base.slope;
    return { fall: typed.fall ?? have?.fall ?? defaults().fall, high: typed.high ?? (have ? base.corners[have.edge] : null) ?? base.edge };
  }
  /** The edge of the outline nearest to q (within 350 mm), or -1 when none is, or two are as near (a click on a corner). */
  function edgeAt(f, q) {
    const d = f.points.map((a, i) => {
      const b = f.points[(i + 1) % f.points.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const k = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
      return [Math.hypot(q[0] - a[0] - dx * k, q[1] - a[1] - dy * k), i];
    }).sort((x, y) => x[0] - y[0]);
    return d[0] && d[0][0] < 350 && !(d[1] && d[1][0] - d[0][0] < 1) ? d[0][1] : -1;
  }
  /** Every corner height from a slope off edge i, in one change. false (with the reason said) when it does not hold. */
  function slopeFrom(f, i) {
    const A = api(), base = hBase(f.guid), { fall, high } = slopeAsk(f.guid);
    const r = edgeSlopeCorners(f.points, i, high, fall, base);
    if (r.err) {
      const why = r.err === 'limit' ? t('heights.slope.err.limit', { limit: L(Math.min(base.limit, 2000)) })
        : r.err === 'fall' ? t('model.err.falls.fall') : r.err === 'edge' ? t('heights.slope.noedge')
          : t('model.err.heights.below', { what: r.n ? t('heights.corner.n', { n: r.n }) : t('heights.slope.high') });
      A.host.status(why, true);
      return false;
    }
    return commitH(f.guid, { ...base, corners: r.corners, slope: { edge: i, fall } });
  }
  function clickH(q) {
    const d0 = R.drainFor, A = api(), f = floorOf(d0.guid);
    if (!f || f.storey !== A.S.level) { R.drainFor = null; R.pts = []; hint(); return; }
    const base = hBase(f.guid);
    if (d0.kind === 'hpoint') {
      if (base.points.length >= MAX_POINTS) { A.host.status(t('model.err.heights.many', { what: t('heights.points') }), true); return; }
      const h = R.nextH[f.guid] ?? base.edge;
      commitH(f.guid, { ...base, points: [...base.points, { p: q, h }] });
      return;   // the tool stays on: more points can be clicked; Esc leaves
    }
    if (d0.kind === 'hmove') {
      const points = base.points.map((x, i) => (i === d0.index ? { ...x, p: q } : x));
      if (commitH(f.guid, { ...base, points })) { R.drainFor = null; A.setTool('select'); A.S.reselect = () => [A.kb() + of(f.guid).id]; }
      return;
    }
    if (d0.kind === 'hcorner') {
      const i = f.points.findIndex((c) => Math.hypot(c[0] - q[0], c[1] - q[1]) < 350);
      if (i < 0) { A.host.status(t('heights.nocorner'), true); return; }
      R.focusH = { guid: f.guid, corner: i };
      R.drainFor = null; A.setTool('select');
      A.S.reselect = () => [A.kb() + (of(f.guid)?.id ?? f.id)];
      setTimeout(() => A.renderProps?.(), 50);   // the floor may already be the selection: show its panel with the cursor in the corner's box
      return;
    }
    if (d0.kind === 'hslope') {
      const i = edgeAt(f, q);
      if (i < 0) { A.host.status(t('heights.slope.noedge'), true); return; }
      R.drainFor = null; A.setTool('select');
      A.host.select([A.kb() + f.id]);
      if (slopeFrom(f, i)) A.S.reselect = () => [A.kb() + (of(f.guid)?.id ?? f.id)];   // after the commit, which clears it
      setTimeout(() => A.renderProps?.(), 50);
      return;
    }
    if (d0.kind === 'hline') {
      const ref = refAt(f, base, q);
      if (!ref) { A.host.status(t('heights.noref'), true); return; }
      if (!R.pts.length) { R.pts = [q]; R.hlineFrom = ref; hint(); return; }
      const a = R.hlineFrom;
      if (ref === a) return;
      if (commitH(f.guid, { ...base, lines: [...base.lines, { a, b: ref }] })) { R.drainFor = null; R.pts = []; R.hlineFrom = null; A.setTool('select'); A.S.reselect = () => [A.kb() + of(f.guid).id]; }
      else { R.pts = []; R.hlineFrom = null; hint(); }
    }
  }

  function begin(guid, kind) {
    if (kind.startsWith('h')) { api().setTool('drawfloor'); R.drainFor = { guid, kind }; R.pts = []; hint(); return; }
    if ((of(guid)?.falls.drains.length || 0) >= MAX_DRAINS) { api().host.status(t('model.err.falls.many'), true); return; }
    api().setTool('drawfloor');
    R.drainFor = { guid, kind };
    hint();
  }
  /** A click while a drain is being placed: q is already snapped. */
  function click(q) {
    if (R.drainFor.kind.startsWith('h')) { clickH(q); return; }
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
    const falls = have ? { ...have, mode: 'drains', drains: [...have.drains, drain] } : { ...defaults(), drains: [drain] };
    R.fallView[f.guid] = 'drains';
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
      if (x.falls.mode === 'heights') {
        const F = unitFmt(A.S.data?.ownUnits?.byGuid.get(f.guid), A.units(), H);   // MU.3: in the floor's own units
        const mark = (at, h, dx, dy) => (sc.rooms ||= []).push({ key, label: [F(h)], at: [at[0] + dx, at[1] + dy] });
        for (const q of x.falls.points || []) {
          const [cx, cy] = q.p, r = 50;
          for (let i = 0; i < 16; i++) { const p = (k) => [cx + r * Math.cos(k * Math.PI / 8), cy + r * Math.sin(k * Math.PI / 8)]; seg(lines, p(i), p(i + 1)); }
          seg(lines, [cx - r, cy], [cx + r, cy]); seg(lines, [cx, cy - r], [cx, cy + r]);
          mark(q.p, q.h, 0, 150);
        }
        const mid = [f.points.reduce((s, c) => s + c[0], 0) / f.points.length, f.points.reduce((s, c) => s + c[1], 0) / f.points.length];
        f.points.forEach((c, i) => {
          const h = x.falls.corners?.[i] ?? x.falls.edge, l = Math.hypot(mid[0] - c[0], mid[1] - c[1]) || 1;
          mark(c, h, (mid[0] - c[0]) / l * 260, (mid[1] - c[1]) / l * 260);
        });
      }
      for (const d of x.falls.mode === 'heights' ? [] : x.falls.drains) {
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
      // after a slope from an edge: one arrow square to that edge; the mesh's own arrows too only where points bend the top
      const slope = x.falls.mode === 'heights' && x.falls.slope, sa = slope && edgeSlopeArrow(f.points, f.openings.map((o) => o.points), slope.edge, slope.fall);
      for (const a of sa ? [sa, ...(x.falls.points?.length ? m.arrows : [])] : m.arrows) {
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

  function heightsProps(f, x, kit) {
    const F = kit.len || L;   // 0.13 MU.3: the floor's own units
    const A = api(), base = hBase(f.guid), falls = x;
    const put = (ch) => commitH(f.guid, { ...base, ...ch });
    const numbered = (kind, n) => t(kind === 'p' ? 'heights.point.n' : 'heights.corner.n', { n: n + 1 });
    const refName = (r) => numbered(r[0], Number(r.slice(1)));
    kit.field(t('heights.edge'), kit.lenInput(base.edge, 'data-mp-hedge', (mm) => put({ edge: mm }), { min: 1 }));
    kit.field(t('falls.least'), kit.lenInput(falls.least, 'data-mp-fallsleast', (mm) => { if (mm >= LEAST_RANGE[0] && mm <= LEAST_RANGE[1]) put({ least: mm }); else A.host.status(t('model.err.falls.least'), true); }, { min: 1 }));
    kit.field(t('falls.limit'), kit.lenInput(falls.limit, 'data-mp-fallslimit', (mm) => { if (mm >= 1 && mm <= 2000) put({ limit: mm }); else A.host.status(t('model.err.falls.limit'), true); }, { min: 1 }));
    kit.field(t('heights.next'), kit.lenInput(R.nextH[f.guid] ?? base.edge, 'data-mp-hnext', (mm) => { R.nextH[f.guid] = mm; }, { min: 1 }));
    kit.field(t('falls.add'), el('span', {},
      kit.button(t('heights.add.point'), 'data-mp-hadd', () => begin(f.guid, 'hpoint')), ' ',
      kit.button(t('heights.add.line'), 'data-mp-hline', () => begin(f.guid, 'hline')), ' ',
      kit.button(t('heights.add.corner'), 'data-mp-hcorner-pick', () => begin(f.guid, 'hcorner'))));
    const ask = slopeAsk(f.guid);
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('heights.slope'))), el('dd', { className: 'bc-mp-wide' }, ''));
    const fallIn = el('input', { type: 'text', className: 'bc-input', value: ratioText(ask.fall), 'data-mp-hslope-fall': '', size: 8 });
    const pct = el('span', { className: 'bc-sub' }, ' ' + percentText(ask.fall));
    fallIn.addEventListener('change', () => {
      const v = parseFall(fallIn.value);
      if (v !== null && v >= FALL_RANGE[0] - 1e-12 && v <= FALL_RANGE[1] + 1e-12) { (R.slopeNext[f.guid] ||= {}).fall = v; fallIn.value = ratioText(v); pct.textContent = ' ' + percentText(v); }
      else { A.host.status(t('model.err.falls.fall'), true); fallIn.value = ratioText(slopeAsk(f.guid).fall); }
    });
    fallIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fallIn.blur(); } });
    kit.field(t('falls.fall'), fallIn, pct);
    kit.field(t('heights.slope.high'), kit.lenInput(ask.high, 'data-mp-hslope-high', (mm) => { (R.slopeNext[f.guid] ||= {}).high = mm; }, { min: 1 }));
    kit.field(t('heights.slope.from'), kit.button(t('heights.slope.pick'), 'data-mp-hslope-pick', () => begin(f.guid, 'hslope')));
    const sl = base.slope;
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-hslope-note': '' },
      sl ? t('heights.slope.set', { fall: ratioText(sl.fall), a: numbered('c', sl.edge), b: numbered('c', (sl.edge + 1) % f.points.length) }) : t('heights.slope.note')));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('heights.corners'))), el('dd', { className: 'bc-mp-wide' }, ''));
    f.points.forEach((c, i) => kit.field(numbered('c', i), exact(kit.lenInput(base.corners[i] ?? base.edge, 'data-mp-hcorner-' + i, (mm) => put({ corners: f.points.map((_, k) => (k === i ? mm : base.corners[k] ?? null)), slope: null }), { min: 1 }), base.corners[i] ?? base.edge, kit.units)));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('heights.points'))), el('dd', { className: 'bc-mp-wide', 'data-mp-hnone': '' }, base.points.length ? '' : t('heights.nopoints')));
    base.points.forEach((q, i) => {
      kit.field(numbered('p', i) + ' (' + F(Math.round(q.p[0] - f.points[0][0])) + ', ' + F(Math.round(q.p[1] - f.points[0][1])) + ')', el('span', {},
        kit.lenInput(q.h, 'data-mp-hpoint-' + i, (mm) => put({ points: base.points.map((y, k) => (k === i ? { ...y, h: mm } : y)) }), { min: 1 }), ' ',
        kit.button(t('heights.move'), 'data-mp-hmove', () => { begin(f.guid, 'hmove'); R.drainFor.index = i; }), ' ',
        kit.button(t('falls.remove'), 'data-mp-hdel', () => {
          const ren = (r) => (r[0] === 'p' ? (Number(r.slice(1)) === i ? null : 'p' + (Number(r.slice(1)) > i ? Number(r.slice(1)) - 1 : Number(r.slice(1)))) : r);
          put({ points: base.points.filter((_, k) => k !== i), lines: base.lines.map((l) => ({ a: ren(l.a), b: ren(l.b) })).filter((l) => l.a && l.b) });
        })));
    });
    base.lines.forEach((l, i) => kit.field(t('heights.line.n', { n: i + 1 }), el('span', {}, t('heights.line.ends', { a: refName(l.a), b: refName(l.b) }) + ' ',
      kit.button(t('falls.remove'), 'data-mp-hlinedel', () => put({ lines: base.lines.filter((_, k) => k !== i) })))));
    const m = fallsOf(f, falls), s = m.stats, units = A.units(), o = f.points[0];
    const out = (label, attr, text) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, text));
    const FH = unitFmt(kit.units, A.units(), H);   // MU.3 + main: thicknesses keep a millimetre drawing's decimal
    const where = (ref, at) => (ref ? t('heights.at', { what: ref[0] === 'p' ? numbered('p', Number(ref.slice(1))) : numbered('c', Number(ref.slice(1))) }) : t('falls.highest.at', { x: F(Math.round(at[0] - o[0])), y: F(Math.round(at[1] - o[1])) }));
    out(t('heights.thinnest'), 'data-mp-fallsat', FH(s.thinnest) + ' · ' + where(s.thinnestRef, s.thinnestAt));
    out(t('falls.thickest'), 'data-mp-fallsthick', FH(s.thickest) + ' · ' + where(s.thickestRef, s.thickestAt));
    out(t('falls.volume'), 'data-mp-fallsvol', isMetric(units) ? (s.volume / 1e9).toFixed(3) + ' m³' : (s.volume / 28316846.592).toFixed(2) + ' ft³');
    if (s.thickest > falls.limit + 0.005) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-fallswarn': '' }, t('heights.warn', { what: where(s.thickestRef, s.thickestAt), limit: F(falls.limit) })));
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-fallsnote': '' }, t('heights.note')));
    if (R.focusH && R.focusH.guid === f.guid) {
      const i = R.focusH.corner; R.focusH = null;
      setTimeout(() => { const inp = document.querySelector('[data-mp-hcorner-' + i + ']'); if (inp) { inp.focus(); inp.select?.(); } }, 0);
    }
  }

  // ---- Properties ----
  function props(f, kit) {
    const F = kit.len || L;   // 0.13 MU.3: the floor's own units
    const A = api(), x = of(f.guid), falls = x?.falls;
    const change = (ch) => A.commit(setFalls(f.guid, { ...falls, ...ch }), meta());
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('strong', {}, t('falls.title'))), el('dd', { className: 'bc-mp-wide', 'data-mp-falls': '' }, falls ? '' : t('falls.none')));
    const view = R.fallView[f.guid] || (falls?.mode === 'heights' ? 'heights' : 'drains');
    kit.field(t('heights.way'), el('span', {},
      kit.button(t('heights.mode.drains'), 'data-mp-fallmode-drains', () => {
        R.fallView[f.guid] = 'drains';
        if (falls?.mode === 'heights' && falls.drains.length) change({ mode: 'drains' }); else A.renderProps?.();
        if (!(falls?.mode === 'heights' && falls.drains.length)) A.host.status(t('heights.nodrains'), false);
      }), ' ',
      kit.button(t('heights.mode.heights'), 'data-mp-fallmode-heights', () => {
        R.fallView[f.guid] = 'heights';
        A.commit(setFalls(f.guid, { ...hBase(f.guid) }), meta());
      })));
    if (view === 'heights' && falls?.mode === 'heights') { heightsProps(f, falls, kit); return; }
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
      out(t('falls.atdrain'), 'data-mp-fallsat', F(s.atDrain));
      out(t('falls.thickest'), 'data-mp-fallsthick', F(s.thickest));
      out(t('falls.highest'), 'data-mp-fallshigh', t('falls.highest.at', { x: F(Math.round(s.highestAt[0] - o[0])), y: F(Math.round(s.highestAt[1] - o[1])) }));
      out(t('falls.volume'), 'data-mp-fallsvol', isMetric(units) ? (s.volume / 1e9).toFixed(3) + ' m³' : (s.volume / 28316846.592).toFixed(2) + ' ft³');   // as the schedule shows it
      if (s.thickest > falls.limit + 0.005) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-fallswarn': '' }, t('falls.warn', { limit: F(falls.limit) })));
    }
    kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-fallsnote': '' }, t('falls.note')));
  }

  return {
    read, click, scene, props,
    hintKey: () => (R.drainFor ? (R.drainFor.kind === 'hpoint' ? 'model.hint.heights.point' : R.drainFor.kind === 'hmove' ? 'model.hint.heights.move' : R.drainFor.kind === 'hcorner' ? 'model.hint.heights.corner' : R.drainFor.kind === 'hslope' ? 'model.hint.heights.slope' : R.drainFor.kind === 'hline' ? (R.pts.length ? 'model.hint.heights.line2' : 'model.hint.heights.line') : R.drainFor.kind === 'point' ? 'model.hint.falls.point' : R.pts.length ? 'model.hint.falls.channel2' : 'model.hint.falls.channel') : null),
    pick(key) { const x = R.falls.find((y) => api().kb() + y.id === key); return x ? { kind: 'floorfalls', guid: x.host, label: t('falls.element') } : null; },
    ownKeys(set, k) { for (const x of R.falls) set.add(k + x.id); },
    /** Delete on the finish itself takes the falls off the floor; the floor stays. */
    removeOp: (items) => items.filter((x) => x.kind === 'floorfalls').map((x) => setFalls(x.guid, null)),
  };
}
