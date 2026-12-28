#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test */
/**
 * browser-roomair-zones3d.mjs — FX.1355: the comfort zones of a room-air run drawn as coloured cells in the 3D model, on a room of the house sample.
 *   tools/gpu-remote/run.sh --session mepb-fx1355 --lab --with fixtures/showcase --timeout 900 -- tools/bimcraft-test/browser-roomair-zones3d.mjs
 */
// lane: browser
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT } from './mw-bim-harness.mjs';

const T = await start('roomair-zones3d', 'fx1355');
const { page, ok, shot } = T;
page.setDefaultTimeout(90000);
try {
  await T.load(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc')), 'house.ifc');
  await page.evaluate(() => window.ccAddons.loader.setEnabled('roomair', true));
  await page.waitForFunction(() => window.ccAddons.list().find((x) => x.id === 'roomair')?.state === 'active', null, { timeout: 240000 });
  await page.click('[data-rtab="addon-roomair-roomair"]');
  await page.waitForSelector('[data-ra-root]', { state: 'attached', timeout: 20000 });
  await page.evaluate(() => window.ccRoomAir.readRooms());
  await page.waitForFunction(() => (window.ccRoomAir.R.rooms || []).length > 0, null, { timeout: 240000 });
  await page.evaluate(() => window.ccRoomAir.useRoom(0));
  const r = await page.evaluate(() => { const x = window.ccRoomAir.R.rooms[0]; return { poly: x.poly, storey: window.ccRoomAir.state.storey }; });
  ok(!!r.storey, 'a room of the house is taken, with its level', r);
  const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]), cx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), cy = Math.round((Math.min(...ys) + Math.max(...ys)) / 2);
  const set = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, 'change'); };
  await set('[data-ra="terminals"]', `supply, ${cx - 500}, ${cy}, 2600, 600, 600, 60, 15, 90\nreturn, ${cx + 500}, ${cy}, 2600, 600, 600, 60`);
  await set('[data-ra="seconds"]', '40');
  await page.click('[data-ra="run"]');
  await page.waitForSelector('[data-ra-result], [data-ra-error]', { timeout: 8 * 60000 });
  ok(!(await page.$('[data-ra-error]')), 'the room-air run ended without an error', await page.$('[data-ra-error]').then((e) => e && e.textContent()));
  // FX.1355: moving air in the 3D model
  await page.click('[data-ra="flow3d"]');
  await page.waitForTimeout(1200);
  ok((await page.getAttribute('[data-ra="flow3d"]', 'aria-pressed')) === 'true' && /\d+ paths/.test(await page.textContent('[data-ra-flow-note]') || ''), 'moving air is shown, with the number of paths', await page.textContent('[data-ra-result]').then((x) => x.slice(0, 100)));
  const c1 = await page.screenshot(); await shot('00a-flow'); await page.waitForTimeout(900); const c2 = await page.screenshot(); await shot('00b-flow-later');
  ok(!c1.equals(c2), 'the dots move between two pictures');
  await page.click('[data-ra="flow3d"]');
  await page.waitForTimeout(500);
  await page.mouse.move(5, 5);
  const view = { x: 280, y: 260, width: 600, height: 340 };   // the 3D view only, clear of its panels
  await page.waitForTimeout(800);
  const c3 = await page.screenshot({ clip: view }); await page.waitForTimeout(900); const c4 = await page.screenshot({ clip: view });
  const left = await page.evaluate(() => [window.ccRoomAir.R.flow]);
  ok((await page.getAttribute('[data-ra="flow3d"]', 'aria-pressed')) === 'false' && c3.equals(c4), 'taken away again, and the view is still', JSON.stringify([await page.getAttribute('[data-ra="flow3d"]', 'aria-pressed'), left, c3.equals(c4)]));
  await set('[data-cf="occupants"]', `seated, ${cx}, ${cy}, 0, 1.2, 0.7, Person`);
  await page.click('[data-cf="assess"]');
  await page.waitForSelector('[data-cf="zones3d"]', { timeout: 15000 });
  await page.click('[data-cf="zones3d"]');
  await page.waitForTimeout(1500);
  ok((await page.getAttribute('[data-cf="zones3d"]', 'aria-pressed')) === 'true' && !(await page.$('[data-cf-error]')), 'the zones are shown (button pressed, no message)');
  await shot('01-zones-3d');
  await page.click('[data-cf="zones3d"]');
  await page.waitForTimeout(500);
  ok((await page.getAttribute('[data-cf="zones3d"]', 'aria-pressed')) === 'false', 'and taken away again');
  await shot('02-zones-off');
} catch (e) { ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 500)); }
await T.finish();
