/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-mass-ui.js — a building mass from CivilCraft in Properties (0.7 LC.1 B2, session `massing`), through model-ui.js
 * `extend()`: a picked mass proxy shows its study numbers (use, floors, floor height, footprint, gross floor area, how it sits on
 * the slope, parcel) and a "Develop this mass" button, which makes levels' walls and floors in one undo step (model-site-mass.js).
 * Mounted next to mountSite in bimcraft.js. Test hook: window.bimcraftMass = { state, api, read }.
 */
import { readMasses, developMass } from './model-site-mass.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, fmtArea } from './model-units.js';
import { el } from './ui-util.js';
import { massFacesPanel } from './mass-link-ui.js';   // 0.15 MW.694: walls, floors and roof on the faces

export function mountSiteMass(modelUi) {
  const R = { masses: [] };
  let A = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  function read() {
    try { R.masses = A.ed() ? readMasses(W()) : []; } catch (e) { R.masses = []; }
  }
  const sqm = (v) => fmtArea(v * 1e6, A.units());   // a pset area is in square metres; fmtArea takes square millimetres
  A = modelUi.extend({
    classes: /^IfcBuildingElementProxy$/,
    pick(key) {
      // the plan (Draw) is not always on: a pick the list does not know is looked up in the model itself
      const k = A.kb();
      let m = R.masses.find((x) => k + x.id === key);
      if (!m) { read(); m = R.masses.find((x) => k + x.id === key); }
      return m ? { kind: 'sitemass', guid: m.guid, label: t('mass.label', { name: m.name }) } : null;
    },
    props(items, kit) {
      const m = items.length === 1 ? R.masses.find((x) => x.guid === items[0].guid) : null;
      if (!m) return null;
      const row = (label, value, attr) => kit.rows.push(el('dt', {}, label), el('dd', attr ? { [attr]: '' } : {}, value));
      const F = kit.len || ((mm) => fmtLen(mm, A.units()));   // 0.13 MU.3: the volume's own units
      if (m.use) row(t('mass.use'), m.use);
      row(t('mass.floors'), t('mass.floors.v', { n: m.floors, h: F(m.floorHeight) }), 'data-mass-floors');
      row(t('mass.footprint'), sqm(m.footprint));
      row(t('mass.gfa'), sqm(m.gfa), 'data-mass-gfa');
      if (m.base) row(t('mass.base'), t('mass.base.' + m.base));
      if (m.parcel) row(t('mass.parcel'), m.parcel);
      if (m.neighbor) {
        row(t('nearby.height'), F(m.height) + (m.heightFrom && m.heightFrom !== 'source' ? ' ' + t('nearby.from.' + (m.heightFrom === 'levels' ? 'levels' : 'assumed')) : ''), 'data-mass-height');
        if (m.source) row(t('nearby.source'), m.source);
      }
      // MW.966: a city model's attributes, as the file gave them
      if (m.attrs) { kit.rows.push(el('dt', { className: 'bc-mp-wide' }, el('b', {}, t('mass.city'))), el('dd', { className: 'bc-mp-wide' }, '')); for (const [k, v] of Object.entries(m.attrs)) if (v !== null && v !== undefined && v !== '') row(k, String(v), 'data-mass-attr'); }
      // 0.15 MW.695: a flat roof on request (ticked for a neighbor building, which arrives with nothing else)
      const roof = el('input', { type: 'checkbox', 'data-mass-roof': '' });
      roof.checked = !!m.neighbor;
      const go = kit.button(t('mass.develop'), 'data-mass-develop', () => {
        const o = developMass({ guid: m.guid, roof: !!roof.checked });
        let failed = false;
        A.commit(o, { label: t('mass.develop.label', { name: m.name }), verb: t('mass.verb'), onError: (e, why) => { failed = true; A.host.status(why, true); } });
        if (!failed && m.cage && o.info.walls !== undefined) A.host.status(t('massopt.free.developed', { name: m.name, ...o.info }) + (o.info.leaning ? ' ' + t('massopt.free.leaning', { n: o.info.leaning }) : ''));
      });
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, el('label', {}, roof, ' ', m.roofKind ? t('mass.develop.roofkind', { kind: t('gen.roof.' + m.roofKind).toLocaleLowerCase() }) : t('mass.develop.roof'))));
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, go, ' ', el('span', { className: 'bc-sub' }, t('mass.develop.note'))));
      // MW.1366: freeform editing, the same as in the option list
      if (!m.neighbor && window.bimcraftMassOptions) {
        const free = kit.button(t(m.cage ? 'massopt.free.edit' : 'massopt.free.make'), 'data-mass-freeform', () => window.bimcraftMassOptions.freeform(m.guid));
        kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide' }, free));
      }
      // 0.15 MW.694: elements on the faces; the mass stays, and they can follow it
      const holder = el('dd', { className: 'bc-mp-wide' });
      const draw = () => holder.replaceChildren(massFacesPanel({ writer: () => (A.ed() ? W() : null), status: (x, bad) => A.host.status(x, bad), redraw: draw,
        run: (o, label, done) => {
          let failed = false;
          A.commit(o, { label, verb: t('mass.verb'), onError: (e, why) => { failed = true; A.host.status(why, true); } });
          if (!failed) { done(); draw(); }
        } }, m.guid));
      draw();
      kit.rows.push(el('dt', { className: 'bc-mp-wide' }, ''), holder);
      return { title: t('mass.title') };
    },
    refresh() { read(); },
  });
  if (typeof window !== 'undefined') window.bimcraftMass = { state: R, get api() { return A; }, read };   // for tests
  return { state: R };
}
