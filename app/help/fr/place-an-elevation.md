---
title: Placer une façade et ouvrir sa vue
summary: Posez un repère de façade sur le plan d'étage, orientez-le dans le sens où elle regarde, puis retrouvez son dessin dans le navigateur de projet, modifiez-le et placez-le sur une feuille. Étapes pour les dispositions à ruban et pour la disposition classique.
keywords: façade, vue de façade, repère de façade, repérage de façade, nouvelle façade, créer une façade, façade extérieure, vue de côté, vue de face, vue depuis un point, où est ma façade, ouvrir une façade, façade sur une feuille, inverser la façade, renommer une façade, façade nord, vues en mosaïque, vue partagée, plan et 3D côte à côte
from: 17e1f7ee
---

## Ce que vous allez faire

Créez une façade qui vous est propre : un dessin du bâtiment vu depuis un point que vous choisissez, dans la direction que vous choisissez. Cela demande deux clics sur un plan d'étage. Le dessin est ensuite listé avec les autres façades du bâtiment.

:::note
Les quatre côtés existent déjà. Chaque bâtiment a des façades Nord, Est, Sud et Ouest dans le {{ui:Project browser}} sous {{ui:Elevations}}, sans rien placer, et chaque plan d'étage montre un repère pour chacune d'elles à l'extérieur du bâtiment (un cercle avec sa lettre et un pointeur plein vers la face). Cliquez sur un repère pour ouvrir cette façade comme vue. Les repères s'éloignent lorsque le bâtiment s'agrandit. Placez-en un à vous lorsque vous voulez une vue depuis un autre endroit : d'équerre à une aile en biais, depuis l'intérieur d'une cour, ou d'un mur à l'intérieur d'une pièce.
:::

## Où se trouve l'outil

- Dispositions à ruban : {{ui:View}} › **Create** › {{ui:Elevation}}.
- Disposition classique : activez {{ui:Draw}}. {{ui:Elevation}} et {{ui:Section}} sont des boutons de la rangée Dessin, à côté de {{ui:Ceiling}} et {{ui:Roof}}.
- Tout style de menus : la commande s'appelle Elevation ; la palette de commandes la trouve, et la ligne de commande accepte ELEVATION.

## Étapes

1. Choisissez {{ui:Elevation}}. Une façade se place sur un plan d'étage ; si vous étiez dans la vue 3D, BimCraft affiche donc le plan du niveau où vous étiez. Le pointeur indique **Click where the elevation stands** (cliquez où se trouve la façade).
2. Cliquez le point d'où la vue est prise. Pour une façade extérieure, cliquez à l'extérieur du bâtiment, à quelque distance du mur que vous voulez voir.
3. Le pointeur indique maintenant **Click the way it looks** (cliquez dans le sens de la vue). Approchez-vous du bâtiment : une flèche indique la direction, et le petit trait qui traverse votre premier clic est le bord depuis lequel la vue regarde. Cliquez.
4. Un cercle portant un numéro et un pointeur apparaît sur le plan. C'est le repère de façade. Le premier s'appelle 1, le suivant 2.
5. Appuyez sur Échap pour terminer, ou continuez et placez-en un autre.

Placer un repère est une étape : {{key:Mod+Z}} l'annule.

## Ouvrir le dessin

Le plan reste devant vous après le second clic. Le dessin se trouve dans le {{ui:Project browser}} :

1. Cliquez sur le repère dans le plan, ou ouvrez {{ui:Elevations}}. La vôtre est listée après les quatre côtés sous le nom **Elevation 1**.
2. Cliquez sur sa ligne (ou sur le bouton crayon {{ui:Edit in this view}}) pour voir le dessin dans la zone du plan et travailler dedans : déplacer murs, portes, fenêtres et niveaux, ajouter des notes et des cotes. Voir [Modifier dans les façades et les coupes](topic:edit-in-elevations).
3. Une ligne de plan vous ramène au plan. Pour placer la vue sur une feuille à vous, voir [Vues et feuilles](topic:views-and-sheets).

Dans la disposition classique, le navigateur de projet se trouve dans le panneau de gauche pendant que {{ui:Draw}} est activé. Dans les dispositions à ruban, c'est l'onglet {{ui:Project Browser}} sous Propriétés.

## Ce que montre la vue

- Tout ce qui se trouve devant le repère, dans la mesure où le bâtiment s'étend. Rien derrière lui.
- Les niveaux, avec leurs noms et leurs hauteurs.
- Si le repère se trouve à l'intérieur du bâtiment, tout ce dans quoi il se trouve est coupé à cet endroit, comme le fait une coupe. Pour une façade extérieure propre, placez-vous à l'extérieur.

## La modifier

Choisissez le repère dans le plan (maintenez Ctrl ou Maj et cliquez son cercle avec {{ui:Select}} ; un simple clic ouvre sa vue). Propriétés comporte :

- {{ui:Label}} : son numéro, ou un nom à vous, jusqu'à 8 caractères.
- {{ui:Flip the view}} : regarder dans le sens opposé depuis le même endroit.
- {{ui:Look as far as}} : jusqu'où la vue porte devant le repère. 0 montre tout.

Appuyez sur Suppr pour supprimer le repère et son dessin. Annuler les remet tous deux en place.

:::tip
Pour voir le plan et la vue 3D en même temps pendant votre travail, utilisez {{ui:View}} › **Windows** › {{ui:Tile Views}} dans les dispositions à ruban, ou {{ui:Split}} (Scinder) dans la disposition classique. Un clic sur un onglet de vue revient à une seule vue.
:::

## Limites

- Un repère ne peut pas encore être glissé ni tourné dans le plan. Supprimez-le et replacez-le, ou utilisez {{ui:Flip the view}}.
- Dans la liste des vues que vous pouvez ajouter à une feuille, une façade à vous est listée avec les coupes.
- Les repères de portes et de fenêtres sont dessinés sur les quatre façades des côtés, et non sur une façade que vous avez placée.

## Dans l'IFC

Le repère est enregistré dans le fichier comme une IfcAnnotation nommée « Elevation 1 », avec le type d'objet « Elevation marker » (repère de façade), au niveau où il a été placé. Un autre logiciel l'affiche comme une annotation ; le dessin lui-même est produit par BimCraft à partir de la maquette chaque fois.
