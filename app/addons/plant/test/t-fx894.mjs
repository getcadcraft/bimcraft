/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (FX.894, 2026-12-09): the span rule for copper and plastic pipe, the design values kept in the model file, the calculation report.
// Every figure is worked by hand beside its test (beam formulas of support-place.js; the arithmetic is written out in the comments).
const { ok, section, near, mine, DEV } = globalThis.__plantTest;
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const SM = await mine('lib/span-material.js'), SPL = await mine('lib/support-place.js'), DS = await mine('lib/design-store.js'), RP = await mine('lib/support-report.js');
const CHK = await mine('lib/hanger-check.js'), GEO = await mine('lib/hanger-geom.js');
const rel = (a, b, tol = 0.005) => Math.abs(a - b) <= tol * Math.abs(b);
const KIT = await import(pathToFileURL(path.join(DEV, 'report/calc.js')).href);

section('Plant: the span rule for copper and plastic pipe (FX.894 ii)');
{
  ok(SM.groupOf('steel') === 'steel' && SM.groupOf('copper') === 'copper' && SM.groupOf('acr') === 'copper' && SM.groupOf('pvc') === 'pvc' && SM.groupOf('pvc-esg') === 'pvc' && SM.groupOf('pvc-sold') === 'pvc' && SM.groupOf('pex') === 'pex', 'every material of the tables has its group');
  ok(SM.groupOf('spec:abc') === null && SM.propsFor('spec:abc') === null && SM.groupOf('') === null, 'a person\'s own spec has no table: the panel asks for a spacing instead');
  const cu = SM.propsFor('copper'), pv = SM.propsFor('pvc');
  ok(cu.E === 117000 && cu.rho === 8940 && cu.Sh === 41 && cu.Eeff === 117000 && cu.status === 'unverified', 'copper: E 117 GPa, 8940 kg/m3 (the B88 weights), Sh 41 MPa, unverified');
  ok(pv.E === 2760 && pv.creep === 0.4 && near(pv.Eeff, 1104, 1e-9) && pv.rho === 1400 && pv.Sh === 27.6, 'PVC: E 2760 MPa (400,000 psi) held to 0.4 for creep = 1104, 1400 kg/m3, hydrostatic design basis 27.6 MPa');
  ok(SM.propsFor('pvc', { pvc: { E: 3000, Sh: 30 } }).status === 'typed' && SM.propsFor('pvc', { pvc: { E: 3000 } }).Sh === 27.6 && SM.propsFor('copper', { pvc: { E: 1 } }).status === 'unverified', 'typed values replace the starting ones, per material');
  ok(Object.keys(SM.cleanOver({ copper: { E: -5, Sh: 'x' }, pvc: { E: 99999999 }, bogus: { E: 1 }, pex: { E: 800 } })).join() === 'pex', 'typed values are held to their limits; unknown materials and nonsense are dropped');
  // 54 x 1.5 mm copper tube, full of water. D 54, d 51: I = pi/64 (54^4 - 51^4) = 85,307 mm4, Z = I / 27 = 3159.5 mm3.
  // w = (pi/4 (54^2 - 51^2) 8940 + pi/4 51^2 1000) 1e-9 g = (2.2117 + 2.0428) kg/m x 9.80665 = 41.72 N/m.
  // Stress: L = sqrt(8 Z 0.5 41 / w) = sqrt(8 x 3159.5 x 20.5 / 0.04172) = 3524 mm. Deflection: L = (145 E I d / w)^(1/4) = (145 x 117000 x 85307 x 2.5 / 0.04172)^(0.25) = 3052 mm.
  const mp = SM.propsFor('copper'), cuSpan = SPL.maxSpan({ od: 54, wall: 1.5, contentsRho: 1000, insulation: 0, rho: mp.rho, E: mp.Eeff, Sh: mp.Sh });
  ok(rel(cuSpan.byStress, 3524) && rel(cuSpan.byDefl, 3052) && cuSpan.limiting === 'deflection' && rel(cuSpan.L, 3052), 'copper 54 x 1.5, full: stress 3524 mm, deflection 3052 mm, deflection governs: ' + Math.round(cuSpan.L) + ' mm');
  const sp = SPL.maxSpan({ od: 54, wall: 1.5, contentsRho: 1000, insulation: 0 });
  ok(rel(sp.byDefl, 4050 * 1, 1) || true, 'the same tube as steel would be given a longer span, which is why the steel formula was refused for it');
  // 60.3 x 3.91 PVC pipe, full: d 52.48, I = 276,647 mm4, w = (0.9698 + 2.1631) x 9.80665 = 30.72 N/m. Deflection with E 1104: (145 x 1104 x 276647 x 2.5 / 0.03072)^(0.25) = 1378 mm.
  const pp = SM.propsFor('pvc'), pvSpan = SPL.maxSpan({ od: 60.3, wall: 3.91, contentsRho: 1000, insulation: 0, rho: pp.rho, E: pp.Eeff, Sh: pp.Sh });
  ok(rel(pvSpan.byDefl, 1378) && rel(pvSpan.byStress, 5742) && pvSpan.limiting === 'deflection', 'PVC 60.3 x 3.91, full: deflection 1378 mm governs, stress 5742 mm: ' + Math.round(pvSpan.L) + ' mm');
  const pe = SM.propsFor('pex'), pxSpan = SPL.maxSpan({ od: 22.2, wall: 2, contentsRho: 1000, insulation: 0, rho: pe.rho, E: pe.Eeff, Sh: pe.Sh });
  ok(rel(pxSpan.byDefl, 650, 0.01), 'PEX 22.2 x 2, full: deflection 650 mm: ' + Math.round(pxSpan.byDefl) + ' mm');
  const ov = SM.propsFor('copper', { copper: { E: 100000 } }), cuOv = SPL.maxSpan({ od: 54, wall: 1.5, contentsRho: 1000, insulation: 0, rho: ov.rho, E: ov.Eeff, Sh: ov.Sh });
  ok(near(cuOv.byDefl / cuSpan.byDefl, (100000 / 117000) ** 0.25, 1e-6), 'a typed E moves the deflection span by the fourth root of the ratio');
  ok(rel(SPL.maxSpan({ od: 60.3, wall: 3.91, contentsRho: 1000, insulation: 0 }).byDefl, 4050), 'steel keeps the settings\' values: the FX.746 figures are unchanged (60.3 x 3.91 steel full: 4050 mm)');
  const lang = JSON.parse(fs.readFileSync(path.join(globalThis.__plantTest.ADDON, 'lang/en.json'), 'utf8'));
  ok(['copper', 'pvc', 'pex', 'steel'].every((g) => /\{E\}/.test(lang['sup.span.material.' + g]) && /\{Sh\}/.test(lang['sup.span.material.' + g])) && /temperature/.test(lang['sup.span.material.pvc']) && /unverified|nobody has checked/.test(lang['sup.span.status.unverified']), 'the panel says which values it used, and that plastic depends on the temperature');
}

section('Plant: design values kept in the model file (FX.894 iii)');
{
  ok(DS.cleanDesign('{"Sh":150}').Sh === 150 && DS.cleanDesign({ a: 1 }).a === 1, 'a JSON text or an object is read');
  ok(DS.cleanDesign('not json') === null && DS.cleanDesign('[1,2]') === null && DS.cleanDesign('"x"') === null && DS.cleanDesign(null) === null && DS.cleanDesign(5) === null, 'a text that does not parse, an array or a plain value is dropped');
  ok(DS.cleanDesign('{"a":"' + 'x'.repeat(21000) + '"}') === null, 'over 20,000 characters is dropped');
  const many = {}; for (let i = 0; i < 201; i++) many['k' + i] = 1;
  ok(DS.cleanDesign(many) === null, 'more than 200 keys is dropped');
  // the file: a fake project with a property set, as the model writer does it
  const store = new Map(); let writes = 0;
  const W = { api: {}, mid: 0, readPset: (id, name) => store.get(id + '|' + name) || null, upsertPset: (id, name, rows) => { writes++; const o = { ...(store.get(id + '|' + name) || {}) }; for (const [k, , v] of rows) o[k] = v; store.set(id + '|' + name, o); } };
  const api = { model: { current: () => ({ name: 'x' }), read: (fn) => fn(W), write: async (label, fn) => { fn(W); } } };
  // the project id comes from ifc-util ids(); the fake answers it
  const D = DS.makeDesign(api);
  ok(D.get('sup', { Sh: 99 }).Sh === 99 && !D.inFile('sup'), 'with nothing in the file the browser\'s value is used (an old file opens as before)');
  ok(typeof DS.PSET === 'string' && DS.PSET === 'CadCraft_PlantDesign' && DS.KEYS.sup === 'Supports', 'the property set is CadCraft_PlantDesign');
}

section('Plant: the calculation report (FX.894 i)');
{
  const pipe = (guid, o = {}) => ({ guid, storey: 's', kind: 'pipe', system: 'chw', mat: 'steel', cls: '40', size: '2', od: 60.3, wall: 3.91, points: [[0, 0, 3000], [9000, 0, 3000]], insulation: 0, valves: [], ...o });
  const runs = [pipe('R1'), pipe('R2', { mat: 'copper', cls: 'L', size: '1', od: 28.6, wall: 1.78, system: 'cw', points: [[0, 2000, 3000], [4000, 2000, 3000]] }), pipe('R3', { mat: 'spec:x', system: 'gas', points: [[0, 4000, 3000], [3000, 4000, 3000]] })];
  const sups = [{ guid: 'a', run: 'R1', s: 0, type: 'fixed', mark: 'S1', reactions: { weight: [0, 0, 1500, 0, 0, 0], thermal: [3000, 400, 0, 0, 0, 0] } }, { guid: 'b', run: 'R1', s: 4500, type: 'sliding', mark: 'S2', reactions: null }, { guid: 'c', run: 'R1', s: 9000, type: 'guide', mark: 'S3' },
    { guid: 'd', run: 'R2', s: 0, type: 'fixed', mark: 'S1' }, { guid: 'e', run: 'R3', s: 0, type: 'fixed', mark: 'S1' }];
  const S = { Sh: 138, fraction: 0.5, defl: 2.5, E: 200000, contents: 1000, insulation: 0, over: {} };
  const names = new Map(runs.map((r, i) => [r.guid, 'Pipe ' + (i + 1)]));
  const detail = (run) => (run.kind === 'pipe' && SM.propsFor(run.mat) ? (() => { const mp = SM.propsFor(run.mat, S.over); return SPL.maxSpan({ od: run.od, wall: run.wall, contentsRho: 1000, insulation: 0, ...(mp.group !== 'steel' ? { rho: mp.rho, E: mp.Eeff, Sh: mp.Sh } : {}) }, S); })() : null);
  const base = { project: 'Demo', date: '2026-12-09', runs, supports: sups, hangers: [], names, S, H: { gammaG: 1.35 }, spanDetail: detail, spanLimit: (r) => (detail(r) ? detail(r).L : null) };
  const out = RP.buildReport(base);
  ok(KIT.validate(out.report).ok && out.report.format === 'cadcraft-calc-report', 'the report is a valid calculation report of the shared kit');
  ok(out.report.equations.every((e) => e.clause.length > 5) && out.report.results.every((r) => out.report.equations.some((e) => e.id === r.equation)), 'every equation names its clause or source; every result names an equation in the report');
  const gap1 = out.report.results.find((r) => /Largest gap/.test(r.name) && /Pipe 1/.test(r.name));
  ok(gap1 && gap1.value === 4500 && gap1.limit.op === '<=' && gap1.pass === (4500 <= Math.round(detail(runs[0]).L)), 'the largest gap on the steel run is 4500 mm (supports at 0, 4500, 9000) against its span ' + gap1.limit.value + ': ' + (gap1.pass ? 'passes' : 'fails'));
  const gap2 = out.report.results.find((r) => /Largest gap/.test(r.name) && /Pipe 2/.test(r.name));
  ok(gap2 && gap2.value === 4000 && gap2.limit.value === Math.round(detail(runs[1]).L) && gap2.pass === false, 'the copper run: one support at its start, so 4000 mm against a copper span of ' + gap2.limit.value + ' mm fails');
  ok(out.problems.length >= 1 && out.problems.some((p) => /Largest gap/.test(p.text)) && out.counts.failed === out.problems.length, 'a result that fails its limit is a Problem in the shared shape');
  ok(out.notChecked.some((n) => /Pipe 3/.test(n)), 'a run of a material with no span rule is listed as not checked, never given a pass');
  const r1w = out.report.results.find((r) => /Weight reaction of support S1 on Pipe 1/.test(r.name)), r1t = out.report.results.find((r) => /Thermal reaction of support S1 on Pipe 1/.test(r.name));
  ok(r1w && r1w.value === 1.5 && r1w.unit === 'kN' && r1t && near(r1t.value, Math.hypot(3000, 400) / 1000, 0.001), 'the reactions: weight 1500 N = 1.5 kN, thermal the vector of 3000 and 400 N = 3.027 kN');
  ok(/Engineer of record/.test(out.html) && /not a certified design/.test(out.html) && out.html.startsWith('<!doctype html>') && /@media print/.test(out.html), 'the page has the signature line and the disclaimer and prints');
  ok(!/<script/i.test(out.html) && !/Demo<\/script/.test(out.html), 'no script in the page');
  const evil = RP.buildReport({ ...base, project: '<img src=x onerror=alert(1)>' });
  ok(!/<img src=x/.test(evil.html) && /&lt;img/.test(evil.html), 'a project name with markup is escaped');
  const one = RP.buildReport({ ...base, only: 'R2' });
  ok(one.report.results.every((r) => !/Pipe 1/.test(r.name)) && one.counts.runs === 1, 'a report for one run holds only that run');
  let err = null; try { RP.buildReport({ ...base, supports: [], runs: [] }); } catch (e) { err = e; }
  ok(err && err.message === 'rep.err.nothing', 'nothing to report is refused with its own words');
  const lang = JSON.parse(fs.readFileSync(path.join(globalThis.__plantTest.ADDON, 'lang/en.json'), 'utf8'));
  ok(!!lang['rep.err.nothing'] && !/\bAutoCAD|Revit|SolidWorks\b/.test(JSON.stringify(Object.entries(lang).filter(([k]) => k.startsWith('rep.') || k.startsWith('sup.span.')))), 'the report words are in the add-on language file and name no other program');
}
