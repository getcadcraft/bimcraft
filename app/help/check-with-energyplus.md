---
title: Check heating and cooling with EnergyPlus
summary: Write the model as an EnergyPlus file, or run EnergyPlus version 26.2.0 on it in the browser, and compare its design loads with the quick heating and cooling aid. A second opinion for early design, not a compliance calculation.
section: tasks
order: 38
keywords: energyplus, energy simulation, design day, heating load, cooling load, weather file, epw, idf, thermal mass, annual energy, simulate, air handling unit, sections, free cooling, heat recovery
---

## What you'll do

The **Check with EnergyPlus** pane writes the open model as an EnergyPlus input file (an IDF): one zone per room, the walls, floors, roofs and windows with their U-values, the air changes and ideal heating and cooling. You can always **save that file** and run it in your own EnergyPlus.

If you also set up the engine, the pane can simulate on the spot, and lists EnergyPlus's design heating and cooling next to the quick aid's, room by room.

This is a design aid. Energy codes, certification and permits need an approved tool and the climate data it requires, and the result needs review by the person who answers for it.

## Set up the engine

BimCraft does not carry EnergyPlus. It is a large WebAssembly build (about 6 MB compressed, plus a 4.6 MB data file), so you host it yourself and type its address in the pane. The page loads it only when you press a simulate button, never at start-up. The address must be https, a path on this site, or localhost.

## Design days or a year

- **Simulate design days** needs no weather file. It runs a cold winter day with no sun and a hot clear summer day at the temperatures in the heating and cooling inputs of the Daylight tab, and reports each room's load in watts.
- **Simulate a year** needs a weather file in EPW format that you pick. It adds people, lights and equipment from the same inputs (always on, since no schedule is invented) and reports the heating and cooling energy of each room in kWh. Weather files carry their own licenses, so use one you may use.

## Thermal mass

Tick **Give walls with known layers thermal mass** and walls, roofs and floors whose material layers are known are written layer by layer, with density and specific heat taken from a short table of typical values by material name. The layers are taken outside first, in the order the file lists them. Elements without layers stay at their U-value with no mass.

## Air handling units

With **Write the units of the model** ticked (it is, when a unit serves a room), an air handler is written as a unit of its own, and the rooms it serves no longer get ideal heating and cooling.

- **Which rooms.** The rooms holding a supply diffuser or grille that the unit reaches along the drawn supply ducts. A room reached by two units goes to the one with more of its terminal airflow. A unit that reaches no room is listed as a note and left out. Rooms with no unit keep ideal loads.
- **What is written.** The sections typed on the unit (see [MEP equipment with ports](topic:mep-equipment#sections-of-an-air-handler)): the supply fan and, if there, a return fan; the cooling coil, then the heating coil; the outdoor air with its free cooling and heat recovery; one constant volume terminal for each room, sized by the room's share of the terminal airflow. A section set to none is not in the file.
- **What is assumed.** A unit with nothing typed has a supply fan (500 Pa at 0.6), a hot water heating coil, a chilled water cooling coil and fixed minimum outdoor air. With no outdoor air typed, the minimum is 20 % of the supply airflow. With no scheduled airflow, the run sizes it. Coil sizes are always chosen by the run. Direct expansion coils have a COP of 3 that does not change with temperature; a gas coil burns at 0.8.
- **Constant volume only.** The fan runs all the time at one airflow.
- **Water coils** take heat and cold from one hot water loop and one chilled water loop that buy them (district heating and cooling): no boiler or chiller is modelled.
- **Which room runs the unit.** The room of the unit's linked [room sensor](topic:mep-equipment#room-sensor), when the unit serves that room. Without one, the served room with the largest design cooling load. That room's thermostat sets the supply air temperature; the other rooms of the unit have no control over it, so they can be too warm or too cold. The table names the room and says why it was taken.
- **What the hours mean.** After a year's run, each room of a unit has its own line: the hours it was above its cooling setpoint and below its heating setpoint while the unit ran (the units run all year). Every room keeps its own thermostat for this count. Design days give no hours.

The **Units** table under the comparison lists each unit's sections, rooms, the room it is run from and airflow. After a year's run it adds fan electricity, coil energy, the outdoor air fraction and the hours free cooling was open; after design days, the coil sizes.

## Return through the ceiling space

A unit's **Return**, under Sections in {{ui:Properties}}, is **Ducted** unless you choose **Through the ceiling space**. With the second, the air of its rooms goes back to the unit through the space above their suspended ceilings, and the heat in that space reaches the coil. It needs **Write the units of the model**.

**What is split.** Each room of the unit that has a suspended ceiling (the ones the Ceiling tool makes, or an IfcCovering of type CEILING) is cut at the underside of the ceiling. Below is the room; above is its ceiling space, with the upper parts of the walls, the slab or roof above and the ceiling between the two. The rooms of one unit on one level share one ceiling space, so the walls between them up there drop out. Windows stay with the room; a window that crosses the ceiling is moved under it and noted.

**What keeps a ducted return.** A room with no ceiling element, with a ceiling over less than 90 % of its floor, with less than 100 mm of space above the ceiling, or with an outline that makes more than one loop at the ceiling. Each is listed under the Units table with its reason.

**What is counted where.** The ceiling takes its own material layers when all of them are known (the first listed taken as the top), else a light ceiling tile. The ceiling space has no thermostat and no equipment, and takes the room's air changes where it faces outdoors. **Share of lighting heat that goes to the ceiling space** (0 to 0.5, with the heating and cooling inputs of the Daylight tab; 0 unless you type it) leaves those rooms with the return air. It counts when the run has lights in it, which is a year's run: the two design days have no lights.

**What you read back.** After a run, the Units table gains two columns for such a unit: how much warmer the return air is at the unit than in its rooms (mean and peak), and the temperature of the ceiling space (mean and peak). Design days are read from the cooling design day, a year from the whole year.

**Limits.** One ceiling height per room. Heat from ducts, pipes or equipment in the ceiling space is not counted, and no air leaks between the ceiling space and the rooms except through the return.

## Reading the comparison

The two methods answer slightly different questions. The quick aid keeps every element; the EnergyPlus file averages each room's U-values by kind of surface. A difference over 15 % in a room's design heating is listed as a note in the ⚠ panel, with both figures. Cooling differs more by design: the quick aid works out a peak from the sun on one date, and EnergyPlus sizes on its own design day.
