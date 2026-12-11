/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-store.js — the supports' design values kept in the model file (FX.894 part iii). The values a person types for the supports (the allowable
 * stress, the contents and insulation weights, the hanger limits and parts) used to live in the browser only: another person opening the file, or the
 * same person in another browser, got none of them and the checks came out differently. They are now ONE property set on the project:
 *
 *   CadCraft_PlantDesign on the IfcProject: Supports, Hangers, HangerParts (each a JSON text), Version 1.
 *
 * New and optional: a file without it opens as before (the browser's values are used until the first change writes them into the file), and a build that
 * does not know it ignores it. Whatever is in the file is untrusted: a text that does not parse, is not a plain object, is over 20,000 characters or has
 * more than 200 keys is dropped, and each part is then cleaned by its own cleaner (cleanSettings and the like) before anything reads it.
 *
 *   PSET · KEYS · cleanDesign(raw) → the plain object or null · readDesign(w) → { sup?, hg?, parts? } · writeDesign(w, { sup?, hg?, parts? })   (inside api.model.read / write)
 *   makeDesign(api) → { get(kind, browserValue), set(kind, obj, label) → Promise, inFile(kind) }   one undo step a change; no write when nothing differs
 */
import { ids } from '../../../ifc-util.js';

export const PSET = 'CadCraft_PlantDesign';
export const KEYS = { sup: 'Supports', hg: 'Hangers', parts: 'HangerParts' };
const MAX_TEXT = 20000, MAX_KEYS = 200;

/** A parsed value that is a plain object of bounded size, else null. Nested values are kept as they are (the consumer's cleaner holds them to its limits). */
export function cleanDesign(raw) {
  let v = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_TEXT) return null;
    try { v = JSON.parse(raw); } catch { return null; }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  if (Object.keys(v).length > MAX_KEYS) return null;
  let text = ''; try { text = JSON.stringify(v); } catch { return null; }
  if (text.length > MAX_TEXT) return null;
  const out = JSON.parse(text);
  delete out.__proto__;
  return out;
}

const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export function readDesign(w) {
  const out = {}, id = project(w);
  if (id === undefined || id === null) return out;
  let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; }
  if (!ps) return out;
  for (const [k, name] of Object.entries(KEYS)) { const v = cleanDesign(ps[name]); if (v) out[k] = v; }
  return out;
}
export function writeDesign(w, patch) {
  const id = project(w);
  if (id === undefined || id === null) return false;
  const rows = [['Version', 'IFCLABEL', '1']];
  for (const [k, name] of Object.entries(KEYS)) if (patch[k] !== undefined) { const v = cleanDesign(patch[k]); if (v) rows.push([name, 'IFCTEXT', JSON.stringify(v)]); }
  w.upsertPset(id, PSET, rows);
  return true;
}

export function makeDesign(api) {
  const pending = new Map();
  let chain = Promise.resolve();
  const canWrite = () => typeof api.model?.write === 'function' && typeof api.model?.read === 'function' && !!api.model.current?.();
  const fromFile = () => { if (!canWrite()) return {}; try { return api.model.read((w) => readDesign(w)) || {}; } catch { return {}; } };
  return {
    inFile: (kind) => fromFile()[kind] !== undefined,
    /** The value in force: what the person just typed, else the file's, else the browser's (`browserValue`, the old home). */
    get(kind, browserValue) {
      if (pending.has(kind)) return pending.get(kind);
      const f = fromFile();
      return f[kind] !== undefined ? f[kind] : browserValue;
    },
    /** Keep a value in the model file (one undo step) and in force at once. Without an open model it stays with the browser only (the caller keeps that copy). */
    set(kind, obj, label) {
      const v = cleanDesign(obj);
      if (!v) return Promise.resolve(false);
      pending.set(kind, v);
      if (!canWrite()) return Promise.resolve(false);
      chain = chain.then(async () => {
        if (JSON.stringify(fromFile()[kind] ?? null) === JSON.stringify(v)) return false;
        await api.model.write(label, (w) => writeDesign(w, { [kind]: v }));
        return true;
      }).catch(() => false).then((r) => { if (pending.get(kind) === v) pending.delete(kind); return r; });
      return chain;
    },
  };
}
