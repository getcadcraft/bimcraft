---
title: Ventilation need for each room
summary: How much fresh air each room needs by the rates you type, how much its air terminals supply, whether that is enough, and how fast the air moves in every duct, with the short rooms listed in Problems.
section: tasks
order: 50
keywords: return air, recirculation, transfer air, exhaust room, toilet, bathroom, kitchen, balance, space use, room use, rates list, give to rooms, ventilation, fresh air, outdoor air, outside air, air changes, air terminal, supply, exhaust, airflow, air speed, duct velocity, rooms, short, meets, schedule, problems, cfm, L/s
---

Open the {{ui:Calculations}} tab, choose {{ui:Ventilation}} and click {{ui:Check}}. For every room you see the fresh air it **needs**, what its air terminals **supply**, the **exhaust**, the **return**, the **balance**, the air changes reached, and **Meets the need** or **Short by** a number. Below it, every duct run shows its air speed against the limit you typed.

:::warning
The rates are **yours**: nothing is built in except one row, **All rooms**, that starts at the air changes the heating load uses. The schedule says whether a room meets *the need you set*. It does not say a room complies with any code or standard. Check the rates against the rules that apply to your project.
:::

## Set the rates

- **All rooms** is the row every room uses unless it has a row of its own. Add a row by typing a room use, or a room name, and clicking {{ui:Add row}}. A room's **use** is matched first; a room with no use is matched by the name the list shows for it (*Room 1*, *Room 2* and so on). Capital letters make no difference.
- A row works by **air changes an hour** (need = air changes × the room's volume), or **per person and per area** (need = people × air per person + area × air per area).
- People: the number typed in the room's **People** box; with none typed, the room's area divided by **Area per person**; with neither, the room has no people and the row says so.
- The volume of a room is its floor area times the height of its level (to the level above). A top level with no height typed has no volume, so an air changes rule gives it no need.

## A list of space uses of your own

No space uses and no rate values from any code or standard are built in. You make the list: each row is a use and the rates you type for it.

- {{ui:Give to rooms}} on a row opens the rooms with tick boxes. Filter them by level and by text in the name; the list shows the use each room has now. {{ui:OK}} gives the row's use to every ticked room, also those a filter hides, and one {{ui:Undo}} takes it back. Rows you added and had not yet checked are kept in the model first, as a step of their own.
- A room has **one** use, and the [load takedown](topic:load-takedown) reads the same one to pick its floor live load. Giving a use here can change that load.
- A room with no space of its own cannot hold a use; the list shows it greyed with the reason. Use the Room tool first.
- {{ui:Save list}} saves the rows as a CSV file with the units in the headings (L/s, or cfm in a feet-and-inches model; area per person in m²). The rule column holds the word `ach` (air changes) or `people`, and the row `all` is All rooms.
- {{ui:Read list}} reads such a file. Numbers may have a decimal point or a decimal comma. A row with the same use name replaces the row in the table, other rows are added, rows not in the file stay. You see how many change and how many are added before anything happens. A file with a bad line is refused with the line number and the reason, and nothing changes. Click {{ui:Check}} to keep the new table in the model.
- Beside **Area per person** the same figure is shown as people per 100 m².

A room whose use has no row is marked **no rate for this use**; its number is still worked out from All rooms. A row with every rate at zero is marked **No rate typed**, so that a need of nothing is not read as met. Both are listed under {{ui:Missing inputs}} too.

## What counts as supplied

An air terminal counts for the room whose outline holds its point, on its level, using its **airflow** (set it on the terminal). Supply and outside-air terminals add to *Supplied*; exhaust terminals are listed under *Exhaust* and do not count against the need. A return grille does not count as supply or exhaust: it is shown under *Return* (see below). A terminal inside no room is left out, and the panel says how many. A room with a need and no terminal is short by its whole need.

## Air from rooms with exhaust

Air from a toilet, bathroom or kitchen should not be carried back to other rooms. Each room shows its **Balance**: supply minus return minus exhaust.

- **Draws in** an amount: more leaves the room than is supplied, so it takes that much *transfer air* from the rooms beside it, under a door or through a grille.
- **Pushes out** an amount: more is supplied than leaves, so that much goes to the rooms beside it.
- **Even**: the difference is no larger than 5 L/s, or the {{ui:Balance tolerance (%)}} of the room's largest figure, whichever is larger. The tolerance starts at 5 %, is typed on this tab and is kept in the model with {{ui:Check}}.

A **room with exhaust** is one that has an exhaust terminal with airflow, or whose use or name says kitchen, bathroom or toilet (the same English words the Living checks use, such as *kitchen*, *bath*, *shower*, *WC* or *washroom*). Such a room of that kind with no exhaust terminal is noted **no exhaust terminal**. A room with exhaust gets a finding in the list and in Problems when:

- it holds a **return grille**: its air goes back to the air handler and on to other rooms. The finding names the grilles and their airflow;
- it **pushes out** air: its air leaves to the neighboring rooms. The finding shows supply, return, exhaust and the surplus.

A room with exhaust that draws air in is fine. Click a finding in the list to select and frame its terminals. Level and building totals show return and balance, and so does the CSV report.

Which rooms may recirculate their air differs by country and building type. Those rules are not checked. Designer is responsible for confirming values.

## Ducts

The list shows each run's flow and air speed, taken from the duct calculation (see [Check pipes and ducts](topic:pipes-and-ducts)), against the limit you typed for its kind of system: supply, return, exhaust or outside air. Over the limit is marked **Over**. With no limit typed, it says **No limit**.

## Problems

A short room, and each finding about a room with exhaust, is posted to the Problems panel as a warning from its own source, and you can accept it with a reason like other findings. Fixing the supply, or changing the rates, and clicking {{ui:Check}} again removes it.

## Side effects and units

{{ui:Check}} keeps the rates, the limits and the people counts in the model (one step of {{ui:Undo}}). Flows and speeds follow the model's units: L/s and m/s, or cfm and ft/min in a feet-and-inches model. {{ui:Save report}} downloads the schedule as a CSV file.

The Room air add-on is a different thing: it shows the air speed *inside* a room. See [Add-ons in your file](topic:add-ons-in-your-file).
