#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. The loads of a linked model's rooms in the real /lab/bimcraft page: a two-room house is made with BimCraft, its
 * loads noted and saved as IFC; an empty model links it; Heating and cooling and the Room loads schedule list the two rooms with the same figures
 * (solar gain from the open model's place); Show the shell; a typed value is kept in the open model; Include linked rooms, a moved link, Unload; room_loads_get.
 *   tools/gpu-remote/run.sh --session mw1301 --lab --timeout 600 -- tools/bimcraft-test/browser-energy-link.mjs */
import { start, BASE } from './mw-bim-harness.mjs';
import { energyBuilding } from './ops-energy.mjs';
const T = await start('mwbim1301', 'mw1301', { viewport: { width: 1600, height: 1000 } });
const { page, ok, shot } = T;
page.setDefaultTimeout(60000);
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'mw1301'), [method, params, ++id]);
const call = async (name, args = {}) => { const r = (await rpc('tools/call', { name, arguments: args })).result; if (r.isError) throw new Error(name + ': ' + r.content?.[0]?.text); return r.structuredContent; };
const settled = async () => { await T.settled(); await page.waitForTimeout(300); await T.settled(); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const newModel = async (name) => {
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load' });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'load' });
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', name); await page.fill('[data-new-levels]', '1'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftLive?.editor, null, { timeout: 90000 });
  await settled();
};
const openLoads = async () => {
  await page.evaluate(() => document.querySelector('[data-rtab="daylight"]').click());
  await page.waitForSelector('[data-energy]', { state: 'attached' });
  await page.evaluate(() => { const d = document.querySelector('[data-energy]'); if (!d.open) d.querySelector('summary').click(); });
  await page.waitForTimeout(400);
};
const shellDone = async () => { await page.waitForFunction(() => window.bimcraftShell?.info && !window.bimcraftShell.info.working, null, { timeout: 90000 }); await page.waitForTimeout(500); };
const shellNow = () => page.evaluate(() => { const S = window.bimcraftShell || { drawn: [], keys: [], info: null }; const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; for (const d of S.drawn) for (const t of d.tris) for (const p of t) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], p[k]); b.max[k] = Math.max(b.max[k], p[k]); } return { keys: S.keys.slice().sort(), n: S.drawn.length, per: S.info?.per, gaps: S.info?.gaps, rooms: S.info?.rooms, box: b, kinds: S.drawn.map((d) => [d.name, d.kind]) }; });
const overlays = () => page.evaluate(() => [...(window.bimcraftViewerForTests?.overlays?.keys?.() || [])].filter((k) => k.startsWith('eshell-')));
const linkSun = async () => (await call('room_loads_get')).rooms.map((r) => ({ name: r.name, solar: r.cool.solar, heat: r.heat.total, counted: r.solar_gain_counted }));
const turnLink = async (m) => { await page.evaluate(async (m) => { const M = await import('/assets/apps/bimcraft/dev/model-links.js'); window.bimcraftLive.editor.modelChange(M.changeLink('link-1', { mode: 'points', m }), { label: 'turn' }); window.bimcraftLinks.api.modelChanged(); dispatchEvent(new Event('cc-bimcraft-links')); }, m); await page.waitForTimeout(1800); };
const linkRows = () => page.evaluate(() => [...document.querySelectorAll('[data-energy-link-row]')].map((tr) => [...tr.cells].map((c) => c.textContent)));
const rl = () => page.evaluate(() => [...document.querySelectorAll('[data-rl-table] tbody tr[data-msched-row]')].map((tr) => ({ link: tr.dataset.rlLink || '', name: tr.cells[0].textContent, ti: (() => { const b = tr.querySelector('[data-rl-in="ti"]'); return b ? { value: b.value, ph: b.placeholder } : tr.cells[3].textContent; })(), heat: tr.cells[tr.cells.length - 2].textContent, cool: tr.cells[tr.cells.length - 1].textContent })));
const rlTotal = () => page.evaluate(() => [...document.querySelectorAll('[data-rl-table] tfoot td')].map((c) => c.textContent));
try {
  console.log('== the house');
  await newModel('House');
  const level = (await call('model_describe')).levels[0].guid;
  const outer = await call('walls_add', { level, points: [[0, 0], [8000, 0], [8000, 4000], [0, 4000]], closed: true });
  await call('walls_add', { level, points: [[4000, 0], [4000, 4000]], type: 'int-2x4' });
  await settled();
  const south = (await call('walls_list', { level })).walls.find((w) => Math.abs(w.from?.[1] ?? w.a?.[1] ?? 1) < 1 && Math.abs(w.to?.[1] ?? w.b?.[1] ?? 1) < 1);
  if (!south) console.log(JSON.stringify((await call('walls_list', { level })).walls[0]), JSON.stringify(outer).slice(0, 300));
  await call('opening_add', { wall: south.guid, kind: 'window', offset: 1200, width: 1500, height: 1200, sill: 900 });
  await call('opening_add', { wall: south.guid, kind: 'window', offset: 4600, width: 3000, height: 1600, sill: 600 });
  const east = (await call('walls_list', { level })).walls.find((w) => Math.abs((w.from?.[0] ?? w.a?.[0]) - 8000) < 1 && Math.abs((w.to?.[0] ?? w.b?.[0]) - 8000) < 1);
  await call('opening_add', { wall: east.guid, kind: 'window', offset: 1200, width: 1500, height: 1200, sill: 900 });
  await call('floor_add', { level, points: [[0, 0], [8000, 0], [8000, 4000], [0, 4000]] });
  await call('roof_add', { level, style: 'gable-long' });
  await settled();
  const rooms = (await call('rooms_list')).rooms;
  ok(rooms.length === 2, 'two rooms', rooms);
  // a place for the sun, so the house's own cooling has a solar part
  await page.evaluate(() => document.querySelector('[data-rtab="daylight"]').click());
  await page.click('[data-day-run]');
  await page.waitForSelector('[data-day-sky="lat"]', { state: 'attached', timeout: 90000 });
  for (const [k, v] of [['lat', '51.5'], ['lon', '0']]) await page.evaluate(([k, v]) => { const b = document.querySelector('[data-day-sky="' + k + '"]'); b.value = v; b.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  await openLoads();
  await page.click('[data-energy-run]');
  await page.waitForSelector('[data-energy-row]', { timeout: 90000 });
  await page.waitForTimeout(600);
  const own = await call('room_loads_get');
  const ownRows = await page.evaluate(() => [...document.querySelectorAll('[data-energy-row]')].map((tr) => [...tr.cells].map((c) => c.textContent)));
  console.log('   own ' + JSON.stringify(ownRows) + ' solar ' + JSON.stringify(own.rooms.map((r) => r.cool.solar)));
  ok(own.rooms.length === 2 && own.rooms.every((r) => r.heat.total > 0 && !r.link && r.cool.solar > 0), 'its loads worked out, with a solar part in the cooling', own.rooms.map((r) => [r.heat.total, r.cool.solar]));
  console.log('== Show the shell on the open model');
  await openLoads();
  await page.click('[data-shell-on]'); await shellDone();
  const mine = await shellNow();
  console.log('   ' + JSON.stringify([mine.keys, mine.per, mine.rooms, mine.gaps]));
  ok(mine.rooms === 2 && ['wall-outside', 'wall-room', 'window-outside'].every((k) => mine.keys.includes(k)) && ['1', '2'].length === 2 && mine.keys.some((k) => /^(floor|ground)-/.test(k)) && mine.keys.some((k) => /^(roof|ceiling)-/.test(k)), 'own model: walls, floor, ceiling or roof and windows drawn', mine.keys);
  await shot('00-own-shell');
  await page.click('[data-shell-on]'); await page.waitForTimeout(600);
  ok((await shellNow()).n === 0, 'switched off: nothing drawn');
  const houseText = await page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));

  console.log('== an empty model links it');
  await newModel('Services');
  await page.evaluate((text) => {
    window.__writes = 0; window.__linkText = text;
    window.__linkFile = new File([text], 'house.ifc', { lastModified: 1000 });
    window.showOpenFilePicker = async () => [{ kind: 'file', name: 'house.ifc', getFile: async () => window.__linkFile, createWritable: async () => { window.__writes++; throw new Error('written'); } }];
  }, houseText);
  await page.evaluate(() => document.querySelector('[data-link-add]').click());
  await page.waitForFunction(() => window.bimcraftLinks?.state.loaded.size === 1, null, { timeout: 90000 });
  await settled();
  const linkState = () => page.evaluate(async () => { const L = window.bimcraftLinks.api.entries()[0]; const s = new TextDecoder().decode(L.w.api.SaveModel(L.w.mid)).replace(/FILE_NAME[\s\S]*?;/, ''); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return s.length + ':' + h; });
  const before = await linkState();
  await openLoads();
  await page.waitForSelector('[data-energy-link-row]', { timeout: 90000 });
  let lr = await linkRows();
  console.log('   linked ' + JSON.stringify(lr));
  const num = (s) => Number(String(s).replace(/[^\d.-]/g, ''));
  ok(lr.length === 2 && /house/.test(await page.textContent('[data-energy-link] h4')), '1. two linked rooms under the link\'s name', lr);
  const got = await call('room_loads_get');
  const by = new Map(got.rooms.map((r) => [r.guid, r]));
  ok(own.rooms.every((o) => { const l = by.get(o.guid); return l && l.link && l.heat.total === o.heat.total && l.solar_gain_counted && l.cool.solar > 0 && Math.abs(l.cool.solar - o.cool.solar) <= o.cool.solar * 0.01 && Math.abs(l.cool.total - o.cool.total) <= o.cool.total * 0.01; }),
    '1/6. same heat loss, solar part and cooling as in the house (within 1 %); room_loads_get says the sun is counted', got.rooms.map((r) => [r.link, r.heat.total, r.cool.total, r.cool.solar]));
  const big = got.rooms.slice().sort((a, b) => b.cool.solar - a.cool.solar);
  ok(big[0].cool.solar > big[1].cool.solar * 1.5, 'the room with the large south window (and the east one) has the largest solar part', big.map((r) => [r.name, r.cool.solar]));
  ok(lr.every((r, i) => { const o = ownRows.find((x) => x[0] === r[0].replace(/ \(default U-values\)$/, '')); return o && o[1] === r[1] && o[2] === r[2]; }), 'the screen\'s heat loss and year are the house\'s own', [ownRows, lr]);
  ok(await page.locator('[data-energy-link-sun]').count() === 1 && await page.locator('[data-energy-link-nosun]').count() === 0 && /linked models/.test(await page.textContent('[data-energy-total]')), 'says the sun is counted; the total says the linked share', await page.textContent('[data-energy-total]'));
  await shot('01-section');

  console.log('== 2. Room loads');
  await page.click('[data-energy-roomloads]');
  await page.waitForSelector('[data-rl-table] tr[data-rl-link-room]', { timeout: 60000 });
  let rows = await rl(), tot = await rlTotal();
  console.log('   ' + JSON.stringify(rows) + ' ' + JSON.stringify(tot));
  ok(rows.length === 2 && rows.every((r) => r.link === 'house.ifc' && num(r.heat) > 0 && num(r.cool) > 0) && /from linked models/.test(tot[0]) && Math.abs(num(tot.at(-2)) - rows.reduce((s, r) => s + num(r.heat), 0)) <= 1, '2. the linked rows show loads; the total says what is from linked models', [rows, tot]);

  console.log('== 3. type an inside temperature');
  const box = page.locator('[data-rl-table] tr[data-rl-link-room] [data-rl-in="ti"]').first();
  await box.fill('24'); await box.press('Tab'); await page.waitForTimeout(1500);
  const r1 = await rl();
  const openText = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftLive.editor.save()));
  ok(r1[0].ti.value === '24' && num(r1[0].heat) > num(rows[0].heat) && r1[1].heat === rows[1].heat, '3. its own value, the load follows', [r1, await status()]);
  ok(/CadCraft_LinkRoomLoads/.test(await openText()) && await linkState() === before && await page.evaluate(async () => window.__writes === 0 && (await window.__linkFile.text()) === window.__linkText), '3. kept in the open model; the link file is byte-equal and was not written');
  await shot('02-typed');
  const steps = await page.evaluate(() => window.bimcraftLive.editor.changes.length);
  await box.fill(''); await box.press('Tab'); await page.waitForTimeout(1500);
  const r2 = await rl();
  ok(r2[0].ti.value === '' && r2[0].ti.ph === '21' && r2[0].heat === rows[0].heat && await page.evaluate(() => window.bimcraftLive.editor.changes.length) === steps + 1, '3. cleared: back to the project\'s value, one undo step', r2[0]);
  await box.fill('80'); await box.press('Tab'); await page.waitForTimeout(900);
  ok((await rl())[0].heat === rows[0].heat, 'out of range refused', await status());

  console.log('== 4. Include linked rooms off');
  await openLoads();
  await page.click('[data-energy-link-include]'); await page.waitForTimeout(1500);
  const off = await rl(), offTot = await rlTotal();
  ok(off.length === 2 && off.every((r) => r.heat === '-' && r.cool === '-') && num(offTot.at(-2)) === 0 && !/linked/.test(offTot[0]), '4. unticked: dashes and the totals drop', [off, offTot]);
  await page.click('[data-energy-link-include]');
  await page.waitForFunction(() => document.querySelectorAll('[data-energy-link-row]').length === 2);
  await page.waitForTimeout(800);
  ok((await rl())[0].heat === rows[0].heat, 'ticked again: the loads are back');

  console.log('== 5. Show the shell of the link');
  await openLoads();
  await page.click('[data-shell-on]'); await shellDone();
  let sh = await shellNow();
  console.log('   ' + JSON.stringify([sh.keys, sh.per, sh.rooms, sh.gaps]));
  const want = await page.evaluate(async () => {
    const L = await import('/assets/apps/bimcraft/dev/energy-link.js'), S = await import('/assets/apps/bimcraft/dev/link-source.js'), E = await import('/assets/apps/bimcraft/dev/energy-bim.js');
    const out = {};
    for (const r of L.linkLoads(S.loadedLinks())[0].rooms) for (const p of r.rows) if (p.cls !== 'OPENING') out[E.kindOf(p.cls)] = (out[E.kindOf(p.cls)] || 0) + p.area;
    return out;
  });
  const have = {};
  for (const [k, v] of Object.entries(sh.per)) { const kind = k.split('-')[0], fam = kind === 'ground' || kind === 'ceiling' ? 'floor' : kind; have[fam] = (have[fam] || 0) + v.area; }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log('   table ' + JSON.stringify(want) + ' drawn ' + JSON.stringify(have));
  ok(Math.abs(sum(have) - sum(want)) <= sum(want) * 0.01 && ['wall', 'window'].every((k) => Math.abs((have[k] || 0) - want[k]) <= want[k] * 0.01), 'the areas on the card are the table\'s within 1 %', [have, want]);
  ok(sh.rooms === 2 && ['wall-outside', 'wall-room', 'window-outside'].every((k) => sh.keys.includes(k)) && sh.keys.some((k) => /^(floor|ground)-/.test(k)) && sh.keys.some((k) => /^(roof|ceiling)-/.test(k)) && await page.locator('[data-shell-legend] li').count() === sh.keys.length, 'walls, floor, ceiling or roof for the link\'s rooms, one legend line each', sh.keys);
  ok(await page.evaluate(() => new Set([...document.querySelectorAll('[data-shell-swatch]')].map((e) => e.dataset.shellSwatch)).size) >= 4, 'different colors');
  await shot('04-link-shell');
  let card = '';
  for (const p of await page.evaluate(() => window.bimcraftShell.screen().filter((d) => d.kind === 'window'))) {
    await page.mouse.move(p.x, p.y); await page.waitForTimeout(250);
    const c = await page.evaluate(() => document.querySelector('[data-shell-hover]')?.textContent || '');
    if (/window/.test(c) && /facing S;/.test(c)) { card = c; break; }
    card = card || c;
  }
  ok(/window/.test(card) && /facing S;/.test(card) && /\d\s*(m|mm|cm|ft|in)²/.test(card) && /U [\d.]+/.test(card), 'pointing at a south window: room, area, facing S, U-value', card);
  await shot('05-hover');
  const at = await page.evaluate(() => window.bimcraftShell.screen().filter((d) => d.kind === 'window'));
  let picked = null;
  for (const q of at) {
    await page.mouse.move(q.x, q.y); await page.waitForTimeout(150);
    await page.mouse.click(q.x, q.y); await page.waitForTimeout(400); await shellDone();
    picked = await page.evaluate(() => [...document.querySelectorAll('[data-energy-link-row].is-on')].map((tr) => tr.cells[0].textContent));
    if (picked.length) break;
  }
  const after = await shellNow();
  ok(picked?.length === 1 && after.rooms === 1 && picked[0].startsWith(after.kinds[0][0]), 'clicking a surface selects its room row and shows that room only', [picked, after.rooms]);
  await page.locator('[data-energy-link-row].is-on').click(); await shellDone();
  await page.mouse.move(5, 5);
  await page.locator('[data-energy-link-row]').first().click(); await shellDone();
  const one = await shellNow();
  ok(one.rooms === 1 && new Set(one.kinds.map((k) => k[0])).size === 1 && one.n < sh.n, 'a room picked in the table: only its surfaces', [one.rooms, one.n, sh.n]);
  await page.locator('[data-energy-link-row]').first().click(); await shellDone();
  ok((await shellNow()).rooms === 2, 'picked again: all rooms');
  const s0 = await linkSun();
  await turnLink([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5000, 0, 0, 1]); await shellDone();
  const sh5 = await shellNow();
  ok(Math.abs(Math.hypot(...[0, 1, 2].map((k) => sh5.box.min[k] - sh.box.min[k])) - 5) < 0.05 && JSON.stringify((await linkSun()).map((r) => [r.heat, r.solar])) === JSON.stringify(s0.map((r) => [r.heat, r.solar])), 'moved 5 m: the shell follows, the figures stay', [sh.box.min, sh5.box.min]);
  await turnLink([0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); await shellDone();
  const s1 = await linkSun();
  ok(s1.every((r, i) => r.heat === s0[i].heat && Math.abs(r.solar - s0[i].solar) > 20), 'turned a quarter: every room\'s solar part changes with the way its windows face, heat loss unchanged', [s0, s1]);
  await turnLink([-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); await shellDone();
  const s2 = await linkSun();
  ok(s2.every((r, i) => r.heat === s0[i].heat) && s2[0].solar < s0[0].solar * 0.7, 'turned half round: the room whose window faced south now faces north and gets much less sun', [s0, s2]);
  await turnLink([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  console.log('== no place known');
  await page.evaluate(() => { const S = window.bimcraftDaylight.sky; S.inputs.lat = ''; S.inputs.lon = ''; dispatchEvent(new Event('cc-bimcraft-links')); });
  await page.waitForTimeout(1500);
  const np = await linkSun();
  ok(np.every((r) => r.solar === 0 && r.counted === false) && await page.locator('[data-energy-link-nosun]').count() === 1 && /without sun/.test(await page.textContent('[data-energy-link-nosun]')), 'no place: peaks without sun, said', np);
  await page.evaluate(() => { const S = window.bimcraftDaylight.sky; S.inputs.lat = 51.5; S.inputs.lon = 0; dispatchEvent(new Event('cc-bimcraft-links')); });
  await page.waitForTimeout(1200);
  await page.click('[data-shell-on]'); await page.waitForTimeout(800);
  ok((await shellNow()).n === 0 && await page.evaluate(() => !document.querySelector('[data-shell-legend]')), 'switched off: nothing left drawn');

  console.log('== 5b. move and turn the link, then unload it');
  const moved = await page.evaluate(async () => {
    const M = await import('/assets/apps/bimcraft/dev/model-links.js');
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    window.bimcraftLive.editor.modelChange(M.changeLink('link-1', { mode: 'points', m: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 5000, 0, 0, 1] }), { label: 'move' });
    return true;
  });
  await page.waitForTimeout(1500);
  const mv = await call('room_loads_get');
  ok(moved && JSON.stringify(mv.rooms.map((r) => r.heat.total)) === JSON.stringify(got.rooms.map((r) => r.heat.total)), '5. moved 5 m and turned 30 degrees: the same heat loss');
  await openLoads(); await page.click('[data-shell-on]'); await shellDone();
  const b3 = page.locator('[data-rl-table] tr[data-rl-link-room] [data-rl-in="ti"]').first();
  await b3.fill('23'); await b3.press('Tab'); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-link-unload]').click());
  await page.waitForTimeout(2000);
  ok((await linkRows()).length === 0 && (await rl()).every((r) => !r.link), '5. unloaded: its rows go', [await linkRows(), await rl()]);
  ok((await shellNow()).n === 0, '5. unloaded: its shell goes');
  await openLoads();
  ok(await page.locator('[data-energy-link-lost]').count() === 0, 'an unloaded link\'s kept value is not called not found');
  console.log('== the link removed: the kept value is listed and removable');
  await page.evaluate(() => document.querySelector('[data-link-remove]').click());
  await page.waitForTimeout(1500);
  await openLoads();
  ok(await page.locator('[data-energy-link-remove]').count() === 1 && /link-1/.test(await page.textContent('[data-energy-link-lost]')), 'not found, with a Remove button');
  await shot('03-lost');
  await page.click('[data-energy-link-remove]'); await page.waitForTimeout(1500);
  ok(await page.locator('[data-energy-link-lost]').count() === 0 && !/CadCraft_LinkRoomLoads[\s\S]*link-1\|/.test(await openText()), 'removed from the model');
  console.log('== 6. a link whose room has an open side');
  await newModel('Gap');
  await page.evaluate((text) => {
    window.__linkFile = new File([text], 'gap.ifc', { lastModified: 1000 });
    window.showOpenFilePicker = async () => [{ kind: 'file', name: 'gap.ifc', getFile: async () => window.__linkFile }];
  }, energyBuilding().replace(/^.*IFCWALL\([^\n]*'Wall N'.*\n/m, ''));
  await page.evaluate(() => document.querySelector('[data-link-add]').click());
  await page.waitForFunction(() => window.bimcraftLinks?.state.loaded.size === 1, null, { timeout: 90000 });
  await settled(); await openLoads();
  await page.waitForSelector('[data-energy-link-row]', { timeout: 90000 });
  await page.click('[data-shell-on]'); await shellDone();
  const gp = await shellNow();
  ok(gp.gaps === 1 && await page.locator('[data-shell-gaps]').count() === 1, 'the open side is counted on the card', [gp.gaps, gp.keys]);
  await shot('06-gap');
  // New (a new file, not a building added to this one); the unsaved link is let go
  await page.evaluate(() => document.querySelector('[data-new]').click());
  await page.waitForSelector('dialog.bc-new');
  await page.click('dialog.bc-new input[name="bc-new-where"]:not([value="add"])');
  await page.fill('[data-new-name]', 'After'); await page.fill('[data-new-levels]', '1'); await page.click('[data-new-ok]');
  await page.waitForTimeout(800);
  const discard = page.locator('dialog.bc-dialog button[value="discard"]');
  if (await discard.count()) await discard.click();
  await page.waitForTimeout(4000); await settled();
  const left = await shellNow();
  ok(left.n === 0 && left.keys.length === 0 && await page.locator('[data-shell-on]:checked').count() === 0, 'New: nothing left drawn', [left.n, left.keys]);
  await openLoads(); await page.waitForTimeout(1000);
  ok((await linkRows()).length === 0, 'New: no linked rows left', await linkRows());
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 700)); await shot('99-error').catch(() => {}); }
await T.finish();
