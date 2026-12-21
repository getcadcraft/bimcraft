/* SPDX-License-Identifier: Apache-2.0 */
/**
 * insert-model.js — Insert from a model file (MW.1064): the drawn elements of picked levels of another IFC file, made again in the
 * open model. No DOM. The file is loaded as a second model in memory (never shown), read, and closed again, also when it fails.
 *
 *   openModelFile(WebIFC, IfcModel, bytes, { name }) → { name, levels [{ guid, name, elevation, counts }], total, collect(guids), close() }
 *     bytes: the text or bytes of an .ifc, or an .ifczip. Refused (error with .key) when it is over MAX_FILE, not a model, or holds
 *     no drawn elements (a model made by another program: fixed shapes only).
 *   collect(guids) → { data, left }  `data` is a drawn clip's data (collectDrawn), run through validateDrawn (the clipboard's limits);
 *     `left` counts per kind what stands on the levels that were not ticked (a stair counts on the level it starts on).
 *   Then pasteDrawn(data, { mode, levels, shift }) of drawn-clip.js makes them: new ids for everything.
 */
import { IfcEditor } from './ifc-edit.js';
import { ModelWriter } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { readDerived } from './model-slabs.js';
import { readStairs } from './res-stair.js';
import { readRamps } from './model-ramps.js';
import { readRailings } from './res-railing.js';
import { collectDrawn } from './drawn-clip.js';
import { validateDrawn } from './clipboard.js';
import { unpackIfcZip } from './ifc-pack.js';

export const MAX_FILE = 50 * 1024 * 1024;
export const KINDS = ['walls', 'openings', 'columns', 'beams', 'floors', 'ceilings', 'stairs', 'ramps', 'railings', 'roofs'];
const fail = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };

/** What the file holds per level: the elements the drawn-element tools made (a roof stands on the level of its walls). */
function inventory(w) {
  const levels = readLevels(w), D = readDerived(w), all = readWalls(w);
  const of = (list, kind, id = (x) => x.storey) => list.map((x) => ({ kind, guid: x.guid, storey: id(x) }));
  const items = [
    ...of(all, 'walls'), ...of(readOpenings(w, null, all), 'openings'), ...of(readColumns(w), 'columns'), ...of(readBeams(w), 'beams'),
    ...of(D.floors, 'floors'), ...of(D.ceilings, 'ceilings'), ...of(readStairs(w), 'stairs'), ...of(readRamps(w), 'ramps'), ...of(readRailings(w), 'railings'),
    ...of(D.roofs, 'roofs', (x) => levels.find((l) => l.guid === x.walls)?.id ?? null),
  ];
  return { levels, items };
}

export async function openModelFile(WebIFC, IfcModel, input, { name = '' } = {}) {
  let bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > MAX_FILE) fail('insert.err.big', { mb: Math.round(MAX_FILE / 1048576) });
  if (/\.ifczip$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const z = await unpackIfcZip(bytes);
    if (!/\.ifc$/i.test(z.name)) fail('insert.err.format');
    bytes = z.data;
    if (bytes.length > MAX_FILE) fail('insert.err.big', { mb: Math.round(MAX_FILE / 1048576) });
  }
  const eng = await IfcModel.create(WebIFC, null);
  let closed = false;
  const close = () => { if (!closed) { closed = true; try { eng.close(); } catch (e) { /* already gone */ } } };
  try {
    try { await eng.load(bytes); } catch (e) { fail('insert.err.format'); }
    const ed = new IfcEditor(WebIFC, eng), w = new ModelWriter(ed.W, ed.api, ed.mid);
    let inv;
    try { inv = inventory(w); } catch (e) { fail('insert.err.format'); }
    const rows = inv.levels.map((l) => {
      const counts = Object.fromEntries(KINDS.map((k) => [k, inv.items.filter((x) => x.kind === k && x.storey === l.id).length]));
      return { guid: l.guid, name: l.name, elevation: l.elevation, counts, n: Object.values(counts).reduce((a, b) => a + b, 0) };
    });
    const total = rows.reduce((a, l) => a + l.n, 0);
    if (!total) fail('insert.err.nodrawn');
    const collect = (guids) => {
      const ids = new Set(inv.levels.filter((l) => guids.includes(l.guid)).map((l) => l.id));
      if (!ids.size) fail('insert.err.nolevels');
      const picks = Object.fromEntries(KINDS.map((k) => [k, inv.items.filter((x) => x.kind === k && ids.has(x.storey)).map((x) => x.guid)]));
      const left = Object.fromEntries(KINDS.map((k) => [k, inv.items.filter((x) => x.kind === k && !ids.has(x.storey) && x.storey !== null).length]));
      let data = null;
      try { data = collectDrawn(w, picks); } catch (e) { fail('insert.err.format'); }
      if (!data) fail('insert.err.nothing');
      data = validateDrawn(JSON.parse(JSON.stringify(data)));   // the clipboard's limits: the file is another person's data
      if (!data) fail('insert.err.limits');
      return { data, left };
    };
    return { name, levels: rows, total, collect, close };
  } catch (e) { close(); throw e; }
}
