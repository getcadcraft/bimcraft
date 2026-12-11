/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (FX.855): duct supports and shared hangers. Every figure is worked by hand beside its test.
const { ok, section, near, mine } = globalThis.__plantTest;
const HC = await mine('lib/hanger-calc.js'), HG = await mine('lib/hanger-geom.js'), CK = await mine('lib/hanger-check.js'), SH = await mine('lib/hanger-sheet.js');
const rel = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol * Math.abs(b);
const G = 9.80665;

section('Plant: hanger weights (FX.855)');
{
  // 4" Sch 40 steel: OD 114.3, wall 6.02; B36.10M's own formula 0.0246615 (D - t) t kg/m = 16.07 kg/m; water inside pi/4 x 102.26^2 = 8.21 kg/m
  const pipe = { guid: 'p', kind: 'pipe', system: 'chw', mat: 'steel', od: 114.3, wall: 6.02, insulation: 0 };
  const m = HC.unitMass(pipe);
  ok(rel(m.parts.wall, 0.0246615 * (114.3 - 6.02) * 6.02) && rel(m.parts.contents, Math.PI / 4 * 102.26 ** 2 * 1e-3) && rel(m.kgm, 24.29, 2e-3), 'a full 4" Sch 40 water pipe: ' + m.kgm.toFixed(2) + ' kg/m');
  ok(HC.unitMass({ ...pipe, system: 'gas' }).parts.contents === 0 && rel(HC.unitMass(pipe, { contents: 0 }).kgm, m.parts.wall), 'a gas pipe is empty; typed contents of 0 empties any');
  ok(HC.unitMass({ ...pipe, mat: 'pvc' }).kgm === null && HC.unitMass({ ...pipe, mat: 'pvc' }).missing.includes('rhoPvc'), 'PVC has no built-in density: the weight waits for the typed one');
  ok(HC.unitMass({ ...pipe, insulation: 25 }).missing.includes('insRho'), 'insulation without a typed density is not silently left out');
  // 600 x 300 duct of 0.8 mm steel: 1800 x 0.8 x 7850e-6 = 11.30 kg/m
  const duct = { guid: 'd', kind: 'duct', system: 'supply', shape: 'rect', w: 600, h: 300, insulation: 0 };
  ok(HC.unitMass(duct).missing.includes('sheetT'), 'a duct waits for the typed sheet thickness');
  ok(rel(HC.unitMass(duct, { sheetT: 0.8 }).kgm, 11.304) && rel(HC.unitMass(duct, { sheetT: 0.8, sheetExtra: 25 }).kgm, 14.13), 'duct sheet weight, and the allowance for joints');
  ok(HC.unitMass(duct, { kgm: { d: 20 } }).kgm === 20, 'a typed kg/m replaces the sum');
}

section('Plant: sharing a run between its supports (FX.855)');
{
  const w = 1;   // N/mm
  const c = HC.shareRun({ length: 6000, supports: [0, 3000, 6000], w, method: 'continuous' });
  ok(rel(c[0], 0.375 * 3000) && rel(c[1], 1.25 * 3000) && rel(c[2], 0.375 * 3000), 'two equal spans as a continuous beam: 3/8, 10/8, 3/8 wL');
  const tr = HC.shareRun({ length: 6000, supports: [0, 3000, 6000], w, method: 'tributary' });
  ok(near(tr[0], 1500) && near(tr[1], 3000) && near(tr[2], 1500), 'half span each side');
  const ends = HC.shareRun({ length: 6000, supports: [1000, 5000], w });
  ok(near(ends[0], 3000) && near(ends[1], 3000), 'free ends: the end lengths go to the end supports');
  const held = HC.shareRun({ length: 6000, supports: [1000, 5000], w, held: true });
  ok(near(held[0], 2500) && near(held[1], 2500), 'held ends take half the end length');
  const cont = HC.shareRun({ length: 8000, supports: [500, 2600, 5100, 7500], w, points: [{ s: 4000, P: 200 }], method: 'continuous' });
  ok(rel(cont.reduce((a, b) => a + b, 0), 8200, 1e-6), 'the continuous beam keeps every newton: weight and valve');
  const v = HC.shareRun({ length: 4000, supports: [0, 4000], w: 0, points: [{ s: 1000, P: 400 }] });
  ok(near(v[0], 300) && near(v[1], 100), 'a valve is split by statics');
  const same = HC.shareRun({ length: 4000, supports: [2000, 2010], w });
  ok(near(same[0], 2000) && near(same[1], 2000), 'two supports at one place share it');
}

section('Plant: the channel, rods and anchors (FX.855)');
{
  // simple span, point load at mid: M = PL/4, delta = PL^3/48EI; UDL: 5wL^4/384EI
  const EI = 210000 * 1e5;
  const a = HC.channelBeam({ x0: 0, x1: 1000, supports: [0, 1000], loads: [{ x: 500, P: 1000 }], EI });
  ok(rel(a.M, 250000) && rel(a.defl, 1000 * 1000 ** 3 / (48 * EI)) && near(a.R[0], 500, 1e-6), 'point load at mid span');
  const b = HC.channelBeam({ x0: 0, x1: 1000, supports: [0, 1000], w: 2, EI });
  ok(rel(b.M, 2 * 1e6 / 8) && rel(b.defl, 5 * 2 * 1000 ** 4 / (384 * EI)), 'uniform load');
  const c = HC.channelBeam({ x0: 0, x1: 500, loads: [{ x: 500, P: 1000 }], w: 1, EI });
  ok(rel(c.fixM, 500000 + 125000) && near(c.fixV, 1500) && rel(c.defl, 1000 * 500 ** 3 / (3 * EI) + 500 ** 4 / (8 * EI)), 'cantilever: wall moment and tip deflection PL^3/3EI + wL^4/8EI');
  const o = HC.channelBeam({ x0: -100, x1: 1100, supports: [0, 1000], loads: [{ x: 250, P: 800 }], EI });
  ok(near(o.R[0], 600, 1e-6) && near(o.R[1], 200, 1e-6), 'reactions by statics, with overhangs');
  // a box without lips: back 40 x 2 and two sides 2 x 38
  const s = HC.sectionProps({ h: 40, b: 40, c: 0, t: 2 });
  const A = 80 + 2 * 76, zc = (80 * 1 + 152 * 21) / A, I = 40 * 8 / 12 + 80 * (zc - 1) ** 2 + 2 * (2 * 38 ** 3 / 12 + 76 * (21 - zc) ** 2);
  ok(near(s.A, A) && near(s.zc, zc) && rel(s.Iy, I, 1e-9) && rel(s.Wy, I / Math.max(zc, 40 - zc), 1e-9), 'gross section from the dimensions');
  ok(HC.channelProps({ h: 40, b: 40, c: 0, t: 2, I: 5, W: 2 }).Iy === 50000 && HC.channelProps({ h: 40, b: 40, c: 0, t: 2, I: 5, W: 2 }).from === 'typed', 'typed I and W (cm4, cm3) replace it');
  // ISO 898-1 tensile stress areas: M8 36.6, M10 58.0, M12 84.3, M16 157
  ok([['M8', 36.6], ['M10', 58.0], ['M12', 84.3], ['M16', 157]].every(([k, v]) => Math.abs(HC.rodArea(k) - v) < 0.5), 'tensile stress areas');
  const r = HC.rodTension({ size: 'M10', cls: '4.6', cut: true });
  ok(rel(r.FtRd, 0.9 * 400 * 57.99 * 0.85 / 1.25, 2e-3), 'M10 class 4.6 cut thread: ' + (r.FtRd / 1000).toFixed(2) + ' kN');
  ok(rel(HC.rodTension({ size: 'M10', cls: '4.6', cut: false }).FtRd, r.FtRd / 0.85, 1e-9), 'without the 0.85');
  ok(HC.anchorUse(1000, 0, null, null) === null && HC.anchorUse(1000, 0, 4000, null) === 0.25 && HC.anchorUse(1000, 500, 4000, null) === null, 'no resistance typed, no verdict');
  ok(rel(HC.anchorUse(2000, 3000, 4000, 4000), 0.5 ** 1.5 + 0.75 ** 1.5, 1e-9), 'tension with shear: the 1.5 interaction');
  const p = HC.postBuckling({ A: 300, imin: 15, length: 1000, K: 2, fy: 235, curve: 'c' });
  const lam = (2000 / 15) / (Math.PI * Math.sqrt(210000 / 235)), phi = 0.5 * (1 + 0.49 * (lam - 0.2) + lam * lam);
  ok(rel(p.lambda, lam, 1e-9) && rel(p.chi, 1 / (phi + Math.sqrt(phi * phi - lam * lam)), 1e-9), 'post buckling, curve c');
}

section('Plant: hanger geometry, parts and checks (FX.855)');
{
  const mk = (guid, y, z, o) => ({ guid, storey: 'L0', points: [[0, y, z], [12000, y, z]], insulation: 0, valves: [], ...o });
  const pipe = mk('P', 0, 3000, { kind: 'pipe', system: 'chw', mat: 'steel', size: '4', od: 114.3, wall: 6.02 });
  const duct = mk('D', 700, 3100, { kind: 'duct', system: 'supply', shape: 'rect', w: 600, h: 300 });
  const runs = new Map([['P', pipe], ['D', duct]]);
  const def = HG.cleanDef({ arr: 'trapeze', run: 'P', s: 3000, runs: ['P', 'D'], top: 4000 });
  const g = HG.build(def, runs);
  // pipe bottom 2942.85, duct bottom 2950: the channel's top is at the lower one; rods 50 outside the services; the channel 50 past each rod
  ok(g.ok && near(g.zTop, 3000 - 57.15) && g.services.map((s) => s.guid).join() === 'P,D' && near(g.services[1].v, 700), 'a trapeze across a pipe and a duct');
  ok(near(g.rods[0].v, -57.15 - 50) && near(g.rods[1].v, 700 + 300 + 50) && near(g.channel.v0, g.rods[0].v - 50) && near(g.channel.v1, g.rods[1].v + 50), 'rods and channel ends');
  ok(near(g.rods[0].z1 - g.rods[0].z0, 4000 - (2942.85 - 41)), 'rod length from the channel underside to the structure');
  const parts = HG.partsOf(g, def), q = (k) => parts.filter((x) => x.key === k).reduce((a, x) => a + x.qty, 0);
  ok(q('channel') === 1 && q('rod') === 2 && q('nut') === 6 && q('washer') === 4 && q('anchor') === 2 && q('clamp') === 1 && q('clip') === 2 && q('spacer') === 1, 'parts of the trapeze', JSON.stringify(parts.map((p) => [p.key, p.qty])));
  ok(HG.meshes(g, def).every((m) => m.mesh.indices.length && Math.max(...m.mesh.indices) < m.mesh.positions.length / 3), 'every part has a closed body');
  ok(HG.build({ ...def, top: 3000 }, runs).error === 'top' && HG.build({ ...def, arr: 'rod' }, runs).error === 'rodone' && HG.build({ ...def, s: 99999 }, runs).error === 'past', 'what cannot be built says why');
  const wall = HG.build({ ...def, arr: 'wall', wallV: -200 }, runs);
  ok(wall.ok && wall.channel.v0 === -200 && wall.dir === 1, 'a wall bracket starts at the wall face');
  ok(HG.build({ ...def, arr: 'wall', wallV: 300 }, runs).error === 'wall', 'a wall face between the services is refused');
  const floor = HG.build({ ...def, arr: 'floor', floor: 0 }, runs);
  ok(floor.ok && floor.posts.length === 2 && near(floor.posts[0].z1, 2942.85 - 41), 'a floor frame stands on two posts');

  // two trapezes carrying both, S 3000 and 9000 on 12 m: each takes half of each run (symmetric)
  const hangers = [{ guid: 'H1', def }, { guid: 'H2', def: { ...def, s: 9000 } }];
  const S = { sheetT: 0.8, fy: 235, deflRatio: 200, anchorN: 4, anchorV: 4, connCap: 5 };
  const a = CK.analyse({ runs: [pipe, duct], hangers, settings: S });
  const wp = HC.unitMass(pipe).kgm * 12 * G / 2, wd = 11.304 * 12 * G / 2, own = HC.sectionProps(def.channel).kgm * G * (g.channel.v1 - g.channel.v0) / 1000;
  ok(rel(a[0].check.services[0].P, wp, 1e-6) && rel(a[0].check.services[1].P, wd, 1e-6) && rel(a[0].check.total, wp + wd + own, 1e-6), 'each hanger takes half of each run: ' + (a[0].check.total / 1000).toFixed(2) + ' kN');
  const c = a[0].check;
  ok(rel(c.rods[0].N + c.rods[1].N, 1.35 * c.total, 1e-6), 'the rods carry the whole load, times 1.35');
  // moments about the left rod: the right rod
  const L = g.rods[1].v - g.rods[0].v, wmm = own / (g.channel.v1 - g.channel.v0), mid = (g.channel.v0 + g.channel.v1) / 2;
  const Rb = (wp * (0 - g.rods[0].v) + wd * (700 - g.rods[0].v) + wmm * (g.channel.v1 - g.channel.v0) * (mid - g.rods[0].v)) / L;
  ok(rel(c.rods[1].N, 1.35 * Rb, 1e-6), 'the heavier duct side gets the larger rod load');
  ok(c.state === 'ok' && c.util > 0 && c.util < 1 && c.missing.length === 0, 'with every value typed it passes: ' + Math.round(c.util * 100) + ' %', JSON.stringify([c.state, c.missing, c.warnings]));
  const bare = CK.analyse({ runs: [pipe, duct], hangers, settings: { sheetT: 0.8 } })[0].check;
  ok(bare.state === 'open' && ['fy', 'defl', 'anchor', 'conn'].every((k) => bare.missing.includes(k)) && bare.channel.sigma > 0 && bare.channel.util === null && bare.anchors.every((x) => x.util === null), 'nothing typed: stresses are shown, nothing passes');
  const nod = CK.analyse({ runs: [pipe, duct], hangers, settings: {} })[0].check;
  ok(nod.state === 'open' && nod.missing.includes('weight') && nod.why.includes('sheetT'), 'no sheet thickness: the duct is named as not counted');
  const weak = CK.analyse({ runs: [pipe, duct], hangers, settings: { ...S, anchorN: 0.1 } })[0].check;
  ok(weak.state === 'over' && weak.util > 1, 'a small anchor resistance fails the hanger');
  const w = CK.analyse({ runs: [pipe, duct], hangers: [{ guid: 'W', def: { ...def, arr: 'wall', wallV: -200 } }], settings: S })[0].check;
  ok(w.wall && rel(w.anchors[0].N, w.wall.M / 150, 1e-9) && rel(w.anchors[0].V, w.wall.V / 2, 1e-9), 'wall bracket: top anchor tension is the moment over the bolt spacing');
  const fl = CK.analyse({ runs: [pipe, duct], hangers: [{ guid: 'F', def: { ...def, arr: 'floor' } }], settings: S })[0].check;
  ok(fl.posts.length === 2 && fl.posts.every((x) => x.N > 0 && x.util > 0) && !fl.anchors.length, 'floor frame: posts in compression, no anchor tension');
  const one = { ...def, arr: 'rod', runs: ['P'] };
  const noclamp = CK.analyse({ runs: [pipe, duct], hangers: [{ guid: 'R', def: one }], settings: S })[0].check;
  ok(noclamp.state === 'open' && noclamp.missing.includes('clamp') && !noclamp.channel, 'one rod: the clamp holds the pipe, so its resistance is asked for');
  const clamped = CK.analyse({ runs: [pipe, duct], hangers: [{ guid: 'R', def: one }], settings: { ...S, clampCap: 8 } })[0].check;
  ok(clamped.state === 'ok' && rel(clamped.clamps[0].util, 1.35 * clamped.total / 8000, 1e-6), 'with it the one-rod hanger is checked', JSON.stringify([clamped.state, clamped.util, clamped.missing]));
  // a pipe support of FX.746 on the same run takes its share
  const shared = CK.analyse({ runs: [pipe, duct], hangers: [hangers[0]], supports: [{ run: 'P', s: 9000 }], settings: S })[0].check;
  ok(rel(shared.services[0].P, wp, 1e-6) && rel(shared.services[1].P, 2 * wd, 1e-6), 'a pipe support further on takes half the pipe, the lone hanger the whole duct');

  const sheets = SH.sheetsOf(a.map((h) => ({ ...h, def: { ...h.def, mark: 'H1' } })), { names: new Map([['P', 'Pipe 1'], ['D', 'Duct 2']]) });
  ok(sheets.length === 1 && sheets[0].count === 2 && sheets[0].svg.startsWith('<svg') && /Hanger H1/.test(sheets[0].svg) && /EN 1993-1-8/.test(sheets[0].svg) && /EOF/.test(sheets[0].dxf) && !/\bhg\.[a-z]/.test(sheets[0].svg), 'one sheet per mark, with the checks; no key left unworded', (sheets[0]?.svg.match(/\bhg\.[a-z.]+/g) || []).join());
  const marked = (h, util, total) => ({ ...h, def: { ...h.def, mark: 'H1' }, check: { ...h.check, util, total } });
  const worst = SH.sheetsOf([marked(a[0], 0.2, 600), marked(a[1], 0.4, 1200)], {})[0];
  ok(/Load on the hanger 1\.20 kN/.test(worst.svg) && !/Load on the hanger 0\.60 kN/.test(worst.svg), 'a shared mark shows the checks of its most loaded hanger');
  const pc = SH.partsCsv(a), sc = SH.scheduleCsv(a);
  ok(/threaded rod,M10 4\.6,4,/.test(pc) && /channel,.*,2,/.test(pc), 'parts added up over the two hangers', pc);
  ok(sc.split('\r\n').length === 4 && /passes/.test(sc) && !/\bhg\.[a-z]/.test(sc), 'a schedule row per hanger', sc.slice(0, 300));
}

section('Plant: automatic hanger stations (FX.855)');
{
  const run = (guid, y, x0, x1, o = {}) => ({ guid, storey: 'L0', kind: 'pipe', points: [[x0, y, 3000], [x1, y, 3000]], ...o });
  const A = run('A', 0, 0, 12000), B = run('B', 600, 0, 12000), C = run('C', 9000, 0, 6000);
  const r = HG.stationsFor([A, B, C], { spanOf: () => 3000 });
  const mine1 = r.stations.filter((x) => x.runs.includes('A'));
  ok(mine1.every((x) => x.runs.sort().join() === 'A,B') && r.stations.some((x) => x.runs.join() === 'C'), 'runs side by side share hangers; a far run has its own');
  const s = mine1.map((x) => x.s).sort((a, b) => a - b), gaps = s.slice(1).map((v, i) => v - s[i]);
  ok(near(s[0], 300) && near(s[s.length - 1], 11700) && Math.max(...gaps) <= 3000 + 1e-6, 'near both ends, no gap over the spacing: ' + s.join(' '));
  const long = HG.stationsFor([A, run('S', 600, 3000, 7000)], { spanOf: () => 3000 }).stations;
  ok(long.filter((x) => x.runs.includes('S')).length >= 2, 'a shorter run alongside gets hangers near its own ends');
  ok(HG.stationsFor([A], { spanOf: () => null }).skipped.join() === 'A', 'no spacing known: left out and named');
  ok(HG.stationsFor([A, run('R', 500, 0, 6000)], { spanOf: (x) => (x.guid === 'R' ? 1500 : 3000) }).stations.filter((x) => x.runs.includes('R')).length >= 4, 'the closest spacing governs a shared stretch');
}
