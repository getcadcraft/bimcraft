/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * mep-inline-agents.js — s-3355: valves, strainers and dampers on a run for assistants and scripts (the live window, the CLI and
 * the MCP server, through agents.js modelTools). DOM-free. Each edit tool commits the op the person's own tool commits
 * (mep-model.js addValve / moveValve / replaceValve / removeValve) as one undo step.
 */
import { ModelWriter } from './model-write.js';
import { readRuns, addValve, moveValve, replaceValve, removeValve, along, runLength } from './mep-model.js';
import { INLINE, INLINE_KINDS } from './mep/inline.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const RUN = { type: 'string', minLength: 1, maxLength: 64, description: 'The pipe or duct run\'s GlobalId (mep_inline_list).' };
const KIND = { type: 'string', enum: INLINE_KINDS, description: 'The part. ' + ['pipe', 'duct'].map((k) => 'On a ' + k + ': ' + INLINE_KINDS.filter((x) => INLINE[x].on === k).join(', ')).join('. ') + '.' };
const AT = { type: 'number', minimum: 0, maximum: 1e7, description: 'Where its center sits: mm along the run from its first end.' };
const r1 = (x) => Math.round(x * 10) / 10;

export function mepInlineTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new Error('No IFC model is open in BimCraft.'); return ed; };
  const runs = () => { const ed = E(); return readRuns(new ModelWriter(ed.W, ed.api, ed.mid)); };
  const runOf = (guid) => { const r = runs().find((x) => x.guid === guid); if (!r) throw new Error('No run ' + guid + ' (see mep_inline_list).'); return r; };
  const partsOf = (r) => (r.valves || []).map((v, index) => ({ index, kind: v.kind, at_mm: r1(v.s), ...(v.fam ? { family: v.fam } : {}) }));
  const WHY = { 'mep.err.valve': 'That does not fit this run.', 'mep.err.valve.pipe': 'That goes on a duct, not on a pipe.', 'mep.err.valve.duct': 'That goes on a pipe, not on a duct.', 'mep.err.valve.end': 'That is past an end of the run.', 'mep.err.none': 'No such run or part.' };
  const edit = async (label, op) => {
    try { return await env.apply(label, op); } catch (e) {
      if (e?.key === 'mep.err.short.at') throw new Error('No room there: leg ' + e.fill.leg + ' leaves ' + e.fill.have + ' and the fittings need ' + e.fill.need + '. Nothing was changed.');
      if (WHY[e?.key]) throw new Error(WHY[e.key] + ' Nothing was changed.');
      throw e;
    }
  };
  const result = (guid) => { const r = runOf(guid); return { run: guid, length_mm: r1(runLength(r)), inline: partsOf(r) }; };
  /** at_mm, or the point of the run nearest a plan point. */
  const place = (r, a) => {
    if (a.at_mm !== undefined) return a.at_mm;
    if (!a.near) throw new Error('Give at_mm (mm from the run\'s first end) or near [x, y].');
    return r1(along(r, a.near).s);
  };
  return [
    {
      name: 'mep_inline_list', group: 'read', untrusted: true, title: 'Runs and the parts on them',
      description: 'The pipe and duct runs of the model (GlobalId, kind, system, size, length, corners [x, y, z] mm) with the valves, strainers and dampers on each: index, kind, at_mm from the first end.',
      inputSchema: obj({ offset: { type: 'integer', minimum: 0, description: 'Skip this many runs.' }, limit: { type: 'integer', minimum: 1, maximum: 500, description: 'At most this many (default 200).' } }),
      run: (a) => {
        const all = runs(), o = a.offset || 0;
        return { total: all.length, runs: all.slice(o, o + (a.limit || 200)).map((r) => ({ run: r.guid, kind: r.kind, system: r.system, size: r.kind === 'pipe' ? r.size : r1(r.w) + (r.shape === 'round' ? ' round' : 'x' + r1(r.h)), length_mm: r1(runLength(r)), points: r.points, inline: partsOf(r) })) };
      },
    },
    {
      name: 'mep_inline_add', group: 'edit', rollbackPreview: true, title: 'Put a valve or damper on a run',
      description: 'Cuts a valve, strainer or damper into a run, as dropping it on the run does: the pipe or duct on both sides is shortened by its length and connected to its two ports. Give at_mm, or near [x, y] (the run\'s nearest point). Refused where there is no room. One undo step.',
      inputSchema: obj({ run: RUN, kind: KIND, at_mm: AT, near: { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 2, description: 'A plan point [x, y] mm.' } }, ['run', 'kind']),
      run: async (a) => {
        const r = runOf(a.run), at = place(r, a);
        if (!(at > 0 && at < runLength(r))) throw new Error(WHY['mep.err.valve.end']);
        await edit('add a ' + a.kind, addValve(a.run, at, a.kind));
        return result(a.run);
      },
    },
    {
      name: 'mep_inline_change', group: 'edit', rollbackPreview: true, title: 'Slide, replace or remove a valve or damper',
      description: 'One in-line part of a run (index from mep_inline_list): move (at_mm: it slides along the run, one side gets shorter and the other longer), replace (kind, same place) or remove (the run closes up). One undo step. Indexes follow the order along the run, so list again after a change.',
      inputSchema: obj({ run: RUN, index: { type: 'integer', minimum: 0, maximum: 1000, description: 'Which part.' }, action: { type: 'string', enum: ['move', 'replace', 'remove'], description: 'What to do with the part.' }, at_mm: AT, kind: KIND }, ['run', 'index', 'action']),
      run: async (a) => {
        const r = runOf(a.run);
        if (!r.valves?.[a.index]) throw new Error('Run ' + a.run + ' has no part ' + a.index + '.');
        if (a.action === 'move' && a.at_mm === undefined) throw new Error('Give at_mm.');
        if (a.action === 'replace' && !a.kind) throw new Error('Give kind.');
        await edit(a.action + ' an in-line part', a.action === 'move' ? moveValve(a.run, a.index, a.at_mm) : a.action === 'replace' ? replaceValve(a.run, a.index, a.kind) : removeValve(a.run, a.index));
        return result(a.run);
      },
    },
  ];
}
