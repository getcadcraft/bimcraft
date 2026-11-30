/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-schema-pick.js: the IFC version a file is saved as (IFC 4.3 across the suite, 0.11 IFC43.2). DOM-free.
 *
 * BimCraft writes the schema the open file is in (a new building and every IFC4 file: IFC4; an IFC2X3 file: IFC2X3; an IFC4X3 file stays
 * IFC4X3: the editing code writes its lines through the schema table of the OPEN file). The person can ask for IFC 4.3 when saving an IFC4
 * file: the finished IFC4 bytes go through cc-ifc's convertIfc (lib/ifc/convert.js, loaded only then), which checks every value against the
 * 4.3 schema and says what it changed or could not carry. Nothing is converted silently: the notes come back as `problems`.
 *
 *   fileSchemaName(bytesOrName) → 'IFC2X3' | 'IFC4' | 'IFC4X3' | null     the family (FILE_SCHEMA line, or a schema name)
 *   choicesFor(family) → [{ key, family, label }]                          what the version list offers for a file of this family
 *   defaultKeyFor(family, remembered) → a key                              the pick when nothing was chosen yet
 *   convertForSave(bytes, key) → { bytes, ok, converted, schema, problems, refused }   refused = the file comes back unchanged and why
 *   problemText(problem) → one line of English from convertIfc (its own words; the app puts them in its dialog)
 */

/** Convert targets by key (the keys convertIfc takes) and the family each writes. */
export const TARGETS = Object.freeze({ IFC4X3_ADD2: 'IFC4X3', IFC4: 'IFC4', IFC2X3: 'IFC2X3' });
/** The language-file key of each choice (neutral keys the suite's apps share). */
export const LABEL_KEY = Object.freeze({ IFC4X3_ADD2: 'ifc.schema.43', IFC4: 'ifc.schema.4', IFC2X3: 'ifc.schema.2x3' });

const family = (s) => (/^IFC4X3/i.test(s) ? 'IFC4X3' : /^IFC4/i.test(s) ? 'IFC4' : /^IFC2X3/i.test(s) ? 'IFC2X3' : null);

export function fileSchemaName(x) {
  if (typeof x === 'string') return family(x);
  if (!x || !x.length) return null;
  const b = x instanceof Uint8Array ? x : new Uint8Array(x);
  const m = /FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'/i.exec(new TextDecoder('latin1').decode(b.subarray(0, Math.min(b.length, 8192))));
  return m ? family(m[1]) : null;
}

/** An IFC4 file: IFC4 or 4.3. An IFC2X3 file: IFC2X3, IFC4 or 4.3 (cc-ifc's upgrade23.js moves it up; a file it cannot map is refused with the class named). An IFC4X3 file stays 4.3 (no downgrade). */
export function choicesFor(fam) {
  const key = (k) => ({ key: k, family: TARGETS[k], label: LABEL_KEY[k] });
  if (fam === 'IFC4X3') return [key('IFC4X3_ADD2')];
  if (fam === 'IFC2X3') return [key('IFC2X3'), key('IFC4'), key('IFC4X3_ADD2')];
  return [key('IFC4'), key('IFC4X3_ADD2')];
}
export function defaultKeyFor(fam, remembered = '') {
  if (fam === 'IFC4X3') return 'IFC4X3_ADD2';
  if (fam === 'IFC2X3') return 'IFC2X3';
  return remembered === 'IFC4X3_ADD2' ? 'IFC4X3_ADD2' : 'IFC4';
}

const REFUSALS = new Set(['convert.unsupported', 'convert.unknown', 'convert.target']);
/** Move finished bytes to the schema `key` names. Same family: the bytes as they are (cc-ifc's converter is not even loaded). */
export async function convertForSave(bytes, key) {
  const from = fileSchemaName(bytes), to = TARGETS[key] || null;
  if (!to || from === to) return { bytes, ok: true, converted: false, schema: from, problems: [], refused: null };
  let r;
  try { r = (await import('./ifc/convert.js')).convertIfc(bytes, key); }
  catch (e) { return { bytes, ok: false, converted: false, schema: from, problems: [{ code: 'convert.failed', severity: 'error', id: null, cls: null, text: String(e?.message || e) }], refused: 'convert.failed' }; }
  const refused = r.problems.find((p) => REFUSALS.has(p.code))?.code || (!r.converted ? 'convert.none' : null);
  return { bytes: refused ? bytes : r.bytes, ok: !refused, converted: !refused, schema: refused ? from : r.schema, problems: r.problems, refused };
}

export const problemText = (p) => String(p?.text || p?.code || '') + (p?.id ? ' (#' + p.id + (p.cls ? ' ' + p.cls : '') + ')' : '');
