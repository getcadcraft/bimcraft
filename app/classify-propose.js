/* SPDX-License-Identifier: Apache-2.0 */
/**
 * classify-propose.js — classification codes proposed by an assistant, accepted by a person (0.14 MW.517). No DOM, no tool wiring:
 * classify-agents.js (the three tools) and classify-ui.js (the Proposed tab) use it; bin/test-bimcraft.mjs --classify runs it in Node.
 *
 * A proposal is NOT a code. It is a line of the project's own property set CadCraft_ClassificationProposals (property Record, JSON), so it
 * travels with the file and no other program reads it as a classification. One entry per element and system:
 *   { guid, system, code, title, reason, by, at, state: 'open' | 'declined', declined: [codes that were refused] }
 * Accepting writes the code exactly as Give an element a code does (classify-ops.js acceptProposals → setCode) and removes the entry, in
 * one undo step. Declining keeps the entry as declined, so the same code is not proposed for that element again.
 *
 *   readProposals(w) → items                    all entries (open and declined) as stored
 *   writeProposals(w, items)                     inside a journaled change (accept) or inside `direct`
 *   direct(ed, fn(w)) → fn's result              a change to the proposals alone: written, NOT an undo step, and the Changes list stays as it is
 *   openProposals(w, ix?) → items                the open ones whose element still exists and still has no code of its own in that system
 *   closeProposals(w, guids, system)             a code was given by hand: its open proposals end (journaled with that change)
 *   proposalKey(item) · splitKey(key)            'system|guid'
 *   candidatesFor(ctx, { system, filter, limit, after }) → { elements, left, after }       elements with no code in the system, with codes that fit
 *   validate(ctx, system, proposals, who) → { ok: [item], refused: [{ id, reason }] }      nothing is written
 */
import { ids, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { anyByGuid, classificationIndex, codesOf, readProjectClassification } from './classify-model.js';
import { SYSTEM_IDS, cleanCode, cleanTitle, defaultFor } from './classify/classify.js';

export const PROPOSAL_PSET = 'CadCraft_ClassificationProposals';
export const MAX_ITEMS = 20000;
export const MAX_CODES = 12;
export const PAGE = { start: 100, max: 500 };
const cname = (l) => String(l?.constructor?.name || '');
const idsOf = (w, name, inherited = false) => { try { return ids(w.api, w.mid, name, inherited); } catch (e) { return []; } };
const plain = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);   // text from a file or an assistant: no control characters, no markup is ever built from it
const projectId = (w) => idsOf(w, 'IFCPROJECT')[0] || null;

export const proposalKey = (p) => p.system + '|' + p.guid;
export const splitKey = (k) => { const i = String(k).indexOf('|'); return i < 0 ? null : { system: String(k).slice(0, i), guid: String(k).slice(i + 1) }; };

function cleanItem(j) {
  if (!j || typeof j !== 'object' || !(SYSTEM_IDS.includes(j.system) || j.system === DICTIONARY) || typeof j.guid !== 'string' || !j.guid) return null;
  const code = cleanCode(j.code);
  if (!code) return null;
  const declined = [...new Set((Array.isArray(j.declined) ? j.declined : []).map(cleanCode).filter(Boolean))].slice(0, 20);
  return { guid: j.guid.slice(0, 64), system: j.system, code, title: cleanTitle(j.title), reason: plain(j.reason, 200), by: plain(j.by, 60) || 'assistant', at: plain(j.at, 40), state: j.state === 'declined' ? 'declined' : 'open', declined, ...(j.system === DICTIONARY ? dictionaryOf(j) : {}) };
}
/** MW.1463: a proposed data dictionary class carries its entry's address and its dictionary. */
export const DICTIONARY = 'dictionary';
const address = (s) => { const u = String(s ?? '').trim(); return /^https:\/\/[^\s<>"'\\]{1,500}$/.test(u) ? u.slice(0, 255) : ''; };
const dictionaryOf = (j) => ({ uri: address(j.uri), dict: { name: cleanTitle(j.dict?.name), version: cleanTitle(j.dict?.version), organization: cleanTitle(j.dict?.organization), uri: address(j.dict?.uri) } });
const hasEntry = (ix, id, p) => [id, ix.typeOf.get(id)].some((x) => x && (ix.byObject.get(x) || []).some((r) => r.systemName === p.dict.name && r.code));
export function readProposals(w) {
  const p = projectId(w);
  const raw = p ? w.readPset(p, PROPOSAL_PSET)?.Record : null;
  if (!raw) return [];
  try { const j = JSON.parse(raw); return j && j.version === 1 && Array.isArray(j.items) ? j.items.map(cleanItem).filter(Boolean).slice(0, MAX_ITEMS) : []; } catch (e) { return []; }
}
export function writeProposals(w, items) {
  const p = projectId(w);
  if (!p) throw Object.assign(new Error('classify.err.noproject'), { key: 'classify.err.noproject' });
  const clean = items.map(cleanItem).filter(Boolean).slice(0, MAX_ITEMS);
  if (!clean.length && !w.readPset(p, PROPOSAL_PSET)) return clean;   // nothing kept, nothing there: no set made
  w.upsertPset(p, PROPOSAL_PSET, [['Record', 'IFCTEXT', JSON.stringify({ version: 1, items: clean })]]);
  return clean;
}
/** A change to the proposals alone: written to the model, but not recorded as an undo step. */
export function direct(ed, fn) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  let out;
  w.run((x) => { out = fn(x); return {}; });   // the journal is dropped on purpose
  try { ed.reindex?.(); } catch (e) { /* nothing to reindex */ }
  return out;
}

export function openProposals(w, ix = classificationIndex(w), items = readProposals(w)) {
  const find = anyByGuid(w), out = [];
  for (const p of items) {
    if (p.state !== 'open') continue;
    const id = find(p.guid);
    if (!id) continue;
    const c = codesOf(w, id, ix);
    if (c.own[p.system] || c.type[p.system] || (p.system === DICTIONARY && hasEntry(ix, id, p))) continue;   // a code was given by hand since: the proposal is closed
    out.push(p);
  }
  return out;
}
/** A code was given by hand: the open proposals for these elements in this system end. Inside the same journaled change. */
export function closeProposals(w, guids, system) {
  const p = projectId(w);
  if (!p || !w.readPset(p, PROPOSAL_PSET)) return 0;
  const set = new Set(guids), items = readProposals(w);
  const keep = items.filter((x) => !(x.system === system && x.state === 'open' && set.has(x.guid)));
  if (keep.length === items.length) return 0;
  writeProposals(w, keep);
  return items.length - keep.length;
}

// ------------------------------------------------------------------------------------------------------ the elements and their words
const kindOf = (cls) => String(cls || '').replace(/^Ifc/i, '').replace(/StandardCase$|ElementedCase$/i, '').toLowerCase();
const KIND_WORDS = { wall: ['wall'], curtainwall: ['curtain wall'], door: ['door'], window: ['window'], slab: ['floor', 'slab'], roof: ['roof'], column: ['column'], beam: ['beam'], covering: ['ceiling', 'covering', 'cladding'], stair: ['stair'], stairflight: ['stair'], railing: ['railing', 'balustrade'], footing: ['footing', 'foundation'], member: ['member'], plate: ['plate', 'panel'], ramp: ['ramp'], pile: ['pile'], furnishingelement: ['furniture'], buildingelementproxy: [] };   // i18n-ignore: English words the assistant kind filter matches against element names
const wordsOfKind = (kind) => KIND_WORDS[kind] || (kind ? [kind.replace(/([a-z])([A-Z])/g, '$1 $2')] : []);
const OTHER_WORDS = [...new Set(Object.values(KIND_WORDS).flat())];

/** The elements of the model (not openings, spaces or types), by express id. */
function elementIds(w) {
  const skip = new Set(idsOf(w, 'IFCOPENINGELEMENT', true));
  return idsOf(w, 'IFCELEMENT', true).filter((id) => !skip.has(id)).sort((a, b) => a - b);
}
function lookups(w) {
  const line = (id) => { try { return w.api.GetLine(w.mid, id, false); } catch (e) { return null; } };
  const level = new Map(), typeOf = new Map(), mat = new Map();
  for (const rid of idsOf(w, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = line(rid), s = line(r?.RelatingStructure?.value);
    if (s) for (const h of r.RelatedElements || []) level.set(h.value, plain(val(s.Name), 80));
  }
  for (const rid of idsOf(w, 'IFCRELDEFINESBYTYPE')) { const r = line(rid); if (r?.RelatingType) for (const h of r.RelatedObjects || []) typeOf.set(h.value, r.RelatingType.value); }
  const matName = (id, depth = 0) => {
    const l = id && depth < 5 ? line(id) : null;
    if (!l) return '';
    const n = cname(l);
    if (/LAYERSETUSAGE$/i.test(n)) return matName(l.ForLayerSet?.value, depth + 1);
    if (/LAYERSET$/i.test(n)) return plain(val(l.LayerSetName), 80) || matName(l.MaterialLayers?.[0]?.value, depth + 1);
    if (/LAYER$/i.test(n)) return matName(l.Material?.value, depth + 1);
    if (/PROFILESETUSAGE$|PROFILESET$/i.test(n)) return plain(val(l.Name ?? l.ForProfileSet?.Name), 80);
    if (/CONSTITUENTSET$/i.test(n)) return matName(l.MaterialConstituents?.[0]?.value, depth + 1);
    if (/CONSTITUENT$/i.test(n)) return matName(l.Material?.value, depth + 1);
    if (/LIST$/i.test(n)) return matName(l.Materials?.[0]?.value, depth + 1);
    return plain(val(l.Name), 80);
  };
  for (const rid of idsOf(w, 'IFCRELASSOCIATESMATERIAL')) { const r = line(rid), m = r?.RelatingMaterial?.value; if (m) { const nm = matName(m); if (nm) for (const h of r.RelatedObjects || []) mat.set(h.value, nm); } }
  return { line, level, typeOf, mat };
}

/**
 * MW.1463: proposals [{ id, code (the class's address), reason }] whose class the caller has read from the dictionary (`entries`: Map(address →
 * { code, name, uri, dict })) → { ok, refused }. Nothing is written.
 */
export function validateDictionary(w, proposals, entries, who, at) {
  const ix = classificationIndex(w), find = anyByGuid(w), stored = readProposals(w);
  const ok = [], refused = [];
  for (const p of proposals || []) {
    const id = String(p?.id ?? ''), e = entries.get(String(p?.code ?? ''));
    const no = (reason) => refused.push({ id, reason });
    const line = id ? find(id) : null;
    if (!line) { no('no element with this GlobalId'); continue; }   // i18n-ignore: result text for the AI assistant
    if (!e) { no('the dictionary has no class at this address'); continue; }   // i18n-ignore: result text for the AI assistant
    if (hasEntry(ix, line, e)) { no('the element already has a class of this dictionary'); continue; }   // i18n-ignore: result text for the AI assistant
    const old = stored.find((x) => x.system === DICTIONARY && x.guid === id);
    if (old?.declined.includes(e.code)) { no('the person declined this code for this element'); continue; }   // i18n-ignore: result text for the AI assistant
    ok.push({ guid: id, system: DICTIONARY, code: e.code, title: e.name, uri: e.uri, dict: e.dict, reason: plain(p.reason, 200), by: who, at, state: 'open', declined: old?.declined || [] });
  }
  return { ok, refused };
}

/**
 * ctx = { w (a ModelWriter), table: packIndex | null, defaults: readDefaults(...) | null, index?: the property index with findKeys }
 * filter: { kind, level, type, class, storey, name, … } — kind/level/type are plain words; class/storey/name/property/rules are the element finders'
 */
export function candidatesFor(ctx, { system, filter = {}, limit = PAGE.start, after = 0, findKeys = null } = {}) {
  const { w, table, defaults } = ctx;
  if (!SYSTEM_IDS.includes(system)) throw new Error('Unknown system "' + system + '". Systems: ' + SYSTEM_IDS.join(', ') + '.');   // i18n-ignore: result text for the AI assistant (tool result), not for a person
  limit = Math.max(1, Math.min(PAGE.max, Math.floor(limit) || PAGE.start));
  const L = lookups(w), ix = classificationIndex(w), find = anyByGuid(w);
  const items = readProposals(w), mine = new Map(items.filter((p) => p.system === system).map((p) => [p.guid, p]));
  let idList = elementIds(w);
  const f = filter || {};
  const hasFinder = f.property || (f.rules && f.rules.length) || f.mode;
  if (hasFinder) {
    if (!findKeys) throw new Error('A property or rules filter needs the model\'s property index, which this window does not have: use kind, level, type, class or name.');   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const keys = findKeys(f);
    if (keys) { const want = new Set(keys.map((g) => find(g)).filter(Boolean)); idList = idList.filter((id) => want.has(id)); }
  }
  const lc = (s) => String(s ?? '').toLowerCase();
  const kindWant = lc(f.kind).replace(/^ifc/, '').replace(/s$/, ''), clsWant = lc(f.class).replace(/^ifc/, ''), nameWant = lc(f.name), levelWant = lc(f.level || f.storey), typeWant = lc(f.type);
  const matched = [];
  for (const id of idList) {
    const l = L.line(id);
    if (!l) continue;
    const cls = cname(l), kind = kindOf(cls);
    if (kindWant && !(kind === kindWant || kind.startsWith(kindWant))) continue;
    if (clsWant && !lc(cls).replace(/^ifc/, '').startsWith(clsWant)) continue;
    if (nameWant && !lc(val(l.Name)).includes(nameWant)) continue;
    if (levelWant && lc(L.level.get(id)) !== levelWant) continue;
    const tId = L.typeOf.get(id), tName = tId ? plain(val(L.line(tId)?.Name), 100) : '';
    if (typeWant && !lc(tName).includes(typeWant)) continue;
    const c = codesOf(w, id, ix);
    if (c.own[system] || c.type[system]) continue;
    matched.push({ id, l, cls, kind, tName, tId });
  }
  const rest = matched.filter((m) => m.id > after), rows = rest.slice(0, limit);
  const lastId = rows.length ? rows[rows.length - 1].id : 0, more = rest.length > rows.length;
  const memo = new Map();
  const codesFor = (r) => {
    if (!table || !table.has(system)) return [];
    const key = r.cls + '|' + r.tName + '|' + (val(r.l.PredefinedType) || '');
    if (memo.has(key)) return memo.get(key);
    const out = [], seen = new Set();
    const push = (row) => { if (row && !seen.has(row.code) && out.length < MAX_CODES) { seen.add(row.code); out.push({ code: row.code, title: cleanTitle(row.title) }); } };
    const kw = wordsOfKind(r.kind), own = kw.map(lc);
    const fits = (row) => { const t = lc(row.title); return !kw.length || own.some((x) => t.includes(x)) || !OTHER_WORDS.some((o) => !own.includes(o) && new RegExp('\\b' + o + 's?\\b').test(t)); };
    if (defaults) { const code = defaultFor(defaults, r.cls, val(r.l.PredefinedType) || ''); if (code) push(table.find(system, code)); }   // the table's own link from the class to a code
    const tWords = lc(r.tName).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !own.includes(x)).slice(0, 4);
    for (const k of kw) {
      for (const tw of tWords) for (const row of table.search(system, k + ' ' + tw, 6)) if (fits(row)) push(row);
      for (const row of table.search(system, k, 40)) if (fits(row)) push(row);
    }
    if (!kw.length) for (const tw of tWords) for (const row of table.search(system, tw, 6)) push(row);
    memo.set(key, out);
    return out;
  };
  const elements = rows.map((r) => {
    const guid = val(r.l.GlobalId), mark = mine.get(guid);
    const mat = L.mat.get(r.id) || (r.tId ? L.mat.get(r.tId) : '') || '';
    return { guid, kind: r.kind, class: r.cls, type: r.tName, name: plain(val(r.l.Name), 120), material: mat, level: L.level.get(r.id) || '',
      ...(mark?.state === 'declined' ? { declined: mark.code } : mark?.state === 'open' ? { proposed: mark.code } : {}),
      ...(mark && mark.declined.length && mark.state !== 'declined' ? { declinedBefore: mark.declined } : {}),
      codes: codesFor(r) };
  });
  return { system, total: matched.length, returned: elements.length, left: rest.length - rows.length, after: more ? String(lastId) : null, elements };
}

/**
 * The proposals checked, nothing written. proposals: [{ id (the element's GlobalId), code, reason }].
 * → { ok: [item], refused: [{ id, reason }] } ; `replaces` on an item says which open proposal it takes the place of.
 */
export function validate(ctx, system, proposals, who = 'assistant', at = '') {
  const { w, table } = ctx;
  const out = { ok: [], refused: [] };
  if (!SYSTEM_IDS.includes(system)) { for (const p of proposals) out.refused.push({ id: p.id, reason: 'Unknown system "' + system + '". Systems: ' + SYSTEM_IDS.join(', ') + '.' }); return out; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
  const rec = readProjectClassification(w);
  const find = anyByGuid(w), ix = classificationIndex(w), mine = new Map(readProposals(w).filter((p) => p.system === system).map((p) => [p.guid, p]));
  const seen = new Set();
  const by = plain(who, 60) || 'assistant';
  for (const p of proposals) {
    const refuse = (reason) => out.refused.push({ id: p.id, reason });
    const guid = String(p.id ?? '');
    if (rec.systems.length && !rec.systems.includes(system)) { refuse('This project does not use ' + system + ' (it uses ' + rec.systems.join(', ') + ').'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const id = guid ? find(guid) : null;
    if (!id) { refuse('No element with GlobalId ' + guid + '.'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    if (seen.has(guid)) { refuse('Listed twice in this call: one proposal per element and system.'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const code = cleanCode(p.code);
    if (!code) { refuse('No code given.'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    if (!table || !table.has(system)) { refuse('There is no code table for ' + system + ' in the app, so the code cannot be checked. The person loads one (Classification › Load a table).'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const row = table.find(system, code);
    if (!row) { refuse('Code ' + code + ' is not in the ' + system + ' table.'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const c = codesOf(w, id, ix), has = c.own[system] || c.type[system];
    if (has) { refuse('The element already has the ' + system + ' code ' + has.code + (c.own[system] ? '.' : ' (from its type).')); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    const old = mine.get(guid);
    if (old && old.declined.some((x) => x.toLowerCase() === row.code.toLowerCase())) { refuse('Declined: the person declined ' + row.code + ' for this element. Propose another code.'); continue; }   // i18n-ignore: result text for the AI assistant (tool result), not for a person
    seen.add(guid);
    out.ok.push({ guid, system, code: row.code, title: cleanTitle(row.title), reason: plain(p.reason, 200), by, at, state: 'open', declined: old ? old.declined : [], ...(old?.state === 'open' && old.code !== row.code ? { replaces: old.code } : {}) });
  }
  return out;
}

/** Store validated proposals (replacing the open or declined entry of the same element and system). → the open count. */
export function storeProposals(w, system, accepted) {
  const items = readProposals(w), by = new Map(items.map((p) => [proposalKey(p), p]));
  for (const a of accepted) { const { replaces, ...item } = a; by.set(proposalKey(item), item); }
  const all = [...by.values()];
  if (all.length > MAX_ITEMS) throw new Error('Too many proposals are waiting (' + MAX_ITEMS + ' at most). The person accepts or declines some first.');   // i18n-ignore: result text for the AI assistant (tool result), not for a person
  writeProposals(w, all);
  return all.filter((p) => p.state === 'open').length;
}
export function declineIn(w, keys) {
  const set = new Set(keys), items = readProposals(w);
  let n = 0;
  for (const p of items) if (p.state === 'open' && set.has(proposalKey(p))) { p.state = 'declined'; if (!p.declined.includes(p.code)) p.declined.push(p.code); n++; }
  if (n) writeProposals(w, items);
  return n;
}
export function changeIn(w, key, code, title = '') {
  const items = readProposals(w), p = items.find((x) => proposalKey(x) === key && x.state === 'open');
  if (!p) return false;
  const c = cleanCode(code);
  if (!c) return false;
  p.code = c; p.title = cleanTitle(title);
  writeProposals(w, items);
  return true;
}
