---
title: Play a flood, wind or an earthquake on the building
summary: Water rising through the rooms, wind pressure on each storey, or an earthquake shaking the storeys, played on a plan or an elevation with a time slider. Simple models with their assumptions listed; not a code check or a structural design.
section: tasks
order: 62
keywords: doors, windows, sill, surface runoff, flood map, Switzerland, hazard, flood, wind, earthquake, seismic, drift, sway, base shear, water level, climate, scenario, sea level, playback, storey, period
---

The {{ui:Hazard playback}} section of the left panel plays a hazard on the open IFC model. The playback changes nothing in the model; the map screen below keeps its result with the project.

:::warning
These are **simple models to see what a hazard does to this layout**, not a flood study, a wind-code check or a structural design. Each result lists its assumptions.
:::

## Flood

Set the highest water level above the lowest floor and the minutes to rise, hold and fall. Water enters a room through an opening whose sill it has passed, and rooms joined to wet rooms by openings below the water stand at the same level (quasi-static). The table gives when each room first gets wet and how deep; the plan plays it. Type the most water a room may take and rooms over it are warnings. **Climate futures:** load your own scenario file (JSON or CSV with a year, a sea level rise and a flood factor) and choose a year. Or switch on the Climate futures add-on and pick a scenario and a year: the flood runs twice, present beside future (see "Climate futures: 2050 and 2080 flood, heat and wildfire"). The kinds Wildfire exposure and Heat: future weather file live in the same list.

## Openings near the ground, by the map

With {{ui:Flood}} chosen, the section {{ui:Openings near the ground, by the map}} checks each door and window near the ground against the Swiss federal maps (Switzerland and Liechtenstein only). It needs the add-on {{ui:Flood maps (Switzerland)}}: it is off until you add it, and nothing is sent until you press {{ui:Run}}. Run asks wms.geo.admin.ch once per place (2 m apart or more) and api3.geo.admin.ch once to check the country; only the positions are sent. No key is needed.

1. In {{ui:Hazard playback}}, choose {{ui:Flood}} and go down to the section.
2. Press {{ui:Add Flood maps (Switzerland)}} if the add-on is off.
3. Set {{ui:Flag from this map class on}} and {{ui:And the sill lower than, above ground (m)}}. Changing either one later judges the list again without asking the maps.
4. Press {{ui:Run}}.

The model needs a place: the site's latitude and longitude, or a Swiss map system (LV95 or LV03). Doors and windows of any open IFC file are read, not only ones drawn in BimCraft. Openings more than 3 m above the lowest ground are counted and not judged.

**The maps, in the publisher's words.** They say whether a place is inside an area; they give no depth and no level.

| Map | What it shows |
|---|---|
| Surface runoff hazard map (overland flow) | Areas that may be affected by water running over the land in rare to very rare events (return period estimated above 100 years), modeled without checks in the field. It leaves out overflowing watercourses and culverts. |
| Flood area Aquaprotect, 50-, 100-, 250- and 500-year event | A rough overview of areas open to flooding by rivers and lakes for that return period. It leaves out existing flood protection. |

**Ground.** The sill is measured against the model's terrain. With no terrain, the storey's level is used and the row says so; below the ground floor there is then no ground, and an opening inside a flagged map reads {{ui:Not known}}.

**The rule.** An opening is marked {{ui:Look closer}} when the place is in a map of the chosen class or a more frequent one and the sill is lower than the height you set (0.5 m to start). The classes rise from surface runoff, to the 500-, 250-, 100- and 50-year flood areas. Otherwise it is {{ui:Clear}}, or {{ui:Not known}} with no map answer or no ground.

Sort and filter the list, click a row to pick the opening in the plan and in 3D, and save it as {{ui:CSV}}. The result is kept with the project with its date and rule, shown again when you open the file, and marked out of date when an opening or the ground has changed. A connected assistant can run the same check (flood_openings_screen).

:::warning
This is a screen, not a flood study. A place outside every area can still flood. Ask the canton for its own hazard map, and an engineer for a study.
:::

## Wind

The pressure follows ½ρV² with the speed rising up the height; the force on a storey is that pressure times a gust factor, the two pressure coefficients, the width and the storey height. You get shear, overturning moment and the sway.

## Earthquake

A shear building: a mass per floor (footprint × kilograms per square meter, which you set), the same stiffness in every storey fitted to the first period you give (a tenth of a second a storey if you leave it blank, and it says so), damping, and a made ground motion (a pulse or filtered noise) at the peak acceleration you choose. The result is each storey's drift, the floor accelerations and the base shear; the elevation plays the sway, drawn larger than it is. Type a drift ratio you allow and storeys over it are warnings. It is elastic: nothing yields or cracks.

## Floor stiffness from the Analysis frame

For an earthquake or for wind sway, choose **The Analysis frame** as the source of the stiffness instead of typing a period. Each floor is pushed sideways in turn, the frame (beams, columns, bracing, slabs) is solved, and the floors' stiffness with everything working together drives the run. The weight is the members' own plus the floor load per square meter you set on each floor's plan box. The real first period is shown. It is elastic: nothing yields, and torsion is not modeled. For wind, the storey forces are still the assumed ones above (a power-law profile, your gust factor and the fixed pressure coefficients, not a wind code); only the sway comes from the frame, by solving the frame's full stiffness matrix against those forces. The model needs an IFC with a frame the Analysis tab can read.

## Units

Water depths, floor-by-floor sway and drift, distances and areas are shown in the {{ui:Units}} you chose. Forces (kN), times and accelerations keep their own units, and a value you type in a box labeled in meters stays in meters. The same goes for the evacuation, daylight, heating and cooling and furnish results: lengths, areas and volumes follow your choice; pressure, flow, temperature, energy and power are never converted.
