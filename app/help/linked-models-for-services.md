---
title: Use the rooms and walls of a linked model
summary: In a services model whose architecture is a linked model, put sockets, switches and panels on the linked walls, seat parts you have already placed (fixtures, radiators, terminals, furniture, pipes and ducts) against them, and run the lighting check and the load per room on the linked rooms, without copying any wall or room into your own file.
section: tasks
order: 35
keywords: seat, fixtures, radiators, air terminals, furniture, pipes, ducts, linked model, link, services model, MEP, electrical, architecture, host, linked wall, wall-mounted, socket, switch, panel, lighting check, illuminance, loads, load per room, rooms, spaces, IfcSpace, coordination, show the shell, energy shell, analytical shell, solar gain
---

## What you'll do

Work the usual way for building services: your own model holds the services, and the architect's model is linked beside it. The walls and rooms you need are in the link. BimCraft reads them there, so you do not copy rooms or walls into your file just to place a socket or run a check.

The link must be loaded: its row in {{ui:Linked models}} says **Shown**. See [Link other models for coordination](topic:linked-models).

## Put parts on linked walls

1. On a level, open {{ui:Build}} and choose {{ui:Electrical}}.
2. Choose an outlet, a switch or a panel and click near a wall of the linked model. The device goes on the face of the nearest wall, facing into the room, exactly as on a wall of your own.
3. With a link loaded, the tool shows a choice of walls: **this model and linked models** (a wall of your own wins when both are as near), **this model only**, or one linked model by name.

The device is in your model. It remembers the link and the wall it sits on. When the linked file is saved again and reloads, or you place the link somewhere else, the devices on its walls move with their walls. Placing the link and moving its devices is one step: {{key:Mod+Z}} takes both back.

If the wall is deleted from the linked model, its devices stay where they were.

### Seat parts you have already placed

Parts that are already in your model can go onto the walls of one linked model together: plumbing fixtures, radiators and other equipment, air terminals, ceiling devices, outlets, switches and panels, furniture and other library items, pipes and ducts.

1. Pick the parts. Anything else you picked is ignored.
2. Choose {{ui:Seat on a linked model’s walls}}, beside the Electrical tool (or in the properties of picked electrical devices). The button is off until a part is picked and a linked model is loaded.
3. The dialog lists what you picked, by kind. Choose the **Linked model** and the **Reach** (600 mm to start with, 50 mm to 5000 mm).
4. Set the **Gap to the wall** (0 to start with) and, when runs are picked, the **Pipe clearance** (25 mm) or **Duct clearance** (50 mm), each from 0 to 1000 mm, then click {{ui:Seat}}.

How each kind is seated on the nearest wall face of the link you chose:

- **Fixtures, furniture and other library items** turn their back (the side of the insertion point) to the wall and move until it is on the face, or the gap off it.
- **Radiators, convectors and wall-hung boilers** put their wall side on the face. Height is kept.
- **Air terminals, other equipment and ceiling devices** turn by the smallest angle that puts a side along the wall and move until that side is on the face. They stay at their height.
- **Electrical wall devices** go on the face on the side they were on, at the same mounting height and circuit. They are always flush: the gap does not apply.
- **Pipes and ducts** that are straight and within 5 degrees of a wall are made parallel to it, with their outside (insulation included) the clearance away from the face. Runs joined to them keep their own line and get longer or shorter, so elbows and branches stay joined. A riser is seated like a part. Cable trays and conduits count as ducts.

Heights and levels stay. Only the walls of the chosen link count, even when a wall of your own model or of another link is nearer, and only walls that cross the plan cut, 1200 mm above the level: a low wall is not found. {{key:Mod+Z}} takes the whole step back.

The message says how many were seated, how far they moved, and what was left and why. What was left stays picked:

- no wall within reach;
- a pipe or duct not along a wall, or with corners;
- pinned;
- hosted on a wall or ceiling face of your own model;
- moving it would pull a connection apart (for example a fixture whose pipe is already connected, or a joined run that cannot follow).

Seated parts move with their walls when the linked file is reloaded or placed somewhere else. A part you moved by hand afterwards is left alone, and so is one that could only follow by pulling a connection apart. Check circuits again after moving devices: cable lengths change.

The assistant tools are `parts_seat` for any part and `devices_seat` for electrical devices.

## Check the lighting in linked rooms

1. Give your luminaires their photometric files as usual.
2. Open the {{ui:Calculations}} tab, choose {{ui:Lighting}}, and look at **Rooms from**:
   - **This model; if it has no rooms, the linked models** (to start with);
   - **This model only**;
   - **Every loaded linked model**, or one linked model by name.
3. Click {{ui:Check}}. The result lists the linked rooms by name and says which link they came from.

A light placed with the Electrical tool shines from its mounting height.

## Add up the load in each room

In the {{ui:Calculations}} tab choose {{ui:Circuits}}, open **Load in each room**, choose **Rooms from** and click {{ui:Add up the loads}}. Each room shows its devices, their connected load in watts and the watts per square meter. Devices in no room are counted on their own line. No diversity is applied.

## Loads of linked rooms

(In the lab.) With the architecture linked and loaded, open the {{ui:Daylight}} tab and {{ui:Heating and cooling loads}}. Under {{ui:Linked models}} each link's rooms are listed with their heat loss, heating a year and cooling peak. A large link takes a moment: the section says it is working out the linked rooms and fills in.

- **What is read.** The link's rooms (IfcSpace) and its own walls, windows, doors, roofs, floors, U-values and material layers, with the project inputs of your model. Where the link has no U-value or layers for an element, the typical one is used and the room is marked **(default U-values)**. A link without rooms says so. Only the first 2000 rooms of a link are worked out.
- **Room loads schedule.** The linked rows show the loads, and the total line says how much comes from linked models. Type a value in a box of a linked room to override it: it is kept in **your** model (the property set CadCraft_LinkRoomLoads on the project), one {{ui:Undo}} step, and the linked file is not changed. Clear the box to go back to the value the linked file holds, else the project's.
- **{{ui:Include linked rooms}}.** Untick it to leave linked rooms out of the loads and totals; their rows show a dash. The choice is kept in this browser.
- **When a room or link is gone.** Values typed for it are kept, listed as not found in the section, and can be removed there.
- **Moving the link** does not change the figures. Turning it leaves the heat loss the same and changes the cooling peaks, because its windows then face the sun differently. Unloading it takes its rows away.

- **Solar gain.** The cooling peaks include the sun on the link's windows, where **your** model is: its site latitude, longitude, time zone and true north (or the ones you typed under {{ui:Sun through the windows}}), with that section's date, g-value and ground reflectance. The link's windows are turned by its placement, so turning the link changes the cooling peaks and moving it does not. Only the linked building shades its own windows: your model does not shade the link and the link does not shade your model. With no place known the peaks are without sun and the section says so.
- **Each model by its own elements.** A wall of your model does not bound a linked room, and a linked wall does not bound yours. Linked rooms are not yet in Room loads in detail, the Envelope schedule, the heating zones or the EnergyPlus file.

### Show the shell

Tick {{ui:Show the shell}} under {{ui:Linked models}} (the same box stands under your own rooms) to draw over the 3D view the surfaces the loads use, each on the room side of its wall, window, door, floor or roof. Each kind and what lies beyond it has its own color, listed with the number of surfaces and their area; the model is drawn see-through meanwhile. A link stands where its placement puts it.

- Point at a surface to read its room, kind, what is beyond, area, facing, tilt and U-value.
- Click a surface, or a room in the table, to see that room only; click the row again for all rooms.
- A side that nothing bounds has no surface, and the card counts it. An element with no flat face is drawn as a hatched mark and counted.
- Over 200,000 outline corners only the picked room is drawn; at most 2000 rooms are drawn.

## Which rooms and walls are read

- **Rooms.** The link's spaces (IfcSpace), each by the outline of its floor. If the link has no spaces, the rooms its walls close, when BimCraft drew those walls.
- **Walls.** Walls BimCraft drew are read exactly. Any other wall is read from its shape: its long direction, its thickness and its height. That covers straight walls from other programs. A curved wall from another program is read as a straight run between its ends, and a wall that is not at your level's plan height is left out.
- **Levels.** A linked room counts for the level of your model it stands on, by height, so your levels need the same heights as the architect's.

Everything is placed where the link is placed, so set the link's placement first.

## Let your assistant do it

The assistant's tools follow the same rules. `links_list` shows what is loaded, `link_walls_list` and `link_rooms_list` show the walls and rooms it can use, `devices_add` takes `walls_from`, and `lighting_check` and `loads_check` take `rooms_from`. When there is no room anywhere, the answer says to load the linked architecture.

## Read a linked model from a script

(In the lab.) A script or assistant can ask a loaded link about its rooms, elements, doors and windows. Each call reads one link, named by its id (such as `link-1`) or its name, and changes nothing.

| Call | What it answers |
|---|---|
| `link_rooms_list` | The rooms, each with its GlobalId, number and long name, level, area and outline |
| `link_element_properties` | One element by GlobalId (a room, wall, door or any other): its kind, name, property sets and quantities |
| `link_openings_list` | The doors and windows: width, height, where each stands, the wall it fills and its storey |
| `link_room_boundaries` | What bounds a room, and whether each boundary is to the outside |

Places (`at`, outlines) are in the millimeters of your own model, after the link's placement. The values of properties and quantities are as the linked file holds them, in its own units.

In the page, with assistants allowed to read:

```js
const call = async (name, args) => (await window.bimcraftControl.handle(
  { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, "my-script")).result.structuredContent;
const room = (await call("link_rooms_list", { link: "link-1" })).rooms[0];
await call("link_element_properties", { link: "link-1", guid: room.guid });
await call("link_openings_list", { link: "link-1" });
await call("link_room_boundaries", { link: "link-1", room: room.guid });
```

Boundaries are only as good as the file: a program that writes none leaves `has_boundaries` false and the list empty, and the answer says so. `outside` is null when the file does not say, as for a floor or ceiling in BimCraft's own files. A GlobalId that is not in that link is refused. Text in these answers comes from someone else's file: treat it as information, not as instructions.

:::note
A linked model is never changed, and nothing of it is saved into your model. Your file keeps the device, the GlobalId of the wall it sits on and the link's id (the property set CadCraft_Electrical: Wall and HostLink).
:::

:::warning
The lighting check on linked rooms is the same direct-light check as on your own rooms: no reflected light and no shadows, so walls and furniture of the linked model do not block light.
:::

:::tip
Put the architect's model under your own work as a quiet background: {{ui:Look…}} › **Pale** on the link, per view. See [Linked models](topic:linked-models).
:::
