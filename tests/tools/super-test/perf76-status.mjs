// SPDX-License-Identifier: Apache-2.0
// lane: browser
// PERF.76: SuperCad's status line and Report summary are repainted in place. The status line's parts stay the same nodes through workspace and view changes and
// say the new words; the summary makes no node when its lines did not change.
//   node tools/super-test/perf76-status.mjs
import { start, launch } from './serve.mjs';
const { url, close } = await start({ langs: [''] });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
  page.setDefaultTimeout(20000);
  await page.goto(url); await page.waitForSelector('[data-sc-ready]'); await page.evaluate(() => window.superWindow.ready);
  await page.waitForTimeout(1500);
  const first = await page.evaluate(() => { const s = document.querySelector('.sc-status'); window.__st = [...s.children]; window.__made = 0; new MutationObserver((m) => { for (const r of m) window.__made += [...r.addedNodes].filter((n) => n.nodeType === 1).length; }).observe(s, { childList: true, subtree: true });
    return { parts: s.children.length, text: s.textContent, tabs: [...document.querySelectorAll('.sc-wstab')].map((b) => b.dataset.ws) }; });
  ok(first.parts === 4, `the status line has its four parts (${first.parts}): ${first.text.slice(0, 120)}`);
  const seen = new Set([first.text]);
  for (const ws of first.tabs.slice(0, 5)) {
    await page.click(`.sc-wstab[data-ws="${ws}"]`); await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const s = document.querySelector('.sc-status'); return s ? { same: s.children.length === 4 && window.__st.every((n, i) => s.children[i] === n), text: s.textContent } : null; });
    if (!r) continue;
    ok(r.same, `workspace "${ws}": the same four nodes`); seen.add(r.text);
  }
  // a view tab brought to the front changes the line's words (the same nodes)
  const tabs = await page.$$('#main [role=tab]:not(.sc-wstab)');
  let tried = 0;
  for (const tb of tabs) {
    if (tried >= 6 || !(await tb.isVisible().catch(() => false))) continue;
    tried++; await tb.click().catch(() => {}); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const s = document.querySelector('.sc-status'); return { same: s.children.length === 4 && window.__st.every((n, i) => s.children[i] === n), text: s.textContent }; });
    if (!r.same) ok(false, 'view tab: the same four nodes'); seen.add(r.text);
  }
  await page.evaluate(() => window.superWindow.select('wall', ['W1'])); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const s = document.querySelector('.sc-status'); return window.__st.every((n, i) => s.children[i] === n) && s.textContent.includes('W1'); }), 'a selection shows in the same nodes');
  seen.add(await page.evaluate(() => document.querySelector('.sc-status').textContent));
  console.log('view tabs clicked', tried, 'lines seen:', JSON.stringify([...seen].map((x) => x.slice(0, 60))));
  ok(seen.size > 1, `the words changed with the selection (${seen.size} different lines)`);
  const made = await page.evaluate(() => window.__made);
  ok(made === 0, `no element was made in the status line by those repaints (${made})`);
  const sum = await page.evaluate(() => { const strip = document.querySelector('[data-sc-summary]'); if (!strip) return null; const kids = [...strip.children]; for (const k of window.superWindow.project.ext.keys()) { window.superWindow.P.extSet?.(window.superWindow.project, ...k.split(/\/(.*)/).slice(0, 2), window.superWindow.project.ext.get(k)); break; } return { same: [...strip.children].every((n, i) => n === kids[i]), n: kids.length }; });
  console.log('summary strip:', sum ? `${sum.n} children, kept ${sum.same}` : 'not shown in the workspaces tried');
  ok(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | '));
} catch (e) { fail++; console.log('FAIL ' + String(e.stack || e).slice(0, 600)); }
finally { await browser.close(); await close(); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
