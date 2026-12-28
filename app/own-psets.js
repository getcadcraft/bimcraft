// SPDX-License-Identifier: Apache-2.0
// Property sets of your own (MW.497, lane 1): the project's list of own sets and the operations on them. DOM-free, no IFC library.
//
// A project list is { sets: [{ name, fields: [{ name, kind, list?, start }] }] }; kind is one of KINDS.
// Every operation takes the list (never changed) and, where elements matter, `holders` = [{ guid, sets: { SetName: { field: value } } }]
// (what the elements now carry), and returns { ok: true, project, changes } or { ok: false, error, field? }.
// A change is one write for the IFC writer (each element gets its own instance of a set, never a shared one):
//   { op: 'put',    guid, set, prop, type, value }   set or add one property
//   { op: 'drop',   guid, set, prop? }               remove one property, or the whole set when prop is left out
//   { op: 'rename', guid, set, prop, to }            rename one property
// Lengths are values in the file's units; lengthToFile() turns what a person typed in the display units into them.

export const KINDS = ['text', 'number', 'length', 'yesno', 'choice'];
export const IFC_TYPE = { text: 'IFCTEXT', number: 'IFCREAL', length: 'IFCLENGTHMEASURE', yesno: 'IFCBOOLEAN', choice: 'IFCLABEL' };
export const MAX_NAME = 80;
const RESERVED = [['Pset_', 'standard'], ['Qto_', 'quantity']];

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/\s+/g, ' ');
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();
const fail = (code, extra = {}) => ({ ok: false, error: code, code, ...extra });   // the words for a code are in the lang file: ops.err.<code> or ops.why.<code>

/** → null when the name may be used, else { code, error } (code: empty, long, standard, quantity). */
export function nameProblem(name) {
  const n = clean(name);
  if (!n) return { code: 'empty', error: 'empty' };
  if (n.length > MAX_NAME) return { code: 'long', error: 'long' };
  for (const [pre, code] of RESERVED) if (n.toLowerCase().startsWith(pre.toLowerCase())) return { code, error: code };
  return null;
}

/** The value a field starts with. */
export function startValue(f) {
  if (f.kind === 'yesno') return f.start === true || f.start === 'true';
  if (f.kind === 'number' || f.kind === 'length') { const n = Number(f.start); return Number.isFinite(n) && f.start !== '' && f.start !== null && f.start !== undefined ? n : 0; }
  if (f.kind === 'choice') return f.list?.includes(f.start) ? f.start : f.list?.[0] ?? '';
  return String(f.start ?? '');
}

/** A person's value for a field → { ok, value } or { ok: false, error }. Numbers are 64-bit floats; a choice must be on the list. */
export function checkValue(f, raw) {
  if (f.kind === 'yesno') {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    const t = clean(raw).toLowerCase();
    if (['yes', 'true', '1', 'y'].includes(t)) return { ok: true, value: true };
    if (['no', 'false', '0', 'n'].includes(t)) return { ok: true, value: false };
    return { ok: false, error: 'valyesno' };
  }
  if (f.kind === 'number' || f.kind === 'length') {
    const n = typeof raw === 'number' ? raw : Number(clean(raw).replace(',', '.'));
    return clean(raw) !== '' && Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: 'valnumber' };
  }
  if (f.kind === 'choice') return f.list?.includes(raw) ? { ok: true, value: raw } : { ok: false, error: 'valchoice' };
  return { ok: true, value: String(raw ?? '') };
}

/** A length typed in display units → the file's units (both given as millimetres per unit). */
export const lengthToFile = (v, displayMm, fileMm) => (v * displayMm) / fileMm;

/** What a shared parameter file said about a field (MW.1339, shared-params-file.js): its id, datatype word and the rest; null when there is none. */
export function cleanShared(s) {
  if (!s || typeof s !== 'object' || typeof s.guid !== 'string' || !/^[0-9a-f-]{0,36}$/i.test(s.guid) || typeof s.type !== 'string') return null;
  const txt = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, max);
  return { guid: s.guid, type: txt(s.type, 60), category: txt(s.category, 60), description: txt(s.description, 500), visible: s.visible !== false, userModifiable: s.userModifiable !== false, hideWhenNoValue: s.hideWhenNoValue === true, groupId: txt(s.groupId, 20) };
}

/** A field cleaned and checked → { ok, field } or { ok: false, error }. */
export function makeField(x) {
  const name = clean(x?.name);
  if (!name) return fail('name');
  if (name.length > MAX_NAME) return fail('namelong');
  if (!KINDS.includes(x.kind)) return fail('badkind', { field: name });
  const f = { name, kind: x.kind, start: x.start };
  if (x.kind === 'choice') {
    const list = [...new Set((x.list || []).map(clean).filter(Boolean))];
    if (!list.length) return fail('nolist', { field: name });
    f.list = list;
  }
  if (x.kind === 'yesno') f.start = startValue(x);
  else if (x.kind === 'text') f.start = String(x.start ?? '');
  else f.start = startValue({ ...f, start: x.start });
  const shared = cleanShared(x.shared);
  if (shared) f.shared = shared;
  return { ok: true, field: f };
}

const find = (p, name) => (p?.sets || []).find((s) => same(s.name, name));
const field = (s, name) => s.fields.find((f) => same(f.name, name));
const withSets = (p, sets) => ({ ...p, sets });
const replaceSet = (p, name, next) => withSets(p, p.sets.map((s) => (same(s.name, name) ? next : s)));
const put = (guid, set, f, value) => ({ op: 'put', guid, set, prop: f.name, type: IFC_TYPE[f.kind], value });
const holding = (holders, setName) => holders.filter((h) => Object.keys(h.sets || {}).some((k) => same(k, setName)));
const keyOf = (h, setName) => Object.keys(h.sets).find((k) => same(k, setName));

/** A new, empty project list. */
export const emptyProject = () => ({ sets: [] });

/** Add a set. fields: [{name, kind, list?, start?}]. */
export function addSet(p, name, fields = []) {
  const bad = nameProblem(name);
  if (bad) return fail(bad.code);
  if (find(p, name)) return fail('setexists');
  const made = [];
  for (const x of fields) {
    const m = makeField(x);
    if (!m.ok) return m;
    if (made.some((f) => same(f.name, m.field.name))) return fail('dupfield', { field: m.field.name });
    made.push(m.field);
  }
  return { ok: true, project: withSets(p, [...(p?.sets || []), { name: clean(name), fields: made }]), changes: [] };
}

/** Rename a set; the elements that have it follow. */
export function renameSet(p, name, to, holders = []) {
  const s = find(p, name);
  if (!s) return fail('noset');
  const bad = nameProblem(to);
  if (bad) return fail(bad.code);
  if (p.sets.some((x) => x !== s && same(x.name, to))) return fail('setexists');
  const next = { ...s, name: clean(to) };
  const changes = [];
  for (const h of holding(holders, s.name)) {
    const vals = h.sets[keyOf(h, s.name)];
    for (const f of s.fields) changes.push(put(h.guid, next.name, f, vals[f.name] ?? startValue(f)));
    changes.push({ op: 'drop', guid: h.guid, set: s.name });
  }
  return { ok: true, project: replaceSet(p, name, next), changes };
}

/** Remove a set from the list and from every element that has it. */
export function removeSet(p, name, holders = []) {
  const s = find(p, name);
  if (!s) return fail('noset');
  return { ok: true, project: withSets(p, p.sets.filter((x) => x !== s)), changes: holding(holders, s.name).map((h) => ({ op: 'drop', guid: h.guid, set: keyOf(h, s.name) })) };
}

/** Put a set on elements (guids): every field with its start value. An element that has it already keeps its values. */
export function putSet(p, name, guids, holders = []) {
  const s = find(p, name);
  if (!s) return fail('noset');
  const has = new Set(holding(holders, s.name).map((h) => h.guid));
  const changes = [];
  for (const g of new Set(guids)) if (!has.has(g)) for (const f of s.fields) changes.push(put(g, s.name, f, startValue(f)));
  return { ok: true, project: p, changes };
}

/** Take a set off elements. */
export function takeOff(p, name, guids, holders = []) {
  const s = find(p, name);
  if (!s) return fail('noset');
  const has = new Set(holding(holders, s.name).map((h) => h.guid));
  return { ok: true, project: p, changes: [...new Set(guids)].filter((g) => has.has(g)).map((g) => ({ op: 'drop', guid: g, set: s.name })) };
}

/** Set one field on many elements to one value (one bulk fill; the caller makes it one undo step). Only elements that have the set. */
export function setValue(p, setName, fieldName, raw, guids, holders = [], { displayMm = 1, fileMm = 1 } = {}) {
  const s = find(p, setName);
  if (!s) return fail('noset');
  const f = field(s, fieldName);
  if (!f) return fail('nofield', { field: clean(fieldName) });
  const v = checkValue(f, raw);
  if (!v.ok) return fail(v.error, { field: f.name });
  const value = f.kind === 'length' ? lengthToFile(v.value, displayMm, fileMm) : v.value;
  const has = new Set(holding(holders, s.name).map((h) => h.guid));
  return { ok: true, project: p, changes: [...new Set(guids)].filter((g) => has.has(g)).map((g) => put(g, s.name, f, value)) };
}

/** Add a field; every element that has the set gets it with its start value. */
export function addField(p, setName, x, holders = []) {
  const s = find(p, setName);
  if (!s) return fail('noset');
  const m = makeField(x);
  if (!m.ok) return m;
  if (field(s, m.field.name)) return fail('fieldexists', { field: m.field.name });
  return { ok: true, project: replaceSet(p, setName, { ...s, fields: [...s.fields, m.field] }), changes: holding(holders, s.name).map((h) => put(h.guid, s.name, m.field, startValue(m.field))) };
}

/** Rename a field; every element that has the set follows. */
export function renameField(p, setName, fieldName, to, holders = []) {
  const s = find(p, setName);
  if (!s) return fail('noset');
  const f = field(s, fieldName);
  if (!f) return fail('nofield', { field: clean(fieldName) });
  const n = clean(to);
  if (!n || n.length > MAX_NAME) return fail('name');
  if (s.fields.some((x) => x !== f && same(x.name, n))) return fail('fieldexists', { field: n });
  return { ok: true, project: replaceSet(p, setName, { ...s, fields: s.fields.map((x) => (x === f ? { ...x, name: n } : x)) }), changes: holding(holders, s.name).map((h) => ({ op: 'rename', guid: h.guid, set: s.name, prop: f.name, to: n })) };
}

/** Remove a field from the set and from every element that has it. */
export function removeField(p, setName, fieldName, holders = []) {
  const s = find(p, setName);
  if (!s) return fail('noset');
  const f = field(s, fieldName);
  if (!f) return fail('nofield', { field: clean(fieldName) });
  return { ok: true, project: replaceSet(p, setName, { ...s, fields: s.fields.filter((x) => x !== f) }), changes: holding(holders, s.name).map((h) => ({ op: 'drop', guid: h.guid, set: s.name, prop: f.name })) };
}

/** Merge set B into set A. Same-named fields must have the same kind (and the same list for a choice), else refused with the field named. */
export function mergeSets(p, a, b, holders = []) {
  const A = find(p, a), B = find(p, b);
  if (!A || !B) return fail('noset');
  if (A === B) return fail('twosets');
  for (const fb of B.fields) {
    const fa = field(A, fb.name);
    if (fa && (fa.kind !== fb.kind || (fa.kind === 'choice' && fa.list.join('\u0001') !== fb.list.join('\u0001')))) return fail('kindclash', { field: fb.name });
  }
  const extra = B.fields.filter((fb) => !field(A, fb.name));
  const fields = [...A.fields, ...extra];
  const changes = [];
  const inA = new Map(holding(holders, A.name).map((h) => [h.guid, h]));
  const inB = new Map(holding(holders, B.name).map((h) => [h.guid, h]));
  for (const g of new Set([...inA.keys(), ...inB.keys()])) {
    const ha = inA.get(g), hb = inB.get(g);
    const va = ha ? ha.sets[keyOf(ha, A.name)] : {}, vb = hb ? hb.sets[keyOf(hb, B.name)] : {};
    for (const f of fields) {
      const own = ha && f.name in va, other = hb && f.name in vb;
      if (own) continue;   // A's value stays where A has it
      changes.push(put(g, A.name, f, other ? vb[f.name] : startValue(f)));
    }
    if (hb) changes.push({ op: 'drop', guid: g, set: keyOf(hb, B.name) });
  }
  return { ok: true, project: withSets(p, p.sets.filter((x) => x !== B).map((x) => (x === A ? { ...A, fields } : x))), changes };
}

/** Split the chosen fields of a set into a new set; every element that has the set gets the new one with its values. */
export function splitSet(p, setName, fieldNames, newName, holders = []) {
  const s = find(p, setName);
  if (!s) return fail('noset');
  const bad = nameProblem(newName);
  if (bad) return fail(bad.code);
  if (p.sets.some((x) => same(x.name, newName))) return fail('setexists');
  const moved = [];
  for (const n of fieldNames) {
    const f = field(s, n);
    if (!f) return fail('nofield', { field: clean(n) });
    if (!moved.includes(f)) moved.push(f);
  }
  if (!moved.length) return fail('pickfield');
  if (moved.length === s.fields.length) return fail('keepfield');
  const next = { name: clean(newName), fields: moved };
  const changes = [];
  for (const h of holding(holders, s.name)) {
    const vals = h.sets[keyOf(h, s.name)];
    for (const f of moved) { changes.push(put(h.guid, next.name, f, f.name in vals ? vals[f.name] : startValue(f))); changes.push({ op: 'drop', guid: h.guid, set: s.name, prop: f.name }); }
  }
  return { ok: true, project: withSets(p, [...p.sets.map((x) => (x === s ? { ...s, fields: s.fields.filter((f) => !moved.includes(f)) } : x)), next]), changes };
}

/** On read: is this set one of ours? (the project's list names it). */
export const isOwn = (p, setName) => !!find(p, setName);

/** What an own set may adopt from a file: a set of the same name whose properties all fit the fields → true. Never rewrites it. */
export function fits(p, setName, props) {
  const s = find(p, setName);
  if (!s) return false;
  return Object.keys(props || {}).every((k) => field(s, k));
}

/** The fields of every own set, as "Set.Field" columns (tags, schedules, color by property). */
export const columns = (p) => (p?.sets || []).flatMap((s) => s.fields.map((f) => ({ set: s.name, prop: f.name, kind: f.kind, name: s.name + '.' + f.name })));

/** The change list applied to holders in memory (the reference for tests and previews). → new holders. */
export function applyToHolders(holders, changes) {
  const m = new Map(holders.map((h) => [h.guid, { guid: h.guid, sets: Object.fromEntries(Object.entries(h.sets || {}).map(([k, v]) => [k, { ...v }])) }]));
  for (const c of changes) {
    const h = m.get(c.guid) || m.set(c.guid, { guid: c.guid, sets: {} }).get(c.guid);
    if (c.op === 'put') (h.sets[c.set] ||= {})[c.prop] = c.value;
    else if (c.op === 'drop') { if (c.prop === undefined) delete h.sets[c.set]; else if (h.sets[c.set]) { delete h.sets[c.set][c.prop]; if (!Object.keys(h.sets[c.set]).length) delete h.sets[c.set]; } }
    else if (c.op === 'rename' && h.sets[c.set] && c.prop in h.sets[c.set]) { h.sets[c.set][c.to] = h.sets[c.set][c.prop]; delete h.sets[c.set][c.prop]; }
  }
  return [...m.values()];
}
