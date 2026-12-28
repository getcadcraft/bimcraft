#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// MW.320: sun-shadows.js — lengths, direction, union, footprint hole, sun down, southern place, lower roof as receiver.
import { sunAtLocal, shadowOf, inShadow } from '../../public_html/assets/apps/bimcraft/dev/sun-shadows.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const near = (a, b, e) => Math.abs(a - b) <= e;
const box = (x, y, w, d, z0, z1) => ({ poly: [[x, y], [x + w, y], [x + w, y + d], [x, y + d]], z0, z1 });
const maxX = (r) => Math.max(...r.pieces.flat().map((p) => p[0])), minX = (r) => Math.min(...r.pieces.flat().map((p) => p[0]));
const maxY = (r) => Math.max(...r.pieces.flat().map((p) => p[1])), minY = (r) => Math.min(...r.pieces.flat().map((p) => p[1]));
const fakeSun = (altDeg, azDeg) => { const a = altDeg * Math.PI / 180, z = azDeg * Math.PI / 180; return { up: true, alt: altDeg, az: azDeg, dir: [Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a)] }; };
// 3 m box 1 x 1 m at 30 deg, sun in the west (az 270): shadow runs east by 3/tan30 = 5.196 m
let r = shadowOf([box(0, 0, 1000, 1000, 0, 3000)], fakeSun(30, 270));
ok(near(maxX(r) - 1000, 3000 / Math.tan(Math.PI / 6), 0.5), 'length east ' + (maxX(r) - 1000));
ok(near(minX(r), 0, 0.5) && near(minY(r), 0, 0.5) && near(maxY(r), 1000, 0.5), 'no spread sideways');
ok(inShadow(r, [3000, 500]) && !inShadow(r, [6500, 500]) && !inShadow(r, [-500, 500]), 'points east in, beyond and west out');
// sun in the south (az 180): shadow runs north
r = shadowOf([box(0, 0, 1000, 1000, 0, 3000)], fakeSun(45, 180));
ok(near(maxY(r), 1000 + 3000, 0.5) && near(minX(r), 0, 0.5), 'south sun, shadow north 3 m at 45');
// union of two boxes: a point in the gap that only the second casts
r = shadowOf([box(0, 0, 1000, 1000, 0, 3000), box(0, 3000, 1000, 1000, 0, 6000)], fakeSun(45, 270));
ok(inShadow(r, [3500, 500]) && !inShadow(r, [5000, 500]) && inShadow(r, [5000, 3500]) && !inShadow(r, [8000, 3500]), 'two boxes');
// footprint taken out
const foot = box(0, 0, 1000, 1000, 0, 3000).poly;
r = shadowOf([box(0, 0, 1000, 1000, 0, 3000)], fakeSun(45, 270), { holes: [foot] });
ok(!inShadow(r, [500, 500]) && inShadow(r, [2000, 500]), 'footprint is not shadow');
// sun down
let s = sunAtLocal({ lat: 47, lon: 8, tz: 2, north: [0, 1] }, '2026-06-21', 23 * 60);
ok(!s.up && s.status && s.status.sunrise > 200 && s.status.sunset > 1200, 'night: status has times');
r = shadowOf([box(0, 0, 1000, 1000, 0, 3000)], s);
ok(r.down && r.pieces.length === 0, 'no shadow when down');
// northern place, 21 June 15:00: shadow lies east, slightly north of east
s = sunAtLocal({ lat: 47, lon: 8, tz: 2, north: [0, 1] }, '2026-06-21', 15 * 60);
ok(s.up && s.az > 215 && s.az < 280 && s.dir[0] < 0, 'afternoon sun is in the west: az ' + s.az);
r = shadowOf([box(0, 0, 10000, 10000, 0, 6000)], s);
ok(maxX(r) > 10000 + 2000 && inShadow(r, [12000, 5000]), 'shadow east of the house');
// turned north: north points to model +X, so a noon sun (south) throws toward model -X
s = sunAtLocal({ lat: 47, lon: 8, tz: 2, north: [1, 0] }, '2026-06-21', 13 * 60 + 40);
ok(s.up && s.dir[0] < -0.2, 'turned north: noon sun toward -X ' + s.dir);
// southern place: noon sun in the north, shadow toward the south
s = sunAtLocal({ lat: -34, lon: 151, tz: 10, north: [0, 1] }, '2026-12-21', 12 * 60 + 15);
ok(s.up && s.dir[1] > 0.1, 'southern: sun north of the house');
r = shadowOf([box(0, 0, 1000, 1000, 0, 3000)], s);
ok(minY(r) < -500, 'southern: shadow toward the south');
// lower flat roof as receiver: a 6 m part beside a 3 m roof (level 3000), clipped to that roof
const roof = [[1000, 0], [9000, 0], [9000, 4000], [1000, 4000]];
r = shadowOf([box(0, 0, 1000, 4000, 0, 6000)], fakeSun(45, 270), { level: 3000, clip: roof });
ok(inShadow(r, [2500, 2000]) && !inShadow(r, [4500, 2000]) && !inShadow(r, [500, 2000]), 'higher part casts 3 m onto the lower roof');
ok(shadowOf([box(0, 0, 1000, 1000, 0, 3000)], fakeSun(45, 270), { level: 3000 }).pieces.length === 0, 'nothing above the receiver casts');
// any solid as triangles, merged by the app's polygon kernel
import { castTriangles, shadowRegions, sunCourse } from '../../public_html/assets/apps/bimcraft/dev/sun-shadows.js';
import { dayFrames, yearFrames, sunFrame, sunFrameText, frameName, sheetGrid, gifSize, GIF_DELAY_MS } from '../../public_html/assets/apps/bimcraft/dev/sun-shadows-study.js';
const M = await (await import('../../public_html/assets/vendor/manifold-3d/current/manifold.js')).default(); M.setup();
/** A closed box as triangles with outward faces. */
function solid(x, y, w, d, z0, z1) {
  const v = [[x, y, z0], [x + w, y, z0], [x + w, y + d, z0], [x, y + d, z0], [x, y, z1], [x + w, y, z1], [x + w, y + d, z1], [x, y + d, z1]];
  const q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  return q.flatMap(([a, b, c, e]) => [...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[e]]);
}
const areaOf = (l) => l.reduce((n, p, i) => n + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;
const total = (loops) => loops.reduce((n, l) => n + areaOf(l), 0);
const wind = (loops, [x, y]) => loops.reduce((n, l) => { for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; const side = (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]); if (a[1] <= y && b[1] > y && side > 0) n++; else if (a[1] > y && b[1] <= y && side < 0) n--; } return n; }, 0) !== 0;
const t3 = solid(0, 0, 1000, 1000, 0, 3000);
let polys = castTriangles(t3, fakeSun(30, 270), 0);
ok(near(Math.max(...polys.flat().map((p) => p[0])) - 1000, 3000 / Math.tan(Math.PI / 6), 0.5), 'triangles: the same length as the prism');
let loops = shadowRegions(M.CrossSection, { tris: t3, sun: fakeSun(45, 270), footprints: [[[0, 0], [1000, 0], [1000, 1000], [0, 1000]]] });
ok(loops.length === 1 && near(total(loops), 3000 * 1000, 2000), 'merged: one outline, the footprint taken out: ' + total(loops));
loops = shadowRegions(M.CrossSection, { tris: [...t3, ...solid(0, 500, 1000, 1000, 0, 3000)], sun: fakeSun(45, 270) });
ok(loops.length === 1 && near(total(loops), 4000 * 1500, 4000), 'two overlapping boxes merge: ' + total(loops));
ok(shadowRegions(M.CrossSection, { tris: solid(0, 0, 4000, 4000, 0, 150), sun: fakeSun(45, 270) }).length === 0, 'a slab on the ground throws nothing');
// a 6 m tower beside a 3 m flat roof: the roof (top 3000) receives 3 m of shadow, the ground shadow keeps off the roof
const house = [...solid(0, 0, 1000, 4000, 0, 6000), ...solid(1000, 0, 8000, 4000, 2800, 3000)];
const flat = [{ z: 3000, tri: [[1000, 0], [9000, 0], [9000, 4000]] }, { z: 3000, tri: [[1000, 0], [9000, 4000], [1000, 4000]] }];
const feet = [[[0, 0], [9000, 0], [9000, 4000], [0, 4000]]];
loops = shadowRegions(M.CrossSection, { tris: house, flat, sun: fakeSun(45, 270), footprints: feet, viewTop: 4200 });
ok(wind(loops, [2500, 2000]) && !wind(loops, [4500, 2000]) && !wind(loops, [500, 2000]), 'the higher part casts 3 m onto the lower roof');
loops = shadowRegions(M.CrossSection, { tris: house, flat, sun: fakeSun(45, 270), footprints: feet, viewTop: 1200 });
ok(!wind(loops, [2500, 2000]), 'a roof above the view cut is not drawn on');
ok(sunCourse({ lat: -34, lon: 151, tz: 10, north: [0, 1] }, '2026-06-21').every((x) => x.dir[1] > 0), 'southern place: the arc is to the north');
const north = sunCourse({ lat: 47, lon: 8, tz: 1, north: [0, 1] }, '2026-06-21');
ok(north[0].dir[0] > 0 && north.at(-1).dir[0] < 0, 'the arc rises in the east and sets in the west');
ok(dayFrames('2026-06-21', 540, 1020, 120).length === 5 && dayFrames('2026-06-21', 480, 1080, 120).length === 6 && dayFrames('2026-06-21', 600, 500, 60).length === 0, 'frames through a day');
ok(yearFrames(2026, 720).length === 12 && yearFrames(2026, 720)[1].date === '2026-02-21', 'frames through the year');
const f = sunFrame(sunFrameText({ date: '2026-06-21', minutes: 540 }, { x0: -1, y0: 0, x1: 9, y1: 8 }));
ok(f.minutes === 540 && f.box.x1 === 9 && sunFrame('nonsense') === null && sunFrame('2026-06-21|2000') === null, 'a sheet view keeps its time');
ok(frameName(0, { date: '2026-06-21', minutes: 480 }) === 'shadow-01-2026-06-21-0800.png', 'picture names');
const g = sheetGrid(5, 396, 253);
ok(g.cols === 3 && g.rows === 2, 'five frames: three by two ' + JSON.stringify(g));
// MW.760: shadows on upright faces (elevations and sections). A 4 m wall (south face y = 0, 3 m high), a 600 mm slab out from it at 2.0 to 2.2 m.
const { faceShadows } = await import('../../public_html/assets/apps/bimcraft/dev/sun-shadows-faces.js');
{
  const wall = solid(0, 0, 4000, 200, 0, 3000), slab = solid(500, -600, 2000, 600, 2000, 2200), tris = Float64Array.from([...wall, ...slab]);
  const inLoops = (loops, [x, y]) => loops.reduce((n, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c ? !n : n; }, false) === true;
  const lowest = (loops, x) => { let y = 0; while (y < 2000 && !inLoops(loops, [x, y + 0.5])) y++; return y; };   // the shadow's lower edge under the slab, to 1 mm
  for (const [alt, az] of [[45, 180], [30, 180], [50, 215], [35, 140]]) {
    const r = faceShadows(M.CrossSection, { receivers: tris, casters: tris, sun: fakeSun(alt, az), dir: [0, 1] });
    const want = 600 * Math.tan(alt * Math.PI / 180) / Math.cos((az - 180) * Math.PI / 180), side = 600 * Math.tan((az - 180) * Math.PI / 180);
    const x = 1500 - side / 2, got = 2000 - lowest(r.loops, x);
    ok(near(got, want, 10), 'slab shadow depth at ' + alt + '/' + az + ': ' + got + ' want ' + want.toFixed(1));
    ok(!inLoops(r.loops, [x, 2100]) && !inLoops(r.loops, [x, 2500]) && !inLoops(r.loops, [3900, 500]), 'slab front, wall above and wall far off are lit at ' + alt + '/' + az);
  }
  const north = faceShadows(M.CrossSection, { receivers: tris, casters: tris, sun: fakeSun(45, 180), dir: [0, -1] });
  const area = north.loops.reduce((n, l) => n + areaOf(l), 0);
  ok(near(area, 4000 * 3000, 4000), 'the face turned away is toned whole: ' + Math.round(area));
  // a section looking north, cut at y = 100 through the wall: the cut fill stays clear; a wall 2 m behind the cut is shaded by it
  const two = Float64Array.from([...wall, ...solid(0, 2000, 4000, 200, 0, 5000)]);
  const sec = faceShadows(M.CrossSection, { receivers: two, casters: two, sun: fakeSun(45, 180), dir: [0, 1], near: 100, cuts: [[[0, 0], [4000, 0], [4000, 3000], [0, 3000]]] });
  ok(!inLoops(sec.loops, [2000, 1500]), 'no shadow on the cut fill');
  ok(inLoops(sec.loops, [2000, 3300]) === false && inLoops(sec.loops, [2000, 4900]) === false, 'the far wall above the near wall shadow is lit');
  const tall = Float64Array.from([...solid(0, 0, 4000, 200, 0, 6000), ...solid(0, 2000, 4000, 200, 0, 8000)]);
  const s2 = faceShadows(M.CrossSection, { receivers: tall, casters: tall, sun: fakeSun(45, 180), dir: [0, 1], near: 100, cuts: [[[0, 0], [4000, 0], [4000, 3000], [0, 3000]]] });
  ok(inLoops(s2.loops, [2000, 4000]) && !inLoops(s2.loops, [2000, 1500]) && !inLoops(s2.loops, [2000, 7000]), 'the far wall takes the near wall\'s shadow up to 6000 - 1800 = 4200');
  ok(faceShadows(M.CrossSection, { receivers: tris, casters: tris, sun: { up: false }, dir: [0, 1] }).loops.length === 0, 'night: nothing on the faces');
}

// MW.1085: the GIF output
import { gifBytes, gifPalette } from '../../public_html/assets/apps/bimcraft/dev/gif-write.js';
import fsGif from 'node:fs';
{
  const D = 'public_html/assets/apps/', root = new URL('../../', import.meta.url).pathname;
  ok(fsGif.readFileSync(root + D + 'bimcraft/dev/gif-write.js').equals(fsGif.readFileSync(root + D + 'partcraft/dev/gif-write.js')), 'gif-write.js is the same file in BimCraft and PartCraft');
  ok(GIF_DELAY_MS === 500, 'two frames a second');
  let g = gifSize(1800, 1200); ok(g.w === 900 && g.h === 600, 'gifSize 1800 x 1200 -> 900 x 600');
  g = gifSize(1801, 1203); ok(g.w === 900 && g.h === 601 && Number.isInteger(g.h), 'gifSize rounds to whole numbers: ' + g.w + ' x ' + g.h);
  g = gifSize(400, 300); ok(g.w === 400 && g.h === 300, 'never larger than the source');
  g = gifSize(1000, 4000, 500); ok(g.w === 500 && g.h === 2000, 'a different maximum width');
  const w = 8, h = 6, frames = [0, 1, 2].map((k) => { const a = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) a.set([k * 100, 255 - k * 100, 40, 255], i * 4); return a; });
  const bytes = gifBytes(frames, { w, h, delayMs: GIF_DELAY_MS, loop: 0 });
  ok(String.fromCharCode(...bytes.subarray(0, 6)) === 'GIF89a', 'header GIF89a');
  ok(bytes[6] === w && bytes[8] === h, 'logical size read back');
  const delays = [];
  for (let i = 0; i < bytes.length - 8; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4) delays.push(bytes[i + 4] | bytes[i + 5] << 8);
  ok(delays.length === 3 && delays.every((d) => d === 50), 'three frames of 50 hundredths: ' + delays.join(','));
  const ns = [...bytes].findIndex((b, i) => b === 0x21 && bytes[i + 1] === 0xff);
  ok(bytes[ns + 15] === 1 && bytes[ns + 16] === 0 && bytes[ns + 17] === 0, 'loop count 0 (for ever)');
  ok(gifPalette(frames).length === 3, 'a three color palette');
}
// MW.1411: named suns — the list check, the time of each view, the stored text there and back, removal
import * as ST from '../../public_html/assets/apps/bimcraft/dev/sun-shadows-state.js';
{
  const good = { id: 'sun-1', name: 'Summer noon', date: '2026-06-21', minutes: 720 };
  const clean = ST.cleanSuns([good, { ...good, id: 'sun-2' }, { ...good, id: 'sun-3', name: '   ' }, { ...good, id: 'sun-4', name: 'x'.repeat(41) }, { ...good, id: 'sun-5', name: 'Bad date', date: '2026-02-31' }, { ...good, id: 'sun-6', name: 'Bad time', minutes: 1440 }, { ...good, id: 'other', name: 'Bad id' }, null]);
  ok(clean.length === 1 && clean[0].name === 'Summer noon', 'only the sound sun stays (a name twice, empty, 41 letters, no such day, 24:00, a bad id go): ' + JSON.stringify(clean));
  ok(ST.cleanSuns(Array.from({ length: 30 }, (_, i) => ({ ...good, id: 'sun-' + (i + 1), name: 'n' + i }))).length === ST.MAX_SUNS && ST.MAX_SUNS === 24, 'at most 24');
  ok(ST.cleanSuns('nonsense').length === 0 && ST.sunNameError('x'.repeat(40), []) === null, 'not a list is empty; 40 letters fit');
  // a file without '_suns' reads as before
  const store = { CadCraft_ViewSun: { 'plan:a': '1|40', _when: '2026-03-20|600' } };
  const w = { api: { GetTypeCodeFromName: () => 1, GetLineIDsWithType: () => ({ size: () => 1, get: () => 7 }) }, mid: 0, readPset: (id, name) => store[name] || null, upsertPset: (id, name, rows) => { store[name] = { ...(store[name] || {}), ...Object.fromEntries(rows.map(([k, , v]) => [k, v])) }; } };
  let seen = {};
  ok(ST.loadSunStored(w, seen) === true && ST.sunList().length === 0 && ST.sunTime('plan:a').minutes === 600 && ST.sunView('plan:a').on, 'an older file: every view on the project sun');
  const a = ST.addSun('Summer noon', { date: '2026-06-21', minutes: 720 }).sun, b = ST.addSun('Winter 3 pm', { date: '2026-12-21', minutes: 900 }).sun;
  ok(a.id === 'sun-1' && b.id === 'sun-2' && ST.addSun('summer NOON').error === 'taken' && ST.addSun('').error === 'empty', 'add, and names are unique');
  ST.setSunView('plan:a', { sun: a.id }); ST.setSunView('plan:b', { on: true, sun: b.id });
  ok(ST.sunTime('plan:a').date === '2026-06-21' && ST.sunTime('plan:b').date === '2026-12-21' && ST.sunTime().date === '2026-03-20' && ST.sunTime('plan:none').minutes === 600, 'each view its own time; no view: the project sun');
  ST.setSunTime({ minutes: 840 }, 'plan:b');
  ok(ST.sunTime('plan:b').minutes === 840 && ST.sunTime('plan:a').minutes === 720 && ST.sunTime().minutes === 600, 'a change under a named sun changes that sun only');
  const text = ST.sunStoredText(['plan:a', 'plan:b']);
  ok(text['plan:a'] === '1|40|sun-1' && text['plan:b'] === '1|40|sun-2' && JSON.parse(text._suns).length === 2 && text._when === '2026-03-20|600', 'stored text: ' + JSON.stringify(text));
  store.CadCraft_ViewSun = { ...text };
  seen = {};
  ST.loadSunStored(w, seen);
  ok(ST.sunList().map((x) => x.name + ' ' + x.minutes).join() === 'Summer noon 720,Winter 3 pm 840' && ST.sunTime('plan:b').minutes === 840 && ST.sunView('plan:a').sun === 'sun-1', 'stored text there and back');
  ok(ST.changeSun(b.id, { name: 'Summer noon' }).error === 'taken' && ST.changeSun(b.id, { date: 'x' }).error === 'date' && ST.changeSun('sun-9', {}).error === 'gone', 'change refuses');
  ok(ST.placedSunTime('sun-2').minutes === 840 && ST.placedSunTime('project').minutes === 600 && ST.placedSunTime('sun-9') === null, 'what a placed view keeps');
  const reset = ST.removeSun(a.id);
  ok(reset.join() === 'plan:a' && !ST.sunView('plan:a').sun && ST.sunTime('plan:a').minutes === 600 && ST.sunView('plan:b').sun === b.id, 'removal resets the views that used it, and only them');
  // the placed views on the sheets follow
  const { placedSunTime } = ST;
  ok(placedSunTime(a.id) === null, 'gone');
  // undo: a text the file no longer has goes back to nothing
  delete store.CadCraft_ViewSun._suns;
  ST.loadSunStored(w, seen);
  ok(ST.sunList().length === 0, 'the list undone away is gone from the session');
  // another file: nothing of the last one stays
  store.CadCraft_ViewSun = { _when: '2026-06-21|900' };
  ST.loadSunStored(w, {});
  ok(ST.sunList().length === 0 && !ST.sunView('plan:b').sun && ST.sunTime('plan:b').minutes === 900, 'another file');
}
console.log(`sun-shadows: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
