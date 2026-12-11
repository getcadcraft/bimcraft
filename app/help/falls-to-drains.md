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

## What you should see

- The schedule **Floor falls** lists the floor with its drains, fall, thickness, area and volume.
- Each change is one step: {{key:Mod+Z}} takes it back.
- Heights are measured straight to the nearest drain. This is a drawing aid, not a drainage calculation, and the starting fall is our own figure, not from a standard: check the rules where you build.

The settings, what follows the floor and what is not built are in [Floors of any shape](topic:floors-by-outline-and-ramps).
