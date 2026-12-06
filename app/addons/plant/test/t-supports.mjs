/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (0.13 FX.746): pipe supports on a run, into the stress check (P4).
const { ok, section, near, mine, DEV } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const SU = await mine('lib/supports.js');
const EN = await mine('lib/engineering.js');
const PS = await import(pathToFileURL(path.join(DEV, 'process/equip/pipestress.js')).href);

section('Plant: pipe supports (FX.746 P4)');
{
  ok(SU.TYPES.join() === 'fixed,guide,sliding,spring,hanger' && SU.TYPES.every((k) => SU.STRESS[k]), 'five support types, each with a stress-check type');
  ok(SU.DEFAULTS.muStatus === 'unverified', 'the default friction is marked unverified');
  ok(SU.cleanSupport({ type: 'bogus' }) === null && SU.cleanSupport({ type: 'guide', s: 'x', params: { gap: 9999 } }).params.gap === 50, 'a bad type is refused, a parameter is held to its limits');
  const pts = [[0, 0, 0], [3000, 0, 0], [3000, 4000, 0]];
  ok(near(SU.runLength(pts), 7000), 'run length 3000 + 4000');
  const a = SU.atS(pts, 4500);
  ok(near(a.p[0], 3000) && near(a.p[1], 1500) && near(a.d[1], 1), 'a point 1500 mm into the second leg, heading +y');
  const sup = (type, s, o = {}) => SU.cleanSupport({ type, s, ...o });
  const list = [sup('sliding', 500), sup('sliding', 2500), sup('fixed', 3000), sup('guide', 6000)];
  const st = SU.toStress(list.slice().reverse());
  ok(st.map((x) => x.type).join() === 'rest,rest,anchor,guide' && st[0].s === 500 && st[0].mu === 0.3, 'the stress input is sorted along the run; a sliding shoe carries its mu');
  ok(SU.toStress([sup('spring', 1, { params: { k: 25 } })])[0].k === 25 && SU.toStress([sup('hanger', 1)])[0].mu === 0, 'a spring carries its rate, a hanger has no friction');
  const marks = SU.marksFor([sup('sliding', 500), sup('sliding', 2500), sup('guide', 100), sup('sliding', 3500, { on: 'B1' })]).map((x) => x.mark).join();
  ok(marks === 'S1,S1,S2,S3', 'same type, parameters and steel share a mark: ' + marks);
  ok(SU.partsOf(sup('guide', 1), { od: 114.3 }).some((p) => p.part === 'guide angle' && p.qty === 2) && SU.partsOf(sup('sliding', 1), { od: 114.3 }).some((p) => /unverified/.test(p.note)), 'parts: a guide has two angles; the sliding plate says its friction is unverified');
  const m = SU.meshOf(SU.bodyOf(sup('guide', 1), { od: 114.3 }).boxes);
  ok(m.positions.length === 3 * 8 * 4 && m.indices.length === 3 * 12 * 4, 'a guide body is four boxes: 32 points, 48 triangles');
}
{
  const run = { guid: 'RUN1', tag: 'L-1', size: '4', points: [[0, 0, 0], [6000, 0, 0]], kind: 'pipe' };
  const none = EN.pickRun([run]);
  ok(none.merge.supports.length === 2 && none.merge.supports.every((x) => x.type === 'anchor') && none.picked.length === 0, 'a run with no supports keeps the two end anchors');
  const sups = [{ guid: 'g1', run: 'RUN1', s: 0, type: 'fixed', params: {} }, { guid: 'g2', run: 'RUN1', s: 3000, type: 'sliding', params: { mu: 0.2 } }, { guid: 'g3', run: 'RUN1', s: 6000, type: 'guide', params: {} }, { guid: 'g4', run: 'OTHER', s: 1, type: 'fixed' }];
  const got = EN.pickRun([{ ...run, guid: 'OTHER', points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]] }, run], sups);
  ok(got.guid === 'RUN1' && got.picked.join() === 'g1,g2,g3' && got.merge.supports.map((x) => x.type).join() === 'anchor,rest,guide' && got.merge.supports[1].mu === 0.2, 'the run with the most supports is taken; its supports become the restraints, with their own mu');
  // the stress run: an anchor, a sliding and a guide on a 6 m run (carbon steel, 150 C)
  const input = { ...got.merge, material: { E: 200000, alpha: 1.2e-5, Sh: 138, Sc: 138 }, Thot: 150, P: 0 };
  const r = PS.analyse(input);
  ok(r.supportNodes.length === 3 && r.supportNodes.every(Boolean), 'the result says which frame node each support became');
  const rx = EN.reactionsOf(r, got.picked);
  ok(rx && rx.length === 3 && rx[0].guid === 'g1', 'reactions come back per support guid');
  const sumW = rx.reduce((s, x) => s + x.weight[2], 0), sec = PS.pipeSection('4'), wN = sec.A * 7850e-9 * 9.80665 * 6000;
  ok(Math.abs(sumW - wN) / wN < 0.02, 'the weight reactions add up to the pipe weight (' + sumW.toFixed(0) + ' N against ' + wN.toFixed(0) + ' N)');
  ok(EN.reactionsOf(r, ['only-one']) === null, 'a result with a different number of supports is not matched');
  // friction: a sliding shoe at 3000 m with mu 0.3 pushes back more than with mu 0; the anchor at 0 takes the difference
  const run2 = (mu) => PS.analyse({ ...input, supports: [{ s: 0, type: 'anchor' }, { s: 3000, type: 'rest', mu }, { s: 6000, type: 'rest', mu }] });
  const f0 = run2(0), f3 = run2(0.6);
  const fx = (res) => Math.abs(res.reactions.thermal[res.supportNodes[0]][0]);
  ok(fx(f3) > fx(f0) + 1 && f3.friction.length === 2 && f0.friction.length === 0, 'friction on the sliding shoes raises the anchor load (' + fx(f0).toFixed(0) + ' to ' + fx(f3).toFixed(0) + ' N)');
  const mixed = PS.analyse({ ...input, mu: 0.6, supports: [{ s: 0, type: 'anchor' }, { s: 3000, type: 'rest', mu: 0 }, { s: 6000, type: 'rest' }] });
  ok(mixed.friction.length === 1 && mixed.friction[0].mu === 0.6, 'a per-support mu of 0 overrides the run\'s; the other keeps it');
}
