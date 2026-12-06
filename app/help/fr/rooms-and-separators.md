---
title: Pièces et séparateurs de pièces
summary: Choisissez une pièce pour la nommer et la numéroter, et lisez sa surface, son périmètre et son volume. Dessinez un séparateur de pièce là où deux pièces se rejoignent sans mur entre elles.
keywords: limite d'espace, IfcRelSpaceBoundary, hauteur de pièce, hauteur de plafond, volume de pièce, pièce, pièces, séparateur de pièce, ligne de séparation, espace, IfcSpace, nom, numéro, surface, périmètre, volume, plan ouvert, diviser une pièce, cuisine et séjour, non fermé
from: 41febf9d
---

## Ce que vous allez faire

Nommez les pièces que forment les murs, et divisez une pièce ouverte en deux sans mur.

## Où se trouvent les outils

- Dispositions à ruban : {{ui:Architecture}} › **Room & Area** › {{ui:Room}} et {{ui:Room Separator}}.
- Disposition classique : la barre Dessin › menu {{ui:Rooms}}.
- Tout style de menus : les commandes s'appellent Room et Room Separator ; la palette de commandes les trouve.

## Étapes

1. Dessinez les murs. Chaque boucle fermée de murs est déjà une pièce : BimCraft la crée, la numérote et lui donne sa surface au fur et à mesure du dessin.
2. Choisissez {{ui:Room}}. Passez le pointeur sur le plan : la pièce sous le pointeur s'éclaire avec sa surface, son périmètre et son volume.
3. Pour nommer les pièces rapidement, saisissez d'abord un {{ui:Name}} et un {{ui:Number}} dans la ligne, puis cliquez dans la pièce. Le numéro s'incrémente d'une unité pour la pièce suivante (101, 102 ; A-09, A-10).
4. Ou cliquez simplement sur une pièce : elle est choisie, et Propriétés affiche son nom, son numéro, sa surface, son périmètre, son volume et son repère.
5. Pour diviser une pièce ouverte, choisissez {{ui:Room Separator}} et cliquez deux points : d'un mur à un autre, ou d'un mur à un autre séparateur. Continuez à cliquer pour une chaîne ; Entrée, Échap ou un double-clic la termine.

## Ce que fait un séparateur

- Il délimite les pièces comme un mur sans épaisseur. Les surfaces des deux pièces s'additionnent exactement pour donner la pièce d'origine.
- La pièce qui contient le milieu de l'ancienne pièce garde son nom et son numéro. L'autre est nouvelle.
- Un séparateur qui s'arrête en plein espace, sans toucher rien à une extrémité, ne divise rien. Prolongez-le et il divisera.
- La partie d'un séparateur située dans un mur est ignorée, de sorte que vous pouvez vous accrocher aux axes des murs.
- Choisissez un séparateur et appuyez sur Suppr pour le supprimer : les deux pièces redeviennent une seule. Annuler le remet en place.

## S'il n'y a pas de pièce là où vous cliquez

La ligne d'état l'indique : les murs ne se referment pas à cet endroit. Fermez l'interstice, ou dessinez un séparateur en travers. Rien n'est refusé ; il n'existe simplement pas encore de pièce fermée.

## Dans l'IFC

Une pièce est une IfcSpace avec son numéro (Name), son nom (LongName) et Qto_SpaceBaseQuantities : NetFloorArea, NetPerimeter, Height, FinishCeilingHeight, NetVolume. Sa hauteur est celle du plafond dessiné dedans ({{ui:Build}} › {{ui:Ceiling}}) lorsqu'elle est inférieure au niveau, sinon la hauteur jusqu'au niveau supérieur ; le volume est la surface multipliée par cette hauteur. Si vous modifiez ou supprimez le plafond, la pièce suit.

Chaque pièce est liée à ce qui la délimite par des limites d'espace (IfcRelSpaceBoundary, nommées 1stLevel) : une pour chaque mur le long duquel elle se trouve (marquée EXTERNAL pour un mur à l'extérieur du bâtiment, INTERNAL pour un mur à l'intérieur), et une pour son plancher et une pour son plafond lorsqu'ils sont dessinés. Chacune porte sa face sous forme de géométrie : la face du mur jusqu'à la hauteur de la pièce, le plancher et le plafond sous forme du contour de la pièce. Les outils de surface et d'énergie les lisent. Une maquette enregistrée avec une version plus ancienne de BimCraft les reçoit la prochaine fois que quelque chose change sur ce niveau.

Un séparateur de pièce est une IfcVirtualElement, l'entité que prévoit IFC pour une limite qui n'est pas construite. Il a une ligne et pas de corps, de sorte qu'un autre logiciel n'y lit aucun mur et ne compte rien pour lui.

## Pas encore disponible

- Les séparateurs courbes.
- Une pièce qui suit un plafond incliné : le volume est la surface multipliée par une seule hauteur.
- Les limites d'espace des séparateurs de pièce (VIRTUAL), et les limites de second niveau (faces de murs avec portes et fenêtres découpées, divisées là où change l'autre côté).

Voir aussi [Repères de pièces et de surfaces](topic:room-and-area-tags), [Surfaces et limites de surfaces](topic:areas-and-area-boundaries).
