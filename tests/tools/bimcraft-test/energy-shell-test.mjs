/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-shell-test.mjs — the drawn energy shell's outlines (energy-shell.js), DOM-free: node bin/test-bimcraft.mjs --energyshell
 * Expected figures are the loads' own parts and the hand-worked room E1 (ops-energy.mjs: a 5 × 4 × 2.5 m room).
 */
import path from 'node:path';
import { energyBuilding } from './ops-energy.mjs';

export async function energyShellMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const E = await imp('energy-bim.js'), D = await imp('daylight-bim.js'), S = await imp('energy-shell.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const shell = async (data) => {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(new TextEncoder().encode(data));
    const ed = new IfcEditor(WebIFC, eng), g = D.gatherRooms(WebIFC, ed.api, ed.mid, { keep: true }), e = E.gatherEnergy(WebIFC, ed.api, ed.mid, g);
    const ctx = S.shellContext(WebIFC, ed.api, ed.mid, g.prods);
    return { e, rooms: e.rooms.map((r) => S.shellRoom(ctx, r)), ctx };
  };
  const byKind = (list, f) => list.reduce((m, x) => { if (f(x)) m[E.kindOf(x.cls)] = (m[E.kindOf(x.cls)] || 0) + x.area; return m; }, {});
  const matches = (room, er, label) => {
    const want = byKind(er.parts, (p) => p.cls !== 'OPENING'), got = byKind([...room.surfaces, ...room.areaOnly], () => true);
    ok(Object.keys(want).length === Object.keys(got).length && Object.entries(want).every(([k, v]) => Math.abs((got[k] || 0) - v) <= v * 0.01), label, { want, got });
  };
  const inSpace = (p, b) => [0, 1, 2].every((k) => p[k] >= b.lo[k] * 1000 - 1 && p[k] <= b.hi[k] * 1000 + 1);

  console.log('== E1: one room, one window');
  const a = await shell(energyBuilding());
  const [r] = a.rooms, er = a.e.rooms[0];
  matches(r, er, 'outline areas per kind are the parts areas within 1 percent');
  const of = (k) => r.surfaces.filter((s) => s.kind === k), sum = (l) => l.reduce((t, s) => t + s.area, 0);
  ok(near(sum(of('wall')), 42, 1e-3) && near(sum(of('window')), 3, 1e-6) && near(sum(of('ground')), 20, 1e-3) && near(sum(of('roof')), 20, 1e-3) && r.areaOnly.length === 0 && r.open === 0,
    'walls 42 m², window 3 m², ground floor 20 m², roof 20 m²; nothing area-only, no gap', r.surfaces.map((s) => [s.kind, s.exposure, s.area]));
  const win = of('window')[0];
  const box = a.ctx.prods.get(er.id).box, ext = (l, k) => Math.max(...l.map((p) => p[k])) - Math.min(...l.map((p) => p[k]));
  ok(win.exposure === 'outside' && near(win.n[1], -1, 1e-9) && win.loops.length === 1 && win.loops[0].length === 4 && win.loops[0].every((p) => near(p[1], box.lo[1] * 1000, 1e-3)) && near(ext(win.loops[0], 0), 2000, 1) && near(ext(win.loops[0], 2), 1500, 1)
    && near(Math.min(...win.loops[0].map((p) => p[2])) - box.lo[2] * 1000, 600, 1), 'the window: a 4-corner outline on the room side of the south wall, facing south, at its own size and sill', win.loops);
  // holed: no wall piece of the south face covers the window's middle
  const mid = [0, 2].map((k) => win.loops[0].reduce((t, p) => t + p[k] / 4, 0));
  const inPoly = (x, z, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const A = l[i], B = l[j]; if ((A[2] > z) !== (B[2] > z) && x < ((B[0] - A[0]) * (z - A[2])) / (B[2] - A[2]) + A[0]) c = !c; } return c; };
  ok(of('wall').filter((s) => s.n[1] < -0.9).every((s) => s.loops.every((l) => !inPoly(mid[0], mid[1], l))), 'the south wall is holed: no wall piece lies over the window');
  ok(r.surfaces.every((s) => s.loops.every((l) => l.every((p) => inSpace(p, a.ctx.prods.get(er.id).box)))), 'every corner lies on the room side (on the room\'s own shell)');
  ok(r.surfaces.every((s) => s.element !== null && s.room === er.id), 'every surface names its room and element');

  console.log('== two rooms and an open side');
  const gap = await shell(energyBuilding().replace(/^.*IFCWALL\([^\n]*'Wall N'.*\n/m, ''));
  ok(gap.rooms[0].open > 9 && !gap.rooms[0].surfaces.some((s) => s.kind === 'wall' && s.n[1] > 0.9), 'no north wall: no surface there, and the gap is counted', [gap.rooms[0].open, gap.rooms[0].surfaces.map((s) => [s.kind, s.n])]);
  matches(gap.rooms[0], gap.e.rooms[0], 'the other sides still match the parts');

  console.log('== area only, limits');
  const wallId = r.surfaces.find((s) => s.kind === 'wall').element;
  a.ctx.prods.set(-5, a.ctx.prods.get(wallId));
  const only = S.shellRoom(a.ctx, { ...er, parts: [...er.parts, { id: -5, cls: 'IFCWALL', exposure: 'outside', adj: null, area: 2, n: [0, 1, 0] }] });
  ok(only.areaOnly.length === 1 && only.areaOnly[0].element === -5 && only.areaOnly[0].area === 2 && only.areaOnly[0].at.length === 3, 'an element with no outline is listed as area only, at its middle', only.areaOnly);
  a.ctx.prods.delete(-5);
  ok(S.shellRoom(a.ctx, { id: -1, parts: [], open: 0 }).surfaces.length === 0, 'a room that is not in the model gives nothing');

  console.log('\nenergy shell: ' + good + ' passed, ' + bad + ' failed');
  return bad ? 1 : 0;
}
