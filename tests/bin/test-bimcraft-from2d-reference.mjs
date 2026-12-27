#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-from2d-reference.mjs — Build 3D from a drawing (mep/from2d.js) keeps a record's product reference on the built
 * equipment (Pset_ManufacturerTypeInformation.ModelReference, where the asset data reads it). On a new building made here.
 *   node bin/test-bimcraft-from2d-reference.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const { default: EN } = await import(pathToFileURL(path.join(APP, 'lang/en.json')).href, { with: { type: 'json' } });
(await imp('i18n.js')).init({ strings: EN });
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const EQ = await imp('mep/equipment.js');
const F2 = await imp('mep/from2d.js');

const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(N.newBuilding({ name: 'R', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'r.ifc', now: new Date('2026-01-01T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng);
const writer = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const level = OPS.snapshotModel(ed).levels[0].guid;

const plan = F2.planFrom2d([
  { type: 'insert', x: 0, y: 0, rot: 0, mep: { role: 'equip', eq: 'radiator', p: { a: 1200, b: 120 }, svc: 'HF', ref: ' Maker 22-600 ' } },
  { type: 'insert', x: 3000, y: 0, rot: 0, mep: { role: 'equip', eq: 'boiler', p: { a: 440, b: 340 }, svc: 'HF' } },
]);
assert.deepEqual(plan.equipment.map((e) => e.ref), ['Maker 22-600', undefined], 'the plan carries the reference');
ed.modelChange(F2.buildFrom2d(plan, level), { label: 'build' });

const refOf = (kind) => { const w = writer(), e = EQ.readEquipment(w).find((x) => x.kind === kind); return w.readPset(e.id, 'Pset_ManufacturerTypeInformation')?.ModelReference; };
assert.equal(refOf('radiator'), 'Maker 22-600', 'the built radiator has it');
assert.equal(refOf('boiler'), undefined, 'none is made up for a record without one');

const radiator = EQ.readEquipment(writer()).find((x) => x.kind === 'radiator');
ed.modelChange(EQ.changeEquipment(radiator.guid, { x: 500, values: { length: 1400 } }), { label: 'change' });
assert.equal(refOf('radiator'), 'Maker 22-600', 'moving and resizing keep it');
assert.match(new TextDecoder().decode(ed.save()), /IFCPROPERTYSINGLEVALUE\('ModelReference',\$,IFCLABEL\('Maker 22-600'\),\$\)/, 'written to the IFC file');
console.log('from2d product reference: all checks passed');
