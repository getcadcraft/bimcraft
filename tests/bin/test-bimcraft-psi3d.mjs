#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-psi3d.mjs — point thermal bridges and three-way corners (FX.854): the three-dimensional conduction solver
 * (thermal-bridge-3d.js) against known answers, the fixing and the corner (psi-junction-3d.js) and the parapet section.
 *
 * Known answers: a plain layered wall (1D, exact); test case 4 of ISO 10211 (an iron bar through a layer of insulation), with the
 * figures published in independent software validation reports: 0.540 W within 1 % and 0.805 °C on the outside face within
 * 0.005 K; and the psi-values of the corner block's edges against the two-dimensional solver's for the same junctions.
 *
 *   node bin/test-bimcraft-psi3d.mjs [--verbose]      (npm test; or node tests/bin/test-bimcraft-psi3d.mjs from the clone)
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
const T3 = await imp('thermal-bridge-3d.js');
const P = await imp('psi-junction-3d.js');
const J = await imp('psi-junction.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m, a + ' against ' + b + ' ± ' + tol);
const throwsKey = (fn, key, m) => { try { fn(); ok(false, m, 'no error'); } catch (e) { ok(e.key === key, m, e.message); } };
const L = (d, k, name = 'x') => ({ name, d, k });
const WALL = [L(15, 0.5), L(120, 0.035), L(100, 0.77), L(13, 0.5)];
const ROOF = [L(5, 0.2), L(120, 0.022), L(180, 1.4), L(10, 0.5)];
/** A box from x0 to x1 whose section is w by w. */
const box = (x0, x1, w, extra) => ({ x0, x1, y0: 0, y1: w, z0: 0, z1: w, ...extra });

console.log('== a plain layered wall');
{
  let x = 0;
  const solids = WALL.map((l) => box(x, (x += l.d), 200, { k: l.k }));
  const run = T3.solveBlock({ solids, spaces: [box(-10, 0, 200, { side: 'out' }), box(x, x + 10, 200, { side: 'in' })], maxNodes: 1 });
  const U = J.uOfLayers(WALL);
  near(run.l3d, U * 0.04, 1e-8, '0.2 m × 0.2 m of wall: L3D is U × area');
  near(run.fRsi, 1 - U * 0.13, 1e-7, 'fRsi of a plain wall is 1 − U·Rsi');
  near(run.flowIn, run.flowOut, 1e-8, 'what enters leaves');
  near(run.theta(0, 100, 100), U * 0.04, 1e-7, 'the outside face sits U·Rse above the outside air');
  ok(run.theta(-5, 100, 100) === null && run.theta(x, 100, 100) !== null, 'the air has no temperature here, the inside face has one');
}

console.log('== ISO 10211 case 4: an iron bar through insulation');
{
  // a quarter of it: slab 200 mm (λ 0.1), 1 m × 1 m; bar 100 × 50 mm (λ 50), flush outside and 400 mm proud inside; 10 W/(m²·K)
  const B = (x0, x1, y1, z1, extra) => ({ x0, x1, y0: 0, y1, z0: 0, z1, ...extra });
  const run = T3.solveBlock({ solids: [B(0, 200, 500, 500, { k: 0.1 }), B(0, 600, 25, 50, { k: 50 })],
    spaces: [B(-10, 0, 500, 500, { side: 'out' }), B(200, 610, 500, 500, { side: 'in' })], rsi: 0.1, rse: 0.1, tol: 0.001, maxNodes: 600000 });
  near(4 * run.l3d, 0.540, 0.0054, 'the heat flow is 0.540 W per kelvin, within 1 %');
  near(run.theta(0, 0, 0), 0.805, 0.005, 'the warmest point of the outside face is 0.805 °C, within 0.005 K');
  near(run.flowIn, run.flowOut, 1e-6, 'what enters leaves');
}

console.log('== a fixing through a wall');
{
  const none = P.pointBridge(WALL, { d: 8, k: 0.035, from: 15, to: 135 });
  near(none.chi, 0, 1e-6, 'a fixing of the insulation\'s own material, inside it, adds nothing');
  near(none.u, J.uOfLayers(WALL), 1e-12, 'its U is the wall\'s');
  const thin = P.pointBridge(WALL, { d: 6, k: 50, from: 0, to: 248 }), thick = P.pointBridge(WALL, { d: 12, k: 50, from: 0, to: 248 });
  const steel = P.pointBridge(WALL, { d: 6, k: 17, from: 0, to: 248 });
  ok(thin.chi > 0.001 && thin.chi < 0.02, 'a 6 mm steel pin loses a few mW/K', String(thin.chi));
  ok(thick.chi > thin.chi && steel.chi < thin.chi, 'thicker loses more, stainless steel less', [thin.chi, thick.chi, steel.chi].join(' '));
  ok(thin.fRsi < none.fRsi && thin.converged, 'and the inside surface at it is colder', thin.fRsi + ' against ' + none.fRsi);
  const out = P.pointBridge(WALL, { d: 6, k: 50, from: -30, to: 248 }), inward = P.pointBridge(WALL, { d: 6, k: 50, from: 0, to: 280 });
  ok(out.chi > thin.chi && out.converged, 'one standing 30 mm out into the outside air loses more', out.chi + ' against ' + thin.chi);
  ok(inward.chi > thin.chi && inward.converged, 'and so does one standing out into the room', inward.chi + ' against ' + thin.chi);
  throwsKey(() => P.pointBridge(WALL, { d: 0, k: 50, from: 0, to: 248 }), 'env.psi.err.fixing', 'no diameter is refused');
  throwsKey(() => P.pointBridge(WALL, { d: 8, k: 50, from: 300, to: 400 }), 'env.psi.err.fixing', 'a fixing that misses the wall is refused');
  throwsKey(() => P.pointBridge([L(100, null)], { d: 8, k: 50, from: 0, to: 100 }), 'env.psi.err.layers', 'a layer without λ is refused');
}

console.log('== the corner of two walls and a flat roof');
{
  const c = P.cornerChi(WALL, WALL, ROOF);
  const walls = J.junctionPsi('corner', WALL, WALL), roof = J.junctionPsi('roof', WALL, ROOF);
  near(c.psi.ab.internal, walls.psiInternal, 0.006, 'its walls\' edge agrees with the two-dimensional corner');
  near(c.psi.ar.internal, roof.psiInternal, 0.006, 'its wall-to-roof edge agrees with the two-dimensional one');
  near(c.psi.ar.internal, c.psi.br.internal, 0.0001, 'two equal walls meet the roof alike');
  near(c.psi.ar.external, c.psi.br.external, 0.0001, 'on outside dimensions too');
  near(c.psi.ab.external, walls.psiExternal, 0.006, 'the same on outside dimensions');
  ok(Math.abs(c.chiInternal) < 0.1 && Math.abs(c.chiExternal) < 0.1, 'χ is a small remainder', c.chiInternal + ' ' + c.chiExternal);
  ok(c.converged && c.fRsi < walls.fRsi && c.fRsi < roof.fRsi, 'the point of the corner is colder than either edge', [c.fRsi, walls.fRsi, roof.fRsi].join(' '));
  const T = [L(19, 0.13), L(12.7, 0.13), L(139.7, 0.13), L(12.7, 0.25)], timber = P.cornerChi(T, T, [L(120, 0.035), L(180, 1.4), L(10, 0.5)]);
  ok(timber.converged, 'a timber wall under a concrete roof settles too');
  near(timber.psi.ar.internal, timber.psi.br.internal, 0.0001, 'and its two equal walls meet the roof alike');
  const far = P.cornerChi(WALL, WALL, ROOF, { size: 1300 });
  near(far.chiInternal, c.chiInternal, 0.003, 'modelling each element further out does not change χ');
  near(far.chiExternal, c.chiExternal, 0.003, 'on outside dimensions either');
}

console.log('== a parapet');
{
  const flat = J.junctionPsi('parapet', WALL, ROOF, { height: 0 }), low = J.junctionPsi('parapet', WALL, ROOF), high = J.junctionPsi('parapet', WALL, ROOF, { height: 700 });
  near(low.l2d, high.l2d, 0.002, 'past 300 mm a higher parapet changes nothing');
  ok(flat.converged && low.converged && low.psiInternal > 0.05, 'the insulation broken by the parapet loses heat', String(low.psiInternal));
  near(low.psiInternal - low.psiExternal, low.flanks[0].u * (low.flanks[0].external - low.flanks[0].internal) + low.flanks[1].u * (low.flanks[1].external - low.flanks[1].internal), 1e-9, 'the two ψ differ by U × the extra lengths');
  const sec = J.junctionSection('parapet', WALL, ROOF);
  ok(Math.max(...sec.solids.map((r) => r.y1)) === 300 && sec.reach === 113, 'the wall stands 300 mm above the roof and the slab goes in to the insulation', String(sec.reach));
  near(J.junctionSection('parapet', WALL, ROOF, { height: 150 }).height, 150, 0, 'a typed height is used');
}

console.log(`\n${fail ? 'FAILED' : 'PASSED'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
