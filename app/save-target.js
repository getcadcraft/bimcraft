/* SPDX-License-Identifier: Apache-2.0 */
/**
 * save-target.js — a file asked for once and written again and again (MW.969: api.app.saveTarget). Desktop: the save dialog,
 * then the same path; a browser with a save dialog: the chosen file is replaced; any other browser: a download each time.
 * saveTarget(host, { name, mime }) → { name, how: 'written' | 'downloaded', write(data) → Promise<void> } | null (cancelled)
 */
const toBlob = (data, mime) => (data instanceof Blob ? data : new Blob([data], { type: mime }));

export async function saveTarget(host, { name, mime = 'application/octet-stream' }, win = globalThis) {
  const ext = /\.[a-z0-9]{1,8}$/i.exec(name)?.[0] || '';
  if (host?.desktop) {
    const path = await host.desktop.saveDialog({ defaultPath: name, filters: ext ? [{ name: ext.slice(1).toUpperCase(), extensions: [ext.slice(1)] }] : [] });
    if (!path) return null;
    return { name: String(path).split(/[\\/]/).pop(), how: 'written', write: async (data) => { await host.desktop.writeFile(path, new Uint8Array(await toBlob(data, mime).arrayBuffer())); } };
  }
  if (typeof win.showSaveFilePicker === 'function') {
    let handle = null;
    try { handle = await win.showSaveFilePicker({ suggestedName: name, ...(ext ? { types: [{ accept: { [mime.split(';')[0]]: [ext] } }] } : {}) }); }
    catch (e) { if (e?.name === 'AbortError') return null; handle = null; }   // not asked from a click: download instead
    if (handle) return { name: handle.name, how: 'written', write: async (data) => { const w = await handle.createWritable(); await w.write(toBlob(data, mime)); await w.close(); } };
  }
  return { name, how: 'downloaded', write: async (data) => { host.download(data, name, mime); } };
}
