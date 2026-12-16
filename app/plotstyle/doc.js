/* SPDX-License-Identifier: Apache-2.0 */
// plotstyle/doc.js — the ACI colour functions of cadcraft/dev/doc.js, cut unchanged by tools/bimcraft-test/plotstyle-sync.mjs. Never edit.

// Colours (AutoCAD Color Index)

const ACI_BASE = { 1: '#ff0000', 2: '#ffff00', 3: '#00ff00', 4: '#00ffff', 5: '#0000ff', 6: '#ff00ff', 7: '#ffffff', 8: '#808080', 9: '#c0c0c0' };
const ACI_GRAYS = ['#333333', '#505050', '#696969', '#828282', '#bebebe', '#ffffff'];

/** The darker shades of a hue, as AutoCAD draws them: colours x2/x3 at 165 of 255, x4/x5 at 127, x6/x7 at 76, x8/x9 at 38. */
export const ACI_SHADES = Object.freeze([255, 165, 127, 76, 38]);
/**
 * '#rrggbb' for an ACI number; ACI 7 is reported as 'ink' (black on paper, white on a dark screen).
 * The colours AutoCAD draws with (sampled on AutoCAD 2027's screen: 92 is 0,165,0; 94 is 0,127,0; 142 is 0,124,165; 172 is 0,0,165),
 * which are darker than the ones its colour dialog names for the same numbers (0,204,0; 0,153,0; 0,153,204; 0,0,204).
 */
export function aciHex(i) {
  if (i === 7) return 'ink';
  if (ACI_BASE[i]) return ACI_BASE[i];
  if (i >= 250 && i <= 255) return ACI_GRAYS[i - 250];
  if (i < 10 || i > 249) return 'ink';
  const hue = Math.floor((i - 10) / 10) * 15, j = (i - 10) % 10;
  return shadeHex(hue, j % 2 === 0 ? 1 : 0.5, ACI_SHADES[j >> 1]);
}
/** A hue at full brightness (each part cut to a whole number), then scaled to the shade. */
function shadeHex(h, s, shade) {
  const f = (n) => { const k = (n + h / 60) % 6; return 1 - s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => { const c = Math.floor(x * 255 + 1e-9); return (shade === 255 ? c : Math.round(c * shade / 255)).toString(16).padStart(2, '0'); }).join('');
}

// nearestAci's answers by colour, and the 255 colours as numbers: a plot asks for every object's colour (pen tables), 300 ms on a sheet of 1,000 objects.
// (above the function, so bimcraft's plotstyle-sync cut takes them too)
const nearestMemo = new Map();
let ACI_RGB = null;
/** Nearest ACI (1–255) for a '#rrggbb' — used when writing R12 DXF, which has no true colour. */
export function nearestAci(hex) {
  const key = String(hex).toLowerCase(), hit = nearestMemo.get(key);
  if (hit !== undefined) return hit;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex);
  ACI_RGB ||= Array.from({ length: 256 }, (_, i) => (i ? rgb(aciHex(i) === 'ink' ? '#ffffff' : aciHex(i)) : null));
  let best = 7, bd = Infinity;
  for (let i = 1; i <= 255; i++) {
    const [r2, g2, b2] = ACI_RGB[i], d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (nearestMemo.size > 4096) nearestMemo.clear();
  nearestMemo.set(key, best);
  return best;
}
