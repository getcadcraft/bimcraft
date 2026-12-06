/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (FX.808, FX.809): the reaction numbers the pipe stress check gives, how they are read (units, agreement with the support table) and the contents that weigh on the supports.
const { ok, section, near, mine, DEV } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const EN = await mine('lib/engineering.js');
const PS = await import(pathToFileURL(path.join(DEV, 'process/equip/pipestress.js')).href);
const CALC = await import(pathToFileURL(path.join(DEV, 'process/calc.js')).href);

section('Plant: pipe stress reactions, units and the contents (FX.809)');
{
  const G = 9.80665, L = 6000, mat = { E: 200000, alpha: 1.2e-5, Sh: 138, Sc: 138 };
  const run = [{ guid: 'R1', points: [[0, 0, 0], [L, 0, 0]], size: '4', kind: 'pipe' }];
  const sups = [{ guid: 'S1', run: 'R1', s: 0, type: 'fixed', params: {} }, { guid: 'S2', run: 'R1', s: L, type: 'sliding', params: { mu: 0.3 } }];
  // contents and insulation go into the stress input from the supports' settings
  const p0 = EN.pickRun(run, sups, { contentsRho: 0, insulationKgPerM: 0 }), p1 = EN.pickRun(run, sups, { contentsRho: 1000, insulationKgPerM: 5 });
  ok(p1.merge.contentsRho === 1000 && p1.merge.insulationKgPerM === 5 && p0.merge.contentsRho === 0 && EN.pickRun(run, sups).merge.contentsRho === undefined, 'pickRun carries the contents and insulation of the settings');
  const a0 = PS.analyse({ ...p0.merge, material: mat }), a1 = PS.analyse({ ...p1.merge, material: mat });
  const fz = (a) => a.supportNodes.map((n) => a.reactions.weight[n][2]);
  const sec = a0.section, own = sec.A * 7850 * 1e-9 * G * L, water = 1000 * 1e-9 * Math.PI / 4 * sec.d * sec.d * G * L, ins = 5 / 1000 * G * L;
  near('[hand] weight reactions of an empty 6 m DN100 run add up to the pipe weight (rho A g L)', fz(a0).reduce((x, y) => x + y, 0), own, 1e-6);
  near('[hand] with 1000 kg/m3 inside and 5 kg/m of insulation they add up to pipe + water + insulation', fz(a1).reduce((x, y) => x + y, 0), own + water + ins, 1e-6);
  ok(fz(a1)[0] > fz(a0)[0] && fz(a1)[1] > fz(a0)[1], 'both supports carry more once the pipe is full');
  // what the support table shows (kN, |Fz| for the weight) is the vertical force of the reading lines
  const rx = EN.reactionsOf(a1, ['S1', 'S2']);
  const table = (x) => Math.round(Math.abs(x.weight[2]) / 10) / 100;
  const lines = CALC.reactionLines(a1.reactions);
  ok(lines.length === 4 && lines.every((l) => /kN/.test(l.v) && /kN·m/.test(l.v)), 'each reaction line has units: ' + (lines[0] && lines[0].v));
  for (const [i, x] of rx.entries()) {
    const line = lines.find((l) => l.k === 'reactions.weight.' + x.node).v, fzKn = Number(/Fz (-?[\d.]+) kN/.exec(line)[1]);
    ok(Math.abs(Math.abs(fzKn) - table(x)) < 0.0051 && table(x) > 0, 'support ' + (i + 1) + ': the line says Fz ' + fzKn + ' kN and the table says ' + table(x) + ' kN (not 0)');
  }
  const thermal = lines.find((l) => l.k.startsWith('reactions.thermal.')).v;
  ok(/resultant [\d.]+ kN/.test(thermal), 'a thermal line gives its resultant in kN, the figure of the support table');
  // the calculator's own result: reactions are readable lines, not "6 values, 0 … 0"
  const res = await CALC.run('pipestress', { ...p1.merge, material: mat, Thot: 120, P: 2 });
  ok(res.lines.some((l) => l.k.startsWith('reactions.weight.') && /Fz [\d.]+ kN/.test(l.v)) && !res.lines.some((l) => /^reactions\./.test(l.k) && /values/.test(String(l.v))), 'Run lists the weight reactions with a vertical force and units');
}
