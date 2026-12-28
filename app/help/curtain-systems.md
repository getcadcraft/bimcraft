---
title: Curtain systems: glazed walls on a grid, with mullions
summary: Draw a curtain system like a wall or lay one on a face, set its grid lines and mullions, give each pane a type, set a door or a window into a pane, let the top follow a level, drag its ends, and choose what stands at a corner. It is saved as an IfcCurtainWall.
section: tasks
order: 172
keywords: top follows level, base offset, top offset, end grip, stretch, mitred corner, mitred glass, no mullion, round corner post, angle corner, glass joint, pane type, solid panel, spandrel, empty pane, corner post, corner mullion, curtain system, curtain wall, curtain grid, mullion, glazing, storefront, glass wall, panel, pane, by face, face, mass, grid line, spacing, profile, top profile, gable, sloped top, reset, transom, IfcCurtainWall, IfcPlate, IfcMember, door in a curtain wall, window in a curtain wall, pane door, storefront door, IfcDoor, IfcWindow
---

## What you'll do

Make a glazed wall of panes between mullions, change where its grid lines are, and choose which lines carry a mullion.

## Steps

1. Turn **Draw** on and open the **Build** menu (in a ribbon layout: the Architecture tab).
2. Choose **Curtain System**. In its row set the top (the level above, which the top then follows, or a height), a line every so much along it, a line every so much up it (leave empty for none), whether it gets mullions, and the mullion profile.
3. Click where it starts and where it ends, as you draw a wall. Shift keeps it square.
4. To change the grid choose **Curtain Grid** and click the system:
   - **Add a line**: an upright line goes where you click. For a level line type its height in **At** first.
   - **Move a line**: click the line, then where it goes.
   - **Remove a line**: click the line.
   - **Set by spacing**: type the spacing in **Every**, then click the system.
5. To change mullions choose **Mullion**, pick what it works on (the upright line you click, the level line at a height, the border, or every line), choose **Place mullions** or **Remove mullions** and a profile, then click the system.
6. Select a system to see all of it in **Properties**: every grid line with its place, a tick for its mullion and a button to remove it; the spacing; the border; the profile; the pane thickness.

## A top that follows a level, and a base offset

In the lab build (0.16). A system drawn with the top **the level above** follows that level. Move the level and the system is made again at its new height, in the same Undo step. Level lines set by spacing carry on into the new height.

1. Pick the system. In {{ui:Properties}}, {{ui:Top}} lists the levels above and {{ui:Height}}. With a level chosen, the height is shown, not typed.
2. {{ui:Top offset}} puts the top above the level (a negative figure: below it). {{ui:Base offset}} puts the base above or below the system's own level.

- A level or an offset that would put the top at or below the base is refused, and nothing changes. This goes for moving a level too.
- Delete the level and the system keeps its last height as a typed height.
- Choose {{ui:Height}} to type the height again.
- A level line typed above a lowered top stays in the file and is not drawn; it comes back when the top rises.
- A system laid on a face or attached to a roof keeps its own top. With a top profile, the profile's heights are from the base, and Reset returns to the level.
- A system drawn before this keeps the height it has until you choose a level for it. When its level moves, it moves with the level.

## Drag an end

Pick an upright, straight system drawn like a wall. A square grip stands at each end in the plan. Drag one along the line or away from it: the end moves, and snaps as a wall's end does. Lines inside stay where they are, and a spaced grid carries on. While you hold the grip you can type a length and press Enter. Esc cancels, and one Undo puts it back. A system on a face or along an arc has no end grips.

## By Face

**By Face** makes a curtain system on a flat face you click in the 3D view. Its row has the same grid and mullion settings.

- It works on any flat face of any element the 3D view shows: a mass, a wall, a floor, a roof plane, a column, a placed item. The face can be upright, sloping or level.
- The system takes the face's outline. A gable or another odd shape cuts the panes and mullions to it.
- It can make a **wall** instead, along the foot of an upright face and as high as the face. A wall here always stands upright, so a sloping or level face cannot take one.
- It does not make a roof. A roof in BimCraft is worked out from a level's outline and a pitch, not from a single face.
- A curved face is many small flat faces: one click takes one of them.
- A face with openings in it: the system covers the face's outer outline.

## A door or a window in a pane

In the lab build (0.16). A door or a window can stand in one pane of an upright, straight system. It takes the place of that pane's glass and has a frame of its own.

1. Pick the curtain system. In {{ui:Properties}}, under {{ui:Doors and windows}}, choose a {{ui:Door kind}} or a {{ui:Window kind}}.
2. Choose {{ui:Set a door in a pane}} or {{ui:Set a window in a pane}}, then click the pane: in the 3D view, or in the plan along the system. Esc cancels. One Undo takes it away.

- The door or window belongs to its pane. Add, move or remove grid lines and it follows: wider, narrower, or in the bigger pane. It stays the same element, with the same GlobalId and mark.
- Where the pane no longer suits it (too small, or a door no longer on the base), it is kept and listed as **not placed** with the reason. Put the line back and it returns.
- {{ui:Hinge side}}, {{ui:Swing side}}, the kind and {{ui:Frame width}} are in Properties, of the system or of the picked door. {{ui:Remove}}, or Delete on the picked door, brings the glass back.
- A plan click cannot tell panes above each other apart. A door goes into the lowest pane there; a window into the pane 1.2 m above the system's base, where the plan is cut. In the 3D view you choose the pane.
- The plan draws the door's swing on the system's line. The **Doors** and **Windows** schedules list it, with the curtain system as its host. The **Curtain systems** schedule counts them, and its panes and glass area are glass panes only.

The rules, which are our own numbers:

- The pane must be a rectangle square to the grid. A pane cut by a gable outline or by an attached roof takes none.
- A door needs a pane that stands on the base of the system, at least 600 mm wide and 1800 mm high.
- A window needs a pane at least 300 mm each way.
- One system takes at most 200 doors and windows.
- The frame is 20 to 150 mm wide, 50 mm unless you change it. It is as deep as the mullions and takes the frame material. Inside it a door has a glazed leaf (two for double, French, sliding and bifold doors), and a window a sash or, for fixed, picture and transom windows, the glass alone.

Not there yet: a door across several panes, a cut pane, a system on a sloping or level face, a system along an arc, and pocket, barn, garage, revolving, louvred and sidelite doors or a basement egress window. Hardware sets list these doors with their level, but door swing checks do not test a curtain door's swing. The assistant tool that draws curtain walls does not set doors. An older BimCraft draws a saved door, but loses it when it makes the system again.

## A type for each pane

In the lab build (0.16). Every pane starts as glass. A pane can be something else: a solid panel, nothing at all, or a type of your own.

1. Pick the curtain system. In {{ui:Properties}}, under {{ui:Pane types}}, choose the {{ui:Type to apply}}: {{ui:Glass}}, {{ui:Solid panel}}, {{ui:Empty}}, or one you added.
2. Choose {{ui:Apply to panes}}, then click pane after pane, in the 3D view or in the plan. Esc ends. Each click is one Undo step.
3. In the plan, panes above each other look like one: a click there asks which row, counted from the bottom.

- To add a type, write its name in {{ui:New type}} and press Enter. It starts as a solid aluminum panel as thick as the system's panes. Change its name, kind (solid panel or glass), thickness and material under it. A system takes 40 types of its own.
- A type that panes use cannot be removed. Give those panes another type first.
- {{ui:Glass}} puts a pane back to ordinary glass. {{ui:Empty}} leaves a hole: no plate at all.
- A door or a window in a pane wins over the pane's type.
- Types belong to the system they were added to. They are saved in the system's {{ui:CadCraft_CurtainSystem}} set, and a copy of the system carries them. A pane keeps its type when grid lines move; where two panes become one, the first one's type counts.
- The plan draws a solid panel filled where the plan's cut, or the pane at the base, is solid, and leaves a gap where the pane at the cut is empty.
- **Glass area** counts glass panes only. **Panes** leaves out empty ones. **Schedules** adds a column for each type in use.
- In energy figures glass panes count as windows and solid panels as wall; an empty pane is an opening. In a system whose {{ui:Pane material}} is not glass, energy figures and sun hours treat every pane as solid. CityJSON writes a solid panel as wall. Sun hours lets the sun through glass panes, not through solid ones. Carbon takes each pane's own material and volume. The gbXML file writes panes as before, with their own material and thickness, not as windows.
- An older BimCraft draws the saved panes, and loses the types when it makes the system again.

## Corners of two systems

In the lab build (0.16). Where the ends of two systems meet at an angle, they share one corner in place of two end posts.

- It happens by itself for systems drawn now ({{ui:Corner post}} is ticked in {{ui:Properties}}). On a system drawn earlier, tick it yourself on both systems; until then nothing in an opened model changes.
- Both systems must be upright, straight, drawn like a wall, on the same level and base, with their ends within 10 mm of each other and turned 15 to 165 degrees to each other.
- Pick either system, or click the post. Under {{ui:Start corner}} or {{ui:End corner}} choose {{ui:Corner}}: {{ui:Mullion}} or {{ui:No mullion (mitred glass)}}. The choice is kept by one of the two systems and counts for both.

With a mullion, {{ui:Section}} is one of these, and {{ui:Width}}, {{ui:Depth}} and {{ui:Material}} can be changed:

- {{ui:Block}}: a solid post. At 90 degrees it is width by depth, the width measured along the first system. Left alone, it covers both systems' depths.
- {{ui:Angle}}: an L with a leg along each system, each as deep as its system and as long as the width.
- {{ui:Round}}: a round post as wide as the width.
- Panes and level mullions of both systems end at the faces of the post, cut square (for a round post: at the point where it is widest along the system).
- A size that does not fit the angle is refused. The post is as high as the taller system. Left alone, it takes the frame material.

With no mullion there is no post. The end panes of both systems reach the corner and are mitred: cut at half the corner angle so the two pieces meet. Level mullions, the head and the sill are cut the same way. {{ui:Glass joint}} leaves a gap of 0 to 30 mm between the two.

- Glass area and mullion lengths count the pieces as cut, measured along their middle.
- Where one system is higher than the other, the glass is mitred up to the lower one's height. Above it the higher system has a square end and a post of its own.
- A pane with a mitred edge takes no door or window, and {{ui:No mullion}} is refused while a door or a window stands in that pane.
- Change the length of either system, move it, split it or delete it so that the ends no longer meet, or untick {{ui:Corner post}}, and both get their end posts back. Bring the ends together again and the corner returns with its settings. One Undo takes back the whole step.
- No shared corner where three systems meet at one point, where a top is cut by a roof or a profile, where the bases differ, or for a system along an arc or laid on a face: those keep their own end posts. A system too short to give up the room needed at its end gets none either. A mullion shape of your own drawing is not there.
- An older BimCraft draws the saved pieces, and loses these choices when it makes the system again.

## How it is measured

- **Gross area** is the system's outline.
- **Glass area** is the glass panes as made: each pane loses half a mullion width on a side with a grid mullion and a whole width at a border mullion.
- An upright mullion runs through from border to border. A level mullion stops at every upright mullion and at the border. Border mullions lie inside the outline; where two meet, the more upright one runs through. Joints are cut square, except at a corner of two systems (see above).
- **Schedules** has a **Curtain systems** list with these numbers once the model has one.

## Attach to a roof

A system drawn like a wall can have its top cut by a sloped roof.

1. Pick the curtain system. In {{ui:Properties}}, choose a roof in the **Attach top** list.
2. The top follows the roof's underside along the system's line. A pane the roof crosses becomes a triangle, a sloping four-sided piece, or, where a ridge runs over it, a five-sided one. Upright mullions stop at the roof, a level mullion is kept, cut where the roof crosses it and dropped where the roof is wholly below it, and one head member runs along each sloping stretch.
3. Choose **None (own height)** in the same list to detach: the square system comes back. One Undo takes either step back.

- The link stays: change the roof's pitch or overhang and the system is cut again in the same step.
- A pane the roof cuts down to under 50 mm in either direction is a sliver. 50 mm is our own number: the sliver joins its neighbor pane, and the mullion between them is left out.
- Panes, glass area and mullion lengths in Properties and in Schedules count the pieces as cut. The IFC file carries the pieces as cut (each pane its own outline, each cut mullion its own length) and the roof's GlobalId in the system's {{ui:CadCraft_CurtainSystem}} set; an older build draws the saved pieces and ignores the link.
- A system laid by face, or on a slope, is refused with a reason. A system with a free outline is refused too.
- Sloped glazing that lies on the roof plane is not this.
- The {{ui:Walls attached to a roof}} check also lists a curtain system whose roof no longer covers it.
- A door or window in a pane stays only while the roof leaves its pane whole. In a pane the roof cuts, it is listed as not placed, and the cut glass stands there.

## A top profile of your own

A straight system drawn like a wall can have a top you type yourself: a gable, a slope, a step, any line of points.

1. Pick the curtain system. In {{ui:Properties}}, on the {{ui:Top profile}} row, choose {{ui:Edit}}.
2. The table lists points: {{ui:Distance along}} from the start of the system, and {{ui:Height}} above its base. It starts with the two top corners. {{ui:Add point}} adds one, the x removes one. The length of the system is shown above the table.
3. Choose {{ui:OK}}. For a 6 m system 3 m high, the points (0, 3000), (3000, 4500), (6000, 3000) in millimeters make a gable. One Undo takes it back.

- You type the points; you cannot drag them in a view. A profile takes 500 points at most.
- Panes are cut to the line, upright mullions stop at it, and a head member runs along each stretch of it that is not at the highest level of the system.
- The line may go above the typed Height: the panes reach up to it. Level lines set out by spacing carry on into the raised part.
- A distance has to lie within the system, every height above 0, and each point needs its own distance; at least two points. A profile that does not fit these is refused in words and nothing changes. Before the first point and after the last the top runs level.
- {{ui:Reset}} takes the profile off: the system is level at its {{ui:Height}} again. One Undo brings the profile back. While there is a profile, Height only changes the level Reset returns to.
- With {{ui:Attach top}} as well, the system is cut to the lower of the roof and the profile at each point.
- Split gives each part its share of the profile, with a point at the cut. Trim and extend cut it or carry it on level. Offset copies keep it, and Scale stretches it along the system.
- A pane under 50 mm in either direction joins its neighbor, as for a roof. A pane the profile cuts takes no door or window.
- A system made by face, along an arc or with a free outline takes none: the buttons are off and the reason is under them.
- It is saved in the system's {{ui:CadCraft_CurtainSystem}} set. An older BimCraft draws the saved pieces, and loses the profile when it makes the system again.

## Materials

Pick a system. In Properties, **Mullion material**, **Frame material** and **Pane material** each list the materials of your project. The first choice of each list is the default: **Aluminum (default)** for the inner mullions, **Same as mullions** for the border pieces, **Glass (default)** for the panes.

- Each piece shows its material in Properties and takes the color the project gives that material. With no color known it stays gray.
- A pane is see-through only with the default glass or a material whose fill is set to none in the project's materials. Any other pane material is drawn solid.
- The settings stay when you move or add a grid line, change the height, switch mullions on and off, or attach the top to a roof. Copies of the system carry them.
- Pick several systems and the three lists change them together, as one Undo.
- A material you painted on one piece by hand is lost when the system is made again, which every change does. Use the three settings instead.
- A material the project no longer has (deleted, or the file came from elsewhere) is kept on the pieces. The list marks it "not in the project".

## In the IFC file

An IfcCurtainWall on its level, made up of one IfcPlate (curtain panel) per pane and one IfcMember (mullion) per mullion piece, each with its own shape, material and base quantities. Mullion, frame and pane materials you chose are saved as the system's settings MullionMaterial, FrameMaterial and PanelMaterial, and each piece carries its material. A system with none chosen is written exactly as before. A solid pane is a plate with the object type SOLID_PANEL, an empty pane has no plate, and a corner post is a mullion with the object type CORNER_POST, part of one of the two systems. A top that follows a level is saved as TopLevel, TopOffset and BaseOffset, and a corner's choices as CornerSet, in the same settings; a system that uses none of them is written as before.

## Good to know

- A property you added to a door or window in a pane is lost if it is not placed for a while; its mark comes back.

- Any size is made as you ask. Only an outline with no area is refused, because there is nothing to make.
- A system with a typed height keeps that height when a level moves; one whose top follows a level does not.
- The Move tool does not move a curtain system yet. Delete it and draw it again, or change its grid in place.
- Undo takes back each step: the whole system, one grid change, one mullion change.
