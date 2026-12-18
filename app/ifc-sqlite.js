/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: SQL and layout names; errors are codes the app translates (lang/en.json ifcdb.err.*). */
/**
 * ifc-sqlite.js — an IFC model as a SQLite database and back, through sql.js (loaded on the first call only). DOM-free.
 *
 * Layout "bimcraft-ifc-sqlite 1":
 *   ifc_database (key, value)               layout, schema, header
 *   one table per entity type, its IFC name  ifc_id INTEGER PRIMARY KEY + one column per attribute (ifc-rows.js for the kinds)
 *   ifc_instance (ifc_id, type)             which table an instance number is in
 *   ifc_reference (from_id, attribute, to_id)   who points at whom, indexed both ways (the inverse attributes)
 *
 *   await stepToIfcSqlite(bytes) → { data, schema, entities, issues }
 *   await ifcSqliteToStep(bytes) → { text, schema, entities }          throws { code: 'ifcdb.err.…' }
 */
import { modelTables, stepFromTables, fail } from './ifc-rows.js';

export const SQLITE_LAYOUT = 'bimcraft-ifc-sqlite 1';
let SQL = null;
export function loadSql() {
  if (!SQL) {
    SQL = (async () => {
      const esm = new URL('../../../vendor/sql.js/current/sql-wasm.esm.js', import.meta.url);
      const { default: init } = await import(esm.href);
      const url = new URL('./sql-wasm.wasm', esm);
      let wasmBinary;
      if (url.protocol === 'file:') { const fs = await import('node:fs/promises'); wasmBinary = await fs.readFile(url); }
      else { const r = await fetch(url); if (!r.ok) fail('ifcdb.err.load'); wasmBinary = await r.arrayBuffer(); }
      return init({ wasmBinary });
    })().catch((e) => { SQL = null; throw e; });
  }
  return SQL;
}

const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';
const TYPE = { real: 'REAL', int: 'INTEGER', ref: 'INTEGER', text: 'TEXT', word: 'TEXT', step: 'TEXT' };

export async function stepToIfcSqlite(bytes) {
  const m = modelTables(bytes);
  const S = await loadSql();
  const db = new S.Database();
  try {
    db.run('PRAGMA journal_mode=OFF; BEGIN; CREATE TABLE ifc_database (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE ifc_instance (ifc_id INTEGER PRIMARY KEY, type TEXT NOT NULL); CREATE TABLE ifc_reference (from_id INTEGER NOT NULL, attribute TEXT NOT NULL, to_id INTEGER NOT NULL);');
    const insert = (sql, rows) => { const st = db.prepare(sql); try { for (const r of rows) st.run(r); } finally { st.free(); } };
    insert('INSERT INTO ifc_database VALUES (?,?)', [['layout', SQLITE_LAYOUT], ['schema', m.schema], ['header', m.header]]);
    for (const t of m.tables) {
      db.run('CREATE TABLE ' + q(t.name) + ' (ifc_id INTEGER PRIMARY KEY' + t.cols.map((c) => ', ' + q(c.name) + ' ' + TYPE[c.kind]).join('') + ')');
      insert('INSERT INTO ' + q(t.name) + ' VALUES (?' + ',?'.repeat(t.cols.length) + ')', t.rows.map((r) => [r.id, ...r.v]));
      insert('INSERT INTO ifc_instance VALUES (?,?)', t.rows.map((r) => [r.id, t.name]));
    }
    insert('INSERT INTO ifc_reference VALUES (?,?,?)', m.refs);
    db.run('CREATE INDEX ifc_reference_to ON ifc_reference (to_id); CREATE INDEX ifc_reference_from ON ifc_reference (from_id); COMMIT;');
    return { data: db.export(), schema: m.schema, entities: m.entities, issues: m.issues };
  } finally { db.close(); }
}

export async function ifcSqliteToStep(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length < 100 || new TextDecoder().decode(b.subarray(0, 15)) !== 'SQLite format 3') fail('ifcdb.err.notsqlite');
  const S = await loadSql();
  let db;
  try {
    db = new S.Database(b);
    const all = (sql) => { const r = db.exec(sql)[0]; return r ? r.values : []; };
    let names;
    try { names = new Set(all("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => String(r[0]))); } catch (e) { fail('ifcdb.err.damaged'); }
    if (!names.has('ifc_database')) fail('ifcdb.err.notifc');
    let meta;
    try { meta = new Map(all('SELECT key, value FROM ifc_database')); } catch (e) { fail('ifcdb.err.notifc'); }
    if (meta.get('layout') !== SQLITE_LAYOUT) fail('ifcdb.err.layout', { layout: String(meta.get('layout') ?? '?').slice(0, 60) });
    const tables = [];
    for (const name of names) {
      if (!/^Ifc[A-Za-z0-9]+$/.test(name)) continue;
      const st = db.prepare('SELECT * FROM ' + q(name));
      try {
        const cols = st.getColumnNames(), at = cols.indexOf('ifc_id');
        if (at < 0) fail('ifcdb.err.value', { what: name + ' ifc_id' });
        const rows = [];
        while (st.step()) { const v = st.get(); rows.push({ id: v[at], v }); }
        tables.push({ name, cols: cols.map((c) => ({ name: c })), rows });
      } finally { st.free(); }
    }
    return stepFromTables({ schema: meta.get('schema'), header: meta.get('header'), tables });
  } catch (e) {
    if (e.code) throw e;
    return fail('ifcdb.err.damaged');
  } finally { try { db?.close(); } catch (e) { /* closed */ } }
}
