/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sitelink-bim-props.js — linked site objects in BimCraft's Properties panel and on the plan (0.13 FX.720, lane site-link). No own DOM: it is an extension of the
 * model UI (A.extend), the way res-ui.js adds its kinds.
 *
 *   mountSiteProps({ A, book, ed, owned, t, UNIT_MM }) → { pickGuid(key) }
 *   Properties: a picked linked element shows who owns it ("Made in CivilCraft: edit it there"), its state, and the parameters BimCraft may change:
 *     wall: thickness, top at the start (topA) and at the end (topB);  lot: region and angle.  Each edit is a change request (owned.ask), never an edit here.
 *   Plan: an amber dashed outline on every object with a change waiting for the owner ("changed here").
 * The values shown are read from the element's own property sets (CadCraft_RetainingWall, CadCraft_Parking), so a reopened file shows them too.
 */
import { ModelWriter } from './model-write.js';
import { val, apply4, inv4 } from './ifc-util.js';
import { REGIONS, ANGLES } from './sitelink-bim-card.js';

export const AMBER = '#e69b00';

export function mountSiteProps({ A, extend, book, ed, owned, lastData, t, UNIT_MM }) {
  const writer = () => { const e = ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const rowOf = (key) => {
    const e = ed(); if (!e) return null;
    const id = key - A().kb();
    let guid = null;
    try { guid = val(e.api.GetLine(e.mid, id, false)?.GlobalId); } catch { return null; }
    return guid ? book().list().find((r) => r.local === guid) || null : null;
  };
  const kOf = () => UNIT_MM[book().meta.units] || 1000;
  const psetOf = (row, name) => { const w = writer(); const id = w && w.productByGuid(row.local); return id == null ? null : w.readPset(id, name); };

  function props(items, kit) {
    if (items.length !== 1) return null;
    const row = book().get(items[0].row), k = kOf(), w = writer();
    if (!row || !w) return null;
    const { field, lenInput, select, el } = kit, ask = (set) => owned.ask(row.id, set);
    field(t('sl.p.owner', { app: t('sl.b.civil') }), el('span', { 'data-sl-owner': '' }, t('sl.p.editthere', { app: t('sl.b.civil') })));
    field(t('sl.p.state'), el('span', { 'data-sl-pstate': row.state }, t('sl.b.state.' + row.state) + (row.state === 'conflict' ? ' (' + (row.pending?.problem || '') + ')' : '')));
    if (row.kind === 'wall') {
      const ps = psetOf(row, 'CadCraft_RetainingWall');
      if (ps) {
        field(t('model.prop.thickness'), lenInput(Number(ps.Thickness) * w.unitMm, 'data-sl-thickness', (mm) => ask({ thickness: mm / k }), { min: 10 }));
        field(t('sl.p.topa'), lenInput(Number(ps.TopA) * w.unitMm, 'data-sl-topa', (mm) => ask({ topA: mm / k }), { any: true }));
        field(t('sl.p.topb'), lenInput(Number(ps.TopB) * w.unitMm, 'data-sl-topb', (mm) => ask({ topB: mm / k }), { any: true }));
      }
    } else if (row.kind === 'lot') {
      const ps = psetOf(row, 'CadCraft_Parking');
      if (ps) {
        const cur = String(ps.Region);
        field(t('sl.p.region'), select(REGIONS.map((r) => [r, t('sl.b.region.' + r)]), cur, 'data-sl-region', (v) => ask({ region: v })));
        field(t('sl.p.angle'), select(ANGLES.map((a) => [String(a), a + '°']), String(Math.round(Number(ps.Angle))), 'data-sl-angle', (v) => ask({ angle: Number(v) })));
      }
    }
    return { title: t('sl.b.kind.' + row.kind) };
  }

  /** The amber outlines as plan polygons (world mm → the level's plan): for the plan and for tests. */
  function amber() {
    const out = [], w = writer(), lvl = A().S.level;
    if (!w) return out;
    const M = lvl != null ? w.storeyWorld(lvl) : null, Mi = M ? inv4(M) : null, k = kOf();
    const toPlan = (x, y) => { if (!Mi) return [x, y]; const q = apply4(Mi, x, y, 0); return [q[0], q[1]]; };
    for (const r of book().list()) {
      if (r.state !== 'changed-here') continue;
      const d = lastData.get(r.id);
      if (!d) continue;
      const ring = r.kind === 'wall' ? [...d.path, ...d.outer.slice().reverse()] : r.kind === 'lot' ? d.boundary : null;
      if (ring && ring.length >= 3) out.push({ id: r.id, poly: ring.map(([x, y]) => toPlan(x * k, y * k)) });
    }
    return out;
  }
  /** Amber dashed outlines (plan) for objects whose change is waiting for the owner. */
  function scene(sc) {
    for (const a of amber()) {
      const P = a.poly;
      sc.symbols.push({ key: null, dashed: P.map((p, i) => [p[0], p[1], P[(i + 1) % P.length][0], P[(i + 1) % P.length][1]]), poly: P, roof: true, color: AMBER });
    }
  }
  extend({
    pick(key) { const row = rowOf(key); return row && row.kind !== 'ground' ? { kind: 'sitelinked', row: row.id, guid: row.local, label: t('sl.b.kind.' + row.kind) } : null; },
    props(items, kit) { return items.every((x) => x.kind === 'sitelinked') ? props(items, kit) : null; },
    scene,
  });
  return { rowOf, amber, props };
}
