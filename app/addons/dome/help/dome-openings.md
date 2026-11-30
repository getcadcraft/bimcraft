---
title: Dome generator: arched openings, entries, hoods, doors and windows
summary: Give an opening an arched head and straight parallel sides, stand an entry out of the dome with a flat front wall, put a hood over it, and fit a door or window. Two ways to get a door into a dome.
section: tasks
order: 8
keywords: dome, place, pointing, click, awning tool, entry tool, opening, arch, arched, segment, parallel, straight sides, entry, augment, hood, awning, door, window, front wall, fitted, rise
---

## What you'll do

Shape an opening beyond a plain gap, and put a door or window in it.

## Steps

1. Under **Openings**, press **Add an opening** and set its **Angle**, **Width**, **Height** and **Sill** (a door has a sill of 0).
2. Open the opening's fold **More: head, sides, entry, hood, door or window**. Its caret points right when closed and down when open.
3. **Head**: **Flat**, **Half-round arch** or **Segmental arch**. The **Height** is to the top of the arch. **Arch rise** is 0 (automatic: half the width for a half-round arch, a quarter for a segmental one) or your own figure; a rise that leaves less than 100 mm of straight side is refused and says so.
4. **Sides**: **Pointing at the center** (the plain cut) or **Straight, parallel** (two vertical planes a true width apart, on the front of the dome).
5. **Entry stands out**: how far a flat front wall stands out from the dome at the sill. An entry forces straight parallel sides, only works on a door (a sill of 0) and has its own **Entry wall** thickness (0 = the shell's thickness at the base).
6. **Hood stands out** and **Hood thickness**: a band over the head that stands out from the dome; it is ignored when the opening has an entry.
7. **Fitted with**: **Nothing**, **A door** or **A window**, with **Fitted width** and **Fitted height** (empty = starting figures, not from any standard). Without an entry the door or window is the opening's own size; in an entry's front wall it is the figure you type or the starting one.
8. Read the table of first estimates under the opening forces: the stress round each opening and the frame force, with the same notice.

## Place an entry or an awning by pointing

1. Under **Openings**, press **Place an entry** (it has a front wall, so a door or window can go in it) or **Place an awning** (a hood over an opening, with no front wall).
2. Choose where to pick: the **Plan drawing**, the **3D** picture, or, in BimCraft once the dome is placed, **The model's plan**.
3. **First click:** the point on the shell where it starts. This sets the direction it faces.
4. **Second click:** the width. It is twice the distance from the pointer to the line you picked.
5. **Third click:** how far it stands out from the shell: an entry's flat front measured from the shell at the floor, an awning measured over the head at its crown. The entry or awning is made at this click.
6. The outline follows the pointer before each click. Each figure also has a box: type it and press Enter, and press **Add it** when all three are set. In the model's plan you can type in the plan's own box. Esc or **Cancel** stops without adding.
7. **Opening height**, **Sill above the floor** (awnings; 0 makes it a doorway, above 0 a window) and **Head** (flat, half-round arch or segmental arch) are boxes. They begin at our starting figures (2.4 m for an entry, 2.1 m for an awning, sill 0, half-round arch; lower on a small dome). These are not from a standard.
8. It is now an ordinary opening in the list below, open at **More**. Change any figure there, or take it out with its cross.
9. Press **Place in the model** to bring the model up to date. A pick on the model's plan does this for you. Then put a door or window in an entry's front wall with BimCraft's own **Door** and **Window** tools.

Placing a dome again keeps a front wall, and the doors and windows you put in it, as long as that wall comes out exactly the same (its place, width, height, shape and thickness). If you change or remove the entry, its old wall and what you put in it go with it, and the line after placing says how many.

If an entry or awning cannot be made where you pointed (too tall for the dome, on top of another opening, too wide), nothing is added and the generator's own reason is shown. A ring-shaped dome takes arched and segmental heads and frames, but no entry or awning.

In 3D the first click is on the shell itself; it takes the direction of that point, and the height still comes from the box. The second and third clicks are read on the level the figure is measured at, so turn the view until you look down on it a little. Dragging turns the view and does not pick.

## Two ways to get a door into a dome

1. Set the opening's **Fitted with** to **A door** and press **Place in the model** in BimCraft: the generator writes a door element that fills the opening and shows in the door schedule.
2. Give the opening an **Entry stands out**, press **Place in the model**, then choose BimCraft's **Door** tool and click the entry's front wall. The front wall is one of BimCraft's own walls, so the tool hangs on it the ordinary way. **Remove the dome** takes the front wall out, and a door you added to it with it.

## What you should see

- The plan shows the entry's walls, the front wall, the foam line, the hood and a door's swing; the sheet has a "Section through opening" for each opening that has an arch, entry, hood or fitting.
- In ModelCraft, CadCraft's 3D tab and the 3D preview the entry, front wall, hood, door and window are bodies like every other part.

## What is and is not covered

- A door or window in an entry's front wall follows the opening's head: an arched opening gets an arched door of the door's own width and height, with two spandrels of concrete filling the wall between BimCraft's rectangular opening and the arch. The front wall has its own foam and membrane plates; they are counted in the elements, with no row of their own in the quantity table. The dome's foam and membrane lose the band the entry passes through, and the result says how much.
- An entry works only on a door opening. A ring-shaped dome makes arched, segmental and flat heads and frames but not entries, hoods, parallel sides or a door or window element; its heads are cut flat to the crown and the two spandrels over the arch are given back as meshes.
- Bending round an opening: stress round it (Kirsch), the frame force and, for a flat head only, the head as a straight fixed beam. The curved head is not estimated.
- A fine build with four arched openings and two entries takes about 1 s (round) to 1.6 s (oval); the exact build runs in the background (a Worker) so typing stays smooth. While it runs the panel says **Refining**: the figures and drawing under it are from your last change (the first time, a plain round dome of your size), and they update on their own when the build finishes. Where a browser gives no Workers, the build runs on the page as before, coarse while you type and exact after.
- Only BimCraft writes the entry's front wall as a wall of its own. IFC2X3 files written through BimCraft's own writer were checked for the new meshes; the dome's own IFC file is IFC4 or 4.3, not IFC2X3.

## Pick an opening up again and move it

An opening is not fixed where you placed it. **Click it in the drawing** (the panel's plan, or the plan in the step window) and the same card as when you placed it comes up, titled **Move opening n**; its row in the list is marked.

- **Drag the opening** round the shell: a live outline follows the pointer, and letting go puts it there.
- **Drag a round grip** at one of its two sides to change its width.
- The figures in the card can be typed instead; each one is taken and checked at once. The opening is checked as when you placed it: if it would overlap another opening or the dome cannot take it, it stays where it was and the line says why.
- On a plan that does not drag (the model's own plan in BimCraft) the first click picks an opening up and the next click puts it down.
- **Escape** ends it. **Remove this opening** asks first. The row's own move button (the arrows) does the same as clicking in the drawing. Each move is one change to the design's own list.

## An opening on a floor

Each opening has a **Floor** box: the ground floor, or one of the design's floors. Its sill is then measured from the top of that floor, and a door stands on it. The plan, the sections, the 3D picture, the quantities and the checks follow. An opening on a floor that the design does not have is left out, with a line.

An **entry** needs the ground for its flat front wall, and a floor does not reach out past the shell, so on a floor the entry becomes an **awning** (a hood over the opening): choose Floor 1 in the placing card and the entry turns into an awning. In BimCraft's own plan the tool follows the level you are working on: placing on the first-floor plan puts the awning on the first floor.

## Next

- [The dome in a BimCraft model](topic:dome-bimcraft)
- [Shapes, plans and joined domes](topic:dome-shapes)
