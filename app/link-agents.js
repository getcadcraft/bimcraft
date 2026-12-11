/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * link-agents.js — the loaded linked models for the person's assistant (0.12 FX.481, /suggest #1990): what is linked, its walls and its rooms in
 * the open model's coordinates, and the electrical load of each room. The same functions the page uses (link-source.js, elec-loads.js). Written to
 * the AI tool contract (docs/AI-CONNECT-SPEC.md § 2). A linked model is never changed.
 *
 *   linkTools(env) → [tool definitions]      env = { ed() (an IfcEditor), apply(label, op) } as elec-agents.js
 *
 *   links_list        read  the linked models that are loaded: id, name, how many walls and rooms each gives
 *   link_walls_list   read  the walls of the loaded links at a level, in the level's plan (millimetres): devices_add can put a device on one
 *   link_rooms_list   read  the rooms and spaces of the loaded links, in the open model's millimetres, with the open model's level each stands on
 *   link_look_set     edit  a link's look (MW.322): pale, one color, one pen, see-through, hidden, weights by kind; for one view or as the link's default
 *   loads_check       read  the electrical load of each room (devices, watts, watts per square metre); rooms from the open model or its links
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { snapshotModel } from './model-ops.js';
import { loadedLinks, pickLinks, linkWalls, linkWallsAt, linkRooms, roomsFor } from './link-source.js';
import { loadsByRoom } from './elec-loads.js';
import { readLinks, changeLink } from './model-links.js';
import { cleanLook, setLinkLook, readLinkLooks, lookFor, LINK_STYLES, LINK_KINDS } from './link-look.js';
import { isLookViewKey } from './view-looks.js';

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null), r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
export const LINK = { type: 'string', description: 'Which linked model: its id from links_list (such as "link-1") or its name; leave out for every loaded link.', minLength: 1, maxLength: 255 };
export const ROOMS_FROM = { type: 'string', description: 'Where the rooms come from: "auto" (the open model; when it has no room, every loaded linked model), "model", "links" (every loaded linked model), or one link\'s id or name from links_list.', minLength: 1, maxLength: 255, default: 'auto' };
export const noLink = (which) => new ToolError('not_found', 'No loaded linked model "' + which + '".', { next: ['Call links_list: only links that are loaded (Shown in the Linked models section) can be read.'] });
/** The rooms a check asked for, or the error that says what to do. */
export function roomsOrThrow(w, from) {
  if (from && !['auto', 'model', 'links'].includes(from) && !pickLinks(from).length) throw noLink(from);
  return roomsFor(w, from || 'auto');
}

export function linkTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  const W = () => { const ed = E(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const level = (ref) => {
    const L = snapshotModel(E()).levels, s = String(ref ?? '').trim().toLowerCase();
    const l = L.find((x) => x.guid === ref) || L.find((x) => String(x.name).toLowerCase() === s);
    if (!l) throw new ToolError('not_found', 'No level "' + ref + '".', { next: ['Call model_describe to list the levels (name and GlobalId).'] });
    return l;
  };
  const some = (which) => { const l = pickLinks(which); if (which && !l.length) throw noLink(which); return l; };

  return [
    {
      name: 'links_list', group: 'read', untrusted: true, title: 'List the loaded linked models',
      description: 'Lists the linked models that are loaded beside the open model (the Linked models section): id, name, and how many walls and rooms each gives to lighting_check, loads_check and devices_add. A link that is listed in the model but not loaded cannot be read: the person loads it first.',
      inputSchema: obj({ limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Most links to return.', default: 50 }, offset: { type: 'integer', minimum: 0, maximum: 1000, description: 'Links to skip.', default: 0 } }),
      run: (a) => {
        const w = W(), all = loadedLinks(), o = a.offset ?? 0, n = a.limit ?? 50;
        return { total: all.length, offset: o, links: all.slice(o, o + n).map((l) => ({ id: l.id, name: l.name, walls: linkWalls(l).length, rooms: linkRooms(w, l.id).length, look: lookFor(readLinks(w).find((x) => x.id === l.id), null) })) };
      },
    },
    {
      name: 'link_walls_list', group: 'read', untrusted: true, title: 'List walls of linked models',
      description: 'The walls of the loaded linked models that stand at a level of the open model, in that level\'s plan (millimeters): GlobalId, center line a to b, thickness, and the link. Give devices_add a point within 600 mm of a wall face, or the wall\'s GlobalId, to put a socket, switch or panel on a linked wall.',
      inputSchema: obj({ level: { type: 'string', description: 'A level of the open model: its name or GlobalId, from model_describe.', minLength: 1, maxLength: 255 }, link: LINK,
        limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'Most walls to return.', default: 200 }, offset: { type: 'integer', minimum: 0, maximum: 100000, description: 'Walls to skip.', default: 0 } }, ['level']),
      run: (a) => {
        const l = level(a.level); some(a.link);
        const walls = linkWallsAt(W(), l.id, a.link || 'links'), o = a.offset ?? 0, n = a.limit ?? 200;
        return { level: l.name, total: walls.length, offset: o, returned: Math.min(Math.max(walls.length - o, 0), n), walls: walls.slice(o, o + n).map((x) => ({ guid: x.guid, a: x.a.map(r1), b: x.b.map(r1), thickness_mm: r1(x.t), link: x.link, link_name: x.linkName })) };
      },
    },
    {
      name: 'link_rooms_list', group: 'read', untrusted: true, title: 'List rooms of linked models',
      description: 'The rooms of the loaded linked models, placed where each link is placed: name, outline in the open model\'s millimeters, floor area, and the open model\'s level the room stands on. Spaces (IfcSpace) are used where the link has them, else the rooms its drawn walls close.',
      inputSchema: obj({ link: LINK, limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'Most rooms to return.', default: 200 }, offset: { type: 'integer', minimum: 0, maximum: 100000, description: 'Rooms to skip.', default: 0 } }),
      run: (a) => {
        some(a.link);
        const rooms = linkRooms(W(), a.link || 'links'), o = a.offset ?? 0, n = a.limit ?? 200;
        const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(s) / 2e6; };
        return { total: rooms.length, offset: o, returned: Math.min(Math.max(rooms.length - o, 0), n), rooms: rooms.slice(o, o + n).map((r) => ({ name: r.name, level: r.level || null, link: r.link, link_name: r.linkName, area_m2: r2(area(r.poly)), floor_z_mm: r1(r.z), outline: r.poly.slice(0, 200).map((p) => p.map(r1)), read_from: r.how })) };
      },
    },
    {
      name: 'link_look_set', group: 'edit', rollbackPreview: true, title: 'Set how a linked model looks',
      description: 'Sets how a linked model is drawn: style "asis", "pale", "color" or "pen" (one color and one pen width), show false to hide it, seeThrough 0-100 for the 3D view, and weights "table" with a pen width in millimeters per kind of element. Display only: the linked file, its rooms and loads are not changed. view is a view key ("plan:<level GlobalId>", "section:<GlobalId>", "elevation:north", "3d") or "default" (the link\'s own default, kept in the IFC; the default for every view without its own look). With reset true the view\'s own look is removed.',
      inputSchema: obj({
        link: { ...LINK, description: 'The link: its id from links_list (such as "link-1") or its name.' },
        view: { type: 'string', description: 'A view key, or "default".', minLength: 1, maxLength: 80, default: 'default' },
        reset: { type: 'boolean', description: 'Remove the view\'s own look (or the link\'s default).', default: false },
        show: { type: 'boolean', description: 'false hides the link in that view.' },
        style: { type: 'string', enum: LINK_STYLES },
        color: { type: 'string', description: 'A color as #rrggbb, for style "color" or "pen".', pattern: '^#[0-9a-fA-F]{6}$' },
        pen: { type: 'number', minimum: 0.05, maximum: 2, description: 'One pen width in millimeters, for style "pen".' },
        seeThrough: { type: 'number', minimum: 0, maximum: 100, description: 'See-through in the 3D view, percent.' },
        weights: { type: 'string', enum: ['model', 'table'] },
        table: { type: 'object', description: 'Pen width in millimeters by kind: ' + LINK_KINDS.join(', ') + '.', properties: Object.fromEntries(LINK_KINDS.map((k) => [k, { type: 'number', minimum: 0.05, maximum: 2 }])), additionalProperties: false },
      }, ['link']),
      run: async (a) => {
        const ed = E(), w = W(), L = readLinks(w).find((x) => x.id === a.link || String(x.name).toLowerCase() === String(a.link).toLowerCase());
        if (!L) throw new ToolError('not_found', 'No link "' + a.link + '".', { next: ['Call links_list.'] });
        const view = a.view || 'default';
        if (view !== 'default' && !isLookViewKey(view)) throw new ToolError('invalid_argument', 'Not a view key: ' + view, { next: ['Use "default", "3d", "plan:<level GlobalId>", "section:<GlobalId>" or "elevation:north".'] });
        const edit = async (label, op) => { try { return await env.apply(label, op); } catch (e) { throw new ToolError(e?.key ? 'invalid_argument' : 'failed', String(e?.key || e?.message || e), { next: [] }); } };
        const fields = ['show', 'style', 'color', 'pen', 'seeThrough', 'weights', 'table'];
        const base = view === 'default' ? (L.look || null) : (readLinkLooks(w).get(view)?.[L.id] || lookFor(L, null));
        const given = Object.fromEntries(fields.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
        const look = a.reset ? null : cleanLook({ ...(base || {}), ...given });
        if (!a.reset && !Object.keys(given).length) throw new ToolError('invalid_argument', 'Give at least one of: ' + fields.join(', ') + ', or reset.', { next: [] });
        if (view === 'default') await edit('link look', changeLink(L.id, { look }));
        else await edit('link look', setLinkLook(view, L.id, look));
        void ed;
        return { link: L.id, view, look };
      },
    },
    {
      name: 'loads_check', group: 'read', untrusted: true, title: 'Electrical load of each room',
      description: 'Adds up the electrical devices standing in each room: count, connected watts, watts per square meter, and the split by circuit. Rooms come from the open model or from its loaded linked models (rooms_from), so a services model with the architecture linked needs no copied rooms. Connected load only: no diversity is applied. Devices in no room are counted apart.',
      inputSchema: obj({ rooms_from: ROOMS_FROM, limit: { type: 'integer', minimum: 1, maximum: 1000, description: 'Most rooms to return.', default: 200 } }),
      run: (a) => {
        const w = W(), src = roomsOrThrow(w, a.rooms_from);
        if (!src.rooms.length) throw new ToolError('not_found', 'There is no room to add loads up in: the open model has no room outline' + (loadedLinks().length ? ' and the loaded linked models give none.' : ' and no linked model is loaded.'), { next: ['Load the linked architecture in the Linked models section, or draw closed walls; then call loads_check again.', 'Call links_list to see what is loaded.'] });
        const r = loadsByRoom(w, src.rooms);
        return { rooms_from: src.from, links: src.links, total: { devices: r.total.devices, load_w: r1(r.total.watts), area_m2: r2(r.total.areaM2) }, not_in_a_room: { devices: r.outside.devices, load_w: r1(r.outside.watts) },
          rooms: r.rooms.slice(0, a.limit ?? 200).map((x) => ({ name: x.name, level: x.level || null, link: x.link || null, area_m2: r2(x.areaM2), devices: x.devices, load_w: r1(x.watts), w_per_m2: r2(x.wPerM2), by_circuit: x.byCircuit.map((c) => ({ circuit: c.circuit, devices: c.devices, load_w: r1(c.watts) })) })) };
      },
    },
  ];
}
