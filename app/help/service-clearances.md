---
title: Service clearances round equipment
summary: Give a component the free space it needs on each side for service and replacement, see it in the 3D view, and find what stands inside it.
section: tasks
order: 31
keywords: clearance, service space, maintenance access, access zone, boiler, pump, equipment, replacement, removal, clash, soft clash
---

## What you'll do

Say how much free space a boiler, pump, cabinet or any other component needs in front, behind, to the left and right, above and below, and let BimCraft tell you what stands inside it and how much is missing.

## Steps

1. Pick the component. Several can be picked: they all get the same values.
2. Open {{ui:Clash check}} in the left panel, then {{ui:Service clearances}} inside it.
3. Type the distances. {{ui:Front}}, {{ui:Back}}, {{ui:Left}} and {{ui:Right}} are the component's own sides, so they turn with it. Seen from the front, left is on your left. On equipment placed with the Equipment tool, the front is the side toward the bottom of the plan before you turn it. Leave a side empty for none.
4. Click {{ui:Set clearances}}. It is one undo step.
5. Tick {{ui:Show service clearances}} to see the spaces in the 3D view: green is clear, red is blocked. With nothing picked, all of them are shown.
6. Tick {{ui:Warn when a change blocks a clearance}} to get a message when placing, drawing or moving something puts it inside one. The change is still made.

## Reading a blocked side

Each line gives the required distance, the available distance, the missing distance and what is in the way. Click it to pick the component and that object.

{{ui:Check all clearances}} lists every blocked side in the model you are editing, including linked models as obstacles, and {{ui:Download CSV}} saves the list.

## What to know

- Both ticks are off until you turn them on.
- The values are kept in the IFC file, in the property set CadCraft_ServiceClearance. The space is not geometry: it adds nothing to quantities or material lists.
- {{ui:Its connected pipes and ducts may be inside}} leaves out the runs joined to the component's own ports.
- A space is a box. Cylinders and other shapes, door swings and clearances from a manufacturer's catalog are not there yet.
- A part of a drawn pipe or duct run, such as a valve on it, is made again when the run changes, so it cannot keep a clearance yet.
- The designer confirms the values: BimCraft does not know any maker's or code's requirement.
