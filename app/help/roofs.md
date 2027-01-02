---
title: Roofs: a pitch for each wall, gables, sheds, barrel, mansard, glazed and roof planes
summary: Set each wall under a roof to pitched, gable end or none, use the hip, gable and shed presets, lift the roof with the plate height, add fascia and soffit, and draw single roof planes where the automatic roof doesn't fit.
section: tasks
order: 20
keywords: gutter, gutters, downpipe, rainwater, eave overhang, glazing on roof planes, barrel roof, arched roof, vault, mansard roof, glazed roof, conservatory roof, glass roof, panes, glazing bars, rise, radius, change a roof, edit a roof, selected roof, roof properties, undo roof, roof, pitch, per wall, gable, gable end, shed, lean-to, hip, valley, ridge, plate height, heel, fascia, soffit, eave, rake, overhang, roof plane, porch roof, dormer, gable dormer, shed dormer, overhang per wall, eave per side, different overhangs, roof outline, reshape a roof, roof grips, draw the outline again, follow the walls again
---

## What you'll do

Shape the roof from the walls under it. Every wall gets its own setting, so one roof can be hipped at the front, gabled at the ends and stop flat against a taller wall at the back. For a porch or any face the automatic roof can't make, draw a roof plane by its corners.

## Put a roof on

1. On the level whose walls carry the roof, click {{ui:Roof}}.
2. Type the **Pitch** (`6/12`, or degrees such as `30`) and the **Overhang**.
3. Choose a preset: **Hip roof**, **Gables on the short sides**, **Gables on the long sides**, or **Shed** (the side nearest the pointer is the low eave; the other sides are gable ends).
4. Leave **Fascia and soffit** ticked for boxed eaves with a fascia board, or untick it for a bare roof edge.
5. Point inside the building: the eave, the ridge, the hips and the valleys show on the plan. Click.

Any outline works: L, T, U and plus shapes, angled corners and notches. Hips, ridges and valleys are found where the roof planes meet.

## One wall at a time

Pick the roof (on the level above the walls, click inside its outline) and look under **Each wall** in **Properties**. Pointing at a row marks that wall on the plan.

- **Pitched**: the wall has a sloping roof plane over it. Type its own pitch beside it, for example `12/12` for steep ends on a `6/12` roof.
- **Gable end**: the roof stops in a vertical end over that wall, the wall is filled up to the roof, and the roof runs past it by the **Gable overhang**.
- **None (stops flush)**: the roof stops at that wall with no overhang and no gable wall, for a roof against a taller wall.

The **Ends** list at the top sets every wall at once; **Set per wall** shows when the walls no longer match a preset.

### An overhang of its own for one wall

The last box of a row is the overhang of that wall. While it is empty it shows, greyed, what the wall takes from the roof: the **Overhang**, or at a gable end the **Gable overhang**. Type a length (0 to 3000 mm, in your units, for example `900` or `2'`) and press {{key:Enter}} to give that wall its own: its eave, fascia, soffit and gutter move out to it and the other walls stay as they are.

- A typed overhang stays when you change the roof's **Overhang**, even if the two are equal. Clear the box to take the roof's again.
- It also stays when you change the wall's pitch or kind, or pick from **Ends**. A wall set to **None (stops flush)** has no box and no overhang; set it back and the typed value returns.
- A mansard roof has one overhang for all its walls, so the box is not shown. A barrel roof has no list of walls.

## Change a roof you already put on

Pick the roof and **Properties** shows the same settings the Roof tool has: **Pitch**, **Overhang**, **Gable overhang**, **Plate height**, **Fascia height**, **Boxed eaves** and **Thickness**. Each change shows at once in the plan and in 3D, with the same checks as the tool (a pitch of 80 degrees or more is refused, and so is a setting that cannot make a roof). Type a value and press {{key:Enter}}, or leave the box.

Each change is one undo step. Several changes to the same box one after another (type `6/12`, then `7/12`, then `8/12`) join into one step, so one {{key:Ctrl}}+{{key:Z}} puts back what the roof had before the series; changing a different box starts a new step.

## Change the outline of a roof made from walls

A roof made with {{ui:Roof}} takes its outline from the walls until you change it. Pick the roof with {{ui:Select}} on the level above its walls. The outline has grips:

- Drag a square **corner** grip to move that corner, or a round **edge** grip to move the whole edge sideways.
- {{key:Ctrl}} (or {{key:Alt}}) on an edge grip adds a corner there; drag it to make a new hip or valley.
- Click a corner and press {{key:Delete}}, or drag it onto the next one, to remove it.

The roof is made again with each change, and one {{ui:Undo}} takes the change back. A change that the roof cannot be made from (an outline that crosses itself, no pitched side left) is refused in words and nothing changes.

**Draw the outline again** (in **Properties**) replaces the whole outline: the old one shows faint and catches the pointer, and you draw the new one with corners, **Rectangle**, **Pick walls** and **Arc**, as for a floor by outline. Arcs are short straight pieces. Finish with a click on the first corner, a double-click or {{key:Enter}}; {{key:Esc}} keeps the old outline.

From the first change the roof has its **own outline**:

- **Moving the walls leaves the roof where it is.** The walls do not move when you change the roof, either.
- Slope, overhang and gable stay in the **Each wall** rows, now one row per edge of the roof's outline. A corner you add splits an edge, and both halves keep its settings; removing a corner keeps those of the edge before it. Gutter eaves, outlets and glazed planes move with their edges. After drawing the outline again, a new edge drawn along an old one keeps its settings and the others take the roof's.
- A gable edge that is no longer on a wall still gets its gable wall: as thick as the nearest wall, starting at the top of the walls, under the edge.
- Gutters, downpipes, framing, takeoff and sheets follow the new outline. A dormer or roof window that is no longer on a face of the roof is named after the change. It is not deleted: move it or undo.
- Barrel, mansard and profile roofs take the new outline too. Their one set of slopes and their one overhang stay as before.
- Copying, pasting and scaling take the outline along.
- A material painted on one face of the roof can move to a neighbouring face after you add or remove a corner; check painted faces and paint again if needed.

**Follow the walls again** goes back to the walls' outline. Settings of edges that lie along a wall come back to that wall; the status line says how many edges lost their own settings.

## Plate height, fascia and soffit

- **Plate height** is where the roof planes meet the outside of the walls, measured from the level's floor. Leave it blank to sit the roof on the top of the walls; type a larger value for a raised heel.
- **Fascia height** is the board along the eaves and up the rakes. Type `0` for none.
- **Boxed eaves** puts a level soffit under each eave, from the wall to the back of the fascia.

The Roof tool has the same choices before you place a roof: **Gable overhang** (empty = the same as the overhang), **Fascia**, **Fascia height** and **Soffit**.

Barrel, mansard and profile roofs take a fascia board along each of their eaves and, where the eave stands out past the wall by 5 mm or more, a level soffit back to the wall. There is no soffit under a gable end. On these three shapes the board is fixed to the end of the roof's edge, so it stands its own thickness (38 mm) beyond the overhang; a half-round barrel has no eave and gets neither.

Every plane meets its wall at the plate height, so walls with different pitches keep one plate line and their eaves end at different heights, as they would be framed.

## Gutters and downpipes

Tick **Gutters and downpipes** in a roof's Properties to hang a gutter on the face of the fascia along every eave, with a downpipe at its low end that drops to the ground. Both are parts of the roof: they move and change with it (a new pitch, overhang, plate height or wall), are in the 3D view and in the file, and the plan shows a line along each gutter and a small square at each outlet.

- **Gutter shape** and **width**: half round or box, 50 to 400 mm wide (125 mm by default).
- **Gutter fall**: how much each gutter falls toward its outlet, in per cent (0.5 % by default, at most 5 %). Each gutter falls toward the end of its eave, where its outlet is.
- **Downpipe shape** and **size**: round or square, 40 to 250 mm (75 mm by default).
- **Downpipes end at**: the ground (the lowest level) or any level of the building. A level above the outlets has nothing to drop to, so no downpipe is made there.

### Pick eaves and place outlets

- **Eaves with a gutter**: a tick for each eave of the roof. Untick an eave to take its gutter off; pointing at a row shows that eave in the plan. At least one stays ticked.
- **Place outlet**: click the button, then click a gutter in the plan. The outlet goes to the nearest point of the gutter; the gutter falls to it from both sides and a downpipe stands there. Esc stops. **Clear outlets** puts the outlets back at the far end of each gutter. While outlets are placed, only they get downpipes: a gutter with none of its own is drawn level and has no downpipe.

### Barrel and mansard roofs

A barrel roof gets a gutter along each of its two long eaves, and a mansard roof along the foot of the lower slope of each pitched wall. The gutter hangs at the end of the eave overhang, so the overhang you set is where it goes.

### Keep the settings on the roof type

When the roof has a type, **Keep on the roof type** saves this roof's eaves (overhang, gable overhang, fascia height and soffit) and its gutter shape, width, fall and downpipe settings with the type. New roofs of that type start with them, and choosing the type in the Roof tool fills the tool's boxes, which you can still type over. Roofs already drawn keep their own. The picked eaves and placed outlets belong to one roof and are not kept on the type.

**Apply to roofs of this type** sets the eaves and gutters of every roof of the type from the type, in one {{ui:Undo}} step, and says how many roofs changed. Anything the type does not set stays as the roof has it. A wall or edge with its own overhang keeps it, and the status line says how many do.

The roof type editor (**Edit the type…**) has the four eave fields; an empty box, or **Not set**, leaves that one to the roof. The **Roof types** schedule lists the types that set eaves; roofs of one type that are in [units of their own](topic:plan-dimensions#units-of-one-object) get a line of their own. The type carries them in the IFC file.

An assistant or script can put the same gutters on a roof it adds: see [assistants](topic:assistants). It sets the gutter shape, width, fall and downpipe, and the level the downpipes end at; picking eaves and placing outlets stay in Properties.

### Schedule

The **Gutters and downpipes** schedule lists each roof that has them: its level, the gutter shape, the length of gutter, the outlets, the number and length of downpipes and where they end, with the totals. A click on a row picks the roof.

Only level eaves get a gutter; a sloping rake edge does not. In the IFC file a gutter is an IfcPipeSegment of type GUTTER (a flow segment in IFC2X3) and a downpipe an IfcPipeSegment of type RIGIDSEGMENT, both parts of the roof. The roof keeps the totals (gutter length, outlets, downpipe length) in its CadCraft_RoofGutters set, and one {{ui:Undo}} takes a change back.

Not built yet: hip corners that are not square have not been tried, and a barrel roof over an outline that is not a rectangle is not made.

## Glazing on a pitched roof

Tick **Glazing on planes** in the Properties of a pitched or mansard roof to make its planes panes between bars instead of tiles. **Glazed planes** is **All planes** or **Planes I tick**: a tick for each pitched plane, as many as you like (at least one stays ticked); the planes left unticked stay tiled. Type the **Bars along** and **Bars across** spacing (centre to centre), the **Bar width** and the **Bar depth**. Panes are cut to the shape of each plane, so a hip end gets smaller panes at its slanted edges. Each pane is a plate and the bars are one member of the roof; they are in the file and come back when it is opened. A plane that would need more than 400 panes is left tiled.

## Barrel roof

An arched roof over a building whose outline is a rectangle.

1. Click {{ui:Roof}}. In the options row set **Shape** to **Barrel** and type the **Rise** (the height of the crown above the top of the walls, for example `1.5 m`).
2. Type the **Overhang**: on a barrel it is the overhang at the two ends and along both eaves. At each eave the arch goes on past the wall line along its own tangent, so it runs out and a little down. A half round has a vertical tangent, so it has the end overhang only. A glazed barrel gets the eave overhang too: one flat pane each side of the arch, along the tangent, between the same bars.
3. Point inside the building and click.

The arch spans the short side and runs along the long one. A rise of half the span is a half round; more than that is refused, because the roof would overhang the walls. Pick the roof and **Properties** gives the **Radius** worked out from the rise, the **Arch length** and the true **Area**, which is the arch length times the length. Type a **Set the radius** value to drive the rise from the radius instead, or choose **The short sides** under **Arch springs from** to run the barrel across the building the other way. The two end walls are filled up to the curve, and a wall you attach to the roof follows the curve too. Any outline that is not a rectangle is refused, with a message that says so.

## Mansard roof

Two slopes on every side: a steep lower slope and a shallower upper one.

1. Click {{ui:Roof}} and set **Shape** to **Mansard**.
2. Type the **Lower pitch** (for example `70`), the **Upper pitch** (`20`) and the **Break height** (`2.4 m`, measured from the top of the walls up to where the slope changes).
3. Point inside the building and click.

The upper pitch must be shallower than the lower one, and the break must sit below the height where the lower slopes would meet. The outline must have no notches. The **Overhang** pushes each pitched wall's eave out and the lower slope runs on down past the wall line; a gable or flush wall gets none. Make one side a gable under **Each wall** in **Properties**: that side gets a gable wall up to the profile and no slope. The **Ends** presets work too (gables on the short sides, for example).

## A roof from a profile

A roof whose section is a line you draw, pushed along the building. Use it for a shallow S, a shed with a hump, a flat top with sloping sides: any shape that rises from one wall to the other without turning back.

1. Draw the profile first: a closed shape in the Profile view (see [Profiles and sweeps](topic:profiles-and-sweeps)). The roof uses its **upper line**: from the leftmost point to the rightmost point, the chain that runs over the top. Arcs are cut into short chords, and holes are ignored.
2. Click {{ui:Roof}}. In the options row set **Shape** to **From a profile**, choose the profile, and click inside the walls. With no profile in the project the list says so; draw one first.

The line is stretched across the span between the two walls it springs from (its width as drawn does not matter, and Properties shows the width it was drawn at); its heights are kept as drawn. The lower of its two ends sits on the wall plate, so the other end may be higher: the two long walls then end at different heights under the roof, and the end walls are filled up to the line. The roof lies above the line by the thickness, and it is one piece, so its **Area** is the length of the line times the length of the building.

- **Arch springs from** chooses which pair of walls the line spans (long or short sides).
- **Flip** turns the line left to right, so the high side changes walls.
- **Overhang** is the same on every side: at each eave the line goes on along its last segment's slope (a segment steeper than 80 degrees gives no run-out), and the two ends grow by the overhang. A wall of its own overhang does not apply to this roof.

When you change the profile in the Profile view, every roof made from it is made again in the same undo step. If you delete the profile, the roof stays as it was last made and Properties says the profile is gone. A profile point can be at most 2 m from the profile's origin, so the line can rise at most 2 m.

What is not there: only a building outline that is a rectangle (anything else is refused), a line that folds back is refused, no glazing bars, and rafters and dormers are not worked out on this roof, as on a barrel roof. In an IFC file it is a roof slab of type Freeform; its profile, flip and line are kept with it, so it opens again tied to its profile.

## Glazed roof: panes between bars

A roof of glass panes held by bars. It is an option of a roof plane or of a barrel roof.

- On a **roof plane** (four corners at right angles, the first side the eave) tick **Glazed** in **Properties**.
- On a **barrel roof** tick **Glazed** under its shape settings.

Then set **Bars along** and **Bars across** (the spacing from bar to bar: `600 mm` gives a pane about 555 mm wide with 50 mm bars), the **Bar width** and the **Bar depth**. **Panes** lists how many there are, in columns and rows, and the size of each. On a barrel the bars follow the arc and each pane is flat between two bars. In 3D you see through the glass. Up to 400 panes: widen the spacing for more.

The automatic pitched roof does not take glazing; for a conservatory draw a roof plane or use a barrel.

## Draw a roof plane

1. On the level whose walls the plane sits on, open {{ui:Build}} and choose {{ui:Roof plane}}.
2. Type the **Pitch** and, if it isn't the top of the walls, the **Eave height**.
3. Click the corners. The first side you draw is the eave; the plane rises from it towards the rest of the shape. The row also has **Rectangle** (the first side, along the plan's horizontal from your first click, is the eave) and **Pick walls** (the first wall you pick gives the eave), and **Arc** for the next edge, as for [a floor by outline](topic:floors-by-outline-and-ramps).
4. Click the first corner again, double-click, or press {{key:Enter}} to finish. {{key:Esc}} drops the corners.

A roof plane doesn't follow the walls. Pick it on the level above (click inside it) to change its pitch, eave height or thickness, or press {{key:Delete}} to remove it.

### Reshape the outline

With {{ui:Select}}, pick the plane on the level above its walls. Drag a square corner grip or a round edge grip; {{key:Ctrl}} on an edge grip adds a corner, and a clicked corner with {{key:Delete}} removes it. The pitch and the eave height stay, the first side stays the eave and the slope is worked out again from the new outline. A glazed plane stays four corners at right angles: a drag that would break that is refused with the reason. A roof made with {{ui:Roof}} is reshaped as in [Change the outline of a roof made from walls](topic:roofs#change-the-outline-of-a-roof-made-from-walls).

### Draw the outline again

Pick the plane on the level above its walls and press {{ui:Draw the outline again}} in **Properties**. BimCraft goes to the level of the walls and starts the Roof plane tool, with the old outline as a faint line that catches the pointer. **The first edge you draw is the eave** (with **Rectangle**, the side where the old eave was is taken; with **Pick walls**, the first wall you pick). Finish, and the plane has the new outline with the same pitch and eave height, and you are back on the level you came from; one {{ui:Undo}} takes it back.

A new outline is refused, and your sketch kept, when its first edge faces another way than the old eave (more than 45 degrees) or has corners below it, when it crosses itself, or when a glazed plane would no longer be a rectangle. {{key:Esc}} keeps the old outline. A pinned plane is not redrawn.

## Add a dormer

1. Show the level the roof is on.
2. Open {{ui:Build}} and choose {{ui:Dormer}}.
3. In the options row choose **Dormer kind** (**Gable** or **Shed**) and set **Width**, **Front wall** (the height of the front wall from the roof's top to the dormer's eave), **Pitch** and **Overhang**.
4. Click on a roof face where the middle of the dormer's front goes.

BimCraft builds the front wall, two cheek walls and the dormer's roof, and runs it back until it meets the roof. A gable dormer has two planes that meet at a ridge. A shed dormer has one plane, which must be less steep than the roof. The roof below the dormer is cut away. The dormer follows the roof when the walls move.

Pick it to change its kind, width, front wall, pitch or overhang in **Properties**. {{key:Delete}} removes it and closes the roof again. It must fit on one roof face, away from hips, valleys and the ridge, and only roofs made with the {{ui:Roof}} tool take dormers, not roof planes drawn by hand. Not built yet: a window in the dormer's front, and dormers on hand-drawn roof planes.

## What's saved

Roofs are IFC roofs made of one roof slab per plane, gable walls, one fascia member and one soffit covering. A barrel roof is a `BARREL_ROOF` with one arched slab and its end walls; a mansard is a `MANSARD_ROOF` with a slab for every slope. A glazed roof is a plate for every pane and one member holding all the bars. Shape and glazing settings are saved with the roof, so your own file opens again with the same roof. A roof with its own outline keeps the outline's corners with the roof in the file (an older BimCraft keeps them when it saves, but draws the roof from the walls again if it changes it). The roof carries its ridge, hip, valley, eave and rake lengths, and its areas, for takeoffs. A roof plane is an IFC roof with one slab.

:::tip
Undo takes back any roof change in one step, including a preset that changes every wall.
:::

## Shape a flat roof
A flat roof drawn by outline takes shape points and fold lines, for falls in the deck itself: see [Shape the slab](topic:floors-by-outline-and-ramps#shape-the-slab). Sloped roof planes take no shape points.
