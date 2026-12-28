/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * place-agents.js — the building elements BimCraft's own tools place, offered to assistants and scripts (0.12, suggestion #1981:
 * "the scripting bridge and assistant tools can't place columns, stairs, roofs and most other elements"). DOM-free. agents.js
 * modelTools spreads these in, so they reach BOTH paths with one definition: the live window (window.bimcraftControl, Studio,
 * the desktop bridge) and the headless core (tools/cli/headless/tools.mjs: the CLI and the MCP server, which add `doc`).
 *
 *   placeTools(env) → [tool definitions]   env = agents.js modelTools' env + levelRef (its level lookup)
 *
 * Each edit tool commits the SAME op the person's tool commits (named in its description) as ONE undo step "Assistant: <what>"
 * (env.apply), so the plan, the 3D view, Undo and Studio Live follow exactly as after a click. Units: millimetres; points [x, y] in
 * the level's plan (as the Draw tools: x east, y north on an unturned level); heights above the level.
 *
 *   columns_add          edit  model-columns.js placeColumns (Build › Column; rectangular, round or a steel section, up to the level above)
 *   beam_system_add      edit  beam-system.js placeBeamSystem (Structure › Beam system: a floor or an outline filled with parallel beams)
 *   beams_add            edit  model-beams.js placeBeams (Structure › Beam; concrete, timber or steel sections)       } landed the same day by
 *   portal_frame_add     edit  portalframe-bim.js placePortal (Structure › Portal frame: the frame of a shed from span, eave, slope and bays) · portal_frame_change changePortal
 *   footings_add         edit  model-footings.js placeFootings (pad footings, pile caps with their piles)              } the structure session
 *   piles_add            edit  model-footings.js placePiles (piles standing by themselves)                             } (FX.478 / FX.479)
 *   stair_add            edit  res-stair.js placeStair (straight, L, U, winder, spiral; railings; the stairwell in the floor above)
 *   roof_add             edit  model-ops.js placeRoof over the building outline (Roof tool: hip, gables, shed; pitch, overhang)
 *   roof_plane_add       edit  res-roofplane.js placeRoofPlane (a roof face by its corners, eave first)
 *   foundation_add       edit  res-foundation.js placeFoundation (slab, stem wall + slab, crawlspace, basement) under the walls
 *   curtain_wall_add     edit  model-curtain.js placeCurtain, drawn like a wall from a to b (Curtain wall tool)
 *   ramp_add             edit  model-ramps.js placeRamp (to the level above or up a rise; flights and landings)
 *   railing_add          edit  res-railing.js placeRailing (a guard or handrail along points)
 *   mep_run_add          edit  mep-model.js placeRun (Pipe / Duct tools: a run with its fittings, in a system)
 *   equipment_add        edit  mep/equipment.js placeEquipment (MEP equipment with ports, incl. the split / VRF / fan-coil pack)
 *   rooms_list           read  the rooms the walls make (GlobalId, level, number, name, area)
 *   room_set             edit  spaces-ops.js nameRoom (a room's name and number, as Properties sets them)
 *   equipment_kinds_list read the equipment kinds and their values
 *   building_elements_list read every element these tools place, by kind and level, with GlobalIds (for elements_move / _delete)
 */
import { snapshotModel, loopsOf, placeRoof } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { apply4 } from './ifc-util.js';
import { loopAt, labelPoint } from './model-rooms.js';
import { readDerived } from './model-slabs.js';
import { placeColumns, readColumns, COLUMN_DEFAULTS } from './model-columns.js';
import { placeBeams, readBeams, BEAM_DEFAULTS } from './model-beams.js';   // 0.12 FX.478 (#1982, landed the same day): beams
import { placeBeamSystem, readBeamSystems, floorByGuid, SYSTEM_DEFAULTS } from './beam-system.js';   // MW.1794
import { placeFootings, placePiles, readFootings, readPiles, FOOTING_DEFAULTS, FOOTING_KINDS, PILE_KINDS, PILE_COUNTS } from './model-footings.js';   // 0.12 FX.479 (#1983)
import { sectionRecord, MATERIALS } from './struct-types.js';
import { placePortal, changePortal, readPortals, startSections } from './portalframe-bim.js';   // 0.14 MW.393: a portal frame building
import { defaults as portalDefaults, clean as portalClean, build as portalBuild, slopeFromText } from './portalframe.js';
import { placeStair, readStairs, STAIR_KINDS } from './res-stair.js';
import { presetEdges, formatEdges, ROOF_DEFAULTS } from './res-roof.js';
import { DEFAULTS as GUTTERS, PROFILES as GUTTER_SHAPES, PIPES as PIPE_SHAPES, cleanGutters } from './res-gutters-set.js';   // 0.15 MW.613
import { placeRoofPlane, readRoofPlanes } from './res-roofplane.js';
import { placeFoundation, readFoundations, FOUNDATION_KINDS } from './res-foundation.js';
import { placeCurtain, readCurtains, wallCurtain, MULLION_PROFILES, CURTAIN_DEFAULTS } from './model-curtain.js';
import { placeRamp, readRamps, RAMP_DEFAULTS } from './model-ramps.js';
import { placeRailing, readRailings } from './res-railing.js';
import { placeRun, readRuns, runDefaults, PIPE_SYSTEMS, DUCT_SYSTEMS, along } from './mep-model.js';
import { placeEquipment, readEquipment, portsAt, EQUIPMENT, equipmentDefaults, equipmentValues } from './mep/equipment.js';
import { inlineOnRun, unitFrame, runUnder } from './mep/place-inline.js';   // MW.1701
import { IT } from './mep/inline-unit-strings.js';
import './mep/hvac.js';   // the split / VRF / fan-coil kinds join EQUIPMENT when it loads (the window imports it too): both paths offer the same kinds
import { nameRoom } from './spaces-ops.js';

const LIMIT = 1000;
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
/** The portal frame record from an assistant's arguments (snake_case), over `base` (a change) or the defaults, with starting sizes from the span when none are given. */
function portalFromArgs(a, base) {
  const rec = base ? { ...base } : portalDefaults(a.material === 'timber' ? 'timber' : 'steel');
  const set = (k, v) => { if (v !== undefined && v !== null) rec[k] = v; };
  set('span', a.span); set('eave', a.eave_height); set('bays', a.bays); set('bay', a.bay_spacing); set('roof', a.roof); set('chord', a.truss_chord); set('web', a.truss_web); set('haunch', a.haunch);
  set('purlinSpacing', a.purlin_spacing); set('girtSpacing', a.girt_spacing); set('braceFirst', a.brace_first_bay); set('braceLast', a.brace_last_bay); set('footings', a.footings); set('angle', a.direction);
  if (a.origin) rec.origin = [a.origin[0], a.origin[1]];
  if (a.slope !== undefined) { const v = slopeFromText(a.slope); if (v === null) throw new Error('slope is degrees (10) or a ratio (1 in 6).'); rec.slope = v; }
  if (!base) { const st = startSections(rec.span, rec.material); Object.assign(rec, { colSection: st.frame, rafterSection: st.frame, purlinSection: st.purlin, girtSection: st.purlin, braceSection: st.brace }); }
  set('colSection', a.column_section); set('rafterSection', a.rafter_section); set('purlinSection', a.purlin_section); set('girtSection', a.girt_section); set('braceSection', a.brace_section);
  const out = portalClean(rec);
  if (!out) throw new Error('A number is out of range: span 3-60 m, eave 2-30 m, slope 0-45 degrees, 1-40 bays of 1-15 m.');
  return out;
}
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
/** 0.15 MW.613: the roof's gutters from roof_add's arguments, refused where the panel refuses. to = a level's GlobalId or 'ground'. */
function gutterArgs(a, toLevel) {
  const num = (v, lo, hi, d, what) => { if (v === undefined || v === null) return d; if (!(Number.isFinite(v) && v >= lo && v <= hi)) throw new Error(what); return v; };
  const one = (v, list, d, what) => { if (v === undefined || v === null) return d; if (!list.includes(v)) throw new Error(what); return v; };
  const end = String(a.downpipe_end ?? 'ground').trim();
  return cleanGutters({ on: true,
    profile: one(a.shape, GUTTER_SHAPES, GUTTERS.profile, 'The gutter shape is half (half round) or box.'),
    width: num(a.width, 50, 400, GUTTERS.width, 'The gutter width is 50 to 400 mm.'),
    fall: num(a.fall_percent, 0, 5, GUTTERS.fall * 100, 'The fall is a number from 0 to 5 per cent.') / 100,
    pipe: one(a.downpipe_shape, PIPE_SHAPES, GUTTERS.pipe, 'The downpipe shape is round or square.'),
    pipeSize: num(a.downpipe_size, 40, 250, GUTTERS.pipeSize, 'The downpipe size is 40 to 250 mm.'),
    to: !end || end.toLowerCase() === 'ground' ? 'ground' : toLevel(end) });
}
const XY = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 2 };
const XYZ = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 2, maxItems: 3 };
const LEVEL = { type: 'string', maxLength: 255, description: 'A level by its name or GlobalId (default: the level at elevation 0, else the lowest).' };
const MM = (min, max, what) => ({ type: 'number', minimum: min, maximum: max, description: what });
const GUID = { type: 'string', minLength: 1, maxLength: 64 };
const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const polyArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return Math.abs(s / 2); };
const PIPE_SYS = Object.keys(PIPE_SYSTEMS), DUCT_SYS = Object.keys(DUCT_SYSTEMS).filter((k) => !['tray', 'conduit'].includes(k));   // trays and conduit: carrier_add
const ROOF_STYLES = ['hip', 'gable-short', 'gable-long', 'shed'];

export function placeTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new Error('No IFC model is open in BimCraft.'); return ed; };
  const edit = async (label, op) => env.apply(label, op);
  const levelOf = (ed, ref) => env.levelRef(ed, ref);
  const levelsOf = (ed) => snapshotModel(ed).levels;
  const above = (ed, l) => { const L = levelsOf(ed); return L[L.findIndex((x) => x.id === l.id) + 1] || null; };
  const guidsOf = (r) => [...(r?.made?.keys?.() || [])];
  /** The building outline on a level at `at` (or the first one), for roofs and foundations: { poly, seed } or a refusal. */
  const outlineAt = (ed, l, at) => {
    const L = loopsOf(ed, l.id), outs = L?.outlines || [];
    if (!outs.length) throw new Error('There are no closed walls on ' + l.name + ' to put it on: draw the outside walls first (walls_add with closed: true).');
    const o = at ? loopAt(outs, at) : outs[0];
    if (!o) throw new Error('The point ' + JSON.stringify(at) + ' is not inside a building outline on ' + l.name + '.');
    return { poly: o.poly, seed: at || labelPoint(o.poly) };
  };
  const levelName = (ed) => { const m = new Map(levelsOf(ed).map((l) => [l.id, l.name])); return (id) => m.get(id) ?? null; };

  return [
    {
      name: 'columns_add', group: 'edit', rollbackPreview: true, title: 'Add columns',
      description: 'Columns at points (mm, in the level\'s plan) on a level, as Build › Column places them (placeColumns): rectangular (width × depth), round (width = diameter) or a steel section, turned by angle (degrees). They run up to the level above (plus top_offset), or height mm when given or when there is no level above. Concrete, with their quantities. One undo step for all of them.',
      inputSchema: obj({ level: LEVEL, points: { description: 'Column centres [x, y] in millimetres (1 to 500).', type: 'array', items: XY, minItems: 1, maxItems: 500 },
        shape: { type: 'string', enum: ['rect', 'round', 'steel'], description: 'rect (default), round, or steel (a rolled section: give section).' }, width: MM(50, 5000, 'Width (or diameter) in mm (default 305).'), depth: MM(50, 5000, 'Depth in mm (rect; default 305).'),
        section: { type: 'string', maxLength: 40, description: 'A steel section name for shape steel: W10X49, HEB200, UC203x203x46, HSS6X6X3/8 …' }, material: { type: 'string', enum: MATERIALS, description: 'concrete (default), steel or timber.' }, base_offset: MM(-10000, 10000, 'Base above (+) or below (−) the level, mm.'),
        angle: MM(-360, 360, 'Rotation in degrees.'), height: MM(300, 100000, 'A fixed height in mm instead of up to the level above.'), top_offset: MM(-10000, 10000, 'Added to the top when it runs to the level above (mm).') }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), up = above(ed, l);
        const top = a.height ? { topLevel: '', height: a.height } : up ? { topLevel: up.guid, topOffset: a.top_offset || 0 } : { topLevel: '', height: l.height || COLUMN_DEFAULTS.height };
        const steel = a.shape === 'steel';
        if (steel && !sectionRecord(a.section)) throw new Error('Give section: a steel section name such as W10X49, HEB200 or UC203x203x46 (' + (a.section ? a.section + ' is not one' : 'none given') + ').');
        const r = await edit('add ' + a.points.length + (a.points.length > 1 ? ' columns' : ' column'), placeColumns({ storey: l.guid, points: a.points, shape: a.shape || 'rect', width: a.width || COLUMN_DEFAULTS.width, depth: a.depth || a.width || COLUMN_DEFAULTS.depth, angle: a.angle || 0, ...top,
          section: steel ? a.section : '', material: steel ? 'steel' : (a.material || 'concrete'), baseOffset: a.base_offset || 0 }));
        return { level: l.name, columns: guidsOf(r) };
      },
    },
    {
      name: 'beams_add', group: 'edit', rollbackPreview: true, title: 'Add beams',
      description: 'Beams along segments (mm, in the level\'s plan) on a level, as Structure › Beam draws them (placeBeams): concrete or timber rectangles (width × depth) or a steel section; the top of the beam at the level above (plus top_offset), or height mm above this level when given or when there is no level above. One undo step for all of them.',
      inputSchema: obj({ level: LEVEL, segments: { type: 'array', minItems: 1, maxItems: 500, description: 'Each beam from a to b.', items: obj({ a: { ...XY, description: 'Start [x, y] mm.' }, b: { ...XY, description: 'End [x, y] mm.' } }, ['a', 'b']) },
        material: { type: 'string', enum: MATERIALS, description: 'concrete (default), steel or timber.' }, section: { type: 'string', maxLength: 40, description: 'Steel section name (material steel): W12X26, IPE300, UB305x165x40 …' },
        width: MM(10, 5000, 'Width in mm (concrete / timber; default 300).'), depth: MM(10, 5000, 'Depth in mm (concrete / timber; default 500).'), height: MM(100, 100000, 'Top of the beam above this level, mm (instead of the level above).'), top_offset: MM(-10000, 10000, 'Added to the top when it follows the level above (mm).') }, ['segments']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), up = above(ed, l), steel = a.material === 'steel';
        if (steel && !sectionRecord(a.section || BEAM_DEFAULTS.section)) throw new Error('Give section: a steel section name such as W12X26, IPE300 or UB305x165x40 (' + a.section + ' is not one).');
        for (const g of a.segments) if (Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]) < 100) throw new Error('Each beam must be at least 100 mm long.');
        const top = a.height || !up ? { topLevel: '', height: a.height || l.height || BEAM_DEFAULTS.height } : { topLevel: up.guid, topOffset: a.top_offset || 0 };
        const r = await edit('add ' + a.segments.length + (a.segments.length > 1 ? ' beams' : ' beam'), placeBeams({ storey: l.guid, segs: a.segments, shape: steel ? 'steel' : 'rect', material: a.material || 'concrete', section: steel ? a.section || BEAM_DEFAULTS.section : '', width: a.width || BEAM_DEFAULTS.width, depth: a.depth || BEAM_DEFAULTS.depth, ...top }));
        return { level: l.name, beams: guidsOf(r) };
      },
    },
    {
      name: 'beam_system_add', group: 'edit', rollbackPreview: true, title: 'Add a beam system',
      description: 'Fill a floor or an outline with parallel beams, kept as one element that lays itself out again, as Structure › Beam system does (placeBeamSystem). Give only floor (the GlobalId of a floor: the system then follows it, its beams under it) or outline (3 or more [x, y] points in mm on a level). Everything else has a default: 600 mm spacing from 300 mm off the edge, along the longest edge, 300 × 500 concrete beams, pieces under 300 mm left out; an outline puts the tops at the level above. One undo step. Nothing is designed or checked. Returns the system\'s GlobalId and the number of beams.',
      inputSchema: obj({ floor: { type: 'string', maxLength: 40, description: 'GlobalId of a floor.' }, outline: { type: 'array', items: XY, minItems: 3, maxItems: 200, description: 'Outline corners [x, y] mm (when no floor is given).' }, level: LEVEL,
        mode: { type: 'string', enum: ['spacing', 'count'], description: 'spacing (default) or count.' }, spacing: MM(50, 100000, 'Spacing between beams, mm (default 600).'), count: { type: 'integer', minimum: 1, maximum: 400, description: 'Number of lines of beams, evenly between the edges (mode count).' },
        angle: MM(-360, 360, 'Direction of the beams in degrees anticlockwise from +x (default: along the longest edge).'), start_offset: MM(0, 100000, 'First beam from the low edge, mm (spacing mode; default 300).'), end_offset: MM(0, 10000, 'Each beam stops this far short of the edge, mm (default 0).'), min_length: MM(100, 100000, 'Shorter pieces are left out, mm (default 300).'),
        material: { type: 'string', enum: MATERIALS, description: 'concrete (default), steel or timber.' }, section: { type: 'string', maxLength: 40, description: 'Steel section name (material steel): W12X26, IPE300 …' }, width: MM(10, 5000, 'Width in mm (concrete / timber; default 300).'), depth: MM(10, 5000, 'Depth in mm (concrete / timber; default 500).'), top_offset: MM(-10000, 10000, 'Added to the beam tops, mm.') }),
      run: async (a) => {
        const ed = E(), steel = a.material === 'steel';
        if (!a.floor && !a.outline) throw new Error('Give floor (a floor\'s GlobalId) or outline (3 or more [x, y] points in mm).');
        if (steel && !sectionRecord(a.section || BEAM_DEFAULTS.section)) throw new Error('Give section: a steel section name such as W12X26, IPE300 or UB305x165x40 (' + a.section + ' is not one).');
        if (a.floor && !floorByGuid(writer(ed), a.floor)) throw new Error('No floor with the GlobalId ' + a.floor + ' has an outline to fill.');
        const rec = { mode: a.mode || (a.count && !a.spacing ? 'count' : 'spacing'), spacing: a.spacing ?? SYSTEM_DEFAULTS.spacing, count: a.count ?? SYSTEM_DEFAULTS.count, direction: a.angle === undefined ? 'edge' : 'angle', angle: a.angle || 0,
          start: a.start_offset ?? SYSTEM_DEFAULTS.start, endOffset: a.end_offset || 0, minLen: a.min_length ?? SYSTEM_DEFAULTS.minLen, shape: steel ? 'steel' : 'rect', material: a.material || 'concrete', section: steel ? a.section || BEAM_DEFAULTS.section : '',
          width: a.width || BEAM_DEFAULTS.width, depth: a.depth || BEAM_DEFAULTS.depth, topOffset: a.top_offset || 0 };
        let storey = null, l = null;
        if (a.floor) Object.assign(rec, { host: a.floor, top: 'floor' });
        else {
          l = levelOf(ed, a.level);
          const up = above(ed, l);
          storey = l.guid;
          Object.assign(rec, { poly: a.outline, ...(up ? { top: 'level', topLevel: up.guid } : { top: 'fixed', height: l.height || BEAM_DEFAULTS.height }) });
        }
        let r;
        try { r = await edit('add a beam system', placeBeamSystem({ storey, rec })); }
        catch (e) {
          if (e.key === 'struct.err.beamsystem.none') throw new Error('No beam fits: the outline is too small for this spacing, start offset, end offset and minimum length.');
          if (e.key === 'struct.err.beamsystem.many') throw new Error('Too many beams (600 at most): give a wider spacing or a smaller count.');
          if (e.key === 'struct.err.beamsystem.outline') throw new Error('The outline is not a simple polygon.');
          throw e;
        }
        const guid = guidsOf(r)[0] ?? null, made = readBeamSystems(writer(ed)).find((s) => s.guid === guid);
        return { system: guid, beams: made?.parts.length ?? 0, left_out_short: made?.dropped ?? 0 };
      },
    },
    {
      name: 'footings_add', group: 'edit', rollbackPreview: true, title: 'Add pad footings or pile caps',
      description: 'Pad footings or pile caps at points (mm, in the level\'s plan), as Structure › Footing places them (placeFootings): kind pad (default) or pilecap; width × length × thickness mm, top mm from the level\'s floor (default −300); a pile cap makes its own piles under it (piles = 0 to 9). columns_onto: true puts the base of columns standing over a new footing on its top. One undo step. Labeled defaults, not engineering.',
      inputSchema: obj({ level: LEVEL, points: { type: 'array', items: XY, minItems: 1, maxItems: 500, description: 'Footing centres [x, y] mm.' }, kind: { type: 'string', enum: FOOTING_KINDS, description: 'pad or pilecap.' },
        width: MM(100, 20000, 'Width in mm (default 1200).'), length: MM(100, 20000, 'Length in mm (default 1200).'), thickness: MM(50, 5000, 'Thickness in mm (default 400).'), top: MM(-20000, 20000, 'Top from the level\'s floor in mm (default −300).'),
        piles: { type: 'integer', enum: PILE_COUNTS, description: 'Piles under a pile cap (default 4).' }, pile_diameter: MM(100, 3000, 'Pile diameter, mm (default 450).'), pile_length: MM(500, 100000, 'Pile length, mm (default 9000).'),
        columns_onto: { type: 'boolean', description: 'Columns standing over a new footing get their base on its top (default false).' } }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), kind = a.kind || 'pad', D = FOOTING_DEFAULTS;
        const r = await edit('add ' + a.points.length + (kind === 'pilecap' ? ' pile cap' : ' footing') + (a.points.length > 1 ? 's' : ''), placeFootings({ storey: l.guid, points: a.points, kind, width: a.width || D.width, length: a.length || D.length, thickness: a.thickness || D.thickness, angle: 0, top: a.top ?? D.top,
          piles: kind === 'pilecap' ? (a.piles ?? D.piles) : 0, pileDia: a.pile_diameter || D.pileDia, pileLength: a.pile_length || D.pileLength, pileSpacing: Math.max(D.pileSpacing, 3 * (a.pile_diameter || D.pileDia)), pileKind: D.pileKind, lowerColumns: !!a.columns_onto }));
        return { level: l.name, footings: guidsOf(r) };
      },
    },
    {
      name: 'portal_frame_add', group: 'edit', rollbackPreview: true, title: 'Add a portal frame building',
      description: 'The frame of a shed from span, eave height, roof slope and bays, as Structure › Portal frame makes it (placePortal): columns, rafters (or trusses with a pitched or flat top chord), haunch pieces, eave struts, purlins, side-wall girts, cross bracing in the end bays, pad footings, a grid line per frame and levels Eave and Ridge, all as ordinary columns, beams, members and footings in one assembly. Sizes are starting sizes from the span unless given; nothing is designed or checked. Millimetres; origin is the first frame\'s side A column in the level\'s plan, direction degrees anticlockwise from +x. One undo step.',
      inputSchema: obj({ level: LEVEL, span: MM(3000, 60000, 'Span across the frame, mm.'), eave_height: MM(2000, 30000, 'Eave height, mm.'), slope: { type: 'string', maxLength: 20, description: 'Roof slope: degrees (10) or a ratio (1 in 6). Default 10.' }, bays: { type: 'integer', minimum: 1, maximum: 40, description: 'Number of bays (frames = bays + 1).' }, bay_spacing: MM(1000, 15000, 'Bay spacing, mm.'),
        material: { type: 'string', enum: ['steel', 'timber'], description: 'steel (default) or timber.' }, roof: { type: 'string', enum: ['rafter', 'truss'], description: 'rafter (default) or truss.' }, truss_chord: { type: 'string', enum: ['pitched', 'flat'], description: 'Truss top chord.' }, truss_web: { type: 'string', enum: ['pratt', 'warren'], description: 'Truss web pattern.' },
        column_section: { type: 'string', maxLength: 40, description: 'Steel section name (IPE300) or timber width x depth in mm (120x300).' }, rafter_section: { type: 'string', maxLength: 40, description: 'Rafter or truss chord section.' }, purlin_section: { type: 'string', maxLength: 40, description: 'Purlin and eave strut section.' }, girt_section: { type: 'string', maxLength: 40, description: 'Wall girt section.' }, brace_section: { type: 'string', maxLength: 40, description: 'Bracing and truss web section.' },
        haunch: MM(0, 15000, 'Haunch length, mm (0 for none).'), purlin_spacing: MM(600, 3500, 'Purlin spacing along the slope, mm.'), girt_spacing: MM(800, 3500, 'Girt spacing, mm.'), brace_first_bay: { type: 'boolean', description: 'Bracing in the first bay (default true).' }, brace_last_bay: { type: 'boolean', description: 'Bracing in the last bay (default true).' }, footings: { type: 'boolean', description: 'Pad footings (default true).' },
        origin: XY, direction: { type: 'number', minimum: -360, maximum: 360, description: 'Degrees anticlockwise from +x (default 0).' } }),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level);
        const rec = portalFromArgs(a, null);
        const r = await edit('add a portal frame building', placePortal({ storey: l.guid, rec }));
        return { level: l.name, portal: guidsOf(r)[0] ?? null, pieces: portalBuild(rec).stats.members, ridge_height: portalBuild(rec).stats.ridge };
      },
    },
    {
      name: 'portal_frame_change', group: 'edit', rollbackPreview: true, title: 'Change a portal frame building',
      description: 'Change a portal frame building made by portal_frame_add (changePortal): the same fields, only those given; the building is rebuilt, the pieces that stay keep their GlobalIds. One undo step.',
      inputSchema: obj({ portal: { type: 'string', maxLength: 64, description: 'The building\'s GlobalId (from portal_frame_add).' }, span: MM(3000, 60000, 'Span, mm.'), eave_height: MM(2000, 30000, 'Eave height, mm.'), slope: { type: 'string', maxLength: 20, description: 'Degrees or 1 in n.' }, bays: { type: 'integer', minimum: 1, maximum: 40, description: 'Number of bays.' }, bay_spacing: MM(1000, 15000, 'Bay spacing, mm.'),
        roof: { type: 'string', enum: ['rafter', 'truss'], description: 'rafter or truss.' }, truss_chord: { type: 'string', enum: ['pitched', 'flat'], description: 'Truss top chord.' }, truss_web: { type: 'string', enum: ['pratt', 'warren'], description: 'Truss web pattern.' }, haunch: MM(0, 15000, 'Haunch length, mm.'),
        column_section: { type: 'string', maxLength: 40, description: 'Column section.' }, rafter_section: { type: 'string', maxLength: 40, description: 'Rafter section.' }, purlin_section: { type: 'string', maxLength: 40, description: 'Purlin section.' }, girt_section: { type: 'string', maxLength: 40, description: 'Girt section.' }, brace_section: { type: 'string', maxLength: 40, description: 'Bracing section.' },
        brace_first_bay: { type: 'boolean', description: 'Bracing in the first bay.' }, brace_last_bay: { type: 'boolean', description: 'Bracing in the last bay.' }, footings: { type: 'boolean', description: 'Pad footings.' } }, ['portal']),
      run: async (a) => {
        const ed = E(), cur = readPortals(new ModelWriter(ed.W, ed.api, ed.mid)).find((p) => p.guid === a.portal);
        if (!cur) throw new Error('No portal frame building has the GlobalId ' + a.portal + '.');
        const rec = portalFromArgs(a, cur.rec);
        await edit('change a portal frame building', changePortal(a.portal, rec));
        return { portal: a.portal, pieces: portalBuild(rec).stats.members, ridge_height: portalBuild(rec).stats.ridge };
      },
    },
    {
      name: 'piles_add', group: 'edit', rollbackPreview: true, title: 'Add piles',
      description: 'Piles standing by themselves at points (mm, in the level\'s plan), as Structure › Pile places them (placePiles): kind bored (cast in place, default) or driven (precast), diameter and length mm, top mm from the level\'s floor. One undo step. (Pile caps make their own piles: footings_add kind pilecap.)',
      inputSchema: obj({ level: LEVEL, points: { type: 'array', items: XY, minItems: 1, maxItems: 500, description: 'Pile centres [x, y] mm.' }, kind: { type: 'string', enum: PILE_KINDS, description: 'bored or driven.' },
        diameter: MM(100, 3000, 'Diameter, mm (default 450).'), length: MM(500, 100000, 'Length, mm (default 9000).'), top: MM(-20000, 20000, 'Top from the level\'s floor, mm (default −300).') }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), D = FOOTING_DEFAULTS;
        const r = await edit('add ' + a.points.length + (a.points.length > 1 ? ' piles' : ' pile'), placePiles({ storey: l.guid, points: a.points, diameter: a.diameter || D.pileDia, length: a.length || D.pileLength, top: a.top ?? D.top, kind: a.kind || D.pileKind }));
        return { level: l.name, piles: guidsOf(r) };
      },
    },
    {
      name: 'stair_add', group: 'edit', rollbackPreview: true, title: 'Add a stair',
      description: 'A stair as the Stair tool places it (placeStair): kind straight | l | u | winder | spiral, from start (mm, the middle of the bottom step\'s front edge; a spiral: the post\'s center) going up along angle (degrees). It climbs to the level above (or height mm); risers and treads are worked out from the height within the labeled code limits, railings on the open sides, and the stairwell is cut in the floor above. One undo step.',
      inputSchema: obj({ level: LEVEL, start: { ...XY, description: 'Start point [x, y] in millimetres.' }, angle: MM(-360, 360, 'The way up, in degrees (0 = east).'),
        kind: { type: 'string', enum: STAIR_KINDS, description: 'straight (default), l, u, winder, spiral or curved (curved also needs through and end: points on its walk line, mm).' }, turn: { type: 'string', enum: ['left', 'right'], description: 'Which way an L, U, winder or spiral stair turns going up (default left).' },
        width: MM(500, 5000, 'Clear width in mm (default 914; spiral 762).'), height: MM(300, 20000, 'Floor-to-floor height in mm when there is no level above.'),
        railings: { type: 'string', enum: ['both', 'left', 'right', 'none'], description: 'Railings, seen walking up (default both).' },
        built: { type: 'string', enum: ['solid', 'folded', 'cantilever', 'stringers'], description: 'Built as (default solid). stringers = a board each side of the flight with loose treads; only for straight, l and u (a landing) stairs.' }, stringer_thickness: MM(10, 300, 'Stringers: board thickness in mm (default 50).'), stringer_depth: MM(50, 600, 'Stringers: depth under the treads in mm (default 250).'), open_risers: { type: 'boolean', description: 'Stringers: leave the risers open (default false = closed).' }, u_turn: { type: 'string', enum: ['landing', 'winders'], description: 'U stairs: turn on a landing (default) or two quarter turns of three winders each (no stringers then).' },
        through: { ...XY, description: 'Curved only: a point [x, y] on the walk line, between start and end (mm).' }, end: { ...XY, description: 'Curved only: where the arc ends [x, y] (mm).' } }, ['start']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level);
        const r = await edit('add a stair', placeStair({ level: l.guid, start: a.start, angle: a.angle || 0, kind: a.kind || 'straight', turn: a.turn || 'left', ...(a.width ? { width: a.width } : {}), ...(a.height ? { fixedHeight: a.height } : {}), railings: a.railings || 'both', ...(a.built ? { built: a.built } : {}), ...(a.stringer_thickness ? { plate: a.stringer_thickness } : {}), ...(a.stringer_depth ? { sdepth: a.stringer_depth } : {}), ...(a.open_risers ? { open: true } : {}), ...(a.u_turn ? { uturn: a.u_turn } : {}), ...(a.through ? { through: a.through } : {}), ...(a.end ? { end: a.end } : {}) }));
        const s = readStairs(writer(E())).find((x) => x.guid === guidsOf(r)[0]);
        return { level: l.name, stair: guidsOf(r)[0] || null, kind: s?.kind || a.kind || 'straight', width: r1(s?.width) };
      },
    },
    {
      name: 'roof_add', group: 'edit', rollbackPreview: true, title: 'Add a roof',
      description: 'A roof over the building outline the walls of a level make, as the Roof tool places it (placeRoof): style hip (default), gable-short, gable-long (gables on the short or long sides of a four-sided outline) or shed (the low eave on the side nearest at), pitch in degrees (default 26.6 = 6:12), overhang mm. at = a point inside the outline (default: the first building on the level). Faces, fascia and soffit follow the walls. gutters: {} adds gutters along every eave with a downpipe at the end of each, as Properties › Gutters and downpipes does (leave it out for none). One undo step.',
      inputSchema: obj({ level: LEVEL, at: { ...XY, description: 'A point inside the building outline [x, y] mm.' }, style: { type: 'string', enum: ROOF_STYLES, description: 'hip, gable-short, gable-long or shed.' },
        pitch: MM(1, 80, 'Pitch in degrees.'), overhang: MM(0, 3000, 'Eave overhang in mm (default 305).'), fascia: { type: 'boolean', description: 'A fascia and soffit at the eaves (default true).' },
        gutters: { ...obj({ shape: { type: 'string', enum: [...GUTTER_SHAPES], description: 'half (half round, default) or box.' }, width: MM(50, 400, 'Gutter width in mm (default 125).'), fall_percent: MM(0, 5, 'Fall toward the outlet in per cent (default 0.5; 0 = level).'),
          downpipe_shape: { type: 'string', enum: [...PIPE_SHAPES], description: 'round (default) or square.' }, downpipe_size: MM(40, 250, 'Downpipe diameter or side in mm (default 75).'), downpipe_end: { type: 'string', maxLength: 255, description: 'ground (default: the lowest level), or a level by its name or GlobalId.' } }), description: 'Gutters and downpipes along the eaves; {} takes the defaults.' } }),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), o = outlineAt(ed, l, a.at);
        const walls = snapshotModel(ed).walls.filter((x) => x.storey === l.id);
        const m = presetEdges(o.poly, walls, a.style || 'hip', o.seed);
        if (m === null) throw new Error('Gable styles need a four-sided outline; use hip or shed here.');
        const fascia = a.fascia !== false;
        const gutters = a.gutters ? gutterArgs(a.gutters, (ref) => levelOf(ed, ref).guid) : null;
        const r = await edit('add a roof', placeRoof({ storey: l.guid, seed: o.seed, pitch: a.pitch || 26.565, overhang: a.overhang ?? 12 * 25.4, edges: formatEdges(m), thickness: ROOF_DEFAULTS.thickness, fascia: fascia ? ROOF_DEFAULTS.fascia : 0, soffit: fascia, typeKey: '', ...(gutters ? { gutters } : {}) }));
        const made = gutters ? readDerived(writer(E())).roofs.find((x) => x.guid === guidsOf(r)[0]) : null;
        return { level: l.name, roof: guidsOf(r)[0] || null, ...(made?.gutterTotals ? { gutter_length: r1(made.gutterTotals.gutter), downpipes: made.gutterTotals.pipes, downpipe_length: r1(made.gutterTotals.downpipe) } : {}) };
      },
    },
    {
      name: 'roof_plane_add', group: 'edit', rollbackPreview: true, title: 'Add a roof plane',
      description: 'One roof face drawn by its corners (mm, in the plan of the level it is drawn on; at least three), its FIRST side the eave at base mm above the level (default: the top of the walls there), rising inward at pitch degrees, as Roof plane does (placeRoofPlane). For porches, lean-tos and faces the automatic roof does not make. One undo step.',
      inputSchema: obj({ level: LEVEL, points: { type: 'array', items: XY, minItems: 3, maxItems: 200, description: 'Corners [x, y] mm; the first two make the eave.' }, pitch: MM(0, 80, 'Pitch in degrees.'),
        base: MM(-10000, 100000, 'Height of the eave above the level in mm.'), thickness: MM(10, 2000, 'Thickness in mm (default 203).') }, ['points', 'pitch']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level);
        const r = await edit('add a roof plane', placeRoofPlane({ level: l.guid, points: a.points, pitch: a.pitch, ...(Number.isFinite(a.base) ? { base: a.base } : {}), ...(a.thickness ? { thickness: a.thickness } : {}) }));
        return { level: l.name, roofPlane: guidsOf(r)[0] || null };
      },
    },
    {
      name: 'foundation_add', group: 'edit', rollbackPreview: true, title: 'Add a foundation',
      description: 'A foundation under the walls of a level, as the Foundation tool places it (placeFoundation): kind slab (slab on grade with thickened edges, default), stemslab (stem walls on footings with a slab), crawl (crawlspace) or basement; footings sized from the walls and the number of stories (labeled defaults, not engineering). at = a point inside the building outline (default: the first). It is made again when the walls move. One undo step.',
      inputSchema: obj({ level: LEVEL, at: { ...XY, description: 'A point inside the building outline [x, y] mm.' }, kind: { type: 'string', enum: FOUNDATION_KINDS, description: 'slab, stemslab, crawl or basement.' } }),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), o = outlineAt(ed, l, a.at);
        const r = await edit('add a foundation', placeFoundation({ level: l.guid, seed: o.seed, kind: a.kind || 'slab' }));
        return { level: l.name, foundation: guidsOf(r)[0] || null, kind: a.kind || 'slab' };
      },
    },
    {
      name: 'curtain_wall_add', group: 'edit', rollbackPreview: true, title: 'Add a curtain wall',
      description: 'A curtain wall drawn like a wall from a to b (mm, in the level\'s plan), as the Curtain wall tool draws it (placeCurtain): glass panels between mullions on a grid, height mm (default up to the level above), base mm above the level, grid lines every spacing_u mm along it and spacing_v mm up it (0 = none), mullions on or off, profile one of 50x150, 65x150, 50x100, 80x200. One undo step.',
      inputSchema: obj({ level: LEVEL, a: { ...XY, description: 'Start [x, y] mm.' }, b: { ...XY, description: 'End [x, y] mm.' }, height: MM(100, 100000, 'Height in mm.'), base: MM(-10000, 100000, 'Bottom above the level in mm (default 0).'),
        spacing_u: MM(0, 20000, 'Vertical grid lines every … mm along it (default 1500; 0 = none).'), spacing_v: MM(0, 20000, 'Horizontal grid lines every … mm up it (default 0 = none).'),
        mullions: { type: 'boolean', description: 'Mullions on the grid lines and the border (default true).' }, profile: { type: 'string', enum: MULLION_PROFILES.map((p) => p.key), description: 'Mullion size width x depth mm (default 50x150).' } }, ['a', 'b']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), up = above(ed, l);
        if (Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) < 100) throw new Error('a and b must be at least 100 mm apart.');
        const height = a.height || (up ? up.elevation - l.elevation - (a.base || 0) : l.height || CURTAIN_DEFAULTS.height);
        if (!(height > 0)) throw new Error('Give height: there is no room above the base.');
        const S = writer(ed).storeyWorld(l.id), base = a.base || 0;
        const A0 = apply4(S, a.a[0], a.a[1], base), B0 = apply4(S, a.b[0], a.b[1], base);
        const wc = wallCurtain({ a: A0, b: B0, z: A0[2], height });
        if (!wc) throw new Error('The curtain wall has no length.');
        const pr = MULLION_PROFILES.find((p) => p.key === a.profile) || MULLION_PROFILES[0], on = a.mullions !== false;
        const r = await edit('add a curtain wall', placeCurtain({ storey: l.guid, ...wc, source: 'line', spacingU: a.spacing_u ?? CURTAIN_DEFAULTS.spacingU, spacingV: a.spacing_v ?? 0, mullions: on, border: on, mullion: { width: pr.width, depth: pr.depth }, panel: { thickness: CURTAIN_DEFAULTS.panel.thickness } }));
        const c = readCurtains(writer(E())).find((x) => x.guid === guidsOf(r)[0]);
        return { level: l.name, curtainWall: guidsOf(r)[0] || null, panels: c?.totals?.panels ?? null, mullions: c?.totals?.mullions ?? null };
      },
    },
    {
      name: 'ramp_add', group: 'edit', rollbackPreview: true, title: 'Add a ramp',
      description: 'A straight ramp from start (mm, the middle of its bottom edge) along angle (degrees), as the Ramp tool places it (placeRamp): up to the level above, or up rise mm; flights of at most 760 mm rise with 1525 mm landings between them, at 1:slope (default 1:12). width mm (default 1219). One undo step.',
      inputSchema: obj({ level: LEVEL, start: { ...XY, description: 'Start [x, y] mm.' }, angle: MM(-360, 360, 'Direction up the ramp, degrees (0 = east).'), width: MM(300, 10000, 'Width in mm.'),
        rise: MM(10, 20000, 'Rise in mm (default: to the level above).'), slope: MM(1, 50, 'Run per unit of rise (12 = 1:12).') }, ['start']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level), up = above(ed, l);
        if (!a.rise && !up) throw new Error('There is no level above ' + l.name + ': give rise in mm.');
        const r = await edit('add a ramp', placeRamp({ storey: l.guid, start: a.start, angle: a.angle || 0, width: a.width || RAMP_DEFAULTS.width, topLevel: a.rise ? '' : up.guid, rise: a.rise || 0, mode: 'slope', slope: a.slope || RAMP_DEFAULTS.slope, length: 0 }));
        const x = readRamps(writer(E())).find((y) => y.guid === guidsOf(r)[0]);
        return { level: l.name, ramp: guidsOf(r)[0] || null, rise: r1(x?.riseUsed), run: r1(x?.runUsed), steep: !!x?.steep };
      },
    },
    {
      name: 'railing_add', group: 'edit', rollbackPreview: true, title: 'Add a railing',
      description: 'A railing along points (mm, in the level\'s plan) as the Railing tool draws it (placeRailing): kind guard (default) or handrail, height mm (default 914), base mm above the level; posts at ends and corners, balusters under the 4" gap rule (labeled defaults). One undo step.',
      inputSchema: obj({ level: LEVEL, points: { type: 'array', items: XY, minItems: 2, maxItems: 500, description: 'Path [x, y] mm.' }, kind: { type: 'string', enum: ['guard', 'handrail'], description: 'guard (default) or handrail.' },
        height: MM(300, 3000, 'Height in mm.'), base: MM(-10000, 100000, 'Walking surface above the level in mm (default 0).') }, ['points']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level);
        const r = await edit('add a railing', placeRailing({ level: l.guid, points: a.points, kind: a.kind || 'guard', ...(a.height ? { height: a.height } : {}), base: a.base || 0 }));
        return { level: l.name, railing: guidsOf(r)[0] || null };
      },
    },
    {
      name: 'mep_run_add', group: 'edit', rollbackPreview: true, title: 'Add a pipe or duct run',
      description: 'A pipe or duct run along points [x, y, z] (mm, level plan; z = center line above the level), as the Pipe and Duct tools draw it (placeRun): fittings are made by themselves, the run joins its system. Pipe: system ' + PIPE_SYS.join(', ') + '; material, class and size default to the system\'s (size = a nominal size name such as "3/4", "2" or a DN); drains start at their code\'s smallest slope. Duct: system ' + DUCT_SYS.join(', ') + '; shape rect (w × h mm) or round (w = diameter). Trays and conduit: carrier_add. One undo step.',
      inputSchema: obj({ level: LEVEL, kind: { type: 'string', enum: ['pipe', 'duct'], description: 'pipe or duct.' }, system: { type: 'string', enum: [...new Set([...PIPE_SYS, ...DUCT_SYS])], description: 'The system (a pipe or a duct one, as kind says).' },
        points: { type: 'array', items: XYZ, minItems: 2, maxItems: 500, description: 'Centre line [x, y, z] mm.' }, size: { type: 'string', maxLength: 20, description: 'Pipe size name (default: the system\'s usual).' },
        material: { type: 'string', maxLength: 40, description: 'Pipe material key (default: the system\'s).' }, shape: { type: 'string', enum: ['rect', 'round'], description: 'Duct shape: rect (default) or round.' }, w: MM(25, 5000, 'Duct width or diameter, mm (default 300).'), h: MM(25, 5000, 'Duct height, mm (default 200).') }, ['kind', 'system', 'points']),
      run: async (a) => {
        const ed = E(), l = levelOf(ed, a.level);
        if (a.kind === 'pipe' && !PIPE_SYSTEMS[a.system]) throw new Error(a.system + ' is not a pipe system. Pipe systems: ' + PIPE_SYS.join(', ') + '.');
        if (a.kind === 'duct' && !DUCT_SYS.includes(a.system)) throw new Error(a.system + ' is not a duct system. Duct systems: ' + DUCT_SYS.join(', ') + ' (trays and conduit: carrier_add).');
        const d = runDefaults(a.kind, a.system, a.size);
        const points = a.points.map((p) => [p[0], p[1], p[2] ?? 2400]);
        const spec = a.kind === 'pipe'
          ? { storey: l.guid, kind: 'pipe', system: d.system, mat: a.material || d.mat, cls: a.material ? '' : d.cls, size: a.size || d.size, slope: d.slope || 0, points, ends: [null, null] }
          : { storey: l.guid, kind: 'duct', system: d.system, shape: a.shape || 'rect', w: a.w || 300, h: (a.shape === 'round' ? a.w || 300 : a.h || 200), flow: 0, points, ends: [null, null] };
        const r = await edit('add a ' + a.kind + ' run', placeRun(spec));
        const x = readRuns(writer(E())).find((y) => y.guid === guidsOf(r)[0]);
        return { level: l.name, run: guidsOf(r)[0] || null, kind: a.kind, system: d.system, size: x ? (a.kind === 'pipe' ? x.size : x.shape === 'round' ? 'Ø' + r1(x.w) : r1(x.w) + 'x' + r1(x.h)) : null, parts: x?.parts?.length ?? null };
      },
    },
    {
      name: 'equipment_add', group: 'edit', rollbackPreview: true, title: 'Add MEP equipment',
      description: 'A piece of generic MEP equipment with ports, as MEP › Equipment places it (placeEquipment): kind one of ' + Object.keys(EQUIPMENT).join(', ') + ' (generic shapes sized by your values, no maker\'s data); at [x, y] mm in the level\'s plan, z mm above the level, rotation degrees; values = the kind\'s own sizes (equipment_kinds_list lists them; anything left out takes its default). Runs can then be drawn to its ports. One undo step. on_run (a run\'s GlobalId, or true for the run under `at`) cuts a unit with two connections in line (pump, fan, condensate pump or trap, convector, family with two opposed connectors) into that run at the point nearest `at`, taking the run\'s height, direction, service and size; flip turns its ends round.',
      inputSchema: obj({ level: LEVEL, kind: { type: 'string', minLength: 2, maxLength: 40, description: 'The equipment kind (equipment_kinds_list).' }, at: { ...XY, description: 'Where [x, y] mm.' }, z: MM(-10000, 100000, 'Height above the level, mm.'), rotation: MM(-360, 360, 'Degrees about the vertical.'),
        values: { type: 'object', description: 'The kind\'s sizes and choices by name (see equipment_kinds).' }, tag: { type: 'string', maxLength: 40, description: 'Its tag, e.g. P-1.' }, name: { type: 'string', maxLength: 120, description: 'Its name (default: the kind\'s).' },
        on_run: { type: ['string', 'boolean'], description: 'Cut the unit into this run (GlobalId), or true: the run under `at`.' }, flip: { type: 'boolean', description: 'With on_run: swap the unit\'s ends.' } }, ['kind', 'at']),
      run: async (a) => {
        if (!EQUIPMENT[a.kind]) throw new Error('Unknown kind ' + a.kind + '. Kinds: ' + Object.keys(EQUIPMENT).join(', ') + '.');
        const ed = E(), l = levelOf(ed, a.level);
        if (a.on_run) {
          const w = writer(ed), runs = readRuns(w);
          const say = (e) => new Error(e.key ? IT(e.key, e.fill || {}) : e.message);
          let target = a.on_run === true ? null : runs.find((x) => x.guid === a.on_run);
          if (a.on_run !== true && !target) throw new Error('No run ' + a.on_run + '.');
          let f = { ok: false };
          try { f = unitFrame(a.kind, equipmentValues(a.kind, a.values || {})); } catch (e) { throw say(e); }
          if (!f.ok) throw new Error(IT('mep.eq.err.inline.not'));
          if (!target) target = runUnder(runs.filter((x) => x.storey === w.byGuid(l.guid)), a.at, f.kind, 500)?.run;
          if (!target) throw new Error('No ' + f.kind + ' run within 500 mm of ' + a.at.join(', ') + '.');
          let made;
          try { made = inlineOnRun(w, { run: target.guid, s: Math.round(along(target, a.at).s), kind: a.kind, values: a.values || {}, flip: !!a.flip, name: a.name, tag: a.tag || '' }); } catch (e) { throw say(e); }
          await edit('add ' + a.kind, made.op);
          const e = readEquipment(writer(E())).find((x) => x.guid === made.unit);
          if (!e) throw new Error('The unit could not be placed in that run.');
          return { level: l.name, equipment: made.unit, kind: a.kind, ports: portsAt(e).map((p) => p.name), runs: made.runs };
        }
        const r = await edit('add ' + a.kind, placeEquipment({ storey: l.guid, kind: a.kind, values: a.values || {}, x: a.at[0], y: a.at[1], z: a.z || 0, rot: a.rotation || 0, tag: a.tag || '', ...(a.name ? { name: a.name } : {}) }));
        const e = readEquipment(writer(E())).find((x) => x.guid === guidsOf(r)[0]);
        return { level: l.name, equipment: guidsOf(r)[0] || null, kind: a.kind, ports: e ? (() => { try { return portsAt(e).map((p) => p.name).filter(Boolean); } catch (x) { return []; } })() : [] };
      },
    },
    {
      name: 'equipment_kinds_list', group: 'read', title: 'MEP equipment kinds',
      description: 'The kinds equipment_add takes, each with its values (name, type: len = mm, nps = a pipe size, sys:pipe / sys:duct = a system, or a choice) and their defaults.',
      inputSchema: obj({}),
      run: () => ({ kinds: Object.entries(EQUIPMENT).map(([kind, def]) => ({ kind, values: (def.fields || []).map(([name, type, d]) => ({ name, type: Array.isArray(type) ? 'choice' : String(type), ...(Array.isArray(type) ? { choices: type } : {}), default: equipmentDefaults(kind)?.[name] ?? d })) })) }),
    },
    {
      name: 'rooms_list', group: 'read', untrusted: true, title: 'List rooms',
      description: 'The rooms the walls make (IfcSpace), per level: GlobalId, number, name and area (m²). Names come from the file. Change a name or number with room_set.',
      inputSchema: obj({ level: LEVEL, offset: { type: 'integer', minimum: 0, description: 'Skip this many rooms.' }, limit: { type: 'integer', minimum: 1, maximum: LIMIT, description: 'At most this many (default 1000).' } }),
      run: (a) => {
        const ed = E(), w = writer(ed), lv = levelName(ed), only = a.level ? levelOf(ed, a.level).id : null;
        const sp = readDerived(w).spaces.filter((s) => only === null || s.storey === only);
        const loops = new Map();
        const areaOf = (s) => { if (!loops.has(s.storey)) { try { loops.set(s.storey, loopsOf(ed, s.storey)?.rooms || []); } catch (e) { loops.set(s.storey, []); } } const L = loopAt(loops.get(s.storey), s.seed); return L ? r1(polyArea(L.poly) / 1e6) : null; };
        const o = a.offset || 0;
        return { total: sp.length, offset: o, rooms: sp.slice(o, o + (a.limit || LIMIT)).map((s) => ({ guid: s.guid, level: lv(s.storey), number: s.number, name: s.name, area_m2: areaOf(s) })) };
      },
    },
    {
      name: 'room_set', group: 'edit', rollbackPreview: true, title: 'Name or number a room',
      description: 'A room\'s name and / or number (GlobalId from rooms_list), as Properties sets them (nameRoom). One undo step.',
      inputSchema: obj({ guid: { ...GUID, description: 'The room\'s GlobalId, from rooms_list.' }, name: { type: 'string', maxLength: 255, description: 'Its name (LongName), e.g. Kitchen.' }, number: { type: 'string', maxLength: 64, description: 'Its number (Name), e.g. 101.' } }, ['guid']),
      run: async (a) => {
        if (a.name === undefined && a.number === undefined) throw new Error('Say what changes: name and / or number.');
        const ed = E();
        if (!readDerived(writer(ed)).spaces.some((s) => s.guid === a.guid)) throw new Error('No room with GlobalId ' + a.guid + ' (see rooms_list).');
        await edit('name a room', nameRoom(a.guid, { ...(a.name !== undefined ? { name: a.name } : {}), ...(a.number !== undefined ? { number: a.number } : {}) }));
        const s = readDerived(writer(E())).spaces.find((x) => x.guid === a.guid);
        return { guid: a.guid, number: s?.number ?? null, name: s?.name ?? null };
      },
    },
    {
      name: 'building_elements_list', group: 'read', untrusted: true, title: 'List placed building elements',
      description: 'Every element BimCraft\'s placing tools made, by kind: columns, beams, footings, piles, stairs, roofs, roof planes, foundations, curtain walls, ramps, railings, pipe and duct runs, equipment; each with its GlobalId and level (use them with elements_move, elements_delete, element_set). kinds narrows it.',
      inputSchema: obj({ level: LEVEL, kinds: { type: 'array', items: { type: 'string', enum: ['columns', 'beams', 'footings', 'piles', 'stairs', 'roofs', 'roofPlanes', 'foundations', 'curtainWalls', 'ramps', 'railings', 'runs', 'equipment'] }, maxItems: 13, description: 'Only these kinds (default all).' }, offset: { type: 'integer', minimum: 0, description: 'Skip this many of each kind.' }, limit: { type: 'integer', minimum: 1, maximum: LIMIT, description: 'At most this many of each kind (default 1000).' } }),
      run: (a) => {
        const ed = E(), w = writer(ed), lv = levelName(ed), only = a.level ? levelOf(ed, a.level).id : null, want = (k) => !a.kinds || a.kinds.includes(k);
        const here = (x) => only === null || x.storey === only;
        const read = (fn) => { try { return fn(); } catch (e) { return []; } };
        const out = {};
        if (want('columns')) out.columns = read(() => readColumns(w)).filter(here).map((c) => ({ guid: c.guid, level: lv(c.storey), at: c.at.map(r1), shape: c.shape, width: r1(c.width), depth: r1(c.depth), height: r1(c.h) }));
        if (want('beams')) out.beams = read(() => readBeams(w)).filter(here).map((b) => ({ guid: b.guid, level: lv(b.storey), a: b.a.map(r1), b: b.b.map(r1), shape: b.shape, section: b.section || null, material: b.material, length: r1(b.len) }));
        if (want('footings')) out.footings = read(() => readFootings(w)).filter(here).map((f) => ({ guid: f.guid, level: lv(f.storey), kind: f.kind, at: f.at.map(r1), width: r1(f.width), length: r1(f.length), piles: f.piles || 0 }));
        if (want('piles')) out.piles = read(() => readPiles(w)).filter(here).map((p) => ({ guid: p.guid, level: lv(p.storey), at: p.at.map(r1), diameter: r1(p.diameter), length: r1(p.length), cap: p.cap || null }));
        if (want('stairs')) out.stairs = read(() => readStairs(w)).filter(here).map((s) => ({ guid: s.guid, level: lv(s.storey), kind: s.kind, start: s.start.map(r1), angle: s.angle, width: r1(s.width) }));
        if (want('roofs')) out.roofs = read(() => readDerived(w).roofs).filter(here).map((r) => ({ guid: r.guid, level: lv(r.storey), pitch: r.pitch ?? null }));
        if (want('roofPlanes')) out.roofPlanes = read(() => readRoofPlanes(w)).filter(here).map((r) => ({ guid: r.guid, level: lv(r.storey), pitch: r.pitch, corners: r.points.length }));
        if (want('foundations')) out.foundations = read(() => readFoundations(w)).filter(here).map((f) => ({ guid: f.guid, level: lv(f.storey), kind: f.kind }));
        if (want('curtainWalls')) out.curtainWalls = read(() => readCurtains(w)).filter(here).map((c) => ({ guid: c.guid, level: lv(c.storey), panels: c.totals?.panels ?? null, mullions: c.totals?.mullions ?? null }));
        if (want('ramps')) out.ramps = read(() => readRamps(w)).filter(here).map((r) => ({ guid: r.guid, level: lv(r.storey), rise: r1(r.riseUsed), run: r1(r.runUsed) }));
        if (want('railings')) out.railings = read(() => readRailings(w)).filter(here).map((r) => ({ guid: r.guid, level: lv(r.storey), kind: r.kind, height: r1(r.height) }));
        if (want('runs')) out.runs = read(() => readRuns(w)).filter(here).map((r) => ({ guid: r.guid, level: lv(r.storey), kind: r.kind, system: r.system, size: r.kind === 'pipe' ? r.size : (r.shape === 'round' ? 'Ø' + r1(r.w) : r1(r.w) + 'x' + r1(r.h)), parts: r.parts?.length ?? 0 }));
        if (want('equipment')) out.equipment = read(() => readEquipment(w)).filter(here).map((e) => ({ guid: e.guid, level: lv(e.storey), kind: e.kind, tag: e.tag || '', at: [r1(e.x), r1(e.y)] }));
        const o = a.offset || 0, n = a.limit || LIMIT;
        for (const k of Object.keys(out)) out[k] = out[k].slice(o, o + n);
        return out;
      },
    },
  ];
}
