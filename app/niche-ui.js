/* SPDX-License-Identifier: Apache-2.0 */
/**
 * niche-ui.js — the Niche tool (MW.46): a recess in ONE face of a wall, placed like a door or window.
 * mountNiche(modelUi) adds, as an extension (modelUi.extend, as comforts-ui.js does for dormers):
 *   tool "niche" ([data-mtool="niche"]); an options row with width, height, sill and depth (typed, in the project's units);
 *   a preview that follows the pointer along the wall on the side the pointer is on; a click places it;
 *   a niche is picked in the plan, its grip slides it along the wall (it stops at a door, a window or another niche);
 *   Properties: sizes, depth, Flip side, Delete (Properties and the Delete key).
 * The model is model-openings.js (addNiche / updateNiche / deleteNiches); the plan step-in is model-plan.js wallPieces.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { fitNiche, nicheSymbol, clampDepth, NICHE_DEFAULT, NICHE_MIN_DEPTH, NICHE_MIN_BACK } from './model-openings.js';
import { placeNiche, changeNiche, removeOpenings } from './model-ops.js';

export function mountNiche(modelUi) {
  let A = null;
  const R = { sched: null };
  const N = { ...NICHE_DEFAULT, hover: null, drag: null, face: null };   // face: a side held from the options row ('left' | 'right'), else the pointer's
  const say = (m, bad = false) => A.host.status(m, bad);
  const nichesHere = () => (A.S.data?.niches || []).filter((n) => n.storey === A.S.level);
  const nicheOf = (key) => (A.S.data?.niches || []).find((n) => A.kb() + n.id === key) || null;
  const wallOf = (n) => (A.S.data?.walls || []).find((w) => w.id === n.wall);
  /** Everything on a wall a niche must stay clear of, as the model sees it (doors, windows, other niches). */
  const othersOn = (w, except) => [...(A.S.data?.openings || []), ...(A.S.data?.niches || []).filter((n) => n.guid !== except)].filter((o) => o.wall === w.id);

  /** The wall under (or beside) plan point p: { wall, s (along), d (across), face }, straight walls only. */
  function wallAt(p) {
    const tol = A.pv().pxToMm(16);
    let best = null;
    for (const w of A.wallsHere()) {
      const L = w.len, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L], n = [-u[1], u[0]];
      const rx = p[0] - w.a[0], ry = p[1] - w.a[1], s = rx * u[0] + ry * u[1], d = rx * n[0] + ry * n[1];
      if (s < -tol || s > L + tol) continue;
      const score = Math.max(0, Math.abs(d) - w.t / 2);
      if (score <= tol && (!best || score < best.score)) best = { w, s, d, score };
    }
    return best;
  }
  function hover(p) {
    const b = wallAt(p);
    if (!b) return { p, none: true };
    const w = b.w, face = N.face || (b.d >= 0 ? 'left' : 'right');
    if (w.bulge) return { p, wall: w, face, error: 'model.err.nichecurved' };
    let depth, held = false;
    try { ({ depth, held } = clampDepth(w.t, N.depth)); } catch (e) { return { p, wall: w, face, error: e.key || 'model.err.nichethin' }; }
    const step = A.round();
    const off0 = Math.round((b.s - N.width / 2) / step) * step;
    const offset = fitNiche(w, N.width, N.height, N.sill, off0, othersOn(w, null));
    return { p, wall: w, face, depth, held, offset, ok: offset !== null && N.sill + N.height <= w.height + 1 };
  }
  const P = (w, x, y) => { const L = w.len, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L]; return [w.a[0] + u[0] * x - u[1] * y, w.a[1] + u[1] * x + u[0] * y]; };

  // ---- the options row ----
  function makeRow() {
    const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
    if (!bar || bar.querySelector('[data-mopts="niche"]')) return;
    const len = (key, attr, label) => {
      const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, [attr]: '' });
      i.addEventListener('change', () => {
        const mm = parseLen(i.value, A.units());
        if (Number.isFinite(mm) && (key === 'sill' ? mm >= 0 : mm > 0)) N[key] = mm; else say(t('model.err.length'), true);
        syncRow();
      });
      return el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), i);
    };
    const side = el('select', { className: 'bc-mb-select field-cc', 'data-niche-side': '' }, el('option', { value: '' }, t('niche.side.follow')), el('option', { value: 'left' }, t('niche.side.left')), el('option', { value: 'right' }, t('niche.side.right')));
    side.addEventListener('change', () => { N.face = side.value || null; });
    bar.append(el('div', { className: 'bc-modelbar-row', 'data-mopts': 'niche', hidden: true },
      len('width', 'data-niche-width', t('niche.width')), len('height', 'data-niche-height', t('niche.height')), len('sill', 'data-niche-sill', t('niche.sill')), len('depth', 'data-niche-depth', t('niche.depth')),
      el('label', { className: 'bc-mb-field' }, el('span', {}, t('niche.side') + ' '), side),
      el('span', { className: 'bc-sub', 'data-niche-note': '' }, t('niche.rule', { min: fmtLen(NICHE_MIN_DEPTH, A.units()), back: fmtLen(NICHE_MIN_BACK, A.units()) }))));
    syncRow();
  }
  function syncRow() {
    const row = A.root.querySelector('[data-mopts="niche"]');
    if (!row) return;
    const set = (a, v) => { const i = row.querySelector('[' + a + ']'); if (i && i !== document.activeElement) i.value = v; };
    set('data-niche-width', fmtLen(N.width, A.units())); set('data-niche-height', fmtLen(N.height, A.units())); set('data-niche-sill', fmtLen(N.sill, A.units())); set('data-niche-depth', fmtLen(N.depth, A.units()));
  }

  // ---- placing ----
  function place(h) {
    if (!h || h.none) { say(t('niche.nowall'), true); return; }
    if (h.error) { say(t(h.error), true); return; }
    if (!h.ok) { say(t('model.err.nofit'), true); return; }
    A.commit(placeNiche({ wall: h.wall.guid, offset: h.offset, width: N.width, height: N.height, sill: N.sill, depth: N.depth, face: h.face }), { label: t('niche.name'), verb: t('model.verb.placed') });
    if (h.held) say(t('niche.held', { depth: fmtLen(h.depth, A.units()), back: fmtLen(NICHE_MIN_BACK, A.units()) }));
  }
  const pickedNiche = () => {
    if (!A.S.on || A.S.tool !== 'select') return null;
    const keys = A.selectedKeys();
    if (keys.length !== 1) return null;
    const n = nicheOf(keys[0]);
    return n && n.storey === A.S.level ? n : null;
  };
  const gripAt = (n) => { const w = wallOf(n); return w ? P(w, n.offset + n.width / 2, (n.face === 'right' ? -1 : 1) * (w.t / 2 - n.depth)) : null; };
  function dragTo(d, p) {
    const w = wallOf(d.n), L = w.len, u = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
    const s = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1], step = A.round();
    const want = Math.round((s - d.n.width / 2) / step) * step;
    const offset = fitNiche(w, d.n.width, d.n.height, d.n.sill, want, othersOn(w, d.n.guid), { from: d.n.offset });
    return offset === null ? d.at : { offset, want };
  }

  const ext = {
    tools: ['niche'],
    hint: () => 'niche.hint',
    typed: () => false,
    toolChanged(name) { N.hover = null; if (name === 'niche') { makeRow(); syncRow(); } },
    refresh() {
      if (A.S.tool === 'niche') syncRow();
      const sel = A.root.querySelector('[data-msched-kind]'), opt = sel?.querySelector('option[value="niches"]'), has = (A.S.data?.niches || []).length > 0;   // the schedule's entry shows once there is a niche
      if (sel && has && !opt) sel.append(el('option', { value: 'niches', 'data-niche-sched': '' }, t('niche.sch.title')));
    },
    schedules() {
      const list = A.S.data?.niches || [];
      if (!list.length) return {};
      const levels = A.S.data.levels, U = A.units(), L = (mm) => fmtLen(mm, U);
      const sorted = [...list].sort((a, b) => (levels.findIndex((l) => l.id === a.storey) - levels.findIndex((l) => l.id === b.storey)) || a.wall - b.wall || a.offset - b.offset);
      R.sched = sorted;
      // 0.13 MU.3: a niche's sizes in its own units, its wall's length in the wall's
      const rows = sorted.map((n) => { const F = unitFmt(n.ownUnits, U, L), w = wallOf(n); return [t('niche.name'), F(n.width), F(n.height), F(n.depth), F(n.sill), (w?.typeName || t('model.wall')) + ' ' + unitFmt(w?.ownUnits, U, L)(w?.len || 0), levels.find((l) => l.id === n.storey)?.name || '', t('niche.side.' + n.face)]; });
      return { niches: { title: t('niche.sch.title'), head: [t('niche.sch.kind'), t('niche.width'), t('niche.height'), t('niche.depth'), t('niche.sill'), t('niche.sch.wall'), t('model.level'), t('niche.side')], rows, total: [t('model.sch.count', { n: rows.length }), '', '', '', '', '', '', ''], note: t('niche.sch.note') } };
    },
    scheduleKeys(kind, i) { return kind === 'niches' && R.sched?.[i] ? [A.kb() + R.sched[i].id] : []; },
    move(p) { if (A.S.tool === 'niche' && A.pv()) N.hover = hover(p); },
    click(p) { if (A.S.tool === 'niche') place(hover(p)); },
    escape() { N.hover = null; N.drag = null; return false; },
    scene(scene) {
      if (A.S.kind === 'rcp') return;
      for (const n of nichesHere()) {
        const w = wallOf(n);
        if (!w || (N.drag && N.drag.n.guid === n.guid)) continue;
        scene.symbols.push({ key: A.kb() + n.id, guid: n.guid, ...nicheSymbol({ ...n, cutZ: scene.cutZ }, w) });
      }
    },
    ownKeys(set, k) { for (const n of nichesHere()) set.add(k + n.id); },
    classes: /^IfcOpeningElement$/,
    pick(key) { const n = nicheOf(key); return n ? { kind: 'niche', guid: n.guid, label: t('niche.name'), n } : null; },
    overlay(o) {
      if (A.S.tool === 'niche' && N.hover) {
        const h = N.hover;
        if (h.none) o.hud = { p: h.p, text: t('niche.nowall') };
        else if (h.error) o.hud = { p: h.p, text: t(h.error) };
        else if (h.wall) {
          const w = h.wall, sgn = h.face === 'right' ? -1 : 1;
          const sym = nicheSymbol({ offset: h.offset, width: N.width, height: N.height, sill: N.sill, depth: h.depth, face: h.face, cutZ: NaN }, w);
          (o.symbols ||= []).push({ ...sym, dashed: [] , lines: sym.dashed });
          o.hud = { p: P(w, h.offset + N.width / 2, sgn * w.t / 2), text: h.ok ? t('niche.hud', { w: fmtLen(N.width, A.units()), h: fmtLen(N.height, A.units()), d: fmtLen(h.depth, A.units()) }) + (h.held ? '\n' + t('niche.held', { depth: fmtLen(h.depth, A.units()), back: fmtLen(NICHE_MIN_BACK, A.units()) }) : '') : t('model.err.nofit') };
        }
      }
      const n = pickedNiche();
      if (!n || !A.pv()) return;
      const g = gripAt(n);
      if (g) (o.grips ||= []).push({ p: g, kind: 'mid' });
      const d = N.drag;
      if (d && d.at && d.n.guid === n.guid) {
        const w = wallOf(n), sym = nicheSymbol({ ...n, offset: d.at.offset, cutZ: NaN }, w);
        (o.symbols ||= []).push({ ...sym, dashed: [], lines: sym.dashed });
        o.hud = { p: P(w, d.at.offset + n.width / 2, (n.face === 'right' ? -1 : 1) * w.t / 2), text: fmtLen(d.at.offset, A.units()) };
      }
    },
    down(p) {
      const n = pickedNiche();
      if (!n || !A.pv()) return false;
      const g = gripAt(n);
      if (!g || Math.hypot(p[0] - g[0], p[1] - g[1]) > A.pv().pxToMm(9)) return false;
      N.drag = { n, from: p, at: null };
      return true;
    },
    drag(p) { if (N.drag) N.drag.at = dragTo(N.drag, p) || N.drag.at; },
    up(p, e, { moved, cancel }) {
      const d = N.drag;
      N.drag = null;
      if (!d || cancel || moved <= 4 || !d.at || Math.abs(d.at.offset - d.n.offset) < 0.5) return;
      A.commit(changeNiche(d.n.guid, { offset: d.at.offset }), { label: t('niche.name'), verb: t('model.verb.moved'), select: [A.kb() + d.n.id] });
    },
    props(list, kit) {
      if (list.length !== 1 || list[0].kind !== 'niche') return null;
      const n = list[0].n, w = wallOf(n), meta = { label: t('niche.name'), verb: t('model.verb.changed'), select: kit.keys };
      const F = kit.len || ((mm) => fmtLen(mm, A.units()));   // 0.13 MU.3: the niche's own units
      const run = (ch) => {
        const r = A.commit(changeNiche(n.guid, ch), meta);
        if (ch.depth !== undefined && w) { try { const c = clampDepth(w.t, ch.depth); if (c.held) say(t('niche.held', { depth: F(c.depth), back: F(NICHE_MIN_BACK) })); } catch (e) { say(t(e.key || 'model.err.nichethin'), true); } }
        return r;
      };
      kit.field(t('niche.width'), kit.lenInput(n.width, 'data-mp-nwidth', (mm) => run({ width: mm }), { min: 50 }));
      kit.field(t('niche.height'), kit.lenInput(n.height, 'data-mp-nheight', (mm) => run({ height: mm }), { min: 50 }));
      kit.field(t('niche.sill'), kit.lenInput(n.sill, 'data-mp-nsill', (mm) => run({ sill: mm }), { allowZero: true }));
      kit.field(t('niche.depth'), kit.lenInput(n.depth, 'data-mp-ndepth', (mm) => run({ depth: mm }), { min: 1 }));
      kit.field(t('niche.offset'), kit.lenInput(n.offset, 'data-mp-noffset', (mm) => run({ offset: mm }), { allowZero: true }));
      kit.field(t('niche.side'), kit.button(t('niche.flip') + ' (' + t('niche.side.' + n.face) + ')', 'data-mp-nflip', () => run({ face: n.face === 'left' ? 'right' : 'left' })));
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub' }, t('niche.rule', { min: F(NICHE_MIN_DEPTH), back: F(NICHE_MIN_BACK) })));
      return { title: t('niche.name') };
    },
    remove(list) { const guids = list.filter((x) => x.kind === 'niche').map((x) => x.guid); return removeOpenings(guids); },
  };
  A = modelUi.extend(ext);
  makeRow();
  if (typeof window !== 'undefined') window.bimcraftNiche = { state: N, api: A };   // for tests
  return { ext, state: N };
}
