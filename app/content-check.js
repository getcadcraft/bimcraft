/* SPDX-License-Identifier: Apache-2.0 */
/**
 * content-check.js (0.12 BK.95, the rest of BK.18): the LOD content check (lod/scale.js checkContent, BK.93) on Library items and templates, where it
 * was only run on type packs read from a file. A piece of content may say which LOD it is, never what a level means: a block that tries, a stated
 * scale fingerprint or id that is not ours, or a LOD number that is not on the scale is NAMED and IGNORED. The person's own work is never blocked.
 *   contentNotes(obj) → [text, ...]   (empty when the content is clean or is not an object)
 */
import { checkContent } from './lod/scale.js';

export function contentNotes(obj, { max = 3 } = {}) {
  try {
    if (!obj || typeof obj !== 'object') return [];
    return checkContent(obj).slice(0, max).map((n) => n.text);
  } catch (e) { return []; }
}
