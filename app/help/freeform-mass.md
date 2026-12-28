---
title: Shape a setback tower from a freeform mass
summary: Turn a plain massing block into a freeform mass, inset and extrude a setback, lean the top, smooth it, and make walls, floors and roofs from it.
section: tasks
order: 72
keywords: freeform, freeform mass, massing, mass, inset, extrude, taper, subdivide, sharp edge, faces, edges, points, setback, tower, smooth form, concept design, tutorial
---

This is in the lab build (0.16). About ten minutes. You start from a plain two-floor block, give it a setback with leaning upper sides, try a smooth form, and develop it into a building. Every tool is described in [Freeform masses](topic:develop-a-mass#freeform-masses).

## Keep a block

1. Choose {{ui:New building}}, give it a name and create it. Set the entry units to meters.
2. In the Model panel open {{ui:Room program to massing}}. Leave the room program as it is, and type an outline 30 wide and 20 deep.
3. Choose {{ui:Find options}}, pick {{ui:Block, 2 floors}}, then {{ui:Keep the selected option}}. The block has a footprint of about 412 m².
4. Show the 3D view.

## Make it freeform

On the option's row choose {{ui:Push and pull}}, then {{ui:Make freeform}}, and confirm. The mass keeps its shape, and a strip of tools lies over the view. One Undo would bring the block back.

## Inset the top

1. With {{ui:Faces}} chosen, click the top face.
2. Choose {{ui:Inset}}, type `3 m` and choose {{ui:Apply}}. A smaller face appears inside the top, with a ring of faces round it.

## Extrude the setback

The inner face is still picked. Choose {{ui:Extrude}}, type `7 m` and choose {{ui:Apply}}. The mass now has 4 floors and about 1,221 m² of gross floor area: the row follows the shape.

## Lean the top

Choose {{ui:Taper}}, type `60%` and choose {{ui:Apply}}. The top face shrinks about its middle and the upper sides lean. The gross floor area is now about 1,093 m².

## Round it off

This step is a try-out. You undo it before developing.

1. Choose {{ui:Edges}}, then {{ui:Faces}}, so that nothing is picked. (With faces picked, {{ui:Subdivide +}} only splits those faces.)
2. Choose {{ui:Subdivide +}} twice. The shape smooths to level 2, on the same footprint. The gross floor area drops to about 788 m².
3. Choose {{ui:Subdivide −}} twice to go back to the flat faces.

To keep part of a smooth form crisp, pick an edge in {{ui:Edges}} and choose {{ui:Sharp edge}}.

## Make the building

1. Choose {{ui:Done}}.
2. On the option's row choose {{ui:Develop}}. The upright faces get walls, each floor gets a slab and the flat tops get roofs. Here that is 4 walls, 4 floors and 3 roofs; the 4 leaning faces get no wall, and the message says so.
3. To change the shape afterwards, choose Undo to bring the mass back, or keep the mass and use [Elements on faces](topic:develop-a-mass#elements-on-faces) instead of {{ui:Develop}}.

## What you should see

- After the taper: a low base, a set-back upper part with sloping sides, and 4 floors in the option's row.
- After developing: walls on the upright sides of the base only, and floors on every level.
