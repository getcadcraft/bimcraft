/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Chitubox family of resin files, CBDDLP and CTB versions 2 to 5 (roadmap RSN.6, RSN.10; docs/0.9-RESIN-STAGE.md). It adds both writers to window.ccResinFormats. CBDDLP and CTB v2 are written from one published
 * format document; CTB v3 to v5 (rs-ctb3.js) from a specification (docs/resin-formats/ctb-v3-v5-SPEC.md) by a builder who saw nothing else. rs-cbddlp.js and rs-ctb.js are lib/printresin's copies
 * (node tools/printresin/sync.mjs).
 */
import { CBDDLP, writeCbddlp } from './rs-cbddlp.js';
import { CTB, writeCtb } from './rs-ctb.js';
import { CTB3, writeCtb3 } from './rs-ctb3.js';
import { readCtb } from './rs-ctb-read.js';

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
  const t = (k, v) => api.t(k, v);
  const defs = [{ ...CBDDLP, write: writeCbddlp, t }, { ...CTB, write: writeCtb, t }, { ...CTB3, write: writeCtb3, t }];
  for (const d of defs) (window.ccResinFormats ||= []).push(d);
  dispatchEvent(new Event('cc-print-slicers'));
  offerOpen(api, 'chitu-open', ['.ctb', '.cbddlp', '.photon'], (b) => readCtb(b));
  api.onDeactivate(() => {
    for (const d of defs) { const at = window.ccResinFormats.indexOf(d); if (at >= 0) window.ccResinFormats.splice(at, 1); }
    dispatchEvent(new Event('cc-print-slicers'));
  });
}
