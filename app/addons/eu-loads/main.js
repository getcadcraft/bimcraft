/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the European heating and cooling loads add-on (0.12 SU.1979, add-on API 1.4). The same file in every host; the app's own part is
 * host.js. Off until the person switches it on (Settings › Add-ons). The engine, the report and the panel are lib/ (a byte-identical copy of
 * lib/euloads, `node tools/eu-loads/sync.mjs`). Nothing is sent anywhere: the weather year is a file the person picks, or the one the Weather
 * files add-on handed over (globalThis.ccBimcraftWeatherEpw, when that add-on is on).
 */
import { mountPanel } from './lib/panel.js';
import { makeHost } from './host.js';

function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
/** The printable report: a new tab holding the page (no script in it); the person prints from there. A blocked pop-up falls back to a saved file. */
function openReport(name, html) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const win = window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (!win) download(name, html, 'text/html');
  return !!win;
}

export async function activate(api) {
  const host = makeHost(api);
  const ctx = { api, host, panel: null };
  let root = null;
  const panel = () => {
    if (!root) {
      root = document.createElement('div');
      root.setAttribute('data-eul-panel', '');
      ctx.panel = mountPanel(root, { t: api.t, storage: api.storage, download, openReport, host, weatherFromAddon: () => globalThis.ccBimcraftWeatherEpw || null });
    }
    return root;
  };
  api.ui.panelTab({ id: 'eu-loads', title: api.t('eul.tab'), render: (body) => { body.append(panel()); } });
  // a room picked in the model: its loads in Properties
  api.props.section({ label: api.t('eul.name'), fields: (selection) => (ctx.panel ? ctx.panel.fieldsFor(selection) : []) });
  // an edit, Undo or Redo marks the results out of date; another file opened starts over from that drawing's own inputs
  let name = api.model.current()?.name ?? null;
  const off = api.model.onChange(() => {
    if (!ctx.panel || host.writing()) return;
    const now = api.model.current()?.name ?? null;
    if (now !== name) { name = now; ctx.panel.reset(); } else ctx.panel.modelChanged();
  });
  const onYear = () => { if (ctx.panel) ctx.panel.weatherOffered(); };
  globalThis.addEventListener('cc-bimcraft-weather-epw', onYear);
  // MW.350: the design heat load per room is one more entry of the host's Show on the model list (the host offers globalThis.bimcraftLoadsShow)
  const shown = globalThis.bimcraftLoadsShow;
  const rows = () => (ctx.panel && ctx.panel.rowsToSave ? ctx.panel.rowsToSave() : []);
  shown?.register?.({ id: 'eu-design', label: api.t('eul.show.design'), unit: 'W', unitPer: 'W/m²',   // i18n-ignore: unit symbols
    valueOf: (guid, per) => { const r = rows().find((x) => x.guid === guid); return r && Number.isFinite(r.heat) ? (per ? r.heatSpecific : r.heat) : null; } });
  window.ccEuLoads = ctx;   // the tests and a lab pass reach the add-on here
  ctx.open = () => panel();
  api.onDeactivate(() => { try { shown?.unregister?.('eu-design'); off && off(); globalThis.removeEventListener('cc-bimcraft-weather-epw', onYear); ctx.panel && ctx.panel.unmount(); } catch { /* the tab is gone already */ } if (window.ccEuLoads === ctx) delete window.ccEuLoads; });
}
