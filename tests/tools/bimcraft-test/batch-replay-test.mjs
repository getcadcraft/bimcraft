/* SPDX-License-Identifier: Apache-2.0 */
// MW.1793: the frames of Replay the build.  node tools/bimcraft-test/batch-replay-test.mjs
import { planReplay } from '../../public_html/assets/apps/bimcraft/dev/batch-replay.js';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const r = (guid, step, kind = 'IfcWall', alsoSteps) => ({ guid, step, kind, name: guid, ...(alsoSteps ? { alsoSteps } : {}) });
const drawable = (g) => !g.startsWith('room') && g !== 'gone';

let f = planReplay({ made: [r('w1', 1, 'IfcWall', [3]), r('w2', 2)], changed: [r('d', 3, 'IfcDoor')], removed: [] }, { drawable, total: 3 });
ok(f.map((x) => x.step).join() === '1,2,3' && f[0].show.join() === 'w1' && f[1].show.join() === 'w2', 'one frame per step, in order', JSON.stringify(f));
ok(f[2].show.length === 0 && f[2].changed.join() === 'd' && f[2].relit.join() === 'w1', 'a change and a later touch of a made wall light at their step', JSON.stringify(f[2]));

f = planReplay({ made: [r('room1', 1, 'IfcSpace'), r('w', 3), r('room2', 4, 'IfcSpace')], changed: [], removed: [r('gone', 2)] }, { drawable, total: 4 });
ok(f.length === 1 && f[0].step === 3 && f[0].show.join() === 'w', 'steps with nothing to draw join the next frame, the last ones the one before', JSON.stringify(f));
ok(f[0].removed.join() === 'gone' && JSON.stringify(f[0].kinds) === '[["IfcSpace",2],["IfcWall",1]]', 'their kinds and the removed names are in the caption data', JSON.stringify(f[0]));

f = planReplay({ made: [r('a', null)], changed: [], removed: [] }, { drawable, total: 5 });
ok(f.length === 1 && f[0].step === 5, 'a row with no step goes last');
ok(planReplay({ made: [r('room1', 1)], changed: [], removed: [r('gone', 1)] }, { drawable, total: 1 }).length === 0, 'nothing to draw: no frames');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
