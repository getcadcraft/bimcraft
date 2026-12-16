/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — wiring only. */
/** MW.706: the model's own readers, handed to surface-pattern.js so that file imports no model code. */
import { surfaceSpecs, readPlacement, changeSurface } from './surface-pattern.js';
import { op } from './model-ops.js';
import { readWalls } from './model-walls.js';
import { readMaterials } from './project-materials.js';
import { readAssemblies } from './wall-assemblies.js';
import { readDrawnFloors } from './model-floors.js';
import { readDerived } from './model-slabs.js';

const R = {
  materials: (w) => readMaterials(w),
  floorTypes: (w) => readAssemblies(w, 'floor'),
  roofTypes: (w) => readAssemblies(w, 'roof'),
  floors: (w) => { let a = [], b = []; try { a = readDrawnFloors(w); } catch (e) { /* none */ } try { b = readDerived(w).floors; } catch (e) { /* none */ } return [...a, ...b]; },
  roofs: (w) => { try { return readDerived(w).roofs; } catch (e) { return []; } },
  readPlacement,
};
/** key (keyBase + element id) → spec, for the elements whose outer layer's material has a surface pattern; an empty map when none does. */
export function surfaceSpecsOf(w, walls, keyBase = 0) {
  try { return surfaceSpecs(w, walls, keyBase, R); } catch (e) { console.error(e); return new Map(); }
}

const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
/** The change as ONE undo step: one face side of some elements, its start point and angle (or reset). */
export const changeSurfaceOp = (guids, side, change) => changeSurface(guids, side, change, { op, refuse });
/** The specs of a whole model by element id (no view), for Properties: only elements that have a surface pattern. */
export const surfaceSpecsById = (w) => surfaceSpecsOf(w, readWalls(w), 0);
