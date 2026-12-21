/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-turn.js — a plan view turned on the page (MW.246). No DOM: tools/bimcraft-test/plan-turn-test.mjs runs it in Node.
 *
 * The model never moves. A view carries turnBy ('' as modeled | 'north' | 'angle' | 'wall') and turnDeg; the turn T (degrees,
 * counter-clockwise on the page, about the plan's origin) takes plan millimetres to PAGE axes: page = R(T) · plan.
 *   The screen (model-planview.js) applies it in toScreen / fromCanvas, so tools, snaps and picking work in plan millimetres.
 *   Paper and CAD files (model-pdf.js, res-sheets.js, plan-cad.js) draw turnScene(scene): the same scene in page axes.
 * Text: the plan scene already holds each text's rotation so that, turned by T, it is level or reads from the bottom or the right.
 * Crop: a view keeps it as centre (in plan axes) and size; on the page its sides run with the page (viewCrop / storedCrop), so a
 * crop stays on the same part of the building when the turn changes, and a view not turned keeps exactly the rectangle it had.
 */
const RAD = Math.PI / 180, EPS = 1e-9;
export const TURN_BY = ['', 'north', 'angle', 'wall'];

/** Degrees in (-180, 180], rounded to 1e-9 so a turn asked for twice is the same number. */
export function normDeg(d) {
  let a = Number(d) % 360;
  if (!Number.isFinite(a)) return 0;
  if (a <= -180 + EPS) a += 360; else if (a > 180 + EPS) a -= 360;
  const r = Math.round(a * 1e9) / 1e9;
  return r === 0 ? 0 : r;
}
/** cos and sin of a turn, exact at the quarter turns. */
function cs(deg) {
  const a = normDeg(deg);
  if (a === 0) return [1, 0];
  if (a === 90) return [0, 1];
  if (a === 180) return [-1, 0];
  if (a === -90) return [0, -1];
  return [Math.cos(a * RAD), Math.sin(a * RAD)];
}
/** A point or direction of the plan → page axes. */
export function turnPt(p, T) { if (!T) return [p[0], p[1]]; const [c, s] = cs(T); return [c * p[0] - s * p[1], s * p[0] + c * p[1]]; }
/** Page axes → plan. */
export function unturnPt(p, T) { if (!T) return [p[0], p[1]]; const [c, s] = cs(T); return [c * p[0] + s * p[1], -s * p[0] + c * p[1]]; }

/** A direction of writing (degrees) brought to (-90, 90]: it reads from the bottom of the page or from its right side. */
export function upright(deg) {
  let a = normDeg(deg);
  if (a > 90 + 1e-6) a -= 180; else if (a <= -90 + 1e-6) a += 180;
  return normDeg(a);
}
/**
 * The rotation (degrees, in PLAN axes) a text is given so it reads well once the view is turned by T. A text that was level
 * stays level on the page; one written along something (rot not 0, or `along`) turns with it and is kept upright.
 */
export function textRot(rot, T, along = false) {
  if (!T) return rot || 0;
  return normDeg((along || (rot || 0) !== 0 ? upright((rot || 0) + T) : 0) - T);
}

/** The turn that puts true north up the page. `north` = true north as [x, y] in the plan; null = 0. */
export function northTurn(north) {
  if (!north || !(Math.hypot(north[0], north[1]) > EPS)) return 0;
  return normDeg(90 - Math.atan2(north[1], north[0]) / RAD);
}
/** The project's true north angle: degrees counter-clockwise from the plan's +Y. */
export const northAngle = (north) => normDeg(-northTurn(north));
/** True north in the plan for an angle counter-clockwise from +Y. */
export const northOfAngle = (deg) => turnPt([0, 1], deg);

/** The turn that makes the line a → b level: the smaller of the two ways, in (-90, 90]. */
export function squareTurn(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (!(Math.hypot(dx, dy) > EPS)) return 0;
  return upright(-Math.atan2(dy, dx) / RAD);
}

/** A view's turn in degrees. view = { turnBy, turnDeg }; north = true north in this plan ([x, y]) or null. */
export function viewTurn(view, north = null) {
  const by = view?.turnBy || '';
  if (by === 'north') return northTurn(north);
  return by ? normDeg(view.turnDeg) : 0;
}
/** { turnBy, turnDeg } cleaned (what a view, template or copy keeps). */
export function cleanTurn(v) {
  const turnBy = TURN_BY.includes(v?.turnBy) ? v.turnBy : '';
  return { turnBy, turnDeg: turnBy === 'angle' || turnBy === 'wall' ? normDeg(v?.turnDeg) : 0 };
}

const around = (c, w, h) => [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
/** A kept crop [x0, y0, x1, y1] → the rectangle on the page (page axes), same size, around the same place in the building. */
export function viewCrop(crop, T) {
  if (!crop || !T) return crop || null;
  return around(turnPt([(crop[0] + crop[2]) / 2, (crop[1] + crop[3]) / 2], T), crop[2] - crop[0], crop[3] - crop[1]);
}
/** A rectangle drawn on the page (page axes) → what the view keeps. */
export function storedCrop(rect, T) {
  if (!rect || !T) return rect || null;
  return around(unturnPt([(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], T), rect[2] - rect[0], rect[3] - rect[1]);
}
/** The rectangle two plan points span on the page (page axes). */
export function pageRect(a, b, T) {
  const p = turnPt(a, T), q = turnPt(b, T);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
}
/** The four corners (plan axes) of a page rectangle, anticlockwise from its lower left. */
export function rectCorners(r, T) {
  return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map((p) => unturnPt(p, T));
}

// ------------------------------------------------------------------------------------------------ the turn tools follow
let active = 0;
/** The turn of the plan on screen (model-planview.js sets it): ortho, angle steps and typed angles follow the page's axes. */
export const setActiveTurn = (T) => { active = Number(T) || 0; };
export const activeTurn = () => active;
/** A step typed as dx, dy along the page → plan axes. */
export const pageStep = (d, T = active) => unturnPt(d, T);

// ------------------------------------------------------------------------------------------------ the scene
/** The plan scene's texts given the rotations that read well at turn T (symbols' texts and the labels). Copies, never in place. */
export function uprightScene(scene, T) {
  if (!T) return scene;
  const fix = (t) => ({ ...t, rot: textRot(t.rot, T, t.along) });
  scene.symbols = (scene.symbols || []).map((s) => (s.texts?.length ? { ...s, texts: s.texts.map(fix) } : s));
  if (scene.labels) scene.labels = scene.labels.map(fix);
  return scene;
}

/** A north arrow for a view: strokes and the letter's place in a unit circle, pointing along `north` (page axes). */
export function northArrow(north) {
  const l = Math.hypot(north[0], north[1]) || 1, u = [north[0] / l, north[1] / l], n = [-u[1], u[0]];
  const P = (a, b) => [u[0] * a + n[0] * b, u[1] * a + n[1] * b];
  return { shaft: [P(-1, 0), P(1, 0)], head: [P(1, 0), P(0.35, 0.34), P(0.35, -0.34)], letter: P(1.5, 0) };
}

const turned = new WeakMap();
/**
 * The scene in page axes: every coordinate turned by scene.turn, every angle with it. What is already in page axes (the crop)
 * stays. A scene that is not turned comes back as it is. north: true north as the page shows it (scene.north turned).
 */
export function turnScene(scene) {
  const T = scene?.turn || 0;
  if (!T) return scene;
  const done = turned.get(scene);
  if (done) return done;
  const [c, s] = cs(T), r = T * RAD;
  const pt = (p) => (p ? [c * p[0] - s * p[1], s * p[0] + c * p[1]] : p);
  const pts = (a) => (a ? a.map(pt) : a);
  /** a flat x, y, x, y… list, in its own kind of array */
  const flat = (a) => {
    if (!a) return a;
    const o = ArrayBuffer.isView(a) ? new Float64Array(a.length) : new Array(a.length);
    for (let i = 0; i + 1 < a.length; i += 2) { const x = a[i], y = a[i + 1]; o[i] = c * x - s * y; o[i + 1] = s * x + c * y; }
    return o;
  };
  const seg4 = (l) => [...pt([l[0], l[1]]), ...pt([l[2], l[3]])];
  const arc = (a) => ({ ...a, c: pt(a.c), a0: a.a0 + r, a1: a.a1 + r });
  const wall = (w) => ({
    ...w, ...(w.poly ? { poly: pts(w.poly) } : {}), ...(w.pieces ? { pieces: w.pieces.map(pts) } : {}),
    ...(w.layers ? { layers: w.layers.map((l) => ({ ...l, polys: (l.polys || []).map(pts), hatch: flat(l.hatch || []) })) } : {}),
    ...(w.boundaries ? { boundaries: w.boundaries.map((b) => ({ ...b, paths: (b.paths || []).map(pts) })) } : {}),
  });
  const bucket = (b) => ({ ...b, segs: flat(b.segs), ...(b.loops ? { loops: b.loops.map(flat) } : {}), ...(b.pts ? { pts: pts(b.pts) } : {}) });
  const symbol = (x) => {
    const o = { ...x };
    for (const k of ['lines', 'thin', 'dashed']) if (x[k]) o[k] = x[k].map(seg4);
    for (const k of ['solid', 'fill']) if (x[k]) o[k] = x[k].map(pts);
    if (x.poly) o.poly = pts(x.poly);
    if (x.box) { const q = [[x.box[0], x.box[1]], [x.box[2], x.box[1]], [x.box[2], x.box[3]], [x.box[0], x.box[3]]].map(pt); o.box = [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))]; if (!o.poly) o.poly = q; }
    if (x.arcs) o.arcs = x.arcs.map(arc);
    if (x.texts) o.texts = x.texts.map((t) => ({ ...t, p: pt(t.p), rot: normDeg((t.rot || 0) + T) }));
    return o;
  };
  const prim = (p) => {
    if (p.t === 'poly') return { ...p, pts: pts(p.pts) };
    if (p.t === 'arc') return arc(p);
    return { ...p, at: pt(p.at), rot: (p.rot || 0) + r };   // sym and text: their offsets are in paper mm along rot
  };
  const out = { ...scene, turn: 0, turned: T };
  if (scene.walls) out.walls = scene.walls.map(wall);
  if (scene.through) out.through = scene.through.map(wall);
  if (scene.wallEdges) out.wallEdges = scene.wallEdges.map(pts);
  for (const k of ['cut', 'below', 'above']) if (scene[k]) out[k] = scene[k].map(bucket);
  if (scene.symbols) out.symbols = scene.symbols.map(symbol);
  if (scene.rooms) out.rooms = scene.rooms.map((x) => ({ ...x, ...(x.poly ? { poly: pts(x.poly) } : {}), ...(x.at ? { at: pt(x.at) } : {}) }));
  if (scene.dims) out.dims = scene.dims.map((d) => ({ ...d, a: pt(d.a), b: pt(d.b), ...(d.witnesses ? { witnesses: pts(d.witnesses) } : {}) }));
  if (scene.annos) out.annos = scene.annos.map((a) => ({ ...a, prims: (a.prims || []).map(prim), pick: (a.pick || []).map(seg4) }));
  if (scene.grids) out.grids = scene.grids.map((x) => ({ ...x, a: pt(x.a), b: pt(x.b) }));
  if (scene.heads) out.heads = scene.heads.map((x) => ({ ...x, at: pt(x.at), dir: pt(x.dir) }));   // MW.698: the heads stay upright
  const turnPattern = (x) => ({ ...x, origin: pt(x.origin), angle: x.angle + T, families: x.families.map((f) => { const [px, py] = pt([f.x, f.y]); return { ...f, angle: f.angle + T, x: px, y: py }; }) });
  if (scene.drafting) out.drafting = scene.drafting.map((d) => ({ ...d, ...(d.lines ? { lines: d.lines.map(pts) } : {}), ...(d.rings ? { rings: d.rings.map(pts) } : {}), ...(d.segs ? { segs: flat(d.segs) } : {}), ...(d.arc ? { arc: arc(d.arc) } : {}), ...(d.spline ? { spline: { ...d.spline, ctrl: pts(d.spline.ctrl), fit: pts(d.spline.fit) } } : {}), ...(d.placed ? { placed: { origin: pt(d.placed.origin), angle: d.placed.angle + T } } : {}), ...(d.place ? { place: turnPattern(d.place) } : {}), ...(d.plain ? { plain: turnPattern(d.plain) } : {}) }));
  for (const k of ['underlay', 'trace']) if (scene[k]?.segs) out[k] = { ...scene[k], segs: flat(scene[k].segs) };
  if (scene.labels) out.labels = scene.labels.map((l) => ({ ...l, p: pt(l.p), rot: normDeg((l.rot || 0) + T) }));
  if (scene.cloud?.xy) out.cloud = { ...scene.cloud, xy: flat(scene.cloud.xy) };
  if (scene.north) out.north = pt(scene.north);
  if (scene.fills) out.fills = scene.fills.map((f) => ({ ...f, poly: pts(f.poly), holes: (f.holes || []).map(pts) }));   // MW.1024: color fill
  if (scene.sunShadow) out.sunShadow = { ...scene.sunShadow, pieces: scene.sunShadow.pieces.map(pts), holes: (scene.sunShadow.holes || []).map(pts) };   // MW.320
  turned.set(scene, out);
  return out;
}
/** A picture's matrix (pixels → plan mm) → pixels → page mm. */
export function turnMatrix(m, T) {
  if (!T) return m;
  const a = turnPt([m[0], m[1]], T), b = turnPt([m[2], m[3]], T), t = turnPt([m[4], m[5]], T);
  return [a[0], a[1], b[0], b[1], t[0], t[1]];
}

// ------------------------------------------------------------------------------- a placed view turned on its sheet (MW.669)
const MM_PT = 25.4 / 72;
/** The upright room a w × h rectangle takes once turned T degrees. → { w, h }. */
export function turnedSize(w, h, T) { const [c, s] = cs(T); return { w: Math.abs(w * c) + Math.abs(h * s), h: Math.abs(w * s) + Math.abs(h * c) }; }
/** Sheet items (res-sheets.js: line / fill / clip / image / text, paper mm) turned T degrees counter-clockwise about `at`. The view itself is
 *  not changed: only what is already drawn moves. A text that would read upside down is written the other way about, in the same place. */
export function turnSheetItems(items, at, T) {
  if (!normDeg(T)) return items;
  const pt = (p) => { const q = turnPt([p[0] - at[0], p[1] - at[1]], T); return [q[0] + at[0], q[1] + at[1]]; };
  const quarter = normDeg(T) % 90 === 0;
  return items.map((it) => {
    if (it.t === 'line') return { ...it, pts: it.pts.map(pt) };
    if (it.t === 'fill') return { ...it, polys: it.polys.map((p) => p.map(pt)) };
    if (it.t === 'clip') {
      const [x0, y0, x1, y1] = it.rect, poly = (it.poly || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]).map(pt), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      const out = { ...it, rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
      if (quarter && !it.poly) delete out.poly; else out.poly = poly;   // a quarter turn keeps the crop a rectangle
      return out;
    }
    if (it.t === 'image') { const m = turnMatrix(it.m.slice(0, 4).concat(0, 0), T), o = pt([it.m[4], it.m[5]]); return { ...it, m: [m[0], m[1], m[2], m[3], o[0], o[1]] }; }
    if (it.t === 'text') {
      let [x, y] = pt([it.x, it.y]), deg = normDeg((it.rot || 0) / RAD + T), align = it.align;
      const read = upright(deg);
      if (normDeg(read - deg)) {   // half a turn about the letters' own middle: the baseline moves by their height, left and right change places
        const h = 0.7 * it.size * MM_PT;
        x -= Math.sin(deg * RAD) * h; y += Math.cos(deg * RAD) * h;
        if (align === 'left') align = 'right'; else if (align === 'right') align = 'left';
        deg = read;
      }
      return { ...it, x, y, rot: deg * RAD, ...(align ? { align } : {}) };
    }
    return it;
  });
}
