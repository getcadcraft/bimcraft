/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/ufh-ui.js — underfloor heating loops (FX.889), through model-ui.js `extend()`; mep-ui.js mounts it.
 *   In a manifold's Properties (mep/equip-ui.js asks manifoldRows): the rooms of its level to tick, an outline drawn on the plan where there
 *   is no room, spacing, wall clearance, pipe, bend radius, longest loop, height and pattern, then Generate loops (one undo step).
 *   Each loop is drawn on the plan, picked as one element (Properties, Delete), and listed in Schedules › Underfloor heating loops.
 */
import { readLoops, ufhAreas, planUnderfloor, placeLoops, removeLoops, loopSchedule, ufhDefaults, pipeOfSize, sizeText, UFH_SIZES } from './ufh-model.js';
import { filletPath } from './ufh-geom.js';
import { ModelWriter } from '../model-write.js';
import { fmtLen, isMetric } from '../model-units.js';
import { unitFmt, commonUnits } from '../object-units.js';   // 0.13 MU.3: units per object
import { el } from '../ui-util.js';

const STORE = 'bimcraft.ufh';
const KEEP = ['size', 'spacing', 'clearance', 'radius', 'maxLength', 'z', 'pattern'];

export function mountUnderfloor(modelUi) {
  const U = { loops: [], manifold: '', off: new Set(), outlines: [], pts: [], hover: null, set: null, metric: null, error: '' };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const metric = () => isMetric(A.units());
  const long = (mm) => (metric() ? (mm / 1000).toFixed(1) + ' m' : Math.round(mm / 304.8) + ' ft');   // i18n-ignore: unit marks
  const areaText = (m2) => (metric() ? (Math.round(m2 * 10) / 10) + ' m²' : Math.round(m2 * 10.7639) + ' ft²');   // i18n-ignore: unit marks

  function read() {
    U.loops = [];
    if (!A.ed()) return;
    try { U.loops = readLoops(W()).map((l) => ({ ...l, path: filletPath(l.points, l.radius || 1).pts })); } catch (e) { console.error(e); }
  }
  function settings() {
    if (!U.set || U.metric !== metric()) {
      const d = ufhDefaults(A.units());
      let kept = null;
      try { const v = JSON.parse(localStorage.getItem(STORE) || 'null'); if (v && v.metric === metric()) kept = Object.fromEntries(KEEP.filter((k) => v[k] !== undefined).map((k) => [k, v[k]])); } catch (e) { /* the defaults */ }
      U.set = { ...d, ...(kept || {}) };
      if (!pipeOfSize(U.set.size)) U.set.size = d.size;
      U.metric = metric();
    }
    return U.set;
  }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ ...U.set, metric: U.metric })); } catch (e) { /* not kept */ } };

  /** The Underfloor heating part of a manifold's Properties. */
  function manifoldRows(e, kit, meta) {
    let info;
    try { info = ufhAreas(W(), e.guid); } catch (err) { console.error(err); return; }
    if (U.manifold !== e.guid) { U.manifold = e.guid; U.off = new Set(); U.outlines = []; U.error = ''; }
    U.eqId = e.id;
    const s = settings();
    const mine = U.loops.filter((l) => l.manifold === e.guid);
    kit.rows.push(el('dt', {}, t('mep.ufh.title')), el('dd', { className: 'bc-sub' }, t('mep.ufh.note')));
    info.areas.forEach((a, i) => {
      const cb = el('input', { type: 'checkbox', value: a.key, 'data-mp-ufharea': '' });
      cb.checked = !a.loops && !U.off.has(a.key);
      cb.disabled = !!a.loops;
      cb.addEventListener('change', () => { if (cb.checked) U.off.delete(a.key); else U.off.add(a.key); });
      kit.rows.push(el('dt', {}, i ? '' : t('mep.ufh.rooms')), el('dd', {}, el('label', {}, cb, ' ', a.name + ' (' + areaText(a.area / 1e6) + (a.loops ? ', ' + t('mep.ufh.hasloops', { n: a.loops }) : '') + ')')));
    });
    if (!info.areas.length) kit.rows.push(el('dt', {}, t('mep.ufh.rooms')), el('dd', { className: 'bc-sub' }, t('mep.ufh.norooms')));
    U.outlines.forEach((p, i) => kit.rows.push(el('dt', {}, ''), el('dd', { 'data-mp-ufhoutline': '' }, t('mep.ufh.outline', { n: i + 1 }) + ' ', kit.button(t('mep.ufh.outline.remove'), 'data-mp-ufhoutdel', () => { U.outlines.splice(i, 1); reselect(); }))));
    kit.field('', kit.button(t('mep.ufh.draw'), 'data-mp-ufhdraw', () => { U.pts = []; A.setTool('ufharea'); }));

    const sizes = kit.select(UFH_SIZES.map((k) => [k, sizeText(k)]), s.size, 'data-mp-ufhsize', (v) => {
      s.size = v; s.radius = Math.round(pipeOfSize(v).od * 5 * 10) / 10; keep();
      radius.value = (kit.len || L)(s.radius); radius.defaultValue = radius.value;   // MU.3: as its input reads it
    });
    kit.field(t('mep.ufh.size'), sizes);
    const len = (key, attr, opts) => { const i = kit.lenInput(s[key], attr, (mm) => { s[key] = mm; i.defaultValue = i.value; keep(); }, opts); return i; };
    kit.field(t('mep.ufh.spacing'), len('spacing', 'data-mp-ufhspacing', { min: 50 }));
    kit.field(t('mep.ufh.clearance'), len('clearance', 'data-mp-ufhclear', { min: 20 }));
    const radius = len('radius', 'data-mp-ufhradius', { min: 20 });
    kit.field(t('mep.ufh.radius'), radius);
    kit.field(t('mep.ufh.max'), len('maxLength', 'data-mp-ufhmax', { min: 6000 }));
    kit.field(t('mep.ufh.z'), len('z', 'data-mp-ufhz', { any: true }));
    kit.field(t('mep.ufh.pattern'), kit.select([['meander', t('mep.ufh.pattern.meander')], ['spiral', t('mep.ufh.pattern.spiral')]], s.pattern, 'data-mp-ufhpattern', (v) => { s.pattern = v; keep(); }));

    const out = el('p', { className: 'bc-input-err', role: 'alert', 'data-mp-ufherr': '' }, U.error);
    const go = kit.button(t('mep.ufh.go'), 'data-mp-ufhgo', () => {
      U.error = ''; out.textContent = '';
      go.disabled = true;
      A.host.status(t('mep.ufh.working'));
      setTimeout(() => generate(e, info, meta, out, go), 30);   // the message is painted before the work starts
    });
    kit.rows.push(el('dt', {}, ''), el('dd', {}, go, out));
    if (mine.length) {
      kit.rows.push(el('dt', {}, t('mep.ufh.loops')), el('dd', { 'data-mp-ufhsum': '' }, t('mep.ufh.sum', { n: mine.length, length: unitFmt(commonUnits(mine.map((l) => A.S.data?.ownUnits?.byGuid.get(l.guid) || '')), A.units(), long)(mine.reduce((n, l) => n + l.length, 0)) })));
      kit.field('', kit.button(t('mep.ufh.remove'), 'data-mp-ufhremove', () => A.commit(removeLoops(mine.map((l) => l.guid)), { ...meta, label: t('mep.ufh.title') })));
    }
  }
  /** The manifold picked again, so that its Properties are drawn with the outlines as they now are. */
  function reselect() {
    if (!A.ed() || U.eqId == null) return;
    A.host.select([]);
    A.host.select([A.kb() + U.eqId]);
  }
  function generate(e, info, meta, out, go) {
    const s = settings();
    let plan;
    try { plan = planUnderfloor(W(), { manifold: e.guid, areas: info.areas.filter((a) => !a.loops && !U.off.has(a.key)).map((a) => a.key), outlines: U.outlines, ...s }); }
    catch (err) {
      console.warn('underfloor:', err.key || err);   // i18n-ignore: a console note
      const fill = { ...(err.fill || {}), why: err.message };
      if (err.key === 'mep.ufh.err.radius') Object.assign(fill, { spacing: L(err.fill.spacing), need: L(err.fill.need) });
      if (err.key === 'mep.ufh.err.leads') fill.length = long(err.fill.length);
      U.error = t(err.key || 'model.err.failed', fill);
      out.textContent = U.error; go.disabled = false;
      A.host.status(U.error, true);
      return;
    }
    U.outlines = [];
    A.commit(placeLoops(plan), { ...meta, label: t('mep.ufh.title') });
    const part = plan.loops.filter((l) => l.covered < 0.7);
    A.host.status(t('mep.ufh.done', { n: plan.loops.length, length: long(plan.loops.reduce((n, l) => n + l.length, 0)), outlets: plan.outlets })
      + (part.length ? ' ' + t('mep.ufh.partial', { list: part.map((l) => t('mep.ufh.partial.item', { n: l.number, room: l.roomName, share: Math.round(l.covered * 100) })).join('; ') }) : ''), !!part.length);
  }

  // ---- plan, picking, Properties, schedule ----
  const here = () => U.loops.filter((l) => l.storey === A.S.level);
  function scene(sc) {
    const k = A.kb();
    for (const l of here()) {
      const P = l.path;
      sc.symbols.push({ key: k + l.id, lines: P.slice(1).map((b, i) => [P[i][0], P[i][1], b[0], b[1]]), thin: [], dashed: [], arcs: [], color: '--layer-magenta', ufh: l.number, pickLines: true });
    }
  }
  const outlineLines = (p, closed) => p.slice(closed ? 0 : 1).map((b, i) => { const a = closed ? p[(i + p.length - 1) % p.length] : p[i]; return [a[0], a[1], b[0], b[1]]; });
  const finish = () => {
    if (U.pts.length < 3) { A.host.status(t('mep.ufh.err.outline'), true); return; }
    U.outlines.push(U.pts.slice());
    U.pts = []; U.hover = null;
    A.setTool('select');
    reselect();
    A.host.status(t('mep.ufh.outline.added', { n: U.outlines.length }));
  };
  function props(items, kit) {
    const F = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const l = U.loops.find((x) => x.guid === items[0].guid);
    if (!l) return null;
    let row = null;
    try { row = loopSchedule(W()).find((x) => x.guid === l.guid); } catch (e) { console.error(e); }
    const info = (label, value, attr) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, value));
    info(t('mep.ufh.col.outlet'), (row?.found ? (row.tag || t('mep.eq.kind.manifold')) + ', ' : t('mep.ufh.nomanifold') + ', ') + l.outlet, 'data-mp-ufhoutlet');
    info(t('mep.ufh.col.room'), l.roomName, 'data-mp-ufhroom');
    info(t('mep.ufh.col.area'), areaText(l.area), 'data-mp-ufhlarea');
    info(t('mep.ufh.spacing'), F(l.spacing), 'data-mp-ufhlspacing');
    info(t('mep.ufh.size'), sizeText(l.size), 'data-mp-ufhlsize');
    info(t('mep.ufh.radius'), F(l.radius), 'data-mp-ufhlradius');
    info(t('mep.ufh.col.length'), unitFmt(kit.units, A.units(), long)(l.length), 'data-mp-ufhllength');
    info(t('mep.ufh.covered'), Math.round(l.covered * 100) + '%', 'data-mp-ufhlcovered');
    kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.ufh.nocalc')));
    return { title: t('mep.ufh.loopname', { n: l.number, room: l.roomName }) };
  }
  let rows = [];
  function schedules() {
    if (!A.S.on || !A.ed() || !U.loops.length) return {};
    try { rows = loopSchedule(W()); } catch (e) { console.error(e); return {}; }
    return {
      ufh: {
        head: [t('mep.ufh.col.loop'), t('mep.ufh.col.outlet'), t('mep.ufh.col.room'), t('mep.ufh.col.area'), t('mep.ufh.spacing'), t('mep.ufh.size'), t('mep.ufh.col.length')],
        rows: rows.map((x) => { const u = A.S.data?.ownUnits?.byGuid.get(x.guid); return [String(x.number), (x.found ? x.tag || t('mep.eq.kind.manifold') : t('mep.ufh.nomanifold')) + ', ' + x.outlet, x.roomName, areaText(x.area), unitFmt(u, A.units(), L)(x.spacing), sizeText(x.size), unitFmt(u, A.units(), long)(x.length)]; }),
        total: ['', '', '', areaText(rows.reduce((n, x) => n + x.area, 0)), '', '', unitFmt(commonUnits(rows.map((x) => A.S.data?.ownUnits?.byGuid.get(x.guid) || '')), A.units(), long)(rows.reduce((n, x) => n + x.length, 0))],
      },
    };
  }

  A = modelUi.extend({
    tools: ['ufharea'],
    hint: () => 'mep.ufh.hint.outline',
    typed: () => false,
    classes: /^Ifc(PipeSegment|FlowSegment)$/,
    move(p, e) { U.hover = A.snapFrom(p, e, U.pts.length ? U.pts[U.pts.length - 1] : null).p; },
    click(p, e) {
      const q = A.snapFrom(p, e, U.pts.length ? U.pts[U.pts.length - 1] : null).p;
      if (U.pts.length >= 3 && Math.hypot(q[0] - U.pts[0][0], q[1] - U.pts[0][1]) < A.pv().pxToMm(10)) { finish(); return; }
      const last = U.pts[U.pts.length - 1];
      if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 1) U.pts.push([q[0], q[1]]);
    },
    dbl() { finish(); },
    key(e) {
      if (A.S.tool !== 'ufharea') return false;
      if (e.key === 'Enter') { finish(); return true; }
      if (e.key === 'Backspace' && U.pts.length) { U.pts.pop(); return true; }
      return false;
    },
    escape() { if (A.S.tool !== 'ufharea') return false; U.pts = []; A.setTool('select'); reselect(); return true; },
    toolChanged(name) { if (name !== 'ufharea') { U.pts = []; U.hover = null; } },
    refresh() { read(); },
    ownKeys(set, k) { for (const l of U.loops) set.add(k + l.id); },
    scene,
    overlay(o) {
      for (const p of U.outlines) o.lines.push(...outlineLines(p, true));
      if (A.S.tool !== 'ufharea') return;
      const pts = U.hover ? [...U.pts, U.hover] : U.pts;
      if (pts.length > 1) o.lines.push(...outlineLines(pts, false));
      for (const q of U.pts) o.points.push(q);
      if (U.hover) o.snap = { p: U.hover, kind: 'free' };
    },
    pick(key) { const l = U.loops.find((x) => A.kb() + x.id === key); return l ? { kind: 'ufh', guid: l.guid, label: t('mep.ufh.loop') } : null; },
    props,
    remove(items) { return removeLoops([...new Set(items.map((x) => x.guid))]); },
    schedules,
    scheduleKeys(kind, i) { return kind === 'ufh' && rows[i] ? [A.kb() + rows[i].id] : []; },
  });
  const sel = A.root.querySelector('[data-msched-kind]');
  if (sel && !sel.querySelector('option[value="ufh"]')) sel.append(el('option', { value: 'ufh' }, t('model.sch.ufh')));
  read();
  if (typeof window !== 'undefined') window.bimcraftUfh = { state: U, api: A };   // for tests
  return { manifoldRows };
}
