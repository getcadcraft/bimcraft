/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ground-read.js — the open model's finished ground, for the ground-along-walls check (0.15 MW.688). No DOM, read only.
 *
 *   readGround(ed) → { state: 'none' } (no ground in the model) | { state: 'loading', ready: Promise } (the ground's own code is still loading)
 *                  | { state: 'ok', ground(storey, x, y) → mm above that level's floor | null, foundations: Set of level ids }
 * The ground is the finished one: the brush's edits, then the building pads' grading (res-terrain.js finishedSurface).
 */
import { ModelWriter } from './model-write.js';
import { readTerrain, finishedSurface, loadTin } from './res-terrain.js';
import { readFoundations } from './res-foundation.js';

let tinReady = false, loading = null;
let cache = { key: null, surface: null };

export function readGround(ed) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const trn = readTerrain(w);
  if (!trn) return { state: 'none' };
  if (!tinReady) {
    loading ||= loadTin().then(() => { tinReady = true; });
    return { state: 'loading', ready: loading };
  }
  const file = ed.api.file?.(ed.mid), key = [ed.mid, file?.version ?? 0, trn.key].join(':');
  if (cache.key !== key || !file) cache = { key, surface: finishedSurface(w, trn) };   // built once a change, not once a point
  const surface = cache.surface;
  if (!surface) return { state: 'none' };
  const worlds = new Map();
  const ground = (storey, x, y) => {
    if (!worlds.has(storey)) worlds.set(storey, w.storeyWorld(storey));
    const M = worlds.get(storey), z = surface.elevationAt(M[0] * x + M[4] * y + M[12], M[1] * x + M[5] * y + M[13]);
    return z === null || !Number.isFinite(z) ? null : z - M[14];
  };
  let foundations = new Set();
  try { foundations = new Set(readFoundations(w).map((f) => f.storey)); } catch (e) { console.error(e); }
  return { state: 'ok', ground, foundations };
}
