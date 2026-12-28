// SPDX-License-Identifier: Apache-2.0
// Property sets of your own, carried between projects (MW.791): BimCraft's own small JSON file of set definitions, and the merge into a
// project's list. DOM-free. The file holds definitions only: no element values and no ids of a project. Lengths are millimetres.
//   { kind: 'bimcraft-property-sets', version: 1, sets: [{ name, fields: [{ name, kind, choices?, start }] }] }
import * as P from './own-psets.js';

export const FILE_KIND = 'bimcraft-property-sets', FILE_VERSION = 1, FILE_EXT = '.ccsets.json';
export const MAX_BYTES = 1024 * 1024, MAX_SETS = 500, MAX_FIELDS = 500;
export const MODES = ['skip', 'missing', 'replace'];   // what to do with a set the project already has by name

const low = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
const fail = (code, extra = {}) => ({ ok: false, error: code, ...extra });
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** The named sets (all when names is left out) as the file's text. fileMm = millimetres per length unit of the project's file. */
export function writeSets(project, names, fileMm = 1) {
  const want = names ? new Set(names.map(low)) : null;
  const sets = (project?.sets || []).filter((s) => !want || want.has(low(s.name))).map((s) => ({
    name: s.name,
    fields: s.fields.map((f) => ({ name: f.name, kind: f.kind, ...(f.kind === 'choice' ? { choices: [...f.list] } : {}), start: f.kind === 'length' ? P.startValue(f) * fileMm : P.startValue(f), ...(f.shared ? { shared: f.shared } : {}) })),
  }));
  return JSON.stringify({ kind: FILE_KIND, version: FILE_VERSION, sets }, null, 2) + '\n';
}

/** A file's text → { ok, sets } (lengths in millimetres) or { ok: false, error: toobig | notours | newer | damaged | badname, name? }. */
export function readSets(text) {
  if (typeof text !== 'string' || text.length > MAX_BYTES) return fail('toobig');
  let o;
  try { o = JSON.parse(text.replace(/^﻿/, '')); } catch (e) { return fail('notours'); }
  if (!isObj(o) || o.kind !== FILE_KIND || !Number.isInteger(o.version) || o.version < 1) return fail('notours');
  if (o.version > FILE_VERSION) return fail('newer');
  if (!Array.isArray(o.sets) || o.sets.length > MAX_SETS) return fail('damaged');
  let project = P.emptyProject();
  for (const s of o.sets) {
    if (!isObj(s) || typeof s.name !== 'string' || !Array.isArray(s.fields) || s.fields.length > MAX_FIELDS) return fail('damaged');
    const fields = [];
    for (const f of s.fields) {
      if (!isObj(f) || typeof f.name !== 'string') return fail('damaged');
      if (P.nameProblem(f.name) || f.name.trim() === '__proto__') return fail('badname', { name: f.name });
      if (f.kind === 'choice' && !(Array.isArray(f.choices) && f.choices.every((c) => typeof c === 'string'))) return fail('damaged');
      if (f.start !== undefined && !['string', 'number', 'boolean'].includes(typeof f.start)) return fail('damaged');
      fields.push({ name: f.name, kind: f.kind, list: f.choices, start: f.start, shared: f.shared });
    }
    if (P.nameProblem(s.name) || s.name.trim() === '__proto__') return fail('badname', { name: s.name });
    const r = P.addSet(project, s.name, fields);   // the editor's own rules: kinds, choices, no name twice
    if (!r.ok) return fail('damaged', { name: s.name });
    project = r.project;
  }
  return { ok: true, sets: project.sets };
}

/** What bringing each set of a file would meet → [{ name, set, there, clash: [field names whose kind differs], missing: [field names] }]. */
export function planBring(project, incoming) {
  return incoming.map((set) => {
    const own = (project?.sets || []).find((s) => low(s.name) === low(set.name));
    const at = (n) => own?.fields.find((f) => low(f.name) === low(n));
    return {
      name: set.name, set, there: !!own,
      clash: set.fields.filter((f) => at(f.name) && at(f.name).kind !== f.kind).map((f) => at(f.name).name),
      missing: own ? set.fields.filter((f) => !at(f.name)).map((f) => f.name) : [],
    };
  });
}

/** A file's field in the project's units. */
const toProject = (f, fileMm) => (f.kind === 'length' ? { ...f, start: f.start / fileMm } : { ...f });

/**
 * Bring the picked sets in. picks: [{ name, mode }] (mode only matters for a set the project has: MODES). One result for one undo step:
 * { ok, project, changes, added: [names], updated: [names], same: [names], skipped: [{ name, fields }] }. Elements follow through addField / removeField.
 */
export function bringSets(project, incoming, picks, holders = [], fileMm = 1) {
  let p = project?.sets ? project : P.emptyProject(), held = holders;
  const changes = [], added = [], updated = [], same = [], skipped = [];
  const take = (r) => { if (!r.ok) throw r; p = r.project; changes.push(...r.changes); held = P.applyToHolders(held, r.changes); };
  const own = (n) => p.sets.find((s) => low(s.name) === low(n));
  try {
    for (const info of planBring(p, incoming)) {
      const pick = picks.find((x) => low(x.name) === low(info.name));
      if (!pick) continue;
      const fields = info.set.fields.map((f) => toProject(f, fileMm));
      if (!info.there) { take(P.addSet(p, info.name, fields)); added.push(info.name); continue; }
      const mode = pick.mode || 'skip';
      if (mode === 'skip') continue;
      const name = own(info.name).name;
      if (info.clash.length) { skipped.push({ name, fields: info.clash }); continue; }
      const before = JSON.stringify(own(name));
      for (const f of fields) if (!own(name).fields.some((x) => low(x.name) === low(f.name))) take(P.addField(p, name, f, held));
      if (mode === 'replace') {
        const keep = new Set(fields.map((f) => low(f.name)));
        for (const x of own(name).fields.filter((x) => !keep.has(low(x.name)))) take(P.removeField(p, name, x.name, held));
        // the file's order, choices and starting values; the project's spelling of names stays (the elements carry it)
        const next = { name, fields: fields.map((f) => { const x = own(name).fields.find((y) => low(y.name) === low(f.name)); const m = P.makeField({ ...f, name: x.name }); if (!m.ok) throw m; return m.field; }) };
        p = { ...p, sets: p.sets.map((s) => (low(s.name) === low(name) ? next : s)) };
        if (!next.fields.length) take(P.takeOff(p, name, held.map((h) => h.guid), held));
        for (const f of next.fields.filter((f) => f.kind === 'choice')) {   // a value that is no longer a choice goes back to the starting value
          for (const h of [...held]) {
            const k = Object.keys(h.sets).find((k) => low(k) === low(name));
            if (k && f.name in h.sets[k] && !f.list.includes(h.sets[k][f.name])) take(P.setValue(p, name, f.name, P.startValue(f), [h.guid], held));
          }
        }
      }
      (JSON.stringify(own(name)) === before ? same : updated).push(name);
    }
  } catch (r) { if (r && r.ok === false) return r; throw r; }
  return { ok: true, project: p, changes, added, updated, same, skipped };
}
