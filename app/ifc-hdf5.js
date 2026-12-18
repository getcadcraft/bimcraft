/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: HDF5 layout names; errors are codes the app translates (lang/en.json ifcdb.err.*). */
/**
 * ifc-hdf5.js — an IFC model in an HDF5 file and back, through h5wasm (loaded on the first call only). DOM-free.
 * The arrangement follows the idea of the STEP HDF5 mapping (ISO 10303-26): a population group holding one compound dataset
 * per entity type. It is BimCraft's own layout and has not been checked against another program's reader.
 *
 * Layout "bimcraft-ifc-hdf5 1": group /population (attributes layout, schema, header), and per entity type "<Name>_instances":
 *   ifc_id <q · set_unset_bitmap <q (bit n = attribute n of the compound is set) · one member per attribute:
 *   real <d · int, ref <q · text, word, step: fixed UTF-8 S<n>; a column with a value over 255 bytes is the pair
 *   "<attr>.at" <q, "<attr>.len" <q into the byte dataset "<Name>_text".
 *
 *   await stepToIfcHdf5(bytes) → { data, schema, entities, issues }
 *   await ifcHdf5ToStep(bytes) → { text, schema, entities }             throws { code: 'ifcdb.err.…' }
 */
import { modelTables, stepFromTables, columnsOf, fail } from './ifc-rows.js';
import { schemaFor } from './ifc/schema.js';

export const HDF5_LAYOUT = 'bimcraft-ifc-hdf5 1';
const SHORT = 255;
const enc = new TextEncoder(), dec = new TextDecoder();
let H5 = null, seq = 0;
export function loadH5() {
  if (!H5) {
    H5 = (async () => {
      const m = await import(new URL('../../../vendor/h5wasm/current/hdf5_hl.js', import.meta.url).href);
      const mod = await m.ready;
      mod?.activate_throwing_error_handler?.();
      return m;
    })().catch((e) => { H5 = null; throw e; });
  }
  return H5;
}

export async function stepToIfcHdf5(bytes) {
  const m = modelTables(bytes);
  const h5 = await loadH5();
  const path = 'ifc-out-' + (++seq) + '.h5';
  let f = null;
  try {
    f = new h5.File(path, 'w');
    const g = f.create_group('population');
    for (const [k, v] of [['layout', HDF5_LAYOUT], ['schema', m.schema], ['header', m.header]]) g.create_attribute(k, v);
    for (const t of m.tables) {
      const n = t.rows.length, dtype = [['ifc_id', '<q'], ['set_unset_bitmap', '<q']], data = new Map();
      if (t.cols.length > 63) fail('ifcdb.err.value', { what: t.name });
      data.set('ifc_id', t.rows.map((r) => r.id));
      data.set('set_unset_bitmap', t.rows.map((r) => r.v.reduce((bits, x, k) => (x === null ? bits : bits | (1n << BigInt(k))), 0n)));
      const heap = [];
      let heapLength = 0;
      const member = (name, type, values) => { dtype.push([name, type]); data.set(name, values); };
      t.cols.forEach((c, k) => {
        const col = t.rows.map((r) => r.v[k]);
        if (c.kind === 'real') return member(c.name, '<d', col.map((x) => x ?? 0));
        if (c.kind === 'int' || c.kind === 'ref') return member(c.name, '<q', col.map((x) => Math.round(x ?? 0)));
        const coded = col.map((x) => enc.encode(x ?? ''));
        const width = coded.reduce((w, s) => Math.max(w, s.length), 1);
        if (width <= SHORT) return member(c.name, 'S' + width, col.map((x) => x ?? ''));
        member(c.name + '.at', '<q', coded.map((s) => { const at = heapLength; heap.push(s); heapLength += s.length; return at; }));
        return member(c.name + '.len', '<q', coded.map((s) => s.length));
      });
      const chunks = (len, most) => ({ chunks: [Math.max(1, Math.min(len, most))], compression: 'gzip' });
      g.create_dataset({ name: t.name + '_instances', data, dtype, shape: [n], ...chunks(n, 4096) });
      if (heapLength) {
        const all = new Uint8Array(heapLength);
        let at = 0;
        for (const s of heap) { all.set(s, at); at += s.length; }
        g.create_dataset({ name: t.name + '_text', data: all, dtype: '<B', shape: [heapLength], ...chunks(heapLength, 1 << 16) });
      }
    }
    f.close();
    f = null;
    return { data: h5.FS.readFile(path), schema: m.schema, entities: m.entities, issues: m.issues };
  } finally {
    try { f?.close(); } catch (e) { /* closed */ }
    try { h5.FS.unlink(path); } catch (e) { /* never written */ }
  }
}

export async function ifcHdf5ToStep(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 8 || b[0] !== 0x89 || dec.decode(b.subarray(1, 4)) !== 'HDF') fail('ifcdb.err.nothdf');
  const h5 = await loadH5();
  const path = 'ifc-in-' + (++seq) + '.h5';
  let f = null;
  try {
    h5.FS.writeFile(path, b);
    f = new h5.File(path, 'r');
    const g = f.get('population');
    const attr = (k) => g?.attrs?.[k]?.value;
    if (!g?.keys || attr('layout') === undefined) fail('ifcdb.err.h5notifc');
    if (attr('layout') !== HDF5_LAYOUT) fail('ifcdb.err.layout', { layout: String(attr('layout')).slice(0, 60) });
    const schema = String(attr('schema'));
    const S = schemaFor(schema.toUpperCase());
    const keys = new Set(g.keys()), tables = [];
    for (const key of keys) {
      const name = /^(Ifc[A-Za-z0-9]+)_instances$/.exec(key)?.[1];
      const e = name ? S.entity(name.toUpperCase()) : null;
      if (!e) continue;
      const set = g.get(key);
      const at = new Map(set.metadata.compound_type.members.map((x, k) => [x.name, k]));
      const heap = keys.has(name + '_text') ? g.get(name + '_text').value : null;
      const cols = columnsOf(e);
      const rows = set.value.map((r) => {
        const bits = BigInt(r[at.get('set_unset_bitmap')] ?? 0);
        return {
          id: Number(r[at.get('ifc_id')]),
          v: cols.map((c, k) => {
            if (!(bits & (1n << BigInt(k)))) return null;
            if (at.has(c.name)) { const x = r[at.get(c.name)]; return typeof x === 'string' ? x.replace(/\0+$/, '') : x; }
            const from = Number(r[at.get(c.name + '.at')]), len = Number(r[at.get(c.name + '.len')]);
            if (!heap || !(from >= 0 && len >= 0 && from + len <= heap.length)) fail('ifcdb.err.value', { what: name + ' ' + c.name });
            return dec.decode(heap.subarray(from, from + len));
          }),
        };
      });
      tables.push({ name, cols, rows });
    }
    return stepFromTables({ schema, header: attr('header'), tables });
  } catch (e) {
    if (e.code) throw e;
    return fail('ifcdb.err.damaged');
  } finally {
    try { f?.close(); } catch (e) { /* closed */ }
    try { h5.FS.unlink(path); } catch (e) { /* never written */ }
  }
}
