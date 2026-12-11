/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/gas-table.js — the gas sizing result as tables of text in the project's units (MW.452). DOM-free; words come in as `words(key, vars)`.
 * One builder for the Calculations pane, the CSV and the sheet schedule, so the three always agree.
 *
 *   gasPipeTable(res, { imperial, words, len }) → { head, rows: [[zone, pipe, load, flow, length used, size, drop, pressure at the far end]], zones: [{ id, text }], ids: [[run guid]] }
 *   gasAppTable(res, { imperial, words }) → { head, rows: [[appliance, zone, input, least pressure, pressure left, ok]] }
 *   gasPressure(kpa, imperial) → text: in. w.c. below 10 kPa in an inch project, psi above; kPa in a metric one
 *   gasCsv(rows, head, settings) → CSV text (the settings first)
 */
import { show, mark } from '../mep-calc-units.js';

export const gasPressure = (kpa, imperial) => {
  if (!Number.isFinite(kpa)) return '—';
  if (!imperial) return String(Math.round(kpa * 1000) / 1000) + ' kPa';   // i18n-ignore: unit mark
  return kpa < 10 ? show('gaspressure', kpa, true) + ' in. w.c.' : show('pressure', kpa, true) + ' psi';   // i18n-ignore: unit marks
};

export function gasPipeTable(res, { imperial = false, words = (k) => k, len = (m) => String(Math.round(m * 100) / 100) } = {}) {
  const head = words('mepc.gas.head.pipes', {}).split('|');
  const rows = [], ids = [], zones = [];
  let n = 0;
  for (const z of res.zones) {
    const segs = res.segs.filter((s) => s.zone === z.id);
    zones.push({ id: z.id, text: words('mepc.gas.zone', { n: z.id + 1, start: gasPressure(z.startKpa, imperial), len: len(z.longestM), drop: gasPressure(z.allowedKpa, imperial) }) });
    for (const s of segs) {
      n++;
      const end = res.tree?.segOf?.get(s.id)?.b;
      rows.push([String(z.id + 1), 'P' + n, show('heatinput', s.kw, imperial) + ' ' + mark('heatinput', imperial), show('gasflow', s.cfh / 35.3146667, imperial) + ' ' + mark('gasflow', imperial), len(s.usedM), s.size || '—', s.dropKpa == null ? '—' : gasPressure(s.dropKpa, imperial), end != null && res.pressureAt?.has(end) ? gasPressure(res.pressureAt.get(end), imperial) : '—']);
      ids.push([s.run]);
    }
  }
  return { head, rows, zones, ids };
}

export function gasAppTable(res, { imperial = false, words = (k) => k } = {}) {
  const head = words('mepc.gas.head.apps', {}).split('|');
  const rows = res.apps.map((a) => [a.label, String(a.zone + 1), show('heatinput', a.kw, imperial) + ' ' + mark('heatinput', imperial), gasPressure(a.minKpa, imperial), gasPressure(a.kpa, imperial), words(a.ok ? 'mepc.gas.ok' : 'mepc.gas.low', {})]);
  return { head, rows };
}

const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const gasCsv = (blocks) => blocks.map((rows) => rows.map((r) => r.map(q).join(',')).join('\n')).join('\n\n') + '\n';
