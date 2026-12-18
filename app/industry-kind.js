/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: file extensions. */
/** Which building / civil / plant file extensions BimCraft opens through industry-open.js (0.14 CVT.3 lane D): by name, no imports, so the open dispatch stays light. */
export const INDUSTRY_EXT = { ifcxml: 'ifcxml', ifcjson: 'ifcjson', sqlite: 'ifcsqlite', sqlite3: 'ifcsqlite', db: 'ifcsqlite', h5: 'ifchdf5', hdf5: 'ifchdf5', sh3d: 'sh3d', stf: 'stf', plan: 'rplan', gbxml: 'gbxml', xml: 'xml', gml: 'citygml', citygml: 'citygml', cityjson: 'cityjson', evo: 'evo', l3d: 'l3d', gldf: 'gldf', qif: 'qif', xlsx: 'cobie', rvm: 'rvm', stpnc: 'stepnc', fbx: 'fbx' };
export const industryKind = (name) => (/\.city\.json$/i.test(String(name)) ? 'cityjson' : INDUSTRY_EXT[(String(name).split('.').pop() || '').toLowerCase()] || null);   // CityJSON files are named *.city.json or *.cityjson
