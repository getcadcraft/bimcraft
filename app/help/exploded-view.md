---
title: Pull a building apart in 3D (exploded view)
summary: Lift the storeys of a building apart with a slider so a client sees how the floors stack, move the roof and outside walls away, and show the pipes, ducts and trays at full colour. Only the picture changes; the model stays where it is.
section: tasks
order: 26
keywords: explode, exploded view, exploded, storeys apart, floors apart, lift, slider, gap, walls outwards, services, pipes, ducts, trays, presentation, play, roof, 3D view, saved view
---

## What you'll do

Show a building the way a client can read it: the ground floor stays, each storey above it is lifted by one gap, and the roof goes one step higher still.

## Steps

1. Open an IFC model with more than one storey. See [Open an IFC model and look around in 3D](topic:open-ifc-model).
2. Click {{ui:Explode}} in the toolbar. A bar opens at the bottom of the 3D view.
3. Drag the **Explode** slider from 0 to 100 %. At 100 % each storey is lifted by the {{ui:Gap}} above the storey below it. The gap starts as one storey height; type another length and press {{key:Enter}}.
4. Tick {{ui:Walls outwards}} to also move the outside walls, with their doors and windows, away from the middle of the building. {{ui:Out by}} is how far they move at 100 %.
5. Tick {{ui:Show services}} to draw pipes, ducts and trays at full colour while the rest of the building is pale. It uses See-through ([Hide, isolate and see through elements](topic:hide-and-isolate)), so {{ui:Show all}} ends it.
6. Click {{ui:Play}} to run the slider from 0 to 100 and back. Click it again to stop.
7. Click {{ui:Back to the model}} to put everything in place. The slider goes to 0.

## Nothing in the model moves

Only what is drawn is lifted. The model's levels, heights and positions are not changed, and the file is not marked as changed.

- Click a lifted wall and {{ui:Properties}} shows it, with its own level and height.
- Measuring one element works as usual. A distance **between** elements on different storeys is measured in the model, not on screen: the bar says so.
- While the slider is above 0, placing, moving and deleting are off, and a message says why. Click {{ui:Back to the model}} to edit again. Changing a value in {{ui:Properties}} still works.
- {{ui:Section}} cuts the exploded picture where you see it.

## What moves with what

- Every element goes with its storey. A stair, shaft, column or curtain wall that runs over several storeys moves with the storey it **starts** on.
- The roof goes one step above the top storey.
- An outside wall is a thin wall whose outer face is on the edge of the building's footprint; doors and windows in that edge go with it. Inner walls stay with their storey. A building turned in its site is judged on the model's axes.
- Linked models stay in place.

## Keep it in a saved view

{{ui:Save}} in the saved views list keeps the slider, the gap and your choices with the view. Click the view later and the building comes back pulled apart; a view saved with the slider at 0 puts it back together. Pictures made from the 3D view show what the view shows.

:::tip
Show the view to a client with Play, then stop at the point that shows what you mean and save it as a view called "Exploded".
:::

## Common mistakes

- **Nothing lifts.** The model has one storey. The roof and walls still move.
- **I cannot place a door.** The view is exploded. Click {{ui:Back to the model}}.
- **Show services says there are none.** The model has no pipes, ducts or trays to show.
- **The walls of an inner courtyard did not move.** Only walls on the outer edge of the footprint move.

## Not built yet

- Pulling a wall apart into its layers: see [What is not built yet](topic:not-built-yet).
- A video of Play. Use Play on screen.

## Next

- [Cut an IFC model with a section plane](topic:section-plane)
- [Hide, isolate and see through elements](topic:hide-and-isolate)
