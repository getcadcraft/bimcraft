---
title: Modifier un mur, une porte ou une fenêtre
summary: Cliquez sur un mur, une porte ou une fenêtre dessiné et modifiez son type, sa taille, sa hauteur ou sa position dans Propriétés, ou faites-le glisser dans le plan ; chaque modification est une seule étape d'annulation.
keywords: cliquer sur une figure, saisir une cote, cote temporaire, distance exacte, mettre d'équerre, équerre, 90, angle droit, biais, angle, ortho, dimension de pièce, face intérieure, face extérieure, mesurer depuis, distance de déplacement, distance saisie, courbe, arc, hauteur d'arc, rayon, ligne de référence, justification, modifier, édition, propriétés, type de mur, épaisseur, longueur, hauteur, décalage de base, sommet, niveau, inverser, extérieur, dimension de porte, dimension de fenêtre, allège, distance, déplacer, poignée, glisser, changer de type, plusieurs
from: 2189c3e2
---

## Ce que vous allez faire

Modifiez ce que vous avez dessiné : sélectionnez un mur, une porte ou une fenêtre, puis saisissez un nouveau nombre dans **Propriétés** ou faites-le glisser dans le plan. Le plan et la vue 3D suivent, les angles se rejoignent à nouveau, et les portes et fenêtres restent dans leurs murs.

## Modifier un mur

1. Avec {{ui:Draw}} actif et {{ui:Select}} actif, cliquez sur le mur dans le plan (ou dans la vue 3D).
2. **Propriétés** affiche une boîte avec les valeurs du mur. Modifiez-en une et appuyez sur {{key:Enter}} :
   - **Type de mur** : un autre des types de départ. L'épaisseur et les couches changent avec lui.
   - **Épaisseur** : une épaisseur quelconque. Le type conserve ses autres couches, et sa couche principale (les montants ou le bloc) absorbe la différence, par exemple « Extérieur 2×6, 200 mm ».
   - **Mesurer depuis** : **Ligne médiane**, **Face intérieure** ou **Face extérieure**. **Longueur** et **Dimension de la pièce** se lisent et se règlent à partir de là. La face extérieure est ce que montrent les cotes du plan.
   - **Longueur** : l'extrémité du mur se déplace le long de sa ligne. Le mur raccordé à cette extrémité se déplace d'équerre à lui-même et garde son angle.
   - **Dimension de la pièce** (lorsqu'il existe un mur parallèle de l'autre côté de la pièce) : saisissez la dimension voulue. Ce mur se déplace d'équerre, et les murs raccordés s'étirent pour suivre.
   - **Déplacer d'équerre** : saisissez la distance de déplacement du mur d'équerre à lui-même. Un nombre positif le fait sortir, un nombre négatif le fait rentrer.
   - **Angle avec le mur raccordé** : l'angle avec le mur raccordé à son début. Saisissez 90 pour le mettre d'équerre. Un mur qui n'est raccordé à rien affiche **Direction**, en degrés depuis l'est.
   - {{ui:Square up}} : remet à angle droit les murs reliés à celui-ci, selon la direction dans laquelle court la plus grande partie de leur longueur. Il agit sur toute la pièce ou la disposition reliée, quel que soit le mur choisi. Un mur qui s'écarte de plus de 10 degrés d'un angle droit reste tel quel, de sorte qu'un mur réglé à 45 degrés est sans risque. Une seule {{ui:Undo}} annule le tout.
   - **Hauteur du mur** : **Jusqu'au niveau supérieur** suit ce niveau ; **Jusqu'au niveau 3** (et tout niveau plus haut) crée un mur qui traverse les niveaux intermédiaires ; saisir alors une hauteur fixe règle à quelle distance sous ou au-dessus de ce niveau se trouve le sommet. **Hauteur fixe** garde la valeur saisie. **Traverse** liste les niveaux que traverse un tel mur : il est dessiné plus clair dans leurs plans, les pièces s'y arrêtent contre lui, et portes et fenêtres peuvent y être placées depuis ces plans. Il est déplacé et remodelé au niveau où il commence.
   - **Décalage de base** : hauteur à laquelle le mur commence au-dessus du niveau. Son sommet reste où il était.
   - **Extérieur** : {{ui:Flip}} place les couches extérieures sur l'autre face.
   - **Ligne de référence** : **Ligne médiane**, **Face extérieure**, **Face intérieure**, **Face gauche** ou **Face droite**. Changer ce réglage ne déplace rien. Plus tard, lorsque le mur s'épaissit (par le type ou par **Épaisseur**) ou que son extérieur est inversé, la ligne de référence reste en place et le mur grossit ou se retourne autour d'elle. Un mur droit qui la rejoint à un angle suit, de sorte que l'angle reste fermé. La ligne de référence du mur choisi est tracée en tirets dans le plan. Sélectionnez plusieurs murs pour la régler pour tous.
   - **Hauteur de l'arc** (murs courbes) : écart entre le milieu de l'arc et une ligne droite. 0 le rend droit ; une valeur négative le fait bomber de l'autre côté. Le rayon s'affiche à côté.
3. Chaque modification est une étape dans **Modifications** ; {{ui:Undo}} l'annule.

## Cliquer sur une cote et la saisir

Sélectionnez un mur et ses cotes deviennent des champs. Le plan affiche la distance entre le mur et le mur parallèle le plus proche de chaque côté (et la longueur du mur, lorsque les longueurs propres au plan sont désactivées) ; les cotes de longueur que le plan affiche déjà à côté de chaque mur fonctionnent de la même façon.

1. Cliquez sur la cote. Un champ blanc s'ouvre dessus.
2. Saisissez la longueur voulue, dans les unités choisies sur la barre d'outils (`3000`, ou `10'-0"` dans un dessin en pieds et pouces), et appuyez sur {{key:Enter}}. {{key:Esc}}, ou un clic ailleurs, la laisse telle quelle.
3. Une **distance** déplace le mur d'équerre à lui-même, et les murs qui lui sont raccordés suivent pour que les angles restent fermés ; l'autre mur ne bouge pas. Une **longueur** déplace l'extrémité du mur, comme le fait la case **Longueur**.

Les cotes lisent et règlent ce que désigne **Mesurer depuis** (ligne médiane par défaut ; voir plus haut). Une seule étape d'annulation. Un mur épinglé, ou un mur retenu par un verrou, refuse avec le message qui en donne la raison.

## Faire glisser un mur dans le plan

Lorsqu'un mur est sélectionné, il affiche trois poignées : un carré à chaque extrémité et un cercle au milieu.

- Faites glisser une extrémité pour allonger, raccourcir ou tourner le mur. Elle s'accroche comme l'outil Mur, et se met d'équerre sur le mur raccordé à son autre extrémité lorsque vous êtes à moins de 3 degrés ; {{key:Shift}} la maintient sur les axes du plan.
- Les murs raccordés à l'extrémité que vous faites glisser gardent leur angle : leurs extrémités glissent le long de leurs propres lignes jusqu'à rejoindre la nouvelle ligne du mur, de sorte que rien ne devient incliné. Maintenez {{key:Mod}} pour un glissement libre (l'extrémité du mur raccordé suit la vôtre et ce mur pivote), ou {{key:Alt}} pour rompre les raccords à ce mur.
- Faites glisser le milieu pour déplacer tout le mur d'équerre à lui-même, quel que soit le sens. Ses angles glissent le long des murs raccordés, qui gardent donc leur angle.
- Maintenez {{key:Mod}} pendant le glissement du milieu pour un déplacement libre, lorsque vous voulez rompre l'angle. {{ui:Square up}} le ramène à l'équerre.
- Pendant qu'une poignée est tenue, saisissez une distance et appuyez sur {{key:Enter}} (ou relâchez) : le mur va exactement jusque-là, dans le sens de votre glissement, et le nombre s'affiche à côté du mur pendant la saisie. Cela fonctionne aussi dans la disposition en ruban. {{key:Esc}} annule le déplacement.
- Un mur courbe sélectionné affiche des poignées à ses extrémités et une poignée ronde au milieu de son arc. Faites glisser la poignée ronde pour le courber.
- Portes et fenêtres restent dans le mur. Un mur trop court pour ce qu'il contient est refusé avec « Cela ne rentre pas dans ce mur. »

## Modifier une porte ou une fenêtre

1. Cliquez sur la porte ou la fenêtre dans le plan.
2. Dans **Propriétés** : **Type** (une autre porte ou fenêtre du même genre), **Largeur**, **Hauteur**, **Allège** (fenêtres), **Depuis le début** et **Depuis la fin** (distance de chaque extrémité de la face du mur jusqu'à son bord), **Charnières** {{ui:Flip}} (portes à un vantail et fenêtres à battant ; les portes coulissantes, à galandage, de grange et pliantes indiquent **Ouvre vers** à la place ; les fenêtres fixes, suspendues et panoramiques et les portes doubles n'en ont pas), et **Sens d'ouverture** (portes) ou **Côté du cadre** (fenêtres) {{ui:Flip}}.
3. Ou cliquez à l'endroit de l'**Image** dans Propriétés où doivent se trouver les charnières et le sens d'ouverture : voir [Portes et fenêtres](topic:doors-and-windows).
4. Ou faites-la glisser le long de son mur, ou sur un autre mur : voir [Portes et fenêtres](topic:doors-and-windows).

## Dessiner un autre élément semblable

Vous avez dessiné un mur de blocs, de 2.7 m de haut, sur sa face intérieure, et vous en voulez trois autres ? Sélectionnez-le et cliquez sur {{ui:Create similar}} (dans **Propriétés**, sur la barre du modèle, ou {{key:Shift}}+{{key:C}}). L'outil qui dessine ce type d'élément démarre avec les réglages de celui que vous avez sélectionné, et la ligne d'état indique ce qui a été repris :

- **Mur** : type, hauteur (ou « jusqu'au niveau suivant »), ligne de référence (médiane, face intérieure, face extérieure), côté extérieur, et droit ou courbe.
- **Porte** et **Fenêtre** : type, largeur, hauteur, allège d'une fenêtre, côté des charnières et côté d'ouverture.
- **Dalle** : type, épaisseur, selon qu'elle couvre une pièce ou tout le bâtiment, dalle pleine ou à ossature.
- **Poteau** : forme, dimension ou profilé d'acier, matériau, décalage de base, et sa hauteur ou « jusqu'au niveau suivant ».
- **Poutre** : béton, bois ou profilé d'acier, dimension, et son sommet.

Ensuite, dessinez comme d'habitude. Les réglages restent repris tels quels jusqu'à ce que vous les modifiiez, comme si vous les aviez réglés à la main. {{key:Esc}} quitte l'outil, et {{ui:Undo}} n'annule que ce que vous avez dessiné.

Rien ne démarre lorsque rien n'est sélectionné, lorsqu'un mur et une porte (ou deux genres quelconques) sont sélectionnés ensemble, ou lorsque l'élément provient d'un fichier réalisé dans un autre logiciel. Une pièce, un plafond ou une toiture n'ont pas encore de réglages à copier, et une porte ou une fenêtre posée depuis la {{ui:Library}} est reposée depuis la Bibliothèque.

## Modifier plusieurs éléments à la fois

Sélectionnez plusieurs murs (ou plusieurs portes, ou plusieurs fenêtres) avec {{key:Shift}}+clic ou {{key:Mod}}+clic. **Propriétés** propose ce qu'ils ont en commun : {{ui:Change type…}}, la hauteur, la dimension. Une seule modification les règle tous, et une seule {{ui:Undo}} annule le tout.

## Bon à savoir

- Les valeurs s'affichent dans les {{ui:Units}} choisies sur la barre d'outils.
- Les murs, portes et fenêtres provenant d'autres logiciels affichent leurs données IFC dans **Propriétés** comme auparavant, sans cette boîte.
