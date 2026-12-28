/* SPDX-License-Identifier: Apache-2.0 */
/**
 * party-copy.js (MW.1639): the copy made for another party. No DOM: node bin/test-bimcraft.mjs --party-copy
 * (tools/bimcraft-test/party-copy-test.mjs) runs it in Node.
 *
 *   copyFor({ WebIFC, api }, bytes, keep, { keepIssuesHistory, schedules, always }) → { bytes, left }
 *     keep       the party the copy is for. Its own private notes stay; '' = every private note goes (a live session).
 *     schedules  'party' (default: only those made for `keep`) · 'everyone' (only those made for every party) · 'all' (untouched)
 *     left       { planNotes: [{ guid, text, party }], noteSets: [{ id, name, party }], schedules: [{ id, name }], keptCopies: n }
 *   filterTopics(topics, keep) → { topics, left: { issues, comments } }     the same rule for issues and their comments
 *
 * It opens its own copy of the bytes: the open model and its undo list are never touched. The earlier model copies kept in the
 * file (issue records) are emptied, because they can hold what was just left out. Deliverables and responsibilities stay whole.
 */
import { ModelWriter } from './model-write.js';
import { ids, deleteLine } from './ifc-util.js';
import { readPlanAnnos } from './plan-annos.js';
import { readNoteSets, NOTESETS_PSET, SHEETS_PSET } from './views-model.js';
import { storedSchedules, writeSchedules } from './date-schedules.js';
import { readResponsibilities } from './responsibilities.js';
import { stripKept, KEEP_MARK } from './issue-package.js';
import { PIN_PSET } from './pin-core.js';

const nameOfParty = (parties, id) => parties.find((p) => p.id === id)?.name || id;
const count = (bytes) => {
  const mark = new TextEncoder().encode("'" + KEEP_MARK);
  let n = 0;
  for (let i = bytes.indexOf(39); i >= 0; i = bytes.indexOf(39, i + 1)) {
    let k = 1;
    while (k < mark.length && bytes[i + k] === mark[k]) k++;
    if (k === mark.length && bytes[i + k] !== 39) n++;
  }
  return n;
};

/** What a copy for `keep` leaves out of the model behind writer `w`. Nothing is changed. */
export function leftOut(w, keep, { schedules = 'party' } = {}) {
  const parties = readResponsibilities(w).parties;
  const other = (p) => !!p && p !== keep;
  const planNotes = readPlanAnnos(w).filter((a) => other(a.privateTo)).map((a) => ({ id: a.id, guid: a.guid, text: String(a.text || '').split('\n')[0].slice(0, 80), party: nameOfParty(parties, a.privateTo) }));
  const noteSets = readNoteSets(w).filter((s) => other(s.privateTo)).map((s) => ({ id: s.id, name: s.name, party: nameOfParty(parties, s.privateTo) }));
  const stored = schedules === 'all' ? null : storedSchedules(w);
  const stays = (s) => (schedules === 'everyone' ? parties.length > 0 && parties.every((p) => s.parties.includes(p.id)) : s.parties.includes(keep));
  const gone = stored ? stored.data.schedules.filter((s) => !stays(s)) : [];
  return { planNotes, noteSets, schedules: gone.map((s) => ({ id: s.id, name: s.name })) };
}

function removeNoteSets(w, sets) {
  if (!sets.length) return;
  const pj = ids(w.api, w.mid, 'IFCPROJECT')[0], gone = new Set(sets.map((s) => s.id));
  const rows = [];
  for (const [sid, v] of Object.entries(w.readPset(pj, SHEETS_PSET) || {})) {
    let s = null;
    try { s = JSON.parse(v); } catch (e) { s = null; }
    if (!s?.ownNotes?.some((p) => gone.has(p.set))) continue;
    s.ownNotes = s.ownNotes.filter((p) => !gone.has(p.set));
    if (!s.ownNotes.length) delete s.ownNotes;
    rows.push([sid, 'IFCTEXT', JSON.stringify(s)]);
  }
  if (rows.length) w.upsertPset(pj, SHEETS_PSET, rows);
  // the property itself goes, not only its text
  const d = w.defNamed(pj, NOTESETS_PSET);
  if (!d) return;
  const out = [], keep = [];
  for (const h of d.line.HasProperties || []) {
    const p = w.api.GetLine(w.mid, h.value, false);
    (gone.has(String(p?.Name?.value)) ? out : keep).push(h);
  }
  if (!out.length) return;
  const line = w.touch(d.def);
  if (keep.length) { line.HasProperties = keep; w.write(line); }
  else {
    for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) if (w.api.GetLine(w.mid, rid, false).RelatingPropertyDefinition?.value === d.def) { w.touch(rid); deleteLine(w.api, w.mid, rid); }
    deleteLine(w.api, w.mid, d.def);
  }
  for (const h of out) { w.touch(h.value); deleteLine(w.api, w.mid, h.value); }
}

export function copyFor({ WebIFC, api }, bytes, keep = '', { keepIssuesHistory = false, schedules = 'party' } = {}) {
  const mid = api.OpenModel(bytes);
  if (mid < 0) throw new Error('party copy: the model could not be read');   // i18n-ignore: cannot happen with bytes the editor saved
  let left, out = bytes;
  try {
    const w = new ModelWriter(WebIFC, api, mid);
    left = leftOut(w, keep, { schedules });
    if (left.planNotes.length || left.noteSets.length || left.schedules.length) {
      w.run(() => {
        if (left.planNotes.length) {
          const named = w.defNamed.bind(w);
          w.defNamed = (id, name) => (name === PIN_PSET ? null : named(id, name));   // a pinned note still leaves this copy
          w.dropProduct(left.planNotes.map((n) => n.id));
          w.defNamed = named;
        }
        removeNoteSets(w, left.noteSets);
        if (left.schedules.length) {
          const s = storedSchedules(w), gone = new Set(left.schedules.map((x) => x.id)), names = new Set(left.schedules.map((x) => x.name));
          writeSchedules(w, s.pid, {
            schedules: s.data.schedules.filter((x) => !gone.has(x.id)),
            notes: s.data.notes.map((n) => ({ ...n, schedules: n.schedules.filter((x) => !names.has(x)) })).filter((n) => n.schedules.length),
          });
        }
        return {};
      });
      out = api.SaveModel(mid);
    }
  } finally { api.CloseModel(mid); }
  left.keptCopies = 0;
  if (!keepIssuesHistory) { left.keptCopies = count(out); out = stripKept(out); }
  return { bytes: out, left };
}

/** Issues and comments private to another party than `keep` are not handed over. */
export function filterTopics(topics, keep = '') {
  const other = (p) => !!p && p !== keep, left = { issues: 0, comments: 0 }, out = [];
  for (const t of topics || []) {
    if (other(t.privateTo)) { left.issues++; continue; }
    const gone = (t.comments || []).filter((c) => other(c.privateTo));
    if (!gone.length) { out.push(t); continue; }
    left.comments += gone.length;
    const texts = new Set(gone.map((c) => c.text));
    out.push({ ...t, comments: t.comments.filter((c) => !other(c.privateTo)), ...(texts.has(t.description) ? { description: '' } : {}) });   // the first comment is often the description
  }
  return { topics: out, left };
}
