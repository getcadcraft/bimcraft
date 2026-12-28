/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-views.js (MW.760): the sun's shadow for each elevation and section of the set, from the model's solids.
 *   viewSun({ A, model }) → (view, { key, M, dir, skip, sig, line }) → view
 *       view = res-views.js projectView's (made for this call), key = 'elevation:<ref>' | 'section:<ref>' (the view's Sun shadows switch),
 *       M = viewer → the view's level plan, skip = element keys the view leaves out, sig = what else the view depends on,
 *       line = a section's { o, depth, jog } (none for an elevation).
 *       Adds view.sunAt(when | null) → { loops, tone, down, date, minutes, alt, az, tooBig } | null (no place, or the outline kernel is not
 *       loaded yet) and, with the view's switch on, view.sunShadow. The sheets, the PDF, the view on screen and the study all read these.
 * The geometry is sun-shadows-faces.js. Clear glass (a see-through surface) throws no shadow: the sun goes through it.
 */
import { modelTriangles } from './res-views.js';
import { sunView, sunTime } from './sun-shadows-state.js';
import { sunAtLocal } from './sun-shadows.js';
import { faceShadows } from './sun-shadows-faces.js';
import { NOT_SOLID } from './sun-shadows-solids.js';
import { jogSpans } from './section-jog-view.js';

const cache = new WeakMap();   // model → Map(what a result depends on → loops)

const flatten = (els, levelZ = 0) => {
  let n = 0;
  for (const e of els) if (!NOT_SOLID.test(e.cls)) n += e.tris.length;
  const out = new Float64Array(n);
  let o = 0;
  for (const e of els) if (!NOT_SOLID.test(e.cls)) { out.set(e.tris, o); o += e.tris.length; }
  return out;
};

export function viewSun({ A, model }) {
  const made = new Map();   // M and what is left out → { receivers, casters }, for this run over the set
  const solids = (M, skip) => {
    const tag = M.join(',') + '|' + [...skip].join(',');
    let s = made.get(tag);
    if (!s) {
      const opaque = { ...model, classOf: model.classOf, keyBase: model.keyBase, batches: (model.batches || []).filter((b) => !(b.color?.[3] < 0.99)) };
      made.set(tag, s = { receivers: flatten(modelTriangles(model, M, { skip })), casters: flatten(modelTriangles(opaque, M, { skip })) });
    }
    return s;
  };
  return (view, { key, M, dir, skip = new Set(), sig = '', line = null }) => {
    if (!view?.bounds || !dir) return view;
    const sunAt = (when) => {
      const site = A.sunSiteHere?.(), kernel = A.sunKernel?.();
      if (!site) return null;
      const t = when || sunTime(key), sun = sunAtLocal(site, t.date, t.minutes);
      if (sun.bad) return null;
      const out = { loops: [], tone: sunView(key).tone, down: !sun.up, date: t.date, minutes: t.minutes, alt: sun.alt, az: sun.az, tooBig: false };
      if (!sun.up) return out;
      if (!kernel) return null;
      const b = view.bounds, near = line ? line.o[0] * dir[0] + line.o[1] * dir[1] : -Infinity;
      const id = JSON.stringify([key, sig, sun.dir.map((v) => v.toFixed(6)), M.map((v) => +v.toFixed(3)), dir, near, line?.depth || 0, line?.jog?.points || null, b.x0, b.y0, b.x1, b.y1, model.modelID, model.triangles, skip.size]);
      let byId = cache.get(model);
      if (!byId) cache.set(model, byId = new Map());
      let got = byId.get(id);
      if (!got) {
        const { receivers, casters } = solids(M, skip);
        const cuts = [...(view.cuts || []), ...(view.fadedCuts || []), ...(view.demoCuts || [])].flatMap((c) => c.loops || []);
        const far = (from) => (line?.depth > 0 ? from + line.depth : Infinity);
        if (line?.jog?.points) {   // a jogged line: piece by piece, each cut at its own start and moved where its piece stands
          got = { loops: [], tooBig: false };
          for (const sp of jogSpans(line.jog, dir)) {
            const from = sp.a[0] * dir[0] + sp.a[1] * dir[1];
            const back = cuts.map((l) => (Array.isArray(l[0]) ? l.map((p) => [p[0] - sp.shift, p[1]]) : l.map((v, i) => (i % 2 ? v : v - sp.shift))));
            const r = faceShadows(kernel, { receivers, casters, sun, dir, cuts: back, near: from, far: far(from), box: { x0: sp.lo, x1: sp.hi, y0: b.y0, y1: b.y1 } });
            got.loops.push(...r.loops.map((l) => l.map((p) => [p[0] + sp.shift, p[1]])));
            got.tooBig = got.tooBig || r.tooBig;
          }
        } else got = faceShadows(kernel, { receivers, casters, sun, dir, cuts, near, far: far(near), box: b });
        if (byId.size > 200) byId.clear();
        byId.set(id, got);
      }
      out.loops = got.loops; out.tooBig = got.tooBig;
      return out;
    };
    view.sunAt = (when = null) => { try { return sunAt(when); } catch (e) { console.warn('sun shadows: ' + (e?.message || e)); return null; } };   // i18n-ignore: a console note; the view draws without the shadow
    if (sunView(key).on) view.sunShadow = view.sunAt();
    return view;
  };
}
