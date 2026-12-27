/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-floors-ui.js — drawn floors and ramps on the plan (0.6 DF.18, session `bim-draw`), through model-ui.js `extend()`:
 *   Floor by outline  [data-mtool="drawfloor"]  click the corners (snapping like the Wall tool; Shift keeps it square), finish
 *                     on the first corner, by double-click or Enter; options kind, use (floor | landing), thickness, top
 *                     ([data-fl-kind|use|thick|top]). "Add an opening" in a drawn floor's Properties draws an outline the same
 *                     way, cut out of that floor.
 *   Ramp              [data-mtool="ramp"]       click the foot of the ramp (the middle of its bottom edge), then the way up:
 *                     by slope the run follows the rise (1:12), by length the second click gives it; options width, top (the
 *                     level above | a rise), set by, slope ([data-ramp-width|top|rise|by|slope]).
 * Drawn floors and ramps get plan symbols (outline; a ramp's flights, landings and an arrow up with its slope) and
 * Properties; Delete removes them. IFC: model-floors.js, model-ramps.js. Test hook: window.bimcraftFloors = { state }.
 */
import { readDrawnFloors, placeDrawnFloor, changeDrawnFloor, addFloorOpening, removeFloorOpenings, removeDrawnFloors, polyProblem, FLOOR_USES } from './model-floors.js';
const useName = (u) => (FLOOR_USES[u] || FLOOR_USES.floor)[0];   // 0.12 (#1987): floor | landing | flat roof
import { placeFloorArea, changeFloorArea, AREA_DEFAULTS } from './floor-areas.js';   // 0.12.1 DOME.20: raised and sunk areas
import { cutsOfOwner } from './headroom-cut.js';
import { RAMPCUT_PSET } from './stair-ramp-cuts.js';
import { placeRailing } from './res-railing.js';
import { placeHalfWall, HALF_DEFAULTS } from './half-walls.js';
import { RAMP_DEFAULTS, rampLayout, readRamps, placeRamp, changeRamp, removeRamps } from './model-ramps.js';
import { rules, onRules } from './rules-hook.js';   // MW.1084: a new ramp starts from the ticked packs
import { RULE_SETS, OWN_START, KINDS, DRIVE_START, RULE_FIELDS, ruleSetOf, rulesFor, rampVerdict, handrailsNeeded } from './ramp-rules.js';   // 0.14 MW.344
import { reshapeRamp } from './model-ramp-curve.js';   // 0.12.1 DOME.13: Properties can turn a straight ramp into a curved one and back
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, fmtArea } from './model-units.js';
import { unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { el } from './ui-util.js';
import { fallsPart } from './floor-falls-ui.js';   // 0.14 MW.152: falls to drains
import { mountRampGrips } from './ramp-grips-ui.js';   // 0.14 MW.344: grips on a picked straight ramp
import { mountFloorGrips } from './floor-grips-ui.js';   // 0.12.1 DOME.13 (floorgrips): corner and edge grips on a picked floor
import { simplify, reshapeDrawnFloor, outlineProblem } from './model-floor-edit.js';
import { outlineOf, checkOutline } from './floor-outline.js';   // 0.14 MW.490: picked walls and the check on finish

export function mountFloors(modelUi) {
  const R = {
    floors: [], ramps: [], cuts: [],
    falls: [], drainFor: null,   // 0.14 MW.152: floor-falls-ui.js
    fa: { dir: 'sunk', by: -AREA_DEFAULTS.step },
    pts: [],            // the outline being drawn (the corners of `items` joined: model-ui keeps this one for the plan and the tests)
    items: [],          // 0.14 MW.490: what was clicked, in order: { p } a corner | { wall, face } a picked wall
    way: 'corners', face: 'inner',   // 0.14 MW.490: Corners | Rectangle | Pick walls; the face a picked wall gives
    rectA: null,        // Rectangle: the first corner
    problems: [], open: false,   // 0.14 MW.490: what the check found at Finish, drawn on the plan until the next change
    holeFor: null,      // the drawn floor an outline is an opening of
    hover: null,
    rampStart: null,    // the foot of a straight ramp; the CENTRE of a curved one
    rampFoot: null,     // a curved ramp's foot (second click)
    fl: { kind: 'concrete', use: 'floor', thickness: 0, top: 0 },
    simpTol: 100,       // Properties › Simplify the outline: the tolerance, mm
    ramp: { ...RAMP_DEFAULTS, top: 'level', dir: 'pointer', cut: true, kind: 'wheelchair', ruleSet: 'us', driveMax: DRIVE_START.driveMax },   // dir 'pointer' (0.12.1 DOME.13): the curved ramp's way round follows the third click
  };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };
  const curved = () => R.ramp.shape === 'curved';
  /** MW.1084: a NEW wheelchair ramp starts from the ticked packs' gradient, landing and width (rampStart): the slope field takes the gradient, and the rule set becomes "Your own" with those figures so the ramp is checked against them.
   *  A value typed this session (R.ramp.typed) is kept; a driveway is not touched; ramps already placed never change. */
  function applyRampPack() {
    const r = R.ramp, ty = r.typed || (r.typed = {}), st = r.kind === 'wheelchair' ? rules()?.rampStart?.() || {} : {};
    const has = ['slope', 'landing', 'width'].some((k) => st[k] > 0);
    if (r.kind === 'wheelchair' && (has || r.fromPack)) {
      const fp = r.fromPack || (r.fromPack = { slope: false, width: false, ruleSet: false });
      // a field the packs give takes it; one a pack gave before and no pack gives now goes back to the built-in start; a typed one stays
      if (!ty.slope) { if (st.slope > 0) { r.slope = st.slope; fp.slope = true; } else if (fp.slope) { r.slope = 12; fp.slope = false; } }
      if (!ty.width) { if (st.width > 0) { r.width = st.width; fp.width = true; } else if (fp.width) { r.width = RAMP_DEFAULTS.width; fp.width = false; } }
      r.landing = st.landing > 0 ? st.landing : RAMP_DEFAULTS.landing;
      if (has) {
        if (!ty.ruleSet) { r.ruleSet = 'own'; fp.ruleSet = true; }
        if (r.ruleSet === 'own' && fp.ruleSet) r.own = { ...OWN_START, ...(st.slope > 0 ? { slope: st.slope } : {}), ...(st.landing > 0 ? { landing: st.landing } : {}), ...(st.width > 0 ? { width: st.width } : {}) };
      } else {
        if (fp.ruleSet && !ty.ruleSet) { r.ruleSet = 'us'; r.own = null; }
        r.fromPack = null;
      }
    }
    R.rampFrom = r.kind === 'wheelchair' && has ? rules()?.startTag?.('ramp') || '' : '';
    bindRows();
  }
  const hintNow = () => hint(R.drainFor && A.S.tool === 'drawfloor' ? FL.hintKey() : A.S.tool === 'ramp' ? (curved() ? (R.rampFoot ? 'model.hint.ramp.c3' : R.rampStart ? 'model.hint.ramp.c2' : 'model.hint.ramp.c1') : R.rampStart ? 'model.hint.ramp2' : 'model.hint.ramp') : R.way === 'pick' ? 'model.hint.fl.pick' : R.way === 'rectangle' ? (R.rectA ? 'model.hint.fl.rect2' : 'model.hint.fl.rect') : R.holeFor ? 'model.hint.flhole' : R.fl.use === 'area' ? 'model.hint.floorarea' : 'model.hint.drawfloor');
  const nameOf = (f) => (f.fa ? (f.fa.step > 0 ? 'model.fa.raised' : 'model.fa.sunk') : useName(f.use));
  const thick = () => R.fl.thickness > 0 ? R.fl.thickness : (R.fl.kind === 'wood' ? 12 * 25.4 : 6 * 25.4);

  const FL = fallsPart({ R, api: () => A, W, L, hint: () => hintNow() });
  function read() {
    if (!A.ed()) { R.floors = []; R.ramps = []; R.cuts = []; FL.read(); return; }
    try { const w = W(); R.floors = readDrawnFloors(w); R.ramps = readRamps(w); R.cuts = R.ramps.length ? cutsOfOwner(w, RAMPCUT_PSET, 'Ramp', null).map((c) => ({ ...c, storey: w.storeyOf().get(c.host) })) : []; } catch (e) { R.floors = []; R.ramps = []; R.cuts = []; }
    FL.read();
  }
  const at = (p, e) => A.snapFrom(p, e, R.pts.length ? R.pts[R.pts.length - 1] : (A.S.tool === 'ramp' ? (R.rampFoot || R.rampStart) : null)).p;
  /** 0.14 MW.490: the corners of the items (picked walls joined at their crossings), and what is wrong with them. */
  function rebuild() {
    const o = outlineOf(R.items, A.S.data?.walls || []);
    R.pts = o.points; R.open = !!o.open && !o.closed && R.items.every((i) => i.wall); R.joinErrors = o.errors;
    R.problems = [];
  }
  const rectOf = (a, q) => [a, [q[0], a[1]], q, [a[0], q[1]]];
  const PROBLEM_KEY = { open: 'model.fl.chk.open', crosses: 'model.fl.chk.crosses', overlap: 'model.fl.chk.overlap', small: 'model.fl.chk.small', parallel: 'model.fl.chk.parallel', far: 'model.fl.chk.far', wall: 'model.fl.pick.curved' };
  /** Run the check; true when the outline is clean. Problems stay on the plan, the points stay, the status line says which. */
  function checkNow() {
    const o = outlineOf(R.items, A.S.data?.walls || []);
    const open = !!o.open && R.items.every((i) => i.wall);
    const probs = [...o.errors.map((e) => (e.kind === 'wall' ? { kind: 'wall', key: e.key } : e)), ...checkOutline(o.points, { closed: !open })];
    R.pts = o.points; R.open = open;
    R.problems = probs;
    modelUi.redrawOverlay?.();
    if (!probs.length) return true;
    const p = probs[0];
    A.host.status(t(PROBLEM_KEY[p.kind] || 'model.err.fl.shape', { a: p.edges?.[0] ?? '', b: p.edges?.[1] ?? '' }) + (probs.some((x) => x.kind !== p.kind) ? ' ' + t('model.fl.chk.more', { n: probs.filter((x) => x.kind !== p.kind).length }) : ''), true);
    return false;
  }
  function clear() { R.items = []; R.pts = []; R.problems = []; R.open = false; R.rectA = null; }
  function finish() {
    if (R.items.length < 1 || (R.way !== 'pick' && R.pts.length < 3 && !R.items.some((i) => i.wall))) { clear(); hintNow(); return; }
    if (!checkNow()) { hintNow(); return; }   // stays in the drawing, the points kept
    const pts = R.pts.slice();
    clear();
    const pr = polyProblem(pts);
    if (pr) { A.host.status(t(pr), true); hintNow(); return; }
    if (R.holeFor) {
      const g = R.holeFor; R.holeFor = null;
      A.commit(addFloorOpening(g, pts), { label: t('model.fl.opening'), verb: t('model.verb.added') });
    } else if (R.fl.use === 'area') {   // 0.12.1 DOME.20
      A.commit(placeFloorArea({ storey: levelGuid(), points: pts, step: R.fa.dir === 'raised' ? R.fa.by : -R.fa.by, thickness: R.fl.thickness, kind: '' }), { label: t(R.fa.dir === 'raised' ? 'model.fa.raised' : 'model.fa.sunk'), verb: t('model.verb.drew') });
    } else {
      A.commit(placeDrawnFloor({ storey: levelGuid(), points: pts, kind: R.fl.kind, use: R.fl.use, thickness: thick(), offset: R.fl.top, typeKey: A.ask('newElementType', 'floor') || '' }), { label: t(useName(R.fl.use)), verb: t('model.verb.drew') });
    }
    hintNow();
  }
  /** Pick walls: the wall under the click, by its own line. */
  function pickWall(p) {
    const walls = A.S.data?.walls || [], tol = A.pv().pxToMm(6);
    const dist = (x) => { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], L2 = d[0] * d[0] + d[1] * d[1] || 1, u = Math.max(0, Math.min(1, ((p[0] - x.a[0]) * d[0] + (p[1] - x.a[1]) * d[1]) / L2)); return Math.hypot(p[0] - x.a[0] - d[0] * u, p[1] - x.a[1] - d[1] * u); };
    const wall = walls.filter((x) => x.storey === A.S.level && dist(x) <= x.t / 2 + tol).sort((x, y) => dist(x) - dist(y))[0] || null;
    if (!wall) { A.host.status(t('model.fl.pick.nowall'), true); return; }
    if (wall.bulge) { A.host.status(t('model.fl.pick.curved'), true); return; }
    if (R.items.some((i) => i.wall === wall.guid)) { A.host.status(t('model.fl.pick.have'), true); return; }
    R.items.push({ wall: wall.guid, face: R.face }); rebuild(); hintNow();
  }
  /** The ramp spec for a second point q (the way up; its distance in length mode). */
  function rampSpec(q) {
    if (curved()) return curvedSpec(q);
    const s = R.rampStart, r = R.ramp, above = A.levelAbove();
    const ang = Math.atan2(q[1] - s[1], q[0] - s[0]) * 180 / Math.PI;
    const toLevel = r.top === 'level' && above;
    return { storey: levelGuid(), start: s, angle: ang, kind: r.kind, landing: r.landing, ruleSet: r.ruleSet, ...(r.ruleSet === 'own' && r.own ? { own: r.own } : {}), driveMax: r.driveMax, cut: r.cut, headroom: r.headroom, width: r.width, topLevel: toLevel ? above.guid : '', rise: toLevel ? 0 : r.rise, mode: r.by || 'slope', slope: r.slope, length: Math.hypot(q[0] - s[0], q[1] - s[1]) };
  }
  /** 0.12.1 DOME.13: a curved ramp from the centre (rampStart), the foot (rampFoot) and the pointer q: radius = centre to foot; way round by option or by the side of q; angle swept from the pointer when set by angle. */
  function curvedSpec(q) {
    const c = R.rampStart, f = R.rampFoot, r = R.ramp, above = A.levelAbove(), toLevel = r.top === 'level' && above;
    const a0 = Math.atan2(f[1] - c[1], f[0] - c[0]), a1 = Math.atan2(q[1] - c[1], q[0] - c[0]);
    let d = a1 - a0; d = Math.atan2(Math.sin(d), Math.cos(d));   // −π..π: counter-clockwise is positive
    const dir = r.dir === 'cw' || r.dir === 'ccw' ? r.dir : (d < 0 ? 'cw' : 'ccw');
    let sweep = Math.abs(d) * 180 / Math.PI;
    if (r.dir === 'ccw' || r.dir === 'cw') { const turn = (dir === 'ccw' ? d : -d); sweep = ((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * 180 / Math.PI; }
    return { storey: levelGuid(), cut: r.cut, headroom: r.headroom, shape: 'curved', start: c, angle: a0 * 180 / Math.PI, radius: Math.hypot(f[0] - c[0], f[1] - c[1]), dir, sweep, width: r.width, topLevel: toLevel ? above.guid : '', rise: toLevel ? 0 : r.rise, mode: r.by === 'angle' ? 'angle' : 'slope', slope: r.slope, length: 0 };
  }
  const riseNow = () => { const above = A.levelAbove(), me = A.level(); return R.ramp.top === 'level' && above && me ? above.elevation - me.elevation : R.ramp.rise; };

  // ---- option rows ----
  function bindRows() {
    const root = A.root;
    const k = root.querySelector('[data-fl-kind]');
    if (k && !k.dataset.bound) {
      k.dataset.bound = '1';
      k.addEventListener('change', () => { R.fl.kind = k.value; R.fl.thickness = 0; bindRows(); });
      // 0.14 MW.490: the three ways to give the outline, the face a picked wall gives, and Finish
      root.querySelector('[data-fl-way]')?.addEventListener('change', (e) => { R.way = e.target.value; R.rectA = null; if (R.items.length === 1 && R.items[0].p && R.pts.length === 1) clear(); R.problems = []; bindRows(); hintNow(); });
      root.querySelector('[data-fl-face]')?.addEventListener('change', (e) => { R.face = e.target.value; });
      root.querySelector('[data-fl-finish]')?.addEventListener('click', () => { if (A.S.tool === 'drawfloor') finish(); });
      root.querySelector('[data-fl-use]')?.addEventListener('change', (e) => { R.fl.use = e.target.value; R.fl.thickness = 0; bindRows(); hintNow(); });
      root.querySelector('[data-fa-dir]')?.addEventListener('change', (e) => { R.fa.dir = e.target.value; });
      root.querySelector('[data-ramp-cut]')?.addEventListener('change', (e) => { R.ramp.cut = e.target.checked; bindRows(); });
      // 0.12.1 DOME.20: the Floor tool's third choice, "Raised or sunk area", is drawn by outline: it hands over to that tool
      root.querySelector('[data-model-flmode="floor"]')?.addEventListener('change', (e) => {
        if (e.target.value !== 'area') return;
        e.stopImmediatePropagation(); e.target.value = 'room';
        R.fl.use = 'area'; R.fl.thickness = 0; A.setTool('drawfloor'); bindRows(); hintNow();
      }, true);
      const len = (sel, fn) => { const i = root.querySelector(sel); i?.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm)) fn(mm); else A.host.status(t('model.err.length'), true); bindRows(); }); };
      len('[data-fl-thick]', (mm) => { if (mm >= 10) R.fl.thickness = mm; });
      len('[data-fl-top]', (mm) => { R.fl.top = mm; });
      len('[data-ramp-width]', (mm) => { if (mm >= 300) { R.ramp.width = mm; (R.ramp.typed ||= {}).width = true; } });
      len('[data-ramp-rise]', (mm) => { if (mm >= 10) R.ramp.rise = mm; });
      len('[data-ramp-headroom]', (mm) => { if (mm >= 100) R.ramp.headroom = mm; });
      len('[data-fa-by]', (mm) => { if (Math.abs(mm) >= 1) R.fa.by = Math.abs(mm); });
      root.querySelector('[data-ramp-top]')?.addEventListener('change', (e) => { R.ramp.top = e.target.value; bindRows(); });
      root.querySelector('[data-ramp-by]')?.addEventListener('change', (e) => { R.ramp.by = e.target.value; bindRows(); });
      root.querySelector('[data-ramp-shape]')?.addEventListener('change', (e) => { R.ramp.shape = e.target.value; R.rampStart = null; R.rampFoot = null; bindRows(); hintNow(); });
      root.querySelector('[data-ramp-dir]')?.addEventListener('change', (e) => { R.ramp.dir = e.target.value; });
      // 0.14 MW.344: the kind (Wheelchair | Driveway | Plain) and the rule set it is checked against; a driveway starts at 1:8, the others at 1:12
      root.querySelector('[data-ramp-kind]')?.addEventListener('change', (e) => { R.ramp.kind = e.target.value; R.ramp.slope = R.ramp.kind === 'driveway' ? DRIVE_START.slope : 12; if (R.ramp.typed) R.ramp.typed.slope = false; if (R.ramp.kind === 'driveway' && R.ramp.fromPack) { if (R.ramp.fromPack.width && !R.ramp.typed?.width) R.ramp.width = RAMP_DEFAULTS.width; if (R.ramp.fromPack.ruleSet && !R.ramp.typed?.ruleSet) { R.ramp.ruleSet = 'us'; R.ramp.own = null; } R.ramp.fromPack = null; } applyRampPack(); });
      root.querySelector('[data-ramp-rules]')?.addEventListener('change', (e) => { R.ramp.ruleSet = e.target.value; (R.ramp.typed ||= {}).ruleSet = true; if (R.ramp.fromPack) R.ramp.fromPack.ruleSet = false; if (R.ramp.ruleSet !== 'own') R.ramp.own = null; });
      const sl = root.querySelector('[data-ramp-slope]');
      sl?.addEventListener('change', () => { const v = Number(String(sl.value).replace(/^\s*1\s*:\s*/, '')); if (v >= 1 && v <= 50) { R.ramp.slope = v; (R.ramp.typed ||= {}).slope = true; } else A.host.status(t('model.err.ramp.slope'), true); bindRows(); });
    }
    const set = (sel, v) => { const i = root.querySelector(sel); if (i && document.activeElement !== i) i.value = v; };
    // 0.12.1 DOME.20: a raised or sunk area takes "Sunk | Raised" and "By" instead of the top; its thickness is the floor's under it unless typed
    const isArea = R.fl.use === 'area';
    for (const sel of ['[data-fa-dir]', '[data-fa-by]']) { const i = root.querySelector(sel); if (i) i.closest('label').hidden = !isArea; }
    { const tp = root.querySelector('[data-fl-top]'); if (tp) tp.closest('label').hidden = isArea; }
    set('[data-fa-dir]', R.fa.dir); set('[data-fa-by]', L(R.fa.by));
    { const i = root.querySelector('[data-ramp-cut]'); if (i) i.checked = !!R.ramp.cut; const h = root.querySelector('[data-ramp-headroom]'); if (h) { h.closest('label').hidden = !R.ramp.cut; set('[data-ramp-headroom]', L(R.ramp.headroom)); h.closest('label').setAttribute('data-bs-toggle', 'tooltip'); h.closest('label').setAttribute('title', t('model.ramp.headroom.tip')); } }
    set('[data-fl-way]', R.way); set('[data-fl-face]', R.face);
    { const f = root.querySelector('[data-fl-face]'); if (f) f.closest('label').hidden = R.way !== 'pick'; const b = root.querySelector('[data-fl-finish]'); if (b) b.hidden = R.way === 'rectangle'; }
    set('[data-fl-kind]', R.fl.kind); set('[data-fl-use]', R.fl.use); set('[data-fl-thick]', isArea && !(R.fl.thickness > 0) ? '' : L(thick())); { const i = root.querySelector('[data-fl-thick]'); if (i) i.placeholder = isArea ? t('model.fa.same') : ''; } set('[data-fl-top]', L(R.fl.top));
    set('[data-ramp-width]', L(R.ramp.width)); set('[data-ramp-rise]', L(R.ramp.rise)); set('[data-ramp-top]', R.ramp.top); set('[data-ramp-by]', R.ramp.by || 'slope'); set('[data-ramp-slope]', '1:' + R.ramp.slope);
    const rr = root.querySelector('[data-ramp-rise]'); if (rr) rr.closest('label').hidden = R.ramp.top === 'level' && !!A.levelAbove();
    // 0.12.1 DOME.13: Shape; Way round and Angle swept belong to the curved ramp, Length to the straight one
    const cv = curved();
    if (cv ? R.ramp.by === 'length' : R.ramp.by === 'angle') R.ramp.by = 'slope';
    set('[data-ramp-by]', R.ramp.by || 'slope'); set('[data-ramp-shape]', R.ramp.shape || 'straight'); set('[data-ramp-dir]', R.ramp.dir || 'pointer');
    for (const o of root.querySelectorAll('[data-ramp-by] option')) { const off = o.value === (cv ? 'length' : 'angle'); o.hidden = off; o.disabled = off; }
    const dr = root.querySelector('[data-ramp-dir]'); if (dr) dr.closest('label').hidden = !cv;
    set('[data-ramp-kind]', R.ramp.kind || ''); set('[data-ramp-rules]', R.ramp.ruleSet || 'us');
    { const k = root.querySelector('[data-ramp-kind]'); if (k) k.closest('label').hidden = cv; const q = root.querySelector('[data-ramp-rules]'); if (q) q.closest('label').hidden = cv || R.ramp.kind !== 'wheelchair'; }
    const rs = root.querySelector('[data-ramp-slope]'); if (rs) rs.closest('label').hidden = (R.ramp.by || 'slope') !== 'slope';
    { const f = root.querySelector('[data-ramp-from]'); if (f) { const txt = !cv && R.ramp.kind === 'wheelchair' ? R.rampFrom || '' : ''; f.textContent = txt; f.hidden = !txt; } }
  }

  /** 0.14 MW.344: Properties of a straight ramp: its kind, the rule set (or your own figures) and each rule's verdict, the measured and the allowed value. */
  function rampRulesRows(r, lay, kit, run) {
    const F = kit.len || L;   // 0.13 MU.3: the ramp's own units
    const ratio = (k) => '1:' + Math.round(k * 10) / 10, show = (c) => (c.unit === 'ratio' ? ratio(c.measured) : F(c.measured)), showAllowed = (c) => (c.unit === 'ratio' ? ratio(c.allowed) : F(c.allowed));
    kit.field(t('model.ramp.kind'), kit.select([['', t('model.ramp.kind.plain')], ...KINDS.map((k) => [k, t('model.ramp.kind.' + k)])], r.kind, 'data-mp-rpkind', (v) => run(v === 'driveway' ? { kind: v, slope: DRIVE_START.slope, mode: 'slope' } : v === 'wheelchair' && r.kind === 'driveway' ? { kind: v, slope: 12, mode: 'slope' } : { kind: v })));
    if (r.kind === 'wheelchair') {
      kit.field(t('model.ramp.rules'), kit.select(RULE_SETS.map((s) => [s.id, t(s.nameKey)]), r.ruleSet, 'data-mp-rprules', (v) => run({ ruleSet: v, own: r.own })));
      if (r.ruleSet === 'own') {
        const v = rulesFor(r);
        for (const k of RULE_FIELDS) {
          if (k === 'slope') {
            const sl = el('input', { type: 'text', className: 'bc-input', value: '1:' + v.slope, 'data-mp-rpown-slope': '', size: 6 });
            sl.addEventListener('change', () => { const n = Number(String(sl.value).replace(/^\s*1\s*:\s*/, '')); if (n >= 1 && n <= 50) run({ ruleSet: 'own', own: { ...r.own, slope: n } }); else { A.host.status(t('model.err.ramp.slope'), true); sl.value = '1:' + v.slope; } });
            kit.field(t('model.ramp.rule.slope'), sl);
          } else kit.field(t('model.ramp.rule.' + k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())), kit.lenInput(v[k], 'data-mp-rpown-' + k, (mm) => run({ ruleSet: 'own', own: { ...r.own, [k]: mm } }), { min: 0 }));
        }
      }
      kit.rows.push(el('dt', {}, t('model.ramp.rules.source')), el('dd', { className: 'bc-sub', 'data-mp-rpsource': '' }, r.ruleSet === 'own' ? t(ruleSetOf('own').sourceKey) : t(ruleSetOf(r.ruleSet).sourceKey) + '. ' + t('model.ramp.rules.planning')));
    }
    if (r.kind === 'driveway') {
      const sl = el('input', { type: 'text', className: 'bc-input', value: '1:' + r.driveMax, 'data-mp-rpdrivemax': '', size: 6 });
      sl.addEventListener('change', () => { const n = Number(String(sl.value).replace(/^\s*1\s*:\s*/, '')); if (n >= 1 && n <= 50) run({ driveMax: n }); else { A.host.status(t('model.err.ramp.slope'), true); sl.value = '1:' + r.driveMax; } });
      kit.field(t('model.ramp.drivemax'), sl);
      kit.field(t('model.ramp.easing'), kit.lenInput(r.easing, 'data-mp-rpeasing', (mm) => run({ easing: mm }), { min: 100 }));
    }
    if (!r.kind || !lay || lay.error) return;
    const v = rampVerdict(r, lay, r.riseUsed);
    kit.rows.push(el('dt', {}, t('model.ramp.verdict')), el('dd', { 'data-mp-rpverdict': v.ok ? 'pass' : 'fail', className: v.ok ? '' : 'bc-input-err' }, v.ok ? t('model.ramp.passes') : t('model.ramp.fails', { n: v.failed.length })));
    for (const c of v.failed) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-rpfail': c.rule }, t('model.ramp.fail.line', { rule: t('model.ramp.rule.' + c.rule), is: show(c), allowed: showAllowed(c) })));
    if (r.kind === 'wheelchair') kit.rows.push(el('dt', {}, t('model.ramp.rails')), el('dd', { 'data-mp-rprails': '' }, t(handrailsNeeded(rulesFor(r), r.riseUsed, r.runUsed) ? 'model.ramp.rails.yes' : 'model.ramp.rails.no')));
  }

  // ---- plan symbols ----
  function scene(sc) {
    const k = A.kb();
    // areas first, the smallest first: each is picked before what it lies in
    for (const f of R.floors.filter((x) => x.storey === A.S.level).sort((a, b) => (a.fa ? 0 : 1) - (b.fa ? 0 : 1) || a.area - b.area)) {
      const lines = f.points.map((q, i) => { const r = f.points[(i + 1) % f.points.length]; return [q[0], q[1], r[0], r[1]]; });
      const thin = f.openings.flatMap((o) => { const p = o.points, b = bbox(p); return [[b[0], b[1], b[2], b[3]], [b[0], b[3], b[2], b[1]], ...p.map((q, i) => { const r = p[(i + 1) % p.length]; return [q[0], q[1], r[0], r[1]]; })]; });
      if (f.fa) {   // 0.12.1 DOME.20: the outline, a dashed line just inside on the lower side, and how far up or down
        const b = bbox(f.points);
        sc.symbols.push({ key: k + f.id, lines, thin: [], dashed: insetLines(f.points, 90), poly: f.points, under: true });
        (sc.rooms ||= []).push({ key: k + f.id, label: [t(f.fa.step > 0 ? 'model.fa.plan.up' : 'model.fa.plan.down', { h: unitFmt(A.S.data?.ownUnits?.byGuid.get(f.guid), A.units(), L)(Math.abs(f.fa.step)) })], at: [(b[0] + b[2]) / 2, b[1] + (b[3] - b[1]) * 0.2] });   // MU.3
      } else sc.symbols.push({ key: k + f.id, thin: lines, lines: [], dashed: [], poly: f.points, roof: true });   // roof: picked last (it covers what is on it)
      if (thin.length) sc.symbols.push({ key: k + f.id, thin, lines: [], roof: true });
    }
    // 0.12.1 DOME.20: what a ramp cuts out of this level's floors, dashed, with a cross
    for (const c of R.cuts.filter((x) => x.storey === A.S.level)) {
      const r = R.ramps.find((x) => x.guid === c.owner), b = bbox(c.points);
      if (r) sc.symbols.push({ key: k + r.id, lines: [], thin: [[b[0], b[1], b[2], b[3]]], dashed: c.points.map((q, i) => { const n = c.points[(i + 1) % c.points.length]; return [q[0], q[1], n[0], n[1]]; }), poly: c.points, roof: true });
    }
    for (const r of R.ramps.filter((x) => x.storey === A.S.level)) {
      const lay = rampLayout(r, r.riseUsed);
      if (lay.error) continue;
      const lines = [], thin = [];
      const o = lay.outline;
      for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; lines.push([a[0], a[1], b[0], b[1]]); }
      for (const pc of lay.pieces) for (const sPos of [pc.s0, pc.s1]) { const a = lay.P(sPos, -r.width / 2), b = lay.P(sPos, r.width / 2); thin.push([a[0], a[1], b[0], b[1]]); }
      // the arrow up the slope, on the middle line, its head at the top
      const [a0, a1] = lay.arrow, hl = Math.min(450, lay.run / 6), u = lay.u, l = lay.l;
      if (lay.curve) for (let i = 0; i + 1 < lay.arrowPts.length; i++) thin.push([lay.arrowPts[i][0], lay.arrowPts[i][1], lay.arrowPts[i + 1][0], lay.arrowPts[i + 1][1]]);   // 0.12.1 DOME.13: the arrow follows the centre line
      else thin.push([a0[0], a0[1], a1[0], a1[1]]);
      thin.push([a1[0], a1[1], a1[0] - u[0] * hl + l[0] * hl / 2, a1[1] - u[1] * hl + l[1] * hl / 2], [a1[0], a1[1], a1[0] - u[0] * hl - l[0] * hl / 2, a1[1] - u[1] * hl - l[1] * hl / 2]);
      sc.symbols.push({ key: k + r.id, lines, thin, poly: o });
      const mid = lay.P(Math.min(lay.run / 2, 900), 0);
      (sc.rooms ||= []).push({ key: k + r.id, label: [t('model.ramp.up', { slope: '1:' + (Math.round(lay.slope * 10) / 10) })], at: mid });
    }
  }
  /** Each edge moved in by d (the outline is anticlockwise). */
  const insetLines = (p, d) => p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * d, (b[0] - a[0]) / l * d]; return [a[0] + n[0], a[1] + n[1], b[0] + n[0], b[1] + n[1]]; });
  const bbox = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];

  A = modelUi.extend({
    tools: ['drawfloor', 'ramp'],
    hint: (name) => (name === 'ramp' ? 'model.hint.ramp' : 'model.hint.drawfloor'),
    typed: () => false,
    classes: /^Ifc(Slab|Ramp|RampFlight)$/,
    move(p, e) { R.hover = at(p, e); },
    click(p, e) {
      const q = at(p, e);
      if (A.S.tool === 'drawfloor' && R.drainFor) { FL.click(q); return; }
      if (A.S.tool === 'ramp') {
        if (!R.rampStart) { R.rampStart = q; hintNow(); return; }
        if (curved() && !R.rampFoot) {
          if (Math.hypot(q[0] - R.rampStart[0], q[1] - R.rampStart[1]) < 100) { A.host.status(t('model.err.ramp.short'), true); return; }
          R.rampFoot = q; hintNow(); return;
        }
        const spec = rampSpec(q);
        R.rampStart = null; R.rampFoot = null; hintNow();
        if (!curved() && spec.length < 100) { A.host.status(t('model.err.ramp.short'), true); return; }
        A.commit(placeRamp(spec), { label: t('model.ramp'), verb: t('model.verb.placed') });
        return;
      }
      if (R.way === 'pick') { pickWall(p); return; }
      if (R.way === 'rectangle') {   // two clicks: opposite corners
        if (!R.rectA) { clear(); R.rectA = q; R.items = [{ p: q }]; rebuild(); hintNow(); return; }
        if (Math.abs(q[0] - R.rectA[0]) < 1 || Math.abs(q[1] - R.rectA[1]) < 1) { A.host.status(t('model.err.fl.shape'), true); return; }
        R.items = rectOf(R.rectA, q).map((x) => ({ p: x })); R.rectA = null; rebuild(); finish(); return;
      }
      if (R.pts.length >= 3 && R.items.every((i) => i.p) && Math.hypot(q[0] - R.pts[0][0], q[1] - R.pts[0][1]) < A.pv().pxToMm(8)) { finish(); return; }
      R.items.push({ p: q }); rebuild(); hintNow();
    },
    dbl() { if (A.S.tool === 'drawfloor' && !R.drainFor) finish(); },
    key(e) {
      if (A.S.tool === 'drawfloor' && e.key === 'Enter' && R.items.length && !R.drainFor) { finish(); return true; }
      if (A.S.tool === 'drawfloor' && e.key === 'Backspace' && R.items.length) { R.items.pop(); if (!R.items.length) R.rectA = null; else if (R.rectA) { R.items = []; R.rectA = null; } rebuild(); hintNow(); return true; }
      return false;
    },
    escape() {
      if (A.S.tool === 'drawfloor' && (R.items.length || R.holeFor || R.drainFor)) { clear(); R.holeFor = null; R.drainFor = null; hintNow(); return true; }
      if (A.S.tool === 'ramp' && R.rampStart) { if (R.rampFoot) R.rampFoot = null; else R.rampStart = null; hintNow(); return true; }
      return false;
    },
    toolChanged(name) { if (name === 'ramp') applyRampPack(); R.drainFor = null; clear(); R.rampStart = null; R.rampFoot = null; R.hover = null; if (name !== 'drawfloor') R.holeFor = null; bindRows(); for (const m of A.root.querySelectorAll('[data-res-tools], [data-stair-ramp-tools]')) if (m.open) m.open = false; },   // 0.12 DOME.30: the Stairs and ramps menu closes too
    refresh() { read(); bindRows(); },
    ownKeys(set, k) { for (const r of R.ramps) for (const p of r.parts) set.add(k + p); for (const f of R.floors) set.add(k + f.id); FL.ownKeys(set, k); },
    scene(sc) { scene(sc); FL.scene(sc); },
    overlay(o) {
      if (A.S.tool === 'drawfloor') {
        const hov = R.way === 'pick' ? null : R.hover;
        if (hov) o.snap = { p: hov, kind: 'free' };
        if (R.way === 'rectangle' && R.rectA && hov) {   // 0.14 MW.490: the rectangle follows the pointer
          const rc = rectOf(R.rectA, hov);
          o.walls.push(rc); o.points.push(R.rectA);
          o.hud = { p: hov, text: L(Math.abs(hov[0] - R.rectA[0])) + ' × ' + L(Math.abs(hov[1] - R.rectA[1])) + '\n' + fmtArea(area(rc), A.units()) };
        } else if (R.pts.length) {
          const pts = hov ? [...R.pts, hov] : R.pts;
          o.walls.push(pts.length >= 3 ? pts : []);
          for (let i = 0; i + 1 < pts.length; i++) o.lines.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
          for (const q of R.pts) o.points.push(q);
          if (hov) o.hud = { p: hov, text: L(Math.hypot(hov[0] - R.pts[R.pts.length - 1][0], hov[1] - R.pts[R.pts.length - 1][1])) + (pts.length >= 3 ? '\n' + fmtArea(area(pts), A.units()) : '') };
          else if (R.way === 'pick' && R.pts.length >= 3 && !R.open) o.hud = { p: R.pts[0], text: fmtArea(area(R.pts), A.units()) };
        }
        // what the check found: a ring at each place, and the two edges of an overlap drawn heavy
        if (R.problems.length) {
          const r = A.pv().pxToMm(11), hv = A.pv().pxToMm(2.5), P = R.pts;
          o.symbols = o.symbols || [];
          for (const pr of R.problems) {
            if (pr.at) o.symbols.push({ lines: [], lw: 2.5, arcs: [{ c: pr.at, r, a0: 0, a1: 2 * Math.PI }] });
            if (pr.kind === 'overlap' && pr.edges) for (const n of pr.edges) {
              const a = P[n - 1], b = P[n % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * hv, ny = (b[0] - a[0]) / l * hv;
              o.walls.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
            }
          }
        }
      } else if (A.S.tool === 'ramp' && curved() && R.rampStart && R.hover && !R.rampFoot) {
        o.lines.push([R.rampStart[0], R.rampStart[1], R.hover[0], R.hover[1]]);
        o.points.push(R.rampStart);
        o.hud = { p: R.hover, text: t('model.ramp.radius') + ' ' + L(Math.hypot(R.hover[0] - R.rampStart[0], R.hover[1] - R.rampStart[1])) };
      } else if (A.S.tool === 'ramp' && R.rampStart && R.hover) {
        const spec = rampSpec(R.hover), lay = rampLayout(spec, riseNow());
        if (lay.error || !(riseNow() > 0)) { o.hud = { p: R.hover, text: t(lay.error || 'model.err.ramp.rise') }; return; }
        o.walls.push(lay.outline);
        for (const pc of lay.pieces) { const a = lay.P(pc.s1, -spec.width / 2), b = lay.P(pc.s1, spec.width / 2); o.dashed.push([a[0], a[1], b[0], b[1]]); }
        if (lay.curve) {
          o.points.push(R.rampStart);
          for (let i = 0; i + 1 < lay.arrowPts.length; i++) o.dashed.push([lay.arrowPts[i][0], lay.arrowPts[i][1], lay.arrowPts[i + 1][0], lay.arrowPts[i + 1][1]]);
          const n = lay.pieces.filter((x) => x.kind === 'flight').length;
          o.hud = { p: R.hover, text: t(n === 1 ? 'model.ramp.hud.curve.one' : 'model.ramp.hud.curve', { run: L(lay.run), slope: '1:' + Math.round(lay.slope * 10) / 10, inner: '1:' + Math.round(lay.innerSlope * 10) / 10, n }) + (lay.steep ? '\n' + t('model.ramp.steep') : lay.innerSteep ? '\n' + t('model.ramp.inner.steep') : '') };
          return;
        }
        o.hud = { p: R.hover, text: t(lay.pieces.filter((x) => x.kind === 'flight').length === 1 ? 'model.ramp.hud.one' : 'model.ramp.hud', { run: L(lay.run), slope: '1:' + Math.round(lay.slope * 10) / 10, n: lay.pieces.filter((x) => x.kind === 'flight').length }) + (lay.steep ? '\n' + t('model.ramp.steep') : '') };
      }
    },
    pick(key) {
      const k = A.kb();
      const f = R.floors.find((x) => k + x.id === key);
      if (f) return { kind: 'drawnfloor', guid: f.guid, label: t(nameOf(f)) };
      const ff = FL.pick(key);
      if (ff) return ff;
      const r = R.ramps.find((x) => k + x.id === key || x.parts.some((p) => k + p === key));
      return r ? { kind: 'ramp', guid: r.guid, label: t('model.ramp') } : null;
    },
    props(items, kit) {
      const F = kit.len || L;   // 0.13 MU.3: the picked element's own units
      if (items.length !== 1) return null;
      const it = items[0];
      if (it.kind === 'floorfalls') { const f = R.floors.find((x) => x.guid === it.guid); if (!f) return null; FL.props(f, kit); return { title: t('falls.element') }; }
      if (it.kind === 'drawnfloor') {
        const f = R.floors.find((x) => x.guid === it.guid);
        if (!f) return null;
        const run = (ch) => A.commit(changeDrawnFloor(f.guid, ch), kit.one(t(nameOf(f))));
        if (f.fa) {   // 0.12.1 DOME.20: a raised or sunk area
          const area0 = (ch) => A.commit(changeFloorArea(f.guid, ch), kit.one(t(nameOf(f))));
          const sgn = f.fa.step > 0 ? 1 : -1;
          kit.field(t('model.fa.dir'), kit.select([['sunk', t('model.fa.dir.sunk')], ['raised', t('model.fa.dir.raised')]], sgn > 0 ? 'raised' : 'sunk', 'data-mp-fadir', (v) => area0({ step: (v === 'raised' ? 1 : -1) * Math.abs(f.fa.step) })));
          kit.field(t('model.fa.by'), kit.lenInput(Math.abs(f.fa.step), 'data-mp-faby', (mm) => area0({ step: sgn * Math.abs(mm) }), { min: 1 }));
        }
        A.ask('drawnFloorFrame', f, kit, run);   // 0.12 DOME.30: Construction (floor-frame-ui.js)
        A.ask('drawnFloorType', f, kit, run);   // 0.10 BK.24 (bk-r3-types-10): the floor's layered type (element-types-ui.js)
        kit.field(t('model.fl.kind'), kit.select([['concrete', t('model.floor.concrete')], ['wood', t('model.floor.wood')]], f.kind, 'data-mp-flkind', (v) => run({ kind: v })));
        if (!f.fa) kit.field(t('model.fl.use'), kit.select([['floor', t('model.fl.use.floor')], ['landing', t('model.fl.use.landing')], ['roof', t('model.fl.use.roof')]], f.use, 'data-mp-fluse', (v) => run({ use: v })));
        kit.field(t('model.fl.thick'), kit.lenInput(f.thickness, 'data-mp-flthick', (mm) => run({ thickness: mm }), { min: 10 }));
        if (!f.fa) kit.field(t('model.fl.top'), kit.lenInput(f.offset, 'data-mp-fltop', (mm) => run({ offset: mm }), { any: true }));
        else {
          const host = R.floors.find((x) => x.guid === f.fa.host) || (A.S.data.derived?.floors || []).find((x) => x.guid === f.fa.host);
          kit.field(t('model.fa.edge'), kit.lenInput(f.fa.edge, 'data-mp-faedge', (mm) => A.commit(changeFloorArea(f.guid, { edge: mm }), kit.one(t(nameOf(f)))), { min: 3 }));
          kit.rows.push(el('dt', {}, t('model.fa.cutfrom')), el('dd', { 'data-mp-fahost': '' }, t(host ? 'model.fa.cutfrom.yes' : 'model.fa.cutfrom.gone')));
          // a guard round the edge, as a rail or a half wall (the Rail or half wall tool's own elements): round the area's surface when raised, round the pit at the floor's when sunk
          const ring = [...f.points, f.points[0]], base = Math.max(f.offset, f.fa.hostTop), storey = A.S.data.levels.find((l) => l.id === f.storey)?.guid;
          kit.field(t('model.fa.guard'), el('span', {},
            kit.button(t('model.fa.guard.rail'), 'data-mp-farail', () => A.commit(placeRailing({ level: storey, points: ring, base, kind: 'guard' }), { label: t('res.rail.guard'), verb: t('model.verb.placed') })), ' ',
            kit.button(t('model.hw'), 'data-mp-fahalf', () => A.commit(placeHalfWall({ level: storey, points: ring, base, height: HALF_DEFAULTS.height }), { label: t('model.hw'), verb: t('model.verb.placed') }))));
        }
        kit.rows.push(el('dt', {}, t('model.fl.areaname')), el('dd', { 'data-mp-flarea': '' }, fmtArea(f.area - f.openings.reduce((s, o) => s + area(o.points), 0), A.units())));
        kit.rows.push(el('dt', {}, t('model.fl.corners')), el('dd', { 'data-mp-flcorners': '' }, String(f.points.length)));   // 0.12.1 DOME.13
        if (f.points.length > 4) {   // many short edges (the Dome's floors): drop corners within a tolerance; nothing changes until asked
          const go = kit.button(t('model.fl.simplify.go'), 'data-mp-flsimp', () => {
            const pts = simplify(f.points, R.simpTol);
            if (pts.length >= f.points.length) { A.host.status(t('model.fl.simplify.none', { tol: F(R.simpTol) })); return; }
            const pr = outlineProblem(pts, f.points, f.openings);
            if (pr) { A.host.status(t(pr), true); return; }
            A.host.status(t('model.fl.simplify.done', { from: f.points.length, to: pts.length, tol: F(R.simpTol) }));
            A.commit(reshapeDrawnFloor(f.guid, pts), kit.one(t('model.fl.drawn')));
          });
          go.setAttribute('data-bs-toggle', 'tooltip'); go.setAttribute('title', t('model.fl.simplify.tip'));
          kit.field(t('model.fl.simplify'), kit.lenInput(R.simpTol, 'data-mp-flsimptol', (mm) => { if (mm > 0) R.simpTol = mm; }, { min: 1 }), go);
        }
        kit.field(t('model.fl.openings'), kit.button(t('model.fl.addhole'), 'data-mp-flhole', () => { A.setTool('drawfloor'); R.holeFor = f.guid; hintNow(); }));
        kit.field(t('model.fa.mode'), kit.button(t('model.fa.add'), 'data-mp-faadd', () => { R.fl.use = 'area'; R.fl.thickness = 0; A.setTool('drawfloor'); bindRows(); hintNow(); }));
        f.openings.forEach((o, i) => kit.field(t('model.fl.openingn', { n: i + 1, a: fmtArea(area(o.points), A.units()) }), kit.button(t('model.fl.delhole'), 'data-mp-fldelhole', () => A.commit(removeFloorOpenings([o.guid]), kit.one(t('model.fl.opening'))))));
        FL.props(f, kit);   // 0.14 MW.152
        return { title: t(nameOf(f)) };
      }
      if (it.kind === 'ramp') {
        const r = R.ramps.find((x) => x.guid === it.guid);
        if (!r) return null;
        const run = (ch) => A.commit(changeRamp(r.guid, ch), kit.one(t('model.ramp')));
        const cv = r.shape === 'curved';
        const above = A.S.data.levels[A.S.data.levels.findIndex((l) => l.id === r.storey) + 1];
        if (cv) kit.rows.push(el('dt', {}, t('model.ramp.shape')), el('dd', { 'data-mp-rpshape': '' }, t('model.ramp.shape.curved')));   // 0.12.1 DOME.13
        kit.field(t('model.ramp.reshape'), kit.select([['straight', t('model.ramp.shape.straight')], ['curved', t('model.ramp.shape.curved')]], r.shape, 'data-mp-rpshapesel', (v) => { const ch = reshapeRamp(r, v); if (ch) run(ch); }));   // 0.12.1 DOME.13: a straight ramp down becomes a curved one that takes less floor, and back
        kit.field(t('model.ramp.width'), kit.lenInput(r.width, 'data-mp-rpwidth', (mm) => run({ width: mm }), { min: 300 }));
        if (cv) {
          kit.field(t('model.ramp.radius'), kit.lenInput(r.radius, 'data-mp-rpradius', (mm) => run({ radius: mm }), { min: 100 }));
          kit.field(t('model.ramp.dir'), kit.select([['ccw', t('model.ramp.dir.ccw')], ['cw', t('model.ramp.dir.cw')]], r.dir, 'data-mp-rpdir', (v) => run({ dir: v })));
        }
        kit.field(t('model.ramp.top'), kit.select([['level', t('model.ramp.top.level')], ['rise', t('model.ramp.top.rise')]], r.topLevel ? 'level' : 'rise', 'data-mp-rptop', (v) => run(v === 'level' && above ? { topLevel: above.guid } : { topLevel: '', rise: r.riseUsed })));
        kit.field(t('model.ramp.rise'), kit.lenInput(r.riseUsed, 'data-mp-rprise', (mm) => run({ topLevel: '', rise: mm }), { min: 10 }));
        kit.field(t('model.ramp.by'), kit.select([['slope', t('model.ramp.by.slope')], cv ? ['angle', t('model.ramp.by.angle')] : ['length', t('model.ramp.by.length')]], r.mode, 'data-mp-rpby', (v) => run({ mode: v, length: r.runUsed, sweep: r.sweepUsed })));
        if (r.mode === 'slope') {
          const sl = el('input', { type: 'text', className: 'bc-input', value: '1:' + r.slope, 'data-mp-rpslope': '', size: 6 });
          sl.addEventListener('change', () => { const v = Number(String(sl.value).replace(/^\s*1\s*:\s*/, '')); if (v >= 1 && v <= 50) run({ slope: v }); else { A.host.status(t('model.err.ramp.slope'), true); sl.value = '1:' + r.slope; } });
          kit.field(t('model.ramp.slope'), sl);
        } else if (cv) {
          const an = el('input', { type: 'text', className: 'bc-input', value: String(Math.round(r.sweepUsed * 1000) / 1000), 'data-mp-rpangle': '', size: 8 });
          an.addEventListener('change', () => { const v = Number(String(an.value).replace(/°/g, '')); if (v > 0 && v <= 1440) run({ sweep: v }); else { A.host.status(t('model.err.ramp.angle'), true); an.value = String(Math.round(r.sweepUsed * 1000) / 1000); } });
          kit.field(t('model.ramp.angle'), an, el('span', { className: 'bc-sub' }, ' °'));
        } else kit.field(t('model.ramp.length'), kit.lenInput(r.runUsed, 'data-mp-rplength', (mm) => run({ length: mm }), { min: 300 }));
        const lay = rampLayout(r, r.riseUsed), flights = lay.pieces?.filter((x) => x.kind === 'flight').length || 0;
        if (cv) {
          const inner = '1:' + Math.round((lay.innerSlope || r.innerSlope) * 10) / 10;
          kit.rows.push(el('dt', {}, t('model.ramp.run')), el('dd', { 'data-mp-rprun': '' }, t(flights === 1 ? 'model.ramp.runtext.curve.one' : 'model.ramp.runtext.curve', { run: F(r.runUsed), n: flights, slope: '1:' + Math.round(r.slope * 10) / 10, inner })));
          kit.rows.push(el('dt', {}, t('model.ramp.innerslope')), el('dd', { 'data-mp-rpinner': '' }, inner));
          if (lay.innerSteep && !r.steep) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-rpinnersteep': '' }, t('model.ramp.inner.steep')));
        } else kit.rows.push(el('dt', {}, t('model.ramp.run')), el('dd', { 'data-mp-rprun': '' }, t(flights === 1 ? 'model.ramp.runtext.one' : 'model.ramp.runtext', { run: F(r.runUsed), n: flights, slope: '1:' + Math.round(r.slope * 10) / 10 })));
        if (r.steep && !r.kind) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-rpsteep': '' }, t('model.ramp.steep')));
        if (!cv) rampRulesRows(r, lay, kit, run);   // 0.14 MW.344
        {   // 0.12.1 DOME.20: the cut in the floors above
          const box = el('input', { type: 'checkbox', checked: !!r.cut, 'data-mp-rpcut': '' });
          box.addEventListener('change', () => run({ cut: box.checked }));
          kit.field(t('model.ramp.cut'), el('label', {}, box, ' ' + t('model.ramp.cut.on')));
          if (r.cut) {
            kit.field(t('model.ramp.headroom'), kit.lenInput(r.headroom, 'data-mp-rpheadroom', (mm) => run({ headroom: mm }), { min: 100 }));
            const n = new Set(R.cuts.filter((c) => c.owner === r.guid).map((c) => c.host)).size;
            kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', 'data-mp-rpcuts': '' }, t(n ? 'model.ramp.cut.n' : 'model.ramp.cut.none', { n }) + ' ' + t('model.ramp.headroom.tip')));
          }
        }
        return { title: t('model.ramp') };
      }
      return null;
    },
    remove(items) {
      const fl = items.filter((x) => x.kind === 'drawnfloor').map((x) => x.guid), rp = items.filter((x) => x.kind === 'ramp').map((x) => x.guid);
      const ops = [...FL.removeOp(items), fl.length && removeDrawnFloors(fl), rp.length && removeRamps(rp)].filter(Boolean);
      return (ed) => { let r = null; for (const o of ops) { const r2 = o(ed); r = r ? { ...r2, journal: A.mergeJournals(r.journal, r2.journal) } : r2; } return r || { id: null, ids: [] }; };
    },
  });
  onRules(() => { applyRampPack(); });   // MW.1084
  mountRampGrips(modelUi, R);   // 0.14 MW.344
  mountFloorGrips(modelUi, R);   // 0.12.1 DOME.13: after the floors' own extension, so its picks and plan symbols come first
  if (typeof window !== 'undefined') window.bimcraftFloors = { state: R };   // for tests
  return { state: R };
}
