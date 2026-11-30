---
title: Dome generator: the dome in your model or drawing
summary: Place the dome in a BimCraft model as elements with properties and quantities, select and edit its floors, raised areas, ramps and steps as BimCraft's own objects, adopt doors you drew, start from the New building wizard, pick the shell from outside. The IFC file comes from the panel.
section: tasks
order: 2
keywords: join domes, joining, drag, move a dome, place as a new dome, open the selected dome, seam, ring in the middle, dome, select, selectable, edit, grips, floor by outline, raised area, ramp, curved ramp, steps, adopt, wizard, new building, building method, replace my edits, place, pointing, skin, membrane, select the shell, door, window, IFC, elements, roof, footing, slab, wall, covering, revolved solid, plan, section, layers, DOME, undo
---

## In BimCraft

Press **Place in the model**. The dome is written on the model's first level as elements: the ring beam, the floor slab, the stem wall, the shell, the foam and the form membrane. Each is a true solid of revolution with a `CadCraft_Dome` property set and base quantities, so it schedules and saves in the IFC file like anything else. The dome's floor stands at the level's height.

- It is one step: **Undo** takes the whole dome back.
- Placing again replaces the dome **of the same name**. Give a second dome another name. A front wall or stem wall of the dome that you put doors or windows in is kept, with them, when it comes out exactly the same; if it changed, it is replaced and they go with it, and the line after placing says so.
- **Position** moves the dome's centre from the level's origin.
- **Remove the dome** takes the elements of that name out.
- The openings are real gaps in the shell, the foam and the membrane. See **Pointing at the dome, and doors** below for putting a door in one.
- Every piece kind the generator makes is written: solids of revolution, extruded floors, closed meshes (oval, long and joined domes) and reinforcing bars. The bars are written when you switch on **Draw the bars** under **Bars and schedule** (every shape): one reinforcing bar element for each mark of the bar schedule, so Place in the model puts them in and **Remove the dome** takes them out. An element that asks for a floor at some height goes on a level that height above the dome's floor; BimCraft's own level list is searched first and the level is added only when none is there. **Remove the dome** takes the elements out and leaves the levels, since you may have drawn on them.

## Joining separate domes

To join domes, make each one on its own and then stand them into each other in the model. Each keeps its own design (its own size, shape, wall, openings and floors), and stays its own object.

1. Design the first dome and press **Place as a new dome**. A dome is given a name no other dome in the model has, and is put clear of the others when your **Position** would stand it on one.
2. Change the boxes for the next building and press **Place as a new dome** again. Do this for each building. A ring or a partial ring can be any of them, including the one in the middle.
3. Show the **Plan** with the **Select** tool. **Click** a dome: all of it is selected as one object. Click one of its parts again (the stem wall, say) to select that part alone. **Press and drag** it into another. While you drag, its outline follows with the distance, and says **Joins ...**, **Stands apart**, or why it cannot go there. Press **Esc** to drop the drag.
4. Let go. Where two domes meet, **each is trimmed by the other**: the stem wall, shell, foam and membrane of each end on the other's matching layers, so the plan is open between them, nothing of one is left inside the other, and no concrete is counted twice. The ring beam footings and the floor slabs are divided along the seam, and an upper floor is cut back to it. The model's quantities of both fall by what was cut. The status line says how much.
5. **Drag them apart** and each is whole again, exactly as its own design makes it. **Undo** takes a move back in one step. The domes and their joins are kept in the file, so a saved model can be reopened and the domes dragged again (keep the Dome generator add-on switched on).

To change a dome, click it in the plan and press **Open the selected dome**: its own design comes back into the boxes. Change it and press **Place in the model** (the same name): that dome is written again and trimmed by the domes it meets. **Remove the dome** makes its neighbors whole again.

**Joined domes are not analyzed as one structure.** Every force figure, bar quantity and spraying figure is that of each dome standing alone. The arch over the opening between two domes, the thrust of one on the other and the edge of a cut upper floor are for your engineer.

**Place in the model** judges the position too: a dome of a new name whose **Position** stands it into another is joined to it there, or refused when it cannot be trimmed. A position that cannot be trimmed correctly is refused, with the reason, and nothing changes:

- One dome wholly inside another, or two that only just touch (they must reach into each other by the thicker wall plus 100 mm; that figure is ours, not from a standard).
- Domes on floors of different heights.
- A door or window that the seam would cut, or would pass too close to (about a meter: four times the wall's layers plus 200 mm). An opening **wholly** inside the neighbor is left out while they are joined, with its door, and comes back when they part.
- A seam that reaches a **covered porch** of a partial ring, or a partial ring with flat or open ends (saved designs only).
- A part that is not trimmed and would stand inside the neighbor: an entry, a hood, a raised floor, a ramp, drawn reinforcing bars, a penetration sleeve. Switch off **Draw the bars** to join a dome.
- A dome with **Stem wall as BimCraft walls** on, and a design that uses the older **Joined domes** boxes.

**The stem wall is a wall of its own kind.** With the tick on, its pieces carry the kind **Dome stem wall** (Properties, CadCraft_Dome, WallKind). In the plan, one click on a piece picks the **whole stem wall**, a second click picks that one piece; the rest of the dome picks the dome. **Delete** on a stem wall (or one piece of it) asks first: *Delete the dome's stem wall?*, with what goes with it (the doors and windows standing in it) and that the dome's design is unchanged, so placing it again brings the wall back; Undo takes it back at once. A door or window you put in the stem wall with BimCraft's own Door and Window tools is **offered the arch at once**: a card in the dome tab asks whether to adopt it as an arched, framed opening (the same as **Adopt doors and windows**). Nothing here is a structural claim.
- Any other position where the check made on the trimmed result finds a hole in a solid or a point of one dome inside another.

Move walls, doors and furniture you drew yourself separately: dragging a dome takes the dome, the BimCraft walls the generator made for it with the doors you put in them, and its floors, ramps and steps. A dome placed by an earlier version of the generator has no stored design: place it again to make it one you can drag.

## Pointing at the dome, and doors

For arched openings, entries, hoods and fitted doors and windows see [arched openings, entries, hoods, doors and windows](topic:dome-openings).

**What you see when you point.** The box at the bottom of the 3D view has two parts. Its top line names what is under the pointer, for example `Roof: Dome shell`, `Wall: Stem wall` or `Slab: Floor slab`. The next line is where you are: the name of the **level** whose floor is at that height, and how far above that floor the pointer is. If your level is called Floor, a point on the slab reads `Floor, 0" above its floor`. That is the level's name, not the thing you are pointing at. Click the dome to select an element: **Properties** shows its class, its name and its `CadCraft_Dome` rows. From outside, the first thing under the pointer is the **Form membrane**, a 1 mm covering over the whole outside, and under it the foam. Three ways past them: **Select the shell** in the Dome generator panel picks the shell whatever is in front of it; open the level in the Model list and untick **Covering** (one click hides the foam and the membrane together, the group is the covering class) and click the dome again, which now picks the **Dome shell**; or click the membrane, choose **Hide** in the **Show** menu (or press H), and click again. **Show all** (Shift+H) or ticking **Covering** again brings everything back.

**Doors.** (This is how the dome comes by default; **Stem wall as BimCraft walls**, below, changes it for the stem wall.) The Door and Window tools of BimCraft hang only on walls drawn with the **Wall** tool. The dome's stem wall and shell are elements the generator wrote, not walls from the Wall tool, so those tools do not work on them: pointing a Door tool at the stem wall says "Point at a wall" and places nothing. To put a door in a dome:

1. Set the opening in the dome's **Openings** section (its width, height and where it faces) and press **Place in the model**. The gap is cut in the stem wall, the shell, the foam and the membrane.
2. For a door that BimCraft's tools can move and schedule as its own, choose the **Wall** tool, draw a curved wall across the gap, then choose the **Door** tool and click that wall.
3. Where the generator writes a door or window as an element for an opening, it fills the opening: the element has its overall width and height and stands in a box that voids the stem wall (or the shell above it), so it appears in the door and window schedules with the wall it is in. A hand-drawn wall is not needed for that.

## The stem wall as BimCraft walls, and hiding the skin

**Stem wall as BimCraft walls** (a tick beside the buttons, off until you tick it). With it on, **Place in the model** writes the stem wall ring as BimCraft's own curved and straight walls instead of one solid ring: a round dome becomes two half-circle walls, a long plan two half circles and two straight walls, an oval a ring of arcs (as many as it takes to stay within 5 mm of the true curve; the status line says how many and how far). The walls are concrete, the stem's thickness and height, joined end to end. Then BimCraft's **Door** and **Window** tools work on them: choose the tool and click the stem wall in the plan. The dome's quantities still count the stem concrete once, and the foam and membrane on the stem stay as coverings.

Where a door or window you fitted in the Openings section stands on the stem, it fills an opening in the nearest stem wall. An opening with nothing fitted in it is not cut in these walls: the status line counts them; use the Door or Window tool there. Joined domes, a ring-shaped dome and a dome with no stem keep their solid rings (a dome that starts at the floor has no wall to hang a door on: use an opening with **Fitted with**, or an entry). **Remove the dome** takes the walls out and also any door or window you put on them with BimCraft's tools; the status line says how many.

**Hide the skin / Show the skin** hide or show the foam and the membrane of this dome in the view, with BimCraft's own Hide, so the Model list's ticks follow and a click from outside reaches the shell. Nothing in the file changes.

**Keep in step** (a tick, off until you tick it): a dome you have already placed is placed again, by its name, a moment after you stop typing, as one undo step (typing in bursts is one write). It never places a dome the first time, never while the panel is still refining, and it leaves a dome of more than 40 elements, or one whose last placement took over 6 seconds, as placed; the status line says so and Place in the model does it when you are ready. ModelCraft and CadCraft's 3D tab have the same tick; CadCraft's 2D plan and section are not kept in step.

**Pointing in the plan** names the element under the pointer too, as the 3D view does: the top line of the readout is the element (`Wall: Stem wall 2`, `Slab: Floor slab`, `Covering: Foam insulation`), then the level and the height above its floor. In a drawing with ordinary walls and a slab it names those the same way.

## Selecting and editing the parts as BimCraft objects

The tick **Floors, raised areas and ramps as BimCraft objects** is on for a new placement. Place the dome and each of these is ONE object of its own, with a readable name, in the 3D view, in the plan and in the Model list:

| Part | Name | Is written as | What you do with it |
|---|---|---|---|
| An upper floor | Floor 1, Floor 2 | BimCraft's **Floor by outline** (a slab) | Click it, drag a corner of its outline in the plan, or change Thick and **Top above the level** in Properties |
| A raised area (a platform) | Raised area 1 | the same Floor by outline, as a solid as thick as it is high | The same: drag its corners to the size and shape you want |
| A straight way down from a raised area | Ramp 1 | BimCraft's own **Ramp**, "up a rise" | Properties: Width, Rise, Slope. Change **Shape** from Straight to Curved there to turn it into a curved ramp that takes less floor |
| A flight of steps | Steps 1 | BimCraft's own **Stair**, "up a rise" | Properties: Width, Rise, Riser max and Tread; Move |

Because they are BimCraft's own, BimCraft's grips, Properties, **Move** and tools edit them. A floor with a stair hole is one floor with that hole as a floor opening. A circular floor is a polygon of 48 points inside the circle (never into the concrete): its grips are those points.

**What stays the generator's own:** the ramp that follows the inside of the shell (**Perimeter ramp 1**): its outer edge follows the dome and its width can change along it, which BimCraft's Ramp tool cannot describe. It still selects as one object. Also a way down that turns a quarter, a ring-shaped floor and a raised area that runs out through an entry; the status line after Place names each one and says why. With the tick off, everything is written as the dome's own solids, as before.

**Your edits are kept.** Each object the dome writes carries the dome's name and a short hash of what was written. When you press **Place in the model** again (or Keep in step runs), an object whose values differ from that hash, because you dragged it, moved it, renamed it or changed it in Properties, is left alone and counted: "3 objects you edited were kept". The designed copy of it is not written, so there is never a second one. Tick **Replace my edits** to put the designed objects back over yours. **Remove the dome** asks nothing and takes all of this dome's objects, edited or not, and says how many were edited.

The quantities and checks on the tab count the dome AS DESIGNED. Where you edited an object the model may differ from them; that is the point of editing it.

**Pointing from outside:** the skin (the 1 mm form membrane and the foam) is outside the shell, so from inside it is never in the way. From outside a click first reaches the membrane: **Hide the skin** (then **Show the skin**), or **Select the shell**.

## Adopting doors and windows you drew on the dome

Tick **Stem wall as BimCraft walls** and place the dome. Draw a door or a window with BimCraft's **Door** or **Window** tool on a stem wall. Press **Adopt doors and windows**: each one becomes an opening of the shell, with the arched head and the frame (300 mm wide, 100 mm extra: our starting figures, not from a standard, changeable under Openings). The shell above it is cut and framed, its trim bars, forces and schedules know about it. The BimCraft door or window stays yours: Remove and Place again never duplicate it, and pressing Adopt twice adopts it once.

A door or window on a wall **inside** the shell (an interior partition) or on the entry's flat front wall gets no arch and is not adopted: the status line only counts them.

## Starting from the New building wizard

With this add-on on, **New building** shows a **Building method** row: **Conventional building** (what it has always made) and **Concrete shell dome**. Choose the dome and give the building a name; the button now says **Next**. BimCraft makes the building with its first level and opens the generator as [steps in a large window](topic:dome-steps), with the preview in view. **Place in the model** writes the dome; its floors become the building's other levels. Every figure is a starting figure you can change. With the add-on off the wizard is exactly as it was.

**A second dome, a second building.** With a model already open, **New building** asks **Where it goes**. **Add to this model** (the default) adds the new building beside the others, with its own levels, and the dome is placed on its lowest level at the start point you chose (the **Position** boxes of the dome are filled with it). The first building and its dome are not touched, and Undo takes each placing away in one step. Each dome keeps its own name, so the dome of a new building gets a name that no other dome in the model uses. A dome that would stand inside another building is not placed: the status line names that building, and you change the position or choose another start point. **Start a new file** does what New building always did and asks about unsaved changes first.

## In CadCraft, ModelCraft and SuperCad Studio

See [the dome in your model, drawing or scene](topic:dome-hosts).

## The IFC file

**Save as an IFC file** writes an IFC 4.3, IFC4 or IFC2x3 file (pick the **IFC version** beside the buttons; IFC2x3 is written directly from the same parts, never converted down: closed meshes of an oval, long or joined dome become faceted b-reps, so those files are several times larger; IFC 4.3 is written as IFC4, then moved to 4.3 with every value checked against the 4.3 schema, and the line under the panel says how many notes the move had) of the same dome from either app: the ring beam as a footing, the slab, the stem wall, the shell as a dome roof, the foam and membrane as coverings, with colours, properties, quantities and materials. The design figures and the first membrane forces are written on the building. Open it in BimCraft or any IFC viewer. Doors and windows the generator writes are IfcDoor and IfcWindow elements in the file, each in the opening box that voids its wall; reinforcing bars it writes are IfcReinforcingBar elements.
