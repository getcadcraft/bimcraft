#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-psi.mjs — psi-values of junctions (FX.854): the two-dimensional conduction solver (thermal-bridge.js) against known
 * answers, the four junctions drawn from layers (psi-junction.js) and the layers read from a drawn wall.
 *
 * Known answers: a plain layered wall (1D, exact); a right-angled corner with no surface resistances (conformal mapping: the corner
 * adds 1 − (2/π)·ln 2 conductivities to the flow through the two legs' inside lengths); and the two 2D validation cases of ISO 10211
 * (Annex C). Case 1, half a square column with one face at 20 °C and three at 0 °C, is worked out here from its Fourier series;
 * the standard allows 0.1 K. Case 2 (concrete, timber, insulation and an aluminium profile) uses the figures published in
 * independent software validation reports: nine temperatures within 0.1 K and 9.5 W/m within 0.1 W/m.
 *
 *   node bin/test-bimcraft-psi.mjs [--verbose]        (npm test; or node tests/bin/test-bimcraft-psi.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
const VERBOSE = process.argv.includes('--verbose');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const TB = await imp('thermal-bridge.js');
const J = await imp('psi-junction.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m, a + ' against ' + b + ' ± ' + tol);
const R = (x0, y0, x1, y1, k) => ({ x0, y0, x1, y1, k });
const S = (x0, y0, x1, y1, side) => ({ x0, y0, x1, y1, side });

console.log('== a plain layered wall');
const WALL = [{ name: 'Render', d: 15, k: 0.5 }, { name: 'Mineral wool', d: 120, k: 0.035 }, { name: 'Brick', d: 100, k: 0.77 }, { name: 'Plaster', d: 13, k: 0.5 }];
const U = 1 / (0.13 + 0.015 / 0.5 + 0.12 / 0.035 + 0.1 / 0.77 + 0.013 / 0.5 + 0.04);
{
  near(J.uOfLayers(WALL), U, 1e-12, 'U from the layers is the ISO 6946 sum, as the app works it out');
  const { uValues } = await imp('energy-bim.js');
  ok(typeof uValues === 'function', 'energy-bim.js is the app\'s U-value source');
  let x = 0;
  const solids = WALL.map((l) => R(x, 0, (x += l.d), 1000, l.k));
  const run = TB.solveSection({ solids, spaces: [S(-10, 0, 0, 1000, 'out'), S(x, 0, x + 100, 1000, 'in')], rsi: 0.13, rse: 0.04 });
  near(run.l2d, U, 1e-7, '1 m of wall: L2D is U');
  near(TB.psiValue(run.l2d, [{ u: U, length: 1 }]), 0, 1e-7, 'ψ of a plain wall is 0');
  near(run.fRsi, 1 - U * 0.13, 1e-7, 'fRsi of a plain wall is 1 − U·Rsi');
  near(run.flowIn, run.flowOut, 1e-7, 'what enters leaves');
  near(run.theta(0, 500), U * 0.04, 1e-7, 'the outside face sits U·Rse above the outside air');
}

console.log('== a right-angled corner against its exact value');
{
  const k = 0.5, wall = [{ name: 'x', d: 200, k }], sec = J.junctionSection('corner', wall, wall);
  const run = TB.solveSection({ solids: sec.solids, spaces: sec.spaces, rsi: 0, rse: 0 });
  const legs = 2 * k * 1000 / 200, corner = k * (1 - (2 / Math.PI) * Math.LN2);
  near(run.l2d - legs, corner, 0.01 * corner, 'the corner adds (1 − (2/π)·ln 2)·λ');
  near(run.theta(500, 100), run.theta(100, 500), 1e-6, 'two equal walls: the section is symmetric');
}

console.log('== ISO 10211 case 1: half a square column');
{
  const run = TB.solveSection({ solids: [R(0, 0, 40, 80, 1)], spaces: [S(0, 80, 40, 90, 'in'), S(-10, 0, 0, 80, 'out'), S(0, -10, 40, 0, 'out')], rsi: 0, rse: 0, maxNodes: 20000 });   // x = 40 is the line of symmetry; the flow here never settles (the faces jump from 20 to 0), the temperatures do
  const exact = (x, y) => {   // a square of side 80 with its top at 20 and the other faces at 0
    let s = 0;
    for (let n = 1; n < 400; n += 2) { const a = n * Math.PI; s += (80 / a) * Math.sin(a * x / 80) * Math.exp(a * (y - 80) / 80) * (1 - Math.exp(-2 * a * y / 80)) / (1 - Math.exp(-2 * a)); }
    return s;
  };
  near(exact(40, 40), 5, 1e-9, 'the series: the middle of a square with one face at 20 is at 5');
  let worst = 0;
  for (let x = 10; x <= 40; x += 10) for (let y = 10; y <= 70; y += 10) worst = Math.max(worst, Math.abs(20 * run.theta(x, y) - exact(x, y)));
  ok(worst <= 0.1, 'all 28 points within 0.1 K', 'worst ' + worst.toFixed(4) + ' K');
}

console.log('== ISO 10211 case 2: a roof build-up with an aluminium profile');
{
  const solids = [R(0, 41.5, 500, 47.5, 1.15), R(0, 1.5, 500, 41.5, 0.029), R(0, 36.5, 15, 41.5, 0.12), R(0, 35, 15, 36.5, 230), R(0, 0, 1.5, 35, 230), R(0, 0, 500, 1.5, 230)];
  const run = TB.solveSection({ solids, spaces: [S(0, 47.5, 500, 50, 'out'), S(0, -2.5, 500, 0, 'in')], rsi: 0.11, rse: 0.06 });
  const points = { A: [0, 47.5, 7.1], B: [500, 47.5, 0.8], C: [0, 41.5, 7.9], D: [15, 41.5, 6.3], E: [500, 41.5, 0.8], F: [0, 36.5, 16.4], G: [15, 36.5, 16.3], H: [0, 0, 16.8], I: [500, 0, 18.3] };
  for (const [name, [x, y, want]] of Object.entries(points)) near(20 * run.theta(x, y), want, 0.1, 'temperature at ' + name);
  near(20 * run.l2d, 9.5, 0.1, 'heat flow, W/m');
  ok(run.converged && Math.abs(run.flowIn - run.flowOut) < 1e-4, 'settled, and what enters leaves', run.change);
}

console.log('== the four junctions');
const FLOOR = [{ name: 'Screed', d: 50, k: 1.15 }, { name: 'Concrete', d: 180, k: 1.4 }];
const ROOF = [{ name: 'Membrane', d: 5, k: 0.2 }, { name: 'PIR', d: 120, k: 0.022 }, { name: 'Concrete', d: 180, k: 1.4 }];
const INNER = [{ name: 'Plaster', d: 13, k: 0.5 }, { name: 'Block', d: 100, k: 1.13 }, { name: 'Plaster', d: 13, k: 0.5 }];
{
  const c = J.junctionPsi('corner', WALL, WALL);
  ok(c.converged && c.psiExternal < 0 && c.psiInternal > 0, 'outside corner: ψ above 0 on inside dimensions, below 0 on outside ones', c.psiInternal + ' / ' + c.psiExternal);
  near(c.psiInternal - c.psiExternal, 2 * U * 0.248, 1e-9, 'the two differ by U times the extra length: one wall thickness on each leg');
  ok(c.fRsi > 0.7 && c.fRsi < 1 - U * 0.25, 'the corner is colder than the plain wall', c.fRsi);

  const through = J.junctionPsi('floor', WALL, FLOOR, { reach: 248 - 15 });   // the slab out to the back of the render
  const stopped = J.junctionPsi('floor', WALL, FLOOR);
  near(stopped.reach, 113, 1e-9, 'by default the floor goes through the layers inside the insulation');
  ok(through.psiExternal > stopped.psiExternal + 0.3, 'a slab through the insulation loses far more than one stopped at it', through.psiExternal + ' / ' + stopped.psiExternal);
  ok(through.fRsi < stopped.fRsi && Math.abs(stopped.psiExternal) < 0.1, 'and is colder inside; the insulated one is a small bridge', through.fRsi + ' / ' + stopped.fRsi);
  near(stopped.flanks[0].external - stopped.flanks[0].internal, 0.23, 1e-9, 'outside dimensions include the floor\'s thickness');

  const roof = J.junctionPsi('roof', WALL, ROOF);
  near(roof.flanks[1].u, 1 / (0.10 + 0.005 / 0.2 + 0.12 / 0.022 + 0.18 / 1.4 + 0.04), 1e-12, 'the roof\'s U uses the upward surface resistance');
  ok(roof.converged && roof.psiExternal < 0.1 && roof.psiInternal > roof.psiExternal && roof.view.y1 > 0 && roof.at[1] < 0, 'wall to roof: the roof on top, the coldest point inside under it', JSON.stringify([roof.psiExternal, roof.at]));

  const inner = J.junctionPsi('inner', WALL, INNER);
  ok(inner.converged && Math.abs(inner.psiExternal) < 0.05, 'an inside wall that stops at the insulation is a small bridge', inner.psiExternal);
  const bare = J.junctionPsi('inner', WALL, INNER, { reach: 0 });
  ok(bare.psiExternal < inner.psiExternal, 'one that only touches the inside face loses less', bare.psiExternal + ' / ' + inner.psiExternal);

  let threw = '';
  try { J.junctionPsi('corner', [{ name: 'air', d: 20, k: null }], WALL); } catch (e) { threw = e.key; }
  ok(threw === 'env.psi.err.layers', 'a layer without a conductivity is refused');
}

console.log('== the layers of a drawn wall');
{
  const WebIFC = await imp('ifc/api.js');
  const { IfcModel } = await imp('ifc-model.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const OPS = await imp('model-ops.js');
  const N = await imp('new-model.js');
  const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
  const text = N.newBuilding({ name: 'P', levels: N.stackLevels(1, 3000, () => 'Ground'), fileName: 'p.ifc', now: new Date('2026-12-26T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng);
  const L1 = OPS.snapshotModel(ed).levels[0].guid;
  const made = ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: 'ext-2x6', height: 3000 }), { label: 'Wall' });
  const [el] = J.elementLayers(ed.api, ed.mid, [made.id]);
  ok(el && el.kind === 'wall' && el.layers.length > 1 && el.layers.every((l) => l.d > 0 && 'k' in l), 'a drawn wall gives its layers', JSON.stringify(el));
  const typed = J.elementLayers(ed.api, ed.mid, [made.id], { lambdas: Object.fromEntries(el.layers.map((l) => [l.name.trim().toLowerCase(), 0.2])) })[0];
  ok(typed.layers.every((l) => l.k === 0.2), 'a typed conductivity wins over the typical one');
  ok(J.elementLayers(ed.api, ed.mid, [999999]).length === 0, 'something that is not there is left out');
  // the same file with the layers set out upward, as a slab has them: listed bottom first, so read the other way round
  const step = new TextDecoder().decode(ed.save()), upward = step.replace(/\.AXIS2\.,\.(POSITIVE|NEGATIVE)\./g, '.AXIS3.,.POSITIVE.');
  const other = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => other.load(b))(new TextEncoder().encode(upward));
  const ed2 = new IfcEditor(WebIFC, other);
  const [turned] = J.elementLayers(ed2.api, ed2.mid, [made.id]);
  ok(upward !== step && turned?.layers.map((l) => l.name).join() === el.layers.map((l) => l.name).reverse().join(), 'layers set out upward are listed top first', JSON.stringify(turned?.layers));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
