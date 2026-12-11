/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: values and reference links written into BCF files; every word a person reads comes from the app's t. */
/**
 * issue-fields.js: what the Issues tab does with an issue's fields, views and made issues (MW.235). No DOM, no model:
 * tools/bimcraft-test/bcf-fields-test.mjs runs it in Node. A topic is bcf.js's shape.
 *
 *   isClosed(status) · isLate(topic, today 'YYYY-MM-DD') · peopleOf(topics) · labelsOf(topics) · statusesOf(topics)
 *   filterSort(topics, { person, label, status, due: ''|'late'|'dated'|'undated', sort: ''|'due'|'person'|'label'|'status'|'title' }, today)
 *   editTopic(topic, changes, { author, now }) → a changed copy with ModifiedDate / ModifiedAuthor, or the same object when nothing differs
 *   addView(topic, view, who) · removeView(topic, index, who) · moveView(topic, index, by, who)   (copies; a removed view's comment links go)
 *   idsItems(result, { ids, describe(spec, requirements) }) → [item]     one per failing specification of an ids/check.js result
 *   clashItems(topics of clash-results.js groupTopics) → [item]          one per clash group or lone hit
 *   item = { kind: 'ids' | 'clash', keys: [ReferenceLink], title, description, type, status?, components: [IfcGuid] }
 *   mergeMade(topics, items, { author, now, guid, view(components) → viewpoint | null }) → { topics, made: [topic], added, updated, same, removed }
 *     removed: clash issues made before whose pairs are all in other issues now (regrouped), dropped only when nobody has worked on them
 *
 * A made issue keeps its source in ReferenceLinks (urn:cadcraft:ids:… the rule; urn:cadcraft:clash:… each pair of elements), so a
 * second run finds it again, also after it went out and came back as a BCF file. urn:cadcraft:made holds a hash of the title,
 * description and elements as made (a title or description a person changed is left alone), urn:cadcraft:view the made view's id.
 */
import { dueDay } from './bcf.js';

const IDS = 'urn:cadcraft:ids:', CLASH = 'urn:cadcraft:clash:', MADE = 'urn:cadcraft:made:', VIEW = 'urn:cadcraft:view:';
const IFC_GUID = /^[0-9A-Za-z_$]{22}$/;
const MAX_COMPONENTS = 20000;

export const isClosed = (status) => /^(closed|resolved|done)$/i.test(String(status || '').trim());
export const isLate = (t, today) => { const d = dueDay(t.dueDate); return !!d && d < today && !isClosed(t.status); };
const uniq = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
export const peopleOf = (topics) => uniq(topics.flatMap((t) => [t.assignedTo, t.author]));
export const labelsOf = (topics) => uniq(topics.flatMap((t) => t.labels || []));
export const statusesOf = (topics) => uniq(topics.map((t) => t.status));

export function filterSort(topics, { person = '', label = '', status = '', due = '', sort = '' } = {}, today = '') {
  const out = topics.filter((t) => (!person || t.assignedTo === person) && (!label || (t.labels || []).includes(label)) && (!status || t.status === status)
    && (!due || (due === 'late' ? isLate(t, today) : due === 'dated' ? !!dueDay(t.dueDate) : !dueDay(t.dueDate))));
  const key = { due: (t) => dueDay(t.dueDate), person: (t) => t.assignedTo || '', label: (t) => [...(t.labels || [])].sort().join(', '), status: (t) => t.status || '', title: (t) => t.title || '' }[sort];
  if (!key) return out;
  // the ones without a value go last
  return out.map((t, i) => [t, key(t), i]).sort((a, b) => (!a[1] - !b[1]) || a[1].localeCompare(b[1]) || a[2] - b[2]).map((x) => x[0]);
}

const FIELDS = ['title', 'description', 'status', 'type', 'priority', 'labels', 'assignedTo', 'dueDate'];
const sameValue = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '') || (Array.isArray(a ?? []) && Array.isArray(b) && !b.length && !(a || []).length);
const stamp = (t, { author, now }) => ({ ...t, modified: now, modifiedAuthor: author });

export function editTopic(t, changes, who) {
  const diff = FIELDS.filter((f) => f in changes && !sameValue(t[f], changes[f]));
  if (!diff.length) return t;
  return stamp({ ...t, ...Object.fromEntries(diff.map((f) => [f, changes[f]])) }, who);
}

export const addView = (t, view, who) => stamp({ ...t, viewpoints: [...t.viewpoints, view] }, who);
export function removeView(t, index, who) {
  const gone = t.viewpoints[index];
  if (!gone) return t;
  return stamp({ ...t, viewpoints: t.viewpoints.filter((_, i) => i !== index), comments: t.comments.map((c) => (c.viewpoint === gone.guid ? { ...c, viewpoint: null } : c)) }, who);
}
export function moveView(t, index, by, who) {
  const to = index + by;
  if (!t.viewpoints[index] || !t.viewpoints[to]) return t;
  const list = [...t.viewpoints];
  [list[index], list[to]] = [list[to], list[index]];
  return stamp({ ...t, viewpoints: list }, who);
}

const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const elementsOf = (list) => [...new Set(list.filter((g) => IFC_GUID.test(g || '')))].sort().slice(0, MAX_COMPONENTS);

export function idsItems(result, { ids = '', describe }) {
  const out = [], seen = new Map();
  for (const s of result?.specs || []) {
    const rule = s.identifier || s.name || '#' + (s.index + 1);
    const n = (seen.get(rule) || 0) + 1;
    seen.set(rule, n);   // two rules of one name stay two issues
    if (s.status !== 'fail') continue;
    const requirements = [...new Set(s.failures.flatMap((f) => f.facets.map((x) => x.text)))].filter(Boolean).slice(0, 20);
    out.push({
      kind: 'ids', keys: [IDS + encodeURIComponent(ids) + ':' + encodeURIComponent(rule) + (n > 1 ? ':' + n : '')],
      title: (s.name || '#' + (s.index + 1)).slice(0, 200), description: describe(s, requirements), type: 'Issue', components: elementsOf(s.failures.map((f) => f.guid)),
    });
  }
  return out;
}

export function clashItems(topics) {
  return topics.map((t) => ({
    kind: 'clash', keys: (t.pairs || []).map((p) => CLASH + encodeURIComponent(p)), title: t.title.slice(0, 200), description: t.description, type: t.type || 'Clash', status: t.status,
    components: elementsOf(t.viewpoints[0]?.selection || []),
  }));
}

const readMade = (t) => { const m = (t.refs || []).find((r) => r.startsWith(MADE)); const [title, description, components] = m ? m.slice(MADE.length).split(':') : []; return { title, description, components }; };

export function mergeMade(topics, items, { author, now, guid, view }) {
  // which issue each item already has: the most keys in common first, each issue once
  const pairs = [];
  items.forEach((item, i) => {
    const want = new Set(item.keys);
    topics.forEach((t, j) => { const n = (t.refs || []).filter((r) => want.has(r)).length; if (n) pairs.push([n, i, j]); });
  });
  const choices = (i) => pairs.filter((p) => p[1] === i).length;
  const n = items.map((_, i) => choices(i));
  pairs.sort((a, b) => b[0] - a[0] || n[a[1]] - n[b[1]] || a[1] - b[1] || a[2] - b[2]);   // on a tie, the one with no other choice first
  const of = new Map(), taken = new Set();
  for (const [, i, j] of pairs) if (!of.has(i) && !taken.has(j)) { of.set(i, j); taken.add(j); }
  const list = [...topics], made = [];
  let added = 0, updated = 0, same = 0;
  items.forEach((item, i) => {
    const marks = { title: fnv(item.title), description: fnv(item.description), components: fnv(item.components.join()) };
    const refsWith = (old, viewId, m) => [...old.filter((r) => !r.startsWith(IDS) && !r.startsWith(CLASH) && !r.startsWith(MADE) && !r.startsWith(VIEW)), ...item.keys,
      MADE + m.title + ':' + m.description + ':' + m.components, ...(viewId ? [VIEW + viewId] : [])];
    if (!of.has(i)) {
      const vp = view(item.components);
      const t = { guid: guid(), title: item.title, status: item.status || 'Open', type: item.type, author, created: now, description: item.description, labels: [], assignedTo: '', dueDate: '', priority: '', comments: [], viewpoints: vp ? [vp] : [] };
      t.refs = refsWith([], vp?.guid, marks);
      list.push(t); made.push(t); added++;
      return;
    }
    const j = of.get(i), old = list[j], was = readMade(old);
    const next = { ...old };
    // a title or description changed by hand stays (its mark keeps the made one, so it stays next time too)
    const keep = { ...marks };
    if (fnv(old.title || '') === was.title) next.title = item.title; else if (was.title) keep.title = was.title;
    if (fnv(old.description || '') === was.description) next.description = item.description; else if (was.description) keep.description = was.description;
    let viewId = (old.refs || []).find((r) => r.startsWith(VIEW))?.slice(VIEW.length) || '';
    if (was.components !== marks.components) {
      const vp = view(item.components);
      if (vp) {
        const at = old.viewpoints.findIndex((v) => v.guid === viewId);
        if (at >= 0) { vp.guid = viewId; next.viewpoints = old.viewpoints.map((v, k) => (k === at ? vp : v)); } else next.viewpoints = [vp, ...old.viewpoints];
        viewId = vp.guid;
      }
    }
    next.refs = refsWith(old.refs || [], viewId, keep);
    const changed = next.title !== old.title || next.description !== old.description || next.viewpoints !== old.viewpoints || [...next.refs].sort().join('\n') !== [...(old.refs || [])].sort().join('\n');
    if (changed) { list[j] = stamp(next, { author, now }); updated++; } else same++;
    made.push(list[j]);
  });
  // regrouped clashes: an issue whose pairs are all in other issues now would be a twin
  const covered = new Set(items.filter((x) => x.kind === 'clash').flatMap((x) => x.keys)), mine = new Set(made);
  const out = list.filter((t) => mine.has(t) || !untouched(t) || !(t.refs || []).some((r) => r.startsWith(CLASH)) || !t.refs.every((r) => !r.startsWith(CLASH) || covered.has(r)));
  return { topics: out, made, added, updated, same, removed: list.length - out.length };
}

/** As Make issues left it: nobody gave it a person, date, priority, label, comment, view or other words. */
function untouched(t) {
  const was = readMade(t);
  return !t.assignedTo && !t.dueDate && !t.priority && !t.labels?.length && !t.comments?.length && (t.viewpoints?.length || 0) <= 1 && t.status === 'Open'
    && fnv(t.title || '') === was.title && fnv(t.description || '') === was.description;
}
