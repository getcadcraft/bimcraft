/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/equip-more.js — more equipment kinds for BimCraft's MEP (0.9.1; suggestion #1493 "radiators, terminals", #1499 "import my
 * OEM models as a family"). No DOM. Like mep/hvac.js this is an EQUIPMENT PACK for mep/equipment.js: each kind joins that
 * module's table when this file loads, so placing, changing, removing, ports, plan symbols, Properties, runs fixed to ports, the
 * Connections check and the IFC writing are the existing ones.
 *
 *   kind        what                                   IFC4 occurrence · PredefinedType        IFC2X3 occurrence + type
 *   radiator    panel radiator on a wall               IfcSpaceHeater RADIATOR                 IfcEnergyConversionDevice + IfcSpaceHeaterType PANELRADIATOR
 *   convector   convector / panel heater at the floor  IfcSpaceHeater CONVECTOR                IfcEnergyConversionDevice + IfcSpaceHeaterType CONVECTOR
 *   diffuser_round round ceiling diffuser (sg-2461)     IfcAirTerminal DIFFUSER ("Round diffuser") IfcFlowTerminal + IfcAirTerminalType DIFFUSER
 *   boiler_wall wall-hung boiler (sg-2461)             IfcBoiler WATER ("Wall-hung boiler")      IfcEnergyConversionDevice + IfcBoilerType WATER
 *   manifold    heating manifold, 2-12 outlet pairs     IfcPipeFitting JUNCTION ("Manifold")    IfcFlowFitting + IfcPipeFittingType JUNCTION
 *   oem         a manufacturer's family (role          the class the family stands for (mep/oem-families.js EQUIP_CLASSES:
 *               "equipment", mep/oem-families.js)      valve, pump, tank, unitary equipment, space heater, boiler, fan, air terminal)
 * (Air handler, diffuser and grille were already kinds of mep/equipment.js: IfcUnitaryEquipment AIRHANDLER, IfcAirTerminal
 * DIFFUSER / GRILLE.)
 *
 * The radiator and the convector are GENERIC bodies sized by typed values (no maker's data, no heat output): a box with a flow
 * connection at one end and a return at the other, heating water (system hhw) by default. Origin: the middle of the back at
 * the bottom; `z` puts that above the level (a radiator starts at 150 mm).
 */
import { EQUIPMENT, EQUIPMENT_KINDS, FIELD_CHECKS, npsOd } from './equipment.js';
import { familyById, meshBox, planHull, EQUIP_CLASSES } from './oem-families.js';

const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const box = (x0, y0, z0, x1, y1, z1) => ({ t: 'box', a: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], b: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] });
const cyl = (p0, p1, r) => ({ t: 'cyl', p0, p1, r });
const rect = (x0, y0, x1, y1) => ({ type: 'poly', layer: '0', color: null, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true });
const circle = (x, y, r) => ({ type: 'circle', layer: '0', color: null, x, y, r });
const pipe = (name, system, direction, nps, at, axis) => ({ name, kind: 'pipe', system, direction, shape: 'round', size: npsOd(nps), nominal: nps, at, axis });
const duct = (name, system, direction, shape, w, h, at, axis) => ({ name, kind: 'duct', system, direction, shape, size: w, ...(shape === 'round' ? {} : { h }), at, axis });
/** Manifold outlet counts (sg-2461: 2 to 12 pairs). */
export const MANIFOLD_OUTLETS = Array.from({ length: 11 }, (_, i) => String(i + 2));

export const MORE = {
  radiator: {
    cls: ['IFCSPACEHEATER', 'IFCSPACEHEATERTYPE', 'RADIATOR', 'IFCENERGYCONVERSIONDEVICE', 'IFCSPACEHEATERTYPE', 'PANELRADIATOR'], category: 'mechanical/equipment', z: 150,
    fields: [['length', 'len', 1000], ['height', 'len', 600], ['depth', 'len', 100], ['size', 'nps', '1/2'], ['system', 'sys:pipe', 'hhw']],
    build(v) {
      const L = v.length, H = v.height, D = v.depth, od = npsOd(v.size);
      if (od * 2 > H || od > D) refuse('mep.eq.err.fit');
      // the panel stands 30 mm off the wall behind it (y = 0 is the wall face); flow in at the top of one end, return out at the bottom of the other
      const y0 = 30, yc = y0 + D / 2, zt = H - Math.max(40, od), zb = Math.max(40, od);
      return {
        w: L + 80, d: D + y0, h: H,
        solids: [box(-L / 2, y0, 0, L / 2, y0 + D, H), cyl([-L / 2, yc, zt], [-L / 2 - 40, yc, zt], od / 2), cyl([L / 2, yc, zb], [L / 2 + 40, yc, zb], od / 2)],
        plan: [rect(-L / 2, y0, L / 2, y0 + D)],
        ports: [pipe('flow', v.system, 'in', v.size, [-L / 2 - 40, yc, zt], [-1, 0, 0]), pipe('return', v.system, 'out', v.size, [L / 2 + 40, yc, zb], [1, 0, 0])],
      };
    },
  },
  convector: {
    cls: ['IFCSPACEHEATER', 'IFCSPACEHEATERTYPE', 'CONVECTOR', 'IFCENERGYCONVERSIONDEVICE', 'IFCSPACEHEATERTYPE', 'CONVECTOR'], category: 'mechanical/equipment', z: 0,
    fields: [['length', 'len', 1200], ['height', 'len', 300], ['depth', 'len', 150], ['size', 'nps', '1/2'], ['system', 'sys:pipe', 'hhw']],
    build(v) {
      const L = v.length, H = v.height, D = v.depth, od = npsOd(v.size);
      if (od * 2 > H || od > D) refuse('mep.eq.err.fit');
      const yc = D / 2, zc = Math.max(50, od * 1.5);
      return {
        w: L + 80, d: D, h: H,
        solids: [box(-L / 2, 0, 0, L / 2, D, H), box(-L / 2 + 40, D * 0.2, H, L / 2 - 40, D * 0.8, H + 8), cyl([-L / 2, yc, zc], [-L / 2 - 40, yc, zc], od / 2), cyl([L / 2, yc, zc], [L / 2 + 40, yc, zc], od / 2)],
        plan: [rect(-L / 2, 0, L / 2, D)],
        ports: [pipe('flow', v.system, 'in', v.size, [-L / 2 - 40, yc, zc], [-1, 0, 0]), pipe('return', v.system, 'out', v.size, [L / 2 + 40, yc, zc], [1, 0, 0])],
      };
    },
  },
  // sg-2461: a round (disc) ceiling diffuser: a disc face with a round neck, IfcAirTerminal DIFFUSER like the square one
  diffuser_round: {
    cls: ['IFCAIRTERMINAL', 'IFCAIRTERMINALTYPE', 'DIFFUSER', 'IFCFLOWTERMINAL', 'IFCAIRTERMINALTYPE', 'DIFFUSER'], category: 'mechanical/equipment', z: 2700, objectType: 'Round diffuser',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['diameter', 'len', 300], ['neck', 'len', 160], ['system', 'sys:duct', 'supply']],
    build(v) {
      const D = v.diameter, N = v.neck;
      if (N + 50 > D) refuse('mep.eq.err.fit');
      return {
        w: D, d: D, h: 175,
        solids: [cyl([0, 0, 0], [0, 0, 25], D / 2), cyl([0, 0, 25], [0, 0, 60], D * 0.35), cyl([0, 0, 60], [0, 0, 175], N / 2)],
        plan: [circle(0, 0, D / 2), circle(0, 0, D * 0.35)],
        ports: [duct('neck', v.system, 'in', 'round', N, N, [0, 0, 175], [0, 0, 1])],
      };
    },
  },
  // MW.1121: a small round AIR VALVE (disc valve) at the ceiling, neck up like the diffuser; IfcAirTerminal DIFFUSER ("Air valve")
  air_valve: {
    cls: ['IFCAIRTERMINAL', 'IFCAIRTERMINALTYPE', 'DIFFUSER', 'IFCFLOWTERMINAL', 'IFCAIRTERMINALTYPE', 'DIFFUSER'], category: 'mechanical/equipment', z: 2700, objectType: 'Air valve',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['diameter', 'len', 125], ['neck', 'len', 100], ['system', 'sys:duct', 'exhaust']],
    build(v) {
      const D = v.diameter, N = v.neck;
      if (N + 20 > D) refuse('mep.eq.err.fit');
      return {
        w: D, d: D, h: 120,
        solids: [cyl([0, 0, 0], [0, 0, 12], D / 2), cyl([0, 0, 12], [0, 0, 40], D * 0.35), cyl([0, 0, 40], [0, 0, 120], N / 2)],
        plan: [circle(0, 0, D / 2), circle(0, 0, D * 0.35)],
        ports: [duct('neck', v.system, v.system === 'supply' ? 'in' : 'out', 'round', N, N, [0, 0, 120], [0, 0, 1])],
      };
    },
  },
  // MW.1121: a FILTER GRILLE (a return grille with a filter box behind the face), neck up at the ceiling; IfcAirTerminal GRILLE ("Filter grille")
  grille_filter: {
    cls: ['IFCAIRTERMINAL', 'IFCAIRTERMINALTYPE', 'GRILLE', 'IFCFLOWTERMINAL', 'IFCAIRTERMINALTYPE', 'GRILLE'], category: 'mechanical/equipment', z: 2700, objectType: 'Filter grille',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['faceW', 'len', 600], ['faceH', 'len', 600], ['neckW', 'len', 500], ['neckH', 'len', 500], ['filter', 'choice:25,50,100', '50'], ['system', 'sys:duct', 'return']],
    build(v) {
      if (v.neckW + 50 > v.faceW || v.neckH + 50 > v.faceH) refuse('mep.eq.err.fit');
      const f = Number(v.filter), top = 25 + f + 100;
      return {
        w: v.faceW, d: v.faceH, h: top,
        solids: [box(-v.faceW / 2, -v.faceH / 2, 0, v.faceW / 2, v.faceH / 2, 25), box(-v.faceW / 2 + 15, -v.faceH / 2 + 15, 25, v.faceW / 2 - 15, v.faceH / 2 - 15, 25 + f), box(-v.neckW / 2, -v.neckH / 2, 25 + f, v.neckW / 2, v.neckH / 2, top)],
        plan: [rect(-v.faceW / 2, -v.faceH / 2, v.faceW / 2, v.faceH / 2), rect(-v.neckW / 2, -v.neckH / 2, v.neckW / 2, v.neckH / 2)],
        ports: [duct('neck', v.system, v.system === 'supply' ? 'in' : 'out', 'rect', v.neckW, v.neckH, [0, 0, top], [0, 0, 1])],
      };
    },
  },
  // MW.1121: a SIDEWALL REGISTER: UPRIGHT (face in the X-Z plane at y = 0, body back along +Y); the port is at the back, pointing along +Y. Turn it to its wall with the rotation.
  register_wall: {
    cls: ['IFCAIRTERMINAL', 'IFCAIRTERMINALTYPE', 'REGISTER', 'IFCFLOWTERMINAL', 'IFCAIRTERMINALTYPE', 'REGISTER'], category: 'mechanical/equipment', z: 2100, objectType: 'Sidewall register',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['faceW', 'len', 350], ['faceH', 'len', 150], ['neckW', 'len', 300], ['neckH', 'len', 100], ['system', 'sys:duct', 'supply']],
    build(v) {
      if (v.neckW + 20 > v.faceW || v.neckH + 20 > v.faceH) refuse('mep.eq.err.fit');
      const L = 150, zc = v.faceH / 2;
      return {
        w: v.faceW, d: L, h: v.faceH,
        solids: [box(-v.faceW / 2, 0, 0, v.faceW / 2, 20, v.faceH), box(-v.neckW / 2, 20, zc - v.neckH / 2, v.neckW / 2, L, zc + v.neckH / 2)],
        plan: [rect(-v.faceW / 2, 0, v.faceW / 2, L), rect(-v.faceW / 2, 0, v.faceW / 2, 20)],
        ports: [duct('back', v.system, v.system === 'supply' ? 'in' : 'out', 'rect', v.neckW, v.neckH, [0, L, zc], [0, 1, 0])],
      };
    },
  },
  // MW.1121: an outside WALL CAP: UPRIGHT; a plate on the wall face (y = 0), a hood sloping out on the -Y side, a round sleeve through the wall along +Y with the port at its end.
  wall_cap: {
    cls: ['IFCAIRTERMINAL', 'IFCAIRTERMINALTYPE', 'LOUVRE', 'IFCFLOWTERMINAL', 'IFCAIRTERMINALTYPE', 'USERDEFINED'], category: 'mechanical/equipment', z: 2400, objectType: 'Wall cap',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['diameter', 'len', 100], ['hood', 'len', 150], ['system', 'sys:duct', 'exhaust']],
    build(v) {
      const D = v.diameter, P = v.hood;
      if (D + 20 > P) refuse('mep.eq.err.fit');
      const L = 300, zc = P / 2;
      return {
        w: P, d: L + 90, h: P,
        solids: [box(-P / 2, 0, 0, P / 2, 10, P), box(-P / 2, -30, P - 10, P / 2, 0, P), box(-P / 2, -60, P - 25, P / 2, -30, P - 15), box(-P / 2, -90, P - 40, P / 2, -60, P - 30), cyl([0, 10, zc], [0, L, zc], D / 2)],
        plan: [rect(-P / 2, -90, P / 2, 10), circle(0, 150, D / 2)],
        ports: [duct('sleeve', v.system, 'out', 'round', D, D, [0, L, zc], [0, 1, 0])],
      };
    },
  },
  // sg-2461: a WALL-HUNG gas or oil boiler (combi): the back is the wall face (y = 0), bottom connections point down, the flue goes up. Default 1200 mm above the level.
  boiler_wall: {
    cls: ['IFCBOILER', 'IFCBOILERTYPE', 'WATER', 'IFCENERGYCONVERSIONDEVICE', 'IFCBOILERTYPE', 'WATER'], category: 'mechanical/equipment', z: 1200, objectType: 'Wall-hung boiler',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['width', 'len', 400], ['height', 'len', 700], ['depth', 'len', 330], ['size', 'nps', '3/4'], ['gas', 'nps', '1/2'], ['dhw', 'nps', '1/2'], ['flue', 'len', 100]],
    build(v) {
      const W = v.width, H = v.height, D = v.depth, od = npsOd(v.size), g = npsOd(v.gas), dw = npsOd(v.dhw), fl = v.flue;
      if (fl + 40 > Math.min(W, D) || od * 4 > W - 40) refuse('mep.eq.err.fit');
      // six connections along the bottom, left to right: flow, return, gas, DHW cold, DHW hot; the flue on top at the back-centre
      const n = 5, pitch = (W - 80) / (n - 1), xs = Array.from({ length: n }, (_, i) => -W / 2 + 40 + i * pitch), yc = Math.min(D - 40, 90), st = 75, down = [0, 0, -1];
      const ports = [pipe('flow', 'hhw', 'out', v.size, [xs[0], yc, -st], down), pipe('return', 'hhw', 'in', v.size, [xs[1], yc, -st], down), pipe('gas', 'gas', 'in', v.gas, [xs[2], yc, -st], down),
        pipe('dhw-cold', 'cw', 'in', v.dhw, [xs[3], yc, -st], down), pipe('dhw-hot', 'hw', 'out', v.dhw, [xs[4], yc, -st], down), duct('flue', 'exhaust', 'out', 'round', fl, fl, [0, Math.max(fl / 2 + 20, D / 2), H + 150], [0, 0, 1])];
      const rr = [od, od, g, dw, dw];
      return {
        w: W, d: D, h: H + 150 + st, z0: -st,
        solids: [box(-W / 2, 0, 0, W / 2, D, H), cyl([0, ports[5].at[1], H], [0, ports[5].at[1], H + 150], fl / 2), ...xs.map((x, i) => cyl([x, yc, 0], [x, yc, -st], rr[i] / 2))],
        plan: [rect(-W / 2, 0, W / 2, D)],
        ports,
      };
    },
  },
  // sg-2461: a heating MANIFOLD / distributor: a flow bar and a return bar with N outlet pairs (2 to 12) and one inlet pair. IfcPipeFitting JUNCTION, like the refnet joint.
  manifold: {
    cls: ['IFCPIPEFITTING', 'IFCPIPEFITTINGTYPE', 'JUNCTION', 'IFCFLOWFITTING', 'IFCPIPEFITTINGTYPE', 'JUNCTION'], category: 'mechanical/equipment', z: 300, objectType: 'Manifold',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['outlets', 'choice:' + MANIFOLD_OUTLETS.join(','), '4'], ['pitch', 'len', 50], ['main', 'nps', '1'], ['size', 'nps', '1/2'], ['system', 'sys:pipe', 'hhw']],
    build(v) {
      const n = Number(v.outlets), od = npsOd(v.size), md = npsOd(v.main), pitch = v.pitch;
      if (pitch < od + 10 || md > 70 || od + 20 > 80) refuse('mep.eq.err.fit');
      const L = (n - 1) * pitch + 160, yf = 60, yr = 140, zb = 90, st = 60, rb = 22;
      const xs = Array.from({ length: n }, (_, i) => -((n - 1) * pitch) / 2 + i * pitch), down = [0, 0, -1], rsys = v.system;
      const ports = [pipe('main-flow', v.system, 'in', v.main, [-L / 2 - st, yf, zb], [-1, 0, 0]), pipe('main-return', rsys, 'out', v.main, [-L / 2 - st, yr, zb], [-1, 0, 0])];
      for (let i = 0; i < n; i++) ports.push(pipe('flow-' + (i + 1), v.system, 'out', v.size, [xs[i], yf, -st], down));
      for (let i = 0; i < n; i++) ports.push(pipe('return-' + (i + 1), rsys, 'in', v.size, [xs[i], yr, -st], down));
      return {
        w: L + st, d: yr + 40, h: zb + rb + st, z0: -st,
        solids: [cyl([-L / 2, yf, zb], [L / 2, yf, zb], rb), cyl([-L / 2, yr, zb], [L / 2, yr, zb], rb), cyl([-L / 2 - st, yf, zb], [-L / 2, yf, zb], md / 2), cyl([-L / 2 - st, yr, zb], [-L / 2, yr, zb], md / 2),
          ...xs.flatMap((x) => [cyl([x, yf, zb], [x, yf, -st], od / 2), cyl([x, yr, zb], [x, yr, -st], od / 2)])],
        plan: [rect(-L / 2 - st, 0, L / 2, yr + 40)],
        ports,
      };
    },
  },
  // MW.452: a gas METER (the source of a gas network): a plain box with one outlet pipe on the gas system. Its delivery pressure (kPa) is typed in Calculations → Gas, kept in CadCraft_MepCalc.
  gas_meter: {
    cls: ['IFCFLOWMETER', 'IFCFLOWMETERTYPE', 'GASMETER', 'IFCFLOWCONTROLLER', 'IFCFLOWMETERTYPE', 'GASMETER'], category: 'plumbing/equipment', z: 1000, objectType: 'Gas meter',   // i18n-ignore: IFC ObjectType (file content)
    fields: [['width', 'len', 250], ['height', 'len', 300], ['depth', 'len', 180], ['size', 'nps', '3/4']],
    build(v) {
      const W = v.width, H = v.height, D = v.depth, od = npsOd(v.size), st = 75;
      if (od + 40 > Math.min(W, D)) refuse('mep.eq.err.fit');
      return {
        w: W, d: D, h: H + st,
        solids: [box(-W / 2, 0, 0, W / 2, D, H), cyl([0, D / 2, H], [0, D / 2, H + st], od / 2)],
        plan: [rect(-W / 2, 0, W / 2, D)],
        ports: [pipe('outlet', 'gas', 'out', v.size, [0, D / 2, H + st], [0, 0, 1])],
      };
    },
  },
  // a manufacturer's family placed as equipment: its own mesh and the ports its family was given
  oem: {
    cls: EQUIP_CLASSES.valve, typeClasses: [...new Set(Object.values(EQUIP_CLASSES).flatMap((c) => [c[1], c[4]]))], category: 'mechanical/equipment',
    fields: [['family', 'fam', '']],
    clsOf: (v) => EQUIP_CLASSES[familyById(v.family)?.base] || EQUIP_CLASSES.valve,
    build(v) {
      const f = familyById(v.family);
      if (!f) refuse('mep.oem.err.gone');
      const b = meshBox(f.body);
      return {
        w: b.max[0] - b.min[0], d: b.max[1] - b.min[1], h: b.max[2] - b.min[2], mesh: f.body, solids: [],
        plan: [{ type: 'poly', layer: '0', color: null, pts: planHull(f.body), closed: true }],
        ports: f.ports.map((p) => ({ name: p.name, kind: p.kind, system: p.system, direction: p.direction, shape: p.shape, size: p.size, ...(p.h ? { h: p.h } : {}), ...(p.nominal ? { nominal: p.nominal } : {}), at: [p.x, p.y, p.z], axis: p.axis.slice() })),
      };
    },
  },
};
export const MORE_KINDS = Object.keys(MORE);
/** Add the kinds to the MEP equipment table (once). */
export function registerMore() {
  FIELD_CHECKS.fam = (v) => { const f = familyById(v); return !!f && f.role === 'equipment'; };
  for (const k of MORE_KINDS) { EQUIPMENT[k] = MORE[k]; if (!EQUIPMENT_KINDS.includes(k)) EQUIPMENT_KINDS.push(k); }
  return MORE_KINDS;
}
registerMore();
