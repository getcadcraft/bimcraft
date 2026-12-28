// SPDX-License-Identifier: Apache-2.0
/* i18n-ignore-file: material name words used to recognise glass, not UI text */
/**
 * likely-limits.js: the limits of the audit's "Likely mistakes" rule set (0.16 MW.1781), and what counts as a glass material. No DOM.
 * One table: a row has a low and / or a high limit in mm (mass.volume in m³, mass.roomfill in %). The figures are CadCraft's starting
 * values, not a standard; a project keeps its own over them (only the rows that differ).
 *
 *   LIKELY_LIMITS                 [{ id, unit, low?, high }]   in the order the list shows them
 *   cleanLikelyLimits(own)        → { id: { low, high } }      the usual values with a project's own over them (bad figures ignored)
 *   ownLikelyLimits(limits)       → { id: { low?, high? } }    only what differs from the usual values (what is stored)
 *   isGlassName(name)             → bool                       the material name says solid glass (not glass wool, fibre or blocks)
 *   isGlassMaterial(names)        → bool                       every layer is glass (air gaps aside) and at least one is
 */
export const LIKELY_LIMITS = Object.freeze([
  { id: 'glass.thickness', unit: 'mm', high: 60 },
  { id: 'mass.wall', unit: 'mm', high: 1000 },
  { id: 'mass.slab', unit: 'mm', high: 1500 },
  { id: 'mass.volume', unit: 'm3', high: 50 },
  { id: 'mass.roomfill', unit: 'pct', high: 80 },
  { id: 'door.width', unit: 'mm', low: 500, high: 2500 },
  { id: 'door.height', unit: 'mm', low: 1800, high: 3500 },
  { id: 'window.width', unit: 'mm', low: 200, high: 6000 },
  { id: 'wall.height', unit: 'mm', low: 300, high: 20000 },
  { id: 'wall.thickness', unit: 'mm', low: 40, high: 1000 },
  { id: 'column.side', unit: 'mm', low: 80, high: 2500 },
  { id: 'beam.depth', unit: 'mm', low: 50, high: 3000 },
  { id: 'stair.riser', unit: 'mm', low: 100, high: 220 },
  { id: 'stair.going', unit: 'mm', low: 200, high: 450 },
  { id: 'slab.thickness', unit: 'mm', low: 50, high: 1500 },
  { id: 'room.height', unit: 'mm', low: 2000, high: 12000 },
].map(Object.freeze));

const good = (v) => Number.isFinite(v) && v > 0 && v < 1e9;
export function cleanLikelyLimits(own = null) {
  const out = {};
  for (const r of LIKELY_LIMITS) {
    const o = own && typeof own === 'object' && Object.prototype.hasOwnProperty.call(own, r.id) ? own[r.id] : null;
    let low = r.low !== undefined && good(o?.low) ? o.low : r.low, high = good(o?.high) ? o.high : r.high;
    if (low !== undefined && low > high) { low = r.low; high = r.high; }
    out[r.id] = { low, high };
  }
  return out;
}
export function ownLikelyLimits(limits) {
  const c = cleanLikelyLimits(limits), out = {};
  for (const r of LIKELY_LIMITS) {
    const d = {};
    if (r.low !== undefined && c[r.id].low !== r.low) d.low = c[r.id].low;
    if (c[r.id].high !== r.high) d.high = c[r.id].high;
    if (Object.keys(d).length) out[r.id] = d;
  }
  return out;
}

// "glass" in the languages the apps ship. Latin, Greek, Cyrillic and other alphabetic words are matched whole (Dutch, German and Nordic
// compounds by their ending: Floatglas, Isolierglas); Chinese, Japanese, Korean and Thai have no spaces, so they are matched inside.
const WORDS = new Set(['glass', 'glazing', 'glas', 'verre', 'vidrio', 'vidro', 'vetro', 'szkło', 'szklo', 'sklo', 'стекло', 'скло', 'шкло', 'шыны', 'айнек', 'cam', 'şüşə', 'üveg', 'lasi', 'klaas', 'stikls', 'stiklas', 'sticlă', 'sticla', 'staklo', 'стакло', 'steklo', 'стъкло', 'gler', 'γυαλί', 'ύαλος', 'xham', 'vidre', 'ապակի', 'მინა', 'شیشه', 'شيشه', 'زجاج', 'זכוכית', 'शीशा', 'कांच', 'काँच', 'काच', 'काँचो', 'কাঁচ', 'কাচ', 'কাঁচের', 'கண்ணாடி', 'గాజు', 'kính', 'kaca', 'salamin', 'kioo', 'ingilazi', 'መስታወት', 'ကြောင်မှန်', 'ຈົກ', 'កញ្ចក់', 'вереничко', 'shyny', 'oyna', 'шиша', 'ойна', 'шил', 'ŝipe']);
const INSIDE = ['玻璃', 'ガラス', '유리', 'กระจก'];
const NOT = /wool|wolle|wol\b|laine|lana\b|lã\b|wełna|vata|vatt|fib(er|re)|faser|vezel|reinforc|grc|gfk|grp|frp|block|brick|baustein|stein\b|vlna|вата|волокн|пластик|棉|玻璃钢|玻璃鋼|纤|纖|ウール|繊維|섬유|면\b|ใย|glazed|glasur/i;
export function isGlassName(name) {
  const s = String(name ?? '').toLowerCase().normalize('NFC');
  if (!s || NOT.test(s)) return false;
  if (INSIDE.some((w) => s.includes(w))) return true;
  return (s.match(/[\p{L}\p{M}]+/gu) || []).some((w) => WORDS.has(w) || (w.length > 4 && /(glas|glass)$/.test(w) && !/(plexi|peri)/.test(w)));
}
const GAP = /^(air|air ?gap|cavity|gap|argon|krypton|luft|air space|lame d'air|cámara de aire|intercapedine)\b/i;
export function isGlassMaterial(names) {
  const list = (names || []).map((n) => String(n).trim()).filter(Boolean);
  return list.some(isGlassName) && list.every((n) => isGlassName(n) || GAP.test(n));
}
