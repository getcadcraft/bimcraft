/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clash-link-sets.js: DOM-free. The clash check's sets that tell the open model's elements from a linked model's.
 *
 *   linkSets(models, isLink, nameOf) → [{ value, n, keys(), name? }]   the entries clashSources() adds after "all"
 *     own           every element of the models that are not links (rooms left out)
 *     own:parts     of those, the placed parts: everything but rooms, openings, the spatial classes and the building's fabric (FABRIC)
 *     links         every element of every loaded link (rooms left out)
 *     link:<id>     one per loaded link, by the id the link keeps in the file (its name only when it has no id)
 *     links:cover   roofs, slabs and coverings of the loaded links
 *   No link loaded: only own and own:parts (they equal the whole model then).
 *   isMissingLinkSet(value, sources)  true for a link:, links or own value that is not in the list: the run stops, it does not fall back.
 *
 * Keys are made when keys() is called (a link's keyBase shifts when links load in another order). A hidden link is still loaded and still
 * in the sets: like "Everything", the clash check has always taken hidden elements too. A model is a link or not by its entry, not by
 * GlobalId, so the same file linked twice gives two link: sets and own never shares an element with a link.
 */
/** The building's fabric, by IFC class name (lower case; classes are compared lower case). Everything that is not in this list, not a
 *  room, an opening or a spatial class, is a placed part (equipment, pipes, ducts, fittings, furniture, lights, …). */
export const FABRIC = ['ifcwall', 'ifcwallstandardcase', 'ifcwallelementedcase', 'ifcslab', 'ifcslabstandardcase', 'ifcslabelementedcase', 'ifcroof', 'ifccovering', 'ifcbeam', 'ifcbeamstandardcase', 'ifccolumn', 'ifccolumnstandardcase',
  'ifcmember', 'ifcmemberstandardcase', 'ifcplate', 'ifcplatestandardcase', 'ifcfooting', 'ifcpile', 'ifcstair', 'ifcstairflight', 'ifcramp', 'ifcrampflight', 'ifcrailing', 'ifccurtainwall', 'ifcdoor', 'ifcdoorstandardcase', 'ifcwindow', 'ifcwindowstandardcase'];
export const NOT_PARTS = ['ifcspace', 'ifcopeningelement', 'ifcopeningstandardcase', 'ifcvoidingfeature', 'ifcsite', 'ifcbuilding', 'ifcbuildingstorey', 'ifcproject', ...FABRIC];
export const COVER = ['ifcroof', 'ifcslab', 'ifcslabstandardcase', 'ifcslabelementedcase', 'ifccovering'];
const low = (c) => String(c || '').toLowerCase();
const FAB = new Set(FABRIC), NOPART = new Set(NOT_PARTS), COV = new Set(COVER);

export function linkSets(models, isLink, nameOf = (m) => m.name) {
  const links = models.filter((m) => isLink(m)), own = models.filter((m) => !isLink(m));
  const pick = (list, keep) => () => { const out = []; for (const m of list) for (const [id, c] of m.model.classOf) if (keep(low(c))) out.push(m.model.keyBase + id); return out; };
  const notRoom = (c) => c !== 'ifcspace';
  const sets = [
    { value: 'own', keys: pick(own, notRoom) },
    { value: 'own:parts', keys: pick(own, (c) => !NOPART.has(c)) },
  ];
  if (links.length) {
    sets.push({ value: 'links', keys: pick(links, notRoom) });
    const seen = new Set();
    links.forEach((m, i) => {
      const id = m.link?.id != null && m.link.id !== '' ? String(m.link.id) : 'name:' + nameOf(m);
      let value = 'link:' + id;
      if (seen.has(value)) value += '#' + i;   // two entries with one id: still two different values
      seen.add(value);
      sets.push({ value, name: nameOf(m), keys: pick([m], notRoom) });
    });
    sets.push({ value: 'links:cover', keys: pick(links, (c) => COV.has(c)) });
  }
  return sets.map((s) => ({ ...s, n: s.keys().length }));
}

/** The panel's value names a set that was meant to be a link/own one but is not in the list now. */
export const isMissingLinkSet = (sources, value) => /^(link:|links|own)/.test(String(value || '')) && !sources.some((o) => o.value === value);
export const missingLinkWhat = (value) => (String(value).startsWith('own') ? 'own' : 'link');
