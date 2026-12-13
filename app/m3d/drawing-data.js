/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-data.js — what an imported DWG or DXF tells about a group (0.14 MW.389). DOM-free: tools/modelcraft-test/test-drawing-data.mjs runs it.
 *
 * A group made from a drawing's block insert carries `drawing = {layer, block, handle, attribs: [[tag, value]…], layers?}`:
 * the layer and handle of the insert, the block's name, the block attributes' tags and values; the top group of an import
 * carries `layers` (the names of the layers the loose entities were on). It is read only (Entity info › "From the drawing")
 * and is written to the model file; nothing else in the app reads it.
 *
 * The import choices (what to do with text, dimensions, hatches) and the export choices (how faces are written) are the
 * plain objects below; `clean…` makes any untrusted or old setting into a whole one.
 */
export const TEXT_AS = ['outlines', 'labels', 'faces', 'leave'];
export const DIMS_AS = ['lines', 'dimensions', 'leave'];
export const HATCH_AS = ['face', 'lines', 'leave'];
export const FACES_AS = ['faces', 'mesh', 'edges'];
export const SUBDIV_AS = ['smooth', 'cage'];

/** The import choices; the first of each list is what the import did before there was a choice. */
export function cleanImportChoice(j) {
  const o = j && typeof j === 'object' ? j : {};
  return {
    text: TEXT_AS.includes(o.text) ? o.text : TEXT_AS[0],
    dims: DIMS_AS.includes(o.dims) ? o.dims : DIMS_AS[0],
    hatch: HATCH_AS.includes(o.hatch) ? o.hatch : HATCH_AS[0],
    data: o.data !== false,   // blocks come in as groups that keep their data
  };
}
/** The export choices. */
export function cleanExportChoice(j) {
  const o = j && typeof j === 'object' ? j : {};
  return { faces: FACES_AS.includes(o.faces) ? o.faces : FACES_AS[0], subdiv: SUBDIV_AS.includes(o.subdiv) ? o.subdiv : SUBDIV_AS[0] };
}

const str = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '');
/** An untrusted `drawing` entry from a file → a clean one, or null when it holds nothing. */
export function cleanDrawing(j) {
  if (!j || typeof j !== 'object') return null;
  const o = { layer: str(j.layer, 255), block: str(j.block, 255), handle: str(j.handle, 40) };
  const at = [];
  if (Array.isArray(j.attribs)) for (const a of j.attribs.slice(0, 500)) if (Array.isArray(a)) { const k = str(a[0], 255), v = str(typeof a[1] === 'string' ? a[1] : '', 2000); if (k || v) at.push([k, v]); }
  if (at.length) o.attribs = at;
  if (Array.isArray(j.layers)) { const l = [...new Set(j.layers.slice(0, 2000).map((x) => str(x, 255)).filter(Boolean))]; if (l.length) o.layers = l; }
  return o.layer || o.block || o.handle || o.attribs || o.layers ? o : null;
}
