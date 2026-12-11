/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the RF and high-speed add-on (0.12 EC.8, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings, Add-ons). The engine and the panel are lib/ (a byte-identical copy of lib/rf, `node tools/rf/sync.mjs`).
 * Nothing is sent anywhere: files are read and written in the page.
 */
import { mountPanel } from './lib/panel.js';
import { mountWifi } from './lib/wifipanel.js';
import { makeHost } from './host.js';
import { ownDataStore } from './owndata/host.js';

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
    id: 'rf', title: api.t('rf.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-rf-root', '');
      body.append(root);
      if (host.wifi) { ctx.wifi = mountWifi(root, { t: api.t, wifi: host.wifi }); return; }   // 0.14 MW.431: BimCraft shows the Wi-Fi coverage of a level
      ctx.panel = mountPanel(root, { t: api.t, storage: api.storage, download, actions: host.actions, notes: host.notes, readWalls: host.readWalls, readBuildings: host.readBuildings, ownData: { store: ownDataStore(api) } });
    },
  });
  window.ccRf = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); ctx.wifi && ctx.wifi.unmount(); } catch { /* the tab is gone already */ } if (window.ccRf === ctx) delete window.ccRf; });
}
