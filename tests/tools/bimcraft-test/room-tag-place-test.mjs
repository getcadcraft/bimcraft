#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1283: room-tag-place.js (no DOM). */
import { placeTag, arrange, leaderStart, boxAt } from '../../public_html/assets/apps/bimcraft/dev/room-tag-place.js';
import { wallHitsBox } from '../../public_html/assets/apps/bimcraft/dev/tag-like.js';
import { inRings } from '../../public_html/assets/apps/bimcraft/dev/room-tag-place.js';
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else { fail++; console.log('FAIL ' + m, d ?? ''); } };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const inside = (b, rings) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].every(([x, y]) => inRings(x, y, rings));
const size = { w: 1400, h: 850 };

const plain = [rect(0, 0, 4000, 3000)];
let r = placeTag(plain, size, [], [], { label: [2000, 1500] });
ok(r.at[0] === 2000 && r.at[1] === 1500 && !r.leader, 'a clear label point: the tag does not move', r);

const L = [[[0, 0], [6000, 0], [6000, 1800], [1800, 1800], [1800, 6000], [0, 6000]]];
r = placeTag(L, size, [], [], { label: [2600, 2600] });   // a label point outside the L
ok(r && !r.leader && inside(boxAt(r.at, size), L), 'the L room: the box lies inside the L', r);

const table = [2300, 1000, 3700, 2000];
r = placeTag([rect(0, 0, 6000, 3000)], size, [table], [], { label: [3000, 1500] });
ok(r && !r.leader && !over(boxAt(r.at, size), table) && inside(boxAt(r.at, size), [rect(0, 0, 6000, 3000)]), 'a table in the middle: beside it, still in the room', r);
ok(Math.hypot(r.at[0] - 3000, r.at[1] - 1500) < 1600, 'and near the label point', r.at);

const tight = [rect(0, 0, 3700, 3700)], mid = [1100, 1400, 2600, 2300];
r = placeTag(tight, { w: 1700, h: 1300 }, [mid], [], { label: [1850, 1850] });
ok(r && !r.leader && !over(boxAt(r.at, { w: 1700, h: 1300 }), mid), 'a strip barely wider than the tag is found', r);

const hole = [rect(0, 0, 6000, 3000), rect(2500, 1000, 3500, 2000).reverse()];
r = placeTag(hole, size, [], [], { label: [3000, 1500] });
ok(r && !r.leader && inside(boxAt(r.at, size), hole) && !over(boxAt(r.at, size), [2500, 1000, 3500, 2000]), 'a shaft hole is kept clear', r);

const closet = [rect(0, 0, 900, 1200)], corridor = [rect(1000, 0, 6000, 3000)];
const walls = [{ a: [950, -100], b: [950, 3100], t: 100 }, { a: [-100, 1250], b: [950, 1250], t: 100 }];
r = placeTag(closet, size, [], [], { label: [450, 600], walls, rooms: [closet, corridor] });
ok(r && r.leader && r.leader[0] === 450 && r.leader[1] === 600, 'the closet: outside with a leader ending in it', r);
ok(r && !walls.some((w) => wallHitsBox(w, boxAt(r.at, size))) && inside(boxAt(r.at, size), corridor), 'in the neighboring room, across no wall', r);
ok(leaderStart(boxAt(r.at, size), r.leader) !== null && leaderStart([0, 0, 10, 10], [5, 5]) === null, 'the leader starts at the box edge; none when the point is under the box');

const items = [{ id: 'a', rings: plain, label: [2000, 1500], size }, { id: 'b', rings: plain, label: [2000, 1500], size: { w: 1800, h: 850 } }];
const out = arrange(items, { rooms: [plain] });
ok(out.map((o) => o.id).join() === 'a,b', 'results come back in the order given');
ok(out[1].at[0] === 2000 && out[1].at[1] === 1500, 'the largest box is placed first');
ok(!over(boxAt(out[0].at, size), boxAt(out[1].at, items[1].size)), 'two tags never overlap');
ok(JSON.stringify(arrange(items, { rooms: [plain] })) === JSON.stringify(out), 'the same twice over');
r = placeTag([rect(0, 0, 500, 500)], size, [[-20000, -20000, 20000, 20000]], [], { label: [250, 250] });
ok(r === null, 'nowhere at all: null');
ok(arrange([{ id: 'x', rings: plain, label: [2000, 1500], size, current: [2000, 1500] }], { blockers: [[-20000, -20000, 20000, 20000]] })[0].failed, 'and arrange says it failed');

console.log(`room-tag-place: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
