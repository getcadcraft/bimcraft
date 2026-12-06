/* SPDX-License-Identifier: Apache-2.0 */
// plan-annos-ctx.js: hands plan-annos.js the readers for columns and grid lines (they import model-ops, which imports plan-annos: kept apart).
import { setReaders } from './plan-annos.js';
import { readColumns } from './model-columns.js';
import { readGrids, toPlan } from './model-grids.js';
setReaders({
  columns: (w) => readColumns(w),
  grids: (w, storey) => toPlan(w, storey, readGrids(w)).flatMap((g) => g.axes.map((a) => ({ tag: a.tag, a: a.a, b: a.b }))),
});
