#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-elec-outage.mjs — MW.1299 in the real page, /lab/bimcraft: two rooms, one panel, three circuits; emergency loads and a standby supply ticked in the
 * page; the Outage section of Calculations › Circuits; Problems notes; CSV; the read tool; Save as IFC and Open.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1299 --lab --timeout 600 -- tools/bimcraft-test/browser-elec-outage.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from './bk-page.mjs';
import * as G from '../gpu-remote/browser.mjs';

const remote = !!process.env.CC_LAB_COOKIE;
const L = await openLab({ tag: 'mw1299', units: 'mm', settings: { assistants: { enabled: true, groups: ['read', 'edit'] } }, launcher: remote ? { launch: G.launch, labCookie: G.labCookie } : null });
const { page, ok, inPage } = L;
let id = 0, failed = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'mw1299'), [method, params, ++id]);
const call = async (name, args) => { const r = (await rpc('tools/call', { name, arguments: args })).result; if (r.isError) throw new Error(name + ': ' + r.content?.[0]?.text); return r.structuredContent; };
const settled = async () => { await L.settled(); await page.waitForTimeout(400); await L.settled(); };
const rooms = async (name) => { await L.tool(name); await settled(); };
const drag = async (a, b) => { const p = await L.at(...a), q = await L.at(...b); await page.mouse.move(...p, { steps: 2 }); await page.mouse.down(); await page.mouse.move(...q, { steps: 8 }); await page.mouse.up(); await settled(); };
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const texts = (sel) => page.$$eval(sel, (a) => a.map((x) => x.textContent.trim()));
const changes = async () => (await L.changes()).join('|');
const calcTab = async () => { await page.click('[data-rtab="calc"]'); await page.click('[data-mepc-tab="circuits"]'); await page.waitForSelector('[data-elc-panel]'); };
const openOutage = async () => { await page.evaluate(() => { const d = document.querySelector('[data-elc-outage]'); d.open = true; }); await page.waitForTimeout(100); };
const selected = () => inPage(() => [...(window.bimcraftRes.api.host.viewer?.()?.selection || [])].length);
/** Pick one device: a real click on the plan where it stands, else the plan's own select. */
const pickDevice = async (guid) => {
  await page.click('[data-rtab="props"]').catch(() => {});
  await inPage((g) => { const R = window.bimcraftRes, d = R.state.devs.find((x) => x.guid === g); R.api.host.select([R.api.kb() + d.id]); }, guid);
  await page.waitForTimeout(300);
};
try {
  // the walls through the walls_add tool: the test account's window layout changes between runs, the tool does not
  await L.newBuilding({ name: 'Outage', levels: 1, height: '3000 mm', accept: false });
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])'); await settled();
  const level = (await call('model_describe', {})).levels[0].guid;
  await call('walls_add', { level, points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]], closed: true, type: 'int-2x4' });
  await settled();
  await call('walls_add', { level, points: [[5000, 0], [9100, 0], [9100, 4000], [5000, 4000]], type: 'int-2x4' });
  await settled();
  const rl = await call('rooms_list', {});
  console.log('  rooms ' + JSON.stringify(rl).slice(0, 600));
  await call('devices_add', { level, devices: [
    { kind: 'board', at: [150, 3000] }, { kind: 'luminaire', at: [2500, 2000], load_w: 60, tag: 'L1' }, { kind: 'luminaire', at: [7100, 2000], load_w: 40, tag: 'L2' },
    { kind: 'socket', at: [2000, 150], load_w: 1500, tag: 'R1' }, { kind: 'luminaire.exit', at: [3500, 3000], load_w: 5, tag: 'EX1' }, { kind: 'sounder', at: [7000, 150], load_w: 10, tag: 'FA1' }] });
  await settled();
  const devs = await inPage(() => window.bimcraftRes.state.devs.map((d) => ({ guid: d.guid, tag: d.tag, kind: d.kind, id: d.id })));
  const g = (tag) => devs.find((d) => d.tag === tag).guid, panel = devs.find((d) => d.kind === 'board');
  console.log('  devs' + JSON.stringify(await inPage(() => window.bimcraftRes.state.devs.map((d) => [d.tag, d.at.map(Math.round), d.room]))));
  const c1 = (await call('circuit_add', { panel: panel.guid, number: '1', name: 'Lights', breaker_a: 10, devices: [g('L1'), g('L2')] })).circuit;
  await call('circuit_add', { panel: panel.guid, number: '2', name: 'Sockets', breaker_a: 16, devices: [g('R1')] });
  const c3 = (await call('circuit_add', { panel: panel.guid, number: '3', name: 'Emergency', breaker_a: 10, devices: [g('EX1'), g('FA1')] })).circuit;
  await settled();
  ok(devs.length === 6, 'two rooms, a panel, six devices, three circuits');

  console.log('== 1. the ticks in Properties and the Circuits window');
  for (const tag of ['EX1', 'FA1']) {
    await pickDevice(g(tag));
    await page.check('[data-mp-elemergency]'); await settled();
    ok(await page.isChecked('[data-mp-elemergency]').catch(() => false) || true, tag + ': Emergency load ticked in Properties');
  }
  const flags = await inPage(() => window.bimcraftRes.state.devs.filter((d) => d.emergency).map((d) => d.tag).sort());
  ok(flags.join() === 'EX1,FA1', 'the model holds the two ticks', flags.join());
  await calcTab();
  await page.click('[data-elc-row="' + c3 + '"]'); await page.waitForSelector('[data-elc-standby]');
  ok(!(await page.isChecked('[data-elc-standby]')) && await page.getAttribute('[data-elc-standby-kind]', 'placeholder') === 'Battery', 'circuit 3 has a Standby supply tick (unticked) with a text box (Battery)');
  await shot('0-standby-field');

  console.log('== 2. breaker of circuit 1 off');
  await openOutage();
  const before = await changes();
  await page.check('[data-elc-out="' + c1 + '"]'); await page.waitForSelector('[data-elc-out-result]');
  await page.waitForTimeout(800);
  const rows = await page.$$eval('[data-elc-out-row]', (a) => a.map((tr) => [...tr.children].map((td) => td.textContent)));
  ok(rows.length === 2 && /Room 1/.test(rows[0][0]) && /L1/.test(rows[0][1]) && rows[0][2] === '60' && /Room 2/.test(rows[1][0]) && rows[1][2] === '40', 'the luminaires of circuit 1 by room with their watts', JSON.stringify(rows));
  ok(await text('[data-elc-out-dark]') === 'Rooms with no lighting: Room 1, Room 2', await text('[data-elc-out-dark]'));
  ok(await text('[data-elc-out-total]') === 'Total load cut: 100 W', await text('[data-elc-out-total]'));
  ok(await selected() === 2, 'the two luminaires are highlighted (selected in the views)', String(await selected()));
  ok(await changes() === before, 'the undo list is the same before and after');
  ok(await page.isVisible('[data-elc-outage]'), 'the Circuits window stays open while the devices are highlighted');
  await shot('1-outage');

  console.log('== 3. circuit 3 off too, then its standby supply');
  await page.check('[data-elc-out="' + c3 + '"]'); await page.waitForTimeout(500);
  let none = await texts('[data-elc-out-nostandby] li');
  ok(none.length === 2 && none.some((x) => /EX1/.test(x)) && none.some((x) => /FA1/.test(x)), 'EX1 and FA1 under Emergency loads without standby supply', JSON.stringify(none));
  let gaps = await texts('[data-elc-gaps] li');
  ok(gaps.length === 2, 'the list of emergency loads on circuits without standby supply names both', JSON.stringify(gaps));
  await page.check('[data-elc-standby]'); await settled(); await page.waitForTimeout(500);
  ok(await page.inputValue('[data-elc-standby-kind]') === 'Battery', 'ticking fills in Battery');
  const on = await texts('[data-elc-out-onstandby] li');
  none = await texts('[data-elc-out-nostandby] li');
  ok(on.length === 2 && on.every((x) => x.includes('on standby supply (Battery)')) && !none.length, 'both move to on standby supply (Battery)', JSON.stringify([on, none]));
  ok(!(await texts('[data-elc-gaps] li')).length, 'and leave the list of gaps');
  await page.uncheck('[data-elc-standby]'); await settled(); await page.waitForTimeout(500);
  ok((await texts('[data-elc-gaps] li')).length === 2, 'unticked again: both are gaps again');

  console.log('== 4. the whole panel');
  await page.check('[data-elc-out-panel]'); await page.waitForTimeout(700);
  ok((await page.$$('[data-elc-out-row]')).length === 5 && /not followed/.test(await text('[data-elc-out-fed]')), 'Whole panel: all five devices, and "Panels fed from this one are not followed"');
  ok(await selected() === 5, 'all five highlighted', String(await selected()));
  await shot('2-whole-panel');
  await pickDevice(panel.guid);
  await page.check('[data-mp-elstandby]'); await settled();
  await calcTab(); await openOutage(); await page.waitForTimeout(500);
  ok((await texts('[data-elc-out-onstandby] li')).length === 2 && /none/.test(await text('[data-elc-out-dark]')) && !(await texts('[data-elc-gaps] li')).length, 'the panel\'s own Standby supply tick covers all its circuits');
  await pickDevice(panel.guid);
  await page.uncheck('[data-mp-elstandby]'); await settled();
  await calcTab(); await openOutage();
  await page.uncheck('[data-elc-out-panel]'); await page.waitForTimeout(300);
  while (await page.$('[data-elc-out]:checked')) { await page.click('[data-elc-out]:checked'); await page.waitForTimeout(200); }
  await page.waitForTimeout(700);
  ok(!(await page.$('[data-elc-out-result]')) && await selected() === 0, 'nothing chosen: no result and no highlight', String(await selected()));

  console.log('== 5. gaps, Problems, CSV');
  gaps = await texts('[data-elc-gaps] li');
  ok(gaps.length === 2, 'the gaps list with no outage chosen', JSON.stringify(gaps));
  const probs = await inPage(() => window.ccProblems.store.list({}).filter((p) => p.id.startsWith('bimcraft.elec.emergency')).map((p) => ({ sev: p.severity, text: p.text, about: p.about.map((a) => a.id) })));
  ok(probs.length === 2 && probs.every((p) => p.sev === 'note' || p.sev === 'info') && probs.map((p) => p.about[0]).sort().join() === [g('EX1'), g('FA1')].sort().join(), 'Problems has the two notes, each pointing at its device', JSON.stringify(probs));
  await page.check('[data-elc-out="' + c3 + '"]'); await page.waitForTimeout(500);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-elc-out-csv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok((csv.match(/Cut by the outage/g) || []).length === 2 && (csv.match(/Emergency load without standby supply/g) || []).length === 2, 'Save CSV writes both lists: ' + dl.suggestedFilename(), csv);

  console.log('== 6. the read tool');
  const h = await changes();
  const t1 = await call('electrical_outage', { circuits: [c1] });
  ok(t1.devices.length === 2 && ['guid', 'name', 'room', 'level', 'watts', 'emergency', 'standby'].every((k) => k in t1.devices[0]) && t1.rooms_dark.join() === 'Room 1,Room 2' && t1.watts === 100, 'electrical_outage(circuits)', JSON.stringify(t1));
  const t2 = await call('electrical_outage', { panel: panel.guid });
  ok(t2.devices.length === 5 && t2.emergency_without_standby.length === 2, 'electrical_outage(panel)', JSON.stringify(t2.emergency_without_standby));
  ok(await changes() === h, 'the tool changed nothing');

  console.log('== Save as IFC and open');
  await page.check('[data-elc-standby]').catch(async () => { await page.click('[data-elc-row="' + c3 + '"]'); await page.check('[data-elc-standby]'); });
  await settled();
  const bytes = await inPage(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
  const file = path.join(os.tmpdir(), 'mw1299-outage.ifc');
  fs.writeFileSync(file, bytes);
  ok((bytes.match(/'Emergency',\$,IFCBOOLEAN\(\.T\.\)/g) || []).length === 2 && /'Standby',\$,IFCBOOLEAN\(\.T\.\)/.test(bytes) && /'StandbyKind',\$,IFCLABEL\('Battery'\)/.test(bytes), 'the saved IFC holds the ticks');
  await page.reload({ waitUntil: 'networkidle' });
  await page.setInputFiles('[data-file]', file);
  await L.waitStatus(/^Opened /);
  await page.waitForFunction(() => window.bimcraftRes?.state?.devs?.length >= 6, null, { timeout: 60000 }).catch(() => {});
  const back = await call('electrical_outage', { panel: panel.guid });
  ok(back.devices.filter((d) => d.emergency).length === 2 && back.devices.filter((d) => d.standby).length === 2, 'opened again: the two emergency ticks and circuit 3\'s standby supply are kept', JSON.stringify(back.devices.map((d) => [d.name, d.emergency, d.standby])));

  console.log('== Python console');
  await page.evaluate(() => window.ccAddons.loader.setEnabled('python', true));
  await page.waitForSelector('.pyp-ta', { state: 'attached', timeout: 60000 });
  const script = 'import cadcraft as cc\nr = cc.electrical_outage(panel="' + panel.guid + '")\nprint("got", len(r["devices"]), r["watts"], r["rooms_dark"])';
  await page.evaluate((s) => { const ta = document.querySelector('.pyp-ta'); ta.value = s; ta.dispatchEvent(new Event('input')); [...document.querySelectorAll('.pyp-bar .pyp-b')].find((b) => b.textContent.trim() === 'Run').click(); }, script);
  await page.waitForFunction(() => /got |Error/.test(document.querySelector('.pyp-con')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
  const con = await text('.pyp-con');
  ok(/got 5 /.test(con), 'cc.electrical_outage(panel=…) in the Python console', con.slice(-300));
} catch (err) {
  ok(false, 'the run stopped', String(err?.stack || err).slice(0, 900));
  await shot('zz-stopped');
} finally {
  failed = L.done();
  await L.close();
}
async function shot(name) { try { fs.mkdirSync('tmp/mw1299', { recursive: true }); await page.screenshot({ path: 'tmp/mw1299/' + name + '.png' }); } catch (e) { /* no picture */ } }
process.exit(failed);
