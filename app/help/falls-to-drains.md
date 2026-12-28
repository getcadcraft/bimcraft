---
title: Slope a shower floor to its drain
summary: A worked example. Draw a small floor, give its finish a fall to a floor drain or a channel drain, read the thickness and volume, and cut it to see the slope.
section: tasks
order: 31
keywords: fall, falls, slope, drain, floor drain, channel drain, screed, wet room, gully, shower floor, balcony, garage floor, 1:80, tutorial
---

## What you'll do

Give a 2400 × 1800 mm shower floor a finish that falls to a drain. The finish is an element of its own lying on the floor, so the floor under it stays flat. You will see the arrows on the plan, read how thick the finish gets, try a channel drain instead and cut through the floor in 3D.

## Draw the floor

1. Start a new building ([Start a new building](topic:start-a-new-building)). Set **Units** to **Millimeters**.
2. With the plan of a level showing, scroll to zoom in near the origin.
3. Choose {{ui:Floor by outline}}. In the ribbon layout it is on the {{ui:Architecture}} tab, under the small arrow of the {{ui:Build}} group.
4. Click four corners to make a rectangle 2400 wide and 1800 deep, then press {{key:Enter}}. The lengths show beside the pointer as you go.
5. Press {{key:Esc}} to leave the tool, and click the floor's outline to pick it.

## Place the drain

In {{ui:Properties}}, find **Falls**, press **Add a drain** and click the middle of the floor. The plan shows the drain and four arrows, each labelled **1:80**.

Pick the floor again and read the figures under **Falls**: **20** at the drain, **39** at the **Thickest** point (a corner, 1500 from the drain) and a **Volume** of **0.130 m³**.

## Try a channel drain and a limit

1. Press **Remove** beside the drain. With no drain left the finish goes.
2. Press **Add a channel drain** and click the two ends of the left side.
3. Pick the floor. Type **2 %** in **Fall**; it is shown as **1:50**. The whole top is now one plane with one arrow, **68** at the far side.
4. Type **40** in **Limit**. A warning says the finish is thicker than that.

## See the slope

1. Remove the channel drain, add a drain in the middle again and set **Fall** to **1:10**. This is far steeper than you would build; it is only to make the dip easy to see.
2. Switch to {{ui:3D}} and press {{key:X}} for a [section plane](topic:section-plane) (where {{key:X}} goes to the command line, as in the ribbon layout, press {{key:Enter}} too). Choose {{ui:Front}}: the cut passes halfway across the floor, through the drain.
3. Scroll to zoom in. The cut face dips to the drain.
4. Choose {{ui:Off}} in the section bar to take the cut away, and set the fall back to **1:80**.

## Two drains

Add a second drain to any floor and a dash-dot **ridge** line appears where the two meet: each side falls to its own drain. A floor takes up to 12.

## Heights you set

Instead of drains you can type the heights yourself. In **Falls**, press **Heights you set**: the finish becomes flat at the **Edge height** (40 mm to start, 1.5 inches in feet and inches) and the panel shows the ways to shape it. Press **Falls to drains** to go back; the entries of the way you left are kept in the file and come back when you switch again.

1. Type the **Height of the next point**, press **Add a point** and click the floor. The point is a small circle with a cross and its height is written beside it on the plan. Click again for more points; {{key:Esc}} ends. A floor takes up to 60 points.
2. Under **Points** each point has its height box, **Move** (click its new place) and **Remove**.
3. Under **Corner heights** type a height for any corner of the floor, or press **Pick a corner** and click the corner to jump to its box. A corner with no height of its own takes the edge height. Only the triangles at that corner change.
4. **Fold line**, then click two points or corners: the top is a straight crease between them, and no triangle crosses it. A fold line across an opening is cut by the opening. Fold lines may meet at their ends but not cross, and a floor takes up to 80.

### Slope from an edge

To give the whole top an even slope down from one side:

1. Under **Slope from an edge** type the **Fall** ({{ui:1:80}}, or a percentage such as 1.25 %) and the **High edge height**, the height along the side the floor falls away from.
2. Press **Pick an edge** and click near the middle of that edge on the plan.

Every corner height is set in one change, so one {{key:Mod+Z}} takes it back. Each corner gets the high edge height less the fall times its distance square to the line of that edge; a corner behind that line takes the high edge height. The plan shows an arrow square to the edge with the fall on it, and the panel says which edge the heights came from until you type a corner height yourself or stretch the floor. Moving or turning the floor keeps it.

A slope that would take a corner under the **Least thickness**, or a high edge over the **Limit**, is refused in words and nothing changes. On a 4 × 3 m floor, 1:80 from the long side at 60 mm leaves 22.5 mm at the other side.

Points and fold lines you already set are kept, and they bend the even slope where they are. The top is flat triangles between the heights, so a floor with more than four corners, such as an L shape, may need a fold line to keep the slope even: check the plan.

The top passes through every height you set and is flat between them: inside each triangle of the plan mesh the height is the plane through its three corners. Read-outs show the **Thinnest** place and the **Thickest** place (by the name of the point or corner), and the volume. A height can not be lower than the **Least thickness**: the panel names the point and refuses. If the thickest place is over the **Limit**, a warning names it.

A point inside an opening, off the floor, or at the same place as another point or a corner is refused in words. When the floor is moved, turned or mirrored its points and fold lines go with it. When you stretch the outline, a point that is now off the floor is removed (its fold lines with it) and the status line says so; a new corner takes the height of the old surface there.

## What you should see

- The schedule **Floor falls** lists the floor with its drains, fall, thickness, area and volume.
- Each change is one step: {{key:Mod+Z}} takes it back.
- With drains, heights are measured straight to the nearest drain. This is a drawing aid, not a drainage calculation, and the starting fall is our own figure, not from a standard: check the rules where you build.

The settings, what follows the floor and what is not built are in [Floors of any shape](topic:floors-by-outline-and-ramps).

## On a shaped slab
When the slab itself has been shaped ([Shape the slab](topic:floors-by-outline-and-ramps#shape-the-slab)), the finish lies on the shaped top and its heights are measured from it.
