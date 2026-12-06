/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Systems cabling add-on (0.13 Track LVS, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The engine and the panel are syscabling/ (a copy of lib/syscabling), with the engines it calls beside it
 * (lowvolt/, network/, elecx/, mep-route/): `node tools/syscabling/sync.mjs`. The IFC model is the file of record: nothing is kept in a side file. Nothing is sent anywhere.
 * Tabs: each lane's tab is its own file in syscabling/ registered in syscabling/tabs-index.js.
 */
import { mountPanel } from './syscabling/panel.js';
import { makeHost } from './host.js';

export function activate(api) {
  const host = makeHost(api);
  const ctx = { api, host, panel: null };
  ctx.tab = api.ui.panelTab({
    id: 'syscabling', title: api.t('syscabling.name'),
    render: (body) => {
      const root = document.createElement('div');
      root.setAttribute('data-sc-root', '');
      body.append(root);
      ctx.panel = mountPanel(root, { id: host.id, t: api.t, storage: api.storage, download, notes: host.notes, levels: host.levels, read: host.read, commit: host.commit, raw: host.raw, rawWrite: host.rawWrite, selectionPoint: host.selectionPoint, selectionGuid: host.selectionGuid, selectGuid: host.selectGuid });
    },
  });
  let later = 0;   // the model changed (an edit by hand, undo, redo, another add-on): read it again once things are quiet, so the panel never shows stale ports
  if (api.model && typeof api.model.onChange === 'function') { try { api.model.onChange(() => { clearTimeout(later); later = setTimeout(() => { try { if (ctx.panel && document.contains(ctx.panel.root)) { ctx.panel.reload(); ctx.panel.draw(); } } catch { /* the tab is gone */ } }, 600); }); } catch { /* an older loader */ } }
  window.ccSyscabling = ctx;   // the tests and a lab pass reach the add-on here
  api.onDeactivate(() => { try { ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccSyscabling === ctx) delete window.ccSyscabling; });
}

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
