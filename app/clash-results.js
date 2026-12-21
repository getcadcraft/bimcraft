/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names of saved data and BCF text written into files; the panel shows its own translated words. */
/**
 * clash-results.js: clash groups and saved results (0.13 ORS5.3, lane mw-clash). No DOM, no model code: bin/test-bimcraft.mjs --clash-sets
 * runs it in Node; clash-results-ui.js is the panel; clash-store.js keeps the result in the IFC.
 *
 * A HIT is one clash between two elements, named by their GlobalIds so it can be found again after the model is rebuilt:
 *   { id: 'gA|gB' (sorted), ga, gb, na, nb (names), ca, cb (classes), level (name), pt: [x, y, z] (IFC world, metres), depth (m),
 *     kind: 'hard' | 'soft' | 'touch', state: 'new' | 'active', approved?: true, by?, note?, at?, since?: ISO }
 * A RESULT is { v: 1, runAt, rules (rule set name | ''), tol (m), hits: [hit], resolved: [hit with state 'resolved'], groups: [group] }
 * A GROUP is { id, name, status: 'open' | 'review' | 'approved' | 'resolved', how: 'element' | 'level' | 'near' | 'hand', ids: [hit id] }
 *
 *   pairId(ga, gb)                                  the id of a pair
 *   toHits(raw, info)                               raw clashes { a, b, point, depth, kind? } (viewer keys) → hits; info(key) → { guid, name, cls, level }, pt(point) → IFC metres
 *   compareRuns(prev, hits, { posTol, at })         → result (without groups yet) with every hit marked new / active and the gone ones in `resolved`
 *   carryGroups(prev, result)                       the groups of the last result moved onto this one (a group with no live hit left is resolved)
 *   groupBy(result, 'element' | 'level' | 'near', { distance })   → result with new groups from the hits not in a hand group
 *   handGroup(result, ids, name) · renameGroup · setGroupStatus · removeGroup · ungroupHit
 *   setApproved(result, ids, on, { by, note, at })  approved hits stay approved in the next run
 *   countsOf(result) · groupRows(result)            the numbers and the group list the panel shows
 *   groupTopics(result, { author, guid, now })      BCF topics: one per group (its hits listed) and one per hit outside a group
 *   packResult(result) · unpackResult(text)         the text kept in the file
 */

import { cleanRecord, runLine, REASONS } from './clash-record.js';   // MW.441: what a run covered

export const LIMITS = { hits: 5000, groups: 2000, text: 300, note: 1000, pack: 900000 };
export const STATUSES = ['open', 'review', 'approved', 'resolved'];
export const HOWS = ['element', 'level', 'near', 'hand'];

const str = (v, n = LIMITS.text) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export const pairId = (ga, gb) => (ga < gb ? ga + '|' + gb : gb + '|' + ga);

/** Raw clashes (viewer keys) → hits keyed by GlobalId. An element without a GlobalId is named by its key, so it still has one id in this run. */
export function toHits(raw, info, pt = (p) => p) {
  const out = [], seen = new Set();
  for (const c of raw || []) {
    const A = info(c.a) || {}, B = info(c.b) || {};
    const ga = A.guid || 'k' + c.a, gb = B.guid || 'k' + c.b, id = pairId(ga, gb);
    if (seen.has(id)) continue;   // one hit per pair; the first (a hard clash is listed before a soft one) wins
    seen.add(id);
    const swap = ga > gb;
    const [xa, xb] = swap ? [B, A] : [A, B];
    out.push({ id, ga: swap ? gb : ga, gb: swap ? ga : gb, na: str(xa.name), nb: str(xb.name), ca: str(xa.cls, 60), cb: str(xb.cls, 60),
      level: str(A.level || B.level, 120), pt: pt(c.point).map((v) => num(v)), depth: num(c.depth), kind: c.kind === 'soft' ? 'soft' : c.kind === 'touch' || c.touch ? 'touch' : 'hard', state: 'new' });
  }
  return out;
}

/**
 * Compare a new run with the last saved result. A hit is matched by the pair of ids; one whose id changed (an element redrawn gets a
 * new GlobalId) is matched with the nearest hit of the same kind and class pair within posTol metres. Matched: 'active', with the
 * person's approval, note and first-seen date carried over. Not matched: 'new'. A saved hit with no match is 'resolved'.
 */
export function compareRuns(prev, hits, { posTol = 0.01, at = null, rules = '', tol = 0 } = {}) {
  const old = (prev?.hits || []).filter((h) => h && h.id);
  const byId = new Map(old.map((h) => [h.id, h]));
  const used = new Set(), matched = new Map();   // new hit id → old hit
  for (const h of hits) { const o = byId.get(h.id); if (o) { matched.set(h.id, o); used.add(o.id); } }
  const sameClasses = (a, b) => [a.ca, a.cb].sort().join('|') === [b.ca, b.cb].sort().join('|');
  const cand = [];
  for (const h of hits) {
    if (matched.has(h.id)) continue;
    for (const o of old) { if (used.has(o.id) || o.kind !== h.kind || !sameClasses(o, h)) continue; const d = dist(o.pt, h.pt); if (d <= posTol + 1e-12) cand.push([d, h, o]); }
  }
  cand.sort((x, y) => x[0] - y[0]);
  const idMap = new Map();   // old id → new id, for the groups
  for (const [, h, o] of cand) { if (matched.has(h.id) || used.has(o.id)) continue; matched.set(h.id, o); used.add(o.id); }
  const next = hits.map((h) => {
    const o = matched.get(h.id);
    if (!o) return { ...h, state: 'new', since: at || undefined };
    idMap.set(o.id, h.id);
    const k = { ...h, state: 'active', since: o.since || undefined };
    // a touch that has become an overlap is the same pair, changed: an approval given to the warning does not cover the overlap
    if (o.approved && !(o.kind === 'touch' && h.kind !== 'touch')) { k.approved = true; if (o.by) k.by = o.by; if (o.note) k.note = o.note; if (o.at) k.at = o.at; }
    else if (o.note) k.note = o.note;
    if (o.id !== h.id) k.was = o.id;   // the id changed between the runs: matched by position
    return k;
  });
  const resolved = old.filter((o) => !used.has(o.id)).map((o) => ({ ...o, state: 'resolved', resolvedAt: at || undefined }));
  return { v: 1, runAt: at || null, rules: str(rules, 120), tol: num(tol), hits: next, resolved, groups: [], idMap };
}

const gid = (list, base) => { let i = list.length + 1, id; do { id = base + (i++); } while (list.some((g) => g.id === id)); return id; };

/** The groups of the last result, their hit ids moved to this run's ids (compareRuns' idMap); one with no live hit is resolved. */
export function carryGroups(prev, result) {
  const map = result.idMap || new Map(), live = new Set(result.hits.map((h) => h.id));
  const groups = (prev?.groups || []).map((g) => {
    const ids = [...new Set((g.ids || []).map((i) => map.get(i) ?? (live.has(i) ? i : null)).filter((i) => i && live.has(i)))];
    let status = g.status;
    if (!ids.length && status !== 'approved') status = 'resolved';
    else if (ids.length && g.status === 'resolved') status = 'open';   // it came back
    return { ...g, ids, status };
  });
  return { ...result, groups };
}

const inHand = (r) => new Set(r.groups.filter((g) => g.how === 'hand').flatMap((g) => g.ids));

/** New groups from the hits not in a group by hand; earlier automatic groups are replaced. Groups of two hits or more only. */
export function groupBy(result, how, { distance = 1, nameOf = null } = {}) {
  if (!['element', 'level', 'near'].includes(how)) throw new Error('clash.group.how');
  const keep = result.groups.filter((g) => g.how === 'hand');   // groups by hand stay; every automatic group is made again (one of the same kind with the same hits keeps its name and status)
  const before = result.groups.filter((g) => g.how === how);
  const taken = new Set(keep.flatMap((g) => g.ids));
  const hits = result.hits.filter((h) => !taken.has(h.id));
  const made = [];
  const add = (name, ids) => {
    if (ids.length < 2) return;
    const same = before.find((g) => g.ids.length === ids.length && ids.every((i) => g.ids.includes(i)));
    made.push({ id: same?.id || gid([...keep, ...made, ...result.groups], 'g'), name: same ? same.name : str(name, 160), status: same ? same.status : 'open', how, ids });
  };
  if (how === 'element') {
    // an element in the most hits takes its hits first, so one duct's hits are one group
    const count = new Map(), nameOfG = new Map();
    for (const h of hits) { for (const [g, n] of [[h.ga, h.na], [h.gb, h.nb]]) { count.set(g, (count.get(g) || 0) + 1); if (n && !nameOfG.has(g)) nameOfG.set(g, n); } }
    const left = new Set(hits.map((h) => h.id)), byEl = new Map();
    for (const [g] of [...count].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))) {
      const mine = hits.filter((h) => left.has(h.id) && (h.ga === g || h.gb === g));
      if (mine.length < 2) continue;
      for (const h of mine) left.delete(h.id);
      byEl.set(g, mine.map((h) => h.id));
    }
    for (const [g, ids] of byEl) add((nameOf?.(g) || nameOfG.get(g) || g) + ' (' + ids.length + ')', ids);
  } else if (how === 'level') {
    const byL = new Map();
    for (const h of hits) { const k = h.level || ''; if (!byL.has(k)) byL.set(k, []); byL.get(k).push(h.id); }
    for (const [k, ids] of byL) add((k || 'No level') + ' (' + ids.length + ')', ids);
  } else {
    // hits within `distance` metres of each other, one after another (single linkage): a run of pipe clashes along a wall is one group
    const parent = hits.map((_, i) => i), find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const cell = Math.max(distance, 1e-6), grid = new Map(), key = (p) => p.map((v) => Math.floor(v / cell));
    hits.forEach((h, i) => { const k = key(h.pt); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get((k[0] + dx) + ',' + (k[1] + dy) + ',' + (k[2] + dz)) || []) if (dist(h.pt, hits[j].pt) <= distance + 1e-12) parent[find(i)] = find(j); const s = k.join(','); if (!grid.has(s)) grid.set(s, []); grid.get(s).push(i); });
    const by = new Map();
    hits.forEach((h, i) => { const r = find(i); if (!by.has(r)) by.set(r, []); by.get(r).push(h.id); });
    let n = 0;
    for (const ids of by.values()) if (ids.length >= 2) add('Near ' + (++n) + ' (' + ids.length + ')', ids);
  }
  return { ...result, groups: [...keep, ...made].slice(0, LIMITS.groups) };
}

/** Hits picked by hand become one group (they leave any other group). */
export function handGroup(result, ids, name = '') {
  const live = new Set(result.hits.map((h) => h.id)), pick = [...new Set(ids)].filter((i) => live.has(i));
  if (!pick.length) return result;
  const groups = result.groups.map((g) => ({ ...g, ids: g.ids.filter((i) => !pick.includes(i)) })).filter((g) => g.ids.length || g.how === 'hand');
  groups.push({ id: gid(groups, 'g'), name: str(name, 160) || 'Group ' + (groups.length + 1), status: 'open', how: 'hand', ids: pick });
  return { ...result, groups: groups.slice(0, LIMITS.groups) };
}
export const renameGroup = (r, id, name) => ({ ...r, groups: r.groups.map((g) => (g.id === id ? { ...g, name: str(name, 160) || g.name } : g)) });
export const removeGroup = (r, id) => ({ ...r, groups: r.groups.filter((g) => g.id !== id) });
export const ungroupHit = (r, hitId) => ({ ...r, groups: r.groups.map((g) => ({ ...g, ids: g.ids.filter((i) => i !== hitId) })).filter((g) => g.ids.length || g.how === 'hand') });
/** A group's status; approved also approves every hit in it. */
export function setGroupStatus(result, id, status, who = {}) {
  if (!STATUSES.includes(status)) return result;
  const g = result.groups.find((x) => x.id === id);
  if (!g) return result;
  const out = { ...result, groups: result.groups.map((x) => (x.id === id ? { ...x, status } : x)) };
  return status === 'approved' ? setApproved(out, g.ids, true, who) : out;
}

export function setApproved(result, ids, on, { by = '', note = '', at = null } = {}) {
  const want = new Set(ids);
  return { ...result, hits: result.hits.map((h) => {
    if (!want.has(h.id)) return h;
    const k = { ...h };
    if (on) { k.approved = true; if (by) k.by = str(by, 120); if (note) k.note = str(note, LIMITS.note); if (at) k.at = at; } else { delete k.approved; delete k.by; delete k.at; }
    return k;
  }) };
}

/** Numbers for the panel: hits by state, approved, resolved since the last run, groups. */
export function countsOf(result) {
  const h = result?.hits || [];
  return { total: h.length, touch: h.filter((x) => x.kind === 'touch').length, new: h.filter((x) => x.state === 'new').length, active: h.filter((x) => x.state === 'active').length, approved: h.filter((x) => x.approved).length,
    open: h.filter((x) => !x.approved).length, resolved: (result?.resolved || []).length, groups: (result?.groups || []).length };
}
export function groupRows(result) {
  const live = new Map(result.hits.map((h) => [h.id, h]));
  return result.groups.map((g) => ({ id: g.id, name: g.name, status: g.status, how: g.how, count: g.ids.filter((i) => live.has(i)).length, ids: g.ids,
    open: g.ids.filter((i) => live.has(i) && !live.get(i).approved).length }));
}

/** The line after a run: the clashes, and the pairs that only touch counted apart. raw = the run's rows, t = the words. */
export function foundLine(raw, t) {
  const w = raw.filter((c) => c.kind === 'touch' || c.touch).length;
  return w ? t('clash.found', { n: raw.length - w }) + ' ' + t('clash.found.touch', { n: w }) : t('clash.found', { n: raw.length });
}

// ---- BCF ----
const BCF_STATUS = { open: 'Open', review: 'Active', approved: 'Closed', resolved: 'Closed' };
const hitLine = (h) => (h.na || h.ga) + ' x ' + (h.nb || h.gb) + (h.kind === 'touch' ? ' (touching)' : h.kind === 'soft' ? ' (clearance, ' + (Math.round(h.depth * 1000) / 1000) + ' m short)' : ' (overlap ' + (Math.round(h.depth * 1000) / 1000) + ' m)') + (h.level ? ', ' + h.level : '');
/**
 * One BCF topic per group, the hits of the group listed in its description and the elements of every hit in its viewpoint selection;
 * a hit outside every group is a topic of its own. Approved hits and resolved ones are left out unless asked for.
 */
export function groupTopics(result, { author = '', guid, now = new Date().toISOString(), includeApproved = false, viewpoint = null } = {}) {
  const live = new Map(result.hits.map((h) => [h.id, h]));
  const wanted = (h) => h && (includeApproved || !h.approved);
  const topics = [], grouped = new Set();
  const make = (title, status, hits, type = 'Clash') => {
    const sel = [...new Set(hits.flatMap((h) => [h.ga, h.gb]))].filter((g) => /^[0-9A-Za-z_$]{22}$/.test(g));
    const vp = viewpoint ? viewpoint(sel, hits) : { camera: null, selection: sel, visibility: { defaultVisible: true, exceptions: [] }, clipping: [], snapshot: null };
    return { guid: guid(), title, status, type, author, created: now, modified: now, description: (result.record ? runLine(result.record) + '\n' : '') + hits.length + (hits.length === 1 ? ' hit' : ' hits') + ':\n' + hits.map(hitLine).join('\n'), comments: [], viewpoints: [{ guid: guid(), ...vp }], pairs: hits.flatMap((h) => (h.was ? [h.id, h.was] : [h.id])) };   // pairs: what a made issue is found by next time (MW.235)
  };
  for (const g of result.groups) {
    const all = g.ids.map((i) => live.get(i)).filter(Boolean);
    all.forEach((h) => grouped.add(h.id));
    const hits = all.filter(wanted);
    if (!hits.length) continue;
    topics.push(make('Clash group: ' + g.name, BCF_STATUS[g.status] || 'Open', hits));
  }
  for (const h of result.hits) if (!grouped.has(h.id) && wanted(h)) topics.push(make('Clash: ' + (h.na || h.ga) + ' x ' + (h.nb || h.gb), 'Open', [h]));
  return topics;
}

// ---- what is kept in the file ----
const cleanHit = (h) => {
  if (!h || typeof h !== 'object' || typeof h.id !== 'string' || !h.id) return null;
  const k = { id: str(h.id, 100), ga: str(h.ga, 60), gb: str(h.gb, 60), na: str(h.na), nb: str(h.nb), ca: str(h.ca, 60), cb: str(h.cb, 60), level: str(h.level, 120),
    pt: Array.isArray(h.pt) && h.pt.length === 3 ? h.pt.map((v) => num(v)) : [0, 0, 0], depth: num(h.depth), kind: h.kind === 'soft' || h.kind === 'touch' ? h.kind : 'hard', state: ['new', 'active', 'resolved'].includes(h.state) ? h.state : 'active' };
  if (h.approved === true) k.approved = true;
  for (const f of ['by', 'at', 'since', 'was', 'resolvedAt']) if (typeof h[f] === 'string' && h[f]) k[f] = h[f].slice(0, 120);
  if (typeof h.note === 'string' && h.note) k.note = h.note.slice(0, LIMITS.note);
  return k;
};
export function cleanResult(x) {
  if (!x || typeof x !== 'object') return null;
  const hits = (Array.isArray(x.hits) ? x.hits : []).slice(0, LIMITS.hits).map(cleanHit).filter(Boolean);
  const resolved = (Array.isArray(x.resolved) ? x.resolved : []).slice(0, LIMITS.hits).map(cleanHit).filter(Boolean);
  const groups = (Array.isArray(x.groups) ? x.groups : []).slice(0, LIMITS.groups).filter((g) => g && typeof g.id === 'string').map((g) => ({ id: str(g.id, 40), name: str(g.name, 160), status: STATUSES.includes(g.status) ? g.status : 'open',
    how: HOWS.includes(g.how) ? g.how : 'hand', ids: (Array.isArray(g.ids) ? g.ids : []).filter((i) => typeof i === 'string').slice(0, LIMITS.hits).map((i) => i.slice(0, 100)) }));
  const record = cleanRecord(x.record);   // MW.441; a result saved by an earlier version has none
  return { v: 1, runAt: typeof x.runAt === 'string' ? x.runAt.slice(0, 40) : null, rules: str(x.rules, 120), tol: num(x.tol), hits, resolved, groups, ...(record ? { record } : {}) };
}
export function packResult(result) {
  const { idMap, ...r } = result;
  const clean = cleanResult(r);
  let text = JSON.stringify(clean);
  if (text.length > LIMITS.pack && clean.record) { for (const k of REASONS) if (clean.record.out[k]) clean.record.out[k].ids = []; text = JSON.stringify(clean); }   // the counts stay; only the lists to select go
  if (text.length > LIMITS.pack) throw Object.assign(new Error('clash.save.toobig'), { key: 'clash.save.toobig' });
  return text;
}
export function unpackResult(text) {
  try { return text ? cleanResult(JSON.parse(String(text))) : null; } catch (e) { return null; }
}
