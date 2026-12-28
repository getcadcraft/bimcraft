#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-3dm-out.mjs — Save a copy as .3dm (MW.1340): written, then read back by cc-3dm (and the reference, when here). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { open, ok, done, B, section, ROOT } from '../tools/bimcraft-test/copyas-common.mjs';

const { bim3dm } = await import(B + 'bim-3dm-out.js');
const { meshesOf, collectModel } = await import(B + 'bim-export-data.js');
const { read3dm, toScene } = await import(path.join(ROOT, 'lib/3dm/index.js'));
const PY = '/var/www/CADCRAFT/oracles/3dm-venv/bin/python';
for (const file of ['bimcraft-house.ifc', 'bimcraft-office-5-storey.ifc']) {
  section(file);
  const { entry } = await open(file);
  const { bytes, report } = await bim3dm([entry]);
  const m = read3dm(bytes), meshes = await meshesOf(entry), data = collectModel(entry);
  ok(m.objects.length === meshes.size && report.objects === meshes.size && !m.unreadable, `objects ${m.objects.length} = elements and spaces with a shape`);
  ok(m.units.name === 'mm', 'millimeters');
  const paths = m.layers.map((l) => l.path);
  ok(paths.some((p) => /::IfcWall/.test(p)) && data.storeys.filter((s) => meshes.size).some((s) => paths.includes(s.name)), 'layers storey > class: ' + paths.slice(0, 3).join(', '));
  ok(m.layers.some((l) => l.color.slice(0, 3).some((c) => c)), 'class layers have colors');
  let good = 0;
  for (const cls of ['IfcWall', 'IfcDoor', 'IfcWindow']) {
    const want = [...data.elements.values()].find((c) => c.cls.startsWith(cls) && meshes.has(c.id));
    const o = m.objects.find((x) => x.userText.some((t) => t.key === 'GlobalId' && t.value === want.guid));
    const u = Object.fromEntries(o.userText.map((t) => [t.key, t.value]));
    const set = want.sets.find((s) => s.props.length);
    if (o.attrs.name === (want.name || o.attrs.name) && u.Class === want.cls && u.Storey && (!set || set.name + '.' + set.props[0].name in u)) good++;
  }
  ok(good === 3, 'a wall, a door and a window carry GlobalId, class, type, storey and Set.Name values');
  const box = (pts) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; } return [...lo, ...hi]; };
  const scene = toScene(m), a = box(scene.items.map((i) => i.positions)), b = box([...meshes.values()].map((x) => x.positions.map((v) => v * 1000)));
  ok(a.every((v, i) => Math.abs(v - b[i]) < 0.5), 'bounding box = the model’s (mm): ' + a.map(Math.round).join(' '));
  const one = data.elements.values().next().value;
  const some = await bim3dm([entry], { picked: new Set([entry.model.keyBase + [...meshes.keys()][0]]) });
  ok(some.report.objects === 1, 'the selection only');
  void one;
  if (fs.existsSync(PY)) {
    const f = path.join(os.tmpdir(), 'cc-bim3dm-' + process.pid + '.3dm'); fs.writeFileSync(f, bytes);
    const code = 'import sys,json,rhino3dm as r\nf=r.File3dm.Read(sys.argv[1])\nprint(json.dumps([len(f.Objects), all(o.Geometry.IsValid for o in f.Objects), sum(1 for o in f.Objects if dict(o.Attributes.GetUserStrings()).get("GlobalId")), len(f.Layers)]))';
    const [count, valid, texts, layers] = JSON.parse(execFileSync(PY, ['-I', '-c', code, f]).toString()); fs.unlinkSync(f);
    ok(count === report.objects && valid && texts === count && layers === m.layers.length, `the reference library: ${count} valid meshes with user strings, ${layers} layers`);
  }
}
done();
