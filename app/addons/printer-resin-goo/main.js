/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Elegoo GOO file for resin printing (roadmap RSN.2/RSN.3; docs/0.9-RESIN-STAGE.md). It adds the writer to window.ccResinFormats, which the Resin card lists for the printers that use it.
 * rs-goo.js is lib/printresin's copy (node tools/printresin/sync.mjs).
 */
import { GOO, writeGoo } from './rs-goo.js';
import { readGoo } from './rs-goo-read.js';

/**
 * Opening a file of this kind (roadmap CVT.3): ModelCraft hands a dropped or picked file to the importer registered for its extension (api.files.importer); this one reads it and
 * shows it in the Resin slicer add-on's viewer (window.ccResin.view): the print settings, the preview picture and a layer slider. Other apps do not open these files.
 */
const bytesOf = async (f) => (typeof f.bytes === 'function' ? new Uint8Array(await f.bytes()) : new Uint8Array(await f.arrayBuffer()));
function offerOpen(api, id, extensions, parse) {
  if (api.app.slug !== 'modelcraft' || !api.files) return;
  api.files.importer({ id, label: api.t('open'), extensions, read: async (file) => {
    const view = window.ccResin && window.ccResin.view;
    if (!view) throw new Error(window.ccResin?.t ? window.ccResin.t('rv.needcore') : 'Turn on the Resin slicer add-on to look inside resin files.');   // i18n-ignore: only when the core add-on is off
    const bytes = await bytesOf(file);
    const info = await parse(bytes, file.name);
    view(info, { name: file.name, size: bytes.length });
    return { message: window.ccResin.t('rv.opened', { file: file.name, n: info.layers, format: info.format.toUpperCase() + (info.version ? ' ' + info.version : '') }) };
  } });
}

export function activate(api) {
  const def = { ...GOO, write: writeGoo, t: (k, v) => api.t(k, v) };
  (window.ccResinFormats ||= []).push(def);
  dispatchEvent(new Event('cc-print-slicers'));
  offerOpen(api, 'goo-open', ['.goo'], (b) => readGoo(b));
  api.onDeactivate(() => {
    const at = window.ccResinFormats.indexOf(def);
    if (at >= 0) window.ccResinFormats.splice(at, 1);
    dispatchEvent(new Event('cc-print-slicers'));
  });
}
