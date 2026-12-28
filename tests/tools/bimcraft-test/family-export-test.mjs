// SPDX-License-Identifier: Apache-2.0
// MW.1622: one family size saved as GLB / STEP (dev/family-export.js). Run by bin/test-bimcraft.mjs --families --only export.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function familyExportSection({ APP, ROOT, ok, WebIFC, IfcModel, quiet, building }) {
  console.log('== one size of a family saved as GLB or STEP (family-export.js, MW.1622)');
  const imp = (f) => import(path.join(APP, f));
  const X = await imp('family-export.js'), FO = await imp('family-ops.js'), GLB = await imp('glb-bim.js'), { familyScratch } = await imp('family-ifc.js');
  const dir = path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current');
  const man = await (await import(pathToFileURL(path.join(dir, 'manifold.js')).href)).default({ locateFile: (f) => path.join(dir, f) });
  man.setup();
  const s = await quiet(familyScratch)(WebIFC, IfcModel, { manifold: man });
  const P = (key, value) => ({ key, kind: 'length', value });
  const box = (id, name, x0, y0, z0, x1, y1, z1, material) => ({ id, name, op: 'box', x0, y0, z0, x1, y1, z1, style: 'wood', ...(material ? { material } : {}) });
  const base = (key, name, extra) => ({ format: 'cadcraft-family', version: 1, key, name, kind: 'furniture', host: 'none', ifc: { class: 'IfcFurniture' }, params: [], solids: [], booleans: [], ...extra });
  const legs = [['s2', '0', '0'], ['s3', 'Width - 60', '0'], ['s4', '0', 'Depth - 60'], ['s5', 'Width - 60', 'Depth - 60']]
    .map(([id, x, y], i) => box(id, 'Leg ' + (i + 1), x, y, '0', x + ' + 60', y + ' + 60', '720', 'material-cmu'));
  const table = base('fam-xtable01', 'Test table', { params: [P('Width', 1200), P('Depth', 700)], solids: [box('s1', 'Top', '0', '0', '720', 'Width', 'Depth', '750', 'material-plywood'), ...legs] });
  const win = base('fam-xwin0001', 'Test window', { kind: 'window', host: 'wall', base: 'win-double-hung', ifc: { class: 'IfcWindow' }, params: [P('Width', 900), P('Height', 1200)],
    solids: [{ ...box('s1', 'Frame', '0', '-60', '0', 'Width', '60', 'Height'), style: 'frame' }, box('s2', 'Hole', '70', '-200', '70', 'Width - 70', '200', 'Height - 70')], booleans: [{ id: 'b1', op: 'difference', a: 's1', b: 's2' }] });
  const shapes = base('fam-xshape01', 'Shapes', { params: [P('R', 100)], solids: [
    { id: 's1', name: 'Disc', op: 'extrude', plane: 'xy', at: '0', depth: '50', profile: [['-R', '0', 1], ['R', '0', 1]], style: 'metal' },
    { id: 's2', name: 'Vase', op: 'revolve', plane: 'xz', at: '0', profile: [['300', '0'], ['400', '0'], ['350', '200']], axis: ['300', '0', '300', '1'], angle: '360', style: 'ceramic' },
    { id: 's3', name: 'Rail', op: 'sweep', path: [['-600', '0', '10'], ['-600', '500', '10'], ['-900', '500', '10']], radius: '10', style: 'metal' },
    { id: 's4', name: 'Pane', op: 'box', x0: '500', y0: '0', z0: '0', x1: '600', y1: '10', z1: '100', style: 'glass' },
  ] });
  const leg = base('fam-xleg0001', 'Test leg', { params: [P('Height', 500)], solids: [box('s1', 'Post', '-20', '-20', '0', '20', '20', 'Height')] });
  const stool = base('fam-xstool01', 'Stool', { params: [P('Width', 400)], solids: [box('s1', 'Seat', '-Width / 2', '-200', '450', 'Width / 2', '200', '480')],
    parts: [{ id: 'p1', family: 'fam-xleg0001', at: ['-150', '-150', '0'], values: { Height: '450' } }, { id: 'p2', family: 'fam-xleg0001', at: ['150', '150', '0'], values: { Height: '450' } }] });

  const B = await building();
  B.ed.modelChange(FO.importFamily({ ...table, sizes: [{ name: 'Small', values: { Width: 1000, Depth: 600 } }, { name: 'Large', values: { Width: 1600, Depth: 900 } }] }, { key: table.key }));
  B.ed.modelChange(FO.importFamily({ ...win, sizes: [{ name: '900 x 1200', values: { Width: 900, Height: 1200 } }] }, { key: win.key }));
  B.ed.modelChange(FO.importFamily({ ...shapes, sizes: [{ name: 'Std', values: { R: 100 } }] }, { key: shapes.key }));
  B.ed.modelChange(FO.importFamily(leg, { key: leg.key }));
  B.ed.modelChange(FO.importFamily({ ...stool, sizes: [{ name: 'Std', values: { Width: 400 } }] }, { key: stool.key }));
  const w = B.w();
  const run = (family, size, format) => quiet(X.exportFromModel)(s, w, { family, size, format, date: new Date('2026-12-25T00:00:00Z') });
  const near = (a, b, e = 0.05) => a.every((v, i) => Math.abs(v - b[i]) <= e);
  const json = (b) => GLB.readGlbJson(b);
  const solids = (b) => (new TextDecoder().decode(b).match(/MANIFOLD_SOLID_BREP\('/g) || []).length;
  const coords = (b) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const m of new TextDecoder().decode(b).matchAll(/CARTESIAN_POINT\('',\(([^)]*)\)\)/g)) m[1].split(',').map(Number).forEach((v, c) => { lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }); return { lo, hi }; };

  let g = await run('Test table', 'Large', 'glb');
  let j = json(g.bytes);
  ok(near(g.box, [1600, 900, 750]) && g.triangles === 60 && g.fileName === 'Test table Large.glb', 'table, size Large: 1600 × 900 × 750 mm, 60 triangles, named', JSON.stringify([g.box, g.triangles, g.fileName]));
  ok(j.nodes.length === 1 && j.nodes[0].name === 'Test table Large' && j.meshes[0].primitives.length === 2 && j.materials.length === 2, 'GLB: one node "Test table Large", a part per material colour (2)', JSON.stringify([j.nodes, j.materials.map((m) => m.name)]));
  const acc = j.meshes[0].primitives.map((p) => j.accessors[p.attributes.POSITION]);
  ok(near([Math.min(...acc.map((a) => a.min[1])), Math.max(...acc.map((a) => a.max[1])), Math.max(...acc.map((a) => a.max[0])), Math.min(...acc.map((a) => a.min[2]))], [0, 0.75, 1.6, -0.9], 1e-4), 'GLB: metres, Y up, standing on y = 0', JSON.stringify(acc.map((a) => [a.min, a.max])));
  let st = await run('Test table', 'Large', 'step');
  let c = coords(st.bytes);
  ok(solids(st.bytes) === 5 && near(c.lo, [0, 0, 0]) && near(c.hi, [1600, 900, 750]) && /'Top'/.test(new TextDecoder().decode(st.bytes)) && /\.MILLI\.,\.METRE\./.test(new TextDecoder().decode(st.bytes)), 'STEP: 5 named closed bodies, millimetres, Z up', JSON.stringify([solids(st.bytes), c]));
  st = await run('Test table', 'Small', 'step');
  ok(near(coords(st.bytes).hi, [1000, 600, 750]), 'STEP of the smaller size: 1000 × 600', JSON.stringify(coords(st.bytes).hi));
  g = await run('Test window', '', 'glb');
  ok(near(g.box, [900, 120, 1200]) && g.sizeChosen && g.triangles > 24 && g.bodies === 1, 'window with a cut: frame only (no wall), stands on z = 0, the first size when none is named', JSON.stringify([g.box, g.triangles, g.bodies, g.sizeChosen]));
  st = await run('Test window', '900 x 1200', 'step');
  c = coords(st.bytes);
  ok(solids(st.bytes) === 1 && near(c.lo, [0, -60, 0]) && near(c.hi, [900, 60, 1200]) && /[^\d]70\.,/.test(new TextDecoder().decode(st.bytes)), 'STEP: one closed body with the opening cut', JSON.stringify([solids(st.bytes), c]));
  st = await run('Shapes', 'Std', 'step');
  ok(solids(st.bytes) === 4, 'extrude, revolve, sweep and box: 4 closed bodies', String(solids(st.bytes)));
  g = await run('Shapes', 'Std', 'glb');
  j = json(g.bytes);
  ok(j.materials.some((m) => m.alphaMode === 'BLEND') && j.materials.length === 3, 'the glass style is see-through; 3 colours', JSON.stringify(j.materials.map((m) => [m.name, m.alphaMode])));
  st = await run('Stool', 'Std', 'step');
  ok(solids(st.bytes) === 3 && near(coords(st.bytes).lo, [-200, -200, 0]) && near(coords(st.bytes).hi, [200, 200, 480]), 'a nested family: seat and two legs', JSON.stringify([solids(st.bytes), coords(st.bytes)]));
  const why = async (f) => { try { await f(); return ''; } catch (e) { return e.key + ' ' + e.message; } };
  let e = await why(() => run('Test table', 'Huge', 'glb'));
  ok(/fam\.export\.nosize .*"Small".*"Large"/.test(e) || /fam\.export\.nosize .*"Large".*"Small"/.test(e), 'a wrong size name lists the sizes', e);
  e = await why(() => run('Nothing', '', 'glb'));
  ok(/fam\.export\.nofamily .*"Test table"/.test(e), 'a wrong family name lists the families', e);
  const bare = await quiet(familyScratch)(WebIFC, IfcModel, { manifold: false });
  e = await why(() => quiet(X.exportFromModel)(bare, w, { family: 'Test window', format: 'glb' }));
  ok(/^fam\.export\.cut/.test(e), 'without the Boolean library a family with a cut is refused, not written uncut', e);
  bare.close();
  // a family file: the same triangles as from the model
  const doc = JSON.parse(JSON.stringify(FO.familyFile(w, table.key)));
  const f1 = await quiet(X.exportFromFile)(s, doc, { size: 'Large', format: 'glb' }), f2 = await quiet(X.exportFromFile)(s, doc, { size: 'Large', format: 'step' });
  ok(f1.triangles === 60 && f2.triangles === 60 && solids(f2.bytes) === 5, 'from a .ccfamily.json: the same 60 triangles and 5 bodies', JSON.stringify([f1.triangles, f2.triangles]));
  const nest = await quiet(X.exportFromFile)(s, JSON.parse(JSON.stringify(FO.familyFile(w, stool.key))), { format: 'step' });
  ok(solids(nest.bytes) === 3, 'a family file holding other families', String(solids(nest.bytes)));
  if (process.env.FAMX_OUT) { fs.mkdirSync(process.env.FAMX_OUT, { recursive: true }); fs.writeFileSync(path.join(process.env.FAMX_OUT, 'table.ccfamily.json'), JSON.stringify(doc)); fs.writeFileSync(path.join(process.env.FAMX_OUT, 'window.ccfamily.json'), JSON.stringify(FO.familyFile(w, win.key))); fs.writeFileSync(path.join(process.env.FAMX_OUT, 'model.ifc'), B.ed.save()); }
  s.close();
}
