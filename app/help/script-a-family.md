---
title: Make a shelf family from a script
summary: A worked example in the lab: write a short Lua script that builds a shelf unit, give it values and drag handles, place it at several sizes and reshape it on the drawing.
section: tasks
order: 39
keywords: script family, scripted family, families from a script, lua, python, tutorial, shelf, loop, handle, parametric family
---

## What you'll make

A shelf unit whose number of shelves, width, height and back panel you set on each element, with handles to drag its width and height. In the lab. It takes about ten minutes. For every tool and limit see [Edit a family](topic:family-editor).

## Add the scripting add-on

Open Settings, {{ui:Add-ons}}, and add **Python scripting**. It runs Lua as well.

## Start the family

1. Open a model, or start a new one with one level.
2. Choose {{ui:Build}} › {{ui:Families…}}, then {{ui:New family}}. Name it `Shelf unit` and pick furniture as its kind.
3. In the editor choose the {{ui:Script}} tab and press {{ui:Start from a script}}. A shelf unit with three shelves appears in the preview.

## Change the script

Replace the text with this, then press {{ui:Run}}:

```
-- input width = 900 in 600..1500
-- input depth = 300 in 200..600
-- input height = 1800 in 600..2400
-- input shelves = 3 in 1..12 integer
-- input back = true yesno
-- handle width at (width, 0, height / 2) along x
-- handle height at (width / 2, 0, height) along z

local t = 18
material("wood")
box(0, 0, 0, t, depth, height)                      -- left side
box(width - t, 0, 0, width, depth, height)          -- right side
box(t, 0, 0, width - t, depth, t)                   -- bottom
box(t, 0, height - t, width - t, depth, height)     -- top
for i = 1, shelves do
  local z = i * (height - t) / (shelves + 1)
  box(t, 0, z, width - t, depth, z + t)
end
if back then
  box(t, depth - 6, t, width - t, depth, height - t)
end
```

The comment lines at the top are what a person can change on an element. The loop draws as many shelves as `shelves` says, and the last lines add the back only when `back` is ticked. Press {{ui:Save the family}}.

## Place it

Place the family two or three times in the plan, a little apart, then press {{key:Esc}}.

## Set the values on one element

Pick one shelf unit. In Properties set {{ui:shelves}} to `5` and {{ui:height}} to `2200`. Only that element changes, and each change is one undo step.

## Drag the handles

Pick a unit in the plan and drag the width handle: the new outline follows while you drag. Switch to 3D, pick a unit and drag the upward handle to make it taller; the shape is rebuilt when you let go. One Undo puts it back.

## If something goes wrong

- A mistake in the script is reported with its line number, and the family keeps what it had.
- A script that runs too long is stopped and nothing changes.
- Without the add-on, placed units keep their shape but cannot take new values.
