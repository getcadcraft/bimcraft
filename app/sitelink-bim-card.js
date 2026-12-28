/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sitelink-bim-card.js — the round trip in BimCraft's Site link card (0.13 FX.720 P6, lane site-link): send the objects BimCraft owns (buildings, site
 * outline, terrain regions), ask CivilCraft for a change to a wall or a lot (the allowed parameters only), see a refusal, restore a lost change.
 *
 *   createOwned(env) → { sendMine(), controls(row, data) → element | null, restore(id), nextRev() }
 *     env = { el, t, store, channel, book() → SiteBook, ed() → editor, status, redraw() }
 */
import { lenBox } from './render/len-box.js';
import { boxReader } from './model-units.js';
import * as SL from './sitelink.js';
import { ModelWriter } from './model-write.js';
import { packageFromModel, changeFor } from './sitelink-bim-out.js';

export const REGIONS = ['us', 'uk', 'uk-surrey', 'au', 'eu'], ANGLES = [90, 75, 60, 45, 30];

export function createOwned(env) {
  const { el, t, store, channel, status } = env;
  const words = (e) => (e && e.code ? t(e.code, e.vars) : String((e && e.message) || e));
  const nextRev = () => {
    const key = 'bimcraft.sitelink.rev.' + env.book().meta.link;
    let n = 0;
    try { n = Number(localStorage.getItem(key)) || 0; } catch { /* this visit only */ }
    n = Math.max(n, Math.floor(Date.now() / 1000) - 1.7e9) + 1;
    try { localStorage.setItem(key, String(n)); } catch { /* this visit only */ }
    return n;
  };
  /** Publish BimCraft's own objects as a package (owner bimcraft) on the link. → the count, or 0 when there is nothing or no link. */
  async function sendMine({ quiet = false } = {}) {
    const book = env.book(), ed = env.ed();
    if (!ed || !book.meta.link) return 0;
    try {
      const objects = packageFromModel(new ModelWriter(ed.W, ed.api, ed.mid), book.meta);
      if (!objects.length) { if (!quiet) status(t('sl.b.nothing'), true); return 0; }
      const pkg = SL.makePackage({ link: book.meta.link, rev: nextRev(), from: 'bimcraft', units: book.meta.units, origin: book.meta.origin, objects });
      await SL.publish(store, channel, pkg);
      if (!quiet) status(t('sl.b.sentmine', { n: objects.length, app: t('sl.b.civil') }), false, true);
      return objects.length;
    } catch (e) { status(t('sl.b.sendfail', { error: words(e) }), true); return 0; }
  }
  async function ask(id, set) {
    try {
      const change = changeFor(env.book(), id, set);
      await SL.sendChange(store, channel, change);
      env.persist?.();
      status(t('sl.b.asked', { app: t('sl.b.civil') }), false, true);
    } catch (e) { status(t('sl.b.sendfail', { error: words(e) }), true); }
    env.redraw();
  }
  async function restore(id) {
    const ch = env.book().restore(id);
    if (!ch) return;
    try { const c = changeFor(env.book(), id, ch.set); await SL.sendChange(store, channel, c); env.persist?.(); status(t('sl.b.asked', { app: t('sl.b.civil') }), false, true); } catch (e) { status(t('sl.b.sendfail', { error: words(e) }), true); }
    env.redraw();
  }
  /** The parameters BimCraft may change on one linked object, as small controls (null for kinds with none). `data` = the object's data in its last package. */
  function controls(row, data) {
    if (!data) return null;
    const kind = row.kind, id = row.id;
    if (kind === 'wall') {
      const inp = el('input', { type: 'number', step: 'any', min: '0', value: String(data.thickness), className: 'form-control form-control-sm', 'data-sl-wall-thickness': true, style: 'width:6rem' });
      lenBox(inp, { read: boxReader(t), unit: 'mm', refuse: (why) => { inp.title = why; } });   // MW.1780
      return el('span', { className: 'd-inline-flex gap-1 align-items-center' }, el('label', {}, t('sl.b.wall.thickness') + ' '), inp,
        el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-sl-ask': true, onClick: () => { const v = Number(inp.value); if (v > 0) ask(id, { thickness: v }); } }, t('sl.b.ask', { app: t('sl.b.civil') })));
    }
    if (kind === 'lot') {
      const region = el('select', { className: 'form-select form-select-sm', 'data-sl-lot-region': true, style: 'width:auto' }, ...REGIONS.map((r) => el('option', { value: r, selected: r === data.opts.region }, t('sl.b.region.' + r))));
      const angle = el('select', { className: 'form-select form-select-sm', 'data-sl-lot-angle': true, style: 'width:auto' }, ...ANGLES.map((a) => el('option', { value: String(a), selected: a === data.opts.angle }, a + '°')));
      return el('span', { className: 'd-inline-flex gap-1 align-items-center flex-wrap' }, region, angle,
        el('button', { type: 'button', className: 'btn-line btn-xs-cc', 'data-sl-ask': true, onClick: () => ask(id, { region: region.value, angle: Number(angle.value) }) }, t('sl.b.ask', { app: t('sl.b.civil') })));
    }
    return null;
  }
  return { sendMine, controls, restore, ask, nextRev };
}
