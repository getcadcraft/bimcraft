/* SPDX-License-Identifier: Apache-2.0 */
/**
 * looks.js — two ready looks for the Color tab (MW.63): White model and Pastel by kind. No DOM; bin/test-bimcraft.mjs --color.
 * Both return the shape colorBy returns ({ kind, legend: [{ label, value, keys, color, count }], colorOf }) so the legend,
 * isolate by click and schemes work as for a property.
 *
 *   KINDS                 the eleven kinds, in legend order
 *   kindOf(cls)           'IfcWall' → 'wall' …; any class not listed is 'other' (so every class falls in a kind)
 *   PASTEL[theme][kind]   soft colours (light = Paper, dark = Model); black text reads on every one (see the test)
 *   WHITE[theme]          the one colour of the white model
 *   lookBy(ix, look, { theme, keepGlass }) → colorBy's shape + { look, keepGlass }
 *   lookSchemeOf(c) → { format 'bimcraft-color-scheme', version 1, look, keepGlass, kinds: [{ kind, color }] | white: '#rrggbb' }
 *   readLookScheme(o) → { ok, scheme, error }   (readScheme in ifc-props.js hands a file with a `look` here)
 *   applyLookScheme(ix, scheme) → lookBy's shape with the scheme's colours
 */
export const KINDS = ['wall', 'floor', 'roof', 'door', 'window', 'stair', 'furniture', 'structure', 'services', 'site', 'other'];
export const LOOKS = ['white', 'pastel'];
// one table: a class belongs to the first kind whose prefix it starts with
const GROUPS = [
  ['wall', ['IfcWall', 'IfcCurtainWall']],
  ['floor', ['IfcSlab', 'IfcCovering', 'IfcPlate']],
  ['roof', ['IfcRoof']],
  ['door', ['IfcDoor']],
  ['window', ['IfcWindow']],
  ['stair', ['IfcStair', 'IfcRamp', 'IfcRailing']],
  ['furniture', ['IfcFurniture', 'IfcFurnishing', 'IfcSystemFurniture']],
  ['structure', ['IfcColumn', 'IfcBeam', 'IfcMember', 'IfcFooting', 'IfcPile']],
  ['services', ['IfcPipe', 'IfcDuct', 'IfcCable', 'IfcFlow', 'IfcDistribution', 'IfcAirTerminal', 'IfcSanitaryTerminal', 'IfcLightFixture', 'IfcOutlet', 'IfcAlarm', 'IfcFireSuppression', 'IfcElectric', 'IfcPump', 'IfcBoiler', 'IfcValve', 'IfcFan', 'IfcTank', 'IfcSwitchingDevice', 'IfcSensor', 'IfcActuator']],
  ['site', ['IfcGeographicElement', 'IfcSite', 'IfcSign', 'IfcTransportElement']],
];
export function kindOf(cls) {
  const c = String(cls || '');
  for (const [k, ps] of GROUPS) if (ps.some((p) => c.startsWith(p))) return k;
  return 'other';
}
export const PASTEL = {
  light: { wall: '#F5A58F', floor: '#E6D9A0', roof: '#C9A6D9', door: '#F7C070', window: '#A0D8F0', stair: '#B2E08C', furniture: '#F2A6C6', structure: '#9FAEEE', services: '#86E3CC', site: '#E4EA78', other: '#D9D9D9' },
  dark: { wall: '#E39A86', floor: '#C4B38A', roof: '#AE87BF', door: '#E0A04E', window: '#6FBCE0', stair: '#8CCB66', furniture: '#D88CB0', structure: '#8294DC', services: '#5FC9B0', site: '#C9CE5A', other: '#A9AEB4' },
};
export const WHITE = { light: '#ffffff', dark: '#d8dde3' };
const GLASS = (cls) => /^IfcWindow|^IfcCurtainWall/.test(String(cls || ''));
const HEX = /^#[0-9a-f]{6}$/i;

function build(ix, rows, glass) {
  const legend = rows.map((r) => ({ ...r, keys: [] }));
  const at = new Map(legend.map((l, i) => [l.value, i]));
  for (const id of ix.ids) {
    const cls = ix.value('cls', id);
    if (glass && GLASS(cls)) continue;   // keeps its own see-through look
    const l = legend[at.get(rows.length === 1 ? 'all' : kindOf(cls))];
    if (l) l.keys.push(ix.keyBase + id);
  }
  const colorOf = new Map();
  for (const l of legend) { l.count = l.keys.length; for (const k of l.keys) colorOf.set(k, l.color); }
  return { legend: rows.length === 1 ? legend : legend.filter((l) => l.count), colorOf };
}

export function lookBy(ix, look, { theme = 'light', keepGlass = true } = {}) {
  const th = theme === 'dark' ? 'dark' : 'light';
  if (look === 'white') return { kind: 'category', look, keepGlass, ...build(ix, [{ label: 'white', value: 'all', color: WHITE[th] }], keepGlass) };
  return { kind: 'category', look: 'pastel', keepGlass: false, ...build(ix, KINDS.map((k) => ({ label: k, value: k, kind: k, color: PASTEL[th][k] })), false) };
}

export function lookSchemeOf(c) {
  const o = { format: 'bimcraft-color-scheme', version: 1, look: c.look, keepGlass: !!c.keepGlass };
  if (c.look === 'white') o.white = c.legend[0].color;
  else o.kinds = KINDS.map((k) => ({ kind: k, color: (c.legend.find((l) => l.kind === k) || {}).color || PASTEL.light[k] }));
  return o;
}

export function readLookScheme(o) {
  if (!LOOKS.includes(o.look)) return { ok: false, error: 'look' };
  const color = (v) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : null);
  const s = { format: o.format, version: 1, look: o.look, keepGlass: o.keepGlass !== false };
  if (o.look === 'white') { s.white = color(o.white); if (!s.white) return { ok: false, error: 'rows' }; }
  else {
    if (!Array.isArray(o.kinds)) return { ok: false, error: 'rows' };
    s.kinds = KINDS.map((k) => ({ kind: k, color: color((o.kinds.find((x) => x && x.kind === k) || {}).color) || PASTEL.light[k] }));
  }
  return { ok: true, scheme: s };
}

export function applyLookScheme(ix, s) {
  const rows = s.look === 'white' ? [{ label: 'white', value: 'all', color: s.white }] : s.kinds.map((x) => ({ label: x.kind, value: x.kind, kind: x.kind, color: x.color }));
  return { kind: 'category', look: s.look, keepGlass: s.look === 'white' && s.keepGlass, ...build(ix, rows, s.look === 'white' && s.keepGlass), missing: false, unmatched: 0, scheme: true };
}
