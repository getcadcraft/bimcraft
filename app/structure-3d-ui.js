/* SPDX-License-Identifier: Apache-2.0 */
/**
 * structure-3d-ui.js (MW.623): the Structure switch in the 3D view. Show menu › Structure: Off / Fade others / Hide others. What carries
 * load (load-bearing.js structureSet) stays solid; the rest is drawn see-through (fade) or left out (hide), through the viewer's own
 * Isolate. Off shows everything again. It acts when chosen (like Isolate): it is not kept in the file, a new Hide or Isolate replaces it.
 *
 *   mountStructure3d({ ST, ui, status, syncVis, treeView }) → { apply(mode), mode() }
 */
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { structureKeys } from './load-bearing.js';

export function mountStructure3d(ctx) {
  const { ST, ui, status } = ctx;
  let mode = 'off';
  const items = () => [...ui.toolbar.querySelectorAll('[data-vis-structure]')];
  const sync = () => { for (const b of items()) b.setAttribute('aria-checked', b.dataset.visStructure === mode ? 'true' : 'false'); };
  function apply(next) {
    const v = ST.viewer, ed = ST.editor;
    if (!v || ST.mode !== 'ifc' || !ed) { status(t('lb.structure.3d.need')); return false; }
    if (ST.servicesView?.on()) { status(t('svc.structure')); return false; }   // MW.1704: Structure waits while the Services view is on
    if (next === 'off') {
      if (mode !== 'off') { v.vis.showAll(); v.applyVisibility(); ctx.treeView?.sync?.(); ctx.syncVis?.(); }
      mode = 'off'; sync(); status(t('lb.structure.3d.off')); return true;
    }
    const keys = [...structureKeys(new ModelWriter(ed.W, ed.api, ed.mid), ST.model?.keyBase || 0)].filter((k) => typeof k === 'number');
    if (!keys.length) { status(t('lb.structure.3d.none')); return false; }
    v.vis.isolate(keys, { ghost: next === 'fade' });
    v.applyVisibility();
    ctx.treeView?.sync?.(); ctx.syncVis?.();
    mode = next; sync();
    status(t(next === 'fade' ? 'lb.structure.3d.fade' : 'lb.structure.3d.hide', { n: keys.length }));
    return true;
  }
  ui.toolbar.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-vis-structure]');
    if (!b) return;
    apply(b.dataset.visStructure);
    b.closest('details')?.removeAttribute('open');
  });
  if (typeof window !== 'undefined') window.bimcraftStructure3d = { apply, mode: () => mode };   // for tests
  return { apply, mode: () => mode };
}
