/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ground-followers.js — MW.516: what stands on the site's ground (fences, columns, wall bases; the ground brush of a later row) registers here, with no imports,
 * so the modules can register while they load whatever order they load in. res-terrain.js calls runGroundFollowers(w) after the ground or a pad changed, in the same undo step.
 */
const LIST = [];
export function addGroundFollower(fn) { if (!LIST.includes(fn)) LIST.push(fn); }
export function runGroundFollowers(w) { let n = 0; for (const f of LIST) n += Number(f(w)) || 0; return n; }
/** MW.1182: what must also be set again when a level moves (a floor on the ground keeps its height from the level). */
const LEVEL = [];
export function addLevelFollower(fn) { if (!LEVEL.includes(fn)) LEVEL.push(fn); }
export function runLevelFollowers(w) { let n = 0; for (const f of LEVEL) n += Number(f(w)) || 0; return n; }
