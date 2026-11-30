/* SPDX-License-Identifier: Apache-2.0 */
/**
 * swap-check.js — before a placed generic object is replaced by a real product, compare the two and say what differs (0.12 SU.1813,
 * /suggest #1813: "check parameters of equipment and size with the generic one"). DOM-free and IMPORT-FREE: Node tests run it, the
 * Library tab shows it under "Swap … to this", the MEP equipment and valve Replace boxes show it, and the assistant tool
 * product_compare returns it.
 *
 * It compares what both sides SAY about themselves; nothing is measured from a shape but its box:
 *   class      the IFC class (a pump replaced by a tank is said)
 *   size       width, depth, height (mm): a difference over `tol` (default 5 mm, or 5 %) is listed, bigger or smaller
 *   ports      connections paired by kind (pipe | duct) and system, then by size; each pair whose size, shape or flow direction
 *              differs is listed, and so is every connection one side has and the other does not
 *   ratings    electrical (volts, phase, amps, kW, hp, Hz) and plumbing (cw, hw, …) values both sides state and that differ
 *
 *   describeItem(item) → side       a LibraryCraft item (libitem.js format 1), read as the variant it is
 *   describeFamily(fam) → side      a manufacturer's family (mep/oem-families.js)
 *   describePlaced({ cls, equipment (CadCraft_Equipment values), ports }) → side   ports as mep/ports.js reads them, or [] when none
 *   compareSides(from, to, { tol, rel }) → { ok, diffs: [{ what, key, fill, level ('stop' | 'check') }], same: [what…] }
 *       key = the i18n key of the sentence, fill = its values; 'stop' = a connection would be left open or the wrong kind,
 *       'check' = a size or rating to look at
 *   side = { name, cls, w, d, h, ports: [{ name, kind, system, shape, size, h, nominal, direction }], elec: {}, plumb: {} }
 */
const DUCT = ['supply', 'return', 'exhaust', 'outside'];
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
const r1 = (v) => Math.round(v * 10) / 10;
const portKind = (p) => (p.kind === 'duct' || p.kind === 'pipe' ? p.kind : DUCT.includes(p.system) || p.shape === 'rect' || p.shape === 'oval' ? 'duct' : 'pipe');
const cleanPort = (p) => ({ name: String(p.name ?? p.portName ?? ''), kind: portKind(p), system: p.system || '', shape: p.shape || 'round', size: num(p.size) ?? num(p.w), h: num(p.h), nominal: p.nominal ? String(p.nominal) : '', direction: p.direction || flowDir(p.flow) || 'both' });
function flowDir(f) { return f === 'SINK' ? 'in' : f === 'SOURCE' ? 'out' : f === 'SOURCEANDSINK' ? 'both' : ''; }
function boxOf(body) {
  if (!body) return null;
  if (body.type === 'box') return { w: num(body.w), d: num(body.d), h: num(body.h) };
  const P = body.positions;
  if (!P || P.length < 3) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = Number(P[i + k]); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return lo.every(Number.isFinite) ? { w: num(hi[0] - lo[0]), d: num(hi[1] - lo[1]), h: num(hi[2] - lo[2]) } : null;
}
const strMap = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => [k, String(v)]));

export function describeItem(item) {
  const p = item?.params || {}, b = boxOf(item?.body) || {};
  return { name: item?.name || '', cls: item?.ifc?.class || '', w: num(p.width) ?? b.w ?? null, d: num(p.depth) ?? b.d ?? null, h: num(p.height) ?? b.h ?? null,
    ports: (item?.ports || []).map(cleanPort), elec: strMap(p.elec), plumb: strMap(p.plumb) };
}
export function describeFamily(fam) {
  const b = boxOf({ type: 'mesh', positions: fam?.body?.positions }) || {};
  return { name: fam?.name || '', cls: '', w: b.w ?? null, d: b.d ?? null, h: b.h ?? null, ports: (fam?.ports || []).map(cleanPort), elec: {}, plumb: {} };
}
/** A placed element: its class, its CadCraft_Equipment values (Width, Depth, Height in the file's length unit, read as mm by the caller) and its ports. */
export function describePlaced({ name = '', cls = '', equipment = {}, ports = [] } = {}) {
  const e = equipment || {}, elec = {}, plumb = {};
  for (const [k, v] of Object.entries(e)) {
    if (v === '' || v === null || v === undefined) continue;
    if (/^Elec[A-Z]/.test(k)) elec[k.slice(4).toLowerCase()] = String(v);
    else if (/^Plumb[A-Z]/.test(k)) plumb[k.slice(5).toLowerCase()] = String(v);
  }
  return { name: name || e.Name || '', cls: ifcName(cls), w: num(e.Width), d: num(e.Depth), h: num(e.Height), ports: (ports || []).map(cleanPort), elec, plumb };
}
/** IFCVALVE / IfcValve / Valve → IfcValve (the readable form both sides are compared in). */
function ifcName(c) {
  const s = String(c || '');
  if (!s) return '';
  if (/^Ifc[A-Z]/.test(s)) return s;
  const u = s.toUpperCase().replace(/^IFC/, '');
  const KNOWN = { VALVE: 'Valve', PUMP: 'Pump', TANK: 'Tank', FAN: 'Fan', BOILER: 'Boiler', UNITARYEQUIPMENT: 'UnitaryEquipment', AIRTERMINAL: 'AirTerminal', AIRTERMINALBOX: 'AirTerminalBox', SPACEHEATER: 'SpaceHeater',
    FILTER: 'Filter', DAMPER: 'Damper', FURNITURE: 'Furniture', FURNISHINGELEMENT: 'FurnishingElement', BUILDINGELEMENTPROXY: 'BuildingElementProxy', SANITARYTERMINAL: 'SanitaryTerminal', ELECTRICAPPLIANCE: 'ElectricAppliance',
    LIGHTFIXTURE: 'LightFixture', FLOWCONTROLLER: 'FlowController', FLOWMOVINGDEVICE: 'FlowMovingDevice', FLOWTERMINAL: 'FlowTerminal', FLOWSTORAGEDEVICE: 'FlowStorageDevice', ENERGYCONVERSIONDEVICE: 'EnergyConversionDevice', PIPEFITTING: 'PipeFitting' };
  return 'Ifc' + (KNOWN[u] || u.charAt(0) + u.slice(1).toLowerCase());
}

/** How far apart two port sizes are, for pairing (same nominal = 0). */
function portGap(a, b) {
  if (a.nominal && b.nominal && a.nominal === b.nominal) return 0;
  if (a.size && b.size) return Math.abs(a.size - b.size) + (a.h && b.h ? Math.abs(a.h - b.h) : 0);
  return 1e9;
}
function portSize(p) {
  if (p.nominal) return p.kind === 'pipe' ? p.nominal + '"' : p.nominal;   // i18n-ignore: inch mark
  if (!p.size) return '?';
  return p.shape === 'round' ? 'Ø' + r1(p.size) + ' mm' : r1(p.size) + ' × ' + r1(p.h || p.size) + ' mm';   // i18n-ignore: size marks
}

export function compareSides(from, to, { tol = 5, rel = 0.05 } = {}) {
  const diffs = [], same = [];
  const add = (what, key, fill, level = 'check') => diffs.push({ what, key, fill, level });
  if (from.cls && to.cls && from.cls !== to.cls) add('class', 'swapcheck.class', { from: from.cls, to: to.cls });
  else if (from.cls && to.cls) same.push('class');
  let sizeSame = true;
  for (const [k, label] of [['w', 'width'], ['d', 'depth'], ['h', 'height']]) {
    const a = from[k], b = to[k];
    if (!a || !b) continue;
    const gap = b - a;
    if (Math.abs(gap) > Math.max(tol, rel * a)) { sizeSame = false; add('size', gap > 0 ? 'swapcheck.size.bigger' : 'swapcheck.size.smaller', { dim: label, from: r1(a), to: r1(b), by: r1(Math.abs(gap)) }); }
  }
  if (sizeSame && (from.w || from.d || from.h) && (to.w || to.d || to.h)) same.push('size');
  // ports: pair by kind + system, then the nearest size
  const left = from.ports.map((p, i) => ({ p, i })), right = to.ports.map((p, i) => ({ p, i }));
  const pairs = [];
  for (const pass of [(a, b) => a.kind === b.kind && a.system && a.system === b.system, (a, b) => a.kind === b.kind]) {
    for (const L of left.slice()) {
      let best = null;
      for (const R of right) if (pass(L.p, R.p) && (!best || portGap(L.p, R.p) < portGap(L.p, best.p))) best = R;
      if (best) { pairs.push([L.p, best.p]); left.splice(left.indexOf(L), 1); right.splice(right.indexOf(best), 1); }
    }
  }
  let portsSame = from.ports.length > 0 || to.ports.length > 0;
  for (const [a, b] of pairs) {
    const nm = a.name || b.name;
    if (a.system && b.system && a.system !== b.system) { portsSame = false; add('port', 'swapcheck.port.system', { port: nm, from: a.system, to: b.system }); }
    const sizeOk = portGap(a, b) === 0 || (a.size && b.size && Math.abs(a.size - b.size) <= 1 && (!a.h || !b.h || Math.abs(a.h - b.h) <= 2));
    if (!sizeOk) { portsSame = false; add('port', 'swapcheck.port.size', { port: nm, from: portSize(a), to: portSize(b) }); }
    if (a.kind === 'duct' && a.shape !== b.shape) { portsSame = false; add('port', 'swapcheck.port.shape', { port: nm, from: a.shape, to: b.shape }); }
    if (a.direction && b.direction && a.direction !== 'both' && b.direction !== 'both' && a.direction !== b.direction) { portsSame = false; add('port', 'swapcheck.port.flow', { port: nm, from: a.direction, to: b.direction }); }
  }
  for (const L of left) { portsSame = false; add('port', 'swapcheck.port.lost', { port: L.p.name, kind: L.p.kind, system: L.p.system, size: portSize(L.p) }, 'stop'); }
  for (const R of right) { portsSame = false; add('port', 'swapcheck.port.extra', { port: R.p.name, kind: R.p.kind, system: R.p.system, size: portSize(R.p) }); }
  if (portsSame) same.push('ports');
  let ratingsSame = false;
  for (const g of ['elec', 'plumb']) {
    for (const [k, v] of Object.entries(from[g] || {})) {
      const w = (to[g] || {})[k];
      if (w === undefined) continue;
      ratingsSame = true;
      if (String(w).trim().toLowerCase() !== String(v).trim().toLowerCase()) add('rating', 'swapcheck.rating', { group: g, name: k, from: v, to: w });
    }
  }
  if (ratingsSame && !diffs.some((d) => d.what === 'rating')) same.push('ratings');
  return { ok: !diffs.length, stop: diffs.some((d) => d.level === 'stop'), diffs, same };
}
