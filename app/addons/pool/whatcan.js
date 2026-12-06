/* SPDX-License-Identifier: Apache-2.0 */
/**
 * whatcan.js — the Pool generator's entries for the "What can I do here?" bubble (SG-2463; shell: assets/js/app-whatcan.js, dev builds with the "whatcan" flag).
 * The same file in every host (tools/pool/sync.mjs copies it). It registers through window.ccWhatCan when the shell has put it on the page (a build without it: nothing
 * happens). Every entry opens something that already exists: the Pool tab, one of its sections, or one of its own buttons (pressed through the panel's `act`).
 * Pool entries show with nothing selected, or with something of the pool selected (CadCraft: an object on a POOL- layer); with anything else selected they stay
 * out of the list unless nothing else fits.
 */
export function registerWhatCan(ctx) {
  const t = ctx.api.t;
  const W = () => (typeof window !== 'undefined' ? window.ccWhatCan : null);
  const tab = () => ctx.tab || null;
  const wait = (fn, tries = 25) => new Promise((resolve) => { const go = (n) => { const v = fn(); if (v || n <= 0) resolve(v); else setTimeout(() => go(n - 1), 60); }; go(tries); });
  /** Show the Pool tab (BimCraft: its right-panel tab; CadCraft: its panel section), then wait for the panel to exist. */
  async function openPanel() {
    const x = tab();
    try {
      // CadCraft: the add-on's panel section (a body that the shell's fold may have shut); BimCraft: its right-panel tab (a pane that is hidden until its tab is pressed).
      // The control is pressed only when the body is shut, so opening it twice never shuts it again.
      const b = x && x.id ? document.querySelector('[aria-controls="' + x.id + '"]') : null;
      const shut = x && (x.hidden || x.classList.contains('af-collapsed') || !!x.closest('.is-collapsed'));
      if (b && shut) b.click();
      else if (x && typeof x.show === 'function') x.show();
      if (x && x.scrollIntoView) setTimeout(() => { try { x.scrollIntoView({ block: 'nearest' }); } catch { /* none */ } }, 60);
    } catch { /* the tab is already open */ }
    return wait(() => ctx.panel);
  }
  const reveal = (sec) => async () => { const p = await openPanel(); if (p) setTimeout(() => p.reveal(sec), 30); };
  const act = (id) => async () => { const p = await openPanel(); if (p) await p.act(id); };
  const has = (id) => (ctx.host.actions || []).some((a) => a.id === id);
  const poolish = (c) => !c.selection.length || c.selection.some((s) => s && s.kind === 'pool');
  const entries = [
    { id: 'pool.design', module: 'pool', label: t('pool.wc.design.label'), desc: t('pool.wc.design.desc'), keywords: t('pool.wc.design.keywords'), group: t('pool.wc.group.design'), when: poolish, run: reveal('shape') },
    { id: 'pool.guided', module: 'pool', label: t('pool.wc.guided.label'), desc: t('pool.wc.guided.desc'), keywords: t('pool.wc.guided.keywords'), group: t('pool.wc.group.design'), when: poolish,
      needs: () => (typeof window !== 'undefined' && window.ccStepForm ? null : { missing: t('pool.wc.guided.missing'), offer: null }),
      run: async () => { const p = await openPanel(); if (p) setTimeout(() => p.guided(), 30); } },
    { id: 'pool.hydraulics', module: 'pool', label: t('pool.wc.hydraulics.label'), desc: t('pool.wc.hydraulics.desc'), keywords: t('pool.wc.hydraulics.keywords'), group: t('pool.wc.group.water'), when: poolish, run: reveal('water') },
    { id: 'pool.spec', module: 'pool', label: t('pool.wc.spec.label'), desc: t('pool.wc.spec.desc'), keywords: t('pool.wc.spec.keywords'), group: t('pool.wc.group.water'), when: poolish,
      needs: () => (ctx.panel && ctx.panel.result && !ctx.panel.result().spec ? { missing: t('pool.wc.spec.missing'), offer: { label: t('pool.wc.spec.offer'), run: () => { const b = document.querySelector('[data-settings-open]'); if (b) b.click(); } } } : null),
      run: reveal('spec') },
    { id: 'pool.equipment', module: 'pool', label: t('pool.wc.equipment.label'), desc: t('pool.wc.equipment.desc'), keywords: t('pool.wc.equipment.keywords'), group: t('pool.wc.group.report'), when: poolish, run: reveal('result') },
    { id: 'pool.csv', module: 'pool', label: t('pool.wc.csv.label'), desc: t('pool.wc.csv.desc'), keywords: t('pool.wc.csv.keywords'), group: t('pool.wc.group.report'), when: poolish, run: act('csv') },
    { id: 'pool.report', module: 'pool', label: t('pool.wc.report.label'), desc: t('pool.wc.report.desc'), keywords: t('pool.wc.report.keywords'), group: t('pool.wc.group.report'), when: poolish, run: act('md') },
    { id: 'pool.draw', module: 'pool', label: t('pool.wc.draw.label'), desc: t('pool.wc.draw.desc'), keywords: t('pool.wc.draw.keywords'), group: t('pool.wc.group.drawing'), when: (c) => poolish(c) && has('draw'), run: act('draw') },
    { id: 'pool.place', module: 'pool', label: t('pool.wc.place.label'), desc: t('pool.wc.place.desc'), keywords: t('pool.wc.place.keywords'), group: t('pool.wc.group.drawing'), when: (c) => poolish(c) && has('place'),
      needs: () => { try { const lv = ctx.api.model && typeof ctx.api.model.levels === 'function' ? ctx.api.model.levels() : null; return lv && !lv.length ? { missing: t('pool.bim.nolevel'), offer: null } : null; } catch { return null; } }, run: act('place') },
    { id: 'pool.ifc', module: 'pool', label: t('pool.wc.ifc.label'), desc: t('pool.wc.ifc.desc'), keywords: t('pool.wc.ifc.keywords'), group: t('pool.wc.group.drawing'), when: poolish, run: act('ifc') },
  ];
  let off = null;
  const go = () => { const w = W(); if (!w || off) return !!off; off = w.register(entries, { moduleLabel: t('pool.wc.module') }); return true; };
  if (!go()) addEventListener('cc-whatcan-ready', go, { once: true });
  return () => { removeEventListener('cc-whatcan-ready', go); if (off) { off(); off = null; } };
}
