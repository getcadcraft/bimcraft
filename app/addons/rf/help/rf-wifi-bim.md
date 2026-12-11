---
title: Wi-Fi coverage in BimCraft (0.14, in the lab)
summary: Drop access points on a level of your BimCraft model and see which rooms get a usable signal, with the walls and openings of the model doing the work. A planning aid, not a site survey.
section: start
order: 4
keywords: Wi-Fi, wifi, access point, coverage, signal, dBm, wall loss, BimCraft, 2.4 GHz, 5 GHz, 6 GHz, channel, rooms, heat map
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, open a model, then open the **RF and high-speed** tab. In BimCraft the tab shows the Wi-Fi coverage of one level.
2. Pick the **Level** and the **Band** (2.4, 5 or 6 GHz). Press **Place by click on the map** and click the plan where an access point goes, or press **Add an access point** and type its position. Each one has a band, channel, power (dBm), antenna gain (dBi) and height.
3. Press **Calculate the map**. The plan is coloured by the strongest signal in each cell (the cell size is yours, 0.25 m to start); a bar shows progress and **Cancel** stops it.
4. Read the **Rooms** table: weakest and average signal, the access point that serves most of the room, and the share of the room at a usable level.
5. Change the three limits (good, usable, no signal) and the colours follow. Tick **Colour by the serving access point** for the second map.

## What does the work

- **Walls**: each wall of the level is a line along its centre; a curved wall is cut into short chords. A door or window in a wall is a piece of that wall with its own loss, so a ray through a door loses the door's, not the wall's.
- **Losses**: a table of nine classes (light partition, brick, concrete, glass wall, metal-faced wall, wood door, metal door, plain window, coated window) at 2.4, 5 and 6 GHz. They are **starting values, not measurements**: change any of them. A wall type takes its class from its core layer; change it per type under **Wall types and their class**.
- **Method**: rays from each access point to each cell, direct and once reflected, with free-space spreading and the loss of every wall crossed. The map keeps the strongest access point in each cell. It is flat (one level) and one band at a time.
- **Shared channel**: two access points on the same channel that hear each other above the "no signal" limit are named in a note under the map.

## Kept with the model

The access points, losses, wall-type classes, limits, cell size and band are written into the model file (a property set on the project, CadCraft_Wifi), so saving the model keeps them. The map itself is calculated again from them when the panel opens.

## What it leaves out

Floors and ceilings, furniture, people, diffraction round corners, other levels, interference from neighbours, and the real antenna pattern. No site survey was compared with it. The map is drawn in the panel; it is not yet drawn under the walls of the plan view, on a sheet, or in the report.
