/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-render-test.mjs: MW.1621, the render settings a saved view keeps: the subset, clean, encode and decode, the cap, the
 * rows written with and without settings, rename, copy, delete, keepTied and the working store. DOM-free:
 * node bin/test-bimcraft.mjs --viewrender
 */
import path from 'node:path';

export async function viewRenderMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };
  const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, JSON.stringify(a) + ' != ' + JSON.stringify(b));
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const load = (m) => import(path.join(APP, m));
  const R = await load('view-render.js'), S = await load('view-render-store.js'), B = await load('views-bim.js');
  const { IfcEditor } = await load('ifc-edit.js'), N = await load('new-model.js'), { ids, val } = await load('ifc-util.js');

  console.log('== the subset');
  ok(['exposure', 'whiteBalance', 'post', 'sun', 'warmth', 'sky', 'fog', 'volume', 'dof', 'twoPoint', 'softness', 'ground'].every((k) => R.VIEW_KEYS.includes(k)), 'exposure, white balance, tone, sun, sky, haze, lens and shadows are kept');
  ok(!['mode', 'minutes', 'size', 'quality', 'engine', 'engineOpts', 'denoise', 'denoiseOn', 'elements', 'lightMix', 'mix', 'mixPresets', 'adaptive', 'caustics', 'edges', 'scans', 'dotSize', 'keepCopy', 'looks', 'glow', 'disp', 'ies'].some((k) => R.VIEW_KEYS.includes(k)), 'output, engine, colour and lamp keys are not');
  const picked = S.pickView({ exposure: 99, whiteBalance: 4540, sun: { month: 6, day: 21, hour: 19 }, post: { contrast: 0.2 }, size: 'hd', nonsense: 1 });
  eq([picked.exposure, picked.whiteBalance, picked.sun.hour, picked.post.contrast, 'size' in picked, 'nonsense' in picked], [3, 4500, 19, 0.2, false, false], 'cleaned: clamped, rounded, nothing else');

  console.log('== encode, decode, cap');
  const text = R.encodeViewRender(picked);
  eq(R.decodeViewRender(text), picked, 'round trip');
  ok(text.length < 1500, 'a short text', String(text.length));
  eq(['', 'x', '[1]', '{}', '{"size":"hd"}', ' '.repeat(R.MAX_TEXT + 1)].map(R.decodeViewRender), [null, null, null, null, null, null], 'refused: not JSON, not settings, too long');
  eq(R.encodeViewRender({ ...picked, hdriName: 'x'.repeat(R.MAX_TEXT) }), null, 'longer than the cap is not written');
  eq(R.decodeViewRender('{"exposure":1,"evil":true}'), { exposure: 1 }, 'unknown keys dropped');

  console.log('== the rows in the file');
  const src = N.newBuilding({ name: 'Views', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'v.ifc', now: new Date('2026-12-25T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(src));
  const ed = new IfcEditor(WebIFC, eng);
  const rows = () => {
    for (const rid of ids(ed.api, ed.mid, 'IFCRELDEFINESBYPROPERTIES')) {
      const d = ed.api.GetLine(ed.mid, ed.api.GetLine(ed.mid, rid, false).RelatingPropertyDefinition.value, false);
      if (val(d?.Name) === B.PSET) return (d.HasProperties || []).map((h) => { const p = ed.api.GetLine(ed.mid, h.value, false); return [String(val(p.Name)), String(val(p.NominalValue))]; });
    }
    return [];
  };
  const cam = (name, x) => ({ name, pos: [x, 0, 1.6], dir: [0, 1, 0], fov: 50 });
  const write = (views) => ed.modelChange(B.writeViewsOp({ views, walks: [] }));
  const views = () => B.readViews(ed.api, ed.mid).views;
  const plain = [cam('Day', 1), cam('Dusk', 2), cam('Plain', 3)];
  write(plain);
  const before = rows();
  eq(before.map((r) => r[0]), ['View: Day', 'View: Dusk', 'View: Plain'], 'views without settings are written as before');
  const day = S.pickView({ exposure: 1, whiteBalance: 4500 }), dusk = S.pickView({ exposure: -1, sun: { month: 6, day: 21, hour: 19 }, dof: true, softness: 90 });
  write([{ ...plain[0], render: day }, { ...plain[1], render: dusk }, plain[2]]);
  eq(rows().map((r) => r[0]), ['View: Day', 'View: Dusk', 'View: Plain', 'Render: Day', 'Render: Dusk'], 'a Render row only for a view that keeps settings');
  eq(views().map((v) => v.render ?? null), [day, dusk, null], 'read back');
  const renamed = views().map((v) => (v.name === 'Dusk' ? { ...v, name: 'Evening' } : v));
  write(renamed);
  eq(views().find((v) => v.name === 'Evening')?.render, dusk, 'rename keeps them');
  write([...views(), { ...views()[0], name: 'Day copy' }]);
  eq(views().find((v) => v.name === 'Day copy')?.render, day, 'a copy of a view carries them');
  write(views().filter((v) => v.name !== 'Evening' && v.name !== 'Day copy'));
  eq(rows().filter((r) => r[0].startsWith('Render')).map((r) => r[0]), ['Render: Day'], 'delete takes the row out');
  write(plain);
  eq(rows(), before, 'without settings the rows are byte for byte as before');
  ed.modelChange((e) => B.writeViewsOp({ views: [{ ...plain[0], render: day }], walks: [] })(e));
  const broken = rows();
  ok(broken.length === 2, 'two rows before breaking one');
  const eng2 = await quiet(IfcModel.create)(WebIFC, null);
  const bytes = ed.save ? ed.save() : null;
  if (bytes) { await quiet((b) => eng2.load(b))(new TextEncoder().encode(new TextDecoder().decode(bytes.bytes || bytes).replace(/\{"exposure"/, '{#"exposure"'))); const ed2 = new IfcEditor(WebIFC, eng2); eq(B.readViews(ed2.api, ed2.mid).views.map((v) => [v.name, v.render ?? null]), [['Day', null]], 'a broken row leaves the view usable'); }

  console.log('== keepTied');
  const old = { ...cam('T', 1), template: 'x', render: day, look: 'clay' };
  eq(B.keepTied(old, { ...cam('T', 5), render: dusk }).render, dusk, 'the settings being saved win');
  eq(B.keepTied(old, cam('T', 5)).render, day, 'else the view keeps its own');
  ok(!('render' in B.keepTied({ ...old, render: undefined }, cam('T', 5))) || B.keepTied({ ...old, render: undefined }, cam('T', 5)).render === undefined, 'none stays none');

  console.log('== the working store');
  S.reset(); store.clear();
  S.writeSettings({ exposure: 0.5, size: 'hd' });
  eq(S.readSettings(), { exposure: 0.5, size: 'hd' }, 'no view open: this browser’s settings');
  S.openView({ name: 'Day', kept: day });
  eq([S.readSettings().exposure, S.readSettings().whiteBalance, S.readSettings().size], [1, 4500, 'hd'], 'the view’s values over the browser’s');
  S.writeSettings({ ...S.readSettings(), exposure: 2, size: 'view2' });
  eq([S.readSettings().exposure, S.browserSettings().exposure, S.browserSettings().size, S.openState().changed], [2, 0.5, 'view2', true], 'a change waits in the working copy; output settings stay the browser’s');
  eq('whiteBalance' in S.browserSettings(), false, 'the view’s values are not written into the browser');
  S.openView({ name: 'Plain' });
  eq([S.readSettings().exposure, S.openState()], [0.5, { name: 'Plain', kept: false, changed: false }], 'a view without settings shows the browser’s');
  S.writeSettings({ ...S.readSettings(), exposure: -2 });
  eq([S.readSettings().exposure, S.browserSettings().exposure], [-2, 0.5], 'changes while it is open stay in the working copy');
  S.settle(S.workingSubset());
  eq([S.openState().kept, S.openState().changed, S.readSettings().exposure], [true, false, -2], 'saved to the view');
  S.renameOpen('Other'); S.setKept(null);
  eq([S.openState(), S.readSettings().exposure], [{ name: 'Other', kept: false, changed: false }, 0.5], 'cleared: back to the browser’s');
  S.openView({ name: 'Gone', kept: day, valid: () => false });
  eq([S.openState(), S.readSettings().exposure], [null, 0.5], 'a view of a closed file is not open');

  console.log('== MW.1789: the view in the 3D view, on sheets and in videos');
  const X = await load('view-exposure.js');
  eq(X.viewDisplay(null), null, 'a view without settings asks for nothing');
  eq(X.viewDisplay({}), { stops: 0, wb: [1, 1, 1], view: 'aces' }, 'settings at their defaults change nothing');
  eq([R.screenStep(X.viewDisplay({ exposure: 1 })).k, R.screenStep(X.viewDisplay({ exposure: -1 })).k], [2, 0.5], 'a stop up doubles the light, a stop down halves it');
  const cs = (iso) => X.viewDisplay({ exposureMode: 'camera', fstop: 8, shutter: 1 / 125, iso }).stops;
  ok(Math.abs(cs(200) - cs(100) - 1) < 0.01, 'camera mode: twice the ISO is a stop', String(cs(200) - cs(100)));
  const warm = X.viewDisplay({ whiteBalance: 9000 }).wb;
  ok(warm[0] > 1 && warm[2] < 1, 'a white balance above 6500 K warms the picture', JSON.stringify(warm));
  let got = null; const off = S.onChange((kind, camera) => { if (kind === 'open') got = camera; });
  S.openView({ name: 'Cam', kept: null, cam: { pos: [1, 2, 3], dir: [0, 0, -1], fov: 74 } });
  eq([got?.fov, S.openCamera()?.fov], [74, 74], 'the camera of a view gone to is told and kept');
  off(); S.closeView();
  eq(S.openCamera(), null, 'no view, no camera');
  const walk = { name: 'Tour', pts: [{ t: 0, pos: [0, 0, 1.6], dir: [0, 1, 0] }, { t: 2, pos: [0, 2, 1.6], dir: [0, 1, 0] }] };
  ed.modelChange(B.writeViewsOp({ views: [{ ...plain[0], render: day }], walks: [{ ...walk, view: 'Day' }] }));
  eq(B.readViews(ed.api, ed.mid).walks[0].view, 'Day', 'a walkthrough keeps the view it uses');
  ed.modelChange(B.writeViewsOp({ views: [plain[0]], walks: [walk] }));
  eq([B.readViews(ed.api, ed.mid).walks[0].view ?? null, rows().some((r) => r[0].startsWith('WalkView'))], [null, false], 'none chosen: no row');

  console.log('== render_still by view name: the view opens before its settings are read');
  const RT = await load('render-tools.js');
  const said = [];
  const tools = RT.renderTools({ files: { available: false } }, async () => ({ scene: () => ({ items: [], dispose() {} }), viewSize: () => ({ w: 64, h: 48 }), settings: () => { said.push('settings'); return null; },
    scenes: () => ['Day', 'Dusk'], goScene: async (i) => { said.push('go ' + i); }, fileBase: () => 'x', download() {}, appName: 'T' }));
  try { await tools[0].run({ scene: 'Dusk', mode: 'fast' }); } catch { /* the empty stand-in scene: nothing to render */ }
  eq(said.slice(0, 2), ['go 1', 'settings'], 'the view first, then the settings');

  console.log(`\nview-render: ${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
