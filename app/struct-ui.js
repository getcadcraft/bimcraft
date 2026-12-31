/* SPDX-License-Identifier: Apache-2.0 */
/**
 * struct-ui.js — beams, pad footings, pile caps and piles on the plan (0.12 FX.478 / FX.479, suggestions #1982 and #1983),
 * through model-ui.js `extend()`:
 *   Beam     [data-mtool="beam"]     click two points: a beam between them (snaps to grid crossings, columns and walls);
 *                                    concrete, steel section (family [data-beam-family] + size [data-beam-section]) or timber;
 *                                    top at the level above (+ offset) or a fixed height
 *   Footing  [data-mtool="footing"]  click: a pad footing, a pile cap with its piles, or a single pile there;
 *                                    "Under every column" [data-ft-cols]; Top [data-ft-top] = its top from the level (negative =
 *                                    below); "Columns down to it" [data-ft-lower] takes the columns standing over it down to its top;
 *                                    "Columns onto footings" [data-ft-onto] does that for the footings already there
 * Beams (overhead) and footings (below) are dashed on their level's plan and picked there, in the 3D view and in the model
 * tree; Properties changes them; Delete removes them. Schedules: Columns, Beams, Footings and piles (by type).
 * IFC: model-beams.js, model-footings.js, struct-types.js. Test hook: window.bimcraftStructure = { state, api }.
 */
import { bulgeThrough, BULGE_MAX, wallGeom, arcLength } from './model-arcs.js';
import { beamArcShape, mountBeamGrips } from './beam-grips-ui.js';   // MW.419   // MW.419 (read only, synced by tools/arcs)
import { BEAM_DEFAULTS, readBeams, placeBeams, changeBeam, removeBeams, readBeamCuts, setBeamCuts, blockoutVolume, sectionOf } from './model-beams.js';
import { BLOCKOUT_DEFAULTS, BLOCKOUT_MAX, blockoutBoxes } from './beam-blockouts.js';   // MW.1227
import { FOOTING_DEFAULTS, PILE_COUNTS, PILE_KINDS, capSize, pileLayout, footingPoly, footingAt, readFootings, readPiles, placeFootings, changeFooting, removeFootings, placePiles, changePile, removePiles, columnsOntoFootings, placeStrips, STRIP_DEFAULTS, polyArea } from './model-footings.js';
import { readColumns } from './model-columns.js';
import { hiddenFor } from './design-options.js';   // MW.286
import { memberSpec, sectionFamilies, sectionNames, sectionLabel, sectionRecord, memberProfiles } from './struct-types.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, isMetric, lenWhy } from './model-units.js';
import { objectUnits, lenFor, unitKey } from './object-units.js';   // 0.13 MU.3: units per object
import { el } from './ui-util.js';
import { portalSchedule } from './portalframe-bim.js';   // 0.14 MW.393: the portal frame's columns and beams in the schedules below
import { mountPortal } from './portalframe-ui.js';   // 0.14 MW.393: Structure > Portal frame building
import { mountRack } from './plantsteel-bim-ui.js';   // 0.13 FX.745 P6a: Structure > Pipe rack
import { mountBeamSystem } from './beam-system-ui.js';   // MW.1794: Structure > Beam system

/** The section selects (a family, then its sizes), shared with the Column tool (model-grids-ui.js). */
export function fillFamilies(sel, cur) {
  if (!sel) return;
  if (!sel.options.length) sel.replaceChildren(...sectionFamilies().map((f) => el('option', { value: f.id }, f.id + ' (' + f.source.toUpperCase() + ')')));   // i18n-ignore: section designations
  if (cur) sel.value = cur;
}
export function fillSizes(sel, family, cur) {
  if (!sel) return;
  if (sel.dataset.family !== family) { sel.dataset.family = family; sel.replaceChildren(...sectionNames(family).map((n) => el('option', { value: n }, sectionLabel(n)))); }
  if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
export const familyOf = (name) => sectionRecord(name)?.family || 'W';
export const firstOf = (family) => sectionNames(family)[0] || '';

export function mountStructure(modelUi) {
  const R = {
    beams: [], foots: [], piles: [], cols: [],
    a: null, end: null, hover: null,   // MW.419: `end` = the arc beam's second click (its end) while the third (a point on the arc) is awaited
    beam: { shape: 'line', kind: 'concrete', width: BEAM_DEFAULTS.width, depth: BEAM_DEFAULTS.depth, section: BEAM_DEFAULTS.section, top: 'level', height: BEAM_DEFAULTS.height, topOffset: 0, endRise: 0 },
    ft: { ...FOOTING_DEFAULTS, lower: true },
    st: { ...STRIP_DEFAULTS, chain: false, under: false },   // MW.1183: the Strip footing tool
  };
  const planOf = (f) => (f.kind === 'strip' ? f.outline || footingPoly(f) : footingPoly(f));
  const footArea = (f) => (f.kind === 'strip' ? polyArea(planOf(f)) : f.width * f.length);
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const levelName = (id) => A.S.data?.levels.find((l) => l.id === id)?.name || '';
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const hintNow = () => hint(A.S.tool === 'stripfooting' ? (R.st.under ? 'struct.hint.strip.wall' : R.a ? 'struct.hint.strip2' : 'struct.hint.strip') : A.S.tool === 'footing' ? 'struct.hint.footing' : R.end ? 'struct.hint.beam3' : R.a ? 'struct.hint.beam2' : 'struct.hint.beam');
  const pp = (poly) => poly.map((p, i) => [p[0], p[1], poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]]);
  const ring = (c, r, n = 20) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } return pts; };
  const several = (ops) => (ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: A.mergeJournals(r.journal, r2.journal) } : r2; } return r; };

  /** MW.1227: the beam's blockouts on the plan: a dashed rectangle each, at its place. */
  const blockoutPlan = (b) => {
    const len = b.len || 1, u = [(b.b[0] - b.a[0]) / len, (b.b[1] - b.a[1]) / len], at = (s, o) => [b.a[0] + u[0] * s - u[1] * o, b.a[1] + u[1] * s + u[0] * o];
    return (b.blockouts || []).flatMap((o) => pp([at(o.along - o.length / 2, o.across - o.width / 2), at(o.along + o.length / 2, o.across - o.width / 2), at(o.along + o.length / 2, o.across + o.width / 2), at(o.along - o.length / 2, o.across + o.width / 2)]));
  };
  /** MW.1227: Properties of one beam: its volume, then Blockouts: Add, and each one's place and size with Remove. */
  function blockoutRows(b, kit, W1) {
    let spec = null;
    try { spec = memberSpec(b, W1); } catch (e) { return; }
    const list = b.blockouts || [], removed = blockoutVolume(W1, b);
    kit.rows.push(el('dt', {}, t('struct.beam.volume')), el('dd', { 'data-mp-beamvolume': '' }, isMetric(A.units()) ? ((spec.area * b.netLen - removed) / 1e9).toFixed(3) + ' m³' : vol(spec.area * b.netLen - removed)));
    const run = (next) => A.commit(changeBeam(b.guid, { blockouts: next }), kit.one(t('struct.beam')));
    const why = b.bulge ? 'struct.err.beam.blockout.curved' : b.endRise ? 'struct.err.beam.blockout.sloped' : list.length >= BLOCKOUT_MAX ? 'struct.err.beam.blockout.many' : '';
    const add = kit.button(t('struct.blockout.add'), 'data-mp-blockoutadd', () => run([...list, { ...BLOCKOUT_DEFAULTS, along: Math.round(b.len / 2) }]));
    if (why) { add.disabled = true; add.title = t(why); }
    kit.field(t('struct.blockouts'), add, why ? el('span', { className: 'bc-muted', 'data-mp-blockoutwhy': '' }, ' ' + t(why)) : null);
    let boxes = [];
    try { boxes = blockoutBoxes(b, list, sectionOf(spec)); } catch (e) { boxes = []; }
    list.forEach((o, i) => {
      const put = (ch) => run(list.map((x, j) => (j === i ? { ...x, ...ch } : x))), a = (k) => 'data-mp-blockout' + k;
      const rm = kit.button(t('struct.blockout.remove'), a('remove'), () => run(list.filter((x, j) => j !== i)));
      rm.setAttribute('data-mp-blockoutn', String(i));
      kit.field(t('struct.blockout.n', { n: i + 1 }), rm, !boxes[i] && !why ? el('span', { className: 'bc-muted', 'data-mp-blockoutnothing': '' }, ' ' + t('struct.blockout.nothing')) : null);
      const len = (key, label, opts) => { const inp = kit.lenInput(o[key], a(key), (mm) => put({ [key]: mm }), opts); inp.setAttribute('data-mp-blockoutn', String(i)); kit.field(t(label), inp); };
      len('along', 'struct.blockout.along', { any: true });
      len('length', 'struct.blockout.length', { min: 10 });
      len('width', 'struct.blockout.width', { min: 10 });
      const mode = kit.select([['through', t('struct.blockout.depth.through')], ['typed', t('struct.blockout.depth.typed')]], o.depth > 0 ? 'typed' : 'through', a('mode'), (v) => put({ depth: v === 'typed' ? Math.round(spec.depth / 2) : 0, down: 0 }));
      mode.setAttribute('data-mp-blockoutn', String(i));
      kit.field(t('struct.blockout.depth'), mode);
      if (o.depth > 0) { len('depth', 'struct.blockout.deep', { min: 10 }); len('down', 'struct.blockout.down', { allowZero: true, min: 0 }); }
      len('across', 'struct.blockout.across', { any: true });
    });
  }

  function read() {
    const ed = A.ed();
    if (!ed || ed.mid == null) { R.beams = []; R.foots = []; R.piles = []; R.cols = []; return; }
    try { const w = W(); R.beams = readBeams(w); R.foots = readFootings(w); R.piles = readPiles(w); R.cols = readColumns(w); } catch (e) { R.beams = []; R.foots = []; R.piles = []; R.cols = []; }
  }
  const beamSpec = () => {
    const b = R.beam, above = A.levelAbove(), toLevel = b.top !== 'fixed' && above;
    return { shape: b.kind === 'steel' ? 'steel' : b.kind === 'profile' ? 'profile' : 'rect', profileId: b.kind === 'profile' ? b.profileId : undefined, width: b.width, depth: b.depth, section: b.section, material: b.kind === 'steel' ? 'steel' : b.kind === 'profile' ? 'concrete' : b.kind,
      topLevel: toLevel ? above.guid : '', topOffset: toLevel ? b.topOffset : 0, height: b.height, endRise: b.shape === 'arc' ? 0 : (b.endRise || 0) };   // MW.1083
  };
  /** MW.1083: a small arrow at the middle of a sloped beam, pointing to its higher end (plan lines). */
  const riseArrow = (b) => {
    const len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) || 1, up = b.endRise > 0 ? 1 : -1;
    const d = [(b.b[0] - b.a[0]) / len * up, (b.b[1] - b.a[1]) / len * up], n = [-d[1], d[0]], m = [(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2];
    const L = Math.min(500, len / 4), h = L / 3, tip = [m[0] + d[0] * L / 2, m[1] + d[1] * L / 2], tail = [m[0] - d[0] * L / 2, m[1] - d[1] * L / 2];
    return [[tail[0], tail[1], tip[0], tip[1]], [tip[0], tip[1], tip[0] - d[0] * h + n[0] * h / 2, tip[1] - d[1] * h + n[1] * h / 2], [tip[0], tip[1], tip[0] - d[0] * h - n[0] * h / 2, tip[1] - d[1] * h - n[1] * h / 2]];
  };
  /** The beam's rectangle on the plan. */
  const beamPoly = (a, b, width) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / len * width / 2, (b[0] - a[0]) / len * width / 2];
    return [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]];
  };
  const beamWidth = () => { try { return memberSpec(beamSpec(), A.ed() && A.ed().mid != null ? W() : null).width; } catch (e) { return R.beam.width; } };
  const ftSpec = () => {
    const f = R.ft;
    return { kind: f.kind, width: f.width, length: f.length, thickness: f.thickness, angle: 0, top: f.top, piles: f.kind === 'pilecap' ? f.piles : 0, pileDia: f.pileDia, pileLength: f.pileLength, pileSpacing: f.pileSpacing, pileKind: f.pileKind, lowerColumns: !!f.lower };
  };
  function placeAt(points) {
    if (!points.length) return;
    if (R.ft.kind === 'pile') {
      A.commit(placePiles({ storey: levelGuid(), points, diameter: R.ft.pileDia, length: R.ft.pileLength, top: R.ft.top, kind: R.ft.pileKind }), { label: points.length > 1 ? t('struct.pile.n', { n: points.length }) : t('struct.pile'), verb: t('model.verb.placed') });
      return;
    }
    const one = t(R.ft.kind === 'pilecap' ? 'struct.ft.pilecap' : 'struct.ft.pad');
    A.commit(placeFootings({ storey: levelGuid(), points, ...ftSpec() }), { label: points.length > 1 ? t('struct.ft.n', { n: points.length }) : one, verb: t('model.verb.placed') });
  }
  function underColumns() {
    const cols = R.cols.filter((c) => c.storey === A.S.level);
    if (!cols.length) { A.host.status(t('struct.ft.nocols'), true); return; }
    const here = R.foots.filter((f) => f.storey === A.S.level), lone = R.piles.filter((p) => p.storey === A.S.level && !p.cap);
    const pts = cols.filter((c) => !footingAt(here, c.at) && !lone.some((p) => Math.hypot(p.at[0] - c.at[0], p.at[1] - c.at[1]) < 1)).map((c) => c.at);
    if (!pts.length) { A.host.status(t('struct.ft.allthere'), true); return; }
    placeAt(pts);
  }

  // ---- the option rows (ui.inc [data-mopts="beam"], [data-mopts="footing"]) ----
  function bindRows() {
    const root = A.root, q = (s) => root.querySelector(s);
    const kind = q('[data-beam-kind]');
    if (kind && !kind.dataset.bound) {
      kind.dataset.bound = '1';
      kind.addEventListener('change', () => { R.beam.kind = kind.value; bindRows(); A.drawOverlay(); });
      q('[data-beam-shape]')?.addEventListener('change', (e) => { R.beam.shape = e.target.value === 'arc' ? 'arc' : 'line'; R.a = null; R.end = null; hintNow(); bindRows(); A.drawOverlay(); });
      const len = (sel, obj, key, min, any = false) => { const i = q(sel); i?.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm) && (any || mm >= min)) obj[key] = mm; else A.host.status(lenWhy(t), true); i.value = L(obj[key]); if (obj === R.ft && (key === 'pileDia' || key === 'pileSpacing')) capAuto(); bindRows(); A.drawOverlay(); }); i?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }); };
      len('[data-beam-width]', R.beam, 'width', 10); len('[data-beam-depth]', R.beam, 'depth', 10); len('[data-beam-height]', R.beam, 'height', 0, true); len('[data-beam-offset]', R.beam, 'topOffset', 0, true); len('[data-beam-rise]', R.beam, 'endRise', 0, true);
      q('[data-beam-family]')?.addEventListener('change', (e) => { R.beam.section = firstOf(e.target.value); bindRows(); A.drawOverlay(); });
      q('[data-beam-section]')?.addEventListener('change', (e) => { R.beam.section = e.target.value; A.drawOverlay(); });
      q('[data-beam-top]')?.addEventListener('change', (e) => { R.beam.top = e.target.value; bindRows(); });
      q('[data-beam-profile]')?.addEventListener('change', (e) => { R.beam.profileId = e.target.value; A.drawOverlay(); });   // MW.624
      // footings
      q('[data-ft-kind]')?.addEventListener('change', (e) => { R.ft.kind = e.target.value; if (R.ft.kind === 'pilecap') capAuto(); bindRows(); A.drawOverlay(); });
      len('[data-ft-width]', R.ft, 'width', 100); len('[data-ft-length]', R.ft, 'length', 100); len('[data-ft-thick]', R.ft, 'thickness', 50); len('[data-ft-top]', R.ft, 'top', 0, true);
      len('[data-ft-piledia]', R.ft, 'pileDia', 50); len('[data-ft-pilelen]', R.ft, 'pileLength', 300); len('[data-ft-pilespace]', R.ft, 'pileSpacing', 100);
      q('[data-ft-piles]')?.addEventListener('change', (e) => { R.ft.piles = Number(e.target.value) || 0; capAuto(); bindRows(); A.drawOverlay(); });
      q('[data-ft-pilekind]')?.addEventListener('change', (e) => { R.ft.pileKind = e.target.value; });
      q('[data-ft-lower]')?.addEventListener('change', (e) => { R.ft.lower = e.target.checked; });
      q('[data-ft-cols]')?.addEventListener('click', () => underColumns());
      q('[data-ft-onto]')?.addEventListener('click', () => A.commit(columnsOntoFootings(levelGuid()), { label: t('model.col'), verb: t('model.verb.changed') }));
      // MW.1183: strip footings
      len('[data-st-width]', R.st, 'width', 100); len('[data-st-thick]', R.st, 'thickness', 50); len('[data-st-top]', R.st, 'top', 0, true);
      q('[data-st-chain]')?.addEventListener('change', (e) => { R.st.chain = e.target.checked; });
      q('[data-st-under]')?.addEventListener('change', (e) => { R.st.under = e.target.checked; R.a = null; hintNow(); A.drawOverlay(); });
    }
    const set = (sel, v) => { const i = q(sel); if (i && document.activeElement !== i) i.value = v; };
    const show = (sel, on) => { const i = q(sel); const lab = i?.closest('label') || i; if (lab) lab.hidden = !on; };
    // beam
    const b = R.beam, steel = b.kind === 'steel', drawn = b.kind === 'profile';
    if (kind) kind.value = b.kind;
    // MW.624: a profile drawn in the Profile view as the beam's section
    const pf = q('[data-beam-profile]');
    if (pf) {
      let list = []; try { list = A.ed() && A.ed().mid != null ? memberProfiles(W()) : []; } catch (e) { list = []; }
      if (!b.profileId || !list.some((p) => p.id === b.profileId)) b.profileId = list[0]?.id || '';
      if (pf.dataset.n !== list.map((p) => p.id + p.name).join('|')) { pf.dataset.n = list.map((p) => p.id + p.name).join('|'); pf.replaceChildren(...list.map((p) => el('option', { value: p.id }, p.name))); }
      pf.value = b.profileId; const lab = pf.closest('label'); if (lab) lab.hidden = !drawn;
    }
    const bsh = q('[data-beam-shape]'); if (bsh) bsh.value = b.shape;
    fillFamilies(q('[data-beam-family]'), familyOf(b.section)); fillSizes(q('[data-beam-section]'), familyOf(b.section), sectionRecord(b.section)?.name);
    set('[data-beam-width]', L(b.width)); set('[data-beam-depth]', L(b.depth)); set('[data-beam-height]', L(b.height)); set('[data-beam-offset]', L(b.topOffset)); set('[data-beam-rise]', L(b.endRise || 0)); show('[data-beam-rise]', b.shape !== 'arc');
    show('[data-beam-width]', !steel && !drawn); show('[data-beam-depth]', !steel && !drawn); show('[data-beam-family]', steel); show('[data-beam-section]', steel);
    const bt = q('[data-beam-top]'); if (bt) bt.value = b.top;
    show('[data-beam-height]', b.top === 'fixed'); show('[data-beam-offset]', b.top !== 'fixed');
    // footing
    const f = R.ft, pile = f.kind === 'pile', cap = f.kind === 'pilecap';
    const fk = q('[data-ft-kind]'); if (fk) fk.value = f.kind;
    const pn = q('[data-ft-piles]');
    if (pn && !pn.options.length) pn.replaceChildren(...PILE_COUNTS.filter((n) => n > 0).map((n) => el('option', { value: String(n) }, String(n))));
    if (pn) pn.value = String(f.piles || 4);
    const pk = q('[data-ft-pilekind]'); if (pk) pk.value = f.pileKind;
    const lw = q('[data-ft-lower]'); if (lw) lw.checked = !!f.lower;
    set('[data-ft-width]', L(f.width)); set('[data-ft-length]', L(f.length)); set('[data-ft-thick]', L(f.thickness)); set('[data-ft-top]', L(f.top));
    set('[data-ft-piledia]', L(f.pileDia)); set('[data-ft-pilelen]', L(f.pileLength)); set('[data-ft-pilespace]', L(f.pileSpacing));
    show('[data-ft-width]', !pile); show('[data-ft-length]', !pile); show('[data-ft-thick]', !pile);
    show('[data-ft-piles]', cap); show('[data-ft-pilespace]', cap); show('[data-ft-piledia]', cap || pile); show('[data-ft-pilelen]', cap || pile); show('[data-ft-pilekind]', cap || pile);
    show('[data-ft-lower]', true);
    set('[data-st-width]', L(R.st.width)); set('[data-st-thick]', L(R.st.thickness)); set('[data-st-top]', L(R.st.top));
    const sc = q('[data-st-chain]'); if (sc) sc.checked = R.st.chain;
    const su = q('[data-st-under]'); if (su) su.checked = R.st.under;
  }
  // ---- MW.1183: strip footings ----
  function placeStrip(a, b) {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < R.st.width) { A.host.status(t('struct.err.strip.short'), true); return false; }
    A.commit(placeStrips({ storey: levelGuid(), segs: [{ a, b }], width: R.st.width, thickness: R.st.thickness, top: R.st.top }), { label: t('struct.ft.strip'), verb: t('model.verb.drew') });
    return true;
  }
  /** The straight wall under p (its thickness + 8 px). */
  function wallUnder(p) {
    let best = null;
    for (const w of A.wallsHere()) {
      if (w.bulge) continue;
      const u = [(w.b[0] - w.a[0]) / w.len, (w.b[1] - w.a[1]) / w.len], s = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1], d = Math.abs((p[0] - w.a[0]) * -u[1] + (p[1] - w.a[1]) * u[0]);
      const off = Math.max(0, d - w.t / 2);
      if (s >= 0 && s <= w.len && off <= A.pv().pxToMm(8) && (!best || off < best.off)) best = { off, w };
    }
    return best?.w || null;
  }
  function stripClick(p, e) {
    if (R.st.under) {
      const w = wallUnder(p);
      if (!w) { A.host.status(t('struct.strip.nowall'), true); return; }
      if (placeStrip([w.a[0], w.a[1]], [w.b[0], w.b[1]])) A.host.status(t('struct.strip.under.done'));
      return;
    }
    if (!R.a) { R.a = A.snapAt(p, e).p; hintNow(); return; }
    const a = R.a, b = A.snapFrom(p, e, a).p;
    if (!placeStrip(a, b)) return;   // the first point stays for another try
    R.a = R.st.chain ? b : null; hintNow();
  }

  /** A pile cap's size follows its piles (150 mm of concrete round them). */
  function capAuto() { if (R.ft.kind !== 'pilecap') return; const s = capSize(R.ft.piles || 4, R.ft.pileSpacing, R.ft.pileDia); R.ft.width = s.width; R.ft.length = s.length; if (R.ft.thickness < 600) R.ft.thickness = 900; }

  // ---- schedules: by type ----
  const vol = (mm3) => (isMetric(A.units()) ? (mm3 / 1e9).toFixed(2) + ' m³' : (mm3 / 304.8 ** 3).toFixed(1) + ' ft³');
  const mass = (kg) => (kg > 0 ? (isMetric(A.units()) ? Math.round(kg) + ' kg' : Math.round(kg / 0.45359237) + ' lb') : '');
  const matWord = (m) => t('struct.mat.' + m);
  function byType(list, nameOf, more, split = () => '') {   // split (MU.3): what else keeps two elements on different rows
    const g = new Map();
    for (const x of list) { const name = nameOf(x), k = name + split(x); if (!g.has(k)) g.set(k, { name, n: 0, len: 0, vol: 0, kg: 0, ids: [], first: x, all: [] }); const r = g.get(k); r.n++; r.ids.push(x.id); r.all.push(x); more(r, x); }
    return [...g.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  function structSchedules() {
    const k = A.kb(), wr = W(), safe = (x) => { try { return memberSpec(x, wr); } catch (e) { return null; } };
    let gone = new Set();
    try { gone = hiddenFor(wr, {}, {}); } catch (e) { gone = new Set(); }   // MW.286: the members of an option that is not primary are not counted
    const kept = (list) => (gone.size ? list.filter((x) => !gone.has(x.guid)) : list);
    // 0.13 MU.3: a member's lengths are written in its own units; members in different units are on different rows
    let own = null;
    try { own = objectUnits(wr); } catch (e) { console.error(e); }
    const F = lenFor(own, A.units(), L), split = (x) => { const u = unitKey(own, A.units(), x.id); return u ? '|' + u : ''; };
    const members = (list, lenOf, ready = []) => {   // ready: rows that carry their section already (portal frame pieces)
      const rows = byType([...list.map((x) => ({ x, s: safe(x) })).filter((q) => q.s).map(({ x, s }) => ({ ...x, _s: s })), ...ready], (x) => x.typeName || x._s.name, (r, x) => { const l = lenOf(x), v = x._s.area * l - (x.blockouts?.length ? blockoutVolume(wr, x) : 0); r.len += l; r.vol += v; r.kg += x._s.mass * (x._s.area > 0 ? v / x._s.area : l) / 1000; }, split);   // MW.1227: less what blockouts take out
      return {
        head: [t('struct.sch.type'), t('struct.sch.material'), t('model.sch.count.h'), t('struct.sch.length'), t('struct.sch.volume'), t('struct.sch.weight')],
        rows: rows.map((r) => [r.name, matWord(r.first._s.material), String(r.n), F(r.ids)(r.len), vol(r.vol), mass(r.kg)]),
        nums: rows.map((r) => [r.n, r.len, r.vol, r.kg]),
        total: [t('model.sch.total'), '', String(rows.reduce((s, r) => s + r.n, 0)), F(rows.flatMap((r) => r.ids))(rows.reduce((s, r) => s + r.len, 0)), vol(rows.reduce((s, r) => s + r.vol, 0)), mass(rows.reduce((s, r) => s + r.kg, 0))],
        ids: rows.map((r) => r.ids), keys: rows.map((r) => r.ids.map((id) => k + id)),
      };
    };
    const oneOf = (r, f) => (r.all.every((x) => Math.abs(f(x) - f(r.first)) < 0.5) ? F(r.ids)(f(r.first)) : t('model.prop.mixed'));   // a type's rows that differ say so
    const fr = [
      ...byType(kept(R.foots), (f) => f.typeName || t('struct.ft.' + f.kind), (r, f) => { r.vol += footArea(f) * f.thickness; r.len += f.kind === 'strip' ? f.length : 0; }, split).map((r) => ({ ...r, kind: t('struct.ft.' + r.first.kind), size: r.first.kind === 'strip' ? F(r.ids)(r.first.width) + ' × ' + F(r.ids)(r.first.thickness) + ', ' + t('struct.strip.total', { len: F(r.ids)(r.len) }) : F(r.ids)(r.first.width) + ' × ' + F(r.ids)(r.first.length) + ' × ' + F(r.ids)(r.first.thickness), top: oneOf(r, (f) => f.top) })),
      ...byType(kept(R.piles), (p) => p.typeName || t('struct.pile'), (r, p) => { r.vol += Math.PI * (p.diameter / 2) ** 2 * p.length; }, split).map((r) => ({ ...r, kind: t('struct.pile'), size: '⌀ ' + F(r.ids)(r.first.diameter) + (r.all.every((p) => Math.abs(p.length - r.first.length) < 0.5) ? ' × ' + F(r.ids)(r.first.length) : ''), top: oneOf(r, (p) => p.top) })),
    ];
    const footings = {
      head: [t('struct.sch.type'), t('struct.sch.kind'), t('struct.sch.size'), t('struct.ft.top'), t('model.sch.count.h'), t('struct.sch.volume')],
      rows: fr.map((r) => [r.name, r.kind, r.size, r.top, String(r.n), vol(r.vol)]), nums: fr.map((r) => [r.n, r.vol]),
      total: [t('model.sch.total'), '', '', '', String(fr.reduce((s, r) => s + r.n, 0)), vol(fr.reduce((s, r) => s + r.vol, 0))],
      ids: fr.map((r) => r.ids), keys: fr.map((r) => r.ids.map((id) => k + id)),
    };
    let pf = { columns: [], beams: [] };
    try { pf = portalSchedule(wr); } catch (e) { console.error(e); }
    return { columns: members(kept(R.cols), (c) => c.h - (c.baseOffset || 0), pf.columns), beams: members(kept(R.beams), (b) => b.netLen, pf.beams), footings };   // MW.271: the length left between the columns
  }

  A = modelUi.extend({
    tools: ['beam', 'footing', 'stripfooting'],
    hint: (name) => (name === 'footing' ? 'struct.hint.footing' : name === 'stripfooting' ? (R.st.under ? 'struct.hint.strip.wall' : 'struct.hint.strip') : 'struct.hint.beam'),
    typed: () => false,
    classes: /^Ifc(Beam|Footing|Pile)$/,
    // 0.12.2 FX.718: column centres (and corners) are in every tool's snap list now (snap-feats-ui.js); no beam / footing-only list any more
    move(p, e) { R.hover = ((A.S.tool === 'beam' || A.S.tool === 'stripfooting') && R.a && !R.end ? A.snapFrom(p, e, R.a) : A.snapAt(p, e)).p; if (A.S.tool === 'stripfooting' && R.st.under) R.hover = p; },
    click(p, e) {
      if (A.S.tool === 'stripfooting') { stripClick(p, e); return; }
      if (A.S.tool === 'footing') { placeAt([A.snapAt(p, e).p]); return; }
      if (!R.a) { R.a = A.snapAt(p, e).p; hintNow(); return; }
      if (R.beam.shape === 'arc') {   // MW.419: start, end, then a point the beam passes through
        if (!R.end) {
          const b = A.snapFrom(p, e, R.a).p;
          if (Math.hypot(b[0] - R.a[0], b[1] - R.a[1]) < 100) { A.host.status(t('struct.err.beam.short'), true); return; }
          R.end = b; hintNow(); A.drawOverlay(); return;
        }
        const a = R.a, b = R.end, m = A.snapAt(p, e).p, bulge = bulgeThrough(a, m, b);
        if (!Number.isFinite(bulge) || Math.abs(bulge) < 1e-4 || Math.abs(bulge) > BULGE_MAX) { A.host.status(t(Math.abs(bulge) < 1e-4 ? 'struct.err.beam.flat' : 'struct.err.beam.arc'), true); return; }
        R.a = null; R.end = null; hintNow();
        A.commit(placeBeams({ storey: levelGuid(), segs: [{ a, b, bulge }], ...beamSpec() }), { label: t('struct.beam'), verb: t('model.verb.drew') });
        return;
      }
      const a = R.a, b = A.snapFrom(p, e, a).p;
      R.a = null; hintNow();
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 100) { A.host.status(t('struct.err.beam.short'), true); return; }
      A.commit(placeBeams({ storey: levelGuid(), segs: [{ a, b }], ...beamSpec() }), { label: t('struct.beam'), verb: t('model.verb.drew') });
    },
    escape() { if ((A.S.tool !== 'beam' && A.S.tool !== 'stripfooting') || !R.a) return false; R.a = null; R.end = null; hintNow(); A.drawOverlay(); return true; },
    toolChanged() { R.a = null; R.end = null; R.hover = null; bindRows(); if (A.S.on) A.buildScene(); },
    refresh() { read(); bindRows(); },
    scene(scene) {
      const k = A.kb();
      for (const b of R.beams) {
        if (b.storey !== A.S.level) continue;
        // MW.271: one outline per stretch left between column faces
        const at = (s) => [b.a[0] + (b.b[0] - b.a[0]) * s / (b.len || 1), b.a[1] + (b.b[1] - b.a[1]) * s / (b.len || 1)];
        if (b.bulge) {   // MW.419: a curved beam: the arc's outline, not cut at columns
          const sh = beamArcShape(b.a, b.b, b.bulge, b.width);
          scene.symbols.push({ key: k + b.id, dashed: pp(sh.poly), thin: sh.centre, poly: sh.poly, roof: A.S.tool !== 'beam' });
          continue;
        }
        for (const [from, l] of b.pieces) {
          const p = at(from), q = at(from + l), poly = beamPoly(p, q, b.width);
          scene.symbols.push({ key: k + b.id, dashed: [...pp(poly), ...(from === b.pieces[0][0] ? blockoutPlan(b) : [])], thin: [[p[0], p[1], q[0], q[1]], ...(b.endRise ? riseArrow(b) : [])], poly, roof: A.S.tool !== 'beam' });   // MW.1227: with its blockouts
        }
      }
      if (A.S.kind === 'rcp') return;
      for (const f of R.foots) { if (f.storey !== A.S.level) continue; const poly = planOf(f); scene.symbols.push({ key: k + f.id, dashed: pp(poly), poly, roof: A.S.tool !== 'footing' && A.S.tool !== 'stripfooting' }); }
      for (const p of R.piles) { if (p.storey !== A.S.level) continue; const poly = ring(p.at, p.diameter / 2); scene.symbols.push({ key: k + p.id, dashed: pp(poly), poly, roof: A.S.tool !== 'footing' }); }
    },
    overlay(o) {
      if (A.S.tool === 'beam') {
        if (R.hover) o.snap = A.snapAt(R.hover, null);
        if (R.a && R.end && R.hover) {   // MW.419: the arc through the pointer
          const bulge = bulgeThrough(R.a, R.hover, R.end), ok = Number.isFinite(bulge) && Math.abs(bulge) >= 1e-4 && Math.abs(bulge) <= BULGE_MAX;
          o.points.push(R.a, R.end);
          if (ok) {
            o.walls.push(beamArcShape(R.a, R.end, bulge, beamWidth()).poly);
            const g = wallGeom({ a: R.a, b: R.end, bulge });
            o.hud = { p: R.hover, text: L(arcLength(R.a, R.end, bulge)) + (g.arc ? '  R ' + L(g.arc.R) : '') };
          } else o.walls.push(beamPoly(R.a, R.end, beamWidth()));
        } else if (R.a && R.hover && Math.hypot(R.hover[0] - R.a[0], R.hover[1] - R.a[1]) > 1) {
          o.walls.push(beamPoly(R.a, R.hover, beamWidth()));
          o.points.push(R.a);
          o.hud = { p: R.hover, text: L(Math.hypot(R.hover[0] - R.a[0], R.hover[1] - R.a[1])) };
        }
      } else if (A.S.tool === 'stripfooting' && R.hover) {
        const w = R.st.under ? wallUnder(R.hover) : null;
        if (w) o.walls.push(beamPoly(w.a, w.b, R.st.width));
        else if (!R.st.under) {
          o.snap = A.snapAt(R.hover, null);
          if (R.a && Math.hypot(R.hover[0] - R.a[0], R.hover[1] - R.a[1]) > 1) {
            o.walls.push(beamPoly(R.a, R.hover, R.st.width));
            o.points.push(R.a);
            o.hud = { p: R.hover, text: L(Math.hypot(R.hover[0] - R.a[0], R.hover[1] - R.a[1])) };
          }
        }
      } else if (A.S.tool === 'footing' && R.hover) {
        const f = R.ft, p = R.hover;
        if (f.kind === 'pile') o.walls.push(ring(p, f.pileDia / 2));
        else {
          o.walls.push(footingPoly({ at: p, width: f.width, length: f.length, angle: 0 }));
          if (f.kind === 'pilecap') for (const q of pileLayout(f.piles, f.pileSpacing)) o.dashed.push(...pp(ring([p[0] + q[0], p[1] + q[1]], f.pileDia / 2, 12)));
        }
        o.snap = A.snapAt(p, null);
        o.hud = { p, text: t('struct.ft.hud', { top: L(f.top) }) };
      }
    },
    /** MW.45 Create similar: the picked beam as the reader gives it, and the Beam tool taking a beam's settings. */
    similarSource(it) { const b = it?.kind === 'beam' ? R.beams.find((x) => x.guid === it.guid) : null; return b ? { ...b, kind: 'beam' } : null; },
    applySimilar(s) { Object.assign(R.beam, s); bindRows(); A.drawOverlay(); },
    pick(key) {
      const k = A.kb();
      const b = R.beams.find((x) => k + x.id === key);
      if (b?.systemPart) return null;   // MW.1794: picks its beam system (beam-system-ui.js)
      if (b) return { kind: 'beam', guid: b.guid, label: t('struct.beam') };
      const f = R.foots.find((x) => k + x.id === key);
      if (f) return { kind: 'footing', guid: f.guid, label: t('struct.ft.' + f.kind) };
      const p = R.piles.find((x) => k + x.id === key);
      if (p) return { kind: 'pile', guid: p.guid, label: t('struct.pile') };
      return null;
    },
    props(items, kit) {
      const F = kit.len || L;   // 0.13 MU.3: the picked members' own units
      const kind = items[0]?.kind;
      if (!items.every((x) => x.kind === kind)) return null;
      const one = items.length === 1;
      const mixed = (list, f) => (list.every((x) => Math.abs(f(x) - f(list[0])) < 0.5) ? f(list[0]) : NaN);
      const same = (list, f) => list.every((x) => f(x) === f(list[0]));
      const opts = (list, ok) => (ok ? list : [['', t('model.prop.mixed')], ...list]);
      if (kind === 'beam') {
        const bs = items.map((x) => R.beams.find((b) => b.guid === x.guid)).filter(Boolean);
        if (!bs.length) return null;
        const b0 = bs[0], title = one ? t('struct.beam') : t('model.elements', { n: bs.length });
        const run = (chOf) => A.commit(several(bs.map((b) => changeBeam(b.guid, typeof chOf === 'function' ? chOf(b) : chOf))), kit.one(t('struct.beam')));
        const kOf = (b) => (b.shape === 'steel' ? 'steel' : b.material === 'timber' ? 'timber' : 'concrete'), sameK = same(bs, kOf), k0 = kOf(b0);
        const kinds = [['concrete', t('struct.beam.concrete')], ['steel', t('struct.beam.steel')], ['timber', t('struct.beam.timber')]];
        kit.field(t('struct.beam.kind'), kit.select(opts(kinds, sameK), sameK ? k0 : '', 'data-mp-beamkind', (v) => { if (v) run(v === 'steel' ? { shape: 'steel', section: sectionRecord(b0.section)?.name || BEAM_DEFAULTS.section, material: 'steel' } : (b) => ({ shape: 'rect', material: v, width: b.shape === 'steel' ? BEAM_DEFAULTS.width : b.width, depth: b.shape === 'steel' ? BEAM_DEFAULTS.depth : b.depth })); }));
        if (sameK && k0 === 'steel') {
          const fam = familyOf(b0.section), sameS = same(bs, (b) => b.section);
          const famSel = kit.select(sectionFamilies().map((f) => [f.id, f.id + ' (' + f.source.toUpperCase() + ')']), fam, 'data-mp-beamfamily', (v) => run({ section: firstOf(v) }));
          kit.field(t('struct.section.family'), famSel);
          kit.field(t('struct.section'), kit.select(opts(sectionNames(fam).map((n) => [n, sectionLabel(n)]), sameS), sameS ? sectionRecord(b0.section)?.name : '', 'data-mp-beamsection', (v) => { if (v) run({ section: v }); }));
        } else if (sameK) {
          kit.field(t('model.col.width'), kit.lenInput(mixed(bs, (b) => b.width), 'data-mp-beamwidth', (mm) => run({ width: mm }), { min: 10 }));
          kit.field(t('model.col.depth'), kit.lenInput(mixed(bs, (b) => b.depth), 'data-mp-beamdepth', (mm) => run({ depth: mm }), { min: 10 }));
        }
        if (one && b0.bulge) {   // MW.419: a curved beam: the radius, typed (the bulge keeps its side)
          const g = wallGeom({ a: b0.a, b: b0.b, bulge: b0.bulge });
          kit.field(t('struct.beam.radius'), kit.lenInput(g.arc?.R ?? 0, 'data-mp-beamradius', (mm) => {
            if (!(mm >= b0.chord / 2)) { A.host.status(t('struct.err.beam.radius'), true); return; }
            run({ bulge: Math.sign(b0.bulge) * Math.tan(Math.asin(Math.min(1, b0.chord / (2 * mm))) / 2) });
          }, { min: 10 }));
        }
        if (!bs.some((b) => b.bulge)) {   // MW.1083: one end higher than the other (not on a curved beam)
          kit.field(t('struct.beam.rise'), kit.lenInput(mixed(bs, (b) => b.endRise || 0), 'data-mp-beamrise', (mm) => run({ endRise: mm }), { any: true }));
          if (one && b0.endRise) {
            const deg = Math.atan2(Math.abs(b0.endRise), b0.len) * 180 / Math.PI, n = b0.len / Math.abs(b0.endRise);
            kit.rows.push(el('dt', {}, t('struct.beam.slope')), el('dd', { 'data-mp-beamslope': '' }, t('struct.beam.slope.value', { deg: (Math.round(deg * 10) / 10).toFixed(1), n: (Math.round(n * 10) / 10).toString() })));
          }
        }
        const sameTop = same(bs, (b) => !!b.topLevel);
        const aboveOf = (b) => { const i = A.S.data.levels.findIndex((l) => l.id === b.storey); return A.S.data.levels[i + 1] || null; };
        kit.field(t('struct.beam.top'), kit.select(opts([['level', t('model.col.top.level')], ['fixed', t('struct.beam.top.fixed')]], sameTop), sameTop ? (b0.topLevel ? 'level' : 'fixed') : '', 'data-mp-beamtop',
          (v) => { if (v) run((b) => (v === 'level' && aboveOf(b) ? { topLevel: aboveOf(b).guid, topOffset: 0 } : { topLevel: '', topOffset: 0, height: b.top })); }));
        if (sameTop && b0.topLevel) kit.field(t('struct.beam.offset'), kit.lenInput(mixed(bs, (b) => b.topOffset), 'data-mp-beamoffset', (mm) => run({ topOffset: mm }), { any: true }));
        else if (sameTop) kit.field(t('struct.beam.height'), kit.lenInput(mixed(bs, (b) => b.top), 'data-mp-beamheight', (mm) => run({ height: mm, topOffset: 0 }), { any: true }));
        // MW.271: beams cut back at columns: the building's switch and gap, and each end's own answer
        const cuts = readBeamCuts(W());
        const onoff = kit.select([['on', t('struct.cuts.on')], ['off', t('struct.cuts.off')]], cuts.cut ? 'on' : 'off', 'data-mp-beamcuts', (v) => A.commit(setBeamCuts({ cut: v === 'on' }), kit.one(t('struct.cuts'))));
        kit.field(t('struct.cuts'), onoff);
        if (cuts.cut) kit.field(t('struct.cuts.gap'), kit.lenInput(cuts.gap, 'data-mp-beamcutgap', (mm) => A.commit(setBeamCuts({ gap: mm }), kit.one(t('struct.cuts'))), { min: 0 }));
        kit.rows.push(el('dt', {}), el('dd', { className: 'bc-muted', 'data-mp-beamcutnote': '' }, t('struct.cuts.note')));
        for (const [key, label] of [['cutA', 'struct.cuts.start'], ['cutB', 'struct.cuts.end']]) {
          const sameC = same(bs, (b) => b[key]);
          kit.field(t(label), kit.select(opts([['auto', t('struct.cuts.auto')], ['on', t('struct.cuts.cut')], ['off', t('struct.cuts.keep')]], sameC), sameC ? b0[key] || 'auto' : '', 'data-mp-beam' + key.toLowerCase(),
            (v) => { if (v) run({ [key]: v === 'auto' ? '' : v }); }));
        }
        if (one && Math.abs(b0.netLen - b0.len) > 0.5) kit.rows.push(el('dt', {}, t('struct.cuts.centers')), el('dd', { 'data-mp-beamcenters': '' }, F(b0.len)));
        if (one) { kit.rows.push(el('dt', {}, t('model.prop.length')), el('dd', { 'data-mp-beamlen': '' }, F(b0.netLen))); kit.rows.push(el('dt', {}, t('struct.sch.type')), el('dd', { 'data-mp-beamtype': '' }, b0.typeName)); blockoutRows(b0, kit, W()); }
        return { title };
      }
      if (kind === 'footing') {
        const fs = items.map((x) => R.foots.find((f) => f.guid === x.guid)).filter(Boolean);
        if (!fs.length) return null;
        const f0 = fs[0], word = t('struct.ft.' + f0.kind);
        const run = (chOf) => A.commit(several(fs.map((f) => changeFooting(f.guid, typeof chOf === 'function' ? chOf(f) : chOf))), kit.one(word));
        if (fs.some((f) => f.kind === 'strip')) {   // MW.1183: width, thickness and top; a strip has no kind, piles or turn of its own
          kit.field(t('model.col.width'), kit.lenInput(mixed(fs, (f) => f.width), 'data-mp-ftwidth', (mm) => run({ width: mm }), { min: 100 }));
          kit.field(t('model.prop.thickness'), kit.lenInput(mixed(fs, (f) => f.thickness), 'data-mp-ftthick', (mm) => run({ thickness: mm }), { min: 50 }));
          kit.field(t('struct.ft.top'), kit.lenInput(mixed(fs, (f) => f.top), 'data-mp-fttop', (mm) => run({ top: mm }), { any: true }));
          const strips = fs.filter((f) => f.kind === 'strip');
          if (strips.length === fs.length) {
            kit.rows.push(el('dt', {}, t('model.prop.length')), el('dd', { 'data-mp-ftlen': '' }, L(strips.reduce((s, f) => s + f.length, 0))));
            kit.rows.push(el('dt', {}, t('struct.beam.volume')), el('dd', { 'data-mp-ftvolume': '' }, vol(strips.reduce((s, f) => s + footArea(f) * f.thickness, 0))));
          }
          if (one) kit.rows.push(el('dt', {}, t('struct.sch.type')), el('dd', { 'data-mp-fttype': '' }, f0.typeName));
          return { title: one ? word : t('model.elements', { n: fs.length }) };
        }
        const sameK = same(fs, (f) => f.kind);
        kit.field(t('struct.ft.kind'), kit.select(opts([['pad', t('struct.ft.pad')], ['pilecap', t('struct.ft.pilecap')]], sameK), sameK ? f0.kind : '', 'data-mp-ftkind', (v) => {
          // a pad made a pile cap: four piles to start with, and the cap grows to cover them (150 mm of concrete round them), at least 900 thick
          if (v === 'pilecap') run((f) => { const n = f.piles || 4, dia = f.pileDia || FOOTING_DEFAULTS.pileDia, sp = f.pileSpacing || FOOTING_DEFAULTS.pileSpacing, c = capSize(n, sp, dia);
            return { kind: 'pilecap', piles: n, pileDia: dia, pileLength: f.pileLength || FOOTING_DEFAULTS.pileLength, pileSpacing: sp, pileKind: f.pileKind, width: Math.max(f.width, c.width), length: Math.max(f.length, c.length), thickness: Math.max(f.thickness, 900) }; });
          else if (v) run({ kind: 'pad' });
        }));
        kit.field(t('model.col.width'), kit.lenInput(mixed(fs, (f) => f.width), 'data-mp-ftwidth', (mm) => run({ width: mm }), { min: 100 }));
        kit.field(t('model.prop.length'), kit.lenInput(mixed(fs, (f) => f.length), 'data-mp-ftlength', (mm) => run({ length: mm }), { min: 100 }));
        kit.field(t('model.prop.thickness'), kit.lenInput(mixed(fs, (f) => f.thickness), 'data-mp-ftthick', (mm) => run({ thickness: mm }), { min: 50 }));
        kit.field(t('struct.ft.top'), kit.lenInput(mixed(fs, (f) => f.top), 'data-mp-fttop', (mm) => run({ top: mm }), { any: true }));
        const ang = el('input', { type: 'number', className: 'bc-input bc-num', step: 'any', value: same(fs, (f) => f.angle) ? String(f0.angle) : '', 'data-mp-ftangle': '' });
        ang.addEventListener('change', () => { const v = Number(ang.value); if (Number.isFinite(v)) run({ angle: v }); });
        kit.field(t('struct.ft.angle'), ang);
        if (sameK && f0.kind === 'pilecap') {
          kit.field(t('struct.ft.piles'), kit.select(PILE_COUNTS.map((n) => [String(n), String(n)]), String(f0.piles), 'data-mp-ftpiles', (v) => run((f) => ({ piles: Number(v), ...(Number(v) ? capSize(Number(v), f.pileSpacing || FOOTING_DEFAULTS.pileSpacing, f.pileDia || FOOTING_DEFAULTS.pileDia) : {}) }))));
          kit.field(t('struct.pile.dia'), kit.lenInput(mixed(fs, (f) => f.pileDia), 'data-mp-ftpiledia', (mm) => run({ pileDia: mm }), { min: 50 }));
          kit.field(t('struct.pile.len'), kit.lenInput(mixed(fs, (f) => f.pileLength), 'data-mp-ftpilelen', (mm) => run({ pileLength: mm }), { min: 300 }));
          kit.field(t('struct.pile.spacing'), kit.lenInput(mixed(fs, (f) => f.pileSpacing), 'data-mp-ftpilespace', (mm) => run({ pileSpacing: mm }), { min: 100 }));
          kit.field(t('struct.pile.kind'), kit.select(PILE_KINDS.map((x) => [x, t('struct.pile.' + x)]), f0.pileKind, 'data-mp-ftpilekind', (v) => run({ pileKind: v })));
        }
        kit.field('', kit.button(t('struct.ft.onto'), 'data-mp-ftonto', () => A.commit(columnsOntoFootings(A.S.data.levels.find((l) => l.id === f0.storey)?.guid), { label: t('model.col'), verb: t('model.verb.changed') })));
        if (one) kit.rows.push(el('dt', {}, t('struct.sch.type')), el('dd', { 'data-mp-fttype': '' }, f0.typeName));
        return { title: one ? word : t('model.elements', { n: fs.length }) };
      }
      if (kind === 'pile') {
        const ps = items.map((x) => R.piles.find((p) => p.guid === x.guid)).filter(Boolean);
        if (!ps.length) return null;
        const p0 = ps[0];
        if (ps.some((p) => p.cap)) {   // a pile cap's own piles are changed on the cap
          kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-pilecapnote': '' }, t('struct.pile.ofcap')));
          kit.rows.push(el('dt', {}, t('struct.pile.dia')), el('dd', {}, F(p0.diameter)), el('dt', {}, t('struct.pile.len')), el('dd', {}, F(p0.length)), el('dt', {}, t('struct.ft.top')), el('dd', {}, F(p0.top)));
          return { title: one ? t('struct.pile') : t('model.elements', { n: ps.length }) };
        }
        const run = (ch) => A.commit(several(ps.map((p) => changePile(p.guid, ch))), kit.one(t('struct.pile')));
        kit.field(t('struct.pile.dia'), kit.lenInput(mixed(ps, (p) => p.diameter), 'data-mp-piledia', (mm) => run({ diameter: mm }), { min: 50 }));
        kit.field(t('struct.pile.len'), kit.lenInput(mixed(ps, (p) => p.length), 'data-mp-pilelen', (mm) => run({ length: mm }), { min: 300 }));
        kit.field(t('struct.ft.top'), kit.lenInput(mixed(ps, (p) => p.top), 'data-mp-piletop', (mm) => run({ top: mm }), { any: true }));
        kit.field(t('struct.pile.kind'), kit.select(PILE_KINDS.map((x) => [x, t('struct.pile.' + x)]), p0.kind, 'data-mp-pilekind', (v) => run({ kind: v })));
        if (one) kit.rows.push(el('dt', {}, t('struct.sch.type')), el('dd', {}, p0.typeName));
        return { title: one ? t('struct.pile') : t('model.elements', { n: ps.length }) };
      }
      return null;
    },
    remove(items) {
      const of = (k) => items.filter((x) => x.kind === k).map((x) => x.guid);
      const beams = of('beam'), foots = of('footing');
      const piles = of('pile').filter((g) => !R.piles.find((p) => p.guid === g)?.cap);   // a cap's piles go with the cap
      const ops = [beams.length && removeBeams(beams), foots.length && removeFootings(foots), piles.length && removePiles(piles)].filter(Boolean);
      if (!ops.length) { if (of('pile').length) A.host.status(t('struct.pile.ofcap'), true); return null; }
      return ops.length === 1 ? ops[0] : several(ops);
    },
    schedules() { return A.S.on && A.S.data && A.ed() ? structSchedules() : {}; },   // no model open (it is reloading): no tables, not an error
    scheduleKeys(kind, i) { const sc = A.ed() ? structSchedules()[kind] : null; return sc ? sc.keys[i] || [] : []; },
  });
  // the Schedules list: three more tables
  const schedSel = A.root.querySelector('[data-msched-kind]');
  for (const [key, label] of [['columns', 'struct.sch.columns'], ['beams', 'struct.sch.beams'], ['footings', 'struct.sch.footings']]) if (schedSel && !schedSel.querySelector('option[value="' + key + '"]')) schedSel.append(el('option', { value: key }, t(label)));
  mountBeamGrips(modelUi, R);   // MW.419: grips on a picked beam (beam-grips-ui.js)
  mountPortal(A, modelUi);   // 0.14 MW.393: the Portal frame building button (portalframe-ui.js)
  mountRack(A);   // 0.13 FX.745 P6a: the Pipe rack button beside Footing (plantsteel-bim-ui.js)
  mountBeamSystem(modelUi, { state: R.beam, spec: beamSpec, sync: bindRows });   // MW.1794: the Beam system tool shares the Beam tool's beam type
  if (typeof window !== 'undefined') window.bimcraftStructure = { ...(window.bimcraftStructure || {}), state: R, api: A };   // for tests
  return { state: R };
}
