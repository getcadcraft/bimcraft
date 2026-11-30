/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-pick-ui.js — points picked on the plan for an add-on (0.12.1 DOME.19; add-on API: api.planPick.start). Generic: it knows nothing of what is picked.
 * One session at a time, as an ordinary plan tool: the pointer and the clicks go to the session in the plan's own millimetres, what the session says to
 * draw is drawn in the action colour, a figure typed in the plan's own "typed" box goes to it, and Esc or another tool ends it.
 *
 *   mountPlanPick(modelUi) → { start(session) → { redraw(), stop() } | null (no plan can be shown), current() → { guid, name, elevation } | null (the level of the plan shown) }
 *   session = { storey (GlobalId of the level to show), move(p), click(p), typed(text) → bool, cancel() (the person left the tool),
 *               outline() → { lines: [{ pts: [[x, y]…], closed, dashed }], at: [x, y] | null, hud: string, status: string } }
 */
const TOOL = 'addonpick';

export function mountPlanPick(modelUi) {
  let A = null, now = null, leaving = false, told = '';
  function end(byPerson) {
    const s = now;
    if (!s) return;
    const asked = told;
    now = null; told = '';
    if (asked) A.host.status(A.t('model.planpick.stopped'));   // the last instruction must not stay up (what is done next says its own line)
    if (A.S.tool === TOOL) { leaving = true; try { A.setTool('select'); } finally { leaving = false; } }
    A.drawOverlay();
    if (byPerson) { try { s.cancel(); } catch (e) { console.error(e); } }
  }
  const say = () => { const text = now?.outline()?.status || ''; if (text && text !== told) { told = text; A.host.status(text); } };
  A = modelUi.extend({
    tools: [TOOL],
    hint: () => 'model.planpick.hint',
    typed(name, text) { if (text === undefined) return true; const done = now ? !!now.typed(text) : false; A?.drawOverlay(); say(); return done; },
    move(p) { if (now) { now.move(p); say(); } },
    click(p) { if (now) { now.click(p); say(); } },
    escape() { if (!now) return false; end(true); return true; },
    toolChanged(name) { if (name !== TOOL && now && !leaving) end(true); },
    overlay(o) {
      if (!now || A.S.tool !== TOOL) return;
      const x = now.outline();
      for (const l of x.lines || []) {
        const into = l.dashed ? o.dashed : o.lines, n = l.pts.length;
        for (let i = 0; i + (l.closed ? 0 : 1) < n; i++) { const a = l.pts[i], b = l.pts[(i + 1) % n]; into.push([a[0], a[1], b[0], b[1]]); }
      }
      if (x.at && x.hud) o.hud = { p: x.at, text: x.hud };
    },
  });
  return {
    /** 0.12 DOME.26: the level of the plan being worked on: { guid, name, elevation (mm) } or null (no plan shown). */
    current() {
      try { const l = A.S.data?.levels.find((x) => x.id === modelUi.level); return l ? { guid: l.guid, name: l.name, elevation: Number(l.elevation) || 0 } : null; } catch { return null; }
    },
    start(session) {
      end(true);
      if (!modelUi.ensurePlan()) return null;
      const level = A.S.data?.levels.find((l) => l.guid === session.storey);
      if (level) modelUi.ensurePlan(level.id);
      now = session; told = '';
      A.setTool(TOOL);
      A.drawOverlay(); say();
      return { redraw() { if (now === session) { A.drawOverlay(); say(); } }, stop() { if (now === session) end(false); } };
    },
  };
}
