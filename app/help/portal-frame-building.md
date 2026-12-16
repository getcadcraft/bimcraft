---
title: Portal frame building
summary: Make the steel or timber frame of a shed from span, eave height, roof slope and bays, with purlins, girts, bracing, footings, a grid line for each frame and levels for the eave and the ridge, as one object you can edit or release.
section: tasks
order: 25
keywords: portal frame, shed, steel frame, timber frame, purlin, girt, eave strut, haunch, bracing, truss, bay, span, eave height, roof slope, ridge, pad footing, IfcColumn, IfcBeam, IfcMember, IfcFooting
---

## What you'll do

Make the frame of a shed from a few numbers. The building is written as ordinary columns, beams, members and footings, so the IFC file, the frame analysis and the schedules read every piece.

## Make one

1. Open {{ui:Structure}} and choose {{ui:Portal frame}}, then {{ui:New building}}.
2. Type the **span**, the **eave height**, the **roof slope** (degrees, or a ratio such as `1 in 6`), the **number of bays** and the **bay spacing**. Choose steel or timber.
3. The card offers starting sizes from the span (see below). Type over any of them: steel sections come from the section catalog, timber sizes are written width x depth in millimeters, for example `120x300`.
4. Set the haunch length, the purlin and girt sections and spacing, whether the first and the last bay are braced, and whether to make pad footings, a grid line for each frame and the Eave and Ridge levels.
5. Type where it starts and which way it runs, then click {{ui:Place}}. The line under the form counts the pieces and gives the ridge height before you place it.

**Place by clicking.** Instead of typing the start and direction, click {{ui:Place by clicking}} on a new building. The plan comes up; click the start corner, then move the pointer: the footprint and a line for each frame follow it in the plan, the 3D view shows the outline of the frames, eaves and ridge (choose the split view to watch both), and the number of bays follows the length at your bay spacing. Hold Alt to keep the bay count and let the spacing follow the length. Click again to place it, one undo removes it; Esc cancels. Edit keeps the typed start and direction.

A frame stands at each end of every bay, so 4 bays make 5 frames and 10 columns.

## What you get

- **Columns** and, at each frame, either **rafters** meeting at the ridge or a **truss**. The truss has a pitched or a flat top chord and a web of verticals and diagonals, or diagonals only; it is made of beams and members.
- A **haunch** at each knee. It is a short diagonal piece of the rafter's section from the column to the rafter, not a tapered member: the member tools cannot draw a taper.
- **Eave struts**, **purlins** on every roof line and the ridge, and **wall girts** on both side walls.
- **Cross bracing** in the roof and in the walls of the first and last bays. Braces cross without a joint where they meet.
- A **pad footing** under every column, a **grid line** for each frame and the levels **Eave** and **Ridge**.

Every end lands on the center line of the member it meets, so the frame analysis finds each joint without moving anything. Run it from {{ui:Analysis}}.

## Starting sizes

The sizes are starting sizes, chosen by a plain rule: a steel frame section is about span / 60 deep (the nearest catalog size that is not smaller), purlins and girts are a channel section; a timber frame section is about span / 20 deep and 0.4 of that wide. Click {{ui:Starting sizes from the span}} to take them again. Nothing is designed or checked.

## Schedules

In {{ui:Schedules}}, {{ui:Columns}} counts the building's columns with their length, volume and weight, and {{ui:Beams}} counts its rafters or truss chords, purlins, girts and eave struts, by section. They stay counted after you release the building. Haunch pieces, truss webs and bracing are IFC members and are not in those two tables. To change a piece's size, edit the building, not the schedule.

## Change it, release it

Click {{ui:Portal frame}} and choose {{ui:Edit}} to open the card again. Applying rebuilds the building: the pieces that stay keep their identity, new ones are added and ones that are no longer needed are removed, in one undo step. Choose {{ui:Release}} to turn the building into its loose pieces: the group goes, the columns, beams, members and footings stay where they are and are edited one by one. {{ui:Delete}} removes the building with its pieces.

:::warning
This makes a frame from a few numbers; it designs nothing. Wide spans and real loads are untested, and an engineer checks the model. Mono-pitch and multi-span frames, cranes and cladding are not made, and the end walls have no girts.
:::

## What's saved

One IFC element assembly ("Portal frame building") that holds the inputs as a property set, aggregating IfcColumn, IfcBeam, IfcMember and IfcFooting pieces, plus IfcGrid lines and two building storeys named Eave and Ridge.
