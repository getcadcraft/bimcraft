#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* FX.1354 air side and cooling: hvac-air.js checked by hand values. node tools/bimcraft-test/hvac-air-test.mjs */
const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
const A = await import(new URL('hvac-air.js', D));
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + ' ' + d); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
const s25 = A.airState(25, 0.5);
ok(near(s25.w * 1000, 9.9, 0.15) && near(s25.h / 1000, 50.3, 0.5), 'moist air at 25 C 50 %: 9.9 g/kg, 50.3 kJ/kg (psychrometric chart)', JSON.stringify(s25));
const zones = [{ id: 'Z1', name: 'Living', cool: 2400, area: 30, C: 6e6, rooms: [] }, { id: 'Z2', name: 'Bed', cool: 600, area: 12, C: 2.4e6, rooms: [] }, { id: 'Z3', name: 'Store', cool: 0, area: 4, C: 8e5, rooms: [] }];
const sys = A.buildAirSystem({ zones });
const b = sys.branches[0];
ok(sys.branches.length === 2 && near(b.V, 2400 / (1.204 * 1006 * 11), 1e-6), 'supply air carries the sensible load: Q / (rho cp dT)', b.V);
ok(sys.branches.every((x) => x.V / (Math.PI * (x.mm / 1000) ** 2 / 4) <= 4.0001), 'branch ducts keep the air at 4 m/s or less');
ok(near(sys.ahu.V, sys.branches.reduce((s, x) => s + x.V, 0), 1e-9) && near(sys.ahu.fresh, 0.042, 1e-9), 'the air handler carries the sum; fresh air 1 L/s per m2');
ok(sys.ahu.total >= sys.ahu.sensible && sys.ahu.latent > 0 && sys.ahu.water > 0, 'warm humid outside air is dried: a latent share', JSON.stringify(sys.ahu));
ok(near(sys.fan.power, sys.ahu.V * sys.fan.dp / 0.6, 1e-9) && sys.notes.includes('ahu-generic'), 'fan power = flow x pressure / efficiency');
const withRun = A.buildAirSystem({ zones, equipment: [{ kind: 'ahu', tag: 'AHU-7' }], runs: [{ kind: 'duct', system: 'supply', points: [[0, 0, 0], [30000, 0, 0]] }] });
ok(withRun.ahu.tag === 'AHU-7' && withRun.mains.length === 30, 'the model\'s air handler and supply duct are used');
let threw = false; try { A.buildAirSystem({ zones, supplyT: 25, roomT: 24 }); } catch { threw = true; }
ok(threw, 'supply air warmer than the room is refused');
for (const lib of ['buildings', 'ibpsa', 'aixlib']) {
  const m = A.toModelicaAir(sys, { library: lib });
  ok(m.ok && m.text.includes('Fluid.HeatExchangers.HeaterCooler_u coil') && m.text.includes('Fluid.Actuators.Dampers.Exponential dam_z1'), lib + ': air Modelica text passes the structure check', JSON.stringify(m.problems.slice(0, 3)));
}
const r = A.simulateAir(sys);
ok(r.zones.every((z) => near(z.Tend, 24, 0.3)), 'the dampers hold each room at its set point', r.zones.map((z) => z.Tend.toFixed(2)).join());
ok(r.energy.cooling > 0 && r.energy.electric > r.energy.cooling / 3 && near(r.energy.peak, sys.ahu.total, sys.ahu.total * 0.02), 'energy and peak are reported', JSON.stringify(r.energy));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
