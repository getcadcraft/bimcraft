/* SPDX-License-Identifier: Apache-2.0 */
// MW.1684: the game calls (api.walk), the two games of the add-on and the 30-line game from the help, on a stepped clock.
//   node tools/bimcraft-test/walk-game-api-test.mjs
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const app = path.join(root, 'public_html/assets/apps/bimcraft/dev');
const load = (f) => import(pathToFileURL(path.join(app, f)));
const N = await load('walk-npc.js'), G = await load('walk-game.js'), A = await load('addons/bimcraft-api-walk.js'), addon = await load('addons/walk-games/main.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const rooms = [{ id: 0, name: 'A', poly: rect(0, 0, 4000, 4000) }, { id: 1, name: 'B', poly: rect(4100, 0, 8100, 4000) }, { id: 2, name: 'C', poly: rect(8200, 0, 12200, 4000) }];
const doors = [{ id: 'd0', x: 4050, y: 2000, w: 900, rooms: [0, 1] }, { id: 'd1', x: 8150, y: 2000, w: 900, rooms: [1, 2] }];
const world = N.makeWorld({ rooms, doors });
let seed = 11;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// ---- api.walk ------------------------------------------------------------------------------------------------------------
const added = [], cleanups = [];
let running = null;
const center = { add: (id, def) => { added.push({ id, def }); return () => added.splice(0); }, on: () => () => {}, api: () => running, walker: () => ({ id: 'me', at: [1, 2] }) };
const walk = A.walkApi({ walkCenter: center }, { id: 'walk-games' }, { log: () => {} }, (fn) => cleanups.push(fn));
let threw = 0;
for (const bad of [null, { id: 'No Good', name: 'x', setup() {} }, { id: 'x', name: '', setup() {} }, { id: 'x', name: 'X' }]) { try { walk.game(bad); } catch { threw++; } }
ok(threw === 4, 'game() refuses a bad declaration');
addon.activate({ walk, t: (k) => k });
await new Promise((r) => setTimeout(r, 20));
ok(added.length === 2 && added[0].def.name === 'Find the keys' && added[1].def.name === 'Tag' && added.every((x) => x.def.howToPlay), 'the add-on declares Find the keys and Tag');
const calls = ['places.rooms', 'places.roomAt', 'places.freePoint', 'places.way', 'things.put', 'things.remove', 'things.light', 'characters.add', 'characters.behave', 'characters.remove', 'board.set', 'board.add', 'clock.down', 'clock.up', 'say', 'end', 'freeze', 'walker', 'on'];
ok(calls.every((n) => typeof n.split('.').reduce((o, k) => o?.[k], walk) === 'function'), 'every call is there');
threw = 0; try { walk.things.put({ at: [0, 0] }); } catch { threw = 1; }
ok(threw === 1 && !walk.running() && walk.walker().at[1] === 2, 'no calls without a running game');
const docs = fs.readFileSync(path.join(app, 'help/addon-api.md'), 'utf8') + fs.readFileSync(path.join(root, 'docs/ADDONS-SPEC.md'), 'utf8');
ok(calls.every((n) => docs.includes('walk.' + n)), 'every call is in addon-api.md / ADDONS-SPEC: missing ' + calls.filter((n) => !docs.includes('walk.' + n)).join(' '));

// ---- places, things, events ----------------------------------------------------------------------------------------------
const events = [];
const probe = new G.HostGame({ id: 'p', name: 'P', setup() {}, onEvent: (e) => events.push(e) }, { world, rnd });
probe.start([{ id: 'me', name: 'Me', at: [1000, 2000] }]);
const g = probe.api;
ok(g.places.rooms().length === 3 && g.places.rooms().every((r) => r.name && world.roomAt(r.point) === r.id) && g.places.way([1000, 2000], [11000, 2000]).length >= 10000, 'places: rooms with names and a free point, the way between two points');
const ring = g.things.put({ shape: 'ring', color: '#00ff00', label: 'Goal here', at: [6000, 2000] });
g.things.light(ring);
probe.step(0.1, [{ id: 'me', name: 'Me', at: [2000, 2000] }]);
probe.step(0.1, [{ id: 'me', name: 'Me', at: [5700, 2000] }]);
const types = events.map((e) => e.type);
ok(types.includes('start') && types.includes('tick') && types.includes('leave') && types.filter((t) => t === 'enter').length >= 2 && events.some((e) => e.type === 'near' && e.thing.id === ring && e.who.id === 'me'), 'events: start, tick, leave, enter, near a thing');
ok(probe.claim('me', 'use', ring) && events.at(-1).type === 'use', 'event: use');
let ticks = 0; probe.listeners.push((e) => { if (e.type === 'tick') ticks++; });
for (let i = 0; i < 60; i++) probe.step(1 / 60, [{ id: 'me', name: 'Me', at: [2000, 2000] }]);
ok(ticks === 10, 'at most 10 ticks a second (' + ticks + ')');
const sh = new G.Mirror(); sh.read(probe.share(), 0);
const t = sh.view(0).things[0];
ok(t.shape === 'ring' && t.lit && t.color === '#00ff00' && t.label.length === 8 && d(t.at, [6000, 2000]) < 100, 'a thing keeps its shape, light, color and label when shared');
g.clock.down(1); probe.step(1.5, [{ id: 'me', name: 'Me', at: [2000, 2000] }]);
ok(probe.over?.why === 'time', 'the clock counting down ends the game');

// ---- the games, played ---------------------------------------------------------------------------------------------------
function play(def, seconds, move) {
  const game = new G.HostGame(def, { world, rnd });
  const me = { id: 'me', name: 'Me', at: [1000, 1000] };
  game.start([me]);
  for (let i = 0; i < seconds * 10 && !game.over; i++) { move?.(me, game); game.step(0.1, [me]); }
  return { game, me };
}
let r = play(added[0].def, 185);
ok(r.game.over && r.game.view().board.filter((x) => x.id !== 'me').reduce((s, x) => s + x.points, 0) >= 5, 'Find the keys: the characters walk the rooms and collect (' + r.game.view().board.map((x) => x.name + ' ' + x.points).join(', ') + ', ' + r.game.over?.why + ')');
ok(r.game.over.win.length >= 1 && r.game.over.win[0][1] > 0, 'Find the keys: the end names the winner');
r = play(added[0].def, 1, (me, gm) => { const k = [...gm.things.values()][0]; if (k) me.at = k.at.slice(); });
ok(r.game.api.board.get('me') >= 1, 'Find the keys: walking onto a key raises my score');
r = play(added[1].def, 40);
ok(r.game.api.board.get('me') <= -2, 'Tag: standing still, I am caught more than once (' + r.game.api.board.get('me') + ')');
let held = 0; play(added[1].def, 30, (me, gm) => { if (gm.api.frozen('me')) held++; });
ok(held >= 45, 'Tag: caught means held five seconds (' + held / 10 + ' s held in 30 s)');
r = play(added[1].def, 2, (me, gm) => { const f = [...gm.chars.values()].find((c) => c.behavior === 'flee'); me.at = f.at.slice(); });
ok(r.game.api.board.get('me') >= 1, 'Tag: touching a character who flees gives a point');

// ---- the 30-line game in the help ------------------------------------------------------------------------------------------
const md = fs.readFileSync(path.join(app, 'help/walk-games.md'), 'utf8');
const code = /```js\n([\s\S]*?export function activate[\s\S]*?)```/.exec(md)?.[1] || '';
ok(code && code.trim().split('\n').length <= 32, 'the example is about 30 lines (' + code.trim().split('\n').length + ')');
const mod = await import('data:text/javascript,' + encodeURIComponent(code));
let third = null;
mod.activate({ walk: { game: (def) => { third = def; } } });
r = play(third, 1);
const flag = [...r.game.things.values()][0];
ok(third.name === 'Reach the flag' && flag?.shape === 'flag' && world.roomAt(flag.at) === 2 && r.game.chars.size === 1, 'Reach the flag: the flag is in the farthest room, one character');
r = play(third, 3, (me, gm) => { const f = [...gm.things.values()][0]; if (f) me.at = f.at.slice(); });
ok(r.game.over?.why === 'done' && r.game.over.result.includes('Me'), 'Reach the flag: first to the flag wins (' + r.game.over?.result + ')');
console.log(`walk-game-api: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
