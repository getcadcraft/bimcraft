---
title: Number by rule
summary: Give doors, windows, columns and any other class their marks from a pattern, a counting order and a scope. Look at the list first, apply in one step, save the rule and run it again after the plan changed.
section: tasks
order: 35
keywords: number, renumber, mark, marks, door marks, window marks, column marks, pattern, counter, sequence, rule, tag, schedule, room number, grid
---

## What you'll do

Before drawings are issued, number every door after the room it serves, or every column after the grid lines it stands on, in one step. Later, after the plan changed, run the same rule again without losing the numbers already on drawings.

The mark that is written is the element's **Tag**, the same one Properties shows, and the one the door and window schedules and tags read.

## Steps

1. Open **Tools › Number by rule** (or type `NUMBERRULE`). A model must be open.
2. Choose the **Class** (doors, windows, columns, beams, walls, furniture, slabs, or type any other IFC class) and the **Scope**: the whole model, one level, or what is selected.
3. Write the **Pattern**: plain text and pieces in braces. Use **Add a piece** to put one in. A pattern of plain text alone is refused, because every element would get the same mark.
4. Choose the **order to count in** and when the counter starts again.
5. Read the list. It shows every element with its mark now and the new one. A row with a red line gets the same mark as another element (or as an element outside the scope); **Apply** stays off until that is fixed. Click a row to select that element.
6. Press **Apply**. All the marks are written as one change: one Undo takes every one of them back.

## The pieces of a pattern

| Piece | Gives |
|---|---|
| `{counter}` or `{counter 1 1 3}` | A number: start, step, digits (so `{counter 1 1 3}` is 001, 002, 003) |
| `{letter}` / `{LETTER}` | a, b, c … aa, ab (A, B, C) |
| `{level}` | The level's name |
| `{room}` | The number of the room the element serves: the nearest room, within about a meter |
| `{roomTo}` | The number of the room on its other side |
| `{type}` | The element's type name |
| `{grid}` | The nearest grid lines, letter then number, for example B-3 |
| `{prop Pset.Name}` | A property value, for example `{prop Pset_DoorCommon.FireRating}` |

For example `{room}{letter}` gives the door of room 101 the mark 101a and a second door of that room 101b (choose "Whenever the rest of the mark changes" for the counter to start again with each room). `W-{counter 1 1 3}` gives W-001, W-002 and so on.

## Order and restart

- **By level, then left to right and bottom to top**: the lowest level first; on a level, rows from the bottom of the plan up (elements within about half a meter of the same height count as one row), each row left to right.
- **By level, then bottom to top and left to right**: the same with columns.
- **By level, then by a property**: sorted by the property's value.
- The counter can start again on each level, or whenever the rest of the mark changes (each room, each grid line).

## Keep, and like things

- **Keep the marks elements already have that fit the pattern** (on by default): an element whose mark already fits keeps it, and only the others get the next free numbers. Use it when you run a rule again after you drew another door: only the new door is numbered.
- **Like elements share one mark**: elements of one type and size get one number, and a schedule groups them.

## Save a rule

Type a name and press **Save rule**. The rule is kept in the project file; choose it from **Saved rule** to run it again. Delete removes it. Older programs ignore it, and a file without rules opens as it always did.

## Good to know

- Nothing is written until you press Apply.
- Rooms are read from the plan of each level, so `{room}` is empty for an element that is not near a room.
- Not here: marks that renumber by themselves while you draw, numbering of sheets and views, clockwise counting round a room and counting along a drawn path (the order list has the three above).
