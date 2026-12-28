#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** walk-lights-test.mjs (MW.1767): view-lamps.js without a browser: nearest fittings within the budget, the per-visit map over the model, switches, the look command.
 *    node tools/bimcraft-test/walk-lights-test.mjs */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = await import(path.join(REPO, 'public_html/assets/apps/bimcraft/dev/view-lamps.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const lamp = (i, x, extra = {}) => ({ key: i, guid: 'g' + i, p: [x, 2.7, 0], kind: 'point', lumens: 800, color: '#ffe7c4', angle: 60, dir: [0, -1, 0], on: true, ...extra });

const lamps = Array.from({ length: 60 }, (_, i) => lamp(i, i));
const visit = new Map();
const lit = (mode, mood) => (l) => M.litOf(l, visit, mode, mood);
let got = M.chooseLamps(lamps, [20.2, 1.6, 0], M.LAMP_BUDGET, lit('night', 'night'));
ok(got.length === M.LAMP_BUDGET && M.LAMP_BUDGET === 8, 'budget of 8');
ok(got[0].key === 20 && got.every((l) => Math.abs(l.key - 20) <= 4), 'the nearest, nearest first');
ok(M.chooseLamps(lamps, [0, 0, 0], 8, lit('night', 'day')).length === 0, 'on at night: nothing by day');
ok(M.chooseLamps(lamps, [0, 0, 0], 8, lit('always', 'day')).length === 8, 'always on by day');
ok(M.chooseLamps(lamps, [0, 0, 0], 8, lit('off', 'night')).length === 0, 'off gives none');
ok(!M.litOf(lamp(1, 0, { on: false }), visit, 'always', 'day'), "a fitting the model has off stays off");

// the visit map over the model's values
const sw = { guid: 'sw', name: 'S1', controls: ['g1', 'g2', 'gone'] };
let r = M.useSwitch(visit, sw, lamps, lit('night', 'night'));
ok(r.kind === 'switch' && r.on === false && r.count === 2, 'a switch turns its two lit fittings off');
ok(visit.get('g1') === false && visit.get('g2') === false && !visit.has('gone'), 'only fittings that exist are kept');
ok(lamps[1].on === true, "the model's On is untouched");
ok(!M.chooseLamps(lamps, [1, 0, 0], 60, lit('night', 'night')).some((l) => l.key === 1 || l.key === 2), 'switched off: no light');
r = M.useSwitch(visit, sw, lamps, lit('night', 'night'));
ok(r.on === true, 'and on again');
ok(M.useSwitch(new Map(), { controls: [] }, lamps, () => true).kind === 'nolinks', 'a switch with no links says so');
ok(M.useSwitch(new Map(), { controls: ['elsewhere'] }, lamps, () => true).kind === 'nolinks', 'links to nothing shown: the same');
const v2 = new Map();
ok(M.useSwitch(v2, sw, lamps, (l) => M.litOf(l, v2, 'night', 'day')).on === true, 'by day a switch turns its fittings on');
r = M.useFitting(v2, 'g5', lamps, (l) => M.litOf(l, v2, 'night', 'night'));
ok(r.on === false && v2.get('g5') === false, 'a fitting clicked toggles itself');
ok(M.useFitting(v2, 'nothing', lamps, () => true) === null, 'not a fitting');

ok(M.reachOf(800) > 4.5 && M.reachOf(800) < 6 && M.reachOf(100000) === 12 && M.reachOf(10) === 3, 'reach by strength, short');
ok(M.crowdOf(lamps[0], [lamps[0]]) === 1 && M.crowdOf(lamps[0], lamps) < 0.7, 'fittings close together share the exposure');
ok(M.fogRange('thick', true, 0, 10).far < M.fogRange('light', true, 0, 10).far, 'thick is nearer than light');
ok(M.fogRange('thick', false, 50, 10).near >= 40, 'from outside the building does not vanish');

// the look command
const viewer = {
  safe: false, mood: 'day', fogMode: 'off', lampMode: 'night', flashOn: false, walk: null, visit: new Map(), changed: 0,
  lampList: () => lamps.slice(0, 4), setMood(m) { this.mood = m; }, setFog(f) { this.fogMode = f; }, setFlashlight(on) { this.flashOn = on; }, lampsChanged() { this.changed++; },
};
let s = M.lookCommand(viewer, { time: 'night', fog: 'thick', fittings: [{ guid: 'g0', on: false }, { globalId: 'g1', on: 'on' }], flashlight: 'on' });
ok(s.time === 'night' && s.fog === 'thick' && s.flashlight === 'on' && viewer.changed === 1, 'all four are set and reported');
ok(s.fittings.total === 4 && s.fittings.on === 3 && s.fittings.setByHand.length === 2, 'fittings reported');
ok(M.lookCommand(viewer, { fittings: 'all off' }).fittings.on === 0, 'all off');
ok(M.lookCommand(viewer, { fittings: 'all on', time: 'day' }).fittings.on === 4, 'all on by day too');
ok(M.lookCommand(viewer, { fittings: 'model' }).fittings.setByHand.length === 0, 'model: the visit map is emptied');
ok(M.lookCommand(viewer).fog === 'thick', 'no settings only reports');
for (const bad of [{ fog: 'smoke' }, { time: 'noon' }, { fittings: 'some' }, { fittings: [{ guid: 'zz', on: true }] }, { flash: true }, { time: 'day', fittings: [{ guid: 'g0' }] }]) {
  const before = viewer.mood + viewer.fogMode + viewer.visit.size;
  let threw = false;
  try { M.lookCommand(viewer, bad); } catch (e) { threw = true; }
  ok(threw && before === viewer.mood + viewer.fogMode + viewer.visit.size, 'refused, nothing changed: ' + JSON.stringify(bad));
}
s = M.lookCommand({ ...viewer, safe: true, visit: new Map() }, { fog: 'light', time: 'night' });
ok(s.safeGraphics === true && s.fog === 'thick', 'safe graphics: nothing changes');

console.log(`walk-lights-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
