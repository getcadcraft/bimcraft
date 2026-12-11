---
title: Use the rooms and walls of a linked model
summary: In a services model whose architecture is a linked model, put sockets, switches and panels on the linked walls, and run the lighting check and the load per room on the linked rooms, without copying any wall or room into your own file.
section: tasks
order: 35
keywords: linked model, link, services model, MEP, electrical, architecture, host, linked wall, wall-mounted, socket, switch, panel, lighting check, illuminance, loads, load per room, rooms, spaces, IfcSpace, coordination
---

## What you'll do

Work the usual way for building services: your own model holds the services, and the architect's model is linked beside it. The walls and rooms you need are in the link. BimCraft reads them there, so you do not copy rooms or walls into your file just to place a socket or run a check.

The link must be loaded: its row in {{ui:Linked models}} says **Shown**. See [Link other models for coordination](topic:linked-models).

## Put devices on linked walls

1. On a level, open {{ui:Build}} and choose {{ui:Electrical}}.
2. Choose an outlet, a switch or a panel and click near a wall of the linked model. The device goes on the face of the nearest wall, facing into the room, exactly as on a wall of your own.
3. With a link loaded, the tool shows a choice of walls: **this model and linked models** (a wall of your own wins when both are as near), **this model only**, or one linked model by name.

The device is in your model. It remembers the link and the wall it sits on. When the linked file is saved again and reloads, or you place the link somewhere else, the devices on its walls move with their walls. Placing the link and moving its devices is one step: {{key:Mod+Z}} takes both back.

If the wall is deleted from the linked model, its devices stay where they were.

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

## Which rooms and walls are read

- **Rooms.** The link's spaces (IfcSpace), each by the outline of its floor. If the link has no spaces, the rooms its walls close, when BimCraft drew those walls.
- **Walls.** Walls BimCraft drew are read exactly. Any other wall is read from its shape: its long direction, its thickness and its height. That covers straight walls from other programs. A curved wall from another program is read as a straight run between its ends, and a wall that is not at your level's plan height is left out.
- **Levels.** A linked room counts for the level of your model it stands on, by height, so your levels need the same heights as the architect's.

Everything is placed where the link is placed, so set the link's placement first.

## Let your assistant do it

The assistant's tools follow the same rules. `links_list` shows what is loaded, `link_walls_list` and `link_rooms_list` show the walls and rooms it can use, `devices_add` takes `walls_from`, and `lighting_check` and `loads_check` take `rooms_from`. When there is no room anywhere, the answer says to load the linked architecture.

:::note
A linked model is never changed, and nothing of it is saved into your model. Your file keeps the device, the GlobalId of the wall it sits on and the link's id (the property set CadCraft_Electrical: Wall and HostLink).
:::

:::warning
The lighting check on linked rooms is the same direct-light check as on your own rooms: no reflected light and no shadows, so walls and furniture of the linked model do not block light.
:::

:::tip
Put the architect's model under your own work as a quiet background: {{ui:Look…}} › **Pale** on the link, per view. See [Linked models](topic:linked-models).
:::
