/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Fluid power 3D add-on (FX.766). The same file in every host; the app's own part is host.js (the adapter),
 * the geometry and tables are lib/ (a copy of lib/fluidpower3d, `node tools/fluidpower3d/sync.mjs`). Off until switched on
 * (Settings > Add-ons). BimCraft has the 3D model and the tab; CadCraft has the diagram side (send the circuit, see what 3D has that the diagram lacks).
 * Nothing is sent anywhere outside this browser. A drafting aid, not an engineering approval.
 */
import { makeHost } from './host.js';
import { mountPanel } from './ui/panel.js';
import { activateCad } from './ui/cadpanel.js';

export function activate(api) {
  const host = makeHost(api);
  if (host.kind === 'cadcraft') { activateCad(api, host); return; }
  let source = null;
  try { if (api.problems && typeof api.problems.available === 'function' && api.problems.available()) source = api.problems.source({ id: 'fluidpower3d', kind: 'engine', label: api.t('fp3d.name') }); } catch { source = null; }
  const ctx = { api, host, panel: null };
  api.ui.panelTab({
    id: 'fluidpower3d', title: api.t('fp3d.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-fp3d-panel', '');
      body.append(root);
      ctx.panel = mountPanel(root, { api, host, problems: source });
    },
  });
  window.ccFluid3d = ctx;
  api.onDeactivate(() => { try { ctx.host.dispose && ctx.host.dispose(); } catch { /* */ } if (window.ccFluid3d === ctx) delete window.ccFluid3d; });
}
