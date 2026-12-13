---
title: Design options, sets of alternatives for part of a model
summary: Keep two entrances or three kitchen layouts in one model, edit one option at a time, choose which option each view shows, pick a primary option and accept it when the client decides.
section: tasks
order: 23
keywords: design options, option set, alternatives, variants, primary option, edit option, accept primary, options in model, entrance, kitchen layout, per view, show option, scheme, variant
---

## What you'll do

Keep alternatives for one part of a building in the same model, show each on its own plan, and when one is chosen let the others go. A **set** (for example Entrance) holds **options** (Canopy, Porch). One option of each set is the **primary**: every view shows it unless the view's properties choose another. Elements that belong to no option are the main model and are always shown.

This is not the whole-building [massing options](topic:massing-options): those are building masses. Design options give ordinary elements (walls, doors, slabs) an option.

## Make a set and draw into an option

1. Open {{ui:Design options}} in the left panel.
2. Type a name under {{ui:New set}} and the first option's name, and choose {{ui:Add set}}. The first option is the primary.
3. Type a name under {{ui:New option}} and choose {{ui:Add option}}.
4. On the option's row choose {{ui:Edit option}}. A chip beside the status line names it. What you draw, place or paste now belongs to that option, and the plan shows it.
5. Choose {{ui:Stop editing}} to leave. The plan goes back to showing the primary option, so elements of another option disappear from it.

To bring elements that already exist into an option, pick them and choose {{ui:Add selection}} on the option's row. {{ui:Move selection to the main model}} takes picked elements out of their option. {{ui:Select}} picks all the elements of an option.

## Choose what a view shows

Open the view's properties (the sliders beside a plan in the project browser). Under {{ui:Design options shown}} each set has one choice: **Primary**, or a named option. The choice is kept with the view, so a duplicated plan can show Porch while the first shows Canopy, and both can stand on one sheet. Door, window and wall schedules count the primary option only.

## Choose the winner

- {{ui:Make primary}} on an option makes it the one views show by default.
- {{ui:Accept primary}} makes the primary option's elements ordinary, deletes the elements of the other options and removes the set. One Undo brings everything back.
- {{ui:Delete set}} removes the set and keeps all its elements in the main model. {{ui:Remove}} on an option does the same for that option's elements.

## Good to know

- In the IFC file the sets are in the project's property set `CadCraft_DesignOptions` and each element in an option has the property set `CadCraft_DesignOption` (Set, Option). Save and reopen keep them, and other programs read the elements as ordinary elements.
- Every change is one undo step.
- Elements made through the drawing tools, pasting and the add-on and assistant commands that write the model belong to the edited option; a few special paths may not, so check {{ui:Select}} on the option.
- Not built yet: sections, elevations, 3D views, quantities and the export note do not follow the view's choice, joins and rooms still count walls of a hidden option, options inside options, and a cost and area table of options.
