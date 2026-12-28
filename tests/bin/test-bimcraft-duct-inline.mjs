#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft-duct-inline.mjs` (MW.1247): in-line losses on the duct paths, a terminal's own pressure, and a unit's scheduled airflow
 * against its terminals. `--fixture <file.ifc>` writes the model the browser test opens.
 */
import path from 'node:path';
import fs from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const V = (f) => pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', f)).href;
const map = { 'manifold-3d': V('manifold-3d/current/manifold.js'), proj4: V('proj4/current/proj4.esm.min.js'), three: V('three/current/three.module.js'), delaunator: V('delaunator/current/index.js'), 'robust-predicates': V('robust-predicates/current/index.js') };
register('data:text/javascript,' + encodeURIComponent(`const m = ${JSON.stringify(map)};
export async function resolve(spec, ctx, next) { if (m[spec]) return { url: m[spec], shortCircuit: true }; return next(spec, ctx); }`), import.meta.url);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

let good = 0, bad = 0;
const ok = (c, label, detail) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && detail !== undefined ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };

const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const F = await imp('mep-fan-model.js'), FLOW = await imp('mep/flow.js'), NET = await imp('mep/network.js'), UA = await imp('mep/unit-air.js'), U = await imp('mep-calc-units.js');
const M = await imp('mep-model.js'), C = await imp('mep-calc.js'), E = await imp('mep/equipment.js'), PORTS = await imp('mep/ports.js'), MM = await imp('mep-missing.js');
const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), NM = await imp('new-model.js');
const { CONNECTOR_PSET } = await imp('family-model.js');

async function building() {
  const log = console.log; console.log = () => {};
  const eng = await IfcModel.create(WebIFC, null);
  await eng.load(new TextEncoder().encode(NM.newBuilding({ name: 'MI', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'm.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  console.log = log;
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const lvl = OPS.snapshotModel(ed).levels[0].guid, go = (op) => ed.modelChange(op, { label: 't' });
  return { ed, w, lvl, go };
}
const diffuser = (B, x, y, tag) => [...B.go(E.placeEquipment({ storey: B.lvl, kind: 'diffuser', values: { neck: 250, face: 400, system: 'supply' }, x, y, z: 2700, rot: 0, tag, name: 'diffuser' })).made.keys()][0];
const portAt = (B, guid) => PORTS.readPorts(B.w()).find((p) => p.ownerGuid === guid && p.kind === 'duct');
const duct = (B, points) => B.go(M.placeRun({ storey: B.lvl, kind: 'duct', system: 'supply', shape: 'rect', w: 200, h: 150, flow: 0, points }));


/** The Goal's model: AHU-1, a main with a fire damper, two branches with a volume damper each, two diffusers. `parts` false: no dampers. */
async function duty({ parts = true } = {}) {
  const B = await building(), place = (spec) => [...B.go(E.placeEquipment({ storey: B.lvl, ...spec })).made.keys()][0];
  const ahu = place({ kind: 'ahu', values: {}, x: 0, y: 0, rot: 0, tag: 'AHU-1', name: 'Air handler' });
  const out = E.portsAt(E.readEquipment(B.w()).find((e) => e.guid === ahu)).find((p) => p.name === 'supply').at, z = out[2];
  const d1 = diffuser(B, 8000, 3000, 'D-1'), d2 = diffuser(B, 12000, -3000, 'D-2');
  const a = portAt(B, d1).at, b = portAt(B, d2).at;
  const dct = (points, valves) => [...B.go(M.placeRun({ storey: B.lvl, kind: 'duct', system: 'supply', shape: 'rect', w: 300, h: 250, flow: 0, points, ...(parts && valves ? { valves } : {}) })).made.keys()][0];
  const main = dct([out, [14000, out[1], z]], [{ s: 1500, kind: 'damper-fire' }]);
  const br1 = dct([[8000, out[1], z], [a[0], a[1], z], a], [{ s: 800, kind: 'damper-volume' }]);
  const br2 = dct([[12000, out[1], z], [b[0], b[1], z], b], [{ s: 800, kind: 'damper-volume' }]);
  B.go(C.setLoad(d1, { airflowLps: 240 })); B.go(C.setLoad(d2, { airflowLps: 240 }));
  return { B, ahu, d1, d2, main, br1, br2 };
}

if (process.argv.includes('--fixture')) {
  const out = process.argv[process.argv.indexOf('--fixture') + 1];
  const d = await duty();
  fs.writeFileSync(out, d.B.ed.save());
  console.log('written ' + out);
  process.exit(0);
}
const check = (B, opts) => C.calcDucts(B.w(), { system: 'supply', opts: opts || {} });
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

console.log('== in-line losses');
{
  const plain = await duty({ parts: false }), with_ = await duty();
  const p = check(plain.B), r = check(with_.B);
  ok(p.ok && r.ok, 'both checks run', [p.key, r.key]);
  ok(!p.res.segs.some((s) => 'inline' in s) && !('termIncluded' in p.res), 'without parts no new field appears', p.res);
  const list = FLOW.criticalLosses(r.res).filter((x) => x.what === 'inline');
  ok(list.map((x) => x.kind).join() === 'damper-fire,damper-volume', 'the critical path lists the fire damper then the volume damper', list);
  const sum = list.reduce((n, x) => n + x.pa, 0);
  ok(sum > 0 && near(r.res.fanPa, p.res.fanPa + sum, 1e-6), 'the fan pressure is higher by exactly their sum', [p.res.fanPa, r.res.fanPa, sum]);
  const seg = r.res.segs.find((s) => s.inline?.[0].kind === 'damper-fire');
  ok(near(list[0].pa, 0.15 * 1.204 * seg.V ** 2 / 2), 'usual K times the velocity pressure of the run at the design airflow', [list[0].pa, seg.V]);
  const total = FLOW.criticalLosses(r.res).reduce((n, x) => n + x.pa, 0);
  ok(near(total, r.res.fanPa), 'the list adds up to the fan pressure', [total, r.res.fanPa]);

  // a typed coefficient, then a typed pressure (wins), then clearing
  const idx = () => M.readRuns(with_.B.w()).find((x) => x.guid === with_.main).valves;
  with_.B.go(M.setInlineLoss(with_.main, 0, { lossK: 1.5 }));
  ok(idx()[0].lossK === 1.5 && !('lossPa' in idx()[0]), 'K is kept on the part', idx());
  ok(near(FLOW.criticalLosses(check(with_.B).res).find((x) => x.kind === 'damper-fire').pa, 1.5 * 1.204 * seg.V ** 2 / 2), 'the typed K is used');
  with_.B.go(M.setInlineLoss(with_.main, 0, { lossPa: 40 }));
  const fp = FLOW.criticalLosses(check(with_.B).res).find((x) => x.kind === 'damper-fire');
  ok(idx()[0].lossPa === 40 && !('lossK' in idx()[0]) && fp.pa === 40 && fp.typed === 'pa', 'a typed pressure replaces K and reads "typed"', [idx(), fp]);
  ok(FLOW.inlineLosses([{ kind: 'damper-fire', lossK: 9, lossPa: 3 }], 5)[0].pa === 3, 'lossPa wins over lossK');
  with_.B.go(M.setInlineLoss(with_.main, 0, {}));
  ok(!('lossK' in idx()[0]) && !('lossPa' in idx()[0]) && near(check(with_.B).res.fanPa, r.res.fanPa), 'cleared: the usual value again');

  // a manufacturer's family has no usual value
  const fam = FLOW.inlineLosses([{ kind: 'oem', fam: 'x', index: 0 }], 5)[0];
  ok(fam.pa === 0 && fam.noValue === true && FLOW.inlineLosses([{ kind: 'oem', fam: 'x', lossPa: 12 }], 5)[0].pa === 12, 'a family counts 0 and is flagged until a value is typed');

  // balancing table: the same function, both numbers
  const fr = F.fanResults(check(with_.B), {}), rows = fr.balance.rows;
  ok(fr.balance.ok && fr.balance.damperLoss && rows.every((x) => x.ownOpenPa > 0), 'the balancing table has the open dampers’ own loss beside what they take up', rows);
  const res2 = check(with_.B).res;
  ok(rows.every((x) => near(x.damperPa, res2.critical.dp - res2.terminals.find((t) => t.key === x.key).dp, 1e-6)), 'and the take-up is the path difference, losses included', rows);
  const pr = F.fanResults(check(plain.B), {});
  ok(!('damperLoss' in pr.balance) && !('ownTerm' in pr.balance) && pr.balance.rows.every((x) => !('ownOpenPa' in x)), 'without parts the table has no new field');

  // a terminal's own pressure replaces the typed default for that terminal only
  const base = check(with_.B).res, far = base.critical.label, other = base.terminals.find((t) => t.label !== far);
  with_.B.go(E.changeEquipment(other.label, { values: { terminalPa: 60 } }));
  const t1 = check(with_.B, { termDpPa: 20 }).res;
  ok(t1.termIncluded && t1.critical.label === other.label && near(t1.critTermPa, 60) && near(t1.fanPa, t1.critical.dp + 60), 'its own pressure makes it the critical path', [t1.critical.label, t1.fanPa]);
  const fr1 = F.fanResults(check(with_.B, { termDpPa: 20 }), { fan: { termDpPa: 20 } });
  ok(fr1.balance.ownTerm === 1 && near(fr1.balance.rows.find((x) => x.key === t1.terminals.find((t) => t.label === far).key).damperPa, t1.critical.dp + 60 - (base.critical.dp + 20), 1e-6), 'the others keep the fold’s default in the balancing table', fr1.balance.rows);
  with_.B.go(E.changeEquipment(other.label, { values: { terminalPa: '' } }));
  ok(!('terminalPa' in E.readEquipment(with_.B.w()).find((e) => e.guid === other.label).values) && near(check(with_.B).res.fanPa, r.res.fanPa), 'emptied, it goes');
}

console.log('== units against their terminals');
{
  const { B, ahu } = await duty();
  const units = (limit) => UA.unitAirflows(C.unitNetwork(B.w()), { limitPct: limit });
  let u = units(5);
  ok(u.length === 1 && u[0].state === 'none', 'no scheduled airflow: listed once', u);
  ok(MM.findMissing(B.w(), {}).items.filter((x) => x.what === 'scheduled').length === 1, 'and once in Missing inputs');
  B.go(E.changeEquipment(ahu, { values: { scheduledFlow: 500 } }));
  u = units(5);
  ok(u.length === 1 && u[0].terminals === 480 && Math.round(u[0].pct) === 96 && u[0].state === 'equal', '500 against 240 + 240: 96 %, inside 5 %', u);
  u = units(3);
  ok(u[0].state === 'short' && near(u[0].diff, -20), 'limit 3 %: short by 20', u);
  B.go(E.changeEquipment(ahu, { values: { scheduledFlow: 400 } }));
  ok(units(5)[0].state === 'over', 'over when the terminals add up to more');
  ok(!MM.findMissing(B.w(), {}).items.some((x) => x.what === 'scheduled'), 'typed: no longer missing');
  ok(UA.cleanLimit(0) === 5 && UA.cleanLimit(26) === 5 && UA.cleanLimit(1) === 1 && UA.cleanLimit(25) === 25, 'the limit is 1 to 25, 5 to start');
  ok(near(U.read('airflow', '1000', true), 471.947, 1e-3), 'cfm typed is kept in L/s');
}
{
  // a nested terminal box and the return side, on a hand-made network
  const port = (unit, flow, node) => ({ unit, flow, node });
  const units = [{ key: 'ahu', name: 'AHU', kind: 'ahu', scheduled: 500 }, { key: 'box', name: 'VAV', kind: 'terminal', scheduled: 200 }, { key: 'lone', name: 'F', kind: 'fan', scheduled: 100 }];
  const supply = { system: 'supply', segs: [{ a: 'n0', b: 'n1' }, { a: 'n1', b: 'd1' }, { a: 'n1', b: 'bi' }, { a: 'bo', b: 'd2' }, { a: 'bo', b: 'd3' }],
    ports: [port('ahu', 'SOURCE', 'n0'), port('box', 'SINK', 'bi'), port('box', 'SOURCE', 'bo')], terminals: [{ node: 'd1', lps: 300 }, { node: 'd2', lps: 100 }, { node: 'd3', lps: 100 }] };
  const ret = { system: 'return', segs: [{ a: 'g', b: 'r' }], ports: [port('ahu', 'SINK', 'r')], terminals: [{ node: 'g', lps: 450 }] };
  const u = UA.unitAirflows({ units, systems: [supply, ret] });
  const at = (k, side) => u.find((x) => x.key === k && x.side === side);
  ok(at('box', 'supply').terminals === 200 && at('box', 'supply').state === 'equal', 'the box is compared with its own diffusers', u);
  ok(at('ahu', 'supply').terminals === 500 && at('ahu', 'supply').count === 2, 'and counts as one consumer of its air handler', at('ahu', 'supply'));
  ok(at('ahu', 'return').terminals === 450 && at('ahu', 'return').state === 'short', 'return side is a second line', at('ahu', 'return'));
  ok(at('lone', 'supply').state === 'nothing', 'nothing joined');
}
console.log('\n' + good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
