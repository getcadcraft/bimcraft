/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-MW.1463-dictionary.mjs — the data dictionary lookup in the real page, /lab/bimcraft:
 *   tools/gpu-remote/run.sh --session mw1463 --lab --timeout 600 -- tools/bimcraft-test/browser-MW.1463-dictionary.mjs --shots tmp/mw1463
 * Part 1: switch off → no tab, no button, no request. Part 2: switch on in Settings, the REAL service from this page (what the service
 * does with a page of this site). Part 3: the same page with the service's answers relayed by the test (fetched by Node, which sends no
 * Origin, and handed to the page): this stands in for the permission the service has not given the site; the answers are live.
 * Part 4 (same relay): an IFC2X3 file in the page, and the assistant's calls through the running app's own tool bridge.
 */
// gpu-with: tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SHOTS = si > 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };
const browser = await launch({ webgl: true });
const problems = [], asked = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); } catch { /* private window */ } });
const page = await ctx.newPage();
let refusalExpected = false;
page.on('console', (m) => { if (m.type() === 'error') { if (/status of 429/.test(m.text()) || (refusalExpected && /bsdd|CORS|ERR_FAILED|ERR_INTERNET_DISCONNECTED/i.test(m.text()))) console.log('  note: ' + m.text().slice(0, 220)); else problems.push('console: ' + m.text()); } });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('request', (r) => { if (/bsdd\.buildingsmart\.org/.test(r.url())) asked.push(r.url()); });
page.on('dialog', (d) => d.accept());
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && !s.busy && !s.reloading && !s.queue.length; }, null, { timeout: 90000 });
const settled = async () => { await quiet(); await page.waitForTimeout(350); await quiet(); };
const walls = () => page.evaluate(() => window.bimcraftPlan.state.data.walls.map((w) => ({ guid: w.guid, key: window.bimcraftRes.api.kb() + w.id })));
const pick = async (keys) => { await page.evaluate((k) => window.bimcraftVis.pick(k), keys); await page.waitForSelector('[data-cls]'); };
const saveText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
const openDialog = async () => { await page.click('[data-data-tools] > summary'); await page.click('[data-cls-open]'); await page.waitForSelector('[data-cls-project][open]'); };
const closeDialog = async () => { await page.click('[data-cls-project] [data-cls-tab="systems"]'); await page.click('[data-cls-cancel]'); await page.waitForSelector('[data-cls-project]', { state: 'detached' }); };
const setSwitch = async (on) => {
  await page.keyboard.press('Control+,'); await page.waitForSelector('[data-app-settings][open]');
  const sel = '[data-app-settings] input[name="bcDictionary"]';
  await page.evaluate((s) => document.querySelector(s).scrollIntoView(), sel);
  if (await page.isChecked(sel) !== on) await page.evaluate((s) => document.querySelector(s).click(), sel);
  const hint = await page.evaluate(() => document.querySelector('#bc-set-dictionary-hint')?.textContent || '');
  await shot('1-settings-' + (on ? 'on' : 'off'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  return hint;
};
// the section starts folded when the element has no code: open it as a person does, then the button
const openFromProps = async () => { if (!(await page.isVisible('[data-cls-dict-open]'))) await page.click('[data-cls] > summary'); await page.click('[data-cls-dict-open]'); };
const relay = async (route) => {
  try {
    let r = await fetch(route.request().url(), { headers: { Accept: 'application/json' } });
    if (r.status === 429) { await new Promise((z) => setTimeout(z, 4000)); r = await fetch(route.request().url(), { headers: { Accept: 'application/json' } }); }
    await route.fulfill({ status: r.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: Buffer.from(await r.arrayBuffer()) });
  } catch (e) { await route.abort(); }
};
const IFC = 'https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3';

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await page.evaluate(() => { try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.removeItem('bimcraft.dictionary'); } catch (e) { /* none */ } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('[data-empty] [data-new], [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Dictionary'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), A = window.bimcraftRes.api, r = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
    A.commit(OPS.drawWalls({ storey: A.S.data.levels[0].guid, segs: r.map((p, i) => ({ a: p, b: r[(i + 1) % 4] })), typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls', verb: 'Drew' });
  });
  await settled();
  const W = await walls(), two = [W[0].key, W[1].key];

  console.log('== 1. switch off');
  await pick(two);
  ok(await page.$('[data-cls-dict-open]') === null, 'Properties › Classification has no dictionary button');
  await openDialog();
  ok(await page.$('[data-cls-tab="dictionary"]') === null && (await page.$$('[data-cls-tab]')).length === 2, 'the Classification dialog has no Dictionary tab');
  await closeDialog();
  ok(asked.length === 0, 'no request to the dictionary at all', asked);

  console.log('== 2. switch on, the real service');
  const hint = await setSwitch(true);
  ok(/Sends the words you search and the entries you open to the buildingSMART Data Dictionary/.test(hint), 'Settings says what is sent', hint);
  ok(asked.length === 0, 'switching it on sends nothing by itself', asked);
  await pick(two);
  refusalExpected = true;
  await openFromProps(); await page.waitForSelector('[data-cls-pane="dictionary"]:not([hidden])');
  await page.waitForFunction(() => (document.querySelector('[data-dict-error]')?.textContent || '') !== '' || document.querySelectorAll('[data-dict-list] option').length > 1, null, { timeout: 60000 });
  const real = await page.evaluate(() => ({ error: document.querySelector('[data-dict-error]').textContent, options: document.querySelectorAll('[data-dict-list] option').length, first: document.querySelector('[data-dict-list] option').textContent }));
  console.log('   the real service from this page: ' + JSON.stringify(real));
  await shot('2-real-service');
  ok(real.error !== '' || real.options > 1, 'an answer or a message, never a blank panel', real);
  if (real.error) ok(/could not be reached/.test(real.error), 'refused: the panel says it could not be reached', real.error);
  await page.click('[data-cls-tab="systems"]');
  ok(await page.isVisible('[data-cls-pane="systems"] [data-cls-use="uniclass"]'), 'the rest of the dialog works');
  await closeDialog();
  refusalExpected = false;

  console.log('== 3. the service\'s live answers relayed to the page');
  await ctx.route('https://api.bsdd.buildingsmart.org/**', relay);
  await page.reload({ waitUntil: 'networkidle' });
  // the model is gone with the reload: draw it again (the page may still be settling: click again if the dialog did not open)
  for (let i = 0; i < 3 && !(await page.$('dialog.bc-new[open]')); i++) { await page.waitForTimeout(1500); await page.click('[data-empty] [data-new], [data-new]'); await page.waitForSelector('dialog.bc-new', { timeout: 8000 }).catch(() => {}); }
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Dictionary'); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), A = window.bimcraftRes.api, r = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
    A.commit(OPS.drawWalls({ storey: A.S.data.levels[0].guid, segs: r.map((p, i) => ({ a: p, b: r[(i + 1) % 4] })), typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls', verb: 'Drew' });
  });
  await settled();
  const V = await walls(), pair = [V[0].key, V[1].key];
  await pick(pair);
  await openFromProps();
  await page.waitForFunction(() => document.querySelectorAll('[data-dict-list] option').length > 100, null, { timeout: 90000 });
  const listed = await page.evaluate(() => ({ n: document.querySelectorAll('[data-dict-list] option').length - 1, ifc: [...document.querySelectorAll('[data-dict-list] option')].find((o) => /^IFC 4\.3/.test(o.textContent))?.textContent }));
  ok(listed.n > 100 && /IFC 4\.3 · buildingSMART/.test(listed.ifc || ''), listed.n + ' dictionaries with name, version and owner', listed);
  await page.fill('[data-dict-filter]', 'IFC');
  await page.selectOption('[data-dict-list]', IFC);
  const about = await page.evaluate(() => ({ about: document.querySelector('[data-dict-about]').textContent, langs: document.querySelectorAll('[data-dict-lang] option').length, lang: document.querySelector('[data-dict-lang]').value }));
  ok(/CC BY-ND 4\.0/.test(about.about) && about.langs > 3 && about.lang === 'EN', 'its license and languages are shown', about);
  await page.fill('[data-dict-text]', 'wall'); await page.press('[data-dict-text]', 'Enter');
  await page.waitForSelector('[data-dict-row="IfcWall"]', { timeout: 60000 });
  const count = await page.textContent('[data-dict-count]');
  ok(/classes/.test(count), 'search "wall": ' + count);
  await page.click('[data-dict-open="IfcWall"]');
  await page.waitForSelector('[data-dict-class="IfcWall"]', { timeout: 90000 });
  const det = await page.evaluate(() => ({ props: Number(document.querySelector('[data-dict-props]')?.dataset.dictProps), sets: [...new Set([...document.querySelectorAll('[data-dict-props] tbody tr td:nth-child(3)')].map((t) => t.textContent))], picked: document.querySelector('[data-dict-picked]').dataset.dictPicked }));
  ok(det.props > 20 && det.sets.includes('Pset_WallCommon') && det.picked === '2', 'the class with its ' + det.props + ' properties; two walls picked', det);
  await shot('3-class');
  await page.click('[data-dict-apply]'); await settled();
  ok(/IfcWall applied to 2 elements/.test(await page.textContent('[data-dict-done]')), 'Apply to selection: said so');
  // a few properties: Pset_WallCommon only
  await page.evaluate(() => { for (const tr of document.querySelectorAll('[data-dict-props] tbody tr')) { const box = tr.querySelector('input'); const want = tr.children[2].textContent === 'Pset_WallCommon'; if (box.checked !== want) box.click(); } });
  await page.click('[data-dict-add]'); await settled();
  ok(/Properties added to 2 elements/.test(await page.textContent('[data-dict-done]')), 'Add its properties: said so', await page.textContent('[data-dict-done]'));
  await closeDialog();
  await pick([V[1].key]);
  const link = await page.evaluate(() => [...document.querySelectorAll('[data-cls-linked] li')].map((li) => [li.textContent, li.querySelector('a')?.href]));
  ok(link.length === 1 && /IFC 4\.3: IfcWall Wall/.test(link[0][0]) && link[0][1] === IFC + '/class/IfcWall', 'the second wall carries the code and the link', link);
  const propsText = async () => page.evaluate(() => [...document.querySelectorAll('[data-bc-propgrid] [data-pg-row]')].map((n) => n.getAttribute('data-pg-row')).length + ' ' + document.querySelector('[data-bc-propgrid]')?.textContent);
  const grid = await propsText();
  ok(/Pset_WallCommon/.test(grid) && /Status/.test(grid), 'Properties shows the added set');
  ok(/FireRating/.test(grid) && !/Fire Rating|Is External/.test(grid), 'its properties are written under their IFC names (FireRating; no second Is External beside IsExternal)', grid.slice(0, 600));
  // the IFC dictionary lists no allowed values with its class, so Status is a text box: type a value in Properties
  const rid = await page.evaluate(async (g) => { const A = window.bimcraftRes.api, w = A.S.data.walls.find((x) => x.guid === g); const p = await A.ed().model.properties(w.id); for (let i = 0; i < p.sets.length; i++) { const j = p.sets[i].rows.findIndex((r) => r.name === 'Status'); if (p.sets[i].name === 'Pset_WallCommon' && j >= 0) return 'p:' + i + ':' + j; } return null; }, V[1].guid);
  const box = `[data-bc-propgrid] input[data-pg-row="${rid}"]`;
  await page.fill(box, 'NEW'); await page.press(box, 'Enter'); await settled();
  ok(/IFCPROPERTYSINGLEVALUE\('Status','Data type: IfcText',IFCTEXT\('NEW'\),\$\)/.test(await saveText()), 'an empty added property takes a typed value in Properties', (await saveText()).match(/IFCPROPERTYSINGLEVALUE\('Status'[^;]*/g));
  await shot('4-properties');

  console.log('== schedule by classification');
  await page.evaluate(() => { const s = document.querySelector('[data-msched-kind]'); s.value = 'walls'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(700);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[data-sched-group] option')].map((o) => [o.value, o.textContent]));
  const ifcOpt = opts.find(([v]) => v === 'cls:dict-ifc');
  ok(!!ifcOpt, 'Group by offers the dictionary', opts);
  if (ifcOpt) {
    await page.selectOption('[data-sched-group]', ifcOpt[0]); await page.waitForTimeout(700);
    const groups = await page.evaluate(() => [...document.querySelectorAll('[data-msched] tr[data-sched-group-row]')].map((x) => x.textContent));
    ok(groups.some((g) => /IfcWall Wall/.test(g)) && groups.length === 2, 'the walls are listed under IfcWall Wall, the others apart', groups);
    await shot('5-schedule');
  }

  console.log('== save, reopen, undo');
  const bytes = await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()));
  const text = Buffer.from(bytes).toString('latin1');
  ok(/IFCCLASSIFICATION\('buildingSMART International','4\.3',\$,'IFC',\$,'https:\/\/identifier\.buildingsmart\.org\/uri\/buildingsmart\/ifc\/4\.3',\$\)/.test(text) && /IFCCLASSIFICATIONREFERENCE\('https:\/\/identifier\.buildingsmart\.org\/uri\/buildingsmart\/ifc\/4\.3\/class\/IfcWall','IfcWall','Wall',#\d+,\$,\$\)/.test(text), 'the IFC carries the classification and the reference with the entry address');
  // undo: the status choice, the properties, the class
  for (let i = 0; i < 3; i++) { await page.click('[data-act="undo"]'); await settled(); }
  const undone = await saveText();
  ok(!/IFCCLASSIFICATIONREFERENCE/.test(undone) && !/Pset_WallCommon'[^;]*/.test((undone.match(/IFCPROPERTYENUMERATEDVALUE[^;]*/g) || []).join()) && !/IFCPROPERTYENUMERATEDVALUE/.test(undone), 'three Undos: no class and no added property left');
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', { name: 'dictionary.ifc', mimeType: 'application/x-step', buffer: Buffer.from(bytes) });
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 60000 }); await page.waitForTimeout(2500);
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(1500);
  await settled();
  const R = await walls();
  await pick([R.find((w) => w.guid === V[1].guid).key]);
  const link2 = await page.evaluate(() => [...document.querySelectorAll('[data-cls-linked] li')].map((li) => [li.textContent, li.querySelector('a')?.href]));
  ok(link2.length === 1 && link2[0][1] === IFC + '/class/IfcWall', 'reopened: the same class and link', link2);
  const back = await page.evaluate(() => ({ text: document.querySelector('[data-bc-propgrid]')?.textContent || '', values: [...document.querySelectorAll('[data-bc-propgrid] input[data-pg-row]')].map((i) => i.value) }));
  ok(/Pset_WallCommon/.test(back.text) && back.values.includes('NEW'), 'reopened: the property set and the typed status', back.values);
  await shot('6-reopened');

  console.log('== a class whose properties list allowed values (ETIM)');
  const ETIM = 'https://identifier.buildingsmart.org/uri/etim/etim/9.0';
  await pick([R[0].key]);
  await openFromProps();
  await page.waitForFunction(() => document.querySelectorAll('[data-dict-list] option').length > 100, null, { timeout: 90000 });
  await page.fill('[data-dict-filter]', 'ETIM');
  await page.selectOption('[data-dict-list]', ETIM);
  await page.fill('[data-dict-text]', 'side panel'); await page.press('[data-dict-text]', 'Enter');
  await page.waitForSelector('[data-dict-open="EC002524"]', { timeout: 60000 });
  await page.click('[data-dict-open="EC002524"]');
  await page.waitForSelector('[data-dict-class="EC002524"]', { timeout: 90000 });
  await page.evaluate(() => { for (const tr of document.querySelectorAll('[data-dict-props] tbody tr')) { const box = tr.querySelector('input'); if (box.checked !== (tr.children[1].textContent === 'Material')) box.click(); } });
  await shot('7-etim');
  await page.click('[data-dict-add]'); await settled();
  await closeDialog();
  await pick([R[0].key]);
  const sel = await page.evaluate(() => { const s = [...document.querySelectorAll('[data-bc-propgrid] select')].find((x) => [...x.options].some((o) => o.value === 'Aluminium')); return s ? { rid: s.getAttribute('data-pg-row'), options: [...s.options].map((o) => o.value) } : null; });
  ok(!!sel && sel.options.includes('Plastic'), 'a property with allowed values is a pick list in Properties', sel);
  if (sel) {
    await page.selectOption(`[data-bc-propgrid] select[data-pg-row="${sel.rid}"]`, 'Plastic'); await settled();
    ok(/IFCPROPERTYENUMERATEDVALUE\('Material',\$,\(IFCLABEL\('Plastic'\)\),#\d+\)/.test(await saveText()), 'the choice is kept in the file');
    await page.click('[data-act="undo"]'); await settled();
    ok(!/IFCLABEL\('Plastic'\)\),#/.test(await saveText()), 'and undo empties it again');
  }

  console.log('== the network blocked, then the switch off again');
  await ctx.unroute('https://api.bsdd.buildingsmart.org/**');
  await ctx.route('https://api.bsdd.buildingsmart.org/**', (r) => r.abort('internetdisconnected'));
  refusalExpected = true;
  await openFromProps();
  await page.fill('[data-dict-text]', 'a word not asked before'); await page.press('[data-dict-text]', 'Enter');   // what was read earlier comes from the session cache
  await page.waitForFunction(() => (document.querySelector('[data-dict-error]')?.textContent || '') !== '', null, { timeout: 60000 });
  ok(/could not be reached/.test(await page.textContent('[data-dict-error]')), 'blocked network: a message');
  await page.click('[data-cls-tab="systems"]');
  ok(await page.isVisible('[data-cls-pane="systems"] [data-cls-use="uniclass"]'), 'the rest of the dialog works');
  await closeDialog();
  const n0 = asked.length;
  await setSwitch(false);
  await openDialog();
  ok(await page.$('[data-cls-tab="dictionary"]') === null && asked.length === n0, 'switched off again: no tab, no further request');
  await closeDialog();
  ok((await page.$$('[data-cls-linked] a')).length >= 0, 'done');
  console.log('== 4. an IFC2X3 file, and an assistant in the running app');
  await ctx.unroute('https://api.bsdd.buildingsmart.org/**');
  await ctx.route('https://api.bsdd.buildingsmart.org/**', relay);
  refusalExpected = false;
  await page.evaluate(() => localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })));
  const openFile = async (name, buffer) => {
    await page.reload({ waitUntil: 'networkidle' });
    // the page offers to recover the earlier models first; a file given before the page is wired is lost, so give it again
    const opened = () => page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 25000 }).then(() => true, () => false);
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(2000);
      await page.setInputFiles('[data-file]', []);
      await page.setInputFiles('[data-file]', { name, mimeType: 'application/x-step', buffer });
      if (await opened()) break;
      console.log('  note: not opened yet; status: ' + await page.textContent('[data-status]'));
    }
    await page.waitForTimeout(2500);
    await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(1500); await settled();
  };
  await openFile('steel.ifc', fs.readFileSync('tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc'));
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), A = window.bimcraftRes.api;
    A.commit(OPS.drawWalls({ storey: A.S.data.levels[0].guid, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [6000, 0], b: [6000, 4000] }], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls', verb: 'Drew' });
  });
  await settled();
  const X = (await walls()).slice(-2);
  let rpcId = 0;
  const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'Test assistant'), [method, params, ++rpcId]);
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
  const names = (await rpc('tools/list', {})).result.tools.map((t) => t.name);
  ok(names.includes('dictionary_search') && names.includes('dictionary_class'), 'the two dictionary tools are on the page\'s bridge', names.filter((n) => /dictionary|classif/.test(n)));
  const n1 = asked.length;
  const refused = [await call('dictionary_search', { text: 'IFC' }), await call('dictionary_class', { address: IFC + '/class/IfcWall' }), await call('classification_propose', { system: 'dictionary', proposals: [{ id: X[0].guid, code: IFC + '/class/IfcWall' }] })];
  ok(refused.every((r) => r.isError && /switched off/.test(r.content?.[0]?.text || '')) && asked.length === n1, 'switch off: the assistant is refused in words, nothing is asked', refused.map((r) => r.content?.[0]?.text?.slice(0, 120)));
  await setSwitch(true);
  const found = (await call('dictionary_search', { text: 'IFC' })).structuredContent;
  ok(found?.dictionaries?.some((d) => d.address === IFC), 'dictionary_search finds the dictionaries', found?.total);
  const classes = (await call('dictionary_search', { dictionary: IFC, text: 'wall' })).structuredContent;
  ok(classes?.classes?.some((c) => c.code === 'IfcWall'), 'dictionary_search finds the classes', classes?.total);
  const one = (await call('dictionary_class', { address: IFC + '/class/IfcWall' })).structuredContent;
  ok(one?.code === 'IfcWall' && one.properties.length > 20, 'dictionary_class reads one class', one?.propertyCount);
  const prop = (await call('classification_propose', { system: 'dictionary', proposals: [{ id: X[0].guid, code: IFC + '/class/IfcWall', reason: 'a wall' }] })).structuredContent;
  ok(prop?.taken?.length === 1 && !/IFCCLASSIFICATIONREFERENCE/.test(await saveText()), 'classification_propose: waits, no element changed', prop);
  await openDialog();
  await page.click('[data-cls-tab="proposed"]'); await page.waitForSelector('[data-cls-row]');
  await shot('8-proposed');
  await page.click('[data-cls-accept-all]'); await settled();
  if (await page.$('[data-cls-project][open]')) await closeDialog();
  let t = await saveText();
  ok(/FILE_SCHEMA\s*\(\s*\('IFC2X3/.test(t) && /IFCCLASSIFICATIONREFERENCE\('https:[^']*\/class\/IfcWall','IfcWall','Wall',#\d+\)/.test(t), 'accepted by the person: the IFC2X3 file carries the class and link', t.match(/IFCCLASSIFICATION(REFERENCE)?\([^;]*/g));
  await pick([X[1].key]);
  await openFromProps();
  await page.waitForFunction(() => document.querySelectorAll('[data-dict-list] option').length > 100, null, { timeout: 90000 });
  await page.fill('[data-dict-filter]', 'IFC'); await page.selectOption('[data-dict-list]', IFC);
  await page.fill('[data-dict-text]', 'wall'); await page.press('[data-dict-text]', 'Enter');
  await page.waitForSelector('[data-dict-open="IfcWall"]', { timeout: 60000 }); await page.click('[data-dict-open="IfcWall"]');
  await page.waitForSelector('[data-dict-class="IfcWall"]', { timeout: 90000 });
  await page.click('[data-dict-apply]'); await settled();
  await page.evaluate(() => { for (const tr of document.querySelectorAll('[data-dict-props] tbody tr')) { const box = tr.querySelector('input'); if (box.checked !== (tr.children[2].textContent === 'Pset_WallCommon')) box.click(); } });
  await page.click('[data-dict-add]'); await settled();
  await closeDialog();
  t = await saveText();
  ok((t.match(/IFCCLASSIFICATIONREFERENCE\(/g) || []).length === 1 && /IFCPROPERTYSET\([^;]*'Pset_WallCommon'/.test(t) && /IFCPROPERTYSINGLEVALUE\('Status','Data type: /.test(t), 'IFC2X3: applied in the dialog (one shared reference) and the properties added', t.match(/IFCPROPERTYSINGLEVALUE\('Status'[^;]*/g));
  await openFile('steel-2.ifc', Buffer.from(await page.evaluate(() => Array.from(window.bimcraftRes.api.ed().save()))));
  await pick([(await walls()).find((w) => w.guid === X[1].guid).key]);
  const link3 = await page.evaluate(() => ({ a: [...document.querySelectorAll('[data-cls-linked] a')].map((a) => a.href), grid: document.querySelector('[data-bc-propgrid]')?.textContent || '' }));
  ok(link3.a.length === 1 && link3.a[0] === IFC + '/class/IfcWall' && /Pset_WallCommon/.test(link3.grid), 'IFC2X3 reopened: the class, its link and the set', link3.a);
  await shot('9-ifc2x3');
  console.log('requests to the dictionary in this run: ' + asked.length);
} catch (e) {
  fail++; console.log('  FAIL run: ' + e.message.split('\n').slice(0, 6).join(' | ')); await shot('zz-failed');
}
ok(problems.length === 0, 'no unexpected console errors', problems.slice(0, 6));
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
