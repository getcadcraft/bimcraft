---
title: Lightning protection drawn on the roof
summary: With the Lightning, earthing and busbars add-on, draw rods, conductors and earthing on a building, check them with the rolling sphere and save a parts table. A worked example on a flat roof.
section: tasks
order: 28
keywords: lightning protection, lightning rod, air terminal, roof conductor, mesh, down conductor, test joint, earth electrode, ring electrode, rolling sphere, protection class, spacing, parts table, CSV, add-on
---

## What you'll do

Protect a building 12 by 8 m with a flat roof 6 m up: put rods on the roof, see where lightning could still strike, close the gaps, run down conductors to the ground and save the list of parts. This is in the lab build, with the **Lightning, earthing and busbars** add-on.

:::note
This is a calculation aid, not an approval. An engineer must check every result against the standard and the site. The values and rules in the add-on were not read in the standards themselves, and the panel marks what is not checked.
:::

## Make the building

1. Start a new building with 2 levels and a **Level height** of 6000 mm.
2. On **Level 1**, draw four walls round a rectangle 12 by 8 m.
3. On **Level 2**, draw a floor over the same rectangle. It is the flat roof.
4. Add the **Lightning, earthing and busbars** add-on in {{ui:Settings}} › {{ui:Add-ons}}.

## Put two rods on the roof

1. Open the **Level 2** plan.
2. Open the **Lightning, earthing and busbars** tab, then **Draw the system on the roof**. Check that **Plan the drawing is on** says Level 2 and **Ground level** is 0.
3. Leave **Rod height** at 1 m and press **Draw rods**.
4. Click the two corners along one long side. A click near a corner lands on it. Press {{key:Esc}}.

## See where lightning could strike

Press **Check with the rolling sphere**. The protection level is set under **Lightning protection of a structure**; with Class III (a sphere of 45 m radius) two rods are not enough. Crosses on the plan mark the places the sphere can still touch, along the side without rods, and the panel lists them.

## Add the other two rods

Press **Draw rods** again, click the other two corners, press {{key:Esc}} and check once more. The sphere now touches no point of the structure, and the crosses are gone.

## Run the down conductors

1. Leave **Test joint and earth electrode at each foot** ticked.
2. Set **Number to space** to 4 and press **Space evenly**.

Four down conductors drop from the edge of the roof, 10 m apart. The panel says that Class III asks for at least 3 on this 40 m outline, that the largest gap is 10 m against a typical distance of 15 m, and that this is enough. Try 2 to see how it names what is short.

## Save the parts table

Under **Counts and lengths** you should read 4 rods (4 m), 4 down conductors (24 m), 4 test joints and 4 earth electrodes (10 m). Press **CSV file** to save the totals and every part. Save the model to keep the drawing.

## Other tools

- **Draw a roof conductor**: click points along the roof and click the last point again, or press **Finish**.
- **Mesh over a roof**: click one roof face. An empty **Mesh size** uses the mesh width of the chosen class.
- **Draw down conductors**: click at the edge of the roof, one at a time.
- **Ring electrode**: runs one round the outline, at the **Ring offset** and **Ring depth** you give.
- **Or largest spacing**: when filled in, **Space evenly** works out the number from it.
- Change a position or a height in the list, or remove a part with its x. **Remove all drawn parts** clears the drawing.

**Space evenly** replaces the down conductors already drawn, and **Ring electrode** replaces the ring.

## What changes in your model

- Each part is a thin solid in the model and its symbol is drafting lines on the level you chose. Each change is two undo steps: the parts, then the symbols.
- While **Roll the sphere with the drawn air terminals** is ticked, drawn rods and roof conductors are used in place of the rods typed in the list.
- While **Mark touched places on the plan** is ticked, a check draws crosses. Changing the drawing removes them.

## Limits

- Roofs are read as flat faces. A down conductor drops straight from the roof edge, so where a wall stands out past that edge it is drawn inside the wall.
- The down conductor count and spacing use the edge of the largest roof. On a building with several separate roofs, check the others yourself.
- Curved and pitched roofs have not been tried in the app.
- The parts are saved as generic elements, not as typed electrical parts. Bonding bars are not drawn.
- The drawing tools are in BimCraft only.
