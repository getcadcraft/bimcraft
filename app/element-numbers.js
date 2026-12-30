/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-numbers.js: MW.492, lane 1. Every element has a short number that never changes (to say over the phone and to find again).
 *   The project keeps the counter in its own property set CadCraft_ElementNumbers (property Next, IfcInteger; first number 100001).
 *   Each element keeps its number in its own property set CadCraft_ElementNumber (property Number, IfcIdentifier): one set per element, never shared.
 *   (Not the IFC Tag: Tag is the Mark that Number by rule writes.)
 *   ensureNumbers(w) → { assigned: [[id, number]], next }   one pass over the file's elements, in file order: an element with no number, or the
 *        same number an earlier element already holds (a copy), gets the next one. The counter only goes up and is never below the highest number found.
 *   numberAfter(W, api, mid, journal)  numbers what a place / paste just made, in the SAME undo step (the new lines and the counter are folded into `journal`).
 *   numberOf(w, id) / findByNumber(w, text)   read one; find an element by "100001" or "#100001" (→ id or null).
 *   numberOnOpen(ed)  numbers a file that has none (another program's) with NO recorded change: not marked changed, the numbers are saved with the next save.
 *   numbersOf(w, ids) → Map(id → number)   read several together.
 * Not numbered: openings, voids, virtual elements (IfcFeatureElement, IfcVirtualElement).
 */
import { ids, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';

export const COUNTER_PSET = 'CadCraft_ElementNumbers', NUMBER_PSET = 'CadCraft_ElementNumber', FIRST = 100001;
const SKIP = ['IFCFEATUREELEMENT', 'IFCVIRTUALELEMENT'];
const safe = (w, cls) => { try { return ids(w.api, w.mid, cls, true); } catch (e) { return []; } };
const clean = (v) => { const s = String(v ?? '').trim().replace(/^#/, ''); return /^\d{1,15}$/.test(s) ? s : ''; };

/** The element ids that get numbers, in file order (ascending express id). */
export function numberable(w) {
  const skip = new Set(SKIP.flatMap((c) => safe(w, c)));
  return safe(w, 'IFCELEMENT').filter((id) => !skip.has(id)).sort((a, b) => a - b);
}
const projectId = (w) => { const v = safe(w, 'IFCPROJECT'); return v.length ? v[0] : null; };
/** Read every element's number in one pass over the property-set relations. → Map(id → text). */
function readAll(w, list) {
  const out = new Map();
  for (const id of list) {
    const d = w.defNamed(id, NUMBER_PSET);
    if (!d) continue;
    for (const h of d.line.HasProperties || []) {
      const p = w.api.GetLine(w.mid, h.value, false);
      if (p?.Name && val(p.Name) === 'Number') { const n = clean(val(p.NominalValue)); if (n) out.set(id, n); }
    }
  }
  return out;
}
function readNext(w, pid) {
  const ps = pid === null ? null : w.readPset(pid, COUNTER_PSET);
  const n = Number(ps?.Next);
  return Number.isInteger(n) && n >= FIRST ? n : FIRST;
}
/** MW.492: the numbers of some elements, read together. → Map(id → text) (an element with none is left out). */
export function numbersOf(w, ids) { return readAll(w, ids); }
export function numberOf(w, id) { return readAll(w, [id]).get(id) || ''; }
export function findByNumber(w, text) {
  const n = clean(text);
  if (!n) return null;
  const list = numberable(w);
  for (const [id, v] of readAll(w, list)) if (v === n) return id;
  return null;
}
/** True when some element has no number or a repeated one (a file made by another program, or a copy). Read only. */
export function needsNumbers(w) {
  const list = numberable(w), have = readAll(w, list);
  return new Set(have.values()).size !== list.length || have.size !== list.length;
}

export function ensureNumbers(w) {
  w.ownCopiedSets();   // a copy saved in the original's set: written there, its new number would be the original's too
  const list = numberable(w), have = readAll(w, list);
  const taken = new Set(), todo = [];
  for (const id of list) {
    const n = have.get(id);
    if (n && !taken.has(n)) taken.add(n); else todo.push(id);
  }
  const pid = projectId(w);
  let next = readNext(w, pid);
  for (const n of taken) next = Math.max(next, Number(n) + 1);
  if (!todo.length) return { assigned: [], next };
  const assigned = [];
  for (const id of todo) {
    const n = String(next++);
    w.upsertPset(id, NUMBER_PSET, [['Number', 'IFCIDENTIFIER', n]]);
    assigned.push([id, n]);
  }
  if (pid !== null) w.upsertPset(pid, COUNTER_PSET, [['Next', 'IFCINTEGER', next]]);
  return { assigned, next };
}

/** On open: number what has no number, WITHOUT a change: nothing is recorded, so the file is not marked changed and Undo has nothing to take back.
 *  The numbers are in the model in memory and go into the file with the next save. → how many elements were numbered (0 = nothing to do).
 *  A copy saved in another element's CadCraft_ sets gets its own here too, also when its number already differs: an edit writes the set
 *  before ensureNumbers runs. */
export function numberOnOpen(ed) {
  try {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    if (!needsNumbers(w) && !w.copiedSets().copies.size) return 0;
    return w.run((x) => ensureNumbers(x)).assigned?.length ?? 0;
  } catch (e) { return 0; }
}

/** Fold journal `b` into `a` (a's earlier "before" values win). */
export function mergeJournal(a, b) {
  if (!a || !b) return a || b;
  const mine = new Set(a.created);
  for (const [k, v] of b.before || []) if (!a.before.has(k) && !mine.has(k)) a.before.set(k, v);
  a.created.push(...b.created);
  return a;
}
/** After a place / paste: number the new elements and put the change into the same undo step. A failure leaves the change as it was. */
export function numberAfter(W, api, mid, journal) {
  if (!journal) return null;
  try {
    const w = new ModelWriter(W, api, mid);
    const r = w.run((x) => ensureNumbers(x));
    mergeJournal(journal, r.journal);
    return r;
  } catch (e) { return null; }
}
