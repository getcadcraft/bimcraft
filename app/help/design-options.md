---
title: Design options, sets of alternatives for part of a model
summary: Keep two entrances or three kitchen layouts in one model, edit one option at a time, choose which option each view shows, pick a primary option and accept it when the client decides.
section: tasks
order: 23
keywords: design options, option set, alternatives, variants, primary option, edit option, accept primary, options in model, entrance, kitchen layout, per view, show option, scheme, variant, undo in this option, changes of an option
---

## What you'll do

Keep alternatives for one part of a building in the same model, show each on its own plan, elevation, section or 3D view, and when one is chosen let the others go. A **set** (for example Entrance) holds **options** (Canopy, Porch). One option of each set is the **primary**: every view shows it unless the view's properties choose another. Elements that belong to no option are the main model and are always shown.

This is not the whole-building [massing options](topic:massing-options): those are building masses. Design options give ordinary elements (walls, doors, slabs) an option.

## Make a set and draw into an option

1. Open {{ui:Design options}} in the left panel.
2. Type a name under {{ui:New set}} and the first option's name, and choose {{ui:Add set}}. The first option is the primary.
3. Type a name under {{ui:New option}} and choose {{ui:Add option}}.
4. On the option's row choose {{ui:Edit option}}. A chip beside the status line names it. What you draw, place or paste now belongs to that option, and the plan shows it.
5. Choose {{ui:Stop editing}} to leave. Each view goes back to its own choice, so elements of an option it does not show disappear from it.

Tags, wall dimensions, notes and detail lines you make while editing belong to the option too: a plan draws them only when it shows that option. A tag or dimension on an element of a hidden option is left out with it.

To bring elements that already exist into an option, pick them and choose {{ui:Add selection}} on the option's row. {{ui:Move selection to the main model}} takes picked elements out of their option. {{ui:Select}} picks all the elements of an option.

## Duplicate an option

To try a variation, do not draw it again: on the option's row choose {{ui:Duplicate}}, type a name (the option's name with a number is filled in) and press Enter or {{ui:Duplicate}}. The new option is in the same set and holds a copy of everything in the first one, at the same place: walls with their doors, windows, niches and wall openings, columns, beams, floors, ceilings, placed library items, and the tags, dimensions, notes and detail lines of the option. The copies are new elements with their own identities in the IFC file, so moving a wall in one option leaves the other as it was; walls of two options of one set are never joined to each other.

One Undo removes the new option and its copies. An empty option duplicates as an empty option.

- A copied floor or ceiling keeps the outline it had when copied; it does not follow walls moved later.
- Names and properties you added by hand to a drawn element are not carried over, as with {{ui:Paste}}.
- Roofs, stairs, ramps and a few other kinds cannot be copied this way; the status line says which and how many were left out.
- A tag or dimension of the main model that points only at what was copied is copied with it, and stays in the main model.
- A set keeps at most 50 options, and one Duplicate takes an option of up to 5,000 elements; past that it says so and changes nothing.

## Choose what a view shows

Open the view's properties (the sliders beside a plan in the project browser). Under {{ui:Design options shown}} each set has one choice: **Primary**, or a named option. The choice is kept with the view, so a duplicated plan can show Porch while the first shows Canopy, and both can stand on one sheet.

- **Elevations and sections** have the same choice in their own view settings (the sliders beside them in the project browser), so South can show Porch while North shows Canopy.
- **The 3D view** follows {{ui:3D view shows}} under each set in the {{ui:Design options}} panel. A saved 3D view keeps the choice and brings it back.
- While you edit an option, every view shows it.

Elements a view does not show cannot be picked in it. Every schedule that lists elements counts the primary option only: doors, windows, walls, floors, ceilings, beam-and-block floors, columns, beams, footings, piles and the furniture schedule leave out what a not-primary option holds. Rooms are bounded by main-model walls and the walls of primary options, whichever option a view shows.

## Choose the winner

- {{ui:Make primary}} on an option makes it the one views show by default.
- {{ui:Accept primary}} makes the primary option's elements ordinary, deletes the elements of the other options and removes the set. One Undo brings everything back.
- {{ui:Delete set}} removes the set and keeps all its elements in the main model. {{ui:Remove}} on an option does the same for that option's elements.

## The changes of one option

The {{ui:Changes}} section on the left names the option on each step made while that option was edited. Once the list holds such a step, a filter over it shows {{ui:All options}}, {{ui:Main model}} (steps made while no option was edited, adding sets and options among them) or one option that has steps in the list. Both filters apply together.

While you edit an option, {{ui:Undo in this option}} stands over the list. It is Undo, offered only when the newest step of the whole list was made in this option. Otherwise it is greyed and names the newer step that is in the way: nothing is taken back out of order.

Redo puts what it makes back in the option the step was made in, whichever option you edit at the time.

The list and these names belong to the session: opening a file starts an empty list. A renamed option's earlier steps keep the name it had when they were made.

## Good to know

- In the IFC file the sets are in the project's property set `CadCraft_DesignOptions` and each element in an option has the property set `CadCraft_DesignOption` (Set, Option). Save and reopen keep them, and other programs read the elements as ordinary elements.
- Every change is one undo step.
- Elements made through the drawing tools, pasting and the add-on and assistant commands that write the model belong to the edited option; a few special paths may not, so check {{ui:Select}} on the option.
- When you export a 3D or exchange file with Review before download on, the report says how many elements of design options the 3D view does not show were left out; the file carries the option the view shows.
- Not built yet: the layer and finish totals and roofs and stairs in the schedules still count every option, options inside options, and a cost and area table of options. In 3D, a wall keeps the end shape it was given where it meets a wall of a hidden option.

## Options or tabs?

Design options are alternatives for part of one model, kept in one file: a porch or a canopy, with schedules that follow the primary one. [Project tabs](topic:project-tabs) hold whole copies of the project, each with its own Undo and file, and show two side by side.
