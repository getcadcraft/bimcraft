/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (0.13 FX.746): automatic placement and the span check (P5).
const { ok, section, near, mine, DEV } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const SP = await mine('lib/support-place.js');
const SU = await mine('lib/supports.js');
const PS = await import(pathToFileURL(path.join(DEV, 'process/equip/pipestress.js')).href);
const FS = await import(pathToFileURL(path.join(DEV, 'frame/frame-solve.js')).href);

section('Plant: automatic placement and span check (FX.746 P5)');
{
  // the span formulas against the frame solver: a four-span 4 in schedule 40 pipe on rests, end span governs
  const sec = PS.pipeSection('4'), pipe = { od: sec.D, wall: sec.t };
  const w = SP.pipeLoad(pipe);
  ok(near(w, sec.A * 7850e-9 * 9.80665, 1e-9), 'the load of an empty pipe is its steel weight (' + w.toFixed(5) + ' N/mm)');
  const wet = SP.pipeLoad({ ...pipe, contentsRho: 1000, insulation: 10 });
  ok(near(wet - w, (1000e-9 * Math.PI / 4 * sec.d * sec.d + 0.01) * 9.80665, 1e-9), 'contents and insulation add to it');
  const L = 3000, n = 4, sup = []; for (let i = 0; i <= n; i++) sup.push({ s: i * L, type: 'rest' });
  const b = PS.buildModel({ points: [[0, 0, 0], [L * n, 0, 0]], size: '4', material: { E: 200000, alpha: 1.2e-5, Sh: 138 }, supports: sup });
  const m = b.model; m.supports = m.supports.map((s, i) => ({ ...s, fix: i === 0 ? [1, 1, 1, 1, 0, 0] : [0, 1, 1, 0, 0, 0] }));
  const res = FS.solveFrame(m), R = res.results['case:W'];
  let Mmax = 0, dmax = 0;
  for (let k = 0; k < m.members.length; k++) { const e = FS.memberExtremes(res.prep, R, k); Mmax = Math.max(Mmax, e.My.abs); dmax = Math.max(dmax, e.defl.value); }
  const EI = 200000 * sec.I;
  ok(Mmax <= w * L * L / 8 && Mmax >= w * L * L / 10, 'support moment of a four-span pipe: ' + Mmax.toFixed(0) + ' N mm, between w L2 / 10 and the w L2 / 8 the span uses (' + (w * L * L / 8).toFixed(0) + ')');
  {   // two spans: the worst case, w L2 / 8
    const b2 = PS.buildModel({ points: [[0, 0, 0], [2 * L, 0, 0]], size: '4', material: { E: 200000, alpha: 1.2e-5, Sh: 138 }, supports: [0, 1, 2].map((i) => ({ s: i * L, type: 'rest' })) });
    const m2 = b2.model; m2.supports = m2.supports.map((s, i) => ({ ...s, fix: i === 0 ? [1, 1, 1, 1, 0, 0] : [0, 1, 1, 0, 0, 0] }));
    const r2 = FS.solveFrame(m2); let M2 = 0; for (let k = 0; k < m2.members.length; k++) M2 = Math.max(M2, FS.memberExtremes(r2.prep, r2.results['case:W'], k).My.abs);
    ok(Math.abs(M2 - w * L * L / 8) / (w * L * L / 8) < 0.01, 'two spans: the support moment is w L2 / 8 (' + M2.toFixed(0) + ')');
  }
  ok(dmax <= w * L ** 4 / (145 * EI) * 1.001 && dmax >= w * L ** 4 / (145 * EI) * 0.85, 'deflection of the end span: ' + dmax.toFixed(4) + ' mm against w L4 / (145 E I) = ' + (w * L ** 4 / (145 * EI)).toFixed(4));
  const sp = SP.maxSpan(pipe), S = SP.SETTINGS;
  ok(sp.L > 2000 && sp.L < 12000 && sp.limiting === 'deflection' && near(sp.byStress, Math.sqrt(8 * sec.Z * S.fraction * S.Sh / w), 1e-6), 'the span of a 4 in pipe: ' + Math.round(sp.L) + ' mm (' + sp.limiting + ' governs; stress alone ' + Math.round(sp.byStress) + ' mm)');
  ok(SP.SETTINGS.status === 'unverified' && SP.cleanSettings({ Sh: -1, defl: 'x' }).Sh === 138 && SP.cleanSettings({}).status === 'unverified', 'the limits are settings marked unverified; a bad value falls back');
  ok(SP.maxSpan(pipe, { defl: 1 }).L < sp.L, 'a tighter deflection limit gives a shorter span');
}
{
  const run = { od: 114.3, points: [[0, 0, 3000], [10000, 0, 3000], [10000, 6000, 3000], [10000, 6000, 5000]], valves: [{ s: 4000, kind: 'gate' }] };
  const span = 4000;
  const got = SP.autoPlace(run, { span });
  const gaps = SP.spanCheck(run, got, span);
  ok(got.length >= 4 && gaps.length === 0, 'a bent run gets supports so that no gap is over the span (' + got.length + ' supports)', JSON.stringify(gaps));
  ok(got.every((x) => { const lg = SP.legs(run.points).find((l) => x.s >= l.s0 - 1e-6 && x.s <= l.s1 + 1e-6); return lg && lg.horizontal; }), 'none stands on the vertical leg');
  ok(got.filter((x) => x.type === 'fixed').length === 1, 'exactly one is a fixed support');
  ok(got.some((x) => x.why === 'bend' && Math.abs(x.s - 10000) <= 1000 + 1), 'one within a quarter span of the bend at s = 10000');
  ok(got.some((x) => x.why === 'valve' && Math.abs(x.s - 4000) <= 300 + 1), 'one beside the valve at s = 4000');
  const again = SP.autoPlace(run, { span, existing: got });
  ok(again.length === 0, 'run again with its supports: nothing more to add');
  ok(SP.spanCheck(run, [{ s: 5000 }], 4000).length === 2 && SP.spanCheck(run, [{ s: 5000 }], 4000)[0].gap === 5000, 'a gap over the span is found: the ends count as held');
  ok(SP.spanCheck({ points: [[0, 0, 0], [3000, 0, 0]] }, [], 4000).length === 0, 'a short run with no supports is held by its ends');
  ok(SP.autoPlace({ points: [[0, 0, 0], [3000, 0, 0]], od: 60 }, { span: 4000 }).length === 1, 'a short run gets one fixed support, in the middle');
  // steel under the pipe: two tier beams across the pipe (y direction) at x = 4800 and 9100; a longitudinal one is ignored
  const steel = [{ gid: 'B1', cls: 'IfcBeam', type: 'beam', a: [4800, -2000, 2500], b: [4800, 2000, 2500], size: 300 }, { gid: 'B2', cls: 'IfcBeam', type: 'beam', a: [9100, -2000, 2500], b: [9100, 2000, 2500], size: 300 }, { gid: 'C1', cls: 'IfcColumn', type: 'column', a: [4000, 0, 0], b: [4000, 0, 2500], size: 300 }];
  const toWorld = (p) => p;
  const sn = SP.snapToSteel(run, 4500, { steel, toWorld, od: 114.3 });
  ok(sn && sn.on === 'B1' && near(sn.s, 4800) && near(sn.gap, 3000 - 57.15 - 2650, 1e-6), 'a support snaps to the beam across the pipe, 300 mm along it: gap ' + (sn && sn.gap.toFixed(1)), JSON.stringify(sn));
  ok(SP.snapToSteel(run, 6500, { steel, toWorld, od: 114.3 }) === null, 'no beam within reach: no snap');
  const snapped = SP.autoPlace(run, { span, steel, toWorld });
  ok(snapped.some((x) => x.on === 'B1' && x.s === 4800) && snapped.some((x) => x.on === 'B2') && snapped.filter((x) => x.on).every((x) => x.params.shoe >= 20), 'automatic placement snaps to the tier beams and sizes the shoe to the gap', JSON.stringify(snapped.map((x) => [Math.round(x.s), x.on, x.params && x.params.shoe])));
  ok(SP.spanCheck(run, snapped, span + 1500).length === 0, 'the snapped layout keeps within the span plus the snap reach');
}
