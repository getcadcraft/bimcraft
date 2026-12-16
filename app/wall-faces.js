/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-faces.js — FX.1266: every face of a wall a dimension can measure to, in the order across the wall. No model access, no DOM.
 *
 *   wallFaces(wall) → [{ reference, offset, from, kind, layers? }]   from the exterior face to the interior face, then the centerlines
 *     reference  'exterior' | 'interior' | 'center' | 'coreExterior' | 'coreInterior' | 'coreCenter' | 'layer<k>' (the boundary after the first k layers)
 *     offset     the face's distance from the wall's own line, along the wall's normal (the number referencePoint uses)
 *     from       the distance in from the exterior face (mm)
 *     layers     for a layer boundary: the material outside it and inside it
 *   isWallReference(r)        the references a saved dimension may name (the six named ones and layer<k>)
 *   faceLabel(tr, wall, ref)  the face's name in words; `tr(key, vars)` is the app's text function
 *
 * A reference is semantic (the wall, which face, how far along), never a coordinate: a dimension that names a face follows the wall when it moves
 * or changes type. Boundaries that coincide with a named face (the core faces, the finish faces, a zero-thickness layer's twin) are listed once,
 * under the named face.
 */
import { locationOffset } from './model-walls.js';

export const LAYER_REF = /^layer([1-9]\d?)$/;
export const NAMED_REFERENCES = ['exterior', 'interior', 'center', 'coreExterior', 'coreInterior', 'coreCenter'];
export const isWallReference = (r) => NAMED_REFERENCES.includes(r) || LAYER_REF.test(String(r));
/** What validRef(ref, references) takes as the list of faces: anything isWallReference accepts. */
export const ANY_FACE = { includes: isWallReference };

export function wallFaces(wall) {
  if (!wall || !(wall.t > 0)) return [];
  const sign = wall.extSide === 'right' ? -1 : 1, layers = wall.assembly?.layers || [];
  const want = [...NAMED_REFERENCES.slice(0, 3), 'coreExterior', 'coreInterior', 'coreCenter'];
  for (let k = 1; k < layers.length; k++) want.push('layer' + k);
  const out = [];
  for (const reference of want) {
    const offset = locationOffset(reference, wall.t, wall.extSide, wall.assembly);
    if (!Number.isFinite(offset)) continue;
    if (out.some((f) => Math.abs(f.offset - offset) < 0.01)) continue;
    const k = LAYER_REF.exec(reference);
    out.push({ reference, offset, from: wall.t / 2 - sign * offset, kind: k ? 'layer' : reference, ...(k ? { layers: [layers[Number(k[1]) - 1]?.mat || '', layers[Number(k[1])]?.mat || ''] } : {}) });
  }
  // across the wall: exterior face first; the centerlines (they lie inside the wall) follow the faces
  const isCenter = (f) => f.kind === 'center' || f.kind === 'coreCenter';
  return [...out.filter((f) => !isCenter(f)).sort((a, b) => a.from - b.from), ...out.filter(isCenter).sort((a, b) => a.from - b.from)];
}

/** The face's name: "Core face: exterior", "Layer face: Timber frame / Weatherboard". */
export function faceLabel(tr, wall, reference) {
  const k = LAYER_REF.exec(String(reference));
  if (!k) return tr('dimension.ref.' + String(reference).toLowerCase());
  const l = wall?.assembly?.layers || [], n = Number(k[1]);
  return tr('dimension.ref.layer', { a: l[n - 1]?.mat || '', b: l[n]?.mat || '' });
}
