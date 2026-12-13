---
title: Sun shadows on plans and the sun path
summary: Show where the building's shadow falls on the ground on a plan, for any date and time of day at the project's place.
section: tasks
order: 33
keywords: sun, shadow, shadows, shadow plan, site plan, sun study, sun path, date, time, sunrise, sunset, planning, neighbors, daylight, ground shadow
---

Turn on **Sun shadows** on a plan's view bar to see the shadow the building throws on the ground at a date and time you choose. The model and the file are not changed.

## Switch it on

1. Set the project's place first: latitude and longitude in the site settings (the same place the render and the sunshade use). With no place, the view bar says so and draws nothing.
2. Tick **Sun shadows**. Pick the **Date**, drag the **Time of day** slider and set the **Tone** (gray, per cent).
3. The line beside it gives the sun's height and compass direction. Past sunset or before sunrise the shadow goes and the line gives the sunrise and sunset times of that day.

The shadow lies on the flat ground at level 0. It is not drawn inside the building. True north comes from the project, so a turned building casts its shadow the right way.

## What is and is not in it

- Walls of every level are in the shadow, from their base to their top.
- Not yet: slabs, roofs and columns as their own shadow, shadows on a lower flat roof, terrain and plants (the ground is taken as flat).
- Not built: shadows on elevations and sections, a video, shadow studies saved as pictures, and the sun path in the 3D view.
- The switch and tone of each plan, and the one date and time, are kept in the file (one undo step each). The shadow is in the plan's PDF, and in a DXF or DWG of the plan it is a solid gray hatch on its own layer, A-SUNS, one hatch per piece (the building is not cut out of it there; the walls are drawn over it).
- Sheets show the current plan's setting for every plan placed on them.

See also [how long the sun reaches each room and the site](topic:daylight-factor), [the real-time look](topic:live-view) and [Views and sheets](topic:views-and-sheets).
