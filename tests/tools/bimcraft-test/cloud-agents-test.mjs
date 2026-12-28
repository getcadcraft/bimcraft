/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cloud-agents-test.mjs — node bin/test-bimcraft.mjs --cloud-agents (0.17, s-3347 / s-3345): the assistant's point cloud tools and the pipe spec
 * catalogue tools. Generated points only (a pipe seen from one side, a floor, a tilted pipe) and the kept generated room scan
 * testfiles/generated/pointcloud-room/room-f2-12.las; no real scan is tested.
 */
import fs from 'node:fs';
import path from 'node:path';

export async function cloudAgentsMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  const { P } = await (await import(path.join(ROOT, 'tools/pointcloud/node-env.mjs'))).loadPointCloudEnv();
  const imp = (f) => import(path.join(APP, f));
  const CM = await imp('cloud-measure.js'), SP = await imp('scan-propose.js'), N = await imp('new-model.js'), OPS = await imp('model-ops.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const AG = await imp('agents.js'), MEP = await imp('mep-model.js'), MW = await imp('model-write.js'), SPECS = await imp('mep/pipe-specs.js');
  let good = 0, bad = 0;
  const ok = (c, l) => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + l); };

  let seed = 5;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  /** Points on a cylinder from a to b, over `arc` degrees of the circle (from the side `from`), with `noise` mm. */
  const pipePoints = (a, b, od, { arc = 180, n = 6000, noise = 1, from = -90 } = {}) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), w = d.map((x) => x / L);
    const up = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let u = [w[1] * up[2] - w[2] * up[1], w[2] * up[0] - w[0] * up[2], w[0] * up[1] - w[1] * up[0]]; const ul = Math.hypot(...u); u = u.map((x) => x / ul);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], out = [];
    for (let i = 0; i < n; i++) {
      const t = rnd() * L, th = ((from + rnd() * arc) * Math.PI) / 180, r = od / 2 + (rnd() - 0.5) * 2 * noise;
      for (let k = 0; k < 3; k++) out.push(a[k] + w[k] * t + r * (Math.cos(th) * u[k] + Math.sin(th) * v[k]));
    }
    return out;
  };
  const cloudOf = (list, M = I) => ({ pos: Float32Array.from(list), n: list.length / 3, M, rgb: null, cls: null });
  const all = (c) => CM.selectBox(c, { min: [-1e9, -1e9, -1e9], max: [1e9, 1e9, 1e9] });

  console.log('== fits');
  for (const [label, a, b, od, o] of [
    ['DN100 along x, half seen', [0, 500, 2700], [3000, 500, 2700], 114.3, {}],
    ['DN25 along y, a third seen', [200, 0, 2500], [200, 1500, 2500], 33.7, { arc: 125 }],
    ['DN50 upright', [1000, 1000, 0], [1000, 1000, 2500], 60.3, {}],
    ['DN150 at a slant', [0, 0, 2000], [2500, 900, 2300], 168.3, {}],
  ]) {
    const r = CM.fitPipe(all(cloudOf(pipePoints(a, b, od, o))));
    const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...dir);
    const off = r ? Math.acos(Math.min(1, Math.abs(r.direction.reduce((s, x, k) => s + x * dir[k] / dl, 0)))) * 180 / Math.PI : 99;
    ok(r && Math.abs(r.diameter - od) < Math.max(1.5, od * 0.02) && off < 0.6 && Math.abs(r.lengthMm - dl) < od + 20, label + ': diameter ' + r?.diameter + ' for ' + od + ', axis ' + off.toFixed(2) + ' degrees off, length ' + r?.lengthMm + ', ' + r?.confidence);
  }
  const cluttered = pipePoints([0, 0, 2700], [2000, 0, 2700], 114.3, { n: 4000 });
  for (let i = 0; i < 2000; i++) cluttered.push(rnd() * 2000, 90 + rnd() * 2, 2550 + rnd() * 300);   // the wall behind
  const rc = CM.fitPipe(all(cloudOf(cluttered)), { maxDiameter: 600 });
  ok(rc && Math.abs(rc.diameter - 114.3) < 4, 'with a wall behind it: diameter ' + rc?.diameter + ', ' + Math.round((rc?.inlierShare || 0) * 100) + '% of the points, ' + rc?.confidence);
  const noisy = []; for (let i = 0; i < 3000; i++) noisy.push(rnd() * 500, rnd() * 500, rnd() * 500);
  const rn = CM.fitPipe(all(cloudOf(noisy)));
  ok(!rn || rn.confidence === 'low', 'random points are not called a pipe with confidence: ' + (rn ? rn.confidence : 'no fit'));
  const flat = []; for (let i = 0; i < 5000; i++) flat.push(rnd() * 4000, rnd() * 3000, (rnd() - 0.5) * 6);
  const pl = CM.fitPlane(all(cloudOf(flat)));
  ok(pl && Math.abs(pl.normal[2]) > 0.999 && pl.rmsMm < 3 && Math.abs(pl.size[0] - 4000) < 60, 'a floor: normal ' + pl?.normal + ', ' + pl?.size + ' mm, rms ' + pl?.rmsMm);

  const FILE = path.join(ROOT, '../testfiles/generated/pointcloud-room/room-f2-12.las');
  if (fs.existsSync(FILE)) {
    const blob = await fs.openAsBlob(FILE); Object.defineProperty(blob, 'name', { value: 'room-f2-12.las' });
    const lc = await P.loadCloud(blob, await P.readCloudInfo(blob), { budget: 3e6 });
    const floor = SP.cloudSlice(lc).floor;
    ok(lc.n > 1000, 'room scan: ' + lc.n + ' points, floor at ' + Math.round(floor));
  } else console.log('  skip: ' + FILE + ' is missing');

  console.log('== the tools on a model');
  const text = N.newBuilding({ name: 'Plant', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'p.ifc', now: new Date('2026-12-25T12:00:00Z') });
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, engine);
  let frame = null;
  const steps = [];
  const defs = AG.modelTools({ ed: () => ed, apply: async (label, op) => { steps.push(label); return ed.modelChange(op); } });
  const tool = (n) => defs.find((d) => d.name === n);
  const names = ['cloud_info', 'cloud_region', 'cloud_section', 'cloud_fit_pipe', 'cloud_fit_plane', 'cloud_check_runs', 'pipe_catalog_list', 'pipe_catalog_add'];
  ok(names.every(tool) && new Set(defs.map((d) => d.name)).size === defs.length, 'the eight tools are registered, no name twice');
  ok(names.filter((n) => tool(n).group === 'edit').join() === 'pipe_catalog_add', 'only pipe_catalog_add changes the model');
  let err = null; try { await tool('cloud_info').run({}); } catch (e) { err = e; }
  ok(err?.code === 'not_found' && err.next?.length, 'no cloud open (the headless core): refused with a next step');

  const list = await tool('pipe_catalog_list').run({});
  ok(list.starters.some((s) => s.starter === 'en-10253-weld') && !list.inModel.length, 'the catalogue lists ' + list.starters.length + ' built-in specs, none in the model yet');
  const one = await tool('pipe_catalog_list').run({ starter: 'en-10253-weld' });
  ok(one.sizes.find((z) => z.name === 'DN100')?.elbow90CenterToEndMm === 152 && one.source.url, 'its sizes come with fitting lengths and sources');
  const added = await tool('pipe_catalog_add').run({ starter: 'en-10253-weld' });
  const again = await tool('pipe_catalog_add').run({ starter: 'en-10253-weld' });
  ok(added.added && !again.added && again.material === added.material && steps.length === 1, 'added once as ' + added.material + ', one step');

  const run = await tool('mep_run_add').run({ level: 'Level 1', kind: 'pipe', system: 'chw', material: added.material, size: 'DN100', points: [[0, 0, 2700], [3000, 0, 2700], [3000, 2000, 2700]] });
  const w = () => new MW.ModelWriter(ed.W, ed.api, ed.mid);
  const made = MEP.readRuns(w()).find((r) => r.guid === run.run);
  ok(made && made.mat === added.material && made.size === 'DN100' && run.parts === 3, 'mep_run_add draws it in the spec: pipe, elbow, pipe (' + run.parts + ' parts)');
  const depths = () => { const out = []; for (const id of ed.api.GetLineIDsWithType(ed.mid, WebIFC.IFCEXTRUDEDAREASOLID, false) ? Array.from({ length: ed.api.GetLineIDsWithType(ed.mid, WebIFC.IFCEXTRUDEDAREASOLID).size() }, (_, i) => ed.api.GetLineIDsWithType(ed.mid, WebIFC.IFCEXTRUDEDAREASOLID).get(i)) : []) out.push(Math.round(ed.api.GetLine(ed.mid, id, false).Depth.value)); return out; };
  ok(depths().includes(2848) && depths().includes(1848), 'the straight pipes are cut 152 mm short at the elbow: ' + depths().filter((d) => d > 500));

  // the scan of that run as built: the first leg 15 mm lower than modeled, the second where it is
  const scan = [...pipePoints([0, 0, 2685], [2848, 0, 2685], 114.3), ...pipePoints([3000, 152, 2700], [3000, 2000, 2700], 114.3, { from: 0 })];
  const shift = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 500000, 200000, 0, 1];   // the cloud's own coordinates → the plan
  const local = scan.map((v, i) => v - shift[12 + (i % 3)]);
  frame = { cloud: cloudOf(local, shift), crop: null, name: 'plant.las' };
  globalThis.window = { bimcraftScan: { api: { frame: () => frame } } };
  try {
    const info = await tool('cloud_info').run({});
    ok(info.points === scan.length / 3 && info.max[0] > 3000 && info.max[0] < 3070 && !info.colors, 'cloud_info: ' + info.points + ' points, ' + JSON.stringify(info.min) + ' to ' + JSON.stringify(info.max));
    const rg = await tool('cloud_region').run({ min: [500, -100, 2500], max: [1000, 100, 2900], limit: 200 });
    ok(rg.returned === 200 && rg.total > 200 && rg.points.every((p) => p[0] >= 500 && p[0] <= 1000), 'cloud_region: ' + rg.returned + ' of ' + rg.total);
    const sec = await tool('cloud_section').run({ min: [500, -200, 2500], max: [600, 200, 2900], axis: 'x' });
    ok(sec.points.length > 10 && sec.points.length <= 2500, 'cloud_section: ' + sec.points.length + ' points at ' + sec.cellMm + ' mm');
    const fit = await tool('cloud_fit_pipe').run({ min: [200, -100, 2550], max: [2700, 100, 2820] });
    ok(Math.abs(fit.diameter - 114.3) < 2 && Math.abs(fit.from[2] - 2685) < 3 && fit.status === 'measured' && fit.nearSizes[0]?.size === 'DN100' && fit.nearSizes[0].material === added.material, 'cloud_fit_pipe: ' + fit.diameter + ' mm at height ' + fit.from[2] + ', nearest ' + fit.nearSizes[0]?.spec + ' ' + fit.nearSizes[0]?.size);
    const chk = await tool('cloud_check_runs').run({ toleranceMm: 5 });
    const legs = chk.runs[0]?.segments;
    ok(chk.checked === 1 && legs?.length === 2 && legs[0].p95Mm > 10 && legs[0].p95Mm < 20 && legs[1].p95Mm < 3 && legs[1].withinShare > 0.99, 'cloud_check_runs: leg 1 (15 mm low) p95 ' + legs?.[0]?.p95Mm + ', leg 2 p95 ' + legs?.[1]?.p95Mm);
    frame = { ...frame, crop: { m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], half: [1, 1, 1], hide: false } };
    let e2 = null; try { await tool('cloud_region').run({ min: [500, -100, 2500], max: [1000, 100, 2900] }); } catch (e) { e2 = e; }
    ok(e2?.code === 'not_found', 'what the person\'s crop box hides is not read');
    frame = { ...frame, crop: null };
    let e3 = null; try { await tool('cloud_region').run({ min: [1, 1, 1], max: [0, 2, 2] }); } catch (e) { e3 = e; }
    ok(e3?.code === 'invalid_argument', 'an inside-out box is refused');
    const big = []; for (let i = 0; i < 400000; i++) big.push(rnd() * 5000, rnd() * 5000, rnd() * 3000);
    frame = { cloud: { ...cloudOf(big), rgb: new Uint16Array(big.length).fill(65535) }, crop: null, name: 'big' };
    const sizes = [];
    for (const [n, a] of [['cloud_region', { min: [0, 0, 0], max: [5000, 5000, 3000], limit: 1200, colors: true }], ['cloud_section', { min: [0, 0, 0], max: [5000, 5000, 3000] }]]) sizes.push(JSON.stringify(await tool(n).run(a)).length);
    ok(sizes.every((s) => s < 64 * 1024), 'the largest answers are under the 64 KB limit: ' + sizes.join(', '));
  } finally { delete globalThis.window; }

  console.log(good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
