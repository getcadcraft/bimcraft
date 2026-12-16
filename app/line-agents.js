/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * line-agents.js — 0.15 MW.603: Trim / extend and Align for every element drawn along a line, offered to assistants and scripts.
 * DOM-free; agents.js modelTools spreads these in (both paths: the live window and the headless core). The two wall tools of 0.14
 * (walls_trim_extend, walls_align) stay as they are, so old calls work; these take any line element of line-elements.js.
 *
 *   lines_trim_extend  edit  the Trim / extend tool's plan (model-trim.js trimPlan) and op (line-elements.js setLines) on a beam, pipe or
 *                            duct run, railing, curtain system along a line, room separator, reference plane, grid line or wall
 *   lines_align        edit  the Align tool's maths (wall-tools.js alignDistance) and op (line-elements.js moveLines): one step for all
 *   lines_describe     read  the line elements of a level: GlobalId, kind, ends (mm), width, and whether they can be changed
 * Refusals come back as the app's own sentences (the lang keys of the tools): pinned (pin-core.js), a run end fixed to equipment
 * (line.err.fixed), parallel or never meeting (model.err.trim.*), a curved wall or beam (comforts.err.curvedtrim), a door cut through.
 */
import { snapshotModel } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { readLineElements, setLines, moveLines } from './line-elements.js';
import { trimPlan, cutsOpening } from './model-trim.js';
import { alignDistance } from './wall-tools.js';
import { readGrids, toPlan } from './model-grids.js';
import { loadedLinks, linkWalls, linkWallsAt } from './link-source.js';
import { t } from './i18n.js';

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const XY = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 2 };
const GUID = { type: 'string', minLength: 1, maxLength: 160 };
const said = (e) => (e?.fill ? String(e.message) : e?.key ? t(e.key, e.fill) : String(e?.message || e));
const fail = (msg) => { throw new Error(msg + ' Nothing changed.'); };
const word = (key) => t(key);
const curved = (e) => (e.kind === 'wall' ? word('comforts.err.curvedtrim') : 'A curved ' + e.kind + ' cannot be trimmed, extended or aligned yet.');
const FACES = ['center', 'left', 'right', 'near'];
const BIG = 1e6;   // a line given by two points runs on past them: it is a line, not a piece

export function lineTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new Error('No IFC model is open in BimCraft.'); return ed; };
  const edit = async (label, op) => { try { return await env.apply(label, op); } catch (e) { throw new Error(said(e) + ' Nothing changed.'); } };
  const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
  /** Every level's line elements, with the level's name. */
  const all = (ed) => {
    const w = writer(ed), out = [];
    for (const l of snapshotModel(ed).levels) for (const e of readLineElements(w, l.id)) if (!e.trimOnly) out.push({ ...e, level: l.name });
    return out;
  };
  /** MW.603: an element of a LOADED LINKED model is read-only here: the model never changes it. { link } or null. */
  const inLink = (guid) => { for (const l of loadedLinks()) for (const x of linkWalls(l)) if (x.guid === guid) return { link: l, wall: x }; return null; };
  const byGuid = (list, guid, what) => {
    const x = list.find((e) => e.guid === guid);
    if (x) return x;
    const h = inLink(guid);
    if (h) fail('That element (' + guid + ', ' + what + ') is a wall of the linked model "' + h.link.name + '". A linked model is read-only here: it is never changed. Change it in its own file. (A linked wall can be what a line element meets: give its GlobalId as `to`.)');
    return fail('No line element with GlobalId ' + guid + ' (' + what + '; lines_describe lists them).');
  };
  /** What an element meets or lines up with: a line element of the open model, or a wall of a loaded linked model (read only, used as a line). */
  const reference = (ed, list, guid, storey, what) => {
    const x = list.find((e) => e.guid === guid);
    if (x) return x;
    const lw = linkWallsAt(writer(ed), storey, 'links').find((q) => q.guid === guid);
    if (lw) return { kind: 'wall', guid, storey, level: null, a: lw.a, b: lw.b, pts: [lw.a, lw.b], t: lw.t, linked: lw.linkName };
    return byGuid(list, guid, what);
  };
  /** The legs of a path that have a length in the plan (a riser has none), as [from, to] pairs. */
  const legsOf = (e) => e.pts.slice(1).map((q, i) => [e.pts[i], q]).filter(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 1);
  const legIndex = (e, leg) => {
    const L = legsOf(e);
    if (!L.length) fail('That element has no leg with a length in the plan (' + e.guid + ').');
    const i = leg === undefined || leg === 'first' ? 0 : leg === 'longest' ? L.reduce((b, g, k) => (Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) > Math.hypot(L[b][1][0] - L[b][0][0], L[b][1][1] - L[b][0][1]) ? k : b), 0) : Number(leg);
    if (!Number.isInteger(i) || i < 0 || i >= L.length) fail('That element has ' + L.length + (L.length === 1 ? ' leg' : ' legs') + ' (0 to ' + (L.length - 1) + '): leg ' + leg + ' does not exist (' + e.guid + ').');
    return { i, n: L.length, seg: L[i] };
  };
  const ends = (e) => ({ a: e.a.map(r1), b: e.b.map(r1) });
  const unit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };

  return [
    {
      name: 'lines_describe', group: 'read', untrusted: true, title: 'List line elements',
      description: 'The elements drawn along a line that lines_trim_extend and lines_align can change, on every level or one (level = its name): GlobalId, kind (wall, beam, pipe, duct, railing, curtain, separator, refplane, grid), level, start a and end b (mm, in the level\'s plan), width, and `edge: true` for those that only serve as something to trim to (drawing lines and imported grid lines). A run or railing with more than two points lists them in `points`; a curved wall or beam has `curved: true` (those are refused).',
      inputSchema: obj({ level: { type: 'string', maxLength: 255, description: 'A level\'s name (default: all levels).' }, kind: { type: 'string', maxLength: 32, description: 'Only this kind.' } }),
      run: (a) => {
        const list = all(E()).filter((e) => (!a.level || e.level === a.level) && (!a.kind || e.kind === a.kind));
        return { elements: list.slice(0, 1000).map((e) => ({ guid: e.guid, kind: e.kind, level: e.level, ...ends(e), width: r1(e.t), ...(e.pts.length > 2 ? { points: e.pts.map((p) => p.map(r1)) } : {}), ...(e.bulge ? { curved: true } : {}), ...(e.edgeOnly ? { edge: true } : {}) })), ...(list.length > 1000 ? { truncated: list.length } : {}) };
      },
    },
    {
      name: 'lines_trim_extend', group: 'edit', rollbackPreview: true, title: 'Trim or extend a line element',
      description: 'Trim or extend one element drawn along a line (a beam, pipe or duct run, railing, curtain system along a line, room separator, reference plane, grid line or wall; GlobalId from lines_describe) to meet another element (`to` = its GlobalId, on the same level) or a line (`line` = two points [[x, y], [x, y]], which runs on past them), as the Trim / extend tool does. The end moves along the element\'s own line to where the lines meet; a run keeps the heights along its path, a wall keeps its joins. end = which end moves, a (start) or b (end), or near = a point [x, y] near the end that moves; without either, the end that reaches the meeting point with the shorter move. When the element crosses the other, the part at that end is cut off. Refused, with the reason: pinned, a run end fixed to equipment, parallel, never meeting, curved, a door or window that would be cut through, too short. Returns the old and new ends (mm). One undo step. An element of a linked model is read-only: refused with the reason (a linked wall can be what it meets).',
      inputSchema: obj({ guid: { ...GUID, description: 'GlobalId of the element that changes (lines_describe).' }, to: { ...GUID, description: 'GlobalId of the element it should meet.' }, line: { type: 'array', items: XY, minItems: 2, maxItems: 2, description: 'Or: a line by two plan points it should meet.' }, end: { type: 'string', enum: ['a', 'b'], description: 'Which end moves: a (start) or b (end).' }, near: { ...XY, description: 'Or: a point near the end that moves.' } }, ['guid']),
      run: async (a) => {
        const ed = E(), list = all(ed), el = byGuid(list, a.guid, 'the element'), snap = snapshotModel(ed);
        if (el.edgeOnly) fail('That is a line to trim to, not an element that can be changed.');
        if (!a.to === !a.line) fail('Give what it meets: to (an element\'s GlobalId) or line (two points).');
        let edge;
        if (a.to) {
          edge = reference(ed, list, a.to, el.storey, 'what it meets');
          if (edge.guid === el.guid) fail(word('model.err.trim.same'));
          if (edge.storey !== el.storey) fail('The two are on different levels.');
          if (edge.edgeOnly === undefined && edge.linked) edge.edgeOnly = true;
        } else {
          const [p, q] = a.line, u = unit(p, q);
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1) fail('The two points of the line are the same.');
          edge = { guid: null, kind: 'line', a: [p[0] - u[0] * BIG, p[1] - u[1] * BIG], b: [q[0] + u[0] * BIG, q[1] + u[1] * BIG], pts: null, t: 0 };
          edge.pts = [edge.a, edge.b];
        }
        if (el.bulge) fail(curved(el));
        if (edge.bulge) fail(curved(edge) + ' (what it meets)');
        const P = el.pts, near = a.near || (a.end === 'a' ? P[0] : a.end === 'b' ? P[P.length - 1] : null);
        const endOf = (r) => {
          const da = Math.hypot(r.a[0] - el.a[0], r.a[1] - el.a[1]), db = Math.hypot(r.b[0] - el.b[0], r.b[1] - el.b[1]);
          return da < 0.01 && db < 0.01 ? { end: null, by: 0 } : da >= db ? { end: 'a', by: da } : { end: 'b', by: db };
        };
        const mine = near ? ((P[0][0] - near[0]) ** 2 + (P[0][1] - near[1]) ** 2 <= (P[P.length - 1][0] - near[0]) ** 2 + (P[P.length - 1][1] - near[1]) ** 2 ? 'a' : 'b') : null;
        // a cut keeps the side clicked (the far end); an extension moves the end nearest the click: try both readings
        const tries = [];
        for (const end of mine ? [mine] : ['a', 'b']) {
          const far = end === 'a' ? P[P.length - 1] : P[0], own = end === 'a' ? P[0] : P[P.length - 1];
          for (const click of [far, own]) { const r = trimPlan(el, edge, click); tries.push({ end, r }); if (!r.error && endOf(r).end === end) break; }
        }
        const good = tries.filter((x) => !x.r.error && endOf(x.r).end === x.end);
        if (!good.length) {
          const same = tries.filter((x) => !x.r.error && endOf(x.r).end === null).length;
          if (same) return { changed: false, guid: el.guid, note: 'The element already ends where it meets the other one.' };
          const err = tries.find((x) => x.r.error)?.r.error;
          if (err) fail(word(err));
          fail('The lines meet beyond the other end of the element' + (mine ? ': give the other end.' : '.'));
        }
        good.sort((p, q) => endOf(p.r).by - endOf(q.r).by);
        const { end, r: plan } = good[0], moved = endOf(plan);
        if (el.kind === 'wall') { const cut = cutsOpening(snap.walls.find((x) => x.guid === el.guid), plan, snap.openings); if (cut) fail(word(cut)); }
        await edit('trim or extend ' + el.kind, setLines([{ el, a: plan.a, b: plan.b, pts: plan.pts }]));
        const now = all(E()).find((x) => x.guid === el.guid);
        return { changed: true, guid: el.guid, kind: el.kind, level: el.level, end, action: now && Math.hypot(now.b[0] - now.a[0], now.b[1] - now.a[1]) > Math.hypot(el.b[0] - el.a[0], el.b[1] - el.a[1]) ? 'extended' : 'trimmed', by_mm: r1(moved.by), changes: [{ guid: el.guid, kind: el.kind, from: ends(el), to: now ? ends(now) : { a: plan.a.map(r1), b: plan.b.map(r1) } }] };
      },
    },
    {
      name: 'lines_align', group: 'edit', rollbackPreview: true, title: 'Align line elements',
      description: 'Move elements drawn along a line (beams, pipe and duct runs, railings, curtain systems along a line, room separators, reference planes, grid lines; GlobalIds from lines_describe; walls: walls_align) squarely so one line of each lies on a reference, as the Align tool does: another element (to = its GlobalId, to_face = its line: center, left, right or near), a grid line (grid = its tag) or a line by two points (line). The reference must be parallel to each element (a path with corners is aligned by one of its legs, `leg`: the first by default; the whole path moves). face = the line of the moving element: center (default), left or right (seen from its start to its end, at half its width) or near (the one nearest the reference). The reference element itself is left where it is. All move in one undo step; all refused if one is pinned, fixed to equipment, curved or not parallel, or in a linked model (read-only; a linked wall can be the reference). Returns the old and new ends of each (mm).',
      inputSchema: obj({ guids: { type: 'array', items: GUID, minItems: 1, maxItems: 200, description: 'GlobalIds of the elements that move.' }, to: { ...GUID, description: 'Reference: an element\'s GlobalId.' }, to_face: { type: 'string', enum: FACES, description: 'With to: which line of the reference element (default center).' }, leg: { description: 'For an element with corners (a pipe or duct run, a railing): which leg lies on the reference: a number from 0 (legs with a length in the plan, in path order), "first" (default) or "longest". The whole element moves.', oneOf: [{ type: 'integer', minimum: 0, maximum: 1000 }, { type: 'string', enum: ['first', 'longest'] }] }, to_leg: { description: 'With to: which leg of the reference when it has corners (as leg).', oneOf: [{ type: 'integer', minimum: 0, maximum: 1000 }, { type: 'string', enum: ['first', 'longest'] }] }, grid: { type: 'string', minLength: 1, maxLength: 64, description: 'Or reference: a grid line\'s tag.' }, line: { type: 'array', items: XY, minItems: 2, maxItems: 2, description: 'Or reference: a line by two plan points.' }, face: { type: 'string', enum: FACES, description: 'Which line of each moving element goes onto the reference (default center).' } }, ['guids']),
      run: async (a) => {
        const ed = E(), list = all(ed);
        if ([a.to, a.grid, a.line].filter(Boolean).length !== 1) fail('Give one reference: to (an element), grid (a grid line tag) or line (two points).');
        const els = [...new Set(a.guids)].map((g) => byGuid(list, g, 'an element to move'));
        const face = a.face || 'center', lineAt = (e, f, toward, seg) => {
          const s = { a: seg[0], b: seg[1] }, u = unit(s.a, s.b), h = (e.t || 0) / 2;
          const off = (k) => ({ p: [s.a[0] - u[1] * k, s.a[1] + u[0] * k], u });   // k > 0 = to the left of its direction
          if (f === 'center' || !h) return off(0);
          if (f === 'left') return off(h);
          if (f === 'right') return off(-h);
          const l = off(h), r = off(-h), gap = (x) => Math.abs((x.p[0] - toward.p[0]) * -unit([0, 0], toward.u)[1] + (x.p[1] - toward.p[1]) * unit([0, 0], toward.u)[0]);
          return gap(l) <= gap(r) ? l : r;
        };
        let ref, refInfo, refGuid = null;
        if (a.grid) {
          const w = writer(ed), lv = els[0].storey, axes = toPlan(w, lv, readGrids(w)).flatMap((g) => g.axes);
          const g = axes.find((x) => x.tag === a.grid) || axes.find((x) => String(x.tag).toLowerCase() === a.grid.toLowerCase());
          if (!g) fail('No grid line "' + a.grid + '". Grid lines: ' + (axes.map((x) => x.tag).join(', ') || 'none') + '.');
          ref = { p: g.a, u: [g.b[0] - g.a[0], g.b[1] - g.a[1]] }; refInfo = { grid: g.tag };
        } else if (a.line) {
          const [p, q] = a.line;
          if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1) fail('The two points of the line are the same.');
          ref = { p, u: [q[0] - p[0], q[1] - p[1]] }; refInfo = { line: a.line };
        } else {
          const r = reference(ed, list, a.to, els[0].storey, 'the reference');
          if (r.bulge) fail(curved(r) + ' (the reference)');
          refGuid = r.guid;
          const rf = a.to_face || 'center', mid = els[0].pts[0], rl = legIndex(r, a.to_leg).seg;
          ref = lineAt(r, rf, { p: mid, u: unit(rl[0], rl[1]) }, rl); refInfo = { element: r.guid, face: rf, ...(r.linked ? { linked_model: r.linked } : {}) };
        }
        const moves = [], plan = [];
        for (const e of els) {
          if (e.guid === refGuid) continue;
          if (e.edgeOnly) fail('That is a line to align to, not an element that can be moved (' + e.guid + ').');
          if (e.kind === 'wall') fail('Walls are aligned with walls_align (' + e.guid + ').');
          if (e.bulge) fail(curved(e) + ' (' + e.guid + ')');
          const lg = legIndex(e, a.leg), mine = lineAt(e, face, ref, lg.seg), d = alignDistance(mine, ref);
          if (d === null) fail(word('model.err.trim.parallel') + ' (' + e.guid + (lg.n > 1 ? ', leg ' + lg.i : '') + ')');
          const u = unit(lg.seg[0], lg.seg[1]);
          plan.push({ e, d, leg: lg.n > 1 ? lg.i : undefined });
          if (Math.abs(d) > 0.01) moves.push({ el: e, dx: -u[1] * d, dy: u[0] * d });
        }
        const res = (e, d, leg) => ({ guid: e.guid, kind: e.kind, level: e.level, moved_mm: r1(Math.abs(d)), ...(leg !== undefined ? { leg } : {}) });
        if (!moves.length) return { changed: false, reference: refInfo, face, elements: plan.map((x) => res(x.e, 0, x.leg)), note: 'They are already lined up.' };
        await edit('align ' + moves.length + (moves.length === 1 ? ' element' : ' elements'), moveLines(moves));
        const now = new Map(all(E()).map((x) => [x.guid, x]));
        return { changed: true, reference: refInfo, face, changes: plan.filter((x) => Math.abs(x.d) > 0.01).map((x) => ({ ...res(x.e, x.d, x.leg), from: ends(x.e), to: now.get(x.e.guid) ? ends(now.get(x.e.guid)) : null })), unchanged: plan.filter((x) => Math.abs(x.d) <= 0.01).map((x) => x.e.guid) };
      },
    },
  ];
}
