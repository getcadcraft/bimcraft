#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-cityjson-out.mjs — Save a copy as CityJSON (MW.1340): written, then read back by our own CityJSON reader. */
import fs from 'node:fs';
import path from 'node:path';
import { open, ok, done, B, section, ROOT } from '../tools/bimcraft-test/copyas-common.mjs';

const { cityjsonDoc } = await import(B + 'cityjson-write.js');
const { cityjsonParse } = await import(B + 'cityjson-read.js');
const { cityjsonBuildings } = await import(B + 'cityjson-mass.js');

/** Every ring of every geometry, with its semantic type. */
function* surfaces(doc) {
  for (const [id, o] of Object.entries(doc.CityObjects)) for (const g of o.geometry || []) for (const [i, s] of g.boundaries.entries()) yield { id, o, g, i, s };
}
function check(doc, label) {
  const n = doc.vertices.length;
  let inRange = true, lengths = true, closed = false;
  for (const o of Object.values(doc.CityObjects)) for (const g of o.geometry || []) if (g.semantics && g.semantics.values.length !== g.boundaries.length) lengths = false;
  for (const { s } of surfaces(doc)) for (const ring of s) { if (ring.length < 3 || ring.some((i) => !(Number.isInteger(i) && i >= 0 && i < n))) inRange = false; if (ring[0] === ring[ring.length - 1]) closed = true; }
  ok(inRange && doc.vertices.every((v) => v.length === 3 && v.every(Number.isInteger)), label + ': integer vertices, every index inside them');
  ok(lengths && !closed, label + ': semantics.values in step with boundaries; rings not closed by a repeated point');
  ok(doc.type === 'CityJSON' && doc.version === '2.0' && doc.transform.scale.join() === '0.001,0.001,0.001', label + ': version 2.0, millimeter transform');
  for (const [id, o] of Object.entries(doc.CityObjects)) {
    for (const c of o.children || []) if (!doc.CityObjects[c]?.parents?.includes(id)) ok(false, label + ': child ' + c + ' names its parent');
  }
}

for (const file of ['bimcraft-house.ifc', 'bimcraft-office-5-storey.ifc', 'bimcraft-hillside-ranch.ifc']) {
  section(file);
  const { entry } = await open(file);
  const { doc, report } = await cityjsonDoc([entry]);
  const text = JSON.stringify(doc);
  const back = cityjsonParse(text);
  check(back, file);
  ok(!back.metadata?.referenceSystem && report.crs === null, 'no map placement: no referenceSystem');
  const masses = cityjsonBuildings(back).masses.filter((m) => m.type === 'Building');
  const b = Object.values(back.CityObjects).find((o) => o.type === 'Building');
  const m = masses[0];
  ok(masses.length === 1 && b.attributes.measuredHeight === report.height && b.attributes.storeysAboveGround === report.storeys, `one building, ${report.storeys} storeys, ${report.height} m, ${report.footprint.toFixed(3)} m2`);
  ok(m && m.floors === report.storeys && Math.abs(m.footprint - report.footprint) < 1e-3 && Math.abs(Number(m.attrs.measuredHeight) - report.height) < 1e-9, `read back: ${m?.floors} floors, footprint ${m?.footprint?.toFixed(3)} m2`);
  const kinds = new Set(), count = {};
  for (const o of Object.values(back.CityObjects)) { count[o.type] = (count[o.type] || 0) + 1; for (const g of o.geometry || []) for (const s of g.semantics?.surfaces || []) kinds.add(s.type); }
  process.stdout.write('   ' + JSON.stringify(count) + ' ' + [...kinds].join(' ') + '\n');
  ok(['WallSurface', 'GroundSurface', 'Window', 'Door'].every((k) => kinds.has(k)) && count.BuildingPart >= 1, 'walls, ground, windows, doors; storeys as parts');
  ok([...surfaces(back)].some((x) => x.s.length > 1), 'at least one surface has a hole');
}

section('map placement');
{
  const src = fs.readFileSync(path.join(ROOT, 'fixtures/showcase/bimcraft-house.ifc'), 'utf8');
  const ctx = /#(\d+)=\s*IFCGEOMETRICREPRESENTATIONCONTEXT\(/.exec(src)[1];
  let n = 0; for (const m of src.matchAll(/^#(\d+)\s*=/gm)) n = Math.max(n, Number(m[1]));
  const add = `#${n + 1}=IFCPROJECTEDCRS('EPSG:25832',$,'ETRS89',$,'UTM','32N',$);\n#${n + 2}=IFCMAPCONVERSION(#${ctx},#${n + 1},500000000.,5600000000.,100000.,1.,0.,$);\n`;
  const at = src.lastIndexOf('ENDSEC;');
  const { entry } = await open('house-map.ifc', new TextEncoder().encode(src.slice(0, at) + add + src.slice(at)));
  const { doc, report } = await cityjsonDoc([entry]);
  ok(report.crs === 25832 && doc.metadata?.referenceSystem === 'https://www.opengis.net/def/crs/EPSG/0/25832', 'referenceSystem from the map conversion: ' + report.crs);
  ok(doc.transform.translate[0] > 499000 && doc.transform.translate[1] > 5599000 && doc.transform.translate[2] > 90 && Math.max(...doc.vertices.map((v) => Math.abs(v[0]))) < 1e6, 'coordinates on the map, translate near the model');
}
done();
