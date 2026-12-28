/* SPDX-License-Identifier: Apache-2.0 */
/** ceiling-origin.js — where a suspended ceiling's panel grid starts (ceiling-grid.js draws it, ceiling-terminals.js checks against it). Imports nothing. */

/** The picked point, else the outline box's centre less half a panel. */
export function gridOrigin(poly, spec) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [Number.isFinite(spec.ox) ? spec.ox : (x0 + x1) / 2 - spec.u / 2, Number.isFinite(spec.oy) ? spec.oy : (y0 + y1) / 2 - spec.v / 2];
}
