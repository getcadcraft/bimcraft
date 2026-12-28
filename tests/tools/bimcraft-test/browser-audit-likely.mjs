/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-audit-likely.mjs: the audit's "Likely mistakes" rule set on the real /lab page (roadmap MW.1781).
 * tools/gpu-remote/run.sh --session mw1781 --lab -- tools/bimcraft-test/browser-audit-likely.mjs
 * The two models (fixtures/mw1781) are made by: MW1781_FIXTURE=tools/bimcraft-test/fixtures/mw1781 node bin/test-bimcraft.mjs --checks10
 * likely-house.ifc is the small house with a 250 mm glass wall, a 2 m wall, a 3 m door, a stair of 400 mm risers, a beam past the
 * outside wall and a 200 mm wall turned 30 degrees; likely-imported.ifc has a 1.7 m slab of another program, turned in plan.
 */
// gpu-with: tools/bimcraft-test/fixtures/mw1781
import path from 'node:path';
import fs from 'node:fs';
import { openLab, REPO } from './bk-page.mjs';

const FIX = path.join(REPO, 'tools/bimcraft-test/fixtures/mw1781');
const L = await openLab({ tag: 'bimlikely1781', units: 'mm', viewport: { width: 1600, height: 1200 } });
const { page, ok } = L;
const list = () => page.evaluate(() => window.ccProblems.store.list({}).filter((p) => p.id.startsWith('bimcraft.audit:') && !p.accepted).map((p) => ({ id: p.id, code: p.code, severity: p.severity, text: p.text, guid: p.about[0]?.id, guids: p.about.map((x) => x.id) })));
const openAudit = async () => { await page.evaluate(() => document.querySelector('[data-audit-open]').click()); await page.waitForSelector('[data-audit-run]', { state: 'attached' }); };
const runAudit = async () => { await openAudit(); await page.evaluate(() => { document.querySelector('[data-status]').textContent = ''; document.querySelector('[data-audit-run]').click(); }); await L.waitStatus(/^Audit done/); };
const openFile = async (name) => {
  await page.setInputFiles('[data-file]', path.join(FIX, name));
  await L.waitStatus(/^Opened /, 120000);
  await page.waitForTimeout(1500);
};
/** The GlobalIds of what is selected in the 3D view. */
const picked = () => page.evaluate(() => {
  const ed = window.bimcraftRes.api.ed(), kb = window.bimcraftRes.api.kb();
  return [...document.querySelector('[data-canvas]').viewer.selection].map((k) => ed.api.GetLine(ed.mid, k - kb, false)?.GlobalId?.value);
});
const openProblems = async () => { await page.evaluate(() => window.ccProblems.open()); await page.waitForSelector('[data-problem]', { state: 'attached' }); };
const rowOf = (id) => page.locator(`[data-problem="${id.replace(/["\\]/g, '\\$&')}"]`);
const sumText = () => page.evaluate(() => { const li = document.querySelector('[data-audit-sum="likely"]'); return li ? { found: Number(li.dataset.found), text: li.textContent, hidden: li.querySelector('[data-likely-hidden]')?.dataset.likelyHidden || '' } : null; });

try {
  let a;
  console.log('== 0. a file from another program');
  await openFile('likely-imported.ifc');
  await openAudit();
  await runAudit();
  a = await list();
  const slab = a.find((p) => /Imported slab/.test(p.text)), mm = Number((slab?.text.match(/is ([\d ,.]+) mm thick/)?.[1] || '0').replace(/[ ,]/g, ''));
  ok(!!slab && Math.abs(mm - 1700) <= 170, 'the turned slab reads its thickness within 10 % of 1700 mm', JSON.stringify(a.map((p) => p.text)));
  await L.shot('likely-00-imported');
  await openFile('likely-house.ifc');
  console.log('== 1. the set and its findings');
  await openAudit();
  ok(await page.locator('[data-audit-set]').count() === 9 && await page.isChecked('[data-audit-set="likely"]'), 'nine rule sets; Likely mistakes is ticked');
  ok(/Likely mistakes/.test(await page.textContent('[data-audit]')) && await page.locator('[data-audit-limits]').count() === 1, 'the set is worded and has a Limits button');
  for (const s of await page.evaluate(() => [...document.querySelectorAll('[data-audit-set]')].map((b) => b.dataset.auditSet))) if (s !== 'likely') await page.evaluate((x) => { const b = document.querySelector(`[data-audit-set="${x}"]`); if (b.checked) b.click(); }, s);
  await runAudit();
  a = await list();
  console.log(a.map((p) => '       ' + p.severity + ': ' + p.text).join('\n'));
  ok(a.length === 5, 'five findings', String(a.length));
  ok([/solid glass 250 mm thick\. Glass parts are usually 60 mm or less/, /wall 2[ ,]?000 mm thick/, /width 3[ ,]?000 mm, above the usual 500 mm to 2[ ,]?500 mm/, /riser height 400 mm, above the usual 100 mm to 220 mm/, /sticks out past the outside walls \(Design check: Outside the shell\)/].every((re) => a.some((p) => re.test(p.text))), 'the glass wall, the 2 m wall, the 3 m door, the 400 mm riser and the beam, each with its size', JSON.stringify(a.map((p) => p.text)));
  ok(!a.some((p) => /concrete-200|200 mm/i.test(p.text)), 'the 200 mm wall turned 30 degrees is not reported');
  await L.shot('likely-01-panel');

  console.log('== 2. a click picks the part');
  await openProblems();
  let right = 0;
  for (const p of a) {
    const r = rowOf(p.id);
    await r.locator('.ccp-text, [data-problem-show], button, a').first().click();
    await page.waitForTimeout(700);
    const got = await picked();
    if (got.length && got.every((g) => p.guids.includes(g))) right++; else console.log('       picked ' + JSON.stringify(got) + ' for ' + p.text);
  }
  ok(right === a.length, 'each of the findings selects its own part', right + ' of ' + a.length);
  await L.shot('likely-02-picked');

  console.log('== 3. the limits');
  await openAudit();
  await page.click('[data-audit-limits]');
  await page.waitForSelector('[data-likely-table]');
  ok(await page.locator('[data-likely]').count() === 16 && await page.inputValue('[data-likely="door.width"] [data-likely-limit="high"]').then((v) => /^2[ ,]?500/.test(v)), 'the list: 16 rows, door width up to 2500 mm');
  await L.shot('likely-03-limits');
  await page.fill('[data-likely="door.width"] [data-likely-limit="high"]', '3200');
  await page.press('[data-likely="door.width"] [data-likely-limit="high"]', 'Enter');
  await page.evaluate(() => document.querySelector('[data-likely="door.width"] [data-likely-limit="high"]')?.blur());
  await page.waitForFunction(() => document.querySelector('[data-audit-sum="likely"]')?.dataset.found === '4', null, { timeout: 60000 });
  a = await list();
  ok(a.length === 4 && !a.some((p) => /width 3[ ,]?000/.test(p.text)), 'raised to 3200 mm: the door finding goes');

  console.log('== 4. Meant');
  const glass = a.find((p) => /solid glass/.test(p.text));
  await openProblems();
  const row = rowOf(glass.id);
  if (!(await row.locator('[data-problem-fix="meant"]').count())) await row.locator('.ccp-text, button, a').first().click();
  await row.locator('[data-problem-fix="meant"]').first().click();
  await page.waitForFunction(() => document.querySelector('[data-audit-sum="likely"]')?.dataset.found === '3', null, { timeout: 60000 });
  a = await list();
  await openAudit();
  let s = await sumText();
  ok(a.length === 3 && s.hidden === '1' && /1 marked Meant, hidden/.test(s.text), 'the glass wall marked Meant is hidden and counted', JSON.stringify(s));
  await L.shot('likely-04-meant');
  ok((await L.changes()).length >= 2, 'the limit and the mark are undo steps of the model', JSON.stringify(await L.changes()));

  console.log('== 5. the assistant tool');
  const call = await page.evaluate(async () => {
    window.bimcraftControl.configure({ enabled: true, groups: ['read'] });
    const r = await window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'model_audit', arguments: { sets: ['likely'] } } }, 'Test assistant');
    return r?.result?.structuredContent || r;
  });
  ok(call.count === 3 && JSON.stringify(call.findings.map((f) => f.text).sort()) === JSON.stringify(a.map((p) => p.text).sort()), 'model_audit returns the same three findings', JSON.stringify(call).slice(0, 600));

  console.log('== 6. marks off, usual limits');
  await openAudit();
  await page.click('[data-likely-unmeant]');
  await page.waitForFunction(() => document.querySelector('[data-audit-sum="likely"]')?.dataset.found === '4', null, { timeout: 60000 });
  if (!(await page.locator('[data-likely-usual]').count())) await page.click('[data-audit-limits]');
  await page.click('[data-likely-usual]');
  await page.waitForFunction(() => document.querySelector('[data-audit-sum="likely"]')?.dataset.found === '5', null, { timeout: 60000 });
  ok((await list()).length === 5, 'marks taken off and the usual limits back: five again');

} catch (e) {
  console.error(e);
  await L.shot('likely-99-error');
  ok(false, 'the run stopped: ' + e.message);
}
const code = L.done();
await L.close();
process.exit(code);
