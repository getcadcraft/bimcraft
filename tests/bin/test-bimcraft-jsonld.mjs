#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-bimcraft-jsonld.mjs — Save a copy as JSON-LD (MW.1340) on the showcase house; fast, no browser. */
import fs from 'node:fs';
import { open, ok, done, B, section } from '../tools/bimcraft-test/copyas-common.mjs';

const { jsonldDoc, jsonldText, CONTEXT } = await import(B + 'jsonld-write.js');
const { ids } = await import(B + 'ifc-util.js');
for (const file of ['bimcraft-house.ifc', 'bimcraft-office-5-storey.ifc']) {
  section(file);
  const { entry } = await open(file);
  const { doc, report } = await jsonldDoc([entry], { boxes: true });
  const back = JSON.parse(jsonldText(doc));
  const api = entry.ifc.api, mid = entry.model.modelID;
  const graph = back['@graph'], all = new Set(graph.map((n) => n['@id']));
  ok(all.size === graph.length, 'every @id is one node');
  const undefinedPrefix = new Set(), dangling = [];
  const walk = (x) => {
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) {
      for (const name of [k, ...(k === '@type' ? [v].flat() : [])]) if (name[0] !== '@' && !(name.split(':')[0] in CONTEXT)) undefinedPrefix.add(name);
      if (k === '@id' && Object.keys(x).length === 1 && !all.has(v) && !/^https?:/.test(v)) dangling.push(v);
      walk(v);
    }
  };
  walk(graph);
  ok(!undefinedPrefix.size, 'no undefined prefix ' + [...undefinedPrefix].slice(0, 3).join());
  ok(!dangling.length, 'every referenced @id is in the graph');
  const n = (t) => graph.filter((x) => [x['@type']].flat().includes(t)).length;
  ok(n('bot:Element') === ids(api, mid, 'IFCELEMENT', true).length && n('bot:Element') === report.elements, `elements ${n('bot:Element')} = the IFC's own count`);
  ok(n('bot:Storey') === ids(api, mid, 'IFCBUILDINGSTOREY').length && n('bot:Site') === 1 && n('bot:Building') === 1 && n('bot:Space') === ids(api, mid, 'IFCSPACE').length, 'site, building, storeys, spaces');
  const el = graph.find((x) => [x['@type']].flat().includes('ifc:IfcDoor'));
  ok(el && /^urn:uuid:[0-9a-f-]{36}$/.test(el['@id']) && el['props:boundingBox'], 'a door: urn:uuid id and a bounding box');
  ok(graph.some((x) => x['bot:hasSubElement']) && graph.some((x) => x['ifc:hasFilling']) && graph.some((x) => x['bot:containsElement']) && graph.some((x) => x['bot:hasStorey']), 'hosts, fillings and containment are linked');
  const some = await jsonldDoc([entry], { picked: new Set([entry.model.keyBase + Number(ids(api, mid, 'IFCDOOR')[0])]), quantities: false });
  ok(some.report.elements === 1 && !JSON.stringify(some.doc).includes('hasQuantitySet'), 'the selection only, without quantities');
  // a property changed in the model shows changed in the file
  const elements = new Set(ids(api, mid, 'IFCELEMENT', true));
  const rid = ids(api, mid, 'IFCRELDEFINESBYPROPERTIES').map((r) => api.GetLine(mid, r, false)).filter((r) => r.RelatedObjects.some((h) => elements.has(h.value)))
    .flatMap((r) => api.GetLine(mid, r.RelatingPropertyDefinition.value, false).HasProperties || []).map((h) => h.value)
    .find((i) => /LABEL|TEXT|IDENTIFIER/.test(api.GetLine(mid, i, false).NominalValue?.name || ''));
  ok(rid !== undefined, 'the model has a text property to edit');
  if (rid !== undefined) {
    const line = api.GetLine(mid, rid, false);
    line.NominalValue.value = 'Changed-MW1340';
    api.WriteLine(mid, line);
    ok(jsonldText((await jsonldDoc([entry])).doc).includes('Changed-MW1340'), 'an edited property value is in the next file');
  }
}
done();
