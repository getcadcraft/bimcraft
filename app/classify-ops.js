/* SPDX-License-Identifier: Apache-2.0 */
/**
 * classify-ops.js — the classification changes as model ops (0.10 BK.94, session bk-content-10): one undo step each, a redo runs it again.
 *
 *   setClassification(guids, { system, code, title, target: 'element' | 'type' }) → op
 *       'element': each element's own code ('' clears it: the type's code, else the project default, shows again).
 *       'type': the code goes on the type of each element (every element of that type reads it). Refused when one has no type
 *       (classify.err.notype). An element may also be named by its type's GlobalId.
 *   setProjectClassification(rec) → op     which systems the project uses, default codes by class on or off; the defaults follow at once
 *   acceptProposals(keys) → op     0.14 MW.517: the open proposals of an assistant become codes, one undo step (classify-propose.js)
 */
import { op } from './model-ops.js';
import { setCode, setDictionaryCode, classificationIndex, writeProjectClassification, readProjectClassification, anyByGuid } from './classify-model.js';
import { SYSTEM_IDS } from './classify/classify.js';
import { readProposals, writeProposals, proposalKey, closeProposals, direct, declineIn, changeIn, DICTIONARY } from './classify-propose.js';

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export function setClassification(guids, { system, code = '', title = '', target = 'element' } = {}) {
  const list = [...new Set(guids || [])];
  return op((w) => {
    if (!list.length) refuse('model.err.gone');
    if (!SYSTEM_IDS.includes(system)) refuse('classify.err.system');
    const find = anyByGuid(w), edition = readProjectClassification(w).editions[system] || '';
    let ix = classificationIndex(w);
    const done = new Set(), out = [];
    for (const g of list) {
      let id = find(g);
      if (!id) refuse('model.err.gone');
      if (target === 'type') { const t = ix.typeOf.get(id); if (t) id = t; else if (!/TYPE$|STYLE$/i.test(String(w.api.GetLine(w.mid, id, false)?.constructor?.name || ''))) refuse('classify.err.notype'); }
      if (done.has(id)) continue;
      done.add(id);
      if (setCode(w, id, system, code, title, { ix, edition })) ix = classificationIndex(w);
      out.push(id);
    }
    if (code) closeProposals(w, list, system);   // 0.14 MW.517: a code given by hand ends the proposals waiting for those elements
    return { id: out[0] ?? null, ids: out };
  });
}

export function setProjectClassification(rec) {
  return op((w) => {
    writeProjectClassification(w, rec);   // the defaults follow in the op wrapper (model-ops.js op → syncClassDefaults)
    return { id: null, ids: [] };
  });
}

/**
 * 0.14 MW.517: accept the open proposals named by `keys` ('system|GlobalId'): each element gets the code as Give an element a code does
 * (its own code, setCode), the proposal goes, and the lot is ONE undo step; undo takes the codes off and the proposals are back.
 * One that no longer applies (the element is gone, or has a code of its own) is left out; with none left the change is refused.
 */
export function acceptProposals(keys) {
  const want = [...new Set(keys || [])];
  return op((w) => {
    const items = readProposals(w), by = new Map(items.filter((p) => p.state === 'open').map((p) => [proposalKey(p), p]));
    const find = anyByGuid(w);
    let ix = classificationIndex(w);
    const done = new Set(), out = [];
    for (const k of want) {
      const p = by.get(k);
      if (!p) continue;
      const id = find(p.guid);
      if (!id) continue;
      const c = ix.byObject.get(id) || [];
      if (p.system === DICTIONARY) {   // MW.1463: a data dictionary class
        if (c.some((r) => r.systemName === p.dict.name && r.code)) continue;
        if (setDictionaryCode(w, id, p.dict, { code: p.code, name: p.title, uri: p.uri }, { ix })) ix = classificationIndex(w);
      } else {
        if (c.some((r) => r.system === p.system && !r.isDefault && r.code)) continue;
        const edition = readProjectClassification(w).editions[p.system] || '';
        if (setCode(w, id, p.system, p.code, p.title, { ix, edition })) ix = classificationIndex(w);
      }
      done.add(k); out.push(id);
    }
    if (!out.length) refuse('classify.err.noproposal');
    writeProposals(w, items.filter((p) => !done.has(proposalKey(p))));
    return { id: out[0], ids: out };
  });
}

/**
 * Declining and changing a proposal edit the proposals only, not the model's elements: written, not an undo step (the Changes list
 * keeps the one step of Accept). Declined stays in the record, so the same code is refused on a second proposal for that element.
 */
export const declineProposals = (ed, keys) => direct(ed, (w) => declineIn(w, keys || []));
export const changeProposal = (ed, key, code, title = '') => direct(ed, (w) => changeIn(w, key, code, title));
