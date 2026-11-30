---
title: Access hatches in ceilings and floors
summary: Put a hatch (attic access, a trap door) in a ceiling or a floor: it cuts the ceiling, is drawn as a panel and goes with its ceiling.
section: tasks
order: 20
keywords: hatch, attic access, access hatch, trap door, trapdoor, loft hatch, pull-down ladder, ladder, attic, ceiling opening, floor opening, door in a floor
---

## What you'll do

Make a way through a ceiling into the attic (or through a floor to the level below) and have the model say so: a cut in the ceiling, and a panel in it.

## Put one in

1. Go to the level whose ceiling it goes in (a ceiling plan shows it best: see [Views, view ranges and your own sheets](topic:views-and-sheets)). The ceiling must exist: see [Rooms, floors, ceilings and roofs](topic:floors-and-roofs).
2. Turn on {{ui:Draw}} and choose **Hatch** (beside the Door and Window tools).
3. In **Cut in** choose **Ceiling** or **Floor**. **W** and **L** are the size: **22 × 30 in** to start with. That is our starting size, **not from a standard**: type any size from 6 in to 10 ft each way. Tick **Pull-down ladder** if there is one.
4. Point where it goes. The outline shows the hatch; it is green while it lies wholly on a ceiling (or floor) and shows nothing where there is none to cut. Click.

It will not go where it would run over the edge of the ceiling or an opening in it, or over another hatch. It says so in plain words and nothing is made.

## What you get

- **A cut.** The ceiling (or floor) has a hole the size of the hatch, taken out of its net area in the schedules. It is an ordinary vertical opening that belongs to the hatch: the shaft tools do not list it.
- **A panel.** An IfcDoor with PredefinedType **TRAPDOOR** lying flat in the cut, 25 mm thick. (In an IFC2X3 file a door has no PredefinedType: the panel carries ObjectType TRAPDOOR instead, and Properties says which.) With a ladder, two rails are drawn folded above the panel.
- The panel and the cut are one thing: pick the panel in the plan, change its **W**, **L** or ladder in **Properties**, and the cut follows. {{key:Delete}} takes both away and the ceiling's area is whole again.
- **It goes with its ceiling.** Lower or raise the ceiling and the panel moves with it. Delete the ceiling (or the floor) and the hatch goes too, in the same undo step.

## Good to know

- One Undo takes the whole hatch away.
- The hatch is not a door in a wall: Door and Window schedules for walls do not list it.
