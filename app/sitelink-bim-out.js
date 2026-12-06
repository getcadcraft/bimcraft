/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words here */
/**
 * sitelink-bim-out.js — what BimCraft owns on the site and what it asks CivilCraft for (0.13 FX.720 P6, lane site-link). No DOM.
 *
 *   packageFromModel(w, meta) → [{ id, kind, name, data }]     bldg (each building outline on the lowest storey), site (the site outline) and region (terrain regions),
 *                                                              as rings in the link's units, relative to the link's origin (model mm are already relative to it)
 *   changeFor(book, id, set, from?) → change                    a change request for a linked object (SL.makeChange) and the row marked changed-here
 *   allowedFor(kind) → [field]                                  the parameters BimCraft may change (SL.ALLOWED)
 *
 * A building has no GlobalId of its own in a plain wall model, so its id is `bldg:b<n>`, the outlines ordered by area, largest first.
 */
import * as SL from './sitelink.js';
import { readLevels } from './model-levels.js';
import { readWalls, buildingOutlines } from './model-walls.js';
import { readSite } from './model-site.js';
import { readRegions } from './res-terrain-regions.js';
import { apply4 } from './ifc-util.js';

const UNIT_MM = { m: 1000, ft: 304.8 };

export function packageFromModel(w, meta) {
  const k = UNIT_MM[meta.units] || 1000, out = [], r = (v) => Math.round(v / k * 1e6) / 1e6;
  const lv = readLevels(w)[0];
  if (lv) {
    const M = w.storeyWorld(lv.id);
    const outlines = buildingOutlines(readWalls(w, lv.id)).slice().sort((a, b) => b.area - a.area);
    outlines.forEach((o, i) => {
      const ring = o.poly.map(([x, y]) => { const q = apply4(M, x, y, 0); return [r(q[0]), r(q[1])]; });
      if (ring.length >= 3) out.push({ id: 'bldg:b' + (i + 1), kind: 'bldg', name: 'Building ' + (i + 1), data: { ring, z: r(lv.elevation), name: 'Building ' + (i + 1) } });
    });
  }
  const site = readSite(w);
  if (site && site.points.length >= 3) out.push({ id: 'site', kind: 'site', name: 'Site outline', data: { ring: site.points.map(([x, y]) => [r(x), r(y)]) } });
  for (const rg of readRegions(w)) if (rg.points.length >= 3) out.push({ id: 'region:' + rg.guid, kind: 'region', name: rg.name, data: { ring: rg.points.map(([x, y]) => [r(x), r(y)]), kind: rg.kind, depth: r(rg.depth), name: rg.name } });
  return out;
}

export const allowedFor = (kind) => SL.ALLOWED[kind] || [];

export function changeFor(book, id, set, from = 'bimcraft') {
  const row = book.get(id);
  if (!row) throw new SL.SiteLinkError('sl.err.object');
  const change = SL.makeChange({ link: book.meta.link, id, baseHash: row.hash, from, set });
  book.changedHere(change);
  return change;
}
