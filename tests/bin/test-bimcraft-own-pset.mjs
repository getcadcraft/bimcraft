#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * FX.1315: the records kept on the project (accepted problems, IDS, calc sheets, design options) and the massing marks are
 * found through the engine's reverse index, not by going through every relation of the file. readOwnPset gives what
 * ModelWriter's readPset gives, before and after an edit, and with an engine that has no such index.
 *
 *   node tests/bin/test-bimcraft-own-pset.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const WebIFC = await load('app/ifc/api.js');
const { ModelWriter } = await load('app/model-write.js');
const { readOwnPset, ids } = await load('app/ifc-util.js');

let bad = 0, good = 0;
const ok = (cond, label) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label); };

const IFC = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [DesignTransferView]'),'2;1');
FILE_NAME('own.ifc','2026-01-01T00:00:00',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0000000000000000000001',$,'P',$,$,$,$,$,$);
#2=IFCBUILDINGELEMENTPROXY('0000000000000000000002',$,'A',$,$,$,$,$,$);
#3=IFCBUILDINGELEMENTPROXY('0000000000000000000003',$,'B',$,$,$,$,$,$);
ENDSEC;
END-ISO-10303-21;
`;

const api = new WebIFC.IfcAPI();
await api.Init();
const mid = api.OpenModel(new TextEncoder().encode(IFC), {});
const writer = () => new ModelWriter(WebIFC, api, mid);
const [project] = ids(api, mid, 'IFCPROJECT');
const [a, b] = ids(api, mid, 'IFCBUILDINGELEMENTPROXY');
const same = (id, name) => JSON.stringify(readOwnPset(api, mid, id, name)) === JSON.stringify(writer().readPset(id, name));

ok(readOwnPset(api, mid, project, 'Records') === null && same(project, 'Records'), 'a set that is not there is null');
writer().run((w) => { w.upsertPset(project, 'Records', [['Text', 'IFCTEXT', '[1,2]'], ['Count', 'IFCINTEGER', 2]]); w.upsertPset(a, 'Mark', [['On', 'IFCBOOLEAN', true]]); return { id: project }; });
ok(readOwnPset(api, mid, project, 'Records')?.Text === '[1,2]' && same(project, 'Records'), 'a set written after the first look is found, the same as readPset');
ok(same(a, 'Mark') && readOwnPset(api, mid, b, 'Mark') === null && same(a, 'Records'), 'only the element\'s own sets');
writer().run((w) => { w.upsertPset(project, 'Records', [['Text', 'IFCTEXT', '[3]']]); return { id: project }; });
ok(readOwnPset(api, mid, project, 'Records')?.Text === '[3]' && same(project, 'Records'), 'an edit is seen');
const plain = new Proxy(api, { get: (t, k) => (k === 'file' ? undefined : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) });
ok(JSON.stringify(readOwnPset(plain, mid, project, 'Records')) === JSON.stringify(readOwnPset(api, mid, project, 'Records')) && readOwnPset(plain, mid, b, 'Mark') === null,
  'the same with an engine that keeps no reverse index');
api.CloseModel(mid);

console.log('\n' + good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
