#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1726: `cadcraft verify` and `cadcraft merge` with content checksums. node tools/cli/test/test-cadcraft-verify.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stampIfc, stampJson } from '../../../lib/checksum/checksum.js';

const CLI = fileURLToPath(new URL('../cadcraft.mjs', import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-'));
const put = (name, data) => { fs.writeFileSync(path.join(dir, name), data); return name; };
const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: dir, encoding: 'utf8', timeout: 90000 });
let n = 0;
const ok = (cond, what, r) => { assert.ok(cond, what + (r ? '\n' + r.stdout + r.stderr : '')); n++; };

const IFC = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCWALL('a',$,'W 12',$,$,$,$,$,$);\nENDSEC;\nEND-ISO-10303-21;\n";
const part = JSON.stringify({ format: 'partcraft', version: 1, name: 'a', features: [] }, null, 1);
put('a.ifc', stampIfc(IFC)); put('a.partcraft.json', stampJson(part));
put('changed.ifc', stampIfc(IFC).replace('W 12', 'W 13')); put('cut.partcraft.json', stampJson(part).slice(0, -20));
put('old.ifc', IFC); put('old.partcraft.json', part); put('text.txt', 'hello'); put('half.ifc', IFC.slice(0, 90));

let r = run('verify', 'a.ifc', 'a.partcraft.json'); ok(r.status === 0 && r.stdout === 'a.ifc\tmatch\na.partcraft.json\tmatch\n', 'all match, exit 0', r);
r = run('verify', 'a.ifc', 'changed.ifc', 'cut.partcraft.json'); ok(r.status === 1 && (r.stdout.match(/\tchanged/g) || []).length === 2, 'changed, exit 1', r);
r = run('verify', 'old.ifc', 'old.partcraft.json'); ok(r.status === 3 && (r.stdout.match(/no checksum/g) || []).length === 2, 'no checksum, exit 3', r);
r = run('verify', 'old.ifc', '--allow-missing'); ok(r.status === 0, '--allow-missing, exit 0', r);
r = run('verify', 'changed.ifc', 'text.txt', 'half.ifc', 'none.ifc'); ok(r.status === 2 && (r.stdout.match(/not readable/g) || []).length === 3, 'not readable, exit 2', r);
r = run('verify', 'a.ifc', 'changed.ifc', '--json'); const j = JSON.parse(r.stdout); ok(j.ok === false && j.files.map((f) => f.state).join() === 'match,changed' && r.status === 1, '--json', r);
r = run('verify'); ok(r.status === 2, 'no file is bad usage', r);

// a zipped IFC answers for the file inside (one stored entry, written by hand)
const data = Buffer.from(stampIfc(IFC)), name = Buffer.from('m.ifc'), crc = zlib.crc32 ? zlib.crc32(data) : 0;
const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(name.length, 28);
const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(cen.length + name.length, 12); end.writeUInt32LE(local.length + name.length + data.length, 16);
put('z.ifczip', Buffer.concat([local, name, data, cen, name, end]));
r = run('verify', 'z.ifczip'); ok(r.status === 0, 'ifczip', r);

// merge drops the sides' checksums and stamps what it writes
put('base.partcraft.json', stampJson(part)); put('ours.partcraft.json', stampJson(part.replace('"a"', '"b"'))); put('theirs.partcraft.json', stampJson(part));
r = run('merge', 'base.partcraft.json', 'ours.partcraft.json', 'theirs.partcraft.json', '-o', 'm.partcraft.json'); ok(r.status === 0, 'merges cleanly', r);
r = run('verify', 'm.partcraft.json'); ok(r.status === 0, 'the merged file verifies', r);
fs.rmSync(dir, { recursive: true, force: true });
console.log('cadcraft verify: ' + n + ' checks passed');
