#!/usr/bin/env node
// lane: light
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-fan-point.mjs — FX.1215 (bf-fan-point): the fan's working point against a typed fan curve, the balancing table and the heat lost
 * or gained along a duct run (mep/duct-fan.js, mep/duct-heat.js, mep-fan-model.js, mep-fan-units.js, the assistant tool). Every number is worked by
 * hand in the comment above it; the code is asked afterwards.   node bin/test-bimcraft-fan-point.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 400) + ')' : '')); } };
const near = (a, b, tol) => typeof a === 'number' && Math.abs(a - b) <= tol;
const rel = (a, b, r) => typeof a === 'number' && Math.abs(a - b) <= r * Math.abs(b);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const MK = await import(pathToFileURL(path.join(ROOT, 'tools/bimcraft-test/make-bf-fan.mjs')).href);   // registers the vendor aliases the model code needs
const F = await imp('mep/duct-fan.js'), Hh = await imp('mep/duct-heat.js'), FU = await imp('mep-fan-units.js'), FM = await imp('mep-fan-model.js');

console.log('== the fan curve and a square-law system (worked by hand)');
{
  // Fan: p = 1000 - 0.004 q²  (q L/s, p Pa) typed as three points (0, 1000), (250, 750), (500, 0): 1000 - 0.004·62500 = 750, 1000 - 0.004·250000 = 0.
  // System through the design point (200 L/s, 400 Pa): k = 400 / 200² = 0.01 Pa/(L/s)². Meeting: 1000 - 0.004 q² = 0.01 q² → q² = 1000 / 0.014 = 71428.6
  // → q = 267.261 L/s, p = 0.01 · 71428.6 = 714.286 Pa; 267.261 / 200 = 133.63 percent of design.
  const w = F.workingPoint({ points: [[0, 1000], [250, 750], [500, 0]], effPct: 60 }, { qLps: 200, pPa: 400 });
  ok(w.ok && w.status === 'ok' && w.kind === 'parabola', 'three typed points are read as the parabola through them');
  ok(near(w.q, 267.261, 0.01) && near(w.p, 714.286, 0.01) && near(w.pct, 133.63, 0.01), 'a quadratic fan curve and a square-law system meet at 267.26 L/s and 714.29 Pa (133.6 percent)', [w.q, w.p, w.pct]);
  // shaft power = q p / eta = 0.267261 m³/s · 714.286 Pa / 0.6 = 318.17 W;  SFP = P / eta = 714.286 / 0.6 / 1000 = 1.1905 W per L/s
  ok(near(w.shaftW, 318.17, 0.05) && near(w.sfp, 1.1905, 0.0005), 'shaft power 318.2 W and specific fan power 1.1905 W per L/s at 60 percent', [w.shaftW, w.sfp]);
  ok(!w.leftOfPeak, 'a falling curve has no "left of the peak" warning');
  // One duty point and the shut-off: shut-off 600 Pa, duty (1000 L/s, 450 Pa): r = (600 - 450) / 1000² = 1.5e-4. System (1000 L/s, 300 Pa): k = 3e-4.
  // 600 = (1.5e-4 + 3e-4) q² → q² = 1.33333e6 → q = 1154.70 L/s, p = 3e-4 · 1.33333e6 = 400 Pa. Free delivery where p = 0: q = sqrt(600 / 1.5e-4) = 2000 L/s.
  const d = F.workingPoint({ points: [[1000, 450]], shutoffPa: 600 }, { qLps: 1000, pPa: 300 });
  ok(d.ok && d.kind === 'duty' && near(d.q, 1154.70, 0.01) && near(d.p, 400, 0.01) && near(d.curve.qMax, 2000, 0.01), 'duty point + shut-off: p = p0 - r q², meeting at 1154.70 L/s and 400 Pa; free delivery 2000 L/s', [d.q, d.p, d.curve.qMax]);
  // Five points sampled from the same quadratic: the shape-preserving cubic stays within half a percent of 267.26 L/s.
  const pts = [0, 125, 250, 375, 500].map((q) => [q, 1000 - 0.004 * q * q]);
  const c = F.workingPoint({ points: pts }, { qLps: 200, pPa: 400 });
  ok(c.kind === 'pchip' && rel(c.q, 267.261, 0.005) && rel(c.p, 714.286, 0.005), 'five points of the same curve (piecewise cubic) meet within 0.5 percent', [c.q, c.p]);
  // The fan cannot reach the system: a curve under the system curve everywhere (points (100, 200), (200, 150), (300, 50); system 100 L/s at 400 Pa: 0.04 q²).
  const s = F.workingPoint({ points: [[100, 200], [200, 150], [300, 50]] }, { qLps: 100, pPa: 400 });
  ok(s.status === 'short', 'a fan curve under the system curve is reported as not reaching it', s.status);
  // The system needs more air than the curve was typed for: system (100 L/s, 10 Pa): k = 0.001; curve (0, 1000), (100, 900), (200, 800) ends above 0.001·200² = 40.
  const b = F.workingPoint({ points: [[0, 1000], [100, 900], [200, 800]] }, { qLps: 100, pPa: 10 });
  ok(b.status === 'beyond', 'a system that meets beyond the last typed point is said so', b.status);
  // A dip: curve (0, 300), (200, 500), (400, 300), (600, 0) peaks near 200 L/s; a steep system (k 0.02) meets left of it, near 150 L/s.
  const dp = F.workingPoint({ points: [[0, 300], [200, 500], [400, 300], [600, 0]] }, { qLps: 100, pPa: 200 });
  ok(dp.status === 'ok' && dp.leftOfPeak && dp.q < dp.curve.peak.q, 'a working point left of the curve\'s peak is flagged', [dp.q, dp.curve.peak]);
  ok(F.cleanFan({ points: [[0, 100], [100, 100]] }).error === 'fan.few' || F.cleanFan({ points: [[0, 100], [100, 100]] }).error === 'fan.rise', 'two points without a shut-off are refused');
  ok(F.cleanFan({ points: [[10, 5], [10, 4], [20, 1]] }).error === 'fan.order', 'two points at the same airflow are refused');
  ok(F.cleanFan({ points: [[0, 10], [10, 20], [20, 30]] }).error === 'fan.rise', 'a curve that ends at its top is refused');
}

console.log('== the balancing table (worked by hand)');
{
  // A shared piece A (0.2 m³/s, 10 Pa) feeding at a tee B1 (0.1 m³/s, 30 Pa) to terminal 1 and B2 (0.1 m³/s, 10 Pa) to terminal 2.
  // Paths: t1 = 10 + 30 = 40 Pa (the index run), t2 = 10 + 10 = 20 Pa: its damper takes 40 - 20 = 20 Pa.
  // Square-law resistances at the design points: R_A = 10 / 0.2² = 250, R_B1 = 30 / 0.1² = 3000, R_B2 = 10 / 0.1² = 1000 (Pa per (m³/s)²).
  // Dampers open, total 0.2 m³/s: the branches share the pressure at the tee: q1 / q2 = sqrt(R_B2 / R_B1) = sqrt(1/3) = 0.57735,
  // q1 = 0.2 · 0.57735 / 1.57735 = 0.073205 m³/s, q2 = 0.126795 m³/s; the tee pressure is 3000 · 0.073205² = 16.077 Pa = 1000 · 0.126795² (same).
  const seg = (id, a, b, flow, dp, run) => [id, { id, a, b, run: run || id, flow, dp, length: 1 }];
  const segs = [seg('A', 'r', 'j', 0.2, 10), seg('B1', 'j', 'n1', 0.1, 30), seg('B2', 'j', 'n2', 0.1, 10)];
  const tree = { root: 'r', children: new Map([['r', ['A']], ['j', ['B1', 'B2']]]), segOf: new Map(segs) };
  const terminals = [{ key: 't1', label: 'T1', node: 'n1', lps: 100, reached: true, dp: 40, damperPa: 0 }, { key: 't2', label: 'T2', node: 'n2', lps: 100, reached: true, dp: 20, damperPa: 20 }];
  const res = { tree, segs: segs.map((s) => s[1]), terminals, critical: terminals[0], opts: { equipDp: 0 }, fanPa: 40 };
  const b = F.balance(res, {});
  ok(b.ok && b.index === 't1' && b.rows[0].key === 't1' && near(b.rows[1].damperPa, 20, 1e-9), 'the index run (damper open) comes first; the other damper takes 20 Pa', b.rows);
  ok(near(b.rows[0].openLps, 73.205, 0.01) && near(b.rows[1].openLps, 126.795, 0.01) && b.fanAssumed, 'dampers open, design total delivered: 73.2 and 126.8 L/s instead of 100 and 100', b.rows.map((r) => r.openLps));
  ok(near(b.rows[0].openPct, 73.2, 0.05) && near(b.rows[1].openPct, 126.8, 0.05), 'as percent of design: 73.2 and 126.8');
  // With the fan p = 1000 - 0.004 q² (L/s): R_net = R_A + 1 / (1/sqrt(3000) + 1/sqrt(1000))² = 250 + 401.92 = 651.92 Pa/(m³/s)² = 6.5192e-4 Pa/(L/s)².
  // 1000 = (0.004 + 0.00065192) q² → q² = 214 984 → q = 463.66 L/s; the branches get 36.603 and 63.397 percent: 169.71 and 293.95 L/s.
  const f = F.balance(res, { fan: { points: [[0, 1000], [250, 750], [500, 0]] } });
  ok(!f.fanAssumed && near(f.openTotalLps, 463.66, 0.05) && near(f.rows[0].openLps, 169.71, 0.05) && near(f.rows[1].openLps, 293.95, 0.05), 'with the fan curve the open system settles at 463.7 L/s: 169.7 and 294.0 L/s', [f.openTotalLps, f.rows.map((r) => r.openLps)]);
  // A terminal that takes 40 Pa at its design 0.1 m³/s adds R_t = 4000 to each branch: 7000 and 5000. q1 / q2 = sqrt(5000/7000) = 0.84515;
  // total 0.2: q1 = 0.2 · 0.84515 / 1.84515 = 0.091608 m³/s.
  const t = F.balance(res, { termDpPa: 40 });
  ok(near(t.rows[0].openLps, 91.608, 0.01) && near(t.rows[1].openLps + t.rows[0].openLps, 200, 1e-6), 'a terminal drop of 40 Pa narrows the spread: 91.6 L/s at the index terminal', t.rows.map((r) => r.openLps));
}

console.log('== heat along a duct run (worked by hand)');
{
  // 20 m of round duct, 400 mm inside, 25 mm insulation (k 0.04 W/m·K), air at 2 m/s, entering at 40 °C, surroundings 20 °C (20 K), outside film 8.3.
  // Q = 2 · π · 0.2² = 0.251327 m³/s;  m·cp = 1.204 · 0.251327 · 1006 = 304.42 W/K.
  // Inside film (Dittus–Boelter, the air is cooled so n = 0.3): Re = 2 · 0.4 / 1.51e-5 = 52 980; Nu = 0.023 · 52 980^0.8 · 0.713^0.3 = 0.023 · 6015.76 · 0.90350 = 125.01;
  //   hi = 125.01 · 0.0257 / 0.4 = 8.032 W/(m²·K).
  // R' = 1 / (hi π Di) + ln(Do/Di) / (2 π k) + 1 / (ho π Do), Do = 0.45:
  //   1 / (8.032 · π · 0.4) = 0.09908;  ln(0.45/0.4) / (2π · 0.04) = 0.117783 / 0.251327 = 0.46863;  1 / (8.3 · π · 0.45) = 0.08523;  R' = 0.65294 K·m/W.
  // NTU = L / (R' m cp) = 20 / (0.65294 · 304.42) = 0.10062; T_out = 20 + 20 · exp(-0.10062) = 20 + 20 · 0.90428 = 38.0856 °C.
  // Heat lost = m cp (40 - 38.0856) = 304.42 · 1.9144 = 582.8 W.
  const g = Hh.sectionGeometry('round', 400, 400), Q = 2 * g.A;
  ok(near(Q, 0.251327, 1e-6) && near(g.Dh, 0.4, 1e-12), 'the section: 0.2513 m³/s at 2 m/s in 400 mm');
  const hi = Hh.filmInside(Q, g, false);
  ok(near(hi, 8.032, 0.002), 'inside film by Dittus–Boelter: 8.03 W/(m²K)', hi);
  const Rp = Hh.resistancePerM(g, hi, 8.3, { mm: 25, k: 0.04 });
  ok(near(Rp, 0.65294, 0.0002), 'resistance per meter: 0.6529 K·m/W', Rp);
  const T = Hh.airAfter(40, 20, 20, Q, Rp);
  ok(near(T, 38.0856, 0.002), 'the air leaves the 20 m run at 38.09 °C (exponential law)', T);
  ok(near(1.204 * Q * 1006 * (40 - T), 582.8, 0.3), 'heat lost 582.8 W', 1.204 * Q * 1006 * (40 - T));
  const bare = Hh.resistancePerM(g, hi, 8.3, { mm: 0, k: 0.04 });
  ok(near(bare, 1 / (hi * Math.PI * 0.4) + 1 / (8.3 * Math.PI * 0.4), 1e-12) && Hh.airAfter(40, 20, 20, Q, bare) < T, 'a bare duct (no insulation) has no middle term and loses more');
  ok(Hh.airAfter(10, 20, 20, Q, Rp) > 10 && Hh.airAfter(10, 20, 20, Q, Rp) < 20, 'cold air in a warm space gains heat and stays under the surroundings');
  // Through a two-piece supply network: the temperature after both pieces equals one run of the same length (exp laws multiply); terminal rows follow.
  const seg = (id, a, b, len) => [id, { id, a, b, run: 'R' + id, flow: Q, dp: 5, length: len }];
  const segs = [seg('A', 'r', 'j', 8), seg('B', 'j', 'n1', 12)];
  const tree = { root: 'r', order: ['A', 'B'], children: new Map([['r', ['A']], ['j', ['B']]]), segOf: new Map(segs) };
  const attrs = { RA: { shape: 'round', wMm: 400 }, RB: { shape: 'round', wMm: 400 } };
  const res = { tree, segs: segs.map((s) => s[1]), terminals: [{ key: 't', label: 'T', node: 'n1', lps: Q * 1000, reached: true, dp: 10, damperPa: 0 }] };
  const h = Hh.heatAlong(res, { attrs, s: { supplyC: 40, ambientC: 20, insMm: 25, insK: 0.04, filmOut: 8.3 } });
  ok(h.ok && near(h.terminals[0].tC, T, 0.002) && near(h.terminals[0].devK, T - 40, 0.002) && near(h.totalW, 582.8, 0.3), 'two pieces of 8 m and 12 m give the same 38.09 °C and 582.8 W at the terminal', [h.terminals[0], h.totalW]);
  const per = Hh.heatAlong(res, { attrs, s: { supplyC: 40, ambientC: 20, insMm: 25, insK: 0.04, filmOut: 8.3, runs: { RB: { insMm: 0 } } } });
  ok(per.ok && per.totalW > h.totalW, 'a run set bare (per-run insulation) loses more than the system default', [per.totalW, h.totalW]);
  ok(Hh.heatAlong(res, { attrs, s: {} }).key === 'heat.notemps', 'without the two temperatures there is no heat result (never a made-up default)');
  // Return air flows toward the fan and mixes: an energy balance. Two grilles of 0.1 m³/s each at 24 °C, surroundings 30 °C.
  const rs = [seg('A', 'f', 'j', 6), seg('B', 'j', 'n1', 5), seg('C', 'j', 'n2', 9)].map(([id, s]) => [id, { ...s, flow: id === 'A' ? 0.2 : 0.1 }]);
  const rtree = { root: 'f', order: ['A', 'B', 'C'], children: new Map([['f', ['A']], ['j', ['B', 'C']]]), segOf: new Map(rs) };
  const rres = { tree: rtree, segs: rs.map((s) => s[1]), terminals: [{ key: 'g1', label: 'G1', node: 'n1', lps: 100, reached: true }, { key: 'g2', label: 'G2', node: 'n2', lps: 100, reached: true }] };
  const rh = Hh.heatAlong(rres, { attrs: { RA: { shape: 'round', wMm: 300 }, RB: { shape: 'round', wMm: 250 }, RC: { shape: 'round', wMm: 250 } }, toFan: true, s: { supplyC: 24, ambientC: 30, insMm: 0, filmOut: 8.3 } });
  // whole system: the heat gained (negative totalW) raises the air from 24 °C to the temperature at the fan: 0.2 · 1.204 · 1006 · (T_fan - 24) = -totalW
  ok(rh.ok && rh.atFanC > 24 && rh.atFanC < 30 && rel(1.204 * 0.2 * 1006 * (rh.atFanC - 24), -rh.totalW, 1e-9), 'return air: the heat gained along the pieces raises the air to the fan inlet temperature (energy balance holds)', [rh.atFanC, rh.totalW]);
}

console.log('== units');
{
  ok(FU.show('temp', 20, true) === '68' && near(FU.read('temp', '68', true), 20, 1e-12), '20 °C is 68 °F, both ways');
  ok(near(FU.read('delta', '36', true), 20, 1e-12), 'a 36 °F difference is 20 K (no offset)');
  ok(FU.show('power', 745.69987158, true) === '1' && FU.show('power', 2500, false) === '2.5', 'shaft power: 1 hp and 2.5 kW');
  ok(near(FU.read('conduct', '0.2773', true), 0.04, 0.0001) && FU.show('conduct', 0.04, true) === '0.277', 'conductivity 0.04 W/m·K = 0.277 Btu·in/h·ft²·°F');
  ok(near(FU.value('sfp', 1, true), 0.4719, 0.0001), '1 W per L/s is 0.472 W per cfm');
  ok(near(FU.value('heat', 1000, true), 3412.14, 0.01), '1 kW is 3412 Btu/h');
}

console.log('== kept in the file, and read back (a built model)');
{
  const m = await MK.build();
  const r = m.calc;
  ok(r.ok && r.attrs && r.toFan === false && r.rootGuid && r.system === 'supply', 'the duct check returns the sections, the direction and the air handler that holds the settings');
  const settings = FM.cleanSettings({ fan: { points: [[0, 600], [200, 520], [400, 300], [600, 0]], effPct: 55, termDpPa: 25 }, heat: { supplyC: 14, ambientC: 28, insMm: 25, insK: 0.04, runs: { x: { insMm: 0 } } } });
  const x = FM.fanResults({ ...r, res: { ...r.res, opts: { ...r.res.opts, equipDp: 150 }, fanPa: r.res.fanPa + 150 } }, settings);
  ok(x.fan.ok && x.fan.status === 'ok' && x.fan.q > 0 && x.balance.ok && x.heat.ok, 'a fan curve, a balancing table and a heat result come out of the model', [x.fan.status, x.balance.key, x.heat.key]);
  ok(x.balance.rows.length === 3 && x.balance.rows[0].damperPa === 0 && x.balance.rows.every((q, i, a) => i === 0 || q.damperPa >= a[i - 1].damperPa), 'three terminals, ordered from the index run outward');
  ok(x.balance.rows.every((q) => q.openLps > 0) && rel(x.balance.rows.reduce((a, q) => a + q.openLps, 0), x.balance.openTotalLps, 1e-9), 'open-damper flows add up to the open total');
  ok(x.heat.terminals.every((t) => t.reached && t.tC > 14 && t.tC < 28) && x.heat.totalW < 0, 'cold supply air in warm surroundings gains heat: every terminal air is warmer than 14 °C');
  // ONE undo step, kept after save and reopen
  const before = m.ed.undoDepth ?? null;
  const op = FM.ductCalcOp('supply', r.rootGuid, settings);
  const res = m.ed.modelChange(op, { label: 'fan' });
  ok(res !== undefined, 'the settings are written with one model change');
  const back = FM.readDuctCalc(m.w(), 'supply', r.rootGuid);
  ok(back.fan.points.length === 4 && back.fan.effPct === 55 && back.heat.supplyC === 14 && back.heat.runs.x.insMm === 0, 'read back from the file: points, efficiency, temperatures, per-run insulation', back);
  const bytes = m.ed.save();
  const { IfcModel } = await imp('ifc-model.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
  const WebIFC = await import(pathToFileURL(path.join(APP, 'ifc/api.js')).href).catch(() => import(pathToFileURL(path.join(ROOT, 'lib/ifc/api.js')).href));
  const eng = await IfcModel.create(WebIFC, null); await eng.load(bytes);
  const ed2 = new IfcEditor(WebIFC, eng), w2 = new ModelWriter(WebIFC, ed2.api, ed2.mid);
  const again = FM.readDuctCalc(w2, 'supply', r.rootGuid);
  ok(JSON.stringify(again) === JSON.stringify(back), 'after save and reopen the same values are there');
  m.ed.undo();
  ok(FM.readDuctCalc(m.w(), 'supply', r.rootGuid).fan.points.length === 0, 'one Undo removes it');
  // untrusted file data is cleaned
  const dirty = FM.cleanSettings({ fan: { points: [['x', 1], [1e99, 5], [10, -3], [5, 5]], effPct: 400 }, heat: { supplyC: 'hot', runs: { ['k'.repeat(80)]: { insMm: 5 }, ok: { insMm: -4, ambientC: 20 } } } });
  ok(dirty.fan.points.length === 1 && dirty.fan.effPct === 0 && dirty.heat.supplyC === null && Object.keys(dirty.heat.runs).join() === 'ok' && dirty.heat.runs.ok.ambientC === 20 && dirty.heat.runs.ok.insMm === undefined, 'a hostile file gives clean values, never an error', dirty);
  void before;
  // a project with no air handler keeps the settings on the project
  const none = FM.readDuctCalc(m.w(), 'supply', null);
  ok(none.fan.points.length === 0, 'with no holder given the project is read (and holds nothing yet)');
  const op2 = FM.ductCalcOp('supply', null, settings); m.ed.modelChange(op2, { label: 'fan on project' });
  ok(FM.readDuctCalc(m.w(), 'supply', null).heat.ambientC === 28, 'no air handler at the start: the settings live on the project');
}

console.log('== the assistant tool');
{
  const A = await imp('mep-fan-agents.js');
  const tools = A.fanTools({ W: () => null, ToolError: Error, failed: () => { throw new Error('failed'); }, problemsOut: (l) => l, notesOut: (l) => l });
  const t = tools[0];
  ok(t.name === 'ducts_fan_check' && t.group === 'read' && t.description.length <= 600 && /^[a-z]+(_[a-z]+)+$/.test(t.name), 'the tool is named and described within the contract (read, <= 600 characters)', t.description.length);
  const m = await MK.build();
  const tools2 = A.fanTools({ W: () => m.w(), ToolError: Error, failed: (r) => { throw new Error(r.key); }, problemsOut: (l) => l.map((p) => p.code), notesOut: (l) => l });
  const o = tools2[0].run({ system: 'supply', fanPoints: [[0, 600], [200, 520], [400, 300], [600, 0]], efficiencyPercent: 55, supplyTempC: 14, surroundingTempC: 28, insulationMm: 25, equipPa: 150 });
  ok(o.fan.status === 'ok' && o.fan.shaftPowerW > 0 && o.balancing.terminals.length === 3 && o.heat.terminals.length === 3 && o.heat.totalW < 0, 'ducts_fan_check returns the working point, the balancing table and the heat as data', [o.fan, o.heat?.totalW]);
  const o2 = tools2[0].run({ system: 'supply' });
  ok(o2.fan.status === 'none' && o2.balancing.fanAssumed === true && o2.heat.reason === 'heat.notemps', 'with nothing typed or saved it says so instead of inventing a curve or temperatures');
}

console.log('== compare fans (several curves against the same duct system)');
{
  // Design 200 L/s at 400 Pa: k = 0.01. A: p = 1000 - 0.004 q² (parabola points) meets at 267.26 L/s (133.6 %). B: p = 500 - 0.004 q²: 500 = 0.014 q² → q = 188.98 (94.5 %).
  // C: p = 300 - 0.004 q² lies under 0.01 q² only past q = 0: at q = 0 the fan is 300 and the system 0, so it meets: q² = 300/0.014 → 146.4 L/s (73 %) — use a curve under the system everywhere instead.
  const A = { name: 'A', points: [[0, 1000], [250, 750], [500, 0]], effPct: 60 }, B = { name: 'B', points: [[0, 500], [150, 410], [250, 250]], effPct: 50 };
  const C = { name: 'C', points: [[100, 50], [200, 20], [300, 5]] };
  const design = { qLps: 200, pPa: 400 };
  const c = F.compareFans([A, B, C], design), wa = F.workingPoint(A, design), wb = F.workingPoint(B, design);
  ok(c.rows.length === 3 && c.rows[0].ok && near(c.rows[0].q, wa.q, 1e-9) && near(c.rows[0].p, wa.p, 1e-9) && near(c.rows[0].shaftW, wa.shaftW, 1e-9), 'row one is exactly the working point of the same curve', c.rows[0]);
  ok(c.rows[0].pct > 100 && !c.rows[0].short && c.rows[1].short === (wb.pct < 100), 'the generous fan reaches the design airflow; the other is short when its percent is under 100', [c.rows[0].pct, c.rows[1].pct]);
  ok(c.rows[2].status === 'short' && c.rows[2].ok, 'a curve under the system everywhere does not meet the duct system', c.rows[2]);
  ok(c.best === 0, 'best is the fan that meets the system and reaches the design airflow', c.best);
  const far = F.compareFans([A, { name: 'A2', points: [[0, 2000], [250, 1500], [500, 0]], effPct: 60 }], design);
  ok(far.best === 0 && far.rows[1].pct > far.rows[0].pct, 'of two that reach the design, the one with the least to spare is best');
  ok(F.compareFans([B, C], design).best === -1, 'none reaching the design airflow gives -1');
  const bad = F.compareFans([{ name: 'bad', points: [[5, 5]] }, A], design);
  ok(!bad.rows[0].ok && bad.rows[0].key === 'fan.few' && bad.best === 1, 'a bad curve keeps its error key in its row and does not stop the others', bad.rows[0]);
  ok(c.chart.fans.length === 3 && c.chart.fans[0].points.length > 10 && c.chart.system.length > 10 && c.chart.top >= 200 * 1.1, 'the chart carries each curve and the system curve');
  const cs = FM.cleanSettings({ candidates: Array.from({ length: 8 }, (_, i) => ({ name: 'F\u0001' + i + 'x'.repeat(80), points: [[0, 100], [10, 50]], effPct: 50 })) });
  ok(cs.candidates.length === 6 && cs.candidates[0].name.length === 60 && !/[\u0000-\u001f]/.test(cs.candidates[0].name), 'cleanSettings keeps six candidates and cleans the names', cs.candidates.length);
  ok(FM.cleanSettings({ fan: { points: [] } }).candidates.length === 0 && FM.cleanSettings(null).candidates.length === 0, 'an older settings object has an empty list');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail > 0 ? 1 : 0);
