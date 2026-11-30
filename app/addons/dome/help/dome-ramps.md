---
title: Dome generator: raised and sunk floors, ramps, guards and handrails
summary: Lift a part of the floor (an entry platform) or sink a part (a pit, a dropped floor), put steps, a ramp or a curved ramp to it, run a ramp round the inside of the dome from one floor to the next (a gap, a wider deck or a deck that widens as it climbs), across joined domes and round a ring, and add guards and handrails whose heights are yours. What BimCraft's own tools do for the same job comes first, with when to use which.
section: tasks
order: 9
keywords: dome, raised floor, sunk floor, pit, dropped floor, platform, entry, step down, steps, ramp, ramp round the wall, perimeter ramp, widening ramp, wider ramp, curved ramp, spiral, slope, 1:12, landing, headroom, guard, handrail, rail, joined domes, ring, second floor, elevation, riser, going
---

## What BimCraft's own tools do today

This is what you click in BimCraft, with its own tools, for a dome home with an entry a couple of feet above the main room. It was tried in the lab build (the Stair tool's rise and the curved Ramp came with 0.12.1).

- **A part of the floor raised a couple of feet.** Build, Floor by outline. In its options set Kind (Concrete slab), Use (Floor), Thick (the slab) and Top (the top above the level; type 2 ft). Click the corners of the part, and close the outline on the first corner. You get a slab of that thickness with its top 2 ft above the level; the room's own floor stays under it. It is a slab, not a block of fill.
- **A step or a short stair up to it.** Build, Stair. In its options set Top to Up a rise and Rise to 2 ft, then click where the bottom step is and the way up: it makes 4 risers of 6 in and 3 treads, and no level is changed (with Top at To the level above it sizes the risers from the floor-to-floor height, as before). In its Properties the same Top and Rise boxes change it later. This works for the Straight, L, U and Spiral kinds.
- **A straight ramp down from it.** Build, Ramp. In its options set Shape to Straight, W (the width), Top to Up a rise, Rise to 2 ft, Set by to Slope and Slope to 1:12. Click the foot of the ramp, then the way up: it draws a straight ramp, one flight at 1:12, 24 ft long for a 2 ft rise, with the arrow UP 1:12. A longer rise is split into flights with a landing between (1:12 and the landings are BimCraft's planning values, not a code).
- **A ramp that curves round, with BimCraft's own tool.** Build, Ramp, Shape Curved. Choose Way round (Where I click, Counter-clockwise or Clockwise), Top (To the level above or Up a rise) and Set by (Slope, or Angle swept). Click the centre of the curve, then the foot of the ramp (its distance from the centre is the radius of the centre line), then the way round. It draws a helical ramp with landings, with the arrow UP along the centre line; the slope is the centre line's, and the preview and Properties also give the steeper slope at the inner edge. It is a ramp on its own in the plan: it does not know where the dome's wall is, so give it a radius that keeps it inside, or use the dome generator below, which follows the inside face and checks the headroom.

## Which tool when

- **BimCraft's own Ramp tool, Shape Curved,** is a free-standing curved ramp: you give it a centre, a radius and a way round and it draws it where you click. It does not know the dome's wall or ceiling. Use it for a ramp in a room you drew yourself, or one that does not follow a wall. The Stair tool with a rise is for a short stair up to a raised floor you drew with Floor by outline.
- **The dome generator's ramp** follows the dome's inside face at its own height (round, oval, joined domes or a ring), checks the headroom against the shell over it, offers ways to get the headroom, cuts the floor it arrives at, and adds guards. Use it for a ramp round the wall from one floor to the next. Its curved way down from a raised area is the generator's too, because it stays inside the room and says by how much it does not fit.

## What the dome generator does itself

Open the section **Raised floors and ramps** in the dome panel. Every figure is yours; a starting figure is shown in grey, marked "starting figure, not from a standard".

### A raised floor area, steps and a ramp down

1. **Add a raised floor area.** Where: At an opening (the platform sits inside the dome behind that door; its outer edge follows the inside face of the shell) or Free (a centre, a turn). Type Depth into the dome, Width and Raised by (2 ft), and what it Stands on (the dome's floor or one of your floors).
2. **Add a way down** under it: Steps (the number of risers is the height divided by your Largest riser, rounded up; equal risers, your Going), Ramp (straight, at your Slope, with a landing every Landing every of rise and Landing length) or Curved ramp (a ramp of your Radius that curves to the left or right as it goes down, instead of running straight out: it takes much less floor). Pick the Side it leaves from, its Width, and Shift along the edge.
3. A ramp that does not fit straight turns a quarter along the platform's edge. A curved ramp sweeps rise x slope / radius of an angle; its inner edge is shorter for the same rise, so it is steeper (run per rise = slope x (radius - width / 2) / radius), and the page prints that. If nothing fits inside the dome, the page says it and by how much.
4. The raised floor is one solid from the floor up to its top (an IfcSlab, "Raised floor"), with its area and concrete in the quantities. Steps are an IfcStair with its IfcStairFlight; a ramp is an IfcRamp with its IfcRampFlights and landings.
5. A door always stands on the floor, so behind a raised floor its clear height shrinks by the platform's height. The page says so and offers the button "Raise opening n to ... high". An entry that stands out of the dome gets its floor at the platform's height: the platform runs through it. The page also says when the platform has less than your headroom over part of it.

### A sunk area: a pit, or a dropped part of an upper floor

1. Tick **Lower this area instead of raising it**, then type Lowered by. Its other boxes are the same as a raised area's; the ways up (steps, ramp, curved ramp) climb out of it.
2. **On the ground floor** it is a pit in the slab. How it is built: the floor slab piece gets a hole (kept 20 mm clear of the wall), a lower slab closes it (your Lower slab thickness, else the design's own slab) and edge walls (your Edge wall thickness; about 6 in as a starting figure, not from a standard) stand on it up to the floor. The slab and the ground under it step down; the **dig** (the earth under the old slab down to the new slab's underside) is in the quantities, with the area and the concrete. If the pit reaches the wall and goes deeper than the footing, the page remarks it.
3. **On an upper floor** it is a dropped part of the slab: a hole in the floor, a lower slab of the floor's own thickness and the same edge walls. The clear height under it is checked against your headroom for the floor below and remarked when it is less; a drop right through to the floor below is refused.
4. A negative height in the Raised by box is still not used: tick the box and type the depth.

### A ramp round the wall, from one floor to the next

1. **Add a ramp round the wall.** Pick From (the ground floor or a floor) and To (a higher floor), the angle it Starts at, whether it Runs clockwise or counter-clockwise seen from above, its Walking width (the strip a person walks), Slope (1:12 means 12 of run for each 1 of rise), Landing every and Landing length.
2. Its outer edge follows the inside face of the concrete **at the ramp's own height**, so on a dome it spirals inward as it climbs; on an oval it follows the oval. The slope is measured along the centre line of the walking strip; the inner edge is steeper and the page prints both.
3. The page prints the length, the angle swept (more than one turn is fine: it passes over itself and the clear height between turns is checked), the slopes, the area and the concrete.
4. **Headroom, and the three ways to meet the shell.** The page prints the clear height over the ramp and says plainly whether a person could walk it. Where the shell comes down over the ramp you choose how it meets the shell: **a gap** from the shell (then its outer edge is a fall: it needs a guard), **a wider deck, to the shell** (one width all along, the width that works at the worst point: no gap and no fall at the wall; the strip under the low shell is reported as a low strip, good for storage, seating and shelves, and the walking strip with the full headroom is drawn as a line on the deck) or **a deck that widens as it climbs** (the inner edge moves in only as far as each station needs: narrow where the shell is high, wider as it climbs; it prints the widths at the bottom, the top and the widest, and the steepest inner-edge slope, which changes with the radius). When a ramp is too low as typed the page offers all three side by side with their numbers (widths, deck area, concrete), and each is a button. A new ramp starts as the widening one; a saved ramp keeps what it had. No furniture is modelled.
5. It cuts the floor it arrives at: a notch along the wall from where the clear height under that floor falls below your headroom to the end of the ramp. When the ramp passes under the floor for a full turn or more, the floor is trimmed back to the ramp's inner edge all round. A door, window or entry the ramp crosses, and a floor it passes through, are remarked.
6. In BimCraft, Place in the model writes it as an IfcRamp (Curved ramp) aggregating its flights and landings, with the notch in the floor; Remove takes it out.

### Joined domes and a ring

- **Joined domes.** By default the ramp follows the combined inside outline, the union of the domes' inside faces at the ramp's own height, so in a joined pair it runs round the whole figure-of-eight room, and the headroom is checked against whichever shell is overhead. Where the domes' rooms split into separate rooms before the ramp's top (the seam closes), it says so and follows the first dome instead. The **Follows** box lets you keep the ramp in one dome: it then stops with a level landing at the opening to the next dome, and says how far short of the floor it is.
- **A ring (a ring-shaped dome).** The ramp runs along the outer wall or the inner (courtyard) wall of the tube, as you choose in **Runs along**, spiralling round the ring, with the headroom checked under the tube's vault. The floor it arrives at is cut at that wall. Raised and sunk areas are not built on a ring.

### Guards and handrails

1. In **Guards and handrails** type a Guard height and, if you want handrails, a Handrail height. **Nothing is drawn until you type a height**, and the page says so. Guard heights, the drop that needs a guard and everything else here differ by code and by use: every figure is yours, and none is taken from a standard. The other boxes show starting figures (not from a standard): a guard where the drop is more than about 2 ft (600 mm), posts at most 4 ft apart, 2 in posts, 1.6 in rails, three rails (or a solid panel instead).
2. Each raised area has "Guard round the open edges"; each way down and each ramp round the wall has **Rail**: None, left or right side (for a straight flight, looking down it), inner or outer side (a curved or round ramp), or both. A guard stands where the drop beside it is more than your limit (the open edges of a raised area, the sides of steps and ramps while the drop is more than the limit, the edge of a pit), never along the wall and never across a way down. A handrail is drawn along the whole side when its height is typed.
3. On a ramp round the wall the inner edge is guarded along its whole length. With a gap the outer edge is guarded too. With a wider or widening deck the outer side is the shell, so "both sides" there means the inner guard plus a handrail on posts along the walking strip's outer line, at the handrail height (it needs a handrail height). The edge of the floor opening the ramp arrives through is guarded where the drop beside it is more than your limit.
4. A guard is an IfcRailing, GUARDRAIL or HANDRAIL: posts and rails as closed meshes, following the edge (on a ramp round the wall the inner edge is a curve that rises with it). The length of guard, the length of handrail and the number of posts are in the quantities.

## What it does not do

- It does not check any slope, riser, landing, headroom, guard height or drop against a code: the figures are yours, and the starting figures are not from a standard.
- The weight of platforms, steps and sunk floors is not added to the shell analysis; a ramp round the wall can be hung on the shell in the shell analysis.
- A ramp round the wall follows a joined room only while it is one room all the way up; furniture, shelves and kickers under the low shell are not modelled.
- A raised or sunk area is not built on a ring-shaped dome.
- It is not a design. A licensed engineer must design and check the dome, the floors, the ramps and the guards.

## Turned ramps, curved ways down and the checks (DOME.35)

- **A turned ramp has one guard line down each side**, run through the landing where it turns (round the outside of the turn, cornered on the inside), not one piece per flight.
- **Curved way down.** Choose "Curved" for a way down from a raised area. "Radius from" is either the radius you type, or the edge of the raised area: the way then curves round the corner of the area's edge, with the area's half width (less any offset) as its radius. With BimCraft's own objects ticked it is placed as BimCraft's curved Ramp (same foot, top and sweep).
- **Design checks, group 8** (only when there is a ramp, steps or raised area): a slope steeper than 1 in a figure you type (starting figure 1 in 12), more rise in one flight than a figure you type before a landing, the least headroom along the way under the shell against the design's Headroom box, and a drop above your guard figure with no guard. All the starting figures are ours, not from a standard: check your own code. They are about whether the way works to walk, not about elements meeting. Not seen: width, surface, a handrail's grip, a guard's strength.
