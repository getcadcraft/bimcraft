#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
/* i18n-ignore-file — developer test. FX.1354: hvac_zones_write (an assistant edit tool) puts IfcZone groups into the model and the HVAC workflow reads them back ("The
 * model's IFC zones"). The tool is called the way a connected assistant calls (MCP client → live server → relay → the page), as browser-lines-agents-run.mjs does.
 *   tools/gpu-remote/run.sh --session mepb-fx1354 --lab --timeout 600 -- tools/bimcraft-test/browser-hvac-zones-write.mjs */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { start, ROOT } from './mw-bim-harness.mjs';
const T = await start('hvaczw', 'fx1354b');
const { page, ok, shot } = T;
page.setDefaultTimeout(90000);
const H = await import(pathToFileURL(path.join(ROOT, 'public_html/assets/scripts/host.js')).href);
const { createLiveServer } = await import(pathToFileURL(path.join(ROOT, 'tools/mcp/live-server.mjs')).href);
const SDK = path.join(ROOT, 'tools/mcp/test/node_modules/@modelcontextprotocol/sdk/dist/esm');
const { Client } = await import(pathToFileURL(path.join(SDK, 'client/index.js')).href);
const { StreamableHTTPClientTransport } = await import(pathToFileURL(path.join(SDK, 'client/streamableHttp.js')).href);
const WIN = 'bimcraft-hvac1', hub = new Map();
await page.exposeBinding('__ccStudioPost', (_s, json) => { const { type, data, to } = JSON.parse(json); for (const fn of hub.get(type) || []) { try { fn(data, { from: WIN, app: 'bimcraft', to: to || null, type }); } catch (e) { T.problems.push('hub: ' + e.message); } } });
await T.ctx.addInitScript(([win]) => {
  const handlers = new Map();
  window.__ccStudioDeliver = (type, data, env) => { for (const fn of handlers.get(type) || []) { try { fn(data, env); } catch { /* handler */ } } };
  window.cadcraftStudio = Object.freeze({ id: win, app: 'bimcraft', hub() {}, post: (type, data, to) => { window.__ccStudioPost(JSON.stringify({ type, data, to })); return 'm'; }, on: (type, fn) => { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); return () => handlers.get(type).delete(fn); } });
  try { localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); } catch { /* none */ }
}, [WIN]);
const hubCh = { id: 'studio-hub', on(type, fn) { if (!hub.has(type)) hub.set(type, new Set()); hub.get(type).add(fn); return () => hub.get(type).delete(fn); },
  post(type, data) { page.evaluate(([type, data]) => window.__ccStudioDeliver && window.__ccStudioDeliver(type, data, { from: 'studio-hub', app: 'studio', type }), [type, data]).catch(() => {}); return 'm'; } };
const relay = H.createControlRelay({ channel: hubCh, onDisconnect: (sid) => srv.dropSession(sid) });
const srv = createLiveServer({ port: 0, forward: (m, s) => relay.handle(m, s) });
await srv.start();
const client = new Client({ name: 'fx1354-assistant', version: '1.0.0' });
try {
  await client.connect(new StreamableHTTPClientTransport(new URL(srv.url), { requestInit: { headers: { Authorization: 'Bearer ' + srv.token } } }));
  await T.load(fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc')), 'house.ifc');
  await page.click('[data-rtab="daylight"]');
  await page.click('[data-day-run]');
  await page.waitForSelector('[data-energy]');
  await page.evaluate(() => { document.querySelector('[data-energy]').open = true; });
  await page.click('[data-energy-run]');
  await page.waitForSelector('[data-energy-row]');
  const tools = [];
  for (let cursor, i = 0; i < 50; i++) { const l = await client.listTools(cursor ? { cursor } : {}); tools.push(...l.tools.map((t) => t.name)); cursor = l.nextCursor; if (!cursor) break; }
  ok(tools.includes('bim_hvac_zones_write') && tools.includes('bim_hvac_zones'), 'the assistant is offered hvac_zones and hvac_zones_write', { n: tools.length, hvac: tools.filter((x) => /hvac/.test(x)) });
  const before = (await client.callTool({ name: 'hvac_zones', arguments: {} })).structuredContent;
  ok(before.zones.length >= 1, 'zones from the rooms: ' + before.zones.length);
  const r = await client.callTool({ name: 'hvac_zones_write', arguments: {} });
  ok(!r.isError && r.structuredContent.zones === before.zones.length, 'the zones were written as IfcZone: ' + (r.content?.[0]?.text || '').slice(0, 160));
  await page.waitForTimeout(4000);
  const again = await client.callTool({ name: 'hvac_zones_write', arguments: {} });
  ok(!again.isError && again.structuredContent.replaced === before.zones.length, 'writing again replaces the zones written before, not adds to them', again.structuredContent);
  await page.waitForTimeout(4000);
  const read = (await client.callTool({ name: 'hvac_zones', arguments: { by: 'ifczone' } })).structuredContent;
  ok(read.zones.length === before.zones.length && read.totals.heatingW === before.totals.heatingW, 'grouping by the model\'s IFC zones gives the same zones and heat', read.totals);
  await page.click('[data-rtab="daylight"]');
  await page.evaluate(() => { document.querySelector('[data-energy]').open = true; const f = document.querySelector('[data-hvac-flow]'); f.open = true; f.scrollIntoView(); });
  ok((await page.$$eval('[data-hvac="by"] option', (o) => o.map((x) => x.value))).includes('ifczone'), 'the workflow offers the model\'s IFC zones');
  await page.selectOption('[data-hvac="by"]', 'ifczone');
  ok((await page.$$('[data-hvac-zone]')).length === before.zones.length, 'the zone table groups by the IFC zones');
  await shot('01-ifczones');
} catch (e) { T.ok(false, 'script error: ' + (e.stack || e).toString().slice(0, 500)); }
await client.close().catch(() => {}); await srv.close?.();
await T.finish();
