/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the WaterWorks add-on in BimCraft, CadCraft and SuperCad Studio (0.12 WN.16, add-on API 1.4). The same file in every host; the app's own part is host.js.
 * Off until the person switches it on (Settings › Add-ons). The solver is CivilCraft's water.js (lib/solver/, a byte copy: there is exactly ONE solver), the engine is
 * lib/ (a byte copy of lib/waternet), the panel (panel.js, studies.js) is CivilCraft's own; hostpanel.js adds the Network fold. Nothing is sent anywhere.
 * Nobody edits a copy: `node tools/waternet-engine/hosts/sync.mjs`.
 */
import * as WN from './lib/index.js';
import * as water from './lib/solver/water.js';
import * as HN from './lib/hosts/hostnet.js';
import { mountPanel } from './panel.js';
import { mountHostPanel } from './hostpanel.js';
import { makeHost } from './host.js';
import { ensureStyle, removeStyle, el } from './ui.js';

export async function activate(api) {
  WN.configure(water);
  ensureStyle();
  const host = makeHost(api);
  /** The network the panel works on: read from the host's objects, or an imported EPANET file, or an empty one. */
  const net = { water: null, units: host.defaultUnits(), source: null, report: null, result: null, mapping: host.mapping || '', undo: [], listeners: new Set() };
  const changed = () => { for (const f of net.listeners) { try { f(); } catch { /* a panel that is gone */ } } };
  const ctx = {
    api, WN, HN, t: api.t, water, host, net, changed,
    parcelArea: () => null,
    units: () => net.units,
    model: () => net.water,
    /** The shape CivilCraft's panel expects (project().state.water, project().change(label, fn)): here the network lives in `net`, and a change is one step of the panel's own Undo. */
    project: () => ({
      state: { water: net.water, parcels: [], units: net.units },
      change(label, fn) {
        const draft = { water: structuredClone(net.water), parcels: [], units: net.units };
        fn(draft);
        net.undo.push({ label, water: net.water });
        net.water = draft.water; net.result = null;
        changed();
      },
    }),
  };
  api.ui.panelTab({
    id: 'waterworks', title: api.t('wn.name'),
    render: (body) => {
      const root = el('div', { className: 'wn-panel', 'data-wn-panel': '' });
      body.append(root);
      mountPanel(ctx, root);
      root.prepend(mountHostPanel(ctx));
    },
  });
  window.ccWaterworks = ctx;   // the tests and the lab pass reach the add-on here
  api.onDeactivate(() => { removeStyle(); if (window.ccWaterworks === ctx) delete window.ccWaterworks; });
}
