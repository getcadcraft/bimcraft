/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shading/pictures.js: which of the file's pictures the selected objects show. No DOM.
 *
 *   picturesOf(model, selection, {path, graphOf, libraryTexture})
 *     selection   [{t: 'i' | 'f', id}] in the open context (`path`: placement ids from the root)
 *     graphOf(id) → the node graph of one of the file's materials, or null (a built-in one)
 *     libraryTexture(id) → true when the built-in material `id` draws a texture
 *   → {pictures: [{id, others}], library}
 *     pictures    ids in model.images, in the order met; others = how many objects outside the selection show it too
 *     library     how many built-in textures the selection shows (they are not the file's pictures)
 * Paint is inherited the way drawing inherits it: a face's own, else the nearest placement's above it. An object is one
 * placement, or the loose faces of one context. A picture is reached by an 'img:' paint or through a 'mat:' material's graph.
 */
import { imageKeys } from './images.js';

const MAX_DEPTH = 64;

/** The distinct paints of a definition's own faces ('' = unpainted), read once for all its placements. */
function ownPaints(def, cache) {
  let s = cache.get(def);
  if (s) return s;
  s = new Set();
  if (def.mesh) {
    const M = def.shown || def.mesh;
    for (let f = 0; f < M.nf; f++) if (!(M.fFl[f] & 1)) s.add(M.facePaint(f) || '');
  } else for (const f of def.faces.values()) s.add(f.color || '');
  cache.set(def, s);
  return s;
}

export function picturesOf(model, selection, { path = [], graphOf = () => null, libraryTexture = () => false } = {}) {
  const mine = new Set(), others = new Map(), lib = new Set(), read = new Map(), paints = new Map();
  /** What one paint shows: {images: [id], library: [id]}. */
  const shows = (paint) => {
    let r = read.get(paint);
    if (r) return r;
    r = { images: [], library: [] };
    if (typeof paint === 'string' && paint.startsWith('img:')) r.images.push(paint.slice(4).split('|')[0]);
    else if (typeof paint === 'string' && paint.startsWith('mat:')) {
      const id = paint.slice(4), graph = graphOf(id);
      if (!graph) { if (libraryTexture(id)) r.library.push(id); }
      else for (const k of imageKeys(graph)) {
        if (k.startsWith('img:')) r.images.push(k.slice(4));
        else if (k.startsWith('lib:')) r.library.push(k.split(':')[1]);
      }
    }
    r.images = r.images.filter((id) => model.images.has(id));
    read.set(paint, r);
    return r;
  };
  const see = (paint, selected, object) => {
    if (!paint) return;
    const r = shows(paint);
    for (const id of r.images) {
      if (selected) mine.add(id);
      else { let s = others.get(id); if (!s) others.set(id, (s = new Set())); s.add(object); }
    }
    if (selected) for (const id of r.library) lib.add(id);
  };
  const context = path.join('/');
  const chosen = { i: new Set(), f: new Set() };
  for (const s of selection || []) if (chosen[s.t]) chosen[s.t].add(s.id);
  const walk = (def, at, around, inSelection, depth) => {
    if (!def || depth > MAX_DEPTH) return;
    const key = at.join('/'), here = !inSelection && key === context && at.length === path.length;
    if (here && chosen.f.size && !def.mesh) {
      for (const [id, f] of def.faces) see(f.color || around, chosen.f.has(id), 'loose ' + key);
    } else for (const p of ownPaints(def, paints)) see(p || around, inSelection, at.length ? key : 'loose ');
    for (const [iid, inst] of def.insts) walk(model.def(inst.def), [...at, iid], inst.color || around, inSelection || (here && chosen.i.has(iid)), depth + 1);
  };
  walk(model.root, [], null, false, 0);
  return { pictures: [...mine].map((id) => ({ id, others: others.get(id)?.size || 0 })), library: lib.size };
}
