#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** IFC2X3 as XML out and back in (ifcxml2x3-write.js, ifcxml2x3-read.js):  node tools/bimcraft-test/ifcxml2x3-test.mjs
 *  Every instance of each model keeps its number, class and every attribute value. With IFC2X3_XSD=<file> (and ex.xsd beside it,
 *  imported by that name) and xmllint on the PATH, the written XML is also checked against the published schema. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const { stepToIfcxml2x3 } = await import(DEV + '/ifcxml2x3-write.js');
const { ifcxml2x3ToStep, isIfcxml2x3 } = await import(DEV + '/ifcxml2x3-read.js');
const { packIfc } = await import(DEV + '/ifc-pack.js');
const { scanStep, parseParams } = await import(DEV + '/ifc/step.js');

const enc = new TextEncoder(), dec = new TextDecoder();
let done = 0;
const test = async (name, fn) => { try { await fn(); done++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n' + String(e.stack).slice(0, 2000)); process.exitCode = 1; } };

// "-0." and "0." are the same number; BimCraft writes every real without the sign of a zero (formatReal)
const zero = (v) => (v === 0 ? 0 : Array.isArray(v) ? v.map(zero) : v && typeof v === 'object' && v.value !== undefined ? { ...v, value: zero(v.value) } : v);
function compare(a, b) {
  const x = scanStep(a), y = scanStep(b);
  assert.equal(y.count, x.count, 'entity count');
  const at = new Map();
  for (let i = 0; i < y.count; i++) at.set(y.ids[i], i);
  let values = 0;
  for (let i = 0; i < x.count; i++) {
    const j = at.get(x.ids[i]);
    assert.notEqual(j, undefined, '#' + x.ids[i] + ' missing');
    const up = x.names[x.types[i]];
    assert.equal(y.names[y.types[j]], up, '#' + x.ids[i]);
    const p = parseParams(a, x.starts[i], x.ends[i]), q = parseParams(b, y.starts[j], y.ends[j]);
    assert.deepStrictEqual(zero(q), zero(p), '#' + x.ids[i] + ' ' + up);
    values += p.length;
  }
  return values;
}

const MODELS = ['tools/civilcraft-test/fixtures/ifc/demo-2x3.ifc', 'tools/bimcraft-test/_mw346-files/Ifc2x3_Duplex_Architecture.ifc', 'tools/bimcraft-test/_mw346-files/Duplex_MEP_20110907.ifc'];
for (const rel of MODELS) {
  await test(path.basename(rel) + ': STEP > XML > STEP, every instance and value the same', async () => {
    const src = new Uint8Array(fs.readFileSync(path.join(ROOT, rel)));
    const t0 = Date.now();
    const w = stepToIfcxml2x3(src, { name: 'm' });
    assert.deepEqual(w.issues, []);
    const text = dec.decode(w.data);
    assert.ok(isIfcxml2x3(text));
    const r = ifcxml2x3ToStep(text, { name: 'm' });
    assert.deepEqual(r.issues, []);
    assert.equal(r.entities, w.entities);
    const values = compare(src, enc.encode(r.text));
    console.log('     ' + w.entities + ' entities, ' + values + ' attribute values, ' + w.data.length + ' bytes of XML, ' + (Date.now() - t0) + ' ms');
    if (process.env.IFC2X3_XSD) {
      const dir = path.join(ROOT, 'tmp');
      const f = path.join(dir, 'mw1464-' + path.basename(rel, '.ifc') + '.ifcxml');
      fs.writeFileSync(f, w.data);
      try { execFileSync('xmllint', ['--noout', '--nonet', '--schema', process.env.IFC2X3_XSD, f], { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 1 << 26 }); console.log('     valid against the schema'); }
      finally { fs.rmSync(f, { force: true }); }
    }
  });
}

const HARD = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');
FILE_NAME('h.ifc','2026-01-01T00:00:00',('A & B'),('<Org>'),'p','o','');
FILE_SCHEMA(('IFC2X3'));
ENDSEC;
DATA;
#1=IFCCARTESIANPOINT((0.,1.E-7,-2.5));
#3=IFCPERSON($,'O''Brien <x> & "y" ]]>',$,('two words','x','  '),$,$,$,$);
#4=IFCPROPERTYSINGLEVALUE('  padded  ','   ',IFCTEXT('line one\\X\\0D\\X\\0Aline\\X\\09 \\X2\\00E9\\X0\\ \\X4\\0001F600\\X0\\ \\\\ two '),$);
#5=IFCPROPERTYLISTVALUE('list','',(IFCLABEL('a b'),IFCREAL(2.5),IFCBOOLEAN(.F.),IFCLOGICAL(.U.),IFCINTEGER(7),IFCCOMPOUNDPLANEANGLEMEASURE((1,2,3)),IFCCOMPLEXNUMBER((1.,-2.))),$);
#6=IFCSITE('0000000000000000000001',$,'s',$,$,$,$,$,.ELEMENT.,(42,21,31,181945),(-71,-3,-24,-263305),0.,$,$);
#7=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#8=IFCDIRECTION((0.,0.,1.));
#9=IFCPROPERTYSINGLEVALUE('empty',$,IFCLABEL(''),#7);
#10=IFCPROPERTYSET('0000000000000000000002',$,'p',$,(#4,#5,#9));
#11=IFCORIENTEDEDGE(*,*,#12,.T.);
#12=IFCEDGE(#13,#13);
#13=IFCVERTEXPOINT(#1);
ENDSEC;
END-ISO-10303-21;
`;

await test('text, blanks, empty values, typed lists, derived attributes: the same after the round trip', async () => {
  const src = enc.encode(HARD);
  const w = stepToIfcxml2x3(src, { name: 'h' });
  assert.deepEqual(w.issues, []);
  const r = ifcxml2x3ToStep(dec.decode(w.data), { name: 'h' });
  assert.deepEqual(r.issues, []);
  compare(src, enc.encode(r.text));
});

await test('another writer\'s shape: prefixes, instances nested in their attribute, href, pos, nil', async () => {
  const xml = `<?xml version="1.0"?><!-- c --><ex:iso_10303_28 xmlns:ex="urn:iso.org:standard:10303:part(28):version(2):xmlschema:common" xmlns:ifc="http://www.iai-tech.org/ifcXML/IFC2x3/FINAL" version="2.0">
<ifc:uos id="uos_1"><ifc:IfcLocalPlacement id="a"><ifc:RelativePlacement><ifc:IfcAxis2Placement3D id="b"><ifc:Location><ifc:IfcCartesianPoint id="c"><ifc:Coordinates ex:cType="list"><ifc:IfcLengthMeasure pos="1">2</ifc:IfcLengthMeasure><ifc:IfcLengthMeasure pos="0">1</ifc:IfcLengthMeasure></ifc:Coordinates></ifc:IfcCartesianPoint></ifc:Location></ifc:IfcAxis2Placement3D></ifc:RelativePlacement><ifc:PlacementRelTo xsi:nil="true" xmlns:xsi="x"/></ifc:IfcLocalPlacement>
<ifc:IfcLocalPlacement id="d"><ifc:PlacementRelTo><ifc:IfcLocalPlacement href="#a"/></ifc:PlacementRelTo><ifc:RelativePlacement><ifc:IfcAxis2Placement3D ref="b"/></ifc:RelativePlacement></ifc:IfcLocalPlacement></ifc:uos></ex:iso_10303_28>`;
  const r = ifcxml2x3ToStep(xml);
  assert.deepEqual(r.issues, []);
  assert.equal(r.entities, 4);
  assert.match(r.text, /#1=IFCLOCALPLACEMENT\(\$,#2\);\n#2=IFCAXIS2PLACEMENT3D\(#3,\$,\$\);\n#3=IFCCARTESIANPOINT\(\(1\.,2\.\)\);\n#4=IFCLOCALPLACEMENT\(#1,#2\);/);
});

await test('refused: a DOCTYPE, a broken file, another root', async () => {
  assert.throws(() => ifcxml2x3ToStep('<!DOCTYPE x [<!ENTITY a "b">]><iso_10303_28/>'), { code: 'ifcxml.err.xml' });
  assert.throws(() => ifcxml2x3ToStep('<iso_10303_28><uos><IfcDirection id="i1">'), { code: 'ifcxml.err.xml' });
  assert.throws(() => ifcxml2x3ToStep('<ifcXML/>'), { code: 'ifcxml.err.root' });
  assert.throws(() => ifcxml2x3ToStep('<iso_10303_28><uos/></iso_10303_28>'), { code: 'ifcxml.err.empty' });
});

await test('Save a copy as .ifcxml: an IFC2X3 model gets the 2x3 form, an IFC4 model still the IFC4 form', async () => {
  const two = await packIfc('ifcxml', enc.encode(HARD), 'h');
  assert.equal(two.name, 'h.ifcxml');
  assert.match(dec.decode(two.data).slice(0, 400), /<ex:iso_10303_28 [\s\S]*IFC2x3\/FINAL/);
  const four = await packIfc('ifcxml', new Uint8Array(fs.readFileSync(DEV + '/samples/sample-house.ifc')), 's');
  assert.match(dec.decode(four.data).slice(0, 200), /<ifcXML xmlns="http:\/\/www\.buildingsmart-tech\.org\/ifcXML\/IFC4\/Add2"/);
});

console.log(done + ' passed');
