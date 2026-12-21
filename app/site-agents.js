/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * site-agents.js — 0.14 MW.571: an assistant reads the lot and places the building on it. Two tools of the app's own:
 *
 *   site_describe         read   the site outline, its area, the setbacks per edge, the building line (from the setbacks, and any drawn),
 *                                servitudes, where the building stands, north, the place (latitude / longitude) and the levels, with
 *                                the walls now over a line. Areas are worked out from the outline in mm; nothing is fetched.
 *   site_place_building   edit   the building's origin at a point of the site, turned by an angle (one undo step); answers the new
 *                                place and the walls now over the building line or a servitude.
 *
 *   siteTools({ env, E }) → [tool definitions]
 * Outlines are given in the plan of the lowest level (the axes walls_add takes for that level): site points go through siteToPlan.
 * The point `at` of site_place_building is in the site's own axes (the same as site_describe's building.at).
 */
import { ModelWriter } from './model-write.js';
import { snapshotModel } from './model-ops.js';
import { readSite, siteToPlan, placeBuilding } from './model-site.js';
import { readConstraints, siteFindings, siteProblems } from './model-site-constraints.js';
import { readPlot, plotMeasures, plotProblems } from './model-site-plot.js';
import { siteOf as placeOf } from './daylight-bim-sky.js';
import { t } from './i18n.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r2 = (v) => Math.round(v * 100) / 100;
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const ringArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
const perimeter = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
const XY = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 2 };

export function siteTools({ env, E }) {
  const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
  const NO_SITE = 'The model has no site outline yet. A person draws it with the Site tool first (Draw › Site); then this tool can read it.';
  /** The findings of the walls over a line, in words and with ids. */
  const over = (w, snapLevels) => {
    const lv = (id) => snapLevels.find((l) => l.id === id)?.name || '';
    const all = readConstraints(w);
    const probs = siteProblems(w, { t, levelName: lv });
    const fs = siteFindings(w, null, all);
    return probs.map((p, i) => ({ wall: fs[i]?.wall ?? p.about?.[0]?.id ?? null, line: fs[i]?.kind || null, name: p.about?.[1]?.label || fs[i]?.name || null, text: p.text }));
  };
  /** MW.1047: the typed plot limits, the model's own figures for them and the warnings (nothing is written). */
  const plotOut = (w) => {
    try {
      const l = readPlot(w), m = plotMeasures(w);
      return { limits: { max_height_mm: l.maxHeight, height_from_level: l.heightFrom || null, max_coverage_percent: l.maxCoverage, max_floor_area_ratio: l.maxRatio, reference: l.reference || null },
        measures: { site_area_m2: m.siteArea_m2 === null ? null : r2(m.siteArea_m2), height_mm: m.height ? r1(m.height.value) : null, height_from: m.height?.from || null, covered_m2: m.covered_m2 === null ? null : r2(m.covered_m2), coverage_percent: m.coverage === null ? null : r1(m.coverage), floor_m2: m.floor_m2 === null ? null : r2(m.floor_m2), floor_area_ratio: m.ratio === null ? null : r2(m.ratio), notes: m.notes },
        problems: plotProblems(w, { t }).map((p) => p.text) };
    } catch (e) { return null; }
  };
  const placeOut = (w, site, level) => ({ at: site.building ? site.building.at.map(r1) : null, angle_deg: site.building ? r2(site.building.angle) : null, level: level?.name });
  return [
    {
      name: 'site_describe', group: 'read', untrusted: true, title: 'Read the site',
      description: 'The lot as the file holds it, nothing fetched: the site outline [x, y] in millimetres in the plan of the lowest level (the axes walls_add takes for that level, named in `level`), its area and perimeter, setbacks_mm per boundary edge, the buildingLine from the setbacks (or null), drawn building lines, servitudes with kind, width and reference, where the building stands (`at` in the site\'s own axes, angle in degrees), north and place when the file has them, the levels, and the walls now over a line. No outline drawn: site is null and a sentence says a person draws it first.',
      inputSchema: obj({}),
      run: () => {
        const ed = E(), w = writer(ed), snap = snapshotModel(ed), levels = snap.levels;
        let site = null;
        try { site = readSite(w); } catch (e) { site = null; }
        if (!site || site.points.length < 3) return { site: null, note: NO_SITE, levels: levels.map((l) => ({ name: l.name, elevation_mm: r1(l.elevation) })), building: site?.building ? placeOut(w, site, null) : null };
        const low = levels[0], C = readConstraints(w), plan = (pts) => (low ? siteToPlan(w, low.id, pts) : pts).map((q) => [r1(q[0]), r1(q[1])]);
        const lineOut = (poly, derived) => ({ outline: plan(poly), area_m2: r2(ringArea(poly) / 1e6), fromSetbacks: derived });
        const d = C.derived;
        const sky = placeOf(ed.api, ed.mid);
        const warnings = over(w, levels).map((x) => x.text);
        if (d?.problem) warnings.push('The setbacks make no building line: ' + d.problem + ' (the lines meet or cross inside the site).');
        return {
          site: { guid: site.guid, outline: plan(site.points), area_m2: r2(ringArea(site.points) / 1e6), perimeter_m: r2(perimeter(site.points) / 1000) },
          level: low?.name || null, axes: 'Outlines are millimetres in the plan of level "' + (low?.name || '') + '"; building.at is in the site\'s own axes.',
          setbacks_mm: C.setbacks.map(r1),
          buildingLine: d?.poly ? lineOut(d.poly, true) : null,
          buildingLineProblem: d?.problem || null,
          drawnBuildingLines: C.items.filter((x) => x.kind === 'buildingline' && !x.derived && x.pts.length >= 2).map((x) => ({ guid: x.guid, name: x.name, reference: x.reference, closed: x.closed, outline: plan(x.pts) })),
          servitudes: C.items.filter((x) => x.kind === 'servitude').map((x) => ({ guid: x.guid, name: x.name, kind: x.servitude, shape: x.shape, width_mm: x.shape === 'strip' ? r1(x.width) : null, reference: x.reference, outline: plan(x.poly) })),
          building: site.building ? { at: site.building.at.map(r1), angle_deg: r2(site.building.angle) } : null,
          north: sky ? { x: r2(sky.north[0]), y: r2(sky.north[1]), degFromPlanY: r2(Math.atan2(-sky.north[0], sky.north[1]) * 180 / Math.PI) } : null,
          place: sky ? { lat: sky.lat, lon: sky.lon, height_m: r2(sky.elevation) } : null,
          levels: levels.map((l) => ({ name: l.name, elevation_mm: r1(l.elevation) })),
          warnings,
          plot: plotOut(w),
        };
      },
    },
    {
      name: 'site_place_building', group: 'edit', rollbackPreview: true, title: 'Place the building on the site',
      description: 'Puts the building\'s origin at a point of the site and turns it, as the Site tool\'s Place building does; everything in it moves with it. at = [x, y] in millimetres in the SITE\'s own axes (site_describe building.at is in the same axes); angle_deg = degrees counter-clockwise (default 0). Returns the building\'s new place and the walls now over the building line, a servitude or the boundary, with their GlobalIds. Refused without a site outline. One undo step.',
      inputSchema: obj({ at: { ...XY, description: 'The building origin [x, y] in millimetres, in the site\'s own axes.' }, angle_deg: { description: 'Turn of the building in degrees, counter-clockwise (default 0).', type: 'number', minimum: -360, maximum: 360 } }, ['at']),
      run: async (a) => {
        let ed = E(), site = null;
        try { site = readSite(writer(ed)); } catch (e) { site = null; }
        if (!site || site.points.length < 3) throw new Error(NO_SITE + ' Nothing changed.');
        try { await env.apply('place the building on the site', placeBuilding({ at: a.at, angle: a.angle_deg || 0 })); } catch (e) { throw new Error(e?.key ? t(e.key) : String(e?.message || e)); }
        ed = E();
        const w = writer(ed), now = readSite(w), levels = snapshotModel(ed).levels;
        const walls = over(w, levels);
        return { changed: true, building: { at: now.building.at.map(r1), angle_deg: r2(now.building.angle) }, wallsOverLines: walls, ...(walls.length ? {} : { note: 'No wall is over the building line, a servitude or the boundary.' }) };
      },
    },
  ];
}
