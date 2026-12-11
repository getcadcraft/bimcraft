/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-coverage.js — "this kind of building is not covered by the rules of the places you picked" (0.12 DOME.31). Host-free and DOM-free: bin/test-bimcraft.mjs --design.
 * Core BimCraft knows no regulations and no building kinds. An add-on that knows a building is of a kind prescriptive codes do not cover says so through the
 * Design checks hook (a provider's check() may return `engineered: [{ building, kind, guids? }]`); the regulations add-on says which places are picked and which
 * kinds their packs cover (rules-hook.js provider.coverage()). This file puts the two together.
 *
 *   kindId('concrete shell dome') → 'concrete-shell-dome'            the id a pack writes in `covers`
 *   coverageFindings(engineered, cov, { t, openPlaces }) → [finding]  cov = provider.coverage() | null (no regulations add-on)
 *     cov = { places: [text], docs?: [text] (the packs' documents, 0.14 MW.595: the finding's basis), covers: [kind id], review: null | { text, source: { name, url, fetched } } }
 *     a kind a picked pack covers: no finding. Otherwise one finding per building, never anything invented:
 *       places picked   level 'act': the building is not covered there; a structural design and review by a licensed engineer will likely be needed.
 *                        The cost figure is added ONLY when a pack carries one with its dated source (figures[]).
 *       none picked     level 'look': no place is picked, so nothing can be said; a button opens the setting (fix, only when openPlaces is given)
 */
export const kindId = (kind) => String(kind || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
const article = (kind) => (/^[aeiou]/i.test(kind) ? 'an ' : 'a ') + kind;
const list = (a) => (a.some((x) => x.includes(',')) ? a.join('; ') : a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);   // places that carry commas (Italy, TX, US) are told apart by semicolons

export function coverageFindings(engineered, cov, { t = (k) => k, openPlaces = null } = {}) {
  const out = [], seen = new Set();
  for (const e of Array.isArray(engineered) ? engineered : []) {
    const kind = String(e && e.kind || '').trim(), building = String(e && e.building || '').trim();
    if (!e || !kind || !building || e.engineered === false) continue;
    const kid = kindId(kind), id = 'coverage:' + kid + ':' + building;
    if (seen.has(id)) continue;
    seen.add(id);
    const guids = (e.guids || []).filter(Boolean), vars = { building, kind: article(kind) };
    if (cov && cov.places && cov.places.length) {
      if ((cov.covers || []).includes(kid)) continue;
      const rv = cov.review && cov.review.source && cov.review.source.fetched ? cov.review : null;
      out.push({ id, level: 'act', title: t('dc.f.coverage.title', { ...vars, places: list(cov.places) }), why: t('dc.f.coverage.why'), figures: rv ? [t('dc.f.coverage.cost', { text: rv.text, source: rv.source.name, fetched: rv.source.fetched })] : [], guids,
        basis: { kind: 'method', text: t('dc.basis.coverage', { docs: (cov.docs || []).length ? (cov.docs || []).join('; ') : list(cov.places) }), ...((cov.docs || [])[0] ? { doc: cov.docs[0] } : {}) } });
    } else {
      out.push({ id, level: 'look', title: t('dc.f.coverage.noplace.title', vars), why: t('dc.f.coverage.noplace.why'), figures: [], guids, basis: { kind: 'method', text: t('dc.basis.coverage.none') },
        ...(openPlaces ? { fix: { label: t('dc.f.coverage.noplace.fix'), run: openPlaces } } : {}) });
    }
  }
  return out;
}
