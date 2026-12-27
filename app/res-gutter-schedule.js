/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-gutter-schedule.js — the Gutters and downpipes schedule (0.15 MW.613): a row for each roof that carries them: its level, the gutter shape, the length of gutter,
 * the outlets, the downpipes (count and length) and where they end. The numbers are the totals the roof itself wrote (CadCraft_RoofGutters, read as roof.gutterTotals),
 * so the table, the IFC quantities and the drawing agree. No DOM.
 *   gutterSchedule(roofs, levels, { fmtLen, units, t }) → { title, head, rows, total, nums: [[gutter mm, outlets, pipes, pipe mm]], ids: [roof part id | null] } | null (no roof has gutters)
 *   A roof with units of its own (MU.3) is written in them.
 */
import { unitFmt, commonUnits } from './object-units.js';
export function gutterSchedule(roofs, levels, { fmtLen, units = '', t }) {
  const list = (roofs || []).filter((r) => r.gutters && r.gutterTotals);
  if (!list.length) return null;
  const lv = (id) => levels.find((l) => l.id === id)?.name || '';
  const ix = (id) => levels.findIndex((l) => l.id === id);
  list.sort((a, b) => ix(a.storey) - ix(b.storey));
  const to = (g) => (g.to === 'ground' ? t('gut.to.ground') : levels.find((l) => l.guid === g.to)?.name || t('gut.to.ground'));
  const nums = list.map((r) => [r.gutterTotals.gutter, r.gutterTotals.outlets, r.gutterTotals.pipes, r.gutterTotals.downpipe]);
  const F = (r) => (units ? unitFmt(r.ownUnits, units, fmtLen) : fmtLen), all = units ? unitFmt(commonUnits(list.map((r) => r.ownUnits || '')), units, fmtLen) : fmtLen;
  const sum = (i) => nums.reduce((s, n) => s + n[i], 0);
  const per = new Map();
  return {
    title: t('gut.sched.title'),
    head: [t('gut.sched.roof'), t('model.level'), t('gut.profile'), t('gut.sched.length'), t('gut.sched.outlets'), t('gut.sched.pipes'), t('gut.sched.pipelength'), t('gut.to')],
    rows: list.map((r, i) => { const k = r.shape ? t('gut.sched.kind.' + r.shape.kind) : t('gut.sched.kind.pitched'); const n = (per.get(r.storey) || 0) + 1; per.set(r.storey, n); const f = F(r); return [k + ' ' + n, lv(r.storey), t('gut.profile.' + r.gutters.profile) + ', ' + f(r.gutters.width), f(nums[i][0]), String(nums[i][1]), String(nums[i][2]), f(nums[i][3]), to(r.gutters)]; }),
    nums, total: [t('model.sch.total'), '', '', all(sum(0)), String(sum(1)), String(sum(2)), all(sum(3)), ''],
    ids: list.map((r) => r.parts?.[0] ?? null),
  };
}
