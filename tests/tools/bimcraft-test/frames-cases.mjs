/* SPDX-License-Identifier: Apache-2.0 */
// MW.1377: frames and a film of a building with no window. Run by `node bin/test-agents.mjs --only=bimframes`; small pictures.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export async function framesCases(ok, { ROOT, DIR, createEnv, headlessTools, createDispatcher }) {
  const at = (p) => pathToFileURL(path.join(ROOT, p)).href;
  const CLI = path.join(ROOT, 'tools/cli/cadcraft.mjs');
  const cli = (...a) => spawnSync(process.execPath, [CLI, 'bim', ...a], { encoding: 'utf8', cwd: DIR, timeout: 110000 });
  const file = (...p) => path.join(DIR, ...p);
  const { decodePng } = await import(at('tools/cli/headless/movie-write.mjs'));
  const { IfcSession } = await import(at('tools/cli/headless/ifc.mjs'));
  const { load } = await import(at('tools/cli/headless/apps.mjs'));
  const png = (...p) => decodePng(fs.readFileSync(file(...p)));
  const diff = (a, b) => { let m = 0; for (let i = 0; i < a.rgb.length; i++) m = Math.max(m, Math.abs(a.rgb[i] - b.rgb[i])); return m; };
  const list = (d) => JSON.parse(fs.readFileSync(file(d, 'frames.json'), 'utf8')).frames;
  const names = (d) => fs.readdirSync(file(d)).filter((f) => f.endsWith('.png')).sort();
  const SIZE = ['--width', '160', '--height', '90'];

  let p = cli('--step', 'building_generate', 'floors=2', '-o', 'house.ifc');
  ok(p.status === 0, 'a two-level house to film', p.stderr);
  const before = fs.readFileSync(file('house.ifc'));

  // turntable
  p = cli('house.ifc', '--frames', 'turn', '--turntable', '--seconds', '1', '--fps', '12', ...SIZE, '--json');
  const j = JSON.parse(p.stdout);
  ok(p.status === 0 && j.frames === 12 && j.wrote === 12 && names('turn').length === 12 && names('turn')[0] === 'frame-0001.png' && /about|frame 1 of 12/.test(p.stderr), 'turntable: 12 files', p.stdout + p.stderr);
  ok(diff(png('turn', 'frame-0001.png'), png('turn', 'frame-0007.png')) > 20, 'turntable: frame 1 and frame 7 differ');
  p = cli('house.ifc', '--frames', 'turn13', '--turntable', '--seconds', '1', '--fps', '12', '--from', '1', '--to', '1', ...SIZE);
  ok(p.status === 0 && String(names('turn13')) === 'frame-0013.png' && diff(png('turn13', 'frame-0013.png'), png('turn', 'frame-0001.png')) < 3, 'turntable: a 13th frame of the same turn equals frame 1', p.stderr);

  // a stopped run goes on; kept files are not rewritten
  cli('house.ifc', '--frames', 'resume', '--turntable', '--seconds', '1', '--fps', '8', '--to', '0.25', ...SIZE);
  const old = names('resume');
  const past = new Date(Date.now() - 60000);
  for (const f of old) fs.utimesSync(file('resume', f), past, past);
  const stamp = old.map((f) => fs.statSync(file('resume', f)).mtimeMs);
  p = cli('house.ifc', '--frames', 'resume', '--turntable', '--seconds', '1', '--fps', '8', ...SIZE, '--json');
  let r = JSON.parse(p.stdout);
  ok(old.length === 3 && r.kept === 3 && r.wrote === 5 && String(stamp) === String(old.map((f) => fs.statSync(file('resume', f)).mtimeMs)), 'a stopped run goes on and keeps the first files', p.stdout + p.stderr);
  r = JSON.parse(cli('house.ifc', '--frames', 'resume', '--turntable', '--seconds', '1', '--fps', '8', ...SIZE, '--json').stdout);
  ok(r.kept === 8 && r.wrote === 0, 'a second run writes nothing', r);
  p = cli('house.ifc', '--frames', 'resume', '--turntable', '--seconds', '1', '--fps', '8', '--style', 'white', ...SIZE);
  ok(p.status === 1 && /--overwrite/.test(p.stderr), 'frames of other settings are not replaced without --overwrite', p.stderr);
  r = JSON.parse(cli('house.ifc', '--frames', 'resume', '--turntable', '--seconds', '1', '--fps', '8', '--style', 'white', '--overwrite', ...SIZE, '--json').stdout);
  ok(r.wrote === 8, '--overwrite writes them again', r);
  r = JSON.parse(cli('house.ifc', '--frames', 'every', '--turntable', '--seconds', '1', '--fps', '8', '--every', '3', ...SIZE, '--json').stdout);
  ok(String(names('every')) === 'frame-0001.png,frame-0004.png,frame-0007.png', '--every keeps the numbering', names('every'));

  // camera path: the ends equal stills at the keys
  const k0 = { t: 0, eye: [18, -14, 9], target: [4, 3, 2] }, k1 = { t: 1, eye: [-10, -12, 6], target: [4, 3, 3], fov: 60 };
  fs.writeFileSync(file('two.json'), JSON.stringify([k0, k1]));
  fs.writeFileSync(file('k0.json'), JSON.stringify([k0]));
  fs.writeFileSync(file('k1.json'), JSON.stringify([k1]));
  p = cli('house.ifc', '--frames', 'path', '--path', 'two.json', '--fps', '4', ...SIZE);
  cli('house.ifc', '--frames', 'still0', '--path', 'k0.json', '--fps', '4', ...SIZE);
  cli('house.ifc', '--frames', 'still1', '--path', 'k1.json', '--fps', '4', ...SIZE);
  ok(p.status === 0 && names('path').length === 5 && diff(png('path', 'frame-0001.png'), png('still0', 'frame-0001.png')) === 0 && diff(png('path', 'frame-0005.png'), png('still1', 'frame-0001.png')) === 0, 'camera path: first and last frame equal stills at the two keys', p.stderr);

  // build-up by level and in file order
  p = cli('house.ifc', '--frames', 'up', '--build-up', 'level', '--seconds', '1', '--fps', '6', ...SIZE);
  let l = list('up');
  const rising = l.every((e, i) => !i || e.coveredPixels >= l[i - 1].coveredPixels);
  ok(p.status === 0 && l.length === 6 && rising && l[5].coveredPixels > l[0].coveredPixels && l[0].visibleElements < l[5].visibleElements, 'build-up by level: the covered pixels rise from the lowest level', l.map((e) => [e.visibleElements, e.coveredPixels]));
  const s = await IfcSession.open(new Uint8Array(before), 'house.ifc');
  const storeys = s.storeyIds.map((id) => ({ id, e: Number(s.attrText(id, 'Elevation')) || 0 })).sort((a, b) => a.e - b.e);
  const { meshModel } = await import(at('tools/cli/headless/ifc-mesh.mjs'));
  const meshed = (await meshModel(s)).triangles.filter((t) => !/^IfcSpace$/i.test(t.cls));
  ok(l[0].visibleElements === meshed.filter((t) => t.storey === storeys[0].id || !t.storey).length, 'build-up by level: the first frame shows the lowest level only', [l[0].visibleElements, meshed.length]);

  // a 4D schedule in the file
  p = cli('house.ifc', '--frames', 'nos', '--build-up', 'schedule', ...SIZE);
  ok(p.status === 1 && /no 4D schedule/.test(p.stderr) && !fs.existsSync(file('nos')), 'build-up by schedule: refused in words without a schedule', p.stderr);
  const walls = meshed.filter((t) => /Wall/.test(t.cls)).map((t) => t.id), rest = meshed.filter((t) => !/Wall/.test(t.cls)).map((t) => t.id);
  const task = (n, guid, start, finish, ids) => ['#90' + n + '0=IFCTASKTIME($,$,$,$,$,\'' + start + 'T08:00:00\',\'' + finish + 'T17:00:00\',$,$,$,$,$,$,$,$,$,$,$,$,$);',
    '#90' + n + '1=IFCTASK(\'' + guid + '\',$,\'Task ' + n + '\',$,$,$,$,$,$,.F.,$,#90' + n + '0,.CONSTRUCTION.);',
    '#90' + n + '2=IFCRELASSIGNSTOPROCESS(\'' + guid.slice(0, 21) + 'p\',$,$,$,(' + ids.map((i) => '#' + i).join(',') + '),$,#90' + n + '1,$);'].join('\n');
  const step = before.toString('latin1');
  const added = ['#9000=IFCWORKSCHEDULE(\'2aaaaaaaaaaaaaaaaaaaaa\',$,\'Plan\',$,$,$,\'2026-01-01T00:00:00\',$,$,$,$,\'2026-01-01T00:00:00\',$,.PLANNED.);',
    task(1, '2bbbbbbbbbbbbbbbbbbbbb', '2026-01-05', '2026-01-09', walls), task(2, '2cccccccccccccccccccc0', '2026-03-02', '2026-03-06', rest),
    '#9999=IFCRELASSIGNSTOCONTROL(\'2dddddddddddddddddddd0\',$,$,$,(#9011,#9021),$,#9000);'].join('\n') + '\n';
  const cut = step.lastIndexOf('ENDSEC;');
  fs.writeFileSync(file('plan.ifc'), step.slice(0, cut) + added + step.slice(cut), 'latin1');
  p = cli('plan.ifc', '--frames', 'sched', '--build-up', 'schedule', '--seconds', '1', '--fps', '4', ...SIZE);
  l = p.status === 0 ? list('sched') : [];
  ok(l.length === 4 && l[0].visibleElements === walls.length && l[2].visibleElements === walls.length && l[3].visibleElements === meshed.length, 'build-up by schedule follows the dates', [p.stderr, walls.length, meshed.length, l.map((e) => e.visibleElements)]);

  // saved views and a walk kept in the file
  const V = await load('bimcraft', 'views-bim.js');
  const views = [{ name: 'Front', pos: [4, -20, 4], dir: [0, 1, 0], fov: 45 }, { name: 'Corner', pos: [20, -14, 10], dir: [-0.7, 0.65, -0.3], fov: 45 }];
  const walks = [{ name: 'Round', pts: [{ t: 0, pos: [4, -12, 1.6], dir: [0, 1, 0] }, { t: 1, pos: [4, -6, 1.6], dir: [0, 1, 0] }] }];
  await s.apply('Views', V.writeViewsOp({ views, walks }));
  fs.writeFileSync(file('views.ifc'), await s.save());
  p = cli('views.ifc', '--frames', 'views', '--views', 'all', '--hold', '0.5', '--move', '0.5', '--fps', '4', ...SIZE);
  cli('views.ifc', '--frames', 'corner', '--views', 'Corner', '--hold', '0', ...SIZE);
  ok(p.status === 0 && names('views').length === 7 && diff(png('views', 'frame-0001.png'), png('views', 'frame-0003.png')) === 0 && diff(png('views', 'frame-0007.png'), png('corner', 'frame-0001.png')) === 0, 'saved views: held, moved between, ending on the last', p.stderr + names('views'));
  p = cli('views.ifc', '--frames', 'walk', '--walk', 'Round', '--fps', '4', ...SIZE);
  ok(p.status === 0 && names('walk').length === 5 && diff(png('walk', 'frame-0001.png'), png('walk', 'frame-0005.png')) > 20, 'a saved walk', p.stderr);
  p = cli('views.ifc', '--frames', 'x', '--views', 'Nowhere');
  ok(p.status === 1 && /Front, Corner/.test(p.stderr), 'an unknown view name is refused with the names there are', p.stderr);

  // hidden line: two tones beyond anti-aliasing
  cli('house.ifc', '--frames', 'hid', '--build-up', 'order', '--style', 'hidden', '--from', '1', '--to', '1', '--seconds', '1.2', '--fps', '10', '--width', '320', '--height', '180');
  const h = png('hid', names('hid')[0]).rgb;
  let white = 0, ink = 0, hue = 0, flat = 0;
  for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) {
    const i = (y * 320 + x) * 3, v = h[i];
    if (v === 255) white++; else if (v <= 60) ink++;
    if (Math.abs(h[i] - h[i + 1]) > 6 || Math.abs(h[i] - h[i + 2]) > 8) hue++;
    // a tone of its own would fill areas: a gray pixel with the same gray all around it
    if (v > 60 && v < 250 && x > 0 && y > 0 && x < 319 && y < 179 && [i - 3, i + 3, i - 960, i + 960, i - 963, i + 963, i - 957, i + 957].every((q) => h[q] === v)) flat++;
  }
  ok(white > 0.9 * 320 * 180 && ink > 100 && !hue && !flat, 'hidden line: white faces and dark lines, gray only where a line is smoothed', [white, ink, hue, flat]);

  // films
  p = cli('house.ifc', '--movie', 'f.gif', '--frames', 'mf', '--turntable', '--seconds', '1', '--fps', '8', ...SIZE);
  const gif = fs.readFileSync(file('f.gif'));
  ok(p.status === 0 && gif.toString('ascii', 0, 6) === 'GIF89a' && gif.readUInt16LE(6) === 160 && gif.readUInt16LE(8) === 90 && gif.includes('NETSCAPE') && countGif(gif) === 8, 'GIF: 8 frames of 160 x 90, repeating', [p.stderr, countGif(gif)]);
  p = cli('house.ifc', '--movie', 'f.png', '--turntable', '--seconds', '1', '--fps', '8', '--loop', 'once', ...SIZE);
  const ap = chunks(fs.readFileSync(file('f.png')));
  const actl = ap.find((c) => c.type === 'acTL')?.data;
  const second = ap.filter((c) => c.type === 'fdAT')[0]?.data.subarray(4);
  ok(p.status === 0 && actl?.readUInt32BE(0) === 8 && actl.readUInt32BE(4) === 1 && ap.filter((c) => c.type === 'fcTL').length === 8 && ap.filter((c) => c.type === 'fdAT').length === 7 && zlib.inflateSync(second).length === (160 * 3 + 1) * 90, 'animated PNG: 8 frames, plays once', p.stderr);
  p = cli('house.ifc', '--movie', 'f.avi', '--turntable', '--seconds', '1', '--fps', '8', ...SIZE);
  const avi = fs.readFileSync(file('f.avi'));
  const starts = [];
  for (let i = avi.indexOf('movi') + 4; avi.toString('ascii', i, i + 4) === '00dc'; i += 8 + avi.readUInt32LE(i + 4) + (avi.readUInt32LE(i + 4) & 1)) starts.push(avi.readUInt16BE(i + 8));
  ok(p.status === 0 && avi.toString('ascii', 8, 12) === 'AVI ' && avi.readUInt32LE(48) === 8 && avi.readUInt32LE(64) === 160 && avi.readUInt32LE(68) === 90 && starts.length === 8 && starts.every((x) => x === 0xffd8) && avi.includes('idx1'), 'AVI: 8 Motion JPEG frames of 160 x 90 with an index', [p.stderr, starts.length, avi.readUInt32LE(48), avi.readUInt32LE(64)]);
  p = cli('house.ifc', '--movie', 'f.avi', '--turntable');
  ok(p.status === 1 && /already exists/.test(p.stderr), 'a film that is there is not replaced without --overwrite', p.stderr);
  p = cli('house.ifc', '--movie', 'f.mp4', '--turntable');
  ok(p.status === 2 && /MP4/.test(p.stderr), 'MP4 is refused in words', p.stderr);

  // refusals
  ok(cli('house.ifc', '--frames', 'z').status === 2 && cli('house.ifc', '--turntable', '--png', 'a.png').status === 2 && cli('house.ifc', '--frames', 'z', '--turntable', '--views', 'all').status === 2 && cli('house.ifc', '--frames', 'z', '--turntable', '-o', 'z.ifc').status === 2 && !fs.existsSync(file('z')), 'no motion, a motion without --frames, two motions, -o: usage, nothing written');

  // the tool
  const env = createEnv({ roots: [DIR] }), d = createDispatcher({ allow: ['read', 'export'] });
  for (const t of headlessTools(env)) d.tool(t);
  ok(d.has('ifc_render_frames'), 'ifc_render_frames is a tool of the export group');
  const doc = (await d.get('ifc_open').run({ path: 'house.ifc' }, {})).doc, run = (a) => d.get('ifc_render_frames').run({ doc, width: 160, height: 90, ...a }, {});
  const t1 = await run({ folder: 'tool', movie: 'tool.gif', turntable: true, seconds: 0.5, fps: 8 });
  ok(t1.frames === 4 && t1.wrote === 4 && t1.movie.frames === 4 && names('tool').length === 4 && diff(png('tool', 'frame-0001.png'), png('turn', 'frame-0001.png')) === 0, 'the tool writes the frames the command writes', t1);
  const err = async (a) => { try { await run(a); return ''; } catch (e) { return e.message; } };
  ok(/outside/.test(await err({ folder: '../away', turntable: true })) && !fs.existsSync(file('..', 'away')) && /outside/.test(await err({ movie: '../away.gif', turntable: true })), 'the tool stays inside its folders');
  ok(/600/.test(await err({ folder: 'many', turntable: true, seconds: 100, fps: 24 })), 'the tool stops at 600 frames a call');
  ok(before.equals(fs.readFileSync(file('house.ifc'))), 'the model file is unchanged');
}

function chunks(b) { const out = []; for (let i = 8; i + 12 <= b.length;) { const n = b.readUInt32BE(i); out.push({ type: b.toString('ascii', i + 4, i + 8), data: b.subarray(i + 8, i + 8 + n) }); i += 12 + n; } return out; }
function countGif(b) {   // walk the blocks: each image descriptor is one frame
  let i = 13 + ((b[10] & 0x80) ? 3 * (2 << (b[10] & 7)) : 0), n = 0;
  const skip = () => { while (b[i]) i += b[i] + 1; i++; };
  while (i < b.length && b[i] !== 0x3b) {
    if (b[i] === 0x21) { i += 2; skip(); }
    else if (b[i] === 0x2c) { n++; const f = b[i + 9]; i += 10 + ((f & 0x80) ? 3 * (2 << (f & 7)) : 0) + 1; skip(); }
    else break;
  }
  return n;
}
