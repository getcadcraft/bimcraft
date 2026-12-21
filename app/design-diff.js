/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-diff.js — 0.16: what a plan would do to the Design checks findings. DOM-free.
 *
 *   diffFindings(before, after) → { added, cleared, kept }     (lists of findings; `kept` and `cleared` hold the findings of `before`, `added` those of `after`)
 *
 * Findings match by group + kind + id. An element that a plan changes keeps its GlobalId, so its findings match. A finding on an element the plan
 * makes is always "added" (the element did not exist before). Not run: the Living, ground and add-on checks, only runDesignChecks.
 */
const keyOf = (f) => f.group + '|' + f.kind + '|' + f.id;

export function diffFindings(before, after) {
  const b = new Map((before || []).map((f) => [keyOf(f), f])), a = new Map((after || []).map((f) => [keyOf(f), f]));
  const added = [], cleared = [], kept = [];
  for (const [k, f] of a) (b.has(k) ? kept : added).push(f);
  for (const [k, f] of b) if (!a.has(k)) cleared.push(f);
  return { added, cleared, kept };
}
