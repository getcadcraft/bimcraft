---
title: Stairs and railings
summary: Draw straight, L, U and winder stairs that size their risers and treads from the floor-to-floor height, with handrails and balusters and the stairwell cut in the floor above; draw guardrails and half walls along decks, around openings and between spaces; make guards and handrails from a railing type and save your own.
section: tasks
order: 23
keywords: riser number, riser numbers, number risers, tread tag, tag tread, step number, going, railing type, save as type, glass railing, glass guard, cable railing, mesh infill, handrail bracket, deck rail, half wall, pony wall, knee wall, room divider, half height wall, cap, up a rise, platform, split level, stage, step up, raised floor, steel stair, stringer, grating, chequer plate, fence, pickets, fence type, spiral, round stair, stair, stairs, staircase, flight, riser, tread, landing, winder, L stair, U stair, switchback, handrail, guardrail, guard, railing, baluster, spindle, newel, post, stairwell, headroom, deck, balcony
---

## What you'll do

Add stairs between levels and railings where people need them. A stair works out its own steps from the height between the levels, keeps them within the usual residential limits, puts handrails on its open sides and cuts its stairwell in the floor above.

## Draw a stair

1. On the level the stair starts from, turn on {{ui:Draw}} and choose {{ui:Stair}} (in the **Stairs and ramps** menu of the Draw group: Stair and Ramp share one menu, both unchanged).
2. Choose the kind — **Straight**, **L with a landing**, **U with a landing**, **L with winders**, **Spiral** or **Curved** (each has its own section below; **Steel** is in its own section too) — which way it **turns**, its **width** and where its **handrails** go.
3. Click where the stair starts: the middle of the front edge of the bottom step.
4. Move the pointer the way the stair goes up; the steps follow it, with the number of risers and treads. It snaps to the walls and to 15° steps; hold {{key:Shift}} to keep it square.
5. Click. {{key:Esc}} starts again.

## Climb a platform, a split level or a stage

A stair normally climbs from its level to the level above. To climb a height of your own, with no level changed, set **Top** to **Up a rise** in the row under the tools and type the **Rise** (2 ft for a platform, say). The risers are worked out from that rise exactly as they are from a floor-to-floor height, and the treads follow; the preview says how many. A stair up a rise does not follow the level above when it moves and cuts no stairwell, and its **Properties** have the same **Top** and **Rise** boxes, so you can change a stair either way later. **Up a rise** works for the Straight, L, U and Spiral kinds; the Steel kind (and the box) keeps using the levels. L with winders needs at least six risers: on a short rise it says so, and you choose a straight stair or a taller rise.

## Draw a spiral stair

1. Choose {{ui:Stair}} in the **Stairs and ramps** menu of the Draw group, then choose **Spiral** as the kind.
2. Set **Turn**, which way it winds going up (left is anticlockwise).
3. Click the center of its post.
4. Click the way the bottom tread points.

It starts 30" wide (the tread, from the post to the outside), with a 4½" post. The risers are worked out from the floor-to-floor height, at most 9½" by default. Treads are 7½" deep on the walk line, 12" out from the post. The handrail runs on the outside.

In **Properties** a spiral stair adds **Center post**, its diameter. The **Tread** field is measured on the walk line. Its checks are labeled defaults for spiral stairs: 26" clear width, at least 6¾" of tread on the walk line, risers at most 9½" and handrails 34"–38". They are not engineering; the building official decides.

## Draw a curved stair

A curved stair sweeps along an arc without winding round a post. It is a quicker, checked way to draw what a sketched stair can also follow.

1. Choose {{ui:Stair}} in the **Stairs and ramps** menu of the Draw group, then choose **Curved** as the kind, and set its **width** and where its **handrails** go.
2. Click where it starts: a point on the **walk line**, in the middle of the bottom step's front edge.
3. Click a point on the walk line part of the way round.
4. Click where it ends. The steps follow the pointer, with the number of risers and treads.

The three points make a circle, and the stair runs along it from the first point through the second to the third, so it can turn left or right. The walk line is 12" out from the inner edge, the same rule as for a spiral stair, and the stair is as wide as you set outward from the inner edge. The risers are worked out from the floor-to-floor height as for the other kinds. The walk line is cut into equal steps, so each tread tapers: it is narrower at the inner edge than on the walk line. Handrails follow both edges. If the walk line is within 12" of the center, the arc is refused: make it wider.

In **Properties** a curved stair shows the **going on the walk line**, the **going at the narrow end** and the **inner radius**, and has **Landing after risers**: a level landing, two steps wide, after that many risers (0 for none). The going on the walk line is checked against the rule set you have ticked, like any stair. The narrow end is checked against the least tread of a spiral stair, 6¾". **Check design** lists a tighter arc than that as a narrow end. Both are labeled defaults, not engineering; your building official decides what applies. A curved stair is saved as an IFC stair of the curved run type, its flights as curved flights.

Untested: a curved stair with winders, and with very tight curves and railings.

## How a stair is built

Select a stair and choose **Built as** in **Properties**. It is there for every kind except **Spiral** and **Steel**.

- **Solid steps** is the stair as it has always been drawn: each step a block one riser deep.
- **Folded plate** makes tread and riser one plate of the **plate thickness** you type (150 mm to start). The underside follows the steps, so a section shows a stepped underside and the plate the same thickness everywhere. A plate that is thick against the going and the riser holds more material than the solid steps: with a 254 mm going and 178 mm riser the plate is lighter only under about 105 mm.
- **Cantilevered treads** makes separate treads with open risers and no waist, each the **tread thickness** you type (60 mm to start). Choose the **wall side** (left or right, seen walking up) and **how far a tread goes into the wall**, which is for the drawing only. Properties shows the **open gap between treads**. In plan the stair is drawn as before.

- **Stringers** (straight, L and U stairs with a landing) builds a board along each side of every flight, the **stringer thickness** you type (50 mm to start) and its **stringer depth** under the treads (250 mm), with a 40 mm tread board on top and, unless you tick **Open**, a 20 mm riser board at the front of each tread. A landing is framed by a band of the same depth. The plan draws the stringers at their thickness; a section shows the stepped board and the treads; the volume in a schedule changes with thickness, depth and open risers. Stringers are not offered for a stair with winders, a spiral or a curved stair, and the Assistant refuses them there in words. The stringer stair here is separate from the steel stair generator, which has its own stringers.

Changing the mode makes the stair again with that mode's own thickness, unless you typed one. Plan, section, 3D, the stairwell and the IFC file follow. The steps are IFC stair flights as before; a cantilevered stair is a flight of separate steps.

Each flight and landing carries its **volume** as a standard IFC quantity, so a query such as `select sum volume from stair` lists it; a cantilevered tread's volume includes the part inside the wall. A stair made before this gets the figure the next time it is changed.

**Check design** lists a cantilevered stair with treads that have no wall on their side, and says how many. A rule set can limit the open gap between treads: a ticked pack that has such a rule is checked against it, a pack without one is not (no figure of ours is used). Untested: winders, tight curves and railings together with these build-ups.

## U stairs with winders

On a **U** stair, **Turn** in **Properties** is **Landing** (as before) or **Winders**: two quarter turns of three winders each, with the flights side by side (the **gap** between them is kept in the last winder of the first turn). Each quarter turn fans between the outer corner and a core of 9" (a third of the width at most) at the inside, so each narrow end is 6" along the inside edge, and the inside is open like the well between the flights. It needs at least 9 risers; with fewer it says so. The top riser lands on the floor above like any stair. Properties shows the **going on the walk line** (measured 12" from the narrow end along the line you walk, through the corner for the middle winder) and the **narrow end**; **Check design** lists winders with a going under the ticked rule set's tread, or a narrow end under 6", and says how to fix it (wider stair or a landing). The stairwell and the handrails follow the winders. The IFC file says half winding stair with winder flights, and Turn is saved as **UTurn** in the stair's own property set. An older file opens as before (Turn: Landing). The Assistant's stair add takes `u_turn` and `built` (`stringers`, with `stringer_thickness`, `stringer_depth` and `open_risers`).

Untested: winders together with a floor opening that is not a plain rectangle, and railings seen from a section.

## How the steps are worked out

The height between the level's floor and the level above is split into equal risers no higher than 7¾", and each tread is 10" deep (both can be changed in **Properties**). A landing counts as one step; winders are three steps fanned around the inside corner. Change a level's height and every stair that climbs to the level above is worked out again; a stair that goes **up a rise** keeps its rise.

:::warning
7¾" risers, 10" treads, 36" width, 6'-8" headroom and 34"–38" handrails are labeled defaults after the usual residential code, not engineering. **Properties** says which are met; your building official decides what applies.
:::

## Change a stair

Pick it (click it on the plan or in the 3D view) and change in **Properties**: its kind and turn, width, highest riser, tread depth, handrails and their height, and **Cut the floor above** for the stairwell. The risers and treads it ended up with are shown underneath.

## A stair whose foot ends on the ground

A porch or garden stair can come down to the site's ground, wherever it is. Pick the stair and in **Properties** set {{ui:Bottom}} to {{ui:On the ground}} ({{ui:At the level}} is the usual stair).

- The top of the stair stays where it is. The foot moves along the stair's line: steps are added going down until the ground under the front of the lowest tread is within one riser of it. All risers are equal and no higher than the highest riser; the count and the riser height in Properties show the result.
- A straight stair grows or shrinks as a whole. An L or U stair keeps the flight above the turn, and the lower flight grows or shrinks; winders keep their three treads at the turn.
- The stair's bottom can then be below or above its level's floor. Plans, sections and the IFC file place it there.
- When the ground or a pad changes, the foot is found again in the same undo step. It is also found again when the stair is moved or copied, or a level's height changes.
- When the ground rises so far that the stair would need fewer steps than its shape can have, it keeps that least number (two risers for a straight stair; more for an L, U or winder stair), each at least 100 mm high, and Problems says it is buried. With no ground under the foot it is built to its level as usual, and Problems says so.
- Back to {{ui:At the level}} gives the stair you had, with the same start and count.
- A spiral or curved stair cannot use this: the choice is greyed out, with the reason under it. A steel stair from the generator has no {{ui:Bottom}} choice.

## Show on levels: which plans show a stair

A stair is shown on the level it starts on and on the level it arrives at. To choose, pick the stair and use **Show on levels** in Properties: **Usual (home and arrival levels)**, **Every level it passes**, **Home level only**, or **Chosen levels** with a tick for each level it reaches. **Drawn there as** is **Lighter**, **Cut** or **Outline only**; left at **Usual**, the arrival level keeps its normal stair symbol and other levels are drawn lighter. Only a stair drawn normally or as **Cut** can be clicked on another level. A stair has no type, so the choice is made for each stair. It is saved in the IFC file.

## Check stairs

With the {{ui:Building regulations}} add-on on, {{ui:Check stairs}} lists every stair of the model in one table. Open it from the {{ui:Regulations}} tab or from the row of options of the {{ui:Stair}} tool. The line at the top names the pack and its edition.

Each stair shows its riser, going, width, pitch, 2R + G (twice the riser plus the going), headroom and landing, and handrail or flight where the pack has such a rule. Under each figure is the limit and one of {{ui:meets}}, {{ui:fails}} or {{ui:not in this pack}}. The headroom is the least clear height over the steps, up to the floors and ceilings above. With no pack ticked the table uses BimCraft's built-in limits and says so. With several packs ticked it uses the strictest limit.

- Click a row to select the stair and zoom to it.
- {{ui:Select failing}} selects every stair with at least one figure that fails.
- {{ui:Fit to the rules}} works on the selected stairs. It changes the number of risers, the going and, when the stair is narrower than the least width of the ticked rules, the width: it takes the fewest risers that meet the riser, going, pitch and 2R + G rules. The whole change is one Undo step. A stair can become longer, but not run into a wall it does not touch now; when there is no room, the stair is left as it is and the line under the buttons says why. A narrow straight, L, U or winder stair is widened to the least width: to its free side when a wall is close on the other, evenly about its centre line when both are free; it never grows into a wall it does not touch now, and when there is no room to widen the stair is left as it is. Railings and the opening in the slab follow, as when you change the width in Properties. Spiral and curved stairs are not widened. Headroom, landing and handrail are not changed.

A spiral stair is listed with its going measured on the walking line, and is judged by the pack's general stair rules; the place may allow a spiral other sizes. A stair that was not made with the Stair tool (from another program, or the steel stair generator) is listed as not checked. The list advises: it never stops you drawing or saving.

## How stairs are drawn in a view

One stair can be drawn to suit each view: a footprint with an arrow on a 1:200 overview, nosings, the dashed part above the cut and the stringers on a 1:20 detail. Open the view's settings (the sliders next to its row in the plan list) and choose under **Stairs in this view**:

- **Outline**: the footprint and the arrow.
- **Simple**: the treads (the ones above the cut dashed), the arrow and a break line where the cut passes through the stair.
- **Full**: the same, with a nosing line on every tread, stringers along the flights and the railing's lines.
- **By scale**: outline at 1:200 and smaller, simple from 1:75 to 1:200, full below 1:75. A view with no scale of its own keeps the stairs exactly as they were drawn before you chose anything.

Under the choice, **Tread numbers** can be none, every tread, every fifth or the first and last; **Text beside the arrow** prints UP; **Break line** and **Part above the cut, dashed** can be ticked off. The setting is kept with the view, in a duplicate of it, in a view template and in the file; a project saved before this existed opens with **By scale**. Plans on sheets, PDF and DXF show what the view shows. A stair read from another program as one plain solid has no treads to draw from: it stays as the model draws it, and the settings say how many there are. Spiral, winder and sketched stairs draw their treads and footprint in Full but no nosings or stringers.

### Riser numbers and a tread tag

In the lab. A section, an elevation or a plan can say which step is which. A step's number is the number of its riser, counted from the foot of the whole stair, the same as the plan's tread numbers: a stair of 16 risers has steps 1 to 16, and the 16th riser is the one up onto the floor above. On a stair with a landing or winders the count carries straight on.

**Number risers** (in an elevation or a section):

1. Open the elevation or section (see [Edit in elevations and sections](topic:edit-in-elevations)) and choose {{ui:Number risers}} on its bar.
2. Under **Number**, pick {{ui:Every riser}}, {{ui:Every fifth}} or {{ui:First and last}}.
3. Click the stair. The numbers stand beside the risers. One {{ui:Undo}} takes the whole change back.

Choosing again for the same stair in the same view changes its numbers to match the new choice; numbers that stay keep the place you dragged them to. A step you have tagged yourself is left as it is.

**Tag tread** (one step):

1. In an elevation or a section choose {{ui:Tag tread}} on its bar. On a plan choose {{ui:Annotate}} and {{ui:Tag tread}}.
2. Tick {{ui:Tread depth (going)}} and {{ui:Riser height}} if the label should show them, in the project's units: for example `7, 11", 7 1/8"`.
3. Click the step. On a plan click its tread; the last riser has no tread, so tag it in a section or an elevation. On a plan you can tag the stairs of the level and the ones that arrive on it.

A number or a tag is an ordinary mark: with Select, drag it, tick or untick the tread depth and riser height, change its shape or leader, or press {{key:Delete}}. It belongs to its step, so it follows the stair: change the stair to 18 risers and the tag on step 7 is still on step 7, with the new sizes. New risers are not numbered by themselves; use {{ui:Number risers}} again. If the step or the whole stair is gone, the mark reads **?** where it last stood when it was saved; delete it. A mark that the view hides (behind a nearer wall, or beyond a section's depth) is not drawn. The marks are on the sheets that show the view, and in their PDF, DXF and DWG.

Spiral, winder and curved stairs are numbered along the climb in the same way; in an elevation or a section their numbers can sit close together or on top of each other, so drag the ones that do. On a section a number can also cross the balusters of the railing; drag it clear. {{ui:Tag like this one}} and {{ui:Tag all untagged}} leave stair steps alone.

Limits. Steps can be numbered on stairs made with the {{ui:Stair}} tool; a steel stair from the generator and a stair from another program cannot. So far this has been tried in a browser with a straight stair in feet and inches: L, U, winder, spiral and curved stairs, metric units and DWG have not been tried.

## The stairwell

You draw the stair; the opening above it is worked out for you. Where a floor of the level the stair climbs to leaves less than 6'-8" of headroom over the steps, that floor is cut. It works on a floor made with {{ui:Floor}} and on a floor drawn by its outline, whether the floor was there first or is drawn afterwards. The cut follows every change to the stair or the floor and goes away when the stair is deleted. Untick **Cut the floor above** in {{ui:Properties}} to leave the floors whole. Flat roofs are not cut, and a stair that goes **up a rise** cuts nothing.

## Draw a railing

1. Open {{ui:Build}} and choose {{ui:Rail or half wall}}.
2. Choose **Guardrail** (36" high) or **Handrail** and its height.
3. Click along the edge — a deck, a balcony, around a stairwell — and double-click or press {{key:Enter}} to finish.

With no type, a railing gets posts at its ends and corners and balusters with gaps under 4". Pick one to change its type, height or how far above the floor it starts, and, with no type, its kind.

### Railing types

Railing types are in the lab version of BimCraft.

A railing type says how a guard or handrail is made: height, top rail (size and square or round), post size and spacing, what stands between the posts (balusters, glass or other panels, mesh panels, cables or horizontal rails) and the materials. A handrail type has a rail on wall brackets and no posts.

1. In the tool's options row, choose a type from the list beside {{ui:Height}}. The list shows the types **In this file**, in **My objects**, kept in **This browser** and in the **Library** (Types, Barriers: guard, balustrade and handrail types). **From a Library item file…** reads a type you saved as a file.
2. The kind and height follow the type. You can still type another height. Choosing another kind drops the type.
3. Draw the path. The plan shows posts, panels, balusters and brackets, and 3D builds them.

To change the type of a railing you have drawn, pick it and choose another {{ui:Type}} in {{ui:Properties}}; one {{ui:Undo}} puts it back. Choosing **No type** gives the plain square posts and balusters again. The fields below the type (infill, sizes, spacing, material, wall side) change **only the railing you picked**; the type stays as it was. Choosing another infill starts it at that infill's usual size and material. {{ui:Post spacing}} 0 puts posts at the ends and corners only. Posts stand at equal spacing no wider than the type's along each straight stretch.

### Save as type

Pick a railing, type a name under {{ui:Type name}} and choose {{ui:Save as type}}. Its settings become a type in this file and the railing is now of that type. The type is also kept in **My objects** when you are signed in on the {{ui:Library}} tab; otherwise it is kept in this browser only, and the message says which. Saving again under the same name in My objects makes a new version of your type. Railings already drawn do not change.

The IFC file keeps each type as a railing type (IfcRailingType, property set {{ui:CadCraft_RailingType}}), so an opened file still shows it under **In this file**. The railing's quantities in {{ui:CadCraft_RailingQuantities}} count posts, balusters, panels and their area, rails or cables and brackets.

Types apply to guardrails and handrails drawn along a path of straight stretches: the {{ui:Arc}} and {{ui:Curve}} paths are for fences, and the rails a stair makes take no type. Road guardrail types in the Library are not used. Sizes a type does not give are our starting figures, not a code requirement, and nothing here checks that a railing is strong or high enough. Not tried yet: a drawn {{ui:Rail section}} on a railing that has a type, and reading a type from a file in the browser.

**Try it: a deck guard.** Choose {{ui:Rail or half wall}} with the kind {{ui:Guardrail}}, choose the glass panel guard from the **Library** list, click the corners of an L-shaped deck edge and press {{key:Enter}}. Pick the railing and choose the baluster guard under {{ui:Type}}: the panels become balusters. Type **Deck rail** under {{ui:Type name}} and choose {{ui:Save as type}}. In another building the type is offered under **My objects** when you are signed in on the {{ui:Library}} tab, or under **This browser** if it was kept there.

## Draw a half wall

A half wall separates spaces the way a rail does, and it is drawn the same way.

1. Open {{ui:Build}}, choose {{ui:Rail or half wall}} and set the kind to **Half wall**.
2. Type its **Height** and **Thickness**. Leave **Cap** ticked for a cap on top. Tick **Bounds rooms** only if the half wall should split a room into two.
3. Click along its path and double-click, or press {{key:Enter}}.

It starts 36" high and 4½" thick, with a 1½" cap standing out ¾" each side. These are starting figures of ours, not from a standard: type your own. A half wall is a real wall: it is in the wall schedule, the quantities and the IFC file, and you can pick it, move it, trim it and change its height and thickness in {{ui:Properties}} like any wall. Its {{ui:Properties}} add **Bounds rooms**, **Cap**, **Cap thickness** and **Cap overhang each side**; these apply to every stretch drawn in the same path. The cap stays on the wall when the wall changes and is deleted with it. Where an end of the path starts at the end of a full-height wall, that end is left square, so the tall wall keeps its corner.

A path you draw is made of one wall for each straight stretch, so height and thickness are changed stretch by stretch (pick several to change their height together). The cap is a separate part: it is not mitered at corners, where two caps overlap. Nothing here says that a half wall is a guard that is strong or high enough.

## Draw a fence

Choose **Fence** in the same Rail or half wall tool, set its height (1800 mm to start with) and its style (**Panels**, **Rails** or **Pickets**), click along the line of the fence and press {{key:Enter}}.

- The fence gets a post at each end and each corner, and a post at most every 2.4 m between them. A panel fence has a panel between posts; a rail fence has two rails; a picket fence has pickets between two rails. These sizes are usual choices, not a code requirement: local rules limit a fence's height.
- Each part is its own element: posts, rails and pickets are IFC members, each panel an IFC railing. Every part carries the property set {{ui:CadCraft_Fence}} (the fence's name, the part and the type). The whole fence is one undo step.
- **Fence type from the Library (Types, Barriers)** takes a fence type's style, height, post spacing and rails. Fence types are Library Types in the category Barriers with the sub-type fence. Choose one the Library lists, or **From a Library item file…** to read a fence type you saved from the Library. While a type is chosen its height is used, not the height field. Guard, balustrade and handrail types are used by the **Guardrail** and **Handrail** kinds (see **Railing types** under Draw a railing); road guardrail types are not used by the Railing tool.
- **On sloping ground** choose {{ui:Follows the slope}} (each panel runs parallel to the ground between its posts) or {{ui:Stepped}} (each panel is level and steps down). When the model has the site's ground, the posts stand on the finished ground and the fence is made again when the ground changes; with no ground the fence stands on the level, as before. A gap under a panel over the limit, or ground above a panel's bottom, is listed in Problems. See [The site's ground, the building pad and paving](topic:terrain).
- **Path: Line, Arc or Curve.** With {{ui:Arc}}, click the start, then a point the arc passes through, then its end. For an arc of a known radius, enter it in the {{ui:Radius}} box (empty it to go back to three points), click the start, click the end, then click the side the arc bulges to (the shorter way round is drawn). Switch back to {{ui:Line}} for the next straight part. With {{ui:Curve}}, click three points or more and the fence bends smoothly through them. Posts stand at equal spacing measured along the curve. A panel fence has straight panels between the posts (the spacing is made shorter on a tight curve so a panel stays close to it); a rail fence has its rails bent to the curve and its pickets stand along it.
- **Reshape a placed fence.** Pick any part of a fence you drew with this build. It shows a square grip at each end and corner, a round grip in the middle of an arc and a **+** grip in the middle of a straight part. Drag a square grip to move that point, drag the round grip to bend the arc, drag a **+** to make a new corner. Click a corner and press {{key:Delete}}, or right-click it and choose {{ui:Delete corner}}, to remove it. The posts, panels and pickets are laid out again; each drag is one undo step. A gate keeps its distance from the start of its straight part; a change that leaves it no room is refused with the reason. A fence drawn before this feature has no grips: draw it again.
- **Gates** stand on straight parts only. A drag that would leave a gate without a straight part is refused, and the message says why. A gate keeps its distance from the start of the fence.
- **Length and counts for schedules.** The first part of each fence carries {{ui:Length}} (along the line, curves included), {{ui:Posts}}, {{ui:Panels}} and {{ui:Gates}} in {{ui:CadCraft_Fence}}.
- Not built: gates drawn here (the generator in CivilCraft lays them out), curved glass panels. Curved fences on steep ground have not been tried.

## Draw a steel stair

1. Choose {{ui:Stair}} in the **Stairs and ramps** menu of the Draw group, then choose **Steel (generator)** as the kind.
2. Choose the **Rule set** that limits the rise and going, the **Tread** (folded plate, chequer plate or grating), the width and where the rails go.
3. Click the middle of the bottom of the stair, then click the way it goes up.

The steel stair generator (the same one DetailCraft uses) works out the risers and going from the floor-to-floor height and the rule set, and adds a landing where the rule set limits a flight's rise. The stair is one IFC stair whose body holds every part: stringers, treads, landing frames, posts, rails and balusters. Its property set {{ui:CadCraft_SteelStair}} keeps the stair's settings, the rule set, the steel weight and the rule values that were not read in the regulation's own text.

:::warning
The rule sets limit the shape of the stair only; nothing is checked for strength. Some values in them were taken from guides or remembered, not read in the regulation, and the property set lists them. Shop drawings, end cuts and holes are made in DetailCraft.
:::

## What's saved

A stair is saved as an IFC stair made of stair flights (with their risers, treads, riser height and tread length), landings, winders and handrails; the stairwell is an opening in the floor slab above. Railings are IFC railings with their length and their number of balusters and posts.

## A drawn profile for the rail

Select a railing and pick a profile you drew in {{ui:Rail section}} in Properties: the rail takes that section and follows later edits of the profile. See [Profiles and sweeps](topic:profiles-and-sweeps).
