#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 600
/**
 * browser-typed-lengths.mjs — MW.1780 in the real /lab/bimcraft page: length boxes read a typed unit, a sign and a sum, and say why
 * when they cannot read. A project in mm and one in feet and inches: the drawing box (real keys), a level elevation, a grid spacing,
 * a door width in Properties, the Render fog visibility, the fittings panel (mounted with a stand-in run) and a cable length.
 *   tools/gpu-remote/run.sh --session mw1780 --lab -- tools/bimcraft-test/browser-typed-lengths.mjs
 */
import { openLab, M } from './bk-page.mjs';
import * as G from '../gpu-remote/browser.mjs';
const remote = !!process.env.CC_LAB_COOKIE;
const launcher = remote ? { launch: G.launch, labCookie: G.labCookie } : null;
let code = 0;
const folded = new Set();

async function session(units, tag, body) {
  console.log('== project in ' + units);
  const L = await openLab({ tag, units, launcher, settings: { assistants: { enabled: true, groups: ['read', 'edit'] } } });
  const { page, ok, inPage } = L;
  const wait = async (ms = 250) => { await page.waitForTimeout(ms); await L.settled(); await page.waitForTimeout(150); };
  const status = () => inPage(() => document.querySelector('[data-status]')?.textContent || '');
  /** type into a box and commit it, as a person does */
  const box = async (sel, text) => {
    const f = page.locator(sel).first();
    if (await f.isVisible()) { await f.fill(text); await f.press('Enter'); }
    else {   // a panel the test account's window layout has folded away: the same change event on the same box
      const why = await f.evaluate((e, text) => { let n = e; while (n && !(n.hidden || getComputedStyle(n).display === 'none' || getComputedStyle(n).visibility === 'hidden' || (n.tagName === 'DETAILS' && !n.open))) n = n.parentElement; e.value = text; e.dispatchEvent(new Event('change', { bubbles: true })); return n ? n.tagName + '.' + n.className + [...n.attributes].map((a) => ' ' + a.name).join('') : '?'; }, text);
      if (!folded.has(sel.replace(/="[^"]*"/, ''))) { folded.add(sel.replace(/="[^"]*"/, '')); console.log('  (' + sel.replace(/="[^"]*"/, '') + ' is folded away here: ' + why.slice(0, 160) + ')'); }
    }
    await wait(500);
  };
  try {
    await L.newBuilding({ name: 'Typed ' + units, levels: 2, height: '3000 mm' });
    await page.getByText('No thanks').click({ timeout: 1500 }).catch(() => {});
    await body({ L, page, ok, inPage, wait, status, box });
    if (L.done()) code = 1;
  } catch (e) { console.error(e); code = 1; }
  await L.close();
}

const near = (a, b) => Math.abs(a - b) < 0.05;
const planClick = async (L, x, y) => { await L.inPage(([x, y]) => { window.bimcraftPlan.move([x, y]); window.bimcraftPlan.click([x, y]); }, [x, y]); await L.page.waitForTimeout(250); await L.settled(); };
const toward = async (L, x, y) => { await L.inPage(([x, y]) => window.bimcraftPlan.move([x, y]), [x, y]); await L.page.waitForTimeout(120); };

/** A box that moves level 2: every accepted string and the refusals. */
async function levelElevation({ page, ok, inPage, box, status }, cases) {
  const elev = () => inPage(() => [...window.bimcraftPlan.state.data.levels].sort((a, b) => a.elevation - b.elevation).map((l) => ({ guid: l.guid, e: l.elevation })));
  const top = (await elev())[1].guid;
  const now = async () => (await elev()).find((l) => l.guid === top).e;
  for (const [text, want] of cases) {
    const before = await now();
    await box('[data-lv-elev="' + top + '"]', text);
    const got = await now(), s = await status();
    if (typeof want === 'number') ok(near(got, want), 'level elevation ' + JSON.stringify(text) + ' → ' + want, got + ' | ' + s);
    else ok(got === before && want.test(s), 'level elevation ' + JSON.stringify(text) + ' is refused: ' + s, got + ' | ' + s);
  }
}

await session('mm', 'mw1780mm', async (k) => {
  const { L, page, ok, inPage, wait, status, box } = k;
  const walls = () => L.walls();
  // ---- the drawing box, with real keys
  await L.tool('wall'); await L.frame(-2000, -4000, 8000, 4000);
  await planClick(L, 0, 0);
  for (const [text, x, y, want] of [['2400/3', 3000, 0, 800], ['1200 + 45mm', 800, -3000, 1245], ['2*450mm', 4000, -1245, 900]]) {
    await toward(L, x, y);
    await page.keyboard.type(text); await page.keyboard.press('Enter'); await wait(500);
    const w = (await walls()).at(-1);
    ok(w && near(w.len, want), 'wall drawn by typing ' + JSON.stringify(text) + ' is ' + want + ' mm long', String(w?.len) + ' | ' + (await status()));
  }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await L.tool('select'); await wait();
  // ---- level elevation: the six, a sign, and the refusals
  await levelElevation(k, [['2400/3', 800], ['1200 + 45mm', 1245], ['6"', 152.4], ['-500', -500], ['+500', 500], ['2\' 6 1/2"', 774.7], ['12\'-6"', 3810],
    ['abc', /Not read as a length/], ['5 xx', /Unit not known: xx/], ['5/0', /divide by zero/], ['3200', 3200]]);
  // ---- door width in Properties, on a long wall
  await L.tool('wall'); await planClick(L, 0, 2000); await planClick(L, 7000, 2000); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await L.tool('door'); await planClick(L, 3500, 2000); await L.tool('select'); await wait();
  const door = () => inPage(() => window.bimcraftPlan.state.data.openings[0]?.width);
  const pickDoor = () => inPage(() => { const A = window.bimcraftRes.api; A.host.select([A.kb() + window.bimcraftPlan.state.data.openings[0].id]); });
  await page.click('[data-rtab="props"]').catch(() => {}); await pickDoor(); await wait();
  for (const [text, want] of [['2400/3', 800], ['1200 + 45mm', 1245], ['6"', 152.4], ['+500', 500], ['2\' 6 1/2"', 774.7], ['-900', /./], ['abc', /Not read as a length/]]) {
    const before = await door();
    await box('[data-mp-ow]', text);
    const got = await door(), s = await status();
    if (typeof want === 'number') ok(near(got, want), 'door width ' + JSON.stringify(text) + ' → ' + want, got + ' | ' + s);
    else ok(got === before, 'door width ' + JSON.stringify(text) + ' is refused (the width stays ' + before + '): ' + s, got + ' | ' + s);
    await pickDoor(); await wait(150);
  }
  // ---- grid spacing
  if (!(await page.isVisible('[data-mtool="grid"]'))) await page.click('[data-res-tools] > summary').catch(() => {});
  await page.click('[data-mtool="grid"]').catch(() => L.tool('grid')); await wait(500);
  await page.click('[data-model-layout="plan"]').catch(() => {}); await wait(300);
  await L.frame(-3000, -5000, 9000, 5000);
  const click = async (x, y) => { await planClick(L, x, y); await wait(400); };
  await click(-1000, -3000); await click(-1000, 3000); await click(2000, -3000); await click(2000, 3000);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await L.tool('select'); await wait();
  const axes = () => inPage(() => (window.bimcraftGrids.state.grids.find((g) => g.own)?.axes || []).map((x) => ({ tag: x.tag, x: x.a[0], y: (x.a[1] + x.b[1]) / 2 })));
  const g0 = await axes();
  if (g0.length < 2) console.log('  grid state ' + JSON.stringify(await inPage(() => ({ g: window.bimcraftGrids?.state?.grids, pressed: [...document.querySelectorAll('[data-mtool][aria-pressed="true"]')].map((b) => b.dataset.mtool), status: document.querySelector('[data-status]')?.textContent, hint: document.querySelector('[data-model-hint]')?.textContent }))).slice(0, 600));
  if (ok(g0.length >= 2, 'two grid lines drawn', JSON.stringify(g0))) {
    const gap = async () => { const g = await axes(); return Math.abs(g[1].x - g[0].x); };
    for (const [text, want] of [['2400/3', 800], ['1200 + 45mm', 1245], ['12\'-6"', 3810], ['abc', /Not read as a length/]]) {
      const g = await axes();
      if (!(await page.locator('[data-mp-gridspace]').count())) await click(g[1].x, 1500);
      if (!(await page.locator('[data-mp-gridspace]').count())) { await L.mouseClick(g[1].x, 1500); await wait(500); }
      if (!(await page.locator('[data-mp-gridspace]').count())) console.log('  grid pick ' + JSON.stringify(await inPage(() => ({ sel: window.bimcraftGrids?.state?.sel, status: document.querySelector('[data-status]')?.textContent, mp: [...document.querySelectorAll('[data-mp-gridlen],[data-mp-gridmove],[data-mp-gridtag]')].map((e) => e.getAttributeNames().join()) }))));
      const before = await gap();
      if (!(await page.locator('[data-mp-gridspace]').count())) { ok(false, 'grid Properties has the spacing box', await status()); break; }
      await box('[data-mp-gridspace]', text);
      const got = await gap(), st = await status();
      if (typeof want === 'number') ok(near(got, want), 'grid spacing ' + JSON.stringify(text) + ' → ' + want, got + ' | ' + st);
      else ok(near(got, before), 'grid spacing ' + JSON.stringify(text) + ' is refused: ' + st, got + ' | ' + st);
    }
  }
  // ---- the fittings panel: the real module, with a stand-in picked run
  const fit = await inPage(async (path) => {
    const F = await import(path); const { t } = await import(path.replace('mep/fittings-ui.js', 'i18n.js'));
    const got = [];
    F.mountFittings({ doc: document, t, L: (v) => String(v), opts: () => ({ mat: 'copper', size: '1', system: 'x' }), picked: () => ({ sec: { od: 60 }, system: 'x', size: '1' }), onParallel: (x) => { got.push(x); return null; } }).show();
    const sp = document.querySelector('[data-par-spacing]'); if (!sp) return { none: true };
    const out = [];
    for (const text of ['2400/3', '1200 + 45mm', '6"', 'abc']) { sp.value = text; document.querySelector('[data-par-go]').click(); out.push([text, got.length ? got.at(-1).spacing : null, document.querySelector('[data-par-msg]').textContent]); }
    return { out };
  }, M('mep/fittings-ui.js'));
  console.log('  fittings ' + JSON.stringify(fit));
  ok(fit.out && near(fit.out[0][1], 800) && near(fit.out[1][1], 1245) && near(fit.out[2][1], 152.4) && /Not read/.test(fit.out[3][2]), 'fitting spacing reads a sum and a unit, and says why for abc');
  await inPage(() => [...document.querySelectorAll('[data-fittings-panel]')].forEach((e) => e.remove()));
  // ---- a cable length (metres): a board, one socket and a circuit through the page's own agent tools
  let n = 0;
  const call = async (name, args) => { const r = (await inPage(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'mw1780'), ['tools/call', { name, arguments: args }, ++n])).result; if (r.isError) throw new Error(name + ': ' + r.content?.[0]?.text); return r.structuredContent; };
  try {
    const w0 = (await walls()).find((w) => near(w.len, 7000));
    const level = (await inPage((id) => window.bimcraftPlan.state.data.levels.find((l) => l.id === id)?.guid, w0.storey));
    await call('devices_add', { level, devices: [{ kind: 'board', at: [500, 2000] }, { kind: 'socket', at: [2000, 2000], load_w: 1500, tag: 'R1' }] });
    await wait(600);
    const devs = await inPage(() => window.bimcraftRes.state.devs.map((d) => ({ guid: d.guid, tag: d.tag, kind: d.kind })));
    const c = (await call('circuit_add', { panel: devs.find((d) => d.kind === 'board').guid, number: '1', name: 'Sockets', breaker_a: 16, devices: [devs.find((d) => d.tag === 'R1').guid] })).circuit;
    await wait(600);
    await page.click('[data-rtab="calc"]'); await page.click('[data-mepc-tab="circuits"]'); await page.waitForSelector('[data-elc-panel]');
    const row = async () => { if (!(await page.locator('[data-elc-f="lengthM"]').count())) await page.click('[data-elc-row="' + c + '"]'); await page.waitForSelector('[data-elc-f="lengthM"]'); };
    for (const [text, want] of [['2400/3', '800'], ['1200 + 45mm', '1200.045'], ['6"', '0.1524'], ['12\'-6"', '3.81'], ['+25', '25'], ['abc', null]]) {
      await row(); const before = await page.inputValue('[data-elc-f="lengthM"]');
      await box('[data-elc-f="lengthM"]', text); await row();
      const got = await page.inputValue('[data-elc-f="lengthM"]');
      ok(want === null ? got === before : Math.abs(Number(got) - Number(want)) < 0.06, 'cable length ' + JSON.stringify(text) + ' → ' + (want ?? 'kept ' + before), got);
    }
    ok(/Not read as a length/.test(await page.evaluate(() => document.querySelector('[data-elc-say]')?.textContent || '')), 'the Circuits window says why abc is refused');
  } catch (e) { ok(false, 'cable length walk', e.message.split('\n')[0]); }
  // ---- the Render dialog's fog visibility (metres)
  await page.click('[data-toolbar] [data-render-open]').catch((e) => console.log('  render button: ' + e.message.split('\n')[0]));
  await page.waitForSelector('[data-render-fog-visibility]', { state: 'attached', timeout: 60000 }).catch(() => {});
  if (ok(await page.locator('[data-render-fog-visibility]').count() === 1, 'Render opens with the fog box', await status())) {
    for (const [text, want] of [['2400/3', '800'], ['1200 + 45mm', '1200.045'], ['6"', '0.1524'], ['12\'-6"', '3.81'], ['+500', '500'], ['abc', null]]) {
      const r = await inPage((text) => { const i = document.querySelector('[data-render-fog-visibility]'); i.dispatchEvent(new Event('focus')); const before = i.value; i.value = text; i.dispatchEvent(new Event('change', { bubbles: true })); return { before, after: i.value }; }, text);
      ok(want === null ? r.after === r.before : r.after === want, 'fog visibility ' + JSON.stringify(text) + ' → ' + (want ?? 'kept ' + r.before), JSON.stringify(r));
    }
  }
});

await session('ftin', 'mw1780ft', async (k) => {
  const { L, page, ok, inPage, wait, status, box } = k;
  await L.tool('wall'); await L.frame(-2000, -4000, 8000, 4000);
  await planClick(L, 0, 0);
  await toward(L, 3000, 0);
  await page.keyboard.type("2' + 6"); await page.keyboard.press('Enter'); await wait(400);
  ok((await L.walls()).length === 0, "typing 2' + 6 draws nothing", await status());
  await page.keyboard.press('Control+a'); await page.keyboard.type("8' + 6\"");
  await page.keyboard.press('Enter'); await wait(500);
  const w = (await L.walls()).at(-1);
  ok(w && near(w.len, 102 * 25.4), "typing 8' + 6\" draws 8'-6\"", String(w?.len) + ' | ' + (await status()) + ' | ' + (await inPage(() => document.querySelector('[data-model-typed]')?.value)));
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await L.tool('select'); await wait();
  await levelElevation(k, [['12\'-6"', 3810], ['2\' + 6', /Could be feet or inches/], ['6"', 152.4], ['-0\'6"', -152.4], ['+2\'', 609.6], ['2400/3', 800 * 25.4], ['1200mm + 45mm', 1245], ['abc', /Not read as a length/]]);
});

process.exit(code);
