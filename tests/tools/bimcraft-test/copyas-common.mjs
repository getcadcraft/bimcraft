/* SPDX-License-Identifier: Apache-2.0 */
/** copyas-common.mjs — what the Save a copy as tests (MW.1340) share: open a showcase IFC with the lab's own engine. */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const B = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev') + '/';
const map = { 'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js' };
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const map = ${JSON.stringify(map)};
  if (map[spec]) return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor')).href)} + '/' + map[spec], shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);

let pass = 0, fail = 0;
export const ok = (c, m) => { if (c) pass++; else { fail++; process.stdout.write('  FAIL ' + m + '\n'); } };
export const section = (s) => process.stdout.write('== ' + s + '\n');
export const done = () => { process.stdout.write(`${pass} passed, ${fail} failed\n`); process.exit(fail ? 1 : 0); };
const quiet = async (fn) => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.log = l; console.warn = w; } };

export async function open(file, bytes = null) {
  const I = await import(B + 'i18n.js');
  I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(B + 'lang/en.json', 'utf8')) });
  const WebIFC = await import(B + 'ifc/api.js');
  const { IfcModel } = await import(B + 'ifc-model.js');
  const ifc = await quiet(() => IfcModel.create(WebIFC, null));
  const model = await quiet(() => ifc.load(bytes || new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/showcase', file))), () => {}, { worker: false }));
  return { ifc, model, entry: { mi: 0, ifc, model, name: file, visible: true } };
}
