/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: exchange-file layout names; errors are codes the app translates. */
/**
 * ifc-rows.js — an IFC (STEP) model as one table per entity type, and back: what ifc-sqlite.js and ifc-hdf5.js share. DOM-free.
 *
 * A column is one explicit attribute, of one kind:
 *   'real' · 'int' · 'ref' (the other instance's number) · 'text' (decoded) · 'word' (enumeration and logical, without dots)
 *   'step' (lists, selects and binaries: the attribute's text as the exchange file writes it, references as #number)
 * A value the column's kind cannot hold is refused by name (never dropped quietly).
 *
 *   modelTables(bytes) → { schema, header (the HEADER section's text), tables: [{ name, cols: [{ name, kind }], rows: [{ id, v: [] }] }], refs: [[from, attribute, to]], entities, issues }
 *   stepFromTables({ schema, header, tables }) → { text, entities }        v: null = unset; numbers may come back as BigInt
 */
import { scanStep, parseParams, DERIVED, formatReal, formatString } from './ifc/step.js';
import { schemaFor } from './ifc/schema.js';

export const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const dec = new TextDecoder();

const kindOf = (t) => (t.agg ? 'step' : { r: 'real', n: 'real', i: 'int', E: 'ref', s: 'text', e: 'word', b: 'word', l: 'word' }[t.base] || 'step');
export const columnsOf = (e) => e.attrs.map((a, k) => ({ name: a.name, kind: kindOf(a.t), k })).filter((c) => !e.derived.has(c.name));

/** The text of each top-level parameter of the record "(…)" starting at b[start]. */
function rawParams(b, start, end) {
  const out = [];
  let depth = 0, from = start + 1;
  for (let i = start; i < end; i++) {
    const c = b[i];
    if (c === 39) { for (i++; i < end; i++) if (b[i] === 39) { if (b[i + 1] === 39) i++; else break; } }
    else if (c === 47 && b[i + 1] === 42) { for (i += 2; i < end && !(b[i] === 42 && b[i + 1] === 47); i++); i++; }
    else if (c === 40) depth++;
    else if (c === 41) { if (--depth === 0) { out.push(dec.decode(b.subarray(from, i)).trim()); break; } }
    else if (c === 44 && depth === 1) { out.push(dec.decode(b.subarray(from, i)).trim()); from = i + 1; }
  }
  return out;
}

/** Every #n of a parameter's text (quoted strings skipped). */
const refsIn = (s) => (s.includes('#') ? (s.replace(/'(?:[^']|'')*'/g, '').match(/#\d+/g) || []).map((m) => Number(m.slice(1))) : []);

function headerText(b) {
  const s = dec.decode(b.subarray(0, Math.min(b.length, 1 << 20)));
  const m = /\bHEADER\s*;([\s\S]*?)\bENDSEC\s*;/.exec(s);
  return m ? m[1].replace(/^\/\* CadCraft-Checksum: sha256 [0-9a-f]{64} \*\/\r?\n/gm, '').trim() : '';   // MW.1726: an old checksum is never carried into a new file
}

export function modelTables(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ix = scanStep(b);
  const schema = String(ix.header.schema?.[0] || ix.schema || 'IFC4').toUpperCase();
  const S = schemaFor(schema);
  const tables = new Map(), refs = [], issues = [];
  let entities = 0;
  const left = (what) => { const o = issues.find((i) => i.what === what); if (o) o.n++; else issues.push({ what, n: 1 }); };
  for (let i = 0; i < ix.count; i++) {
    const id = ix.ids[i], up = ix.names[ix.types[i]];
    const e = up ? S.entity(up) : null;
    if (!e || e.abstract) { left(up || 'complex'); continue; }
    let raw, vals;
    try { raw = rawParams(b, ix.starts[i], ix.ends[i]); vals = parseParams(b, ix.starts[i], ix.ends[i]); } catch (x) { left(e.name); continue; }
    let t = tables.get(up);
    if (!t) tables.set(up, t = { name: e.name, cols: columnsOf(e), rows: [] });
    const v = t.cols.map((c) => {
      const x = vals[c.k];
      if (x === null || x === undefined || x === DERIVED) return null;
      for (const to of refsIn(raw[c.k])) refs.push([id, c.name, to]);
      if (c.kind === 'step') return raw[c.k];
      if ((c.kind === 'real' || c.kind === 'int') && typeof x === 'number') return x;
      if (c.kind === 'text' && typeof x === 'string') return x;
      if (c.kind === 'word' && x.enum !== undefined) return x.enum;
      if (c.kind === 'ref' && x.ref !== undefined) return x.ref;
      left(e.name + '.' + c.name);
      return null;
    });
    t.rows.push({ id, v });
    entities++;
  }
  if (!entities) fail('ifcdb.err.empty');
  return { schema, header: headerText(b), tables: [...tables.values()], refs, entities, issues };
}

export function stepFromTables({ schema, header, tables }) {
  const name = String(schema || '').toUpperCase().replace(/[^A-Z0-9_]/g, '');
  if (!/^IFC(2X3|4)/.test(name)) fail('ifcdb.err.schema', { schema: name || '?' });
  const S = schemaFor(name);
  const recs = [], seen = new Set();
  for (const t of tables) {
    const e = S.entity(String(t.name).toUpperCase());
    if (!e || e.abstract) continue;
    const at = new Map(t.cols.map((c, k) => [c.name, k]));
    const cols = columnsOf(e);
    for (const row of t.rows) {
      const id = Number(row.id);
      if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) fail('ifcdb.err.value', { what: e.name + ' #' + String(row.id).slice(0, 20) });
      seen.add(id);
      const vals = e.attrs.map((a) => (e.derived.has(a.name) ? '*' : '$'));
      for (const c of cols) {
        const v = row.v[at.get(c.name)];
        if (v === null || v === undefined) continue;
        const bad = () => fail('ifcdb.err.value', { what: e.name + ' #' + id + ' ' + c.name });
        let out;
        if (c.kind === 'real' || c.kind === 'int' || c.kind === 'ref') {
          const n = Number(v);
          if (!Number.isFinite(n) || (c.kind !== 'real' && !Number.isSafeInteger(n))) bad();
          out = c.kind === 'real' ? formatReal(n) : (c.kind === 'ref' ? '#' : '') + n;
        } else if (c.kind === 'text') out = formatString(String(v));
        else if (c.kind === 'word') { if (!/^[A-Z0-9_]+$/i.test(v)) bad(); out = '.' + v + '.'; }
        else { out = String(v).replace(/[^\x20-\x7E\r\n\t\u0080-\uFFFF]/g, ''); if (!oneParameter(out)) bad(); }
        vals[c.k] = out;
      }
      recs.push([id, '#' + id + '=' + e.upper + '(' + vals.join(',') + ');']);
    }
  }
  if (!recs.length) fail('ifcdb.err.empty');
  recs.sort((a, b) => a[0] - b[0]);
  const head = String(header || '').includes('FILE_SCHEMA') && oneHeader(header) ? header
    : "FILE_DESCRIPTION((''),'2;1');\nFILE_NAME('model.ifc','',(''),(''),'BimCraft','BimCraft','');\nFILE_SCHEMA(('" + name + "'));";
  return { text: 'ISO-10303-21;\nHEADER;\n' + head + '\nENDSEC;\nDATA;\n' + recs.map((r) => r[1]).join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n', entities: recs.length, schema: name };
}

/** Text from a file goes into the exchange file only when it is one parameter and cannot end its record. */
function oneParameter(s) {
  const bare = s.replace(/'(?:[^']|'')*'/g, "''");
  if (bare.includes(';') || bare.includes('/*') || bare.replace(/''/g, '').includes("'")) return false;
  let depth = 0;
  for (const c of bare) { if (c === '(') depth++; else if (c === ')') { if (--depth < 0) return false; } else if (c === ',' && !depth) return false; }
  return depth === 0;
}
const oneHeader = (h) => !/\b(ENDSEC|DATA)\s*;/.test(String(h).replace(/'(?:[^']|'')*'/g, "''"));
