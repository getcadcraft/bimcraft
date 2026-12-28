/* SPDX-License-Identifier: Apache-2.0 */
/**
 * start-guard.js — says so when BimCraft could not start, instead of leaving a page that looks ready and does nothing (suggestion #2112, 2026-11-24).
 *
 * bimcraft.js imports a few hundred modules statically; if ONE of them does not load (a content blocker matched its name, a network error, a file
 * missing on the server) or throws while it runs, the browser drops the whole entry module: the server-rendered panels are there, nothing answers.
 * This module is loaded by ui.inc AFTER the entry's <script type="module"> (body vs head), so the entry has run or failed when it runs. It asks the
 * browser for the same module record (import('./bimcraft.js') resolves through the import map to the entry's own ?v= URL: same record, never a
 * second copy) — resolved = started, nothing shown; rejected = a card naming the file that failed when it can be found, what usually causes it,
 * and Reload. Plain text only; English when the language files did not load either.
 */
import { t } from "./i18n.js";

const ENTRY = './bimcraft.js';
const BUILD = new URL('./', import.meta.url).pathname;   // /assets/apps/bimcraft/<build>/

/** t() with an English fallback: a key the catalog lacks comes back as the key itself. */
function say(key, fallback, vars) {
  let s = '';
  try { s = t(key, vars); } catch { s = ''; }
  if (!s || s === key) s = fallback.replace(/\{([a-z]+)\}/g, (m, n) => (vars && vars[n] != null ? String(vars[n]) : m));
  return s;
}

/** File names under this build (or the shared /assets/) that the browser reports as failed: status 0 (blocked, network) or 4xx/5xx. */
// FX.426: the assets root the build was served from (/assets/ on the site, <folder>/assets/ in a packed edition), not a fixed /assets/
export function failedFromTiming(entries, build = BUILD, assets = build.replace(/apps\/[^/]+\/[^/]+\/$/, '')) {
  const out = [];
  out.status = {};   // name → the HTTP status (0 = no answer at all)
  for (const e of entries || []) {
    let u; try { u = new URL(e.name, location.href); } catch { continue; }
    if (u.origin !== location.origin || !u.pathname.startsWith(assets)) continue;
    if (!/\.(m?js|json|wasm)$/.test(u.pathname)) continue;
    const st = typeof e.responseStatus === 'number' ? e.responseStatus : null;
    if (st === null || (st !== 0 && st < 400)) continue;
    const name = u.pathname.startsWith(build) ? u.pathname.slice(build.length) : u.pathname;
    if (!out.includes(name)) { out.push(name); out.status[name] = st; }
  }
  return out;
}

/** The addresses a script's static imports name (a comment line or an import() is not one). */
export function staticImports(src) {
  const out = [];
  for (const m of String(src).matchAll(/(?:^|;)[ \t]*(?:(?:import|export)\b[^'"`;()=]*?\bfrom\s*|import\s*)["']([^"'\n]+)["']/gm)) out.push(m[1]);
  return out;
}

/**
 * Follow the entry's imports and ask for each file, to find the one that does not answer. The browser's timing list keeps only the first
 * 250 entries and BimCraft loads far more, and its error names the entry, not the file. Files already loaded come from the browser's cache.
 * `resolve(spec, parent)` → the address the page would ask for (its import map) or null. Stops at `max` failures or after `ms`.
 */
export async function walkImports(entry, resolve, get, { max = 3, ms = 20000, lanes = 12 } = {}) {
  const bad = [], seen = new Set([entry]), queue = [entry], end = Date.now() + ms;
  let busy = 0;
  const one = async (url) => {
    let r = null;
    try { r = await get(url); } catch { /* no answer: a blocker or the connection */ }
    if (!r || !r.ok) { bad.push({ url, status: r ? r.status : 0 }); return; }
    if (!/\.m?js$/.test(new URL(url).pathname)) return;
    let src; try { src = await r.text(); } catch { return; }
    for (const spec of staticImports(src)) { const u = resolve(spec, url); if (u && !seen.has(u)) { seen.add(u); queue.push(u); } }
  };
  await new Promise((done) => {
    const step = () => {
      while (busy < lanes && queue.length && bad.length < max && Date.now() < end) { busy++; one(queue.shift()).finally(() => { busy--; step(); }); }
      if (!busy) done();
    };
    step();
  });
  return bad.slice(0, max);
}

async function walk(build = BUILD) {
  let map = {};
  try { map = JSON.parse(document.querySelector('script[type="importmap"]')?.textContent || '{}').imports || {}; } catch { map = {}; }
  const abs = (u) => new URL(u, document.baseURI).href;
  const mapped = new Map(Object.entries(map).map(([k, v]) => [/^(\.{0,2}\/|[a-z]+:)/i.test(k) ? abs(k) : k, abs(v)]));
  const resolve = (spec, parent) => {
    const key = /^(\.{0,2}\/|[a-z]+:)/i.test(spec) ? new URL(spec, parent).href : spec;
    const u = mapped.get(key) || (key === spec && !/^[a-z]+:/i.test(spec) ? null : key);
    return u && new URL(u).origin === location.origin ? u : null;
  };
  const entry = resolve(ENTRY, import.meta.url);
  const bad = await walkImports(entry, resolve, (u) => fetch(u, { credentials: 'same-origin' }));
  const out = bad.map((b) => { const p = new URL(b.url).pathname; return p.startsWith(build) ? p.slice(build.length) : p; });
  out.status = Object.fromEntries(out.map((n, i) => [n, bad[i].status]));
  return out;
}

/** When the timing entries say nothing (a request an extension cancels may leave none), ask again for the files the page preloads, a few at a time. */
async function probe(build = BUILD, max = 3) {
  const hrefs = [...document.querySelectorAll('link[rel="modulepreload"]')].map((l) => l.href).filter((h) => { try { return new URL(h).pathname.startsWith(build); } catch { return false; } });
  const bad = [];
  for (let i = 0; i < hrefs.length && bad.length < max; i += 8) {
    await Promise.all(hrefs.slice(i, i + 8).map(async (h) => {
      try { const r = await fetch(h, { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); }
      catch { const p = new URL(h).pathname; bad.push(p.startsWith(build) ? p.slice(build.length) : p); }
    }));
  }
  return bad.slice(0, max);
}

function card(err, files) {
  if (document.querySelector('[data-bc-start-fail]')) return;
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.setAttribute('data-bc-start-fail', '');
  box.style.cssText = 'position:fixed;z-index:2147483000;left:50%;top:5rem;transform:translateX(-50%);width:min(34rem,calc(100vw - 2rem));'
    + 'box-sizing:border-box;padding:1rem 1.25rem;border-radius:.5rem;border:1px solid #c0392b;border-left-width:4px;'
    + 'background:var(--bs-body-bg,#fff);color:var(--bs-body-color,#212529);box-shadow:0 .5rem 1.5rem rgba(0,0,0,.25);font:inherit;line-height:1.45';
  const p = (txt, strong) => { const el = document.createElement(strong ? 'strong' : 'p'); el.textContent = txt; el.style.margin = strong ? '0 0 .5rem' : '0 0 .5rem'; el.style.display = 'block'; box.append(el); return el; };
  p(say('start.fail.title', 'BimCraft could not finish starting.'), true); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
  if (files.length) {
    const status = files.status || {}, named = files.map((f) => (status[f] ? `${f} (${status[f]})` : f));
    p(say('start.fail.file', 'A file it needs did not load: {file}.', { file: named.join(', ') })); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
    // an error status is the site's own answer: a blocker or a lost connection gives none
    if (files.some((f) => status[f] >= 400)) p(say('start.fail.server', 'The server answered with an error for this file, so the fault is on the site\'s side. Reload in a few minutes.')); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
    else p(say('start.fail.blocker', 'An ad or tracker blocker (a browser extension, or the browser\'s own blocking) can stop a file like this. Allow getcadcraft.com in the blocker, or open BimCraft in a window without extensions, then reload.')); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
  } else {
    p(say('start.fail.unknown', 'Part of the app did not load or stopped with an error. A blocker extension or a lost connection is the usual cause: allow getcadcraft.com in the blocker or check the connection, then reload.')); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
  }
  const det = document.createElement('details');
  const sum = document.createElement('summary'); sum.textContent = say('start.fail.details', 'What the browser said'); // i18n-ignore: English fallback: the app did not start, so no catalog is loaded
  const pre = document.createElement('pre'); pre.style.cssText = 'white-space:pre-wrap;font-size:.8rem;margin:.25rem 0 .5rem';
  pre.textContent = String((err && (err.stack || err.message)) || err || '');
  det.append(sum, pre); box.append(det);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'btn-plot btn-sm-cc';
  btn.textContent = say('start.fail.reload', 'Reload');
  btn.addEventListener('click', () => location.reload());
  box.append(btn);
  document.body.append(box);
  try { document.documentElement.setAttribute('data-bc-start', 'failed'); } catch { /* ignore */ }
  try { window.ccAppReady?.(); } catch { /* the start chip goes: the page is not loading any more */ }
}

async function check() {
  try {
    await import(ENTRY);
    document.documentElement.setAttribute('data-bc-start', 'ok');
  } catch (err) {
    let files = [];
    try { files = failedFromTiming(performance.getEntriesByType('resource')); } catch { files = []; }
    if (!files.length) { try { files = await walk(); } catch { files = []; } }
    if (!files.length) { try { files = await probe(); } catch { files = []; } }
    card(err, files);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check, { once: true });
  else check();
}
