/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-feats-ui.js — hands every plan tool the points the elements of the level offer (snap-feats.js): the plan's own snapCtx() collects them as
 * ctx.feats, so Wall, Move, Rotate, Mirror, the dimension tools, drafting lines, columns, beams, floors … all snap to the same list (0.12.2 FX.718).
 * Read once per model state and level (the snapshot object changes with every edit), never per pointer move.
 */
import { ModelWriter } from './model-write.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { readDrawnFloors } from './model-floors.js';
import { readDrafting, isUpright } from './drafting.js';
import { featPoints } from './snap-feats.js';
import { kindOn } from './snap-core.js';

export function mountSnapFeats(modelUi) {
  let A = null, memo = null;
  const read = () => {
    const ed = A.ed(), D = A.S.data;
    if (!ed || ed.mid === null || ed.mid === undefined || !D) return [];
    const key = A.S.level, view = globalThis.bimcraftViews?.api?.viewKey?.() || '';
    if (memo && memo.D === D && memo.level === key && memo.view === view && memo.ed === ed && memo.mid === ed.mid) return memo.list;
    let list = [];
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid), safe = (f) => { try { return f(); } catch { return []; } };
      // a drafting line belongs to a view: the lines of this view only (the plan's key, as drafting-ui.js keys them)
      const lines = safe(() => readDrafting(w)).filter((d) => (d.kind === 'lines' || d.kind === 'arc' || d.kind === 'circle' || d.kind === 'spline') && !isUpright(d.view) && (!view || d.view === view));
      list = view.startsWith('drafting:') ? featPoints({ walls: [], openings: [], columns: [], beams: [], floors: [], lines }, key)   // MW.236: a drafting view offers its own lines only
        : featPoints({ walls: D.walls || [], openings: D.openings || [], columns: safe(() => readColumns(w)), beams: safe(() => readBeams(w)), floors: safe(() => readDrawnFloors(w)), lines }, key);
    } catch (e) { list = []; }
    memo = { D, level: key, view, ed, mid: ed.mid, list };
    return list;
  };
  A = modelUi.extend({
    draftingViews: true,   // MW.236
    snapCtx(ctx) {
      if (!A?.S?.on) return;
      const wanted = (f) => kindOn(f.kind);
      const list = read().filter(wanted);
      if (list.length) ctx.feats = [...(ctx.feats || []), ...list];
    },
  });
  return { read };
}
