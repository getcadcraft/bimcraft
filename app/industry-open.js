/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: returns lang keys (industry.*) for the app to word; developer errors only. */
/**
 * industry-open.js — the building / civil / plant formats BimCraft opens by turning them into a small IFC (0.14 CVT.3, lane D).
 * One reader per format, each DOM-free and written from the format's public description; every one hands back IFC text that opens like
 * any IFC (view, properties, sections, measure, Save as IFC):
 *
 *   readIndustry(file) → { name, text (IFC STEP), facts: { key, vars }, notes: [{ key, vars }] }   throws { code, vars }
 *   industryKind(name) → 'ifcxml' | … | null   (by extension; sniffKind(name, headText) for the ones that share one)
 */
import { ifcxmlToStep } from './ifcxml-read.js';
import { industryKind } from './industry-kind.js';
import { solidsToIfc } from './step-ifc.js';

export { industryKind };

const baseOf = (n) => String(n).replace(/\.[^.]+$/, '');

export async function readIndustry(file, kindArg = null, opts = {}) {
  const kind = kindArg || industryKind(file.name);
  const name = baseOf(file.name);
  if (kind === 'fbx') {   // a coordination model from a mesh program (fbx-ref.js): names, tree, colors, units and up axis from the file
    const { readFbxRef } = await import('./fbx-ref.js');
    let r;
    try { r = readFbxRef(new Uint8Array(await file.arrayBuffer())); }
    catch (e) { throw new Error(e.message); }   // already worded; its `code` is not a language key
    const text = solidsToIfc(r.solids, { title: name, tag: 'FBX', note: 'FBX', from: 'FBX', groups: r.groups });
    const L = r.facts.left, n = L.textures + L.lights + L.cameras + L.skins + L.animations;
    return { name, text, facts: { key: 'industry.fbx.opened', vars: { n: r.solids.length, groups: r.groups.length, colors: r.facts.colors, unit: r.facts.unitCm, up: r.facts.up } }, notes: n ? [{ key: 'industry.fbx.left', vars: { n } }] : [] };
  }
  if (kind === 'ifcxml') {
    const txt = await file.text();
    // the IFC2x3 form (root iso_10303_28) has its own reader; the IFC4 form (root ifcXML) is read as before
    const two = await import('./ifcxml2x3-read.js');
    const r = two.isIfcxml2x3(txt.slice(0, 4000)) ? two.ifcxml2x3ToStep(txt, { name }) : ifcxmlToStep(txt, { name });
    const notes = r.issues.length ? [{ key: 'industry.ifcxml.issues', vars: { n: r.issues.reduce((a, i) => a + i.n, 0), what: [...new Set(r.issues.map((i) => i.what))].slice(0, 4).join(', ') } }] : [];
    return { name, text: r.text, facts: { key: 'industry.ifcxml.opened', vars: { schema: r.schema, n: r.entities } }, notes };
  }
  if (kind === 'ifcjson') {
    const { ifcJsonToStep } = await import('./ifc/json.js');
    const r = ifcJsonToStep(await file.text(), { name });
    const notes = r.issues.length ? [{ key: 'industry.ifcjson.issues', vars: { n: r.issues.reduce((a, i) => a + i.n, 0), what: [...new Set(r.issues.map((i) => i.what))].slice(0, 4).join(', ') } }] : [];
    return { name: name.replace(/\.ifc$/i, ''), text: r.text, facts: { key: 'industry.ifcjson.opened', vars: { schema: r.schema, n: r.entities } }, notes };
  }
  if (kind === 'ifcsqlite' || kind === 'ifchdf5') {
    const sql = kind === 'ifcsqlite';
    const M = sql ? await import('./ifc-sqlite.js') : await import('./ifc-hdf5.js');
    const r = await (sql ? M.ifcSqliteToStep : M.ifcHdf5ToStep)(new Uint8Array(await file.arrayBuffer()));
    return { name: name.replace(/\.ifc$/i, ''), text: r.text, facts: { key: sql ? 'industry.ifcsqlite.opened' : 'industry.ifchdf5.opened', vars: { schema: r.schema, n: r.entities } }, notes: [] };
  }
  if (kind === 'sh3d') {
    const { sh3dToSolids } = await import('./sh3d-read.js');
    const r = await sh3dToSolids(file);
    const text = solidsToIfc(r.solids, { title: name, tag: 'Sweet Home 3D', note: 'Sweet Home 3D', from: 'Sweet Home 3D' });
    const notes = r.issues.map((i) => ({ key: 'industry.sh3d.' + i.key, vars: { n: i.n } }));
    return { name, text, facts: { key: 'industry.sh3d.opened', vars: r.facts }, notes };
  }
  if (kind === 'stf') {
    const { stfToSolids } = await import('./stf-read.js');
    const r = stfToSolids(await file.text());
    const text = solidsToIfc(r.solids, { title: name, tag: 'Lighting project', note: 'STF', from: 'STF' });
    return { name, text, facts: { key: 'industry.stf.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.stf.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.stf.dropped', vars: {} }]) };
  }
  if (kind === 'rplan') {
    const { rplanToSolids } = await import('./rplan-read.js');
    const r = await rplanToSolids(new Uint8Array(await file.arrayBuffer()));
    const text = solidsToIfc(r.solids, { title: name, tag: 'RemPlanner', note: 'RemPlanner', from: 'RemPlanner' });
    return { name, text, facts: { key: 'industry.rplan.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.rplan.' + i.key, vars: { n: i.n } })) };
  }
  if (kind === 'gbxml' || kind === 'xml') {
    const txt = await file.text();
    if (!/<([A-Za-z0-9]+:)?gbXML[\s>]/.test(txt.slice(0, 20000))) throw Object.assign(new Error('industry.err.kind'), { code: 'industry.err.xmlkind', vars: { name: file.name } });
    const { gbxmlToSolids } = await import('./gbxml-read.js');
    const r = gbxmlToSolids(txt);
    const text = solidsToIfc(r.solids, { title: name, tag: 'gbXML', note: 'gbXML', from: 'gbXML' });
    return { name, text, facts: { key: 'industry.gbxml.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.gbxml.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.gbxml.dropped', vars: {} }]) };
  }
  if (kind === 'citygml') {
    const { citygmlToSolids } = await import('./citygml-read.js');
    const r = citygmlToSolids(await file.text());
    const text = solidsToIfc(r.solids, { title: name, tag: 'CityGML', note: 'CityGML', from: 'CityGML' });
    return { name, text, facts: { key: 'industry.citygml.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.citygml.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.citygml.dropped', vars: {} }]) };
  }
  if (kind === 'cis2') {
    const { cis2ToSolids } = await import('./cis2-read.js');
    const r = cis2ToSolids(new Uint8Array(await file.arrayBuffer()));
    const text = solidsToIfc(r.solids, { title: name, tag: 'CIS/2 steel', note: 'CIS/2', from: 'CIS/2' });
    return { name, text, facts: { key: 'industry.cis2.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.cis2.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.cis2.dropped', vars: {} }]) };
  }
  if (kind === 'qif') {
    const { qifToModel } = await import('./qif-read.js');
    const r = qifToModel(await file.text());
    const text = r.solids.length ? solidsToIfc(r.solids, { title: name, tag: 'QIF', note: 'QIF', from: 'QIF' }) : null;
    return { name, text, facts: { key: r.solids.length ? 'industry.qif.opened' : 'industry.qif.listed', vars: r.facts }, notes: [{ key: 'industry.qif.dropped', vars: {} }],
      listing: { title: 'industry.qif.title', cols: ['industry.qif.c.name', 'industry.qif.c.kind', 'industry.qif.c.nominal', 'industry.qif.c.tol', 'industry.qif.c.measured', 'industry.qif.c.status'], rows: r.rows.map((x) => [x.name, x.kind, x.nominal, x.tolerance, x.measured, x.status]) } };
  }
  if (kind === 'cobie') {
    const { readXlsx } = await import('./assets-bim-xlsx.js');
    const { isCobie, cobieListing } = await import('./cobie-read.js');
    let book;
    try { book = await readXlsx(new Uint8Array(await file.arrayBuffer())); } catch (e) { throw Object.assign(new Error('cobie.err.xlsx'), { code: 'cobie.err.xlsx', vars: {} }); }
    if (!isCobie(book.sheets)) throw Object.assign(new Error('cobie.err.notcobie'), { code: 'cobie.err.notcobie', vars: {} });
    const r = cobieListing(book.sheets);
    return { name, text: null, facts: { key: 'industry.cobie.listed', vars: r.facts }, notes: [{ key: 'industry.cobie.dropped', vars: {} }],
      listing: { title: 'industry.cobie.title', cols: ['industry.cobie.c.sheet', 'industry.cobie.c.name', 'industry.cobie.c.a', 'industry.cobie.c.b', 'industry.cobie.c.desc'], rows: r.rows } };
  }
  if (kind === 'rvm') {
    const { rvmToSolids } = await import('./rvm-read.js');
    const r = rvmToSolids(new Uint8Array(await file.arrayBuffer()));
    const text = solidsToIfc(r.solids, { title: name, tag: 'AVEVA RVM', note: 'RVM', from: 'AVEVA RVM' });
    return { name, text, facts: { key: 'industry.rvm.opened', vars: { n: r.solids.length, prims: r.facts.primitives, kinds: Object.entries(r.facts.kinds).map(([k, v]) => v + ' ' + k).join(', ') } }, notes: r.issues.map((i) => ({ key: 'industry.rvm.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.rvm.dropped', vars: {} }]) };
  }
  if (kind === 'stepnc') {
    const { stepncToSolids } = await import('./stepnc-read.js');
    const r = stepncToSolids(new Uint8Array(await file.arrayBuffer()));
    const text = solidsToIfc(r.solids, { title: name, tag: 'STEP-NC toolpaths', note: 'STEP-NC', from: 'STEP-NC' });
    return { name, text, facts: { key: 'industry.stepnc.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.stepnc.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.stepnc.dropped', vars: {} }]) };
  }
  if (kind === 'planogram') {
    const { planogramToSolids } = await import('./planogram-read.js');
    const r = planogramToSolids(await file.text());
    const text = solidsToIfc(r.solids, { title: name, tag: 'Planogram', note: 'Planogram', from: 'Planogram' });
    return { name, text, facts: { key: 'industry.planogram.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.planogram.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.planogram.dropped', vars: {} }]) };
  }
  if (kind === 'cityjson') {
    const { cityjsonToModel } = await import('./cityjson-mass.js');
    const r = cityjsonToModel(await file.text(), { title: name, buildings: opts.buildings === 'surfaces' ? 'surfaces' : 'masses' });
    return { name, text: r.text, facts: { key: r.masses ? 'industry.cityjson.classed.masses' : 'industry.cityjson.classed', vars: { ...r.facts, n: r.masses } },   // MW.1063: counts by IFC class
      notes: r.issues.map((i) => ({ key: 'industry.cityjson.' + i.key, vars: { n: i.n, names: i.names || '' } })).concat([{ key: 'industry.cityjson.dropped2', vars: {} }]) };
  }
  if (kind === 'evo') {
    const { evoToSolids } = await import('./evo-read.js');
    const r = await evoToSolids(file);
    const text = solidsToIfc(r.solids, { title: name, tag: 'DIALux evo', note: 'DIALux evo', from: 'DIALux evo' });
    return { name, text, facts: { key: 'industry.evo.opened', vars: r.facts }, notes: r.issues.map((i) => ({ key: 'industry.evo.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.evo.dropped', vars: {} }]) };
  }
  if (kind === 'l3d' || kind === 'gldf') {
    const M = await import('./l3d-read.js');
    const r = kind === 'gldf' ? await M.gldfToSolids(file) : await M.l3dToSolids(file);
    const text = solidsToIfc(r.solids, { title: r.facts.product || r.facts.name || name, tag: 'Luminaire', note: kind === 'gldf' ? 'GLDF' : 'L3D', from: kind === 'gldf' ? 'GLDF' : 'L3D' });
    return { name, text, facts: { key: 'industry.' + kind + '.opened', vars: { name: r.facts.product || r.facts.name, parts: r.facts.parts, emitters: r.facts.emitters, photometry: r.facts.photometry || 0 } }, notes: r.issues.map((i) => ({ key: 'industry.l3d.' + i.key, vars: { n: i.n } })).concat([{ key: 'industry.l3d.dropped', vars: {} }]) };
  }
  throw Object.assign(new Error('industry.err.kind'), { code: 'industry.err.kind', vars: { name: file.name } });
}
