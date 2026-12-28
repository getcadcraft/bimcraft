/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ventilation-uses.js : the rates list of the Ventilation tab as a CSV file, out and back in (MW.1418). No DOM, no imports:
 * tools/bimcraft-test/ventilation-need-test.mjs runs it in Node. No use and no rate is built in: the file holds only what the person typed.
 *
 *   ratesCsv(rates, { head, imperial }) → text      head = six column names without units (the caller's language)
 *   readRatesCsv(text, { allNames }) → { ok: true, rows: { use: rule } } | { ok: false, line, reason, vars }
 *   mergeRates(rates, rows) → { rates, changed, added }   a row with the same use name (any case) replaces it, the others are added
 *
 * Columns: use, rule (ach | people), air changes an hour, air per person, air per area, area per person (m²). Flows are L/s in the file, or cfm
 * when the heading says cfm (an inch project), as on screen. A comma or a semicolon separates; a number may have a decimal point or a comma.
 */
const LPS_PER_CFM = 0.47194745;
const RISKY = /^[=+\-@\t\r]/;
const HEAD = ['Room use', 'Rule', 'Air changes an hour', 'Air per person', 'Air per area', 'Area per person'];   // i18n-ignore: the fallback heading for a caller that hands none; the tab hands translated names
const KEYS = ['ach', 'perPersonLps', 'perM2Lps', 'areaPerPersonM2'];
const FLOW = new Set(['perPersonLps', 'perM2Lps']);

export function ratesCsv(rates, { head = HEAD, imperial = false } = {}) {
  const flow = imperial ? 'cfm' : 'L/s';
  const units = ['', '', '1/h', flow, flow + '/m²', 'm²'];
  const cell = (v) => { let s = String(v ?? ''); if (RISKY.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",;\t\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const num = (k, x) => { const v = Number(x) > 0 ? Number(x) : 0; return String(FLOW.has(k) && imperial ? Math.round((v / LPS_PER_CFM) * 1e6) / 1e6 : v); };
  const out = [head.map((h, i) => (units[i] ? h + ' (' + units[i] + ')' : h))];
  for (const [use, r] of Object.entries(rates || {})) out.push([use, r.mode === 'people' ? 'people' : 'ach', ...KEYS.map((k) => num(k, r[k]))]);
  return out.map((row) => row.map(cell).join(',')).join('\n') + '\n';
}

/** Splits CSV text into records, each with the line of the file it starts on. */
function records(text, sep) {
  const out = [];
  let cells = [], cur = '', q = false, line = 1, start = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else { if (c === '\n') line++; cur += c; }
    } else if (c === '"' && cur.trim() === '') { q = true; cur = ''; }
    else if (c === sep) { cells.push(cur); cur = ''; }
    else if (c === '\n') { cells.push(cur.replace(/\r$/, '')); out.push({ line: start, cells }); cells = []; cur = ''; line++; start = line; }
    else cur += c;
  }
  if (q) return { bad: start };
  if (cur !== '' || cells.length) { cells.push(cur.replace(/\r$/, '')); out.push({ line: start, cells }); }
  return { list: out };
}

export function readRatesCsv(text, { allNames = [] } = {}) {
  const s = String(text || '').replace(/^\uFEFF/, '');
  const no = (line, reason, vars = {}) => ({ ok: false, line, reason, vars });
  const first = s.split('\n', 1)[0].replace(/"(?:[^"]|"")*"/g, '');   // separators inside a quoted heading do not count
  const sep = [';', '\t', ','].find((c) => first.includes(c)) || ',';
  const p = records(s, sep);
  if (p.bad) return no(p.bad, 'quote');
  const list = p.list;
  while (list.length && list[list.length - 1].cells.every((c) => !c.trim())) list.pop();
  const head = list[0]?.cells || [];
  const flow = /cfm/i.test(head[3] || '') ? LPS_PER_CFM : /L\s*\/\s*s/i.test(head[3] || '') ? 1 : 0;
  const flowArea = /cfm/i.test(head[4] || '') ? LPS_PER_CFM : /L\s*\/\s*s/i.test(head[4] || '') ? 1 : 0;
  if (head.length < 6 || !flow || !flowArea) return no(1, 'heading');
  const rows = {}, seen = new Set(), all = new Set(['all', ...allNames].map((x) => String(x).trim().toLowerCase()));
  for (const { line, cells } of list.slice(1)) {
    if (cells.every((c) => !c.trim())) continue;
    if (cells.length < 6 || cells.slice(6).some((c) => c.trim())) return no(line, 'columns', { n: cells.length });
    let use = cells[0].trim();
    if (use[0] === "'" && RISKY.test(use.slice(1))) use = use.slice(1);
    if (!use || use === '__proto__') return no(line, 'name');
    if (all.has(use.toLowerCase())) use = 'all';
    if (seen.has(use.toLowerCase())) return no(line, 'twice', { use });
    seen.add(use.toLowerCase());
    const mode = cells[1].trim().toLowerCase();
    if (mode !== 'ach' && mode !== 'people') return no(line, 'rule', { value: cells[1].trim() });
    const rule = { mode };
    for (let i = 0; i < KEYS.length; i++) {
      const raw = cells[i + 2].trim();
      if (raw && !/^(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/.test(raw)) return no(line, /^-/.test(raw) ? 'negative' : 'number', { value: raw });
      const v = raw ? Number(raw.replace(',', '.')) : 0;
      if (!Number.isFinite(v)) return no(line, 'number', { value: raw });
      rule[KEYS[i]] = v * (i === 1 ? flow : i === 2 ? flowArea : 1);
    }
    rows[use] = rule;
  }
  if (!seen.size) return no(1, 'empty');
  return { ok: true, rows };
}

const same = (a, b) => a.mode === b.mode && KEYS.every((k) => { const x = Number(a[k]) || 0, y = Number(b[k]) || 0; return Math.abs(x - y) <= 1e-5 * Math.max(1, Math.abs(x), Math.abs(y)); });
/** A row of the same name (any case) keeps its spelling and takes the file's rates; a row that says the same is not counted. */
export function mergeRates(rates, rows) {
  const out = { ...rates };
  let changed = 0, added = 0;
  for (const [use, rule] of Object.entries(rows)) {
    const have = Object.keys(out).find((u) => u.toLowerCase() === use.toLowerCase());
    if (have === undefined) { out[use] = rule; added++; } else if (!same(out[have], rule)) { out[have] = rule; changed++; }
  }
  return { rates: out, changed, added };
}
