/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Low-voltage calculation add-on (0.12 EC.12 and EC.5, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The engine and the panel are lib/ (a byte-identical copy of lib/lowvolt), with
 * network/ (lib/network) and elecx/ (lib/elecx, the exchange format) beside it: `node tools/lowvolt/sync.mjs`. Nothing is sent anywhere.
 */
import { mountPanel } from './lib/panel.js';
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
  let source = null;
  try { if (api.problems && typeof api.problems.source === 'function') source = api.problems.source({ id: 'lowvolt', label: api.t('lowvolt.name') }); } catch { source = null; }
  const ctx = { api, host, panel: null };
  api.ui.panelTab({
    id: 'lowvolt', title: api.t('lowvolt.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-lv-panel', '');
      body.append(root);
      ctx.panel = mountPanel(root, { id: host.id, t: api.t, storage: api.storage, download, problems: source, actions: host.actions, notes: host.notes, ownData: { store: ownDataStore(api) } });
    },
  });
  // the host's command (BimCraft: Building demand): the panel tab, then the section
  if (host.command && api.commands && typeof api.commands.add === 'function') {
    try {
      api.commands.add(host.command.name, () => {
        document.querySelector('[data-rtab="addon-lowvolt-lowvolt"], [data-panel-tab="addon-lowvolt-lowvolt"]')?.click();
        setTimeout(() => ctx.panel && ctx.panel.openSection(host.command.section), 50);
      }, { label: host.command.label });
    } catch (e) { api.log && api.log('command not added', e); /* i18n-ignore */ }
  }
  window.ccLowvolt = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccLowvolt === ctx) delete window.ccLowvolt; });
}
