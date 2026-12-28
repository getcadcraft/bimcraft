/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --flood-openings` (MW.1515): doors and windows near the ground against the Swiss flood maps. The reader of openings (ours and a file without our
 * property sets), the ground, the rule, the per-2 m cache, outside the country and a failing network, on the test house with stored answers (site-ch-flood/).
 * With `--write-fixtures` the two IFC files the browser test opens are written.
 */
import fs from 'node:fs';
import path from 'node:path';

export async function floodOpeningsMode({ APP, ROOT, WebIFC, IfcModel, quiet, args = [] }) {
  const DIR = path.join(ROOT, 'tools/bimcraft-test/site-ch-flood');
  const H = await import(path.join(DIR, 'house.mjs'));
  const FL = await import(path.join(APP, 'flood-openings.js'));
  const S = await import(path.join(ROOT, 'public_html/assets/apps/civilcraft/dev/addons/site-ch-flood/lib/source.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  let bad = 0, good = 0;
  const ok = (cond, label, extra) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); };
  const stored = JSON.parse(fs.readFileSync(path.join(DIR, 'answers.json'), 'utf8'));
  const asked = [];
  let mode = 'fixtures';
  const fetchFn = async (url) => {
    asked.push(url);
    if (mode === 'off') throw new TypeError('offline');
    const body = /identify/.test(url) ? stored.country : /REQUEST=GetFeatureInfo/.test(url) ? stored.maps : null;
    if (body === null) return { ok: false, status: 404, text: async () => '', json: async () => null };
    return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
  };
  const classAt = (p, o) => S.classAt(p, { ...o, pause: 0 });
  const screenOf = (ed, rule) => FL.runScreen(ed.api, ed.mid, { rule, classAt, fetchFn });

  console.log('== the source');
  ok(S.covers(46.9, 7.5) && !S.covers(48.85, 2.35) && !S.coversLv95(7.5, 46.9), 'the rectangle round Switzerland; degrees given as grid metres are not a place');
  const [e, n] = S.toLv95(46.9510811, 7.4386372);
  ok(Math.abs(e - 2600000) < 2 && Math.abs(n - 1200000) < 2, 'the grid origin in Bern comes out at 2600000 / 1200000: ' + e.toFixed(1) + ' / ' + n.toFixed(1));
  ok(S.parseMaps(stored.maps).length >= 1 && S.parseMaps('GetFeatureInfo results:\n\n  Search returned no results.\n').length === 0, 'the stored answer lists maps; an empty answer lists none');
  let threw = false; try { S.parseMaps('<ServiceExceptionReport/>'); } catch { threw = true; }
  ok(threw, 'a service error is not read as "no hazard"');
  S.clearCache(); asked.length = 0;
  const p = { e: 2604700, n: 1194300 };
  const two = await classAt([p, { e: p.e + 0.5, n: p.n + 0.5 }, { lat: 48.85, lon: 2.35 }], { fetchFn });
  ok(asked.length === 2 && two[0].state === 'mapped' && two[0].class >= 1 && two[1].label === two[0].label && two[2].state === 'outside', 'one country check and one request for two points in a 2 m cell; a point abroad says outside', { n: asked.length, two });
  ok(two[0].asked && /FOEN/.test(two[0].source) && two[0].depth === undefined, 'each answer has the date and the credit; no depth is made up');
  await classAt([p], { fetchFn });
  ok(asked.length === 2, 'asked again: kept for the session');
  S.clearCache(); mode = 'off';
  const off = await classAt([p], { fetchFn });
  ok(off[0].state === 'unanswered' && off[0].class === null, 'no network: not answered, no class', off);
  mode = 'fixtures'; S.clearCache();

  console.log('== the rule');
  const R = FL.cleanRule({});
  const row = (sill, map) => ({ sill, map });
  const m1 = { state: 'mapped', class: 1 };
  ok(FL.judge(row(0.2, m1), R) === 'look' && FL.judge(row(0.9, m1), R) === 'clear' && FL.judge(row(0.9, m1), FL.cleanRule({ height: 1 })) === 'look', 'lower than 0.5 m is looked at closer; 0.9 m only under a 1.0 m limit');
  ok(FL.judge(row(0.2, m1), FL.cleanRule({ minClass: 3 })) === 'clear' && FL.judge(row(0.2, { state: 'none', class: 0 }), R) === 'clear', 'below the chosen map class, or in no map: clear');
  ok(FL.judge(row(0.7, { state: 'mapped', class: 2, depth: 0.5 }), R) === 'look' && FL.judge(row(0.8, { state: 'mapped', class: 2, depth: 0.5 }), R) === 'clear', 'with a depth from a map: lower than depth + 0.25 m');
  ok(['outside', 'unanswered'].every((state) => FL.judge(row(0.1, { state, class: null }), R) === 'unknown') && FL.judge(row(null, m1), R) === 'unknown', 'no map answer or no ground: not known');

  console.log('== the house (our own model)');
  const ed = await H.buildHouse({ APP, WebIFC, IfcModel, quiet });
  const list = FL.readAnyOpenings(ed.api, ed.mid);
  ok(list.length === 4 && list.filter((o) => o.kind === 'door').length === 1, 'four openings read', list.map((o) => [o.kind, o.bottom, o.storey?.name]));
  asked.length = 0; S.clearCache();
  let sc = await screenOf(ed);
  const by = () => Object.fromEntries(sc.rows.map((r) => [r.storey + ' ' + r.kind, r]));
  ok(sc.rows.length === 3 && sc.skipped === 1 && sc.requests === 4 && asked.length === 4, 'three judged, the upper one skipped and counted; four requests', { rows: sc.rows, skipped: sc.skipped, n: sc.requests });
  const near = (v, w) => Math.abs(v - w) < 0.011;
  ok(near(by()['Basement window']?.sill, 0.2) && near(by()['Ground floor door']?.sill, 0.05) && near(by()['Ground floor window']?.sill, 0.9), 'sills above ground 0.2, 0.05 and 0.9 m from the model terrain', sc.rows.map((r) => [r.storey, r.kind, r.sill, r.ground]));
  ok(by()['Basement window']?.result === 'look' && by()['Ground floor door']?.result === 'look' && by()['Ground floor window']?.result === 'clear', 'basement window and door: look closer; 0.9 m window: clear', sc.rows.map((r) => [r.kind, r.result, r.map]));
  ok(FL.rejudge(sc, { height: 1 }).rows.every((r) => r.result === 'look'), 'raised to 1.0 m: the third is flagged too, nothing asked again');
  const outs = FL.readAnyOpenings(ed.api, ed.mid).map((o) => o.outer);
  ok(outs.every(([x, y]) => x < -100 || x > 10100 || y < -100 || y > 8100), 'each point asked is outside its wall', outs);

  console.log('== kept with the project');
  ed.modelChange(FL.saveScreenOp(sc), { label: 'Screen' });
  const back = FL.readScreen(ed);
  ok(back && back.rows.length === 3 && back.asked === sc.asked && back.rows.every((r) => r.id !== null) && !(await FL.isStale(back, ed)), 'read back with its date, not old', back);
  const text = H.saveText(ed);
  const reopen = async (t) => { const engine = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => engine.load(b))(new TextEncoder().encode(t)); return new IfcEditor(WebIFC, engine); };
  const ed2 = await reopen(text);
  const back2 = FL.readScreen(ed2);
  ok(back2 && back2.rows.length === 3 && !(await FL.isStale(back2, ed2)), 'after save and reopen: still there, not old', back2?.rows);
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const door = back2.rows.find((r) => r.kind === 'door');
  ed2.modelChange(OPS.changeOpening(door.guid, { offset: 3500 }));
  ok(await FL.isStale(back2, ed2), 'the door moved: the kept screen is marked old');

  console.log('== the same house from another program');
  const stripped = H.strip(text);
  ok(!/CadCraft_(Door|Window|Terrain|Wall)/.test(stripped), 'our property sets are gone');
  const ed3 = await reopen(stripped);
  S.clearCache(); sc = await screenOf(ed3);
  ok(sc.rows.length === 3 && sc.skipped === 1 && by()['Basement window']?.result === 'look' && by()['Ground floor door']?.result === 'look' && by()['Ground floor window']?.result === 'clear', 'the same four: two look closer, one clear, one skipped', sc.rows.map((r) => [r.storey, r.kind, r.sill, r.result]));

  console.log('== abroad, offline, no ground');
  const abroad = await H.buildHouse({ APP, WebIFC, IfcModel, quiet }, { site: { lat: 48.85, lon: 2.35 } });
  S.clearCache(); asked.length = 0; sc = await screenOf(abroad);
  ok(asked.length === 0 && sc.rows.every((r) => r.map.state === 'outside' && r.result === 'unknown'), 'outside Switzerland: nothing asked, no map there, nothing flagged', sc.rows.map((r) => r.map));
  mode = 'off'; S.clearCache(); sc = await screenOf(ed);
  ok(sc.rows.every((r) => r.map.state === 'unanswered' && r.result === 'unknown'), 'network cut: not answered', sc.rows.map((r) => r.map));
  mode = 'fixtures'; S.clearCache();
  const G = await H.buildHouse({ APP, WebIFC, IfcModel, quiet });
  const TR = await import(path.join(APP, 'res-terrain.js'));
  const trn = TR.readTerrain(new (await import(path.join(APP, 'model-write.js'))).ModelWriter(G.W, G.api, G.mid));
  G.modelChange(TR.removeTerrain(trn.guid));
  sc = await screenOf(G);
  ok(by()['Basement window']?.ground === 'none' && by()['Basement window']?.result === 'unknown' && by()['Ground floor door']?.ground === 'storey' && by()['Ground floor door']?.result === 'look', 'no terrain: the storey level from the ground floor up; below it not known', sc.rows.map((r) => [r.storey, r.kind, r.ground, r.sill, r.result]));

  console.log('== heights from the Ground add-on');
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const bareHouse = async (elevM) => {
    const h = await H.buildHouse({ APP, WebIFC, IfcModel, quiet });
    h.modelChange(TR.removeTerrain(TR.readTerrain(new ModelWriter(h.W, h.api, h.mid)).guid));
    if (elevM) h.modelChange(OPS.op((m) => { const sid = h.api.GetLineIDsWithType(h.mid, h.W.IFCSITE).get(0), s2 = m.touch(sid); s2.RefElevation = m.T('IFCLENGTHMEASURE', elevM * 1000); m.write(s2); return { id: sid, ids: [sid] }; }), { label: 'elevation' });
    return h;
  };
  const posts = [];
  const withProfile = async (url, init) => {
    if (!/profile\.json/.test(url)) return fetchFn(url, init);
    posts.push(init);
    const c = JSON.parse(new URLSearchParams(init.body).get('geom')).coordinates;
    return { ok: true, status: 200, json: async () => c.map(([e0, n0]) => ({ easting: e0, northing: n0, alts: { COMB: 520 } })) };
  };
  const high = await bareHouse(520); S.clearCache(); posts.length = 0;
  sc = await FL.runScreen(high.api, high.mid, { classAt, fetchFn: withProfile, useHeights: true });
  ok(posts.length === 1 && sc.requests === 5 && sc.rows.every((r) => r.ground === 'service') && near(by()['Basement window']?.sill, 0.2), 'a model with map heights and no terrain: one height request, the sills against it', { n: posts.length, rows: sc.rows.map((r) => [r.ground, r.sill]) });
  const low = await bareHouse(0); S.clearCache(); posts.length = 0;
  sc = await FL.runScreen(low.api, low.mid, { classAt, fetchFn: withProfile, useHeights: true });
  ok(posts.length === 0 && by()['Ground floor door']?.ground === 'storey', 'a model without map heights: no height request, the storey level');

  console.log('== the assistant tool');
  const K = await import(path.join(APP, 'check-tools.js'));
  const { createDispatcher } = await import(path.join(APP, 'host.js'));
  let on = true;
  const H2 = { addon: () => (on ? S.SOURCE : null), screenOnly: (rule) => FL.runScreen(ed.api, ed.mid, { rule, classAt, fetchFn }) };
  const d = createDispatcher({ server: { name: 'bimcraft', title: 'BimCraft', version: 'test' }, allowed: () => ['read'] });
  for (const def of K.checkTools({ name: () => 'house.ifc', checks: { flood: () => H2 } })) d.tool(def);
  ok(d.list().map((x) => x.name).sort().join() === 'clash_check,flood_openings_screen,ids_check', 'listed beside the other two checks', d.list().map((x) => x.name));
  S.clearCache();
  const call = await d.call('flood_openings_screen', {});
  ok(!call.isError && call.structuredContent?.rows.length === 3 && call.structuredContent.rows.filter((r) => r.result === 'look').length === 2 && call.structuredContent.requests === 4, 'returns the list: two look closer, four requests', call);
  on = false;
  const offCall = await d.call('flood_openings_screen', {});
  ok(offCall.isError === true && /add-on/.test(JSON.stringify(offCall)), 'with the add-on off it says so and asks nothing', offCall);

  if (args.includes('--write-fixtures')) {
    const fresh = H.saveText(await H.buildHouse({ APP, WebIFC, IfcModel, quiet }));
    fs.writeFileSync(path.join(DIR, 'flood-house.ifc'), fresh);
    fs.writeFileSync(path.join(DIR, 'flood-house-other.ifc'), H.strip(fresh));
    fs.writeFileSync(path.join(DIR, 'flood-house-abroad.ifc'), H.saveText(abroad));
    console.log('fixtures written');
  }
  console.log(`flood-openings: ${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
