/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Anycubic Photon Workshop files PWMX and PWS (roadmap RSN.11; docs/0.9-RESIN-STAGE.md). It adds both writers to window.ccResinFormats. Written from a specification
 * (docs/resin-formats/anycubic-pwmx-SPEC.md) by a builder who saw nothing else. rs-pwmx.js is lib/printresin's copy (node tools/printresin/sync.mjs).
 */
import { PWMX, PWS, writePwmx, writePws } from './rs-pwmx.js';
import { readPwmx } from './rs-pwmx-read.js';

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
  const defs = [{ ...PWMX, write: writePwmx, t }, { ...PWS, write: writePws, t }];
  for (const d of defs) (window.ccResinFormats ||= []).push(d);
  dispatchEvent(new Event('cc-print-slicers'));
  offerOpen(api, 'anycubic-open', ['.pwmx', '.pws', '.pwms', '.pwma', '.pw0', '.pwx'], (b, name) => readPwmx(b, { ext: /\.pws$/i.test(name) ? 'pws' : 'pwmx' }));
  api.onDeactivate(() => {
    for (const d of defs) { const at = window.ccResinFormats.indexOf(d); if (at >= 0) window.ccResinFormats.splice(at, 1); }
    dispatchEvent(new Event('cc-print-slicers'));
  });
}
