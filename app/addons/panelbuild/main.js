/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Control panel layout add-on (0.12 EC.2.2, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The engine and the panel are lib/ (a byte-identical copy of lib/cabinet3d plus the form kit
 * lib/panelcheck/ui.js, `node tools/panels/sync.mjs`). Nothing is sent anywhere: the figures stay in this browser unless you save a file.
 */
import { mountPanel } from './lib/panel.js';
import { makeHost } from './host.js';

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function activate(api) {
  const host = makeHost(api);
  const ctx = { api, host, panel: null };
  api.ui.panelTab({
    id: 'panelbuild', title: api.t('panelbuild.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-panelbuild-panel', '');
      body.append(root);
      ctx.panel = mountPanel(root, { t: api.t, storage: api.storage, download, notes: host.notes, devices: host.devices, terminals: host.terminals, drawFront: host.drawFront });
    },
  });
  window.ccPanelBuild = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccPanelBuild === ctx) delete window.ccPanelBuild; });
}
