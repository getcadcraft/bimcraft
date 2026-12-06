---
title: Trames et poteaux
summary: Tracez des lignes de trame avec des bulles numérotées et lettrées, par espacement ou une à une, dessinez murs et poteaux le long d'elles, et voyez-les dans les plans, façades et coupes.
keywords: trame, trames, ligne de trame, trame de poteaux, axe, axes, bulle, ligne de trame, trame structurelle, 1 2 3, A B C, poteau, poteaux, pilier, montant, accrochage, IfcGrid, IfcColumn
from: 23d81fc1
---

## Ce que vous allez faire

Implanter un bâtiment sur une trame, puis dessiner des murs et placer des poteaux le long de ses lignes.

## Placer une trame complète

1. Activez {{ui:Draw}}, puis choisissez {{ui:Build}} › {{ui:Grid}}.
2. Cliquez sur {{ui:Place a grid…}}. Indiquez le nombre de **lignes numérotées** (1, 2, 3…) et de **lignes lettrées** (A, B, C…) voulues et leur écartement. Saisissez un espacement, ou plusieurs séparés par des virgules pour des travées inégales (par exemple `20', 24', 20'`). {{ui:Past the last lines}} est la distance dont chaque ligne dépasse les lignes extérieures de l'autre famille, et {{ui:Turned (degrees)}} fait tourner toute la trame.
3. Cliquez sur {{ui:Place it}}, puis cliquez à l'endroit où se trouve la première intersection (1 / A). L'aperçu suit le pointeur.

Les lignes numérotées montent dans le plan et sont espacées en travers ; les lignes lettrées traversent le plan et sont espacées en montant. Les lettres sautent le I et le O, comme sur les dessins, afin de ne jamais être lues comme 1 et 0.

## Dessiner les lignes de trame une à une

Avec {{ui:Grid}} actif, cliquez où une ligne commence et où elle finit. Elle reçoit l'étiquette suivante des lignes qu'elle suit (après 3 vient 4 ; après B vient C). Appuyez sur {{key:Esc}} pour arrêter.

## Modifier une ligne de trame

Avec {{ui:Grid}} actif, cliquez sur une ligne pour la choisir. Saisissez une nouvelle {{ui:Label}} et appuyez sur {{key:Enter}}, ou cliquez sur {{ui:Delete this line}} (ou appuyez sur {{key:Delete}}). {{ui:Bubbles}} place les bulles aux deux extrémités, au début ou à la fin de chaque ligne, ou nulle part. Chaque modification est une étape : {{key:Mod+Z}} la défait.

## Choisir, déplacer et supprimer les lignes de trame dans le plan

Vous n'avez pas besoin de l'outil {{ui:Grid}} pour cela. Avec {{ui:Select}} actif, cliquez sur une ligne de trame pour la choisir (une ligne venant d'un autre logiciel ne peut pas être choisie). Maintenez {{key:Shift}} et faites glisser un cadre pour en choisir plusieurs : de gauche à droite, il prend les lignes et murs entièrement compris ; de droite à gauche, il prend tout ce que touche le cadre. Pour faire glisser un cadre sans {{key:Shift}}, comme dans d'autres logiciels de CAO, réglez {{ui:Settings}} › {{ui:BimCraft}} › {{ui:Drag on empty space in the plan}} sur {{ui:Selects (window or crossing)}} ; vous panoramiquez alors avec le bouton central ou droit de la souris, ou en maintenant {{key:Space}} et en faisant glisser.

Pour aligner la ligne de trame suivante sur les extrémités de la première, activez {{ui:Tracking}} (le bouton cible de la barre du plan, ou {{key:F11}} au-dessus du plan), posez le pointeur sur une extrémité de la première ligne jusqu'à ce qu'une petite croix apparaisse, puis déplacez-vous : une ligne pointillée traverse cette extrémité et le pointeur s'y accroche.

- **Le déplacer :** faites glisser la poignée du milieu, et la ligne coulisse d'équerre à elle-même, ou faites glisser une poignée d'extrémité pour l'allonger ou la raccourcir. Les murs verrouillés sur la ligne (voir [Outils de murs](topic:wall-tools)) bougent avec elle. Lorsqu'une ligne est choisie, des cotes montrent sa distance à la ligne voisine de chaque côté : cliquez sur l'une, saisissez l'espacement voulu (par exemple `2500` ou `8'-3"`) et appuyez sur {{key:Enter}}. Cette ligne se déplace d'équerre à elle-même, les autres restent, et les murs verrouillés sur elle suivent. {{key:Esc}} laisse la cote telle qu'elle était. C'est une seule étape d'annulation. L'outil {{ui:Move}} déplace aussi les lignes choisies, et avec {{key:C}} (Copy) il crée une nouvelle ligne avec l'étiquette suivante.
- **La modifier dans {{ui:Properties}} :** l'étiquette, la distance à sa voisine, un déplacement d'équerre à la ligne, et sa longueur.
- **La supprimer :** appuyez sur {{key:Delete}}, ou utilisez {{ui:Edit}} › {{ui:Delete}}. Chaque modification est une étape : {{key:Mod+Z}} la défait.
- Les extrémités des lignes de trame peuvent servir d'accrochage, et les outils de dessin de murs et autres peuvent se repérer à partir d'elles (le bouton Repérage de la barre du modèle).

## Dessiner le long de la trame

L'outil {{ui:Wall}}, l'outil {{ui:Column}} et les autres outils de dessin s'accrochent aux lignes de trame et à leurs croisements (le repère d'accrochage est un petit cercle avec une croix).

**Poteaux :** choisissez {{ui:Build}} › {{ui:Column}}, choisissez la forme (rectangulaire, ronde ou un **profilé d'acier**), la dimension, et si le poteau va **to the level above** (jusqu'au niveau supérieur) ou jusqu'à une hauteur fixe, puis cliquez. Pour un profilé d'acier, choisissez la famille (W, HSS, IPE, HEA, HEB, UB, UC et les autres du catalogue de profilés), puis la dimension ; pour un poteau rectangulaire ou rond, choisissez le béton ou le bois. {{ui:Base}} est l'endroit où le poteau commence, mesuré depuis son niveau : saisissez `-300` pour le faire commencer 300 mm sous le plancher, sur une semelle (voir [Semelles isolées, longrines et pieux](topic:footings-and-piles)). {{ui:At every grid crossing}} place un poteau à chaque croisement qui n'en a pas encore. Cliquez sur un poteau pour modifier sa forme, son profilé, son matériau, sa dimension, sa hauteur, son {{ui:Base offset}} ou son {{ui:Top offset}} dans {{ui:Properties}} ; {{key:Delete}} le supprime. Les poutres entre les poteaux se dessinent avec {{ui:Build}} › {{ui:Beam}} (voir [Poutres](topic:beams)). Les poteaux qui vont jusqu'au niveau supérieur le suivent lorsque sa hauteur change.

## Ce que vous devez voir

- La trame dans le plan de chaque niveau, avec une bulle et son étiquette aux extrémités de chaque ligne.
- Les lignes de trame sur le jeu de plans : dans les plans, et dans les façades et coupes là où une ligne est vue de bout, avec sa bulle au-dessus du bâtiment. Voir [Façades, coupes et feuilles](topic:sheets).
- Dans le fichier IFC : une trame pour le bâtiment (IfcGrid, ses lignes numérotées dans une liste et ses lignes lettrées dans l'autre), et des poteaux en IfcColumn avec leur dimension, leur hauteur et leurs quantités. Chaque poteau a un type (IfcColumnType) nommé d'après sa dimension, comme `W10x49` ou `Concrete 300 x 300`, avec son profil et son matériau (un IfcMaterialProfileSet), de sorte que d'autres logiciels BIM et d'analyse puissent les mettre dans une nomenclature. Les autres logiciels BIM affichent les deux.

:::note
Une trame venue d'un fichier d'un autre logiciel est affichée, et les outils s'y accrochent, mais ses lignes ne peuvent pas être modifiées ici.
:::
