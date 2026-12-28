/* SPDX-License-Identifier: Apache-2.0 */
/**
 * beam-system-ui.js: Structure > Beam system on the plan (MW.1794), mounted by struct-ui.js through model-ui.js `extend()`.
 * Click a floor: its outline and holes are filled and the system follows the floor. Click anywhere else (or tick "Draw an outline"):
 * draw a polygon; click its first point, double-click or press Enter to close it; Backspace takes a point back, Esc cancels.
 * The beams are drawn dashed before the last click. The options row [data-mopts="beamsystem"] holds the layout and the Beam tool's own
 * beam type (the two tools share it). A picked beam of a system picks the system: Properties changes it, Delete asks and removes it all.
 * The file side is beam-system.js. Test hook: window.bimcraftBeamSystem = { state }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, lenWhy } from './model-units.js';
import { polyProblem } from './model-floors.js';
import { memberProfiles, sectionFamilies, sectionNames, sectionLabel, sectionRecord } from './struct-types.js';
import { fillFamilies, fillSizes, familyOf, firstOf } from './struct-ui.js';
import { BEAM_DEFAULTS } from './model-beams.js';
import { systemLayout, longestEdgeAngle, MIN_SPACING, MIN_PIECE, MAX_LINES } from './beam-system-layout.js';
import { SYSTEM_DEFAULTS, readBeamSystems, floorsFor, placeBeamSystem, changeBeamSystem, removeBeamSystems } from './beam-system.js';

const inRing = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
};
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

/** beam = { state: the Beam tool's settings, spec(): its writer fields, sync(): refresh its own row }. */
export function mountBeamSystem(modelUi, beam) {
  const R = { st: { mode: 'spacing', spacing: SYSTEM_DEFAULTS.spacing, count: SYSTEM_DEFAULTS.count, direction: 'edge', angle: 0, start: SYSTEM_DEFAULTS.start, endOffset: 0, minLen: SYSTEM_DEFAULTS.minLen, draw: false }, pts: [], hover: null, floors: null, systems: [] };
  let A = null, row = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const open = () => !!(A.ed() && A.ed().mid != null && A.S.data);
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const profiles = () => { try { return open() ? memberProfiles(W()) : []; } catch (e) { return []; } };

  function read() {
    R.floors = null;
    if (!open()) { R.systems = []; return; }
    try { R.systems = readBeamSystems(W()); } catch (e) { console.error(e); R.systems = []; }
  }
  const floors = () => {
    if (R.floors) return R.floors;
    try { R.floors = floorsFor(W(), A.S.level); } catch (e) { console.error(e); R.floors = []; }
    return R.floors;
  };
  /** The floor under p (not inside one of its openings), the smallest first. */
  const floorAt = (p) => (R.st.draw ? null : floors().filter((f) => inRing(p, f.poly) && !f.holes.some((h) => inRing(p, h))).sort((a, b) => ringArea(a.poly) - ringArea(b.poly))[0] || null);
  const beamFields = () => {
    const s = beam.spec();
    return { shape: s.shape, width: s.width, depth: s.depth, section: s.shape === 'steel' ? s.section : '', material: s.material, profileId: s.profileId || '' };
  };
  const settings = () => { const { draw, ...s } = R.st; void draw; return { ...s, ...beamFields() }; };
  function place(floor, poly) {
    const s = beam.spec();
    const rec = floor ? { ...settings(), host: floor.guid, top: 'floor', topOffset: 0 }
      : { ...settings(), poly, top: s.topLevel ? 'level' : 'fixed', topLevel: s.topLevel, topOffset: s.topOffset, height: s.height };
    A.commit(placeBeamSystem({ storey: levelGuid(), rec }), { label: t('struct.bs'), verb: t('model.verb.placed') });
  }
  function closePolygon() {
    const poly = R.pts;
    if (poly.length < 3 || polyProblem(poly)) { A.host.status(t('struct.err.beamsystem.outline'), true); return false; }
    R.pts = [];
    place(null, poly);
    hintNow(); A.drawOverlay();
    return true;
  }
  const hintKey = () => (R.pts.length ? 'struct.bs.hint.draw' : R.st.draw ? 'struct.bs.hint.first' : 'struct.bs.hint');
  const hintNow = () => { const h = A.root.querySelector('[data-model-hint]'); if (h && A.S.tool === 'beamsystem') h.textContent = t(hintKey()); };

  // ---- the options row ----
  function buildRow() {
    const after = A.root.querySelector('[data-mopts="beam"]');
    if (!after || A.root.querySelector('[data-mopts="beamsystem"]')) return;
    const select = (attr, label, opts) => el('label', {}, el('span', { className: 'visually-hidden' }, t(label)), el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': t(label) }, ...opts.map(([v, k]) => el('option', { value: v }, t(k)))));
    const input = (attr, label) => el('label', {}, el('span', {}, t(label)), ' ', el('input', { type: 'text', className: 'bc-input bc-num', size: '7', [attr]: '', 'aria-label': t(label) }));
    const bare = (attr, label) => el('label', {}, el('span', { className: 'visually-hidden' }, t(label)), el('select', { className: 'bc-mb-select field-cc', [attr]: '', 'aria-label': t(label) }));
    row = el('div', { className: 'bc-modelbar-row', 'data-mopts': 'beamsystem', hidden: true },
      el('label', {}, el('input', { type: 'checkbox', 'data-bs-draw': '' }), ' ', el('span', {}, t('struct.bs.draw'))),
      select('data-bs-mode', 'struct.bs.mode', [['spacing', 'struct.bs.mode.spacing'], ['count', 'struct.bs.mode.count']]),
      input('data-bs-spacing', 'struct.bs.spacing'), input('data-bs-count', 'struct.bs.count'),
      select('data-bs-direction', 'struct.bs.direction', [['edge', 'struct.bs.direction.edge'], ['angle', 'struct.bs.direction.angle']]),
      input('data-bs-angle', 'struct.bs.angle'), input('data-bs-start', 'struct.bs.start'), input('data-bs-endoffset', 'struct.bs.endoffset'), input('data-bs-minlen', 'struct.bs.minlen'),
      bare('data-bs-kind', 'struct.beam.kind'), bare('data-bs-family', 'struct.section.family'), bare('data-bs-section', 'struct.section'),
      input('data-bs-width', 'model.ot.w'), input('data-bs-depth', 'model.col.d'));
    after.after(row);
    const q = (s) => row.querySelector(s);
    const done = () => { beam.sync(); bindRow(); hintNow(); A.drawOverlay(); };
    q('[data-bs-draw]').addEventListener('change', (e) => { R.st.draw = e.target.checked; R.pts = []; done(); });
    q('[data-bs-mode]').addEventListener('change', (e) => { R.st.mode = e.target.value; done(); });
    q('[data-bs-direction]').addEventListener('change', (e) => { R.st.direction = e.target.value; done(); });
    const typed = (attr, apply) => {
      const i = q(attr);
      i.addEventListener('change', () => { if (!apply(i.value)) A.host.status(lenWhy(t), true); i.blur(); done(); });
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
    };
    const len = (attr, obj, key, min) => typed(attr, (v) => { const mm = parseLen(v, A.units()); if (!Number.isFinite(mm) || mm < min) return false; obj()[key] = mm; return true; });
    const st = () => R.st, b = () => beam.state;
    len('[data-bs-spacing]', st, 'spacing', MIN_SPACING); len('[data-bs-start]', st, 'start', 0); len('[data-bs-endoffset]', st, 'endOffset', 0); len('[data-bs-minlen]', st, 'minLen', MIN_PIECE);
    len('[data-bs-width]', b, 'width', 10); len('[data-bs-depth]', b, 'depth', 10);
    typed('[data-bs-count]', (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > MAX_LINES) return false; R.st.count = n; return true; });
    typed('[data-bs-angle]', (v) => { const n = Number(v); if (v.trim() === '' || !Number.isFinite(n) || Math.abs(n) > 360) return false; R.st.angle = n; return true; });
    q('[data-bs-kind]').addEventListener('change', (e) => { beam.state.kind = e.target.value; done(); });
    q('[data-bs-family]').addEventListener('change', (e) => { beam.state.section = firstOf(e.target.value); done(); });
    q('[data-bs-section]').addEventListener('change', (e) => { beam.state.section = e.target.value; done(); });
  }
  function bindRow() {
    if (!row) return;
    const q = (s) => row.querySelector(s), b = beam.state;
    const set = (s, v) => { const i = q(s); if (i && document.activeElement !== i) i.value = v; };
    const show = (s, on) => { const i = q(s); (i?.closest('label') || i).hidden = !on; };
    q('[data-bs-draw]').checked = R.st.draw;
    set('[data-bs-mode]', R.st.mode); set('[data-bs-direction]', R.st.direction); set('[data-bs-count]', String(R.st.count)); set('[data-bs-angle]', String(R.st.angle));
    set('[data-bs-spacing]', L(R.st.spacing)); set('[data-bs-start]', L(R.st.start)); set('[data-bs-endoffset]', L(R.st.endOffset)); set('[data-bs-minlen]', L(R.st.minLen));
    show('[data-bs-spacing]', R.st.mode === 'spacing'); show('[data-bs-start]', R.st.mode === 'spacing'); show('[data-bs-count]', R.st.mode === 'count'); show('[data-bs-angle]', R.st.direction === 'angle');
    // the beam type: the same choices as the Beam tool's row
    const src = A.root.querySelector('[data-beam-kind]'), kind = q('[data-bs-kind]');
    if (src) kind.replaceChildren(...[...src.options].filter((o) => o.value !== 'profile' || profiles().length).map((o) => el('option', { value: o.value }, o.textContent)));
    kind.value = b.kind;
    const steel = b.kind === 'steel';
    fillFamilies(q('[data-bs-family]'), familyOf(b.section)); fillSizes(q('[data-bs-section]'), familyOf(b.section), sectionRecord(b.section)?.name);
    set('[data-bs-width]', L(b.width)); set('[data-bs-depth]', L(b.depth));
    show('[data-bs-family]', steel); show('[data-bs-section]', steel); show('[data-bs-width]', !steel && b.kind !== 'profile'); show('[data-bs-depth]', !steel && b.kind !== 'profile');
  }

  /** The preview: the beams this outline would get, as dashed plan lines. */
  function preview(o, poly, holes) {
    let found;
    try { found = systemLayout(poly, holes, settings()); } catch (e) { return; }
    for (const b of found.beams) o.dashed.push([b.a[0], b.a[1], b.b[0], b.b[1]]);
    o.hud = { p: R.hover, text: t('struct.bs.hud', { n: found.beams.length }) };
  }

  // ---- Properties ----
  function props(items, kit) {
    if (!items.every((x) => x.kind === 'beamsystem')) return null;
    const guids = [...new Set(items.map((x) => x.guid))];
    if (guids.length !== 1) return { title: t('model.elements', { n: guids.length }) };
    const s = R.systems.find((x) => x.guid === guids[0]);
    if (!s) return null;
    const r = s.rec, run = (ch) => A.commit(changeBeamSystem(s.guid, ch), kit.one(t('struct.bs')));
    const text = (label, value, attr) => kit.rows.push(el('dt', {}, label), el('dd', { [attr]: '' }, value));
    const len = (label, key, attr, o) => kit.field(t(label), kit.lenInput(r[key], attr, (mm) => run({ [key]: mm }), o));
    const num = (label, value, attr, ok, apply) => {
      const i = el('input', { type: 'number', className: 'bc-input bc-num', step: 'any', value: String(value), [attr]: '' });
      i.addEventListener('change', () => { const n = Number(i.value); if (i.value !== '' && ok(n)) apply(n); else i.value = String(value); });
      kit.field(t(label), i);
    };
    text(t('struct.bs.outline'), t(r.host ? 'struct.bs.outline.floor' : 'struct.bs.outline.drawn'), 'data-mp-bsoutline');
    text(t('struct.bs.beams'), String(s.parts.length), 'data-mp-bsbeams');
    if (s.dropped) text(t('struct.bs.dropped'), String(s.dropped), 'data-mp-bsdropped');
    kit.field(t('struct.bs.mode'), kit.select([['spacing', t('struct.bs.mode.spacing')], ['count', t('struct.bs.mode.count')]], r.mode, 'data-mp-bsmode', (v) => run({ mode: v })));
    if (r.mode === 'count') num('struct.bs.count', r.count, 'data-mp-bscount', (n) => Number.isInteger(n) && n >= 1 && n <= MAX_LINES, (n) => run({ count: n }));
    else { len('struct.bs.spacing', 'spacing', 'data-mp-bsspacing', { min: MIN_SPACING }); len('struct.bs.start', 'start', 'data-mp-bsstart', { allowZero: true, min: 0 }); }
    kit.field(t('struct.bs.direction'), kit.select([['edge', t('struct.bs.direction.edge')], ['angle', t('struct.bs.direction.angle')]], r.direction, 'data-mp-bsdirection',
      (v) => run(v === 'angle' ? { direction: v, angle: Math.round(longestEdgeAngle(r.poly) * 100) / 100 } : { direction: v })));
    if (r.direction === 'angle') num('struct.bs.angle', r.angle, 'data-mp-bsangle', (n) => Math.abs(n) <= 360, (n) => run({ angle: n }));
    len('struct.bs.endoffset', 'endOffset', 'data-mp-bsendoffset', { allowZero: true, min: 0 });
    len('struct.bs.minlen', 'minLen', 'data-mp-bsminlen', { min: MIN_PIECE });
    // the beam type, as the Beam tool offers it
    const kindNow = r.shape === 'steel' ? 'steel' : r.shape === 'profile' ? 'profile' : r.material === 'timber' ? 'timber' : 'concrete';
    const list = profiles();
    const kinds = [['concrete', t('struct.beam.concrete')], ['steel', t('struct.beam.steel')], ['timber', t('struct.beam.timber')]];
    const src = A.root.querySelector('[data-beam-kind] option[value="profile"]');
    if (src && list.length) kinds.push(['profile', src.textContent]);
    kit.field(t('struct.beam.kind'), kit.select(kinds, kindNow, 'data-mp-bskind', (v) => run(v === 'steel' ? { shape: 'steel', section: sectionRecord(r.section)?.name || BEAM_DEFAULTS.section, material: 'steel' }
      : v === 'profile' ? { shape: 'profile', profileId: list[0].id, material: 'concrete' } : { shape: 'rect', material: v })));
    if (r.shape === 'steel') {
      const fam = familyOf(r.section);
      kit.field(t('struct.section.family'), kit.select(sectionFamilies().map((f) => [f.id, f.id + ' (' + f.source.toUpperCase() + ')']), fam, 'data-mp-bsfamily', (v) => run({ section: firstOf(v) })));
      kit.field(t('struct.section'), kit.select(sectionNames(fam).map((n) => [n, sectionLabel(n)]), sectionRecord(r.section)?.name, 'data-mp-bssection', (v) => run({ section: v })));
    } else if (r.shape === 'profile') {
      kit.field(t('struct.profile.pick'), kit.select(list.map((p) => [p.id, p.name]), r.profileId, 'data-mp-bsprofile', (v) => run({ profileId: v })));
    } else {
      len('model.col.width', 'width', 'data-mp-bswidth', { min: 10 });
      len('model.col.depth', 'depth', 'data-mp-bsdepth', { min: 10 });
    }
    const tops = [...(r.host ? [['floor', t('struct.bs.top.floor')]] : []), ['level', t('model.col.top.level')], ['fixed', t('struct.beam.top.fixed')]];
    kit.field(t('struct.beam.top'), kit.select(tops, r.top, 'data-mp-bstop', (v) => run(v === 'level' ? { top: v, topLevel: '', topOffset: 0 } : { top: v, topOffset: 0 })));
    if (r.top === 'fixed') len('struct.beam.height', 'height', 'data-mp-bsheight', { any: true });
    else len('struct.beam.offset', 'topOffset', 'data-mp-bsoffset', { any: true });
    kit.rows.push(el('dt', {}), el('dd', { className: 'bc-muted', 'data-mp-bsnote': '' }, t('struct.bs.note')));
    return { title: t('struct.bs') };
  }

  A = modelUi.extend({
    tools: ['beamsystem'],
    hint: hintKey,
    typed: () => false,
    classes: /^IfcBeam$/,
    move(p, e) { R.hover = R.pts.length ? A.snapFrom(p, e, R.pts[R.pts.length - 1]).p : A.snapAt(p, e).p; },
    click(p, e) {
      if (!R.pts.length) {
        const f = floorAt(p);
        if (f) { place(f, null); return; }
        R.pts.push(A.snapAt(p, e).p); hintNow(); A.drawOverlay(); return;
      }
      const q = A.snapFrom(p, e, R.pts[R.pts.length - 1]).p, tol = A.pv().pxToMm(10), near = (a) => Math.hypot(q[0] - a[0], q[1] - a[1]) <= tol;
      if (R.pts.length >= 3 && near(R.pts[0])) { closePolygon(); return; }
      if (near(R.pts[R.pts.length - 1])) return;   // the second click of a double-click
      R.pts.push(q); hintNow(); A.drawOverlay();
    },
    dbl() { if (A.S.tool !== 'beamsystem' || R.pts.length < 3) return false; closePolygon(); return true; },
    key(e) {
      if (A.S.tool !== 'beamsystem' || !R.pts.length) return false;
      if (e.key === 'Enter') { closePolygon(); return true; }
      if (e.key === 'Backspace') { R.pts.pop(); hintNow(); A.drawOverlay(); return true; }
      return false;
    },
    escape() { if (A.S.tool !== 'beamsystem' || !R.pts.length) return false; R.pts = []; hintNow(); A.drawOverlay(); return true; },
    toolChanged() { R.pts = []; R.hover = null; R.floors = null; bindRow(); },
    refresh() { read(); bindRow(); },
    overlay(o) {
      if (A.S.tool !== 'beamsystem' || !R.hover) return;
      if (R.pts.length) {
        o.snap = A.snapAt(R.hover, null);
        o.points.push(...R.pts);
        const poly = [...R.pts, R.hover];
        o.dashed.push(...poly.map((p, i) => [p[0], p[1], poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]]));
        if (poly.length >= 3 && !polyProblem(poly)) preview(o, poly, []);
        return;
      }
      const f = floorAt(R.hover);
      if (f) { o.walls.push(f.poly); preview(o, f.poly, f.holes); }
      else o.snap = A.snapAt(R.hover, null);
    },
    /** A beam of a system picks the system. */
    pick(key) {
      const k = A.kb();
      for (const s of R.systems) if (s.parts.some((p) => k + p.id === key)) return { kind: 'beamsystem', guid: s.guid, label: t('struct.bs') };
      return null;
    },
    props,
    remove(items) {
      const guids = [...new Set(items.filter((x) => x.kind === 'beamsystem').map((x) => x.guid))];
      const n = R.systems.filter((s) => guids.includes(s.guid)).reduce((m, s) => m + s.parts.length, 0);
      if (!guids.length || !window.confirm(t('struct.bs.delete.ask', { n }))) return null;
      return removeBeamSystems(guids);
    },
  });
  buildRow();
  bindRow();
  if (typeof window !== 'undefined') window.bimcraftBeamSystem = { state: R };   // for tests
  return { state: R, read };
}
