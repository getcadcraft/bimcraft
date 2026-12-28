/* SPDX-License-Identifier: Apache-2.0 */
/** solids-ops.js — the free Solid's changes (MW.1658), each one undo step with what follows it (up to a face, cuts). */
import { op } from './model-ops.js';
import { addSolid, changeSolid, moveSolid, removeSolids } from './solids-model.js';

export const placeSolidOp = (spec) => op((w) => { const r = addSolid(w, spec); return { id: r.id, ids: [r.id], guid: r.guid }; });
export const changeSolidOp = (guid, ch) => op((w) => { const r = changeSolid(w, guid, ch); return { id: r.id, ids: [r.id] }; });
export const moveSolidOp = (guid, by) => op((w) => { const r = moveSolid(w, guid, by); return { id: r.id, ids: [r.id] }; });
export const removeSolidsOp = (guids) => op((w) => { removeSolids(w, guids); return { id: null, ids: [] }; });
