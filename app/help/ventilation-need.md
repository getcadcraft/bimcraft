---
title: Ventilation need for each room
summary: How much fresh air each room needs by the rates you type, how much its air terminals supply, whether that is enough, and how fast the air moves in every duct, with the short rooms listed in Problems.
section: tasks
order: 50
keywords: ventilation, fresh air, outdoor air, outside air, air changes, air terminal, supply, exhaust, airflow, air speed, duct velocity, rooms, short, meets, schedule, problems, cfm, L/s
---

Open the {{ui:Calculations}} tab, choose {{ui:Ventilation}} and click {{ui:Check}}. For every room you see the fresh air it **needs**, what its air terminals **supply**, the **exhaust**, the air changes reached, and **Meets the need** or **Short by** a number. Below it, every duct run shows its air speed against the limit you typed.

:::warning
The rates are **yours**: nothing is built in except one row, **All rooms**, that starts at the air changes the heating load uses. The schedule says whether a room meets *the need you set*. It does not say a room complies with any code or standard. Check the rates against the rules that apply to your project.
:::

## Set the rates

- **All rooms** is the row every room uses unless its name has a row of its own. Add a row by typing a room name exactly as it is in the model and clicking {{ui:Add row}}.
- A row works by **air changes an hour** (need = air changes × the room's volume), or **per person and per area** (need = people × air per person + area × air per area).
- People: the number typed in the room's **People** box; with none typed, the room's area divided by **Area per person**; with neither, the room has no people and the row says so.
- The volume of a room is its floor area times the height of its level (to the level above). A top level with no height typed has no volume, so an air changes rule gives it no need.

## What counts as supplied

An air terminal counts for the room whose outline holds its point, on its level, using its **airflow** (set it on the terminal). Supply and outside-air terminals add to *Supplied*; exhaust terminals are listed under *Exhaust* and do not count against the need. A return grille is not counted. A terminal inside no room is left out, and the panel says how many. A room with a need and no terminal is short by its whole need.

## Ducts

The list shows each run's flow and air speed, taken from the duct calculation (see [Check pipes and ducts](topic:pipes-and-ducts)), against the limit you typed for its kind of system: supply, return, exhaust or outside air. Over the limit is marked **Over**. With no limit typed, it says **No limit**.

## Problems

A short room is posted to the Problems panel as a warning from its own source, and you can accept it with a reason like other findings. Fixing the supply, or changing the rates, and clicking {{ui:Check}} again removes it.

## Side effects and units

{{ui:Check}} keeps the rates, the limits and the people counts in the model (one step of {{ui:Undo}}). Flows and speeds follow the model's units: L/s and m/s, or cfm and ft/min in a feet-and-inches model. {{ui:Save report}} downloads the schedule as a CSV file.

The Room air add-on is a different thing: it shows the air speed *inside* a room. See [Add-ons in your file](topic:add-ons-in-your-file).
