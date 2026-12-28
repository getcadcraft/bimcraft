/* SPDX-License-Identifier: Apache-2.0 */
/**
 * acoustics-panels.js — a schedule of acoustic panels per room (0.16 MW.1079). DOM-free.
 * An absorption figure holds for the mounting it was measured with. A panel keeps the figures, how it was rated, how it is mounted and where the
 * figures come from (text the person types: nothing here reads or verifies a report); the check compares the two mountings the person typed.
 * A panel ADDS its absorption to the room (area × α per band); it does not take area from the finish under it.
 *
 *   cleanPanel(raw) → panel | null     cleanPanels(list) → [panel] (at most 60)
 *   panelAlpha(panel, MATERIALS) → [6] | null     panelExtras(panels, MATERIALS) → [{ name, a:[6] }]
 *   sameMounting(a, b) → 'same' | 'differs' | 'unknown'
 *   scheduleRows(rooms, panelsByRoom, MATERIALS) → rows     scheduleCsv(rows, L) → text     panelProblems(rows, t) → [problem]
 */
export const MAX_PANELS = 60;
export const SURFACES = ['wall', 'ceiling', 'free'];
export const KINDS = ['direct', 'gap', 'hung', 'unknown'];
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** A mounting { kind, mm? } → a valid one (the distance only for gap and hung, 1 to 2000 mm) or null. */
export function cleanMounting(m) {
  if (!m || typeof m !== 'object') return { kind: 'unknown' };
  if (!KINDS.includes(m.kind)) return null;
  if (m.kind === 'direct' || m.kind === 'unknown') return { kind: m.kind };
  const mm = Number(m.mm);
  if (!finite(mm) || mm < 1 || mm > 2000) return null;
  return { kind: m.kind, mm: Math.round(mm * 10) / 10 };
}

export function cleanPanel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name ?? '').trim().slice(0, 80);
  if (!name) return null;
  const surface = SURFACES.includes(raw.surface) ? raw.surface : null;
  if (!surface) return null;
  const area = Number(raw.area_m2);
  if (!finite(area) || area <= 0 || area > 100000) return null;
  let alpha = null;
  if (raw.alpha != null) {
    if (!Array.isArray(raw.alpha) || raw.alpha.length !== 6) return null;
    alpha = raw.alpha.map(Number);
    if (!alpha.every((a) => finite(a) && a >= 0 && a <= 1.5)) return null;
  }
  const finish = raw.finish == null || raw.finish === '' ? null : String(raw.finish).slice(0, 60);
  const rated = cleanMounting(raw.rated), built = cleanMounting(raw.built);
  if (!rated || !built) return null;
  const id = String(raw.id ?? '').slice(0, 40) || 'p' + Math.random().toString(36).slice(2, 9);
  return { id, name, surface, area_m2: Math.round(area * 1e4) / 1e4, alpha, finish, rated, built, source: String(raw.source ?? '').trim().slice(0, 120) };
}

export const cleanPanels = (list) => (Array.isArray(list) ? list : []).map(cleanPanel).filter(Boolean).slice(0, MAX_PANELS);

/** The six figures: the panel's own, else the named finish's; null when it has neither (it then adds nothing). */
export function panelAlpha(panel, MATERIALS) {
  if (panel.alpha) return panel.alpha.slice();
  const m = panel.finish && MATERIALS && MATERIALS[panel.finish];
  return m && Array.isArray(m.alpha) && m.alpha.length === 6 ? m.alpha.slice() : null;
}

export function panelExtras(panels, MATERIALS) {
  const out = [];
  for (const p of panels || []) {
    const a = panelAlpha(p, MATERIALS);
    if (a) out.push({ name: p.name, a: a.map((x) => p.area_m2 * x) });
  }
  return out;
}

/** 'unknown' if either is unknown; same when kinds match and (for gap and hung) the distances are within 10 % or 5 mm. */
export function sameMounting(a, b) {
  if (!a || !b || a.kind === 'unknown' || b.kind === 'unknown') return 'unknown';
  if (a.kind !== b.kind) return 'differs';
  if (a.kind === 'direct') return 'same';
  const d = Math.abs(a.mm - b.mm);
  return d <= 5 || d <= 0.1 * Math.max(a.mm, b.mm) ? 'same' : 'differs';
}

const r05 = (v) => Math.round(v / 0.05) * 0.05;
const MID = [1, 2, 3, 4];   // 250 to 2000 Hz in the six bands

export function scheduleRows(rooms, panelsByRoom, MATERIALS) {
  const rows = [];
  for (const r of rooms || []) {
    for (const p of (panelsByRoom && panelsByRoom[r.id]) || []) {
      const a = panelAlpha(p, MATERIALS);
      const mean = a ? Math.round(r05(MID.reduce((s, i) => s + a[i], 0) / MID.length) * 100) / 100 : null;
      rows.push({ level: r.levelName || '', room: r.name || '', roomId: r.id, id: p.id, panel: p.name, surface: p.surface, area_m2: p.area_m2, alpha: a, mean, rated: p.rated, built: p.built, check: sameMounting(p.rated, p.built), source: p.source || '' });
    }
  }
  const c = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return rows.sort((x, y) => c(x.level, y.level) || c(x.room, y.room) || c(x.panel, y.panel));
}

export const mountingWord = (m, w) => (m.kind === 'gap' || m.kind === 'hung' ? w[m.kind] + ' ' + m.mm + ' mm' : w[m.kind]);

export const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** L: { head: [level, room, panel, surface, area, 125…4000 (six), mean, rated, built, check, source], surface:{wall,ceiling,free}, mounting:{direct,gap,hung,unknown}, check:{same,differs,unknown} } */
export function scheduleCsv(rows, L) {
  const out = [L.head];
  for (const r of rows) out.push([r.level, r.room, r.panel, L.surface[r.surface], r.area_m2.toFixed(2), ...(r.alpha ? r.alpha.map((x) => x.toFixed(2)) : ['', '', '', '', '', '']), r.mean == null ? '' : r.mean.toFixed(2),
    mountingWord(r.rated, L.mounting), mountingWord(r.built, L.mounting), L.check[r.check], r.source]);
  return '﻿' + out.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** One problem per row that differs; one line counting the rows with an unknown mounting. t(key, vars) is the language function. */
export function panelProblems(rows, t) {
  const out = [], W = mw(t);
  for (const r of rows) if (r.check === 'differs') {
    const vars = { room: r.room, panel: r.panel, rated: mountingWord(r.rated, W), built: mountingWord(r.built, W) };
    out.push({ id: 'mount-' + r.id, code: 'acoustics.panel.mounting', severity: 'warning', msg: { key: 'eg49.pn.problem', vars }, text: t('eg49.pn.problem', vars), source: { kind: 'engine', name: 'bimcraft.acoustics.panels' }, room: r.room, panel: r.panel });
  }
  const n = rows.filter((r) => r.check === 'unknown').length;
  if (n) out.push({ id: 'unknown-count', code: 'acoustics.panel.unknown', severity: 'note', msg: { key: 'eg49.pn.unknown', vars: { n } }, text: t('eg49.pn.unknown', { n }), source: { kind: 'engine', name: 'bimcraft.acoustics.panels' }, count: n });
  return out;
}
const mw = (t) => ({ direct: t('eg49.pn.m.direct'), gap: t('eg49.pn.m.gap'), hung: t('eg49.pn.m.hung'), unknown: t('eg49.pn.m.unknown') });
