/* SPDX-License-Identifier: Apache-2.0 */
// snap-test.mjs: the one snap list (0.12.2 FX.718): node bin/test-bimcraft.mjs --snap
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function snapMode({ APP, ROOT }) {
  const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
  const core = await imp('snap-core.js'), tools = await imp('model-tools.js'), feats = await imp('snap-feats.js');
  const { snapPoint } = tools;
  let pass = 0, fail = 0;
  const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const reset = () => core.setCurrent(core.effective(null, null));
  const withSet = (app, studio) => core.setCurrent(core.effective(app, studio));
  const H = { a: [0, 0], b: [6000, 0], t: 200 }, V = { a: [3000, -2000], b: [3000, 3000], t: 200 };
  const tol = 150;
  console.log('== snap: defaults and kinds');
  reset();
  let r = snapPoint([3020, 10], { walls: [H, V] }, { tol });
  ok(r.kind === 'int' && near(r.p[0], 3000) && near(r.p[1], 0), 'wall to wall: the centre lines cross → int at the crossing', JSON.stringify(r));
  r = snapPoint([3100, 100], { walls: [H, V] }, { tol });
  ok(r.kind === 'int' && near(r.p[0], 3100) && near(r.p[1], 100), 'face to face crossing → int on the faces', JSON.stringify(r));
  r = snapPoint([10, 5], { walls: [H, V] }, { tol });
  ok(r.kind === 'end', 'a wall end still wins over everything', r.kind);
  r = snapPoint([3000, 3020], { walls: [H, V] }, { tol });
  ok(r.kind === 'end', 'ends first', r.kind);
  // perpendicular from a point to a slanted wall
  const S = { a: [0, 1000], b: [4000, 3000], t: 200 };
  const from = [2000, 0], u = [4000 / Math.hypot(4000, 2000), 2000 / Math.hypot(4000, 2000)];
  const s0 = (from[0] - 0) * u[0] + (from[1] - 1000) * u[1], foot = [0 + u[0] * s0, 1000 + u[1] * s0];
  r = snapPoint([foot[0] + 30, foot[1] - 20], { walls: [S] }, { tol, from });
  ok(r.kind === 'perp' && near(r.p[0], foot[0], 0.5) && near(r.p[1], foot[1], 0.5), 'perpendicular: the foot on the slanted wall', JSON.stringify(r));
  const sq = (r.p[0] - from[0]) * u[0] + (r.p[1] - from[1]) * u[1];
  ok(Math.abs(sq) < 0.01, 'the line from the last point to the foot is square to the wall');
  r = snapPoint([2500, 50], { walls: [H] }, { tol, from: [2500, 3000] });
  ok(r.kind === 'perp' && near(r.p[0], 2500) && near(r.p[1], 0), 'perpendicular from above to a horizontal wall centre line', JSON.stringify(r));
  r = snapPoint([2500, 50], { walls: [H] }, { tol });
  ok(r.kind !== 'perp', 'no perpendicular without a last point');
  // element points
  const list = feats.featPoints({
    columns: [{ storey: 1, at: [1000, 1000], width: 400, depth: 400, angle: 0 }],
    walls: [{ guid: 'w', storey: 1, a: [0, 0], b: [6000, 0], t: 200 }], openings: [{ wallGuid: 'w', offset: 1000, width: 900 }],
    beams: [{ storey: 1, a: [0, 0], b: [4000, 0] }], floors: [{ storey: 1, points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]] }],
    lines: [{ storey: 1, pts: [[0, 0], [100, 100]], closed: false }, { storey: 2, pts: [[0, 0], [9, 9]] }],
  }, 1);
  const by = (k, w) => list.filter((f) => f.kind === k && f.what === w);
  ok(by('centre', 'column').length === 1 && by('end', 'column').length === 4, 'a column: one centre, four corners');
  ok(by('edge', 'opening').length === 4 && by('centre', 'opening').length === 1, 'a door or window: four edge points (two faces), one centre');
  ok(near(by('centre', 'opening')[0].p[0], 1450) && near(by('centre', 'opening')[0].p[1], 0), 'the opening centre is at its middle on the wall line', JSON.stringify(by('centre', 'opening')));
  ok(by('end', 'beam').length === 2 && by('mid', 'beam').length === 1, 'a beam: two ends and a middle');
  ok(by('end', 'floor').length === 4 && by('mid', 'floor').length === 4, 'a floor: four corners and four edge middles');
  ok(by('end', 'line').length === 2 && by('mid', 'line').length === 1 && !list.some((f) => f.p[0] === 9), 'a drafting line: ends and the middle; another level\'s line not offered');
  r = snapPoint([1010, 995], { walls: [], feats: list }, { tol });
  ok(r.kind === 'end' || r.kind === 'centre', 'feature points snap');
  r = snapPoint([1005, 1003], { walls: [], feats: list.filter((f) => f.kind === 'centre') }, { tol });
  ok(r.kind === 'centre' && near(r.p[0], 1000), 'column centre → centre');
  console.log('== snap: scan wall faces');
  const sf = await imp('scan-faces.js');
  const xy = [];
  for (const x of [0, 200]) for (let y = 0; y <= 4000; y += 15) xy.push(x + (y % 3) - 1, y);   // a wall seen from both sides, 200 mm thick
  for (let x = 700; x <= 2000; x += 25) for (let y = 500; y <= 1800; y += 25) xy.push(x, y);    // a filled table top: no line
  const faces = sf.scanFaces(Float64Array.from(xy), xy.length / 2);
  ok(faces.length === 2 && faces.every((f) => Math.abs(f.a[0] - f.b[0]) < 1) && near(Math.min(...faces.map((f) => f.a[0])), 0, 2) && near(Math.max(...faces.map((f) => f.a[0])), 200, 2), 'both faces of a thick wall, none from a filled blob', JSON.stringify(faces));
  const stray = [60, 3000];
  const ctx = { nearest: (p, t) => [[0, 2000], [200, 2000], stray].filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= t).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0] || null,
    faceAt: (p, t) => { const f = sf.nearestFace(faces, p[0], p[1], t); return f ? { p: f.p, d: f.d, off: (q) => sf.offFace(f.face, q) } : null; } };
  r = snapPoint([30, 2010], ctx, { tol });
  ok(r.kind === 'scanface' && near(r.p[0], 0, 2) && near(r.p[1], 2010, 0.5), 'on a fitted face: the face line, ahead of its points', JSON.stringify(r));
  r = snapPoint([55, 3000], ctx, { tol });
  ok(r.kind === 'cloud' && near(r.p[0], 60), 'a single point clear of the face is still caught', JSON.stringify(r));
  ok(core.RANK.scanface < core.RANK.cloud && core.RANK.scanface > core.RANK.perp, 'ranked just above the scanned point');
  withSet({ kinds: { scanface: false } }, null);
  r = snapPoint([30, 2010], ctx, { tol });
  ok(r.kind === 'cloud', 'face snap switched off: the point again', r.kind);
  reset();
  console.log('== snap: settings');
  withSet({ kinds: { perp: false } }, null);
  r = snapPoint([2500, 50], { walls: [H] }, { tol, from: [2500, 3000] });
  ok(r.kind !== 'perp', 'perpendicular off: never offered', r.kind);
  withSet({ kinds: { int: false } }, null);
  r = snapPoint([3050, 60], { walls: [H, V] }, { tol });
  ok(r.kind !== 'int', 'intersections off', r.kind);
  withSet({ kinds: { on: false } }, null);
  r = snapPoint([1500, 50], { walls: [H] }, { tol });
  ok(r.kind === 'free', 'nearest off: a free point on the wall', r.kind);
  withSet({ obj: false }, null);
  r = snapPoint([10, 5], { walls: [H] }, { tol });
  ok(r.kind === 'free', 'OBJ off: even a wall end does not snap', r.kind);
  r = snapPoint([2000, 30], { walls: [], points: [[2010, 20]] }, { tol });
  ok(r.kind === 'end', 'OBJ off: the chain being drawn still closes on its first point', r.kind);
  withSet({ kinds: { end: false } }, null);
  r = snapPoint([10, 5], { walls: [H] }, { tol });
  ok(r.kind !== 'end', 'endpoints off', r.kind);
  reset();
  // angle step and length step
  const from0 = [0, 0], at = (deg, len = 3000) => [len * Math.cos(deg * Math.PI / 180), len * Math.sin(deg * Math.PI / 180)];
  r = snapPoint(at(37), {}, { tol, from: from0 });
  ok(r.kind !== 'angle', '37 degrees is not within 3 of a 15 step');
  withSet({ angle: 5 }, null);
  r = snapPoint(at(34), {}, { tol, from: from0 });
  ok(r.kind === 'angle' && near(r.angle, 35), 'angle step 5: 34 degrees → 35', JSON.stringify(r));
  withSet({ angle: 0 }, null);
  r = snapPoint(at(15.5), {}, { tol, from: from0 });
  ok(r.kind === 'free', 'angle step off: no pull', r.kind);
  withSet({ angle: 22.5 }, null);
  r = snapPoint(at(22), {}, { tol, from: from0 });
  ok(r.kind === 'angle' && near(r.angle, 22.5), 'angle step 22.5', JSON.stringify(r));
  withSet({ steps: false }, null);
  r = snapPoint(at(15.2, 3003), {}, { tol, from: from0, round: 10 });
  ok(r.kind === 'free' && !near(Math.hypot(...r.p) % 10, 0, 1e-6), 'steps off: no angle pull and no rounding');
  withSet({ length: 50 }, null);
  r = snapPoint(at(0, 3027), {}, { tol, from: from0, round: 10 });
  ok(near(Math.hypot(...r.p), 3050, 0.01), 'length step 50: 3027 → 3050', String(Math.hypot(...r.p)));
  withSet({ length: 0 }, null);
  r = snapPoint(at(0, 3027), {}, { tol, from: from0, round: 10 });
  ok(near(Math.hypot(...r.p), 3027, 0.01), 'length step off: not rounded');
  reset();
  r = snapPoint(at(0, 3027), {}, { tol, from: from0, round: 10 });
  ok(near(Math.hypot(...r.p), 3030, 0.01), 'Automatic length: the caller\'s 10 mm');
  withSet({ ortho: true }, null);
  r = snapPoint(at(10, 3000), {}, { tol, from: from0 });
  ok(r.kind === 'ortho' && near(r.angle, 0), 'ortho on: square to the last point');
  r = snapPoint(at(10, 3000), {}, { tol, from: from0, ortho: true });
  ok(r.kind !== 'ortho', 'ortho on + Shift: draws free');
  reset();
  r = snapPoint(at(10, 3000), {}, { tol, from: from0, step: 90 });
  ok(r.kind === 'free', 'a caller\'s own step (90) is kept');
  console.log('== snap: the Studio setting and the app override');
  let e = core.effective(null, null);
  ok(KIND(e), 'defaults: every kind on, angle 15');
  function KIND(x) { return core.KIND_IDS.every((k) => x.kinds[k] === true) && x.angle === 15 && x.track === false && x.length === 'auto' && x.obj && x.steps && !x.ortho; }
  e = core.effective(null, { kinds: { perp: false }, angle: 30, track: true });
  ok(e.kinds.perp === false && e.angle === 30 && e.track === true && e.kinds.end === true, 'the Studio setting changes a fresh app');
  e = core.effective({ kinds: { perp: true }, angle: 45, track: false }, { kinds: { perp: false }, angle: 30, track: true });
  ok(e.kinds.perp === true && e.angle === 45 && e.track === false, 'the app\'s own value wins');
  e = core.effective({ kinds: { perp: 'studio' }, angle: 'studio' }, { kinds: { perp: false }, angle: 30 });
  ok(e.kinds.perp === false && e.angle === 30, '"Use the Studio setting" follows the Studio');
  e = core.effective({ angle: -3, kinds: { end: 'maybe' }, length: -4, obj: 'x' }, { angle: 999, kinds: { end: 3 } });
  ok(e.angle === 15 && e.kinds.end === true && e.length === 'auto' && e.obj === true, 'bad stored values fall back to the defaults');
  ok(core.parseAngle('22,5°') === 22.5 && core.parseAngle('x') === null && core.parseAngle('181') === null && core.parseAngle('0') === 0, 'typed angles');
  const mem = new Map(), stg = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const st = core.store(stg, 'k'); st.set({ a: 1 });
  ok(st.get().a === 1 && core.store({ getItem() { throw new Error('x'); } }, 'k').get() === null, 'storage round trip and a blocked storage never throws');
  reset();
  console.log('== snap: the Wall tool catches location and core lines (MW.1711)');
  const { wallSnapLines } = await imp('wall-snap.js');
  // finish 15, core 90, finish 12 = 117; drawn left to right, outside left: exterior +58.5, core faces +43.5 and -46.5, core centre -1.5
  const layers = [{ t: 15 }, { t: 90, core: true }, { t: 12 }];
  const W = { a: [0, 0], b: [4000, 0], t: 117, extSide: 'left', justification: 'coreExterior', assembly: { layers } };
  const ctxW = (ref, walls = [W]) => ({ walls, wallLines: (w) => wallSnapLines(w, ref) });
  r = snapPoint([10, 55], ctxW('coreExterior'), { tol });
  ok(r.kind === 'end' && near(r.p[0], 0) && near(r.p[1], 43.5) && r.what === 'coreFace', '(a) by core face exterior: the end of its core face, not the finish corner 15 mm away', JSON.stringify(r));
  r = snapPoint([10, 55], ctxW('outside'), { tol });
  ok(near(r.p[1], 58.5) && r.kind === 'end', 'by the exterior face: the face corner', JSON.stringify(r));
  r = snapPoint([10, 45], ctxW('center'), { tol });
  ok(r.kind === 'end' && near(r.p[1], 0), '(a) by centre: the centre end wins', JSON.stringify(r));
  r = snapPoint([10, -55], ctxW('coreInterior'), { tol });
  ok(near(r.p[1], -46.5), 'by core face interior: the inner core face', JSON.stringify(r));
  r = snapPoint([2000, 62], ctxW('outside'), { tol });
  ok(r.kind === 'mid' && near(r.p[0], 2000) && near(r.p[1], 58.5) && r.what === 'faceMid', '(b) the middle of a face', JSON.stringify(r));
  r = snapPoint([2000, -4], ctxW('coreCenter'), { tol: 40 });
  ok(r.kind === 'mid' && near(r.p[1], -1.5) && r.what === 'coreCenter', '(b) the middle of the core centre line', JSON.stringify(r));
  r = snapPoint([1000, 40], ctxW('coreExterior'), { tol });
  ok(r.kind === 'on' && near(r.p[1], 43.5), 'nearest on the core face', JSON.stringify(r));
  r = snapPoint([1000, 55], ctxW('center'), { tol });
  ok(r.kind === 'on' && near(r.p[1], 0), 'drawing by centre: the centre line before a nearer face', JSON.stringify(r));
  r = snapPoint([1000, 40], ctxW('outside'), { tol });
  ok(r.kind === 'on' && near(r.p[1], 58.5), 'drawing by a face: a face before the location line', JSON.stringify(r));
  r = snapPoint([1010, 45], ctxW('coreExterior'), { tol, from: [1010, 2000] });
  ok(r.kind === 'perp' && near(r.p[0], 1010) && near(r.p[1], 43.5), 'perpendicular on the core face', JSON.stringify(r));
  const bare = { a: [0, 0], b: [4000, 0], t: 117, extSide: 'left', justification: 'center', assembly: { layers: [{ t: 117 }] } };
  r = snapPoint([10, 55], ctxW('coreExterior', [bare]), { tol });
  ok(near(r.p[1], 58.5) && !r.what, 'a wall with no core: the core choice falls back to the face', JSON.stringify(r));
  ok(wallSnapLines(bare, 'coreCenter').length === 3, 'a wall with no core has no core lines');
  r = snapPoint([10, 55], ctxW('coreExterior', [{ a: [0, 0], b: [4000, 0], t: 117 }]), { tol });
  ok(r.kind === 'end', 'a queued wall with no type still snaps', JSON.stringify(r));
  // (c) every other tool: what snapPoint() offers is the same whether or not the walls carry their lines
  const plain = [{ a: [0, 0], b: [4000, 0], t: 117 }, { a: [4000, 0], b: [4000, 3000], t: 117 }];
  const rich = plain.map((w) => ({ ...W, a: w.a, b: w.b }));
  const sweep = (walls, o) => { const out = []; for (let x = -100; x <= 4100; x += 50) for (const y of [-80, -46, -10, 0, 10, 43, 60, 140]) out.push(snapPoint([x, y], { walls }, { tol, ...o })); return JSON.stringify(out.map((q) => ({ p: q.p, kind: q.kind, what: q.what }))); };
  for (const o of [{}, { from: [1000, 2000] }, { from: [0, 0], ortho: true }, { align: true, from: [500, 900] }]) ok(sweep(plain, o) === sweep(rich, o), '(c) without the Wall tool\'s lines the targets are unchanged ' + JSON.stringify(o));
  reset();
  console.log(`snap: ${pass} passed, ${fail} failed`);
  if (!fail) console.log('  all ok');
  return fail ? 1 : 0;
}
