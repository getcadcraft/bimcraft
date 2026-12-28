/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-elec.js — the electrical plan (0.5 part 4, RC.6): outlets, switches, lights, sensors, junction boxes and panels as
 * IFC electrical elements on walls and ceilings, with the CadCraft Electrical add-on's plan symbols (res-elec-symbols.js,
 * generated from it), switch-to-light links, circuits, and the device and circuit schedules. No DOM: bin/test-bimcraft.mjs
 * --res runs it in Node.
 *
 *   DEVICES[kind] → { ifc4: [class, PredefinedType], ifc2: class, mount: wall | ceiling, prefix, height: { ftin, mm }, body }
 *   defaultHeight(kind, units, ceiling) · symbolPlan(kind, at, angle, scale) → { lines, arcs, thin, poly } (plan mm)
 *   wallSpot(walls, p, reach) → { wall, side, offset, at, angle } | null   the nearest wall face (devices sit on it)
 *   readDevices(w) → [{ id, guid, storey, level, kind, tag, circuit, load, height, wall, side, offset, at, angle, controls }]
 *   placeDevice(spec) · changeDevice(guid, ch) · linkLight(switchGuid, lightGuid) · removeDevices(guids) → ops
 *   planSeat(w, guids, opts) · seatDevices(guids, opts)   MW.1294: placed devices onto the walls of one linked model
 *   syncElectrical(w, storey)   devices on walls follow their wall (res-follow.js); a wall deleted leaves them where they were
 *   deviceSchedule(devs, levels, opts) · circuitSchedule(devs, opts) → { head, rows, total }
 *
 * IFC4: IfcOutlet (POWEROUTLET), IfcSwitchingDevice (TOGGLESWITCH, DIMMERSWITCH, MOMENTARYSWITCH), IfcSensor (MOVEMENTSENSOR),
 * IfcLightFixture (POINTSOURCE, SECURITYLIGHTING), IfcJunctionBox (POWER), IfcElectricDistributionBoard (DISTRIBUTIONBOARD);
 * IFC2X3: IfcFlowTerminal / IfcFlowController / IfcFlowFitting. Placed in the level (x along the wall, +y into the room), a small
 * box body, Tag = the device tag (R1, S1, L1, …). CadCraft_Electrical: Level, Kind (the add-on's symbol key), Circuit, Load (W),
 * MountingHeight (centre for a wall device, the ceiling for a ceiling one), Wall (GlobalId) + Side (1 | −1, the face) + Offset
 * (along the wall from its start), X, Y, Angle (degrees; where it is when not on a wall), Controls (a switch: the GlobalIds of
 * the lights it switches, comma separated). Loads and heights are planning defaults, labelled as such in the help.
 * 0.12 FX.481 (/suggest #1990): a wall device can sit on a wall of a LINKED model. spec.hostWall = { guid, a, b, t, link } (link-source.js
 * linkWallsAt, the level's plan axes) stands in for a wall of the open model; the set then also holds HostLink (the link's id, 'link-n') and Wall is
 * the linked wall's GlobalId. syncLinkedDevices(wallsOf) puts such devices back on their wall after the link was reloaded or moved.
 */
import { ModelWriter, round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { ids, val } from './ifc-util.js';
import { pinGuard, pinGuardGuid } from './pin-core.js';
import { t as tr } from './i18n.js';
import { SYMBOLS } from './res-elec-symbols.js';
import { isMetric } from './model-units.js';
import { placedSources, syncPlacedRooms, readLocation } from './room-lookup.js';   // 0.10 BK.22 (bk-r3-types-10): the room a device stands in
import { planSymbolScale } from './anno-scale-bim.js';

export const ELEC_PSET = 'CadCraft_Electrical';
const IN = 25.4;
const box = (w, d, h) => ({ w, d, h });
/** Wall devices: body width × depth (out of the wall) × height; ceiling ones: diameter (or length × width) × thickness. */
export const DEVICES = {
  'socket':              { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(70, 12, 115) },
  'socket.double':       { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(120, 12, 115) },
  'socket.earth':        { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(70, 12, 115) },
  'socket.3ph':          { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(100, 15, 130) },
  'switch':              { ifc4: ['IFCSWITCHINGDEVICE', 'TOGGLESWITCH'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 10, 115) },
  'switch.2way':         { ifc4: ['IFCSWITCHINGDEVICE', 'TOGGLESWITCH'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 10, 115) },
  'switch.dimmer':       { ifc4: ['IFCSWITCHINGDEVICE', 'DIMMERSWITCH'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 12, 115) },
  'pushbutton':          { ifc4: ['IFCSWITCHINGDEVICE', 'MOMENTARYSWITCH'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 10, 70) },
  'sensor':              { ifc4: ['IFCSENSOR', 'MOVEMENTSENSOR'], ifc2: 'IFCFLOWCONTROLLER', mount: 'ceiling', prefix: 'M', body: box(110, 110, 40) },
  'luminaire':           { ifc4: ['IFCLIGHTFIXTURE', 'POINTSOURCE'], ifc2: 'IFCFLOWTERMINAL', mount: 'ceiling', prefix: 'L', body: box(300, 300, 80) },
  'downlight':           { ifc4: ['IFCLIGHTFIXTURE', 'POINTSOURCE'], ifc2: 'IFCFLOWTERMINAL', mount: 'ceiling', prefix: 'L', body: box(150, 150, 30) },
  'luminaire.linear':    { ifc4: ['IFCLIGHTFIXTURE', 'POINTSOURCE'], ifc2: 'IFCFLOWTERMINAL', mount: 'ceiling', prefix: 'L', body: box(1200, 150, 60) },
  'luminaire.emergency': { ifc4: ['IFCLIGHTFIXTURE', 'SECURITYLIGHTING'], ifc2: 'IFCFLOWTERMINAL', mount: 'ceiling', prefix: 'L', body: box(300, 120, 60) },
  'junction':            { ifc4: ['IFCJUNCTIONBOX', 'POWER'], ifc2: 'IFCFLOWFITTING', mount: 'ceiling', prefix: 'J', body: box(100, 100, 55) },
  'appliance':           { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(110, 18, 130) },
  'board':               { ifc4: ['IFCELECTRICDISTRIBUTIONBOARD', 'DISTRIBUTIONBOARD'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'P', height: { ftin: 60 * IN, mm: 1500 }, body: box(360, 100, 760) },  // the Electrical add-on's 0.7 symbols (elec-sync.mjs, 0.7 closing fixes): IFC4 classes with the same nine attributes as above
  'socket.data':         { ifc4: ['IFCOUTLET', 'DATAOUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'D', height: { ftin: 16 * IN, mm: 300 }, body: box(70, 12, 115) },
  'socket.tel':          { ifc4: ['IFCOUTLET', 'TELEPHONEOUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'D', height: { ftin: 16 * IN, mm: 300 }, body: box(70, 12, 115) },
  'socket.tv':           { ifc4: ['IFCOUTLET', 'AUDIOVISUALOUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'D', height: { ftin: 16 * IN, mm: 300 }, body: box(70, 12, 115) },
  'switch.key':          { ifc4: ['IFCSWITCHINGDEVICE', 'SELECTORSWITCH'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 12, 115) },
  'switch.timer':        { ifc4: ['IFCELECTRICTIMECONTROL', 'TIMECLOCK'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'S', height: { ftin: 48 * IN, mm: 1100 }, body: box(70, 15, 115) },
  'thermostat':          { ifc4: ['IFCUNITARYCONTROLELEMENT', 'THERMOSTAT'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'T', height: { ftin: 54 * IN, mm: 1500 }, body: box(90, 25, 90) },
  'luminaire.exit':      { ifc4: ['IFCLIGHTFIXTURE', 'SECURITYLIGHTING'], ifc2: 'IFCFLOWTERMINAL', mount: 'ceiling', prefix: 'L', body: box(350, 60, 200) },
  'detector.smoke':      { ifc4: ['IFCSENSOR', 'SMOKESENSOR'], ifc2: 'IFCFLOWCONTROLLER', mount: 'ceiling', prefix: 'A', body: box(110, 110, 50) },
  'detector.heat':       { ifc4: ['IFCSENSOR', 'HEATSENSOR'], ifc2: 'IFCFLOWCONTROLLER', mount: 'ceiling', prefix: 'A', body: box(110, 110, 50) },
  'callpoint':           { ifc4: ['IFCALARM', 'MANUALPULLBOX'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'A', height: { ftin: 48 * IN, mm: 1400 }, body: box(90, 50, 90) },
  'sounder':             { ifc4: ['IFCALARM', 'SIREN'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'A', height: { ftin: 84 * IN, mm: 2300 }, body: box(110, 80, 110) },
  'fan':                 { ifc4: ['IFCFAN', 'PROPELLORAXIAL'], ifc2: 'IFCFLOWMOVINGDEVICE', mount: 'ceiling', prefix: 'V', body: box(250, 250, 120) },
  'heater':              { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(110, 18, 130) },
  'cooker':              { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 16 * IN, mm: 300 }, body: box(150, 25, 150) },
  'evcharger':           { ifc4: ['IFCOUTLET', 'POWEROUTLET'], ifc2: 'IFCFLOWTERMINAL', mount: 'wall', prefix: 'R', height: { ftin: 42 * IN, mm: 1100 }, body: box(250, 120, 350) },
  'meter':               { ifc4: ['IFCFLOWMETER', 'ENERGYMETER'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'E', height: { ftin: 60 * IN, mm: 1500 }, body: box(180, 100, 300) },
  'board.sub':           { ifc4: ['IFCELECTRICDISTRIBUTIONBOARD', 'DISTRIBUTIONBOARD'], ifc2: 'IFCFLOWCONTROLLER', mount: 'wall', prefix: 'P', height: { ftin: 60 * IN, mm: 1500 }, body: box(300, 100, 500) },
};
export const KINDS = Object.keys(DEVICES);
const CLASSES = [...new Set(Object.values(DEVICES).flatMap((d) => [d.ifc4[0], d.ifc2]))];
export const isLight = (kind) => /^(luminaire|downlight)/.test(kind);
export const isSwitch = (kind) => /^(switch|pushbutton|sensor)/.test(kind);
/** A panel (the main board or a sub-board): never on a circuit of its own in the schedules. */
export const isBoard = (kind) => /^board/.test(kind);
/** The bottom edge of a wall device above its level (mm): the stored height is the middle of the body. */
export const bottomOf = (d) => d.height - (DEVICES[d.kind]?.body.h || 0) / 2;
/** The stored mounting height that puts the bottom edge of a device of this kind at `bottom` mm. */
export const heightForBottom = (kind, bottom) => bottom + (DEVICES[kind]?.body.h || 0) / 2;
/** Volts for the circuit schedule's amps: 120 / 240 in a feet-and-inches model, 230 / 400 in a metric one. */
export const voltsOf = (kind, units) => (kind === 'socket.3ph' ? (isMetric(units) ? 400 : 240) : /^(cooker|heater|evcharger)$/.test(kind) ? (isMetric(units) ? 230 : 240) : (isMetric(units) ? 230 : 120));
export function defaultHeight(kind, units, ceiling) {
  const d = DEVICES[kind];
  if (!d) return 0;
  return d.mount === 'ceiling' ? ceiling : d.height[isMetric(units) ? 'mm' : 'ftin'];
}
/** Plan mm per paper mm for the symbols: drawn for a 1:50 plan (1/4" = 1'-0" in feet and inches). */
export const symbolScale = (units) => planSymbolScale(units);   // 0.10 BK.10: the scale of the view being drawn (anno-scale-bim.js); a view with no scale of its own: 1:50 / 1:48 as before

/** A symbol in the plan: rotated (angle in radians; the symbol's +y points along it), scaled, moved to `at`. */
export function symbolPlan(kind, at, angle, scale) {
  const s = SYMBOLS.find((x) => x.key === kind);
  if (!s) return null;
  // +y of the symbol → the facing direction (cos, sin); +x → its right
  const fx = Math.cos(angle), fy = Math.sin(angle), rx = fy, ry = -fx;
  const P = (x, y) => [at[0] + (x * rx + y * fx) * scale, at[1] + (x * ry + y * fy) * scale];
  const rot = Math.atan2(ry, rx);   // the symbol's 0° (its +x) in the plan
  const lines = [], arcs = [], thin = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (q, r = 0) => { x0 = Math.min(x0, q[0] - r); y0 = Math.min(y0, q[1] - r); x1 = Math.max(x1, q[0] + r); y1 = Math.max(y1, q[1] + r); };
  const seg = (list, a, b) => { list.push([a[0], a[1], b[0], b[1]]); grow(a); grow(b); };
  for (const e of s.ents) {
    if (e.type === 'line') seg(lines, P(e.x1, e.y1), P(e.x2, e.y2));
    else if (e.type === 'circle') { const c = P(e.cx, e.cy); arcs.push({ c, r: e.r * scale, a0: 0, a1: Math.PI * 2 }); grow(c, e.r * scale); }
    else if (e.type === 'arc') { const c = P(e.cx, e.cy); const mirror = rx * fy - ry * fx < 0; const a0 = mirror ? rot - e.a1 : rot + e.a0, a1 = mirror ? rot - e.a0 : rot + e.a1; arcs.push({ c, r: e.r * scale, a0, a1 }); grow(c, e.r * scale); }
    else if (e.type === 'poly') { const pts = e.pts.map((q) => P(q.x, q.y)); for (let i = 0; i + 1 < pts.length; i++) seg(lines, pts[i], pts[i + 1]); if (e.closed && pts.length > 2) seg(lines, pts[pts.length - 1], pts[0]); }
    else if (e.type === 'hatch') for (const l of e.loops) { const pts = []; for (let i = 0; i + 1 < l.length; i += 2) pts.push(P(l[i], l[i + 1])); for (let i = 0; i < pts.length; i++) seg(thin, pts[i], pts[(i + 1) % pts.length]); }
  }
  if (!Number.isFinite(x0)) return null;
  const pad = scale * 0.8;
  return { lines, arcs, thin, poly: [[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad]], text: s.ents.find((e) => e.type === 'text')?.s || null };
}

/** The nearest wall face within `reach` of p: the device's spot on it and the way it faces (into the room). */
export function wallSpot(walls, p, reach = 600) {
  let best = null;
  for (const w of walls) {
    const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d);
    if (L < 1) continue;
    const u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
    const s = Math.max(0, Math.min(L, (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1]));
    const off = (p[0] - w.a[0]) * n[0] + (p[1] - w.a[1]) * n[1];
    const side = off >= 0 ? 1 : -1, dist = Math.abs(Math.abs(off) - w.t / 2);
    const along = (p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1];
    if (along < -w.t || along > L + w.t || dist > reach) continue;
    if (!best || dist < best.dist) best = { wall: w.guid, side, offset: s, dist, at: spotOn(w, s, side), angle: Math.atan2(n[1] * side, n[0] * side) };
  }
  return best;
}
function spotOn(w, s, side) {
  const d = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(...d) || 1, u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
  return [w.a[0] + u[0] * s + n[0] * side * w.t / 2, w.a[1] + u[1] * s + n[1] * side * w.t / 2];
}

// ------------------------------------------------------------------------------------------------------------ reading
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
/** A yes/no property as a file reader hands it back (true, "T", ".T."). */
const yes = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v));
export function readDevices(w) {
  const out = [];
  const so = w.storeyOf();
  const seen = new Set();
  for (const cls of CLASSES) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      if (seen.has(id)) continue;
      seen.add(id);
      const ps = w.readPset(id, ELEC_PSET);
      if (!ps || !DEVICES[ps.Kind]) continue;
      const l = w.api.GetLine(w.mid, id, false);
      const mm = w.unitMm;
      out.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, level: ps.Level || '', kind: ps.Kind, tag: val(l.Tag) || '', circuit: String(ps.Circuit ?? ''), load: num(ps.Load), height: num(ps.MountingHeight) * mm,
        wall: ps.Wall || '', side: num(ps.Side, 1) < 0 ? -1 : 1, offset: num(ps.Offset) * mm, at: [num(ps.X) * mm, num(ps.Y) * mm], angle: num(ps.Angle) * Math.PI / 180,
        controls: String(ps.Controls || '').split(',').map((x) => x.trim()).filter(Boolean),
        workDepth: num(ps.WorkDepth) * mm, spaceOff: String(ps.SpaceOff || '').trim(),   // a panel's own working-space depth (0 = the project's) and why it has no spaces
        emergency: yes(ps.Emergency), emergencySet: ps.Emergency !== undefined && ps.Emergency !== null, standby: yes(ps.Standby), standbySet: ps.Standby !== undefined && ps.Standby !== null, standbyKind: String(ps.StandbyKind || '').trim(),   // MW.1299: an emergency load (a device); a standby supply (a panel)
        link: String(ps.HostLink || '').trim(),   // FX.481: the linked model whose wall it sits on ('' = a wall of this model, or none)
        room: readLocation(w, id)?.room || '' });   // BK.22: the room it stands in, as the file holds it (room-lookup.js keeps it up to date)
    }
  }
  return out.sort((a, b) => cmpTag(a.tag, b.tag));
}
export function cmpTag(a, b) {
  const m = (s) => /^([A-Za-z]*)(\d*)(.*)$/.exec(String(s)) || ['', s, '', ''];
  const x = m(a), y = m(b);
  return x[1].localeCompare(y[1]) || (Number(x[2]) || 0) - (Number(y[2]) || 0) || String(x[3]).localeCompare(String(y[3]));
}
function nextTag(w, prefix, taken = null) {
  const used = taken || new Set(readDevices(w).map((d) => d.tag));
  for (let i = 1; ; i++) if (!used.has(prefix + i)) return prefix + i;
}
/** The ceiling of a level: its walls' usual height, else the level's height less 300 (a floor's depth). */
function ceilingOf(w, storey) {
  const ws = readWalls(w, storey);
  if (ws.length) { const hs = ws.map((x) => x.height).sort((a, b) => a - b); return hs[Math.floor(hs.length / 2)]; }
  const lv = readLevels(w).find((l) => l.id === storey);
  return Math.max(2000, (lv?.height || 2700) - 300);
}

// ------------------------------------------------------------------------------------------------------------ writing
function writeDevice(w, d, walls) {
  const D = DEVICES[d.kind];
  let at = d.at, ang = d.angle;
  const wall = d.wall ? walls.find((x) => x.guid === d.wall) : null;
  if (wall) { const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]); const s = Math.min(Math.max(0, d.offset), L); at = spotOn(wall, s, d.side); const n = [-(wall.b[1] - wall.a[1]) / L, (wall.b[0] - wall.a[0]) / L]; ang = Math.atan2(n[1] * d.side, n[0] * d.side); }
  // local axes: x along the wall (the device's right), y out into the room; the placement turns +x to (sin, −cos)·…
  const deg = (ang * 180) / Math.PI - 90;
  const l = w.api.GetLine(w.mid, d.id, false);
  w.movePlacement(l.ObjectPlacement.value, at[0], at[1], 0, deg);
  const b = D.body;
  const solid = D.mount === 'wall' ? w.box(-b.w / 2, 0, d.height - b.h / 2, b.w / 2, b.d, d.height + b.h / 2) : w.box(-b.w / 2, -b.d / 2, d.height - b.h, b.w / 2, b.d / 2, d.height);
  const color = isBoard(d.kind) ? [0.55, 0.57, 0.6] : isLight(d.kind) ? [0.98, 0.95, 0.75] : [0.95, 0.95, 0.93];
  w.styleItem(solid, w.surfaceStyle(tr(isBoard(d.kind) ? 'res.style.panel' : 'res.style.device'), color, 0));
  w.setShape(d.id, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
  w.upsertPset(d.id, ELEC_PSET, [['X', 'IFCLENGTHMEASURE', round(w.u(at[0]))], ['Y', 'IFCLENGTHMEASURE', round(w.u(at[1]))], ['Angle', 'IFCREAL', round((ang * 180) / Math.PI, 4)]]);
  return { at, angle: ang };
}
// BK.22: every change of a device ends with the rooms of the placed things brought up to date (room-lookup.js)
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => { const r = fn(w); syncPlacedRooms(w); return r; });
placedSources().set('electrical', (w) => readDevices(w).map((d) => ({ id: d.id, storey: d.storey, at: d.at, angle: d.angle, onWall: DEVICES[d.kind].mount === 'wall' })));
const fail = (key) => { throw Object.assign(new Error(key), { key }); };

/** One device written inside a running writer (placeDevice and placeDevices share it). */
function placeIn(w, spec) {
  const s = { ...spec };
  const D = DEVICES[s.kind];
  if (!D) fail('res.err.elkind');
  if (!s.guid) s.guid = val(w.guid());
  const storey = w.byGuid(s.level);
  if (!storey) fail('model.err.nolevel');
  let walls = readWalls(w, storey);
  const hw = D.mount === 'wall' && okHostWall(s.hostWall) ? s.hostWall : null;   // FX.481: a wall of a linked model
  if (hw) { s.wall = hw.guid; walls = [...walls.filter((x) => x.guid !== hw.guid), hw]; }
  if (D.mount === 'wall' && !(s.wall && walls.some((x) => x.guid === s.wall))) fail('res.err.elwall');
  const height = Number.isFinite(s.height) && s.height > 0 ? s.height : defaultHeight(s.kind, s.units, ceilingOf(w, storey));
  if (s.tag && readDevices(w).some((x) => x.tag === String(s.tag).slice(0, 20))) fail('res.err.eltag');   // 0.9 GH.10: a typed tag is never given twice
  const tag = String(s.tag || nextTag(w, D.prefix)).slice(0, 20);
  const st = w.api.GetLine(w.mid, storey, false);
  const nm = w.L(tr('res.el.kind.' + s.kind));
  const [cls, en] = w.v4 ? D.ifc4 : [D.ifc2, null];
  const id = w.make(cls, s.guid, w.ownerHistory(), nm, null, w.L(s.kind), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, w.T('IFCIDENTIFIER', tag), ...(w.v4 ? [en] : []));
  w.noteGuid(s.guid, id);
  w.contain(id, storey);
  const load = Number.isFinite(s.load) ? s.load : (SYMBOLS.find((x) => x.key === s.kind)?.load || 0);
  w.upsertPset(id, ELEC_PSET, [['Level', 'IFCIDENTIFIER', s.level], ['Kind', 'IFCLABEL', s.kind], ['Circuit', 'IFCLABEL', String(s.circuit ?? '')], ['Load', 'IFCPOWERMEASURE', round(load, 3)],
    ['MountingHeight', 'IFCLENGTHMEASURE', round(w.u(height))], ['Wall', 'IFCIDENTIFIER', s.wall || ''], ['Side', 'IFCINTEGER', s.side < 0 ? -1 : 1], ['Offset', 'IFCLENGTHMEASURE', round(w.u(s.offset || 0))], ['Controls', 'IFCTEXT', ''], ...(hw ? [['HostLink', 'IFCIDENTIFIER', String(hw.link || 'link')]] : [])]);
  writeDevice(w, { id, kind: s.kind, at: s.at || [0, 0], angle: s.angle || 0, wall: s.wall || '', side: s.side < 0 ? -1 : 1, offset: s.offset || 0, height }, walls);
  return { id, guid: s.guid };
}
export function placeDevice(spec) {
  return op((w) => {
    const r = placeIn(w, spec);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}
/** Several devices in ONE change (one undo step); a refusal on any of them undoes all of them. */
export function placeDevices(specs) {
  return op((w) => {
    const made = new Map(), idl = [];
    for (const spec of specs) { const r = placeIn(w, spec); made.set(r.guid, r.id); idl.push(r.id); }
    return { id: idl[0] ?? null, ids: idl, made };
  });
}
export function changeDevice(guid, ch) {
  return op((w) => {
    if (Array.isArray(ch.at) || Number.isFinite(ch.angle)) pinGuardGuid(w, guid);
    const d = readDevices(w).find((x) => x.guid === guid);
    if (!d) fail('model.err.gone');
    const rows = [];
    const nx = { ...d };
    if (typeof ch.tag === 'string' && ch.tag.trim()) {
      const tag = ch.tag.trim().slice(0, 20);
      if (readDevices(w).some((x) => x.guid !== guid && x.tag === tag)) fail('res.err.eltag');
      const l = w.touch(d.id); l.Tag = w.T('IFCIDENTIFIER', tag); w.write(l);
    }
    if (typeof ch.circuit === 'string') rows.push(['Circuit', 'IFCLABEL', ch.circuit.trim().slice(0, 20)]);
    if (Number.isFinite(ch.load) && ch.load >= 0) rows.push(['Load', 'IFCPOWERMEASURE', round(ch.load, 3)]);
    if (Number.isFinite(ch.height) && ch.height > 0) { nx.height = ch.height; rows.push(['MountingHeight', 'IFCLENGTHMEASURE', round(w.u(ch.height))]); }
    // a panel's own working-space figure and the reason it has no spaces; 0 and '' put the project's back
    if (Number.isFinite(ch.workDepth) && isBoard(d.kind)) rows.push(['WorkDepth', 'IFCLENGTHMEASURE', round(w.u(ch.workDepth > 0 ? Math.min(5000, Math.max(300, ch.workDepth)) : 0))]);
    if (typeof ch.spaceOff === 'string' && isBoard(d.kind)) rows.push(['SpaceOff', 'IFCLABEL', ch.spaceOff.trim().slice(0, 120) || ' ']);
    // MW.1299: written only once set, so a file from before stays as it was; unticking writes false
    if (typeof ch.emergency === 'boolean' && !isBoard(d.kind) && (ch.emergency || d.emergencySet)) rows.push(['Emergency', 'IFCBOOLEAN', ch.emergency]);
    if (typeof ch.standby === 'boolean' && isBoard(d.kind) && (ch.standby || d.standbySet)) rows.push(['Standby', 'IFCBOOLEAN', ch.standby]);
    if (typeof ch.standbyKind === 'string' && isBoard(d.kind) && (ch.standbyKind.trim() || d.standbyKind)) rows.push(['StandbyKind', 'IFCLABEL', ch.standbyKind.trim().slice(0, 60)]);
    if (Array.isArray(ch.controls)) {
      if (!isSwitch(d.kind)) fail('res.err.elnotswitch');
      const lights = new Set(readDevices(w).filter((x) => isLight(x.kind)).map((x) => x.guid));
      rows.push(['Controls', 'IFCTEXT', [...new Set(ch.controls)].filter((g) => lights.has(g)).join(',')]);
    }
    // 0.9 GH.10: a new position (and facing) in the level's plan: a device on a wall lands on the nearest wall face like a click does, the others where they are put
    let moved = false, linkedHost = null;
    if (Array.isArray(ch.at) && ch.at.length === 2 && ch.at.every(Number.isFinite)) {
      const walls = readWalls(w, d.storey);
      if (DEVICES[d.kind].mount === 'wall') {
        // FX.481: walls of linked models (ch.hostWalls, link-source.js linkWallsAt) are candidates too; a wall of this model wins a tie
        const own = walls.map((x) => ({ guid: x.guid, a: x.a, b: x.b, t: x.t })), far = (ch.hostWalls || []).filter(okHostWall);
        const s1 = wallSpot(own, ch.at, 600), s2 = far.length ? wallSpot(far, ch.at, 600) : null;
        const sp = s1 && (!s2 || s1.dist <= s2.dist) ? s1 : s2;
        if (!sp) fail('res.err.elwall');
        const hw = sp === s2 ? far.find((x) => x.guid === sp.wall) : null;
        if (hw) linkedHost = hw;
        Object.assign(nx, { at: sp.at, angle: sp.angle, wall: sp.wall, side: sp.side, offset: sp.offset });
        rows.push(['Wall', 'IFCIDENTIFIER', sp.wall], ['Side', 'IFCINTEGER', sp.side], ['Offset', 'IFCLENGTHMEASURE', round(w.u(sp.offset))]);
        if (hw || d.link) rows.push(['HostLink', 'IFCIDENTIFIER', hw ? String(hw.link || 'link') : ' ']);
      } else { nx.at = ch.at.slice(); if (!Number.isFinite(ch.angle)) nx.angle = d.angle; }
      moved = true;
    }
    if (Number.isFinite(ch.angle) && !(ch.at && DEVICES[d.kind].mount === 'wall') && !nx.wall) { nx.angle = ch.angle; moved = true; }
    if (rows.length) w.upsertPset(d.id, ELEC_PSET, rows);
    if (nx.height !== d.height || moved) writeDevice(w, nx, linkedHost ? [linkedHost] : readWalls(w, d.storey));
    return { id: d.id, ids: [d.id] };
  });
}
/** Turn or mirror a free-standing device (f = xform.js), or make a copy under newGuid. A device on a wall is not turned by itself: it
 *  follows its wall (xformWallDevicesIn). → { id, guid } */
export function xformDeviceIn(w, guid, f, newGuid = null) {
  const d = readDevices(w).find((x) => x.guid === guid);
  if (!d) fail('model.err.gone');
  if (d.wall) fail('model.xform.err.walldevice');
  const at = f.pt(d.at), angle = f.ang(d.angle * 180 / Math.PI) * Math.PI / 180;
  if (!newGuid) { writeDevice(w, { ...d, at, angle }, readWalls(w, d.storey)); return { id: d.id, guid }; }
  const r = placeIn(w, { kind: d.kind, level: d.level, at, angle, height: d.height, circuit: d.circuit, load: d.load, guid: newGuid });
  return { id: r.id, guid: newGuid };
}
/** The devices on these walls written again after the walls moved (the walls already hold their new place); a mirror puts a device on the
 *  other face (side -1 / 1) so it stays on the same side of the room. → the number rewritten */
export function xformWallDevicesIn(w, wallGuids, f) {
  const set = new Set(wallGuids);
  let n = 0;
  const walls = readWalls(w);
  for (const d of readDevices(w)) {
    if (!d.wall || !set.has(d.wall)) continue;
    const side = f.flip ? -d.side : d.side;
    if (side !== d.side) w.upsertPset(d.id, ELEC_PSET, [['Side', 'IFCINTEGER', side]]);
    writeDevice(w, { ...d, side }, walls.filter((x) => x.storey === d.storey));
    n++;
  }
  return n;
}
/** Move a free-standing device by (dx, dy) inside a running writer (model-modify.js); one on a wall follows its wall. */
export function moveDeviceIn(w, guid, dx, dy) {
  const d = readDevices(w).find((x) => x.guid === guid);
  if (!d) fail('model.err.gone');
  const walls = readWalls(w, d.storey);
  if (d.wall) {
    // FX.1082: a socket or switch on a wall moves like a click on the plan puts one: to the nearest wall face within 600 mm of where it is dropped,
    // sliding along its own wall or jumping to another; nowhere near a wall is refused (it would hang in the air)
    const sp = wallSpot(walls.map((x) => ({ guid: x.guid, a: x.a, b: x.b, t: x.t })), [d.at[0] + dx, d.at[1] + dy], 600);
    if (!sp) fail('res.err.elwall');
    w.upsertPset(d.id, ELEC_PSET, [['Wall', 'IFCIDENTIFIER', sp.wall], ['Side', 'IFCINTEGER', sp.side], ['Offset', 'IFCLENGTHMEASURE', round(w.u(sp.offset))]]);
    writeDevice(w, { ...d, at: sp.at, angle: sp.angle, wall: sp.wall, side: sp.side, offset: sp.offset }, walls);
    return d.id;
  }
  writeDevice(w, { ...d, at: [d.at[0] + dx, d.at[1] + dy] }, walls);
  return d.id;
}
/** MW.819: a device moved up or down by dz mm inside a running writer: its mounting height changes. */
export function raiseDeviceIn(w, guid, dz) {
  const d = readDevices(w).find((x) => x.guid === guid);
  if (!d) fail('model.err.gone');
  const height = d.height + dz;
  if (!(height > 0)) fail('model.move.err.below');
  w.upsertPset(d.id, ELEC_PSET, [['MountingHeight', 'IFCLENGTHMEASURE', round(w.u(height))]]);
  writeDevice(w, { ...d, height }, readWalls(w, d.storey));
  return d.id;
}
/** Link a light to a switch, or unlink it when it is linked already. */
export function linkLight(switchGuid, lightGuid) {
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    const sw = readDevices(w).find((x) => x.guid === switchGuid);
    if (!sw) throw Object.assign(new Error('model.err.gone'), { key: 'model.err.gone' });
    const has = sw.controls.includes(lightGuid);
    return changeDevice(switchGuid, { controls: has ? sw.controls.filter((g) => g !== lightGuid) : [...sw.controls, lightGuid] })(ed);
  };
}
export function removeDevices(guids) {
  return op((w) => {
    const all = readDevices(w);
    const list = all.filter((x) => guids.includes(x.guid));
    // switches forget the lights that go
    for (const s of all) if (!guids.includes(s.guid) && s.controls.some((g) => guids.includes(g))) w.upsertPset(s.id, ELEC_PSET, [['Controls', 'IFCTEXT', s.controls.filter((g) => !guids.includes(g)).join(',')]]);
    if (list.length) w.dropProduct(list.map((x) => x.id));
    return { id: null, ids: [] };
  });
}
/** Devices on walls follow their wall: placed again where the stored side and offset put them now. */
export function syncElectrical(w, storey) {
  const devs = readDevices(w).filter((d) => d.storey === storey && d.wall);
  if (!devs.length) return 0;
  const walls = readWalls(w, storey);
  let n = 0;
  for (const d of devs) {
    const wall = walls.find((x) => x.guid === d.wall);
    if (!wall) continue;
    const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
    const at = spotOn(wall, Math.min(Math.max(0, d.offset), L), d.side);
    if (Math.hypot(at[0] - d.at[0], at[1] - d.at[1]) < 0.5) continue;
    writeDevice(w, d, walls);
    n++;
  }
  return n;
}

/** FX.481: a wall of a linked model a device may sit on: { guid, a, b, t, link } in the level's plan axes. */
const okHostWall = (h) => !!h && typeof h.guid === 'string' && h.guid !== '' && [h.a, h.b].every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) && h.t > 0;
/**
 * FX.481: devices on walls of linked models, put back on their wall where it stands now (the link was reloaded, or placed somewhere else).
 * wallsOf(storey, linkId) → the link's walls at that level (link-source.js linkWallsAt). A wall that is gone leaves its devices where they were.
 * → an op; its result carries `moved` (how many devices moved). Nothing is written when nothing moved.
 */
function offLinked(w, wallsOf) {
  const out = [], per = new Map();
  for (const d of readDevices(w)) {
    if (!d.link || !d.wall || !d.storey) continue;
    const k = d.storey + '|' + d.link;
    if (!per.has(k)) per.set(k, (wallsOf(d.storey, d.link) || []).filter(okHostWall));
    const wall = per.get(k).find((x) => x.guid === d.wall);
    if (!wall) continue;
    const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
    const at = spotOn(wall, Math.min(Math.max(0, d.offset), L), d.side);
    if (Math.hypot(at[0] - d.at[0], at[1] - d.at[1]) >= 0.5) out.push({ d, wall });
  }
  return out;
}
/** How many devices on linked walls no longer stand on their wall (a read: nothing is written). */
export const linkedDevicesOff = (w, wallsOf) => offLinked(w, wallsOf).length;
export function syncLinkedDevices(wallsOf) {
  return op((w) => {
    const idl = [];
    for (const { d, wall } of offLinked(w, wallsOf)) { writeDevice(w, d, [wall]); idl.push(d.id); }
    return { id: idl[0] ?? null, ids: idl, moved: idl.length };
  });
}

/**
 * MW.1294: devices already placed, seated on the walls of ONE chosen linked model. wallsOf(storey, linkId) → that link's walls at the level
 * (link-source.js linkWallsAt). Each device goes to the nearest face within `reach` mm, on the side it is on now; its mounting height and
 * circuit stay. Walls of this model and of other links are not looked at. Nothing is written here.
 * → { writes: [{ d, wall, sp }], seated: [{ guid, moved_mm, wall }], left: [{ guid, why }] }   why: 'reach' | 'ceiling' | 'pinned' | 'gone' | 'level'
 */
export const SEAT_REACH = { min: 50, max: 5000, start: 600 };
export function planSeat(w, guids, { link, reach = SEAT_REACH.start, wallsOf }) {
  const far = Math.min(SEAT_REACH.max, Math.max(SEAT_REACH.min, Number(reach) || SEAT_REACH.start));
  const byGuid = new Map(readDevices(w).map((d) => [d.guid, d])), per = new Map(), writes = [], seated = [], left = [];
  for (const guid of new Set(guids)) {
    const d = byGuid.get(guid);
    const why = !d ? 'gone' : DEVICES[d.kind].mount !== 'wall' ? 'ceiling' : !d.storey ? 'level' : '';
    if (why) { left.push({ guid, why }); continue; }
    if (!per.has(d.storey)) per.set(d.storey, (wallsOf(d.storey, link) || []).filter((x) => okHostWall(x) && x.link === link));
    const walls = per.get(d.storey);
    // already on a wall of this link, within 1 mm of where its side and offset put it: left as it is
    const host = d.link === link ? walls.find((x) => x.guid === d.wall) : null;
    if (host) {
      const L = Math.hypot(host.b[0] - host.a[0], host.b[1] - host.a[1]), q = spotOn(host, Math.min(Math.max(0, d.offset), L), d.side);
      if (Math.hypot(q[0] - d.at[0], q[1] - d.at[1]) <= 1) { seated.push({ guid, moved_mm: 0, wall: host.guid }); continue; }
    }
    const sp = wallSpot(walls, d.at, far);
    if (!sp) { left.push({ guid, why: 'reach' }); continue; }
    const id = w.productByGuid(guid);
    try { if (id !== null && id !== undefined) pinGuard(w, id); } catch (e) { left.push({ guid, why: 'pinned' }); continue; }
    writes.push({ d, wall: walls.find((x) => x.guid === sp.wall), sp });
    seated.push({ guid, moved_mm: round(Math.hypot(sp.at[0] - d.at[0], sp.at[1] - d.at[1]), 1), wall: sp.wall });
  }
  return { writes, seated, left };
}
/** MW.1294: planSeat written in ONE change (one undo step). The result carries `seated` and `left`. */
export function seatDevices(guids, opts) {
  return op((w) => {
    const { writes, seated, left } = planSeat(w, guids, opts);
    const ids = writeSeatedDevicesIn(w, writes, opts.link);
    return { id: ids[0] ?? null, ids, seated, left };
  });
}
/** planSeat's writes inside a running writer (res-seat.js writes them with the other parts, MW.1482). → their ids */
export function writeSeatedDevicesIn(w, writes, link) {
  for (const { d, wall, sp } of writes) {
    w.upsertPset(d.id, ELEC_PSET, [['Wall', 'IFCIDENTIFIER', sp.wall], ['Side', 'IFCINTEGER', sp.side], ['Offset', 'IFCLENGTHMEASURE', round(w.u(sp.offset))], ['HostLink', 'IFCIDENTIFIER', String(link)]]);
    writeDevice(w, { ...d, at: sp.at, angle: sp.angle, wall: sp.wall, side: sp.side, offset: sp.offset }, [wall]);
  }
  return writes.map((x) => x.d.id);
}

// ------------------------------------------------------------------------------------------------------------ schedules
/** roomOf(device) → text (BK.22): the room each device stands in, looked up live by the page (room-lookup.js roomIndex); none = what the file holds. The Room column is the last one. */
export function deviceSchedule(devs, levels, { fmtLen = (mm) => String(Math.round(mm)), lenOf = null, t = tr, roomOf = null } = {}) {   // lenOf (MU.3): a device's own formatter
  const byGuid = new Map(devs.map((d) => [d.guid, d]));
  const room = (d) => (roomOf ? roomOf(d) : d.room) || '';
  const rows = devs.map((d) => [d.tag, t('res.el.kind.' + d.kind), levels.find((l) => l.id === d.storey)?.name || '', d.circuit, d.load ? String(Math.round(d.load)) : '', (lenOf ? lenOf(d) : fmtLen)(d.height), d.controls.map((g) => byGuid.get(g)?.tag).filter(Boolean).join(', '), room(d)]);
  const watts = devs.reduce((s, d) => s + (d.load || 0), 0);
  return { head: [t('res.el.sch.tag'), t('res.el.sch.device'), t('res.el.sch.level'), t('res.el.sch.circuit'), t('res.el.sch.load'), t('res.el.sch.height'), t('res.el.sch.controls'), t('res.el.sch.room')], rows, total: [t('model.sch.total'), String(devs.length), '', '', String(Math.round(watts)), '', '', ''] };
}
export function circuitSchedule(devs, { units = 'ftin', t = tr } = {}) {
  const map = new Map();
  for (const d of devs) {
    if (isBoard(d.kind)) continue;
    const c = d.circuit || '';
    if (!map.has(c)) map.set(c, { circuit: c, n: 0, watts: 0, volts: 0, kinds: new Map() });
    const r = map.get(c);
    r.n++; r.watts += d.load || 0; r.volts = Math.max(r.volts, voltsOf(d.kind, units));
    r.kinds.set(d.kind, (r.kinds.get(d.kind) || 0) + 1);
  }
  const list = [...map.values()].sort((a, b) => (a.circuit === '') - (b.circuit === '') || cmpTag(a.circuit, b.circuit));
  const rows = list.map((r) => [r.circuit || t('res.el.nocircuit'), String(r.n), [...r.kinds].map(([k, n]) => n + ' × ' + t('res.el.kind.' + k)).join(', '), String(Math.round(r.watts)), (r.watts / r.volts).toFixed(1), String(r.volts)]);   // i18n-ignore: a count
  const watts = list.reduce((s, r) => s + r.watts, 0);
  return { head: [t('res.el.sch.circuit'), t('res.el.sch.count'), t('res.el.sch.devices'), t('res.el.sch.load'), t('res.el.sch.amps'), t('res.el.sch.volts')], rows, total: [t('model.sch.total'), String(list.reduce((s, r) => s + r.n, 0)), '', String(Math.round(watts)), '', ''] };
}
