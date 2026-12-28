#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * MW.1700 in the lab: the .glb carries the camera of the view and the sun, and repeated parts are written once.
 *   tools/gpu-remote/run.sh --session mw1700 --lab -- tools/bimcraft-test/browser-mw1700-glb.mjs
 * Model made here: 40 equal chairs (mapped items), 12 equal windows, walls, two light fixtures, a site at 40° N 105° W;
 * a second one with one chair red and one mirrored.
 */
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, machine, BASE } from '../gpu-remote/browser.mjs';

const SHOTS = path.join(process.cwd(), 'tmp/shots/mw1700');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (d ? ' (' + d + ')' : '')); };

function model({ red = false, mirror = false, chairs = 40 } = {}) {
  const L = [];
  let n = 0, g = 0;
  const line = (s) => { L.push('#' + ++n + '=' + s + ';'); return '#' + n; };
  const id = () => "'" + String(++g).padStart(22, '0') + "'";
  const r = (v) => (Number.isInteger(v) ? v + '.' : String(v));
  const pt = (...c) => line('IFCCARTESIANPOINT((' + c.map(r).join(',') + '))');
  const dir = (...c) => line('IFCDIRECTION((' + c.map(r).join(',') + '))');
  const ax3 = (x, y, z, rx = 1, ry = 0) => line('IFCAXIS2PLACEMENT3D(' + pt(x, y, z) + ',' + dir(0, 0, 1) + ',' + dir(rx, ry, 0) + ')');
  const place = (rel, x = 0, y = 0, z = 0, rx = 1, ry = 0) => line('IFCLOCALPLACEMENT(' + (rel || '$') + ',' + ax3(x, y, z, rx, ry) + ')');
  const oh = line('IFCOWNERHISTORY($,$,$,.NOCHANGE.,$,$,$,0)');
  const units = line('IFCUNITASSIGNMENT((' + [line('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), line('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)')].join(',') + '))');
  const ctx = line("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05," + ax3(0, 0, 0) + ',$)');
  const project = line('IFCPROJECT(' + id() + ',' + oh + ",'MW1700',$,$,$,$,(" + ctx + '),' + units + ')');
  const sitePl = place(null);
  const site = line('IFCSITE(' + id() + ',' + oh + ",'Site',$,$," + sitePl + ',$,$,.ELEMENT.,(40,0,0),(-105,0,0),0.,$,$)');
  const bPl = place(sitePl), building = line('IFCBUILDING(' + id() + ',' + oh + ",'B',$,$," + bPl + ',$,$,.ELEMENT.,$,$,$)');
  const sPl = place(bPl), storey = line('IFCBUILDINGSTOREY(' + id() + ',' + oh + ",'Level 1',$,$," + sPl + ',$,$,.ELEMENT.,0.)');
  for (const [a, b] of [[project, site], [site, building], [building, storey]]) line('IFCRELAGGREGATES(' + id() + ',' + oh + ',$,$,' + a + ',(' + b + '))');
  const solid = (pts, h) => {
    const poly = line('IFCPOLYLINE((' + [...pts, pts[0]].map((p) => pt(...p)).join(',') + '))');
    return line('IFCEXTRUDEDAREASOLID(' + line('IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,' + poly + ')') + ',' + ax3(0, 0, 0) + ',' + dir(0, 0, 1) + ',' + r(h) + ')');
  };
  const rect = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]];
  const shapeOf = (type, items) => line('IFCPRODUCTDEFINITIONSHAPE($,$,(' + line('IFCSHAPEREPRESENTATION(' + ctx + ",'Body','" + type + "',(" + items + '))') + '))');
  const style = (item, red_, green, blue) => line('IFCSTYLEDITEM(' + item + ',(' + line('IFCSURFACESTYLE($,.BOTH.,(' + line('IFCSURFACESTYLERENDERING(' + line('IFCCOLOURRGB($,' + r(red_) + ',' + r(green) + ',' + r(blue) + ')') + ',0.,$,$,$,$,$,$,.NOTDEFINED.)') + '))') + '),$)');
  const chairPts = [[0, 0], [450, 0], [450, 150], [150, 150], [150, 500], [0, 500]];   // an L: no symmetry about an upright plane through its long side
  const chairSolid = solid(chairPts, 450);
  style(chairSolid, 0.6, 0.45, 0.3);
  const map = line('IFCREPRESENTATIONMAP(' + ax3(0, 0, 0) + ',' + line('IFCSHAPEREPRESENTATION(' + ctx + ",'Body','SweptSolid',(" + chairSolid + '))') + ')');
  const contained = [];
  for (let i = 0; i < chairs; i++) {
    const a = (i % 4) * Math.PI / 2 + i * 0.01;
    const pl = place(sPl, (i % 8) * 1100 + 500, Math.floor(i / 8) * 1100 + 500, 0, Math.cos(a), Math.sin(a));
    let shape;
    if (red && i === 5) { const s = solid(chairPts, 450); style(s, 0.8, 0.05, 0.05); shape = shapeOf('SweptSolid', s); }
    else {
      const flip = mirror && i === 7;
      const op = line('IFCCARTESIANTRANSFORMATIONOPERATOR3D(' + dir(flip ? -1 : 1, 0, 0) + ',' + dir(0, 1, 0) + ',' + pt(0, 0, 0) + ',1.,' + dir(0, 0, 1) + ')');
      shape = shapeOf('MappedRepresentation', line('IFCMAPPEDITEM(' + map + ',' + op + ')'));
    }
    contained.push(line('IFCFURNISHINGELEMENT(' + id() + ',' + oh + ",'Chair " + (i + 1) + "',$,$," + pl + ',' + shape + ',$)'));
  }
  for (let i = 0; i < 12; i++) {
    const s = solid(rect(900, 80), 1200);
    style(s, 0.4, 0.6, 0.8);
    contained.push(line('IFCBUILDINGELEMENTPROXY(' + id() + ',' + oh + ",'Window " + (i + 1) + "',$,$," + place(sPl, i * 700, -300, 900) + ',' + shapeOf('SweptSolid', s) + ',$,$)'));
  }
  [[9500, 0, -600, 1, 0], [6000, 9800, -600, 0, 1], [8800, -700, 5800, 1, 0], [5200, -700, -600, 0, 1]].forEach(([len, x, y, rx, ry], i) => {
    const s = solid(rect(len, 200), 3000);
    style(s, 0.75, 0.75, 0.72);
    contained.push(line('IFCWALL(' + id() + ',' + oh + ",'W" + i + "',$,$," + place(sPl, x, y, 0, rx, ry) + ',' + shapeOf('SweptSolid', s) + ',$,$)'));
  });
  for (const x of [2000, 6000]) contained.push(line('IFCLIGHTFIXTURE(' + id() + ',' + oh + ",'Lamp " + x + "',$,$," + place(sPl, x, 2500, 2600) + ',' + shapeOf('SweptSolid', solid(rect(200, 200), 80)) + ',$,$)'));
  line('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + id() + ',' + oh + ',$,$,(' + contained.join(',') + '),' + storey + ')');
  return "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('mw1700.ifc','2026-12-25T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n" + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
}

const readGlb = (buf) => {
  const len = buf.readUInt32LE(12);
  return { J: JSON.parse(buf.subarray(20, 20 + len).toString()), bin: buf.subarray(28 + len) };
};
const floats = ({ J, bin }, ai) => { const a = J.accessors[ai], v = J.bufferViews[a.bufferView]; return new Float32Array(bin.buffer.slice(bin.byteOffset + v.byteOffset, bin.byteOffset + v.byteOffset + a.count * 12)); };
/** The world box of every node that carries a matrix. */
const boxes = (f) => f.J.nodes.filter((n) => n.mesh !== undefined && n.matrix).map((n) => {
  const m = n.matrix, P = floats(f, f.J.meshes[n.mesh].primitives[0].attributes.POSITION), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { const v = m[c] * P[i] + m[4 + c] * P[i + 1] + m[8 + c] * P[i + 2] + m[12 + c]; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }
  return { n, lo, hi };
});
const boxMiss = (list, want) => Math.max(...want.map((w) => Math.min(...list.map((b) => Math.max(...[0, 1, 2].map((c) => Math.max(Math.abs(b.lo[c] - w.min[c]), Math.abs(b.hi[c] - w.max[c]))))))));
const uses = (J) => { const m = new Map(); for (const n of J.nodes) if (n.mesh !== undefined && n.matrix) m.set(n.mesh, (m.get(n.mesh) || 0) + 1); return m; };
const turn = (q, v) => { const [x, y, z, w] = q, t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
const angle = (a, b) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b))) * 180 / Math.PI;

const browser = await launch({ webgl: true });
const problems = [];
async function open(text, settings = null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addCookies(labCookie());
  if (settings) await ctx.addInitScript((s) => localStorage.setItem('bimcraft.render', s), JSON.stringify(settings));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', { name: 'mw1700.ifc', mimeType: 'application/x-step', buffer: Buffer.from(text) });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.waitForTimeout(800);
  return { ctx, page };
}
/** Element boxes of the chairs and windows as the view holds them, and the camera. */
const viewState = (page) => page.evaluate(() => {
  const v = document.querySelector('[data-canvas]').viewer, out = { chairs: [], windows: [], keys: [] };
  for (const L of v.layers.values()) for (const [id, cls] of L.model.classOf) {
    const key = (L.model.keyBase || 0) + id;
    const list = cls === 'IfcFurnishingElement' ? out.chairs : cls === 'IfcBuildingElementProxy' ? out.windows : null;
    if (list) { list.push(v.keyBounds([key])); if (cls === 'IfcFurnishingElement') out.keys.push(key); }
  }
  out.eye = v.camera.position.toArray(); out.target = v.controls.target.toArray(); out.fov = v.camera.fov; out.aspect = v.camera.aspect;
  return out;
});
async function exportGlb(page, sel = '[data-glb-export]', shot = null) {
  await page.evaluate((s) => document.querySelector(s).click(), sel);
  await page.waitForSelector('[data-xrev][open]', { timeout: 120000 });
  await page.waitForSelector('[data-xrev-sha]');
  const row = (k) => page.textContent('[data-xrev-count="' + k + '"]').catch(() => null);
  const review = { camera: await row('camera'), sun: await row('sun'), repeats: await row('repeats'), tris: await row('triangles') };
  review.lit = await page.evaluate(() => { const c = document.querySelector('[data-xrev-canvas]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 235 || d[i + 1] < 235) n++; return n; });
  if (shot) await page.screenshot({ path: path.join(SHOTS, shot) });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-xrev-download]')]);
  const file = path.join(SHOTS, (shot || 'x').replace('.png', '') + '-' + dl.suggestedFilename());
  await dl.saveAs(file);
  await page.waitForTimeout(300);
  return { review, buf: fs.readFileSync(file), status: await page.textContent('[data-status]') };
}

try {
  // ---- the 40 chairs, 21 June 15:00
  let { ctx, page } = await open(model());
  console.log('machine: ' + await machine(page));
  const served = await page.evaluate(async () => (await fetch('/assets/apps/bimcraft/dev/glb-repeats.js').catch(() => ({ status: 0 }))).status);
  console.log('glb-repeats.js as served: ' + served);
  const before = await viewState(page);
  ok(before.chairs.length === 40 && before.windows.length === 12, 'the model: 40 chairs, 12 windows', before.chairs.length + ', ' + before.windows.length);
  const a = await exportGlb(page, '[data-glb-export]', '01-review.png');
  console.log('  review: ' + JSON.stringify(a.review));
  console.log('  status: ' + a.status);
  ok(!!a.review.camera && /21/.test(a.review.sun || '') && /lux/.test(a.review.sun || '') && /written once, placed 54 times/.test(a.review.repeats || ''), 'the review shows the camera, the sun and the parts written once');
  ok(a.review.lit > 500, 'the preview draws the model', a.review.lit + ' pixels');
  ok(/^Saved the \.glb: [\d,]+ triangles, \d+ materials, 2 lamps\. The camera of the view is in the file\. So is the sun of .*15:00\./.test(a.status), 'the status line starts as before and names camera, sun and parts');
  const f = readGlb(a.buf), J = f.J;
  const counts = [...uses(J).values()].sort((x, y) => x - y);
  ok(counts.join() === '2,12,40', 'the chair is one mesh used by 40 nodes (windows 12, the two lamp bodies 2)', counts.join());
  const b = boxes(f);
  ok(boxMiss(b, before.chairs) < 0.001 && boxMiss(b, before.windows) < 0.001, 'every chair and window node lies where the view has it (under 1 mm)', (boxMiss(b, before.chairs) * 1000).toFixed(3) + ' mm');
  const cam = J.nodes.find((x) => x.camera === 0), dirTo = before.target.map((v, i) => v - before.eye[i]);
  ok(J.cameras.length === 1 && angle(turn(cam.rotation, [0, 0, -1]), dirTo) < 0.1 && Math.hypot(...cam.translation.map((v, i) => v - before.eye[i])) < 0.001 && Math.abs(J.cameras[0].perspective.yfov - before.fov * Math.PI / 180) < 1e-6 && Math.abs(J.cameras[0].perspective.aspectRatio - before.aspect) < 1e-5,
    'camera: at the eye, −Z to the target (under 0.1°), the view\'s field and aspect', angle(turn(cam.rotation, [0, 0, -1]), dirTo).toFixed(4) + '°');
  const sunDir = await page.evaluate(async () => (await import('/assets/apps/bimcraft/dev/render-bim.js')).bimSun({ lat: 40, lon: -105, north: [0, 1] }, {}, null));
  const sn = J.nodes.find((x) => x.name === 'Sun'), lights = J.extensions.KHR_lights_punctual.lights, sl = lights.find((l) => l.type === 'directional');
  ok(!!sn && angle(turn(sn.rotation, [0, 0, -1]), sunDir.map((v) => -v)) < 0.1 && sl.intensity === Math.round(100000 * Math.max(0.1, sunDir[1])) && lights.filter((l) => l.type !== 'directional').length === 2,
    'sun: the direction of Render\'s own sun, negated (under 0.1°), ' + sl?.intensity + ' lux; the 2 lamps', angle(turn(sn.rotation, [0, 0, -1]), sunDir.map((v) => -v)).toFixed(4) + '°');
  const g = await exportGlb(page, '[data-gltf-export]', '02-gltf.png');
  const GJ = JSON.parse(g.buf.toString());
  ok(GJ.cameras?.length === 1 && GJ.extensions.KHR_lights_punctual.lights.length === 3 && [...uses(GJ).values()].includes(40), 'the .gltf carries the same');
  // one chair hidden
  await page.evaluate((k) => { const v = document.querySelector('[data-canvas]').viewer; v.vis.hide([k]); v.applyVisibility(); }, before.keys[3]);
  const h = await exportGlb(page, '[data-glb-export]', '03-hidden.png');
  ok([...uses(readGlb(h.buf).J).values()].includes(39), 'one chair hidden: 39 nodes');
  // Render > Open in: the package's scene.glb is made by the same writer with the same options
  const pkg = await page.evaluate(async () => {
    const base = '/assets/apps/bimcraft/dev/';
    const [H, R, G] = await Promise.all([import(base + 'handoff-bim.js'), import(base + 'render-bim.js'), import(base + 'glb-bim.js')]);
    const v = document.querySelector('[data-canvas]').viewer;
    let asked = null;
    const make = H.bimHandoff({ scene: (st) => R.bimScene(v, st, null), entries: [], glb: async (st) => { asked = st?.sky; return { repeats: true, camera: { eye: v.camera.position.toArray(), target: v.controls.target.toArray(), fov: 45, aspect: 1.5 }, sun: { dir: [0, 1, 0], sky: st.sky, month: 6, day: 21, hour: 15 } }; } });
    const p = await make({}, { w: 640, h: 480, glb: true });
    const f = Array.isArray(p.files) ? p.files.find((x) => x.name === 'scene.glb') : p.files?.['scene.glb'];
    const bytes = f?.data || f?.bytes || f;
    if (!bytes) return { keys: Object.keys(p), files: Object.keys(p.files || {}) };
    const J = G.readGlbJson(bytes);
    return { asked, cameras: J.cameras?.length, lights: J.extensions?.KHR_lights_punctual?.lights.map((l) => l.type), nodes: J.nodes.filter((n) => n.matrix).length };
  }).catch((e) => ({ error: String(e) }));
  ok(pkg.asked === 'clear' && pkg.cameras === 1 && pkg.lights?.includes('directional') && pkg.nodes > 40, 'Render > Open in package: scene.glb gets the options with the dialog\'s settings', JSON.stringify(pkg));
  await ctx.close();

  // ---- one red, one mirrored
  ({ ctx, page } = await open(model({ red: true, mirror: true })));
  const s2 = await viewState(page);
  const m = await exportGlb(page, '[data-glb-export]', '04-red-mirrored.png');
  const F = readGlb(m.buf), det = (x) => x[0] * (x[5] * x[10] - x[6] * x[9]) - x[4] * (x[1] * x[10] - x[2] * x[9]) + x[8] * (x[1] * x[6] - x[2] * x[5]);
  const u = uses(F.J), meshes = [...u].filter(([, n]) => n === 39 || n === 1).map(([i]) => F.J.meshes[i]);
  ok([...u.values()].includes(39) && meshes.length === 2 && meshes[0].primitives[0].attributes.POSITION === meshes[1].primitives[0].attributes.POSITION && meshes[0].primitives[0].material !== meshes[1].primitives[0].material, 'the red chair: its own material on a second mesh with the same buffers', [...u.values()].join());
  ok(boxMiss(boxes(F), s2.chairs) < 0.001, 'red and mirrored chairs are in their places', (boxMiss(boxes(F), s2.chairs) * 1000).toFixed(3) + ' mm');
  const neg = F.J.nodes.filter((x) => x.matrix && det(x.matrix) < 0).length;
  ok(neg === 1, 'one node has a mirrored placement', String(neg));
  await ctx.close();

  // ---- night
  ({ ctx, page } = await open(model(), { sun: { month: 6, day: 21, hour: 2 } }));
  const night = await exportGlb(page, '[data-glb-export]', '05-night.png');
  ok(night.review.sun === 'The sun is down at this date and hour: no sun in the file.' && /The sun is down/.test(night.status) && !readGlb(night.buf).J.extensions.KHR_lights_punctual.lights.some((l) => l.type === 'directional'), '02:00: no sun light, the review and the status say so', night.review.sun);
  await ctx.close();

  // ---- three chairs, below the on-screen instancing limits
  ({ ctx, page } = await open(model({ chairs: 3 })));
  const three = await exportGlb(page);
  ok([...uses(readGlb(three.buf).J).values()].includes(3), 'three equal chairs: one mesh, three nodes');
  await ctx.close();
} catch (e) {
  ok(false, 'the run', String(e.stack || e));
} finally {
  if (problems.length) console.log('page problems:\n' + problems.slice(0, 10).join('\n'));
  await browser.close();
}
console.log(`\nmw1700 browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
