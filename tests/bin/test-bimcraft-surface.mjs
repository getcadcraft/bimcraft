/* SPDX-License-Identifier: Apache-2.0 */
// MW.706: a material's surface pattern on the faces an elevation sees, and where it sits (start point, angle). Node, no browser.
// module: run by itself
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const app = [path.join(here, '../app'), path.join(here, '../public_html/assets/apps/bimcraft/dev')].find((d) => fs.existsSync(path.join(d, 'model-tools.js')));
const imp = (f) => import(pathToFileURL(path.join(app, f)));
const { projectView } = await imp('res-views.js');
const SP = await imp('surface-pattern.js');
const { validateMaterial } = await imp('project-materials.js');
let pass = 0, fail = 0;
const ok = (c, m) => { try { assert.ok(c, m); pass++; } catch (e) { fail++; console.log('FAIL', m); } };

// a wall box: x 0..4000 along a→b, y ±100, z 0..3000, 12 triangles
function box(x0, x1, y0, y1, z0, z1) {
  const v = (x, y, z) => [x, y, z], P = [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0), v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)];
  const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return Float64Array.from(F.flatMap((f) => f.flatMap((i) => P[i])));
}
const wall = { key: 7, cls: 'IfcWall', tris: box(0, 4000, -100, 100, 0, 3000) };
const sf = { pattern: 'diagonal', lines: null, mult: 1, color: '#aa3300' };
const spec = (place) => ({ id: 7, guid: 'G', kind: 'wall', a: [0, 0], n: [0, 1], z0: 0, sides: { Left: sf }, place: place || {} });
const north = [0, -1], south = [0, 1];
const run = (dir, place, scale = 50) => projectView([wall], { dir, scale, surfaces: new Map([[7, spec(place)]]) });

let v = run(north);
ok(v.surfaces?.length === 1 && v.surfaces[0].side === 'Left', 'the +normal face is patterned when seen from that side');
ok(v.surfaces[0].segs.length > 40 && v.surfaces[0].segs.length % 4 === 0, 'strokes: ' + v.surfaces[0].segs.length / 4);
ok(v.surfaces[0].segs.every(Number.isFinite), 'strokes are numbers');
ok(v.surfaces[0].loops.length > 0 && v.surfaces[0].color === '#aa3300', 'seen triangles and the color are kept');
const b = v.bounds;
ok(v.surfaces[0].segs.every((n, i) => (i % 2 === 0 ? n >= b.x0 - 1 && n <= b.x1 + 1 : n >= b.y0 - 1 && n <= b.y1 + 1)), 'strokes stay inside the view box');
// 45 degrees as drawn: every stroke runs at 45 or 135 degrees
const ang = (s, i) => Math.round(((Math.atan2(s[i + 3] - s[i + 1], s[i + 2] - s[i]) * 180 / Math.PI) + 360) % 180);
ok(v.surfaces[0].segs.length && [...Array(v.surfaces[0].segs.length / 4).keys()].every((k) => ang(v.surfaces[0].segs, 4 * k) === 45), 'a plain pattern runs at 45 degrees');
ok(v.surfaces[0].place && v.surfaces[0].place.families[0].angle === 45, 'a face square to the view carries its hatch place (DXF)');
// the far side is not seen
v = run(south);
ok(!v.surfaces, 'the face turned away from the view has no pattern');

// where it sits: turned 30 degrees, start point (500, 250)
const place = { Left: { origin: [500, 250], angle: 30 } };
v = run(north, place);
const s2 = v.surfaces[0];
ok([...Array(s2.segs.length / 4).keys()].every((k) => ang(s2.segs, 4 * k) === 75), 'angle 30 turns the 45 degree pattern to 75');
ok(Math.abs(s2.place.angle - 30) < 1e-9 && s2.place.families[0].angle === 75, 'DXF place: angle 30, family 75');
// the start point moves the lines: a family line passes through its base point
const f = s2.place.families[0], fa = f.angle * Math.PI / 180;
const base = [f.x, f.y];
const dist = (px, py) => Math.abs(-(px - base[0]) * Math.sin(fa) + (py - base[1]) * Math.cos(fa));
const gap = Math.abs(f.dy);
const onGrid = (px, py) => { const d = dist(px, py) % gap; return Math.min(d, gap - d) < 0.6; };
ok([...Array(Math.min(40, s2.segs.length / 4)).keys()].every((k) => onGrid(s2.segs[4 * k], s2.segs[4 * k + 1])), 'drawn strokes lie on the placed family (screen = DXF)');
const v0 = run(north);
ok(JSON.stringify(v0.surfaces[0].segs) !== JSON.stringify(s2.segs), 'placed strokes differ from unplaced');
// move only the start: the stroke count may change but the gap stays
const v3 = run(north, { Left: { origin: [37, 0], angle: 0 } });
ok(v3.surfaces[0].place.origin[0] === 37, 'start point is the hatch origin (wall start at x 0)');

// the other side
const specR = { ...spec(), sides: { Right: sf } };
v = projectView([wall], { dir: south, scale: 50, surfaces: new Map([[7, specR]]) });
ok(v.surfaces?.length === 1 && v.surfaces[0].side === 'Right', 'the Right face is patterned seen from the other side');

// a floor top seen from a tilted point of view: a roof-like plane
const slope = { key: 9, cls: 'IfcSlab', tris: Float64Array.from([0, 0, 0, 4000, 0, 0, 4000, 3000, 1500, 0, 0, 0, 4000, 3000, 1500, 0, 3000, 1500]) };
v = projectView([slope], { dir: [0, 1], scale: 50, surfaces: new Map([[9, { id: 9, guid: 'R', kind: 'roof', sides: { Top: { ...sf, pattern: 'cross' } }, place: {} }]]) });
ok(v.surfaces?.length === 1 && v.surfaces[0].side === 'Top' && v.surfaces[0].segs.length > 8, 'a sloped roof top seen from below its slope is patterned (the slope faces +y... seen from the low side)');
ok(!v.surfaces[0].place, 'a sloped face has strokes, no hatch place');

// pick math: a view point on the face → the face's own axes
const e = run(north, place).surfaces[0];
const uv = SP.viewToFace(e.plane, [-1000, 1000]);
ok(uv && Math.abs(uv[0] - (4000 - 1000) * 0 - uv[0]) < 1e-9, 'viewToFace answers');
const fl = SP.viewToFace(e.plane, [0, 0]);
ok(Math.abs(fl[1]) < 1e-6, 'height 0 on the face is v = 0');
ok(SP.insideLoops(e, [-1000, 1000]) && !SP.insideLoops(e, [9000, 9000]), 'a click inside the face is found');

// the material fields
const base0 = { id: 'material-x', name: 'X', category: '', defaultThickness: 10, color: '#aaaaaa', fill: 'solid', fillColor: '#555555', notes: '' };
let m = validateMaterial({ ...base0, surfacePattern: 'cross', surfaceScale: '2', surfaceColor: '#112233' });
ok(m.surfacePattern === 'cross' && m.surfaceScale === 2 && m.surfaceColor === '#112233', 'material keeps surface pattern, scale, color');
m = validateMaterial({ ...base0, surfacePattern: 'bogus' });
ok(m.surfacePattern === undefined, 'an unknown surface pattern is dropped');
m = validateMaterial({ ...base0 });
ok(!('surfacePattern' in m), 'a material without one is written as before');
m = validateMaterial({ ...base0, surfacePattern: 'pat:BRICK', surfaceScale: 1 });
ok(m.surfacePattern === 'pat:BRICK' && m.surfaceScale === undefined, 'own pattern key; scale 1 is not written');

// edge angle for the pick: reuse of the hatch region's
const { edgeAngle } = await imp('drafting-pattern.js');
ok(edgeAngle([0, 0], [1000, 1000]) === 45, 'edge angle for a picked edge');
// DWG and DXF: a face square to the view is a pattern HATCH with its base point and angle; a sloped one is strokes
{
  const { setCad, cadFile } = await imp('plan-cad.js');
  const { readDwg } = await imp('dwg/read.js');
  const CAD_DXF = path.join(app, '../../cadcraft/dev/dxf.js'), haveCad = fs.existsSync(CAD_DXF);   // not in a one-app clone (npm test)
  if (!haveCad) console.log('  note cadcraft/dev is not here (a one-app clone): reading the DXF back is skipped');
  const { readDxf } = haveCad ? await import(pathToFileURL(CAD_DXF)) : {};
  const view = { ...run(north, place), scale: 50 };
  const model = setCad({ plans: [], elevations: [{ title: 'North', view }] }, { units: 'mm' });
  ok(model.blocks.some((bl) => bl.entities.some((e) => e.type === 'HATCH' && !e.solid && Math.abs(e.angle - 30 * Math.PI / 180) < 1e-9)), 'model: a pattern hatch at angle 30');
  for (const fmt of haveCad ? ['dxf', 'dwg'] : ['dwg']) {
    const f = cadFile(model, fmt), r = fmt === 'dwg' ? readDwg(f.bytes) : readDxf(new TextDecoder().decode(f.bytes));
    if (fmt === 'dwg') {
      const h = r.blocks.find((bl) => /^\*model_space$/i.test(bl.name)).entities.find((e) => e.type === 'HATCH' && !e.solid);
      ok(h && Math.abs(h.angle - 30 * Math.PI / 180) < 1e-9 && h.patternLines?.length === 1, 'dwg: surface hatch, angle 30, one family');
    } else {
      const h = (r.doc?.all ? [...r.doc.all()] : r.entities || []).find((e) => e.type === 'hatch' && !e.solid);
      ok(h && Math.abs(h.pangle - 30 * Math.PI / 180) < 1e-9, 'dxf: surface hatch, angle 30');
    }
  }
  const sl = { ...projectView([slope], { dir: [0, 1], scale: 50, surfaces: new Map([[9, { id: 9, guid: 'R', kind: 'roof', sides: { Top: sf }, place: {} }]]) }), scale: 50 };
  const m2 = setCad({ plans: [], elevations: [{ title: 'S', view: sl }] }, { units: 'mm' });
  ok(!m2.blocks.some((bl) => bl.entities.some((e) => e.type === 'HATCH' && !e.solid)) && m2.blocks.some((bl) => bl.entities.some((e) => e.layer === 'A-ELEV-PATT' && e.type === 'LINE')), 'a sloped face is written as strokes on A-ELEV-PATT');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
