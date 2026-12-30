/* SPDX-License-Identifier: Apache-2.0 */
// MW.1684: Walk game characters and the shared state, on a stepped clock.  node tools/bimcraft-test/walk-npc-test.mjs
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev');
const N = await import(pathToFileURL(path.join(app, 'walk-npc.js')));
const G = await import(pathToFileURL(path.join(app, 'walk-game.js')));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// three rooms in a row, 100 mm walls, a door between neighbours; a table in the middle one
const rooms = [{ id: 0, name: 'A', poly: rect(0, 0, 4000, 4000) }, { id: 1, name: 'B', poly: rect(4100, 0, 8100, 4000), obstacles: [rect(5500, 1500, 6800, 2500)] }, { id: 2, name: 'C', poly: rect(8200, 0, 12200, 4000) }];
const doors = [{ id: 'd0', x: 4050, y: 2000, w: 900, rooms: [0, 1] }, { id: 'd1', x: 8150, y: 2000, w: 900, rooms: [1, 2] }];
const world = N.makeWorld({ rooms, doors });
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const run = (c, secs, ctx = {}) => { let t = 0; const seen = []; while (t < secs) { t += 0.1; N.stepChar(c, (c.clock = (c.clock || 0) + 0.1), 0.1, world, { rnd, ...ctx }); seen.push(c.at.slice()); } return seen; };

ok(world.roomAt([2000, 2000]) === 0 && world.roomAt([4050, 2000]) === null && world.roomNear([4050, 2000]) !== null, 'roomAt and a doorway');
ok([...Array(40)].every(() => { const p = world.freePoint(1, rnd); return p && world.roomAt(p) === 1 && !(p[0] > 5300 && p[0] < 7000 && p[1] > 1300 && p[1] < 2700); }), 'free points are in the room and clear of the table');
const w = world.way([1000, 2000], [11000, 2000]);
ok(w.ok && w.length > 10000 && w.path.some((p) => d(p, [4050, 2000]) < 200) && w.path.some((p) => d(p, [8150, 2000]) < 200), 'the way goes through both doors');
let c = N.makeChar({ id: 'n1', at: [1000, 2000], speed: 1000, behavior: 'goto', settings: { point: [11000, 2000] } });
let seen = run(c, 3);
ok(d([1000, 2000], c.at) > 2500 && d([1000, 2000], c.at) < 3100 && c.moving, 'goto walks at its speed (' + d([1000, 2000], c.at).toFixed(0) + ')');
seen = seen.concat(run(c, 12));
ok(c.arrived && d(c.at, [11000, 2000]) <= 80 && !c.moving, 'goto arrives');
ok(seen.every((p) => !(p[0] > 5550 && p[0] < 6750 && p[1] > 1550 && p[1] < 2450)), 'it goes round the table');
ok(seen.every((p) => world.roomAt(p) !== null || d(p, [4050, 2000]) < 300 || d(p, [8150, 2000]) < 300), 'it only leaves a room through a door');
c = N.makeChar({ id: 'n2', at: [1000, 1000], speed: 1500, behavior: 'round', settings: { points: [[3000, 1000], [3000, 3000], [1000, 3000], [1000, 1000]] } });
seen = run(c, 12);
ok([[3000, 1000], [3000, 3000], [1000, 3000], [1000, 1000]].every((p) => seen.some((q) => d(p, q) < 100)) && c.leg >= 4, 'round repeats its points');
c = N.makeChar({ id: 'n3', at: [1000, 1000], speed: 1000 });
run(c, 2); ok(d(c.at, [1000, 1000]) === 0, 'stand stands');
N.behave(c, 'wander'); run(c, 20); ok(d(c.at, [1000, 1000]) > 500, 'wander moves');
c = N.makeChar({ id: 'n4', at: [1000, 2000], speed: 1200, behavior: 'chase' });
const me = { id: 'me', at: [11000, 1000] };
run(c, 15, { walkers: [me] });
ok(d(c.at, me.at) < 800, 'chase reaches the walker through two doors (' + d(c.at, me.at).toFixed(0) + ')');
c = N.makeChar({ id: 'n5', at: [2500, 2000], speed: 1200, behavior: 'flee' });
run(c, 8, { walkers: [{ id: 'me', at: [1800, 2000] }] });
ok(d(c.at, [1800, 2000]) > 3000, 'flee gets away (' + d(c.at, [1800, 2000]).toFixed(0) + ')');
c = N.makeChar({ id: 'n6', at: [500, 500], speed: 1000, behavior: 'goto', settings: { point: [3500, 500] } });
run(c, 6, { people: [[2000, 500]] });
ok(c.at[0] < 2000 - 400 && c.at[0] > 1000 && !c.moving, 'stops before a person (' + c.at[0].toFixed(0) + ')');
let ways = 0; const counting = { ...world, way: (...a) => { ways++; return world.way(...a); } };
c = N.makeChar({ id: 'n7', at: [1000, 2000], speed: 500, behavior: 'chase' });
for (let i = 1; i <= 50; i++) N.stepChar(c, i / 10, 0.1, counting, { walkers: [{ id: 'me', at: [11000, 1000 + i * 40] }] });
ok(ways <= 3, 'a way is kept until the target moves more than 1 m (' + ways + ' ways)');
ways = 0;
for (let i = 1; i <= 50; i++) N.stepChar(c, 10 + i / 10, 0.1, counting, { walkers: [{ id: 'me', at: [11000, i % 2 ? 500 : 3500] }] });
ok(ways <= 11 && ways >= 8, 'at most two ways a second (' + ways + ' in 5 s)');
ok(world.way([1000, 1000], [2000, 1000]).ok && N.makeWorld({ rooms: [] }).way([0, 0], [1, 1]).ok === false, 'no rooms, no way');

// ---- the shared state: 8 characters, 40 things, under 2 KB --------------------------------------------------------------
const def = { id: 'big', name: 'Big', setup(g) {
  for (let i = 0; i < 40; i++) g.things.put({ shape: 'key', color: '#ff0000', label: i < 4 ? 'Key ' + i : '', at: g.places.freePoint() });
  for (let i = 0; i < 8; i++) g.characters.add({ name: 'Character' + i, behavior: 'wander' });
  g.clock.down(180); g.say('x'.repeat(80));
} };
const host = new G.HostGame(def, { world, rnd });
const walkers = [1, 2, 3, 4].map((i) => ({ id: i, name: 'Player number ' + i, at: [1000, 1000 + i * 300] }));
host.start(walkers);
let max = 0;
for (let i = 0; i < 300; i++) { host.step(0.1, walkers, []); max = Math.max(max, Buffer.byteLength(JSON.stringify(host.share()))); }
ok(max <= G.STATE_MAX, 'the shared state is at most 2048 bytes with 8 characters and 40 things (' + max + ')');
let threw = 0; for (const f of [() => host.api.things.put({ at: [1, 1] }), () => host.api.characters.add({ at: [1, 1] })]) { try { f(); } catch { threw++; } }
ok(threw === 2, 'no 41st thing and no ninth character');

// ---- a mirror draws what the host shares ---------------------------------------------------------------------------------
const M = new G.Mirror();
M.read(JSON.parse(JSON.stringify(host.share())), 100);
let v = M.view(100);
ok(v.chars.length === 8 && v.things.length === 40 && v.board.length === 12 && Math.abs(v.clock.sec - host.clock.sec) < 0.2, 'mirror: characters, things, board, clock');
ok(v.chars.every((x) => d(x.at, host.chars.get(x.id).at) < 200), 'mirror: same places at once');
host.step(0.4, walkers, []); v = M.view(100.4);
ok(v.chars.every((x) => d(x.at, host.chars.get(x.id).at) < 500), 'mirror: within half a metre 0.4 s later without a new share (' + Math.max(...v.chars.map((x) => d(x.at, host.chars.get(x.id).at))).toFixed(0) + ')');
ok(Math.abs(v.clock.sec - host.clock.sec) < 1, 'mirror: one clock within a second');

// ---- who was first, and the host leaving ---------------------------------------------------------------------------------
const two = new G.HostGame({ id: 'two', name: 'Two', setup(g) { g.things.put({ shape: 'key', at: [1000, 1000] }); }, onEvent(e, g) { if (e.type === 'near' && e.thing) { g.things.remove(e.thing.id); g.board.add(e.who.id, 1); } } }, { world, rnd });
const pair = [{ id: 1, name: 'One', at: [1200, 1000] }, { id: 2, name: 'Two', at: [900, 1000] }];
two.start(pair);
const key = [...two.things.keys()][0];
ok(two.claim(2, 'near', key) === true && two.claim(1, 'near', key) === false && two.api.board.get(2) === 1 && two.api.board.get(1) === 0, 'the first claim takes the key, the second does not');
two.things.set(99, { id: 99, shape: 'box', color: '#000000', label: '', at: [11000, 3000] });
ok(two.claim(1, 'near', 99) === false, 'a claim from the other end of the house does not count');
two.finish('left');
const gone = new G.Mirror(); gone.read(two.share(), 0); v = gone.view(50);
ok(v.over && v.over.why === 'left' && v.board.find((r) => r.id === 2).points === 1, 'host leaving: the game is over for the others with the board as it stood');
console.log(`walk-npc: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
