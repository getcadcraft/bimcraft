---
title: Families and their sizes
summary: Doors, windows and furniture come in families. Each size of a family is one type in the IFC file, so the type list stays short in BimCraft while other programs read plain types.
section: tasks
order: 37
keywords: family, families, type, types, size, sizes, door type, window type, furniture, table, shelf, cabinet, new size, duplicate, place family, family file, ccfamily, ifc library, project library, group, visibility, IfcDoorType, IfcWindowType, IfcGroup, cost per family, quantities per family, family cost, type cost, family total
---

## What a family is

A family is one kind of thing in several sizes: a single swing door that comes 32, 36 and 42 inches wide, or a table that comes long and short. In BimCraft you see the family once, with its sizes under it, instead of a long list of types.

IFC has no families. In the file each size is an ordinary type (a door type, a window type, a furniture type…), and the family is a group that lists its sizes. Other BIM programs read the types and the group as they are; BimCraft reads the family back from them.

## Where to find them

- The project browser's **Families** group lists the families in this model, with how many sizes each has and how many are placed. Below them are the **Starter families**: the doors and windows of the Door and Window tools, and a table, a shelf unit and a base cabinet.
- {{ui:Build}} › {{ui:Families…}} shows the same list in a window.
- Click a family to open it: its sizes, what each size's values are, and how many elements use each.

## What a family adds up to

Open a family that has elements in the model. Beside each size, after how many are placed, are two more figures:

- **Quantity**: the area, volume or length of those elements, in the units of your project. With a price list it is what the prices are per (square meter, cubic meter, meter, kilogram or item), and different units are never added together. It counts the priced elements; with no price list it is the quantity of all of them. A cell shows at most two kinds of quantity.
- **Cost**: what those elements cost at the prices in your price list, worked out as in the cost pane: quantity times (1 + waste) times the material price, plus quantity times labor.

Under the table is the **Family total**. **N without a price** counts the elements no price row matched; {{ui:Select those without a price}} selects exactly them. The total covers the priced ones only. An element made of several materials, where some have a price and some have none, counts as priced and is shown as **priced only in part**.

The prices are yours, from the price table in the cost pane of the Energy tab (see [Costs on the 4D schedule](topic:embodied-carbon-and-5d-cost#costs-on-the-4d-schedule)). A price row is matched by material name and element class, not by family, so two sizes made of different materials can have different prices. To fix "without a price", add a row, or a keyword to a row, that matches the element's material (or its name, when it has no material) and its class, then save the price table. If the cost pane holds prices you have not saved yet, the dialog uses them and says so. With no price list the quantities still show and the cost is a dash; {{ui:Open the cost pane}} takes you to the price table.

The figures are worked out each time the dialog opens and when the model changes; a small spinning mark shows while they are being worked out.

{{ui:Save family schedule}} adds the same figures to the file it saves: a column for each quantity, the cost and how many are without a price. That file lists free-standing family elements; doors and windows are in the door and window schedules.

## Doors and windows

The Door and Window tools list the families of that kind, then a **size list** beside them. Pick a size, or type **W** and **H**: a width and height no size has yet becomes a new size of the family when you place the door. Doors of the same size share one type.

In {{ui:Properties}}, a picked door or window shows its **Family** and **Size**. Choose another size from the list, or type a new width or height. {{ui:Open the family}} opens the family it belongs to.

Each door's or window's frame follows its own wall's thickness, as before families. The size's type also keeps the door drawn in a 140 mm wall, for programs that read types.

## New size from this family

1. Open the family.
2. Under **New size from this family**, type its values (Width, Height and the family's other parameters) and, if you like, a name. Without a name it is named from its values.
3. Click {{ui:Make the size}}.

Two sizes cannot have the same values. **Rename** changes a size's name; **Remove** takes away a size nobody uses; **Select** picks the elements of that size.

## Edit the sizes as a table

In the family editor, the **Types** tab lists every size with its values. Change cells, add rows, or paste rows copied from a spreadsheet, then save the family. See [Edit a family](topic:family-editor), which also covers **reference planes**: named levels in a family that box faces can stick to.

## Place furniture

1. {{ui:Build}} › {{ui:Place family}}, or {{ui:Place}} in a family's window.
2. In the bar, choose the family and its size.
3. Click on the plan to place it on the level. Press {{key:R}} to turn it 90° before you click. {{key:Esc}} stops.

A placed piece's {{ui:Properties}} show its size, where it is and how far it is turned; {{key:Delete}} removes it. Every piece of one size shares that size's shape, so changing the family changes them all.

## A sofa made of modules

The starter family {{ui:Modular sofa}} is a sofa of modules: seats, a corner, a chaise, an ottoman and an arm on either side. In the {{ui:Profiles and sweeps…}} panel, **Modular sofa** places one in the room chosen in the cove block: choose **Row** or **L**, the number of **Seat modules** (1 to 8), the arms and an ottoman, and click **Place the sofa**. An L has a corner and a chaise in front of the corner. Five modules are a left arm, two seats, a corner and a chaise.

The sofa is one element with its modules kept as its own values, so it is one step in Undo, it shows in the plan and in 3D, and it is saved in IFC as a piece of furniture. Change its seat modules or the ottoman in the list below the button and click **Apply**: the plan and the 3D view follow, still one element. The size of a module (width, depth, seat height, arm, the chaise's reach) belongs to the family's size and is changed in the family editor like any other size.

The schedule list has **Sofa modules**: the number of seats, corners, chaises, ottomans and arms over all the modular sofas in the project.

## Categories

When you make a family ({{ui:New family}}) you choose its category: doors, windows, furniture, casework, appliances, plumbing fixtures, lighting fixtures, electrical equipment and fixtures, mechanical equipment, structural columns, framing and foundations, specialty equipment, signage, site, planting, entourage, or **Generic model**. Each category carries the IFC class and predefined type the family is written as (a lighting family becomes an IfcLightFixture, a structural column an IfcColumn), the way it is hosted by default, and whether it shows in the plan.

- The project browser's **Families** group and the families window list the families by category; the window's **Show category** list narrows it to one.
- {{ui:Save family schedule}} in the families window saves a table of the placed families counted by category, family and size.
- A family made before categories reads as **Generic model** (or as the category its kind stands for, such as Doors) and keeps the IFC class it had.
- A category written as its own IFC class needs a file that has the class: in an IFC2X3 file, classes that file format lacks (outlets, signs, geographic elements) are written as building element proxies.
- The list is one data file (`family-categories.json` in the app); a category is added by adding a row to it.

## Host a family on a surface

While you place a family, it follows the face under the pointer. The bar shows how it is hosted and what is under the pointer; the mode button (or {{key:H}}) cycles four modes:

| Mode | What it does |
|---|---|
| Face under the pointer | The top of a floor (drawn or made over the walls), a roof plane or a reference plane under the pointer, or, for lighting and air terminals, the ceiling (a drawn ceiling, else the underside of the floor above, else the level's height) |
| Level | The level itself (or the work plane, when it is a horizontal reference plane) |
| Vertical face | The wall face (or upright reference plane) nearest the pointer, back to the wall and facing out, at the category's mounting height |
| Free | No host: where the pointer is, at ground height |

Each category starts in its own mode (furniture on the level, lighting on the ceiling, outlets on a wall face). A family hosted on a floor, roof plane, wall or reference plane stays attached: when that host moves, the family moves with it. If the host is deleted the family stays where it stood. A roof plane sets the height the family stands at; the family stays upright.

To move a placed family onto another host, pick it and choose {{ui:Pick new host}} in {{ui:Properties}}, press {{key:H}} to choose the mode, and click the surface. {{key:Esc}} stops. Each change is one undo step.

## Sizes from a table

{{ui:Sizes from a table…}} in a family's window reads a CSV file (comma, semicolon or tab). The first row names the columns: a parameter's name or label, and optionally `Name`. Lengths are millimeters unless you write a unit (`1.2 m`, `36 in`), Yes / No columns take yes, no, true, false, 1 or 0, and a parameter with no column keeps its default. Every row becomes a size, in one step you can undo; a size that is already there is skipped. One row that does not read, or that the family cannot draw, refuses the whole table and names its line. At most 200 rows and 1 MB. {{ui:Save the sizes as a table}} writes the same table back out.

## Set on each element

A parameter marked **Per element** in the editor (a Yes / No that adds a transom, a label, a material) is not part of a size: two doors of one size can differ. Pick the element and **Properties** shows these parameters; change one and that element is drawn again with its own shape (furniture and fixtures get a shape of their own, doors and windows are made again in their walls). Set them all back to their defaults and it goes back to its size's shape.

## Detail level

{{ui:Build}} › {{ui:Families…}} › **Detail level** sets, for every family in the model, what is saved in the solids and drawn in the plan symbols: **Fine** keeps everything, **Medium** and **Coarse** leave out the parts the editor marks as finer (smaller files, quicker views). **Automatic** saves everything and lets a sheet's view choose by its scale: 1:50 and larger fine, 1:100 medium, 1:200 and smaller coarse. One step you can undo.

## Duplicate a family

You do not have to start from nothing. {{ui:Duplicate}} copies a family with its parameters, solids and sizes under a new name. Change the copy in the editor; the original stays as it was.

## Family files

- {{ui:Save the family file}} saves a `.ccfamily.json`: the family's parameters, solids and sizes. Open it in another model with {{ui:Open a family file…}} in the Families group.
- {{ui:Save as IFC}} saves the family as a small IFC file: its sizes' types and its group, declared by an IFC project library. Other programs open it as a set of types; BimCraft opens it as the family again.

A family file opened here is read as data and checked before anything is written. A family whose key is already in the model comes in as a separate family. A family that holds others (see Families inside, in the editor help) brings them along: the file lists them, and the model keeps the ones it already has.

## Families in the Library

Open {{ui:Families…}} and choose {{ui:From the Library…}} to see the families that have been shared in the Library. {{ui:Add to this project}} reads one like a family file: BimCraft checks every field before it makes anything, the family comes in as a family of its own, and it opens in the editor. Adding it is one undo step. To share your own, use {{ui:Save all as a library}} and send the file to the Library (the Library's staff publish a family file with a command, and each family is its own item with its sizes). If the Library cannot be reached the list says so and nothing changes.

## Other programs' types

Types made by other programs show in the Families group too, grouped by a guess: by the part of their elements' names before the first colon, else by type names that differ only in their numbers. The family window says which guess it used. They are listed and you can select their elements, but they are not edited here: they have no family recipe.

:::note
The starter doors and windows are drawn exactly as they were before families. Files made before families open unchanged: their doors and windows show under their family with the sizes in use, and move onto a size of their own the first time you change them.
:::

See also [Edit a family](topic:family-editor) and [Doors and windows](topic:doors-and-windows). To make a family with a short script, see [Make a shelf family from a script](topic:script-a-family).
