---
title: Dessiner des murs
summary: Dessinez les murs d'un bâtiment sur le plan de chaque niveau en cliquant leurs angles ou en saisissant des longueurs ; les angles se rejoignent d'eux-mêmes, et les murs sont enregistrés au format IFC.
keywords: repérage, repérage par accrochage d'objets, otrack, f11, courbe, arc, ligne de référence, justification, mur, murs, dessiner, plan, plan d'étage, pièce, angle, jonction, type de mur, 2x6, 2x4, cmu, béton, hauteur, niveau, niveaux, étage, longueur saisie, ortho, accrochage
from: 5947040b
---

## Ce que vous allez faire

Dessinez les murs d'un bâtiment sur un plan de chaque niveau. Cliquez où un mur commence, puis chaque angle : BimCraft relie les angles pour vous, donne à chaque mur ses couches (bardage, panneau de contreventement, montants, plaque de plâtre …) et le monte jusqu'au niveau supérieur. La vue 3D montre les murs au fur et à mesure.

## Ouvrir le plan

1. Commencez un nouveau bâtiment ([Commencer un nouveau bâtiment](topic:start-a-new-building)) ou ouvrez un modèle IFC.
2. Cliquez sur {{ui:Draw}} dans la barre d'outils. Un nouveau bâtiment l'ouvre déjà activé.
3. Le plan d'un niveau s'affiche à gauche et la vue 3D à droite. Choisissez le niveau dans la liste en haut du plan, ou avec le bouton rond à côté, dans le panneau {{ui:Levels}}.
4. {{ui:Plan}}, {{ui:Scinder}} et {{ui:3D}} sont des outils de la rangée {{ui:View}} de la barre d'outils (les commandes PLAN, SPLIT et les touches fonctionnent comme avant). Utilisez {{ui:Plan}} pour le plan seul, {{ui:Scinder}} pour les deux, {{ui:3D}} pour fermer le plan. Lorsque la fenêtre est étroite (ou que la taille d'interface est grande), {{ui:Scinder}} place le plan au-dessus de la vue 3D au lieu de côté.

Le plan coupe le niveau à 4'-0" (1200 mm) au-dessus de son sol, comme le fait un plan d'étage. Faites défiler pour zoomer ; faites glisser avec le bouton central ou droit (ou maintenez {{key:Space}} et faites glisser) pour panoramiquer. Avec {{ui:Select}} actif, un glissement simple panoramique aussi. {{key:F}}, le pointeur sur le plan, l'ajuste à la fenêtre.

## Dessiner une pièce

1. Cliquez sur {{ui:Wall}} (ou appuyez sur {{key:W}}).
2. Choisissez le type de mur dans la première liste, par exemple **Extérieur 2×6** ou **Intérieur 2×4**.
3. Choisissez sa hauteur : **Jusqu'au niveau supérieur** (le mur suit ce niveau si celui-ci bouge), **Jusqu'à** un niveau plus haut pour un mur qui traverse plusieurs niveaux (hall d'escalier, pièce à double hauteur, pignon élevé), ou **Hauteur fixe** et saisissez-la. Un mur de ce type appartient au niveau où vous l'avez dessiné ; les plans des niveaux qu'il traverse le montrent plus clair, les pièces s'y arrêtent contre lui, et vous pouvez y placer des portes et fenêtres depuis ces plans (une porte repose sur le sol de ce niveau). Pour déplacer ou remodeler le mur lui-même, rendez-vous au niveau où il commence.
4. Cliquez où le premier mur commence.
5. Cliquez chaque angle. Chaque clic crée un mur ; le suivant commence là où le précédent s'est terminé. La longueur et l'angle s'affichent à côté du pointeur.
6. Cliquez à nouveau sur le premier point pour fermer la pièce. La ligne d'état indique combien de murs compte la pièce ; en mode ligne médiane, chaque mur reçoit sa couche extérieure du côté extérieur de la pièce.
7. Appuyez sur {{key:Esc}} (ou faites un clic droit, ou un double-clic) pour arrêter sans fermer.

Les angles se rejoignent d'eux-mêmes : deux murs se rencontrent en onglet ; un mur qui se termine sur un autre s'arrête à sa face (un T) ; trois murs ou plus en un même point partagent l'angle. Les murs qui se croisent restent tels quels.

Une pièce entière d'un coup : ouvrez {{ui:Shapes}} pour un rectangle, un rectangle tourné, un polygone, des arcs, des murs sur des lignes choisies ou autour d'un contour (voir [Formes de murs, scission, décalage, étirement et verrouillage](topic:wall-tools)).

## Choisir la référence de dessin

Choisissez **Centerline** (ligne médiane), **Inside face** (face intérieure) ou **Outside face** (face extérieure) avant le premier clic. Avec une face choisie, vos clics et longueurs saisies décrivent cette face ; BimCraft décale l'axe du mur de la moitié de l'épaisseur totale et relie les angles consécutifs. Choisissez **Outside on left** (extérieur à gauche) ou **Outside on right** (extérieur à droite) par rapport au sens de tracé. Pour un contour fermé dessiné dans le sens antihoraire, l'extérieur est à droite ; dans le sens horaire, à gauche. Avec **Inside face**, le corps du mur va du côté extérieur de votre ligne ; avec **Outside face**, de l'autre côté. Le dessin par face conserve le côté extérieur choisi lorsque vous fermez la boucle. Sur la ligne médiane, les murs qui ne ferment pas une pièce prennent le côté extérieur que vous avez choisi ; fermer une pièce règle à lui seul l'extérieur de chaque mur sur l'extérieur de la pièce, quel que soit le sens de tracé.

Changer le type de mur, la référence ou le côté extérieur termine la chaîne en cours. Près d'un angle qui s'inverse, les onglets longs sont coupés en laissant des extrémités d'équerre.

Pendant le dessin, une extrémité dans l'espace vide peut s'aligner horizontalement ou verticalement avec l'extrémité d'un mur ou un angle précédent. Un guide en tirets relie ce point au pointeur accroché. {{key:Shift}} garde le sens de tracé d'équerre ; l'alignement s'arrête alors dans ce sens. Les extrémités, milieux et intersections de murs proches gardent la priorité sur un alignement lointain.

## Suivre à partir d'un angle

Activez {{ui:Tracking}} (le bouton cible dans la rangée {{ui:View}} du plan, ou {{key:F11}} avec le pointeur sur le plan) pour aligner des points sur des angles sur lesquels vous vous êtes arrêté, sans tracer de lignes auxiliaires. Cela fonctionne dans {{ui:Wall}}, les outils de dessin ({{ui:Line}}, {{ui:Polyline}}, {{ui:Rectangle}}, {{ui:Hatch region}}) et les autres outils qui s'accrochent au plan.

1. Lancez un outil, puis posez le pointeur sur une extrémité de mur, un angle de face, un milieu ou une intersection de trame pendant une demi-seconde, sans cliquer. Une petite croix le marque : il est acquis. Reposez le pointeur dessus pour le lâcher.
2. Éloignez-vous tout de suite en ligne droite, en travers ou de haut en bas. Une ligne pointillée traverse le point et le pointeur, et l'étiquette ajoute `Track: 1200 < 0°`. Cliquez, ou saisissez une longueur et appuyez sur {{key:Enter}} : la longueur se mesure le long de la ligne pointillée, depuis le point acquis.
3. Acquérez un second point, puis déplacez-vous jusqu'à l'endroit où une ligne passant par l'un rencontre une ligne passant par l'autre (ou une ligne issue du dernier point cliqué) : le pointeur s'accroche à cette intersection.

Jusqu'à sept points sont conservés jusqu'à ce que vous changiez d'outil. {{key:Shift}} garde plutôt le sens d'équerre depuis le dernier point. Le réglage est mémorisé dans ce navigateur.

## Ligne de référence

Avec **Reference** sur **Outside face** ou **Inside face**, le mur garde cette face comme ligne de référence. Plus tard, si le mur s'épaissit ou si son extérieur est inversé, cette face reste en place et le mur grossit ou se retourne autour d'elle. Un mur droit qui la rejoint à un angle suit, de sorte que l'angle reste fermé. Vous pouvez changer la ligne de référence ensuite dans **Propriétés** : voir [Modifier un mur, une porte ou une fenêtre](topic:change-a-wall-or-door).

## Dessiner un mur courbe

1. Cliquez sur {{ui:Wall}}, puis choisissez **Curved** (courbe) dans la liste **Shape** de la rangée d'options.
2. Cliquez où le mur commence, puis où il finit.
3. Cliquez un point sur son arc. Ou saisissez la hauteur d'arc et appuyez sur {{key:Enter}}.
4. La chaîne continue depuis la fin du mur. Appuyez sur {{key:Esc}} pour la terminer.

Un mur courbe se raccorde aux murs à ses extrémités (les angles et les jonctions en T fonctionnent), crée des pièces, et reçoit portes et fenêtres le long de son arc. Elles restent des éléments droits, d'équerre au mur en leur milieu, et leur distance se mesure le long de l'arc. Un mur peut tourner de trois quarts de cercle au plus. Il s'accroche à ses extrémités et au milieu de son arc.

Pas encore réalisé pour les murs courbes : {{ui:Trim / extend}} et {{ui:Corner}}, l'ossature, les cotes automatiques du plan et l'accrochage le long de l'arc. Voir [Ce qui n'est pas encore réalisé](topic:not-built-yet).

## Saisir une longueur au lieu de cliquer

Après le premier clic, saisissez et appuyez sur {{key:Enter}} :

| Saisie | Dessine |
|---|---|
| `12'6"` ou `3810` | un mur de cette longueur, dans le sens que montre le pointeur |
| `12'6"<90` | de cette longueur, selon cet angle (degrés, dans le sens antihoraire depuis la droite) |
| `@3000,0` | jusqu'à un point situé à cette distance du dernier, en travers et vers le haut |
| `1200,3400` | jusqu'à ce point du plan |

Taper un nombre pendant que l'outil Mur est actif va directement dans la case {{ui:Length}}. En pieds et pouces, un nombre seul représente des pouces ; en millimètres, des millimètres. Vous pouvez toujours saisir l'unité : `3.5 m`, `10 ft`, `6 1/2"`.

## Accrochages

Chaque outil qui choisit un point du plan (Mur, {{ui:Move}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, les outils de cote et de texte, les lignes de dessin, les colonnes, les poutres, les dalles) s'accroche selon une seule liste. Voir [Accrochages](topic:snapping) pour chaque type, son repère et les réglages. Pour les murs :

- Les extrémités de murs, les angles de faces et le milieu d'un mur s'accrochent lorsque le pointeur est proche (un carré, un triangle).
- Là où deux murs se croisent, ligne médiane contre ligne médiane ou face contre face, le pointeur s'accroche à l'intersection (une croix dans un carré). L'intersection l'emporte sur le milieu d'un mur et sur le point le plus proche d'un mur.
- Depuis le dernier point, le pointeur s'accroche au pied de la perpendiculaire sur un mur, de sorte qu'un nouveau mur le rejoint à 90 degrés (un angle droit).
- Le pointeur s'accroche à la ligne médiane d'un mur ou à l'une de ses faces (une croix).
- Depuis le dernier point, le sens se fixe tous les 15 degrés lorsqu'il est proche (modifiez le pas dans {{ui:Settings}}, {{ui:Snapping}}) ; maintenez {{key:Shift}} pour le garder à 0, 90, 180 ou 270 degrés.
- Les directions libres arrondissent la longueur à 1/2" (ou 10 mm) ; réglez votre propre pas dans {{ui:Settings}}, {{ui:Snapping}}.

## Modifier, annuler, supprimer

- Chaque mur est une étape dans **Modifications** : {{ui:Undo}} et {{ui:Redo}} reprennent les murs et les remettent.
- Avec {{ui:Select}} actif, cliquez sur un mur dans le plan pour le choisir ; la vue 3D et **Propriétés** suivent. {{key:Delete}} supprime les murs choisis, et les murs qui leur étaient reliés sont de nouveau nettoyés.

## Niveaux

Le panneau {{ui:Levels}} liste chaque niveau avec son altitude et sa hauteur.

- Saisissez un nouveau nom, une altitude ou une hauteur et appuyez sur {{key:Enter}}. Changer la hauteur (ou l'altitude) d'un niveau décale les niveaux au-dessus de la même quantité, et les murs qui montent jusqu'à un niveau suivent.
- {{ui:Add a level on top}} ajoute un niveau au-dessus du plus haut, de même hauteur.
- {{ui:Add a level below}} ajoute un niveau sous le plus bas (un sous-sol), de même hauteur que celui-ci : son altitude est négative lorsque le niveau le plus bas est à 0, et aucun autre niveau ne bouge. Annuler l'enlève à nouveau.
- {{ui:Copy this level…}} redessine sur un autre niveau, ou sur un nouveau niveau au-dessus, ce qui se trouve sur le niveau que vous regardez : ses murs avec leurs portes et fenêtres, ses dalles et plafonds (pas les toitures). Les murs qui montaient jusqu'au niveau supérieur montent jusqu'au niveau supérieur du nouveau ; les pièces apparaissent d'elles-mêmes. Une seule {{ui:Undo}} annule le tout. Si l'autre niveau a déjà des murs, la copie s'y ajoute.
- {{ui:Units}} sur la barre d'outils choisit les unités (pieds et pouces, pouces, pieds décimaux, millimètres, centimètres ou mètres) pour tout ce que les outils de dessin affichent et lisent.

## Enregistrer

Cliquez sur {{ui:Save as IFC}}. Chaque mur est un mur IFC avec sa ligne médiane, sa forme reliée, son type et ses couches, `Pset_WallCommon` et ses quantités de base (longueur, hauteur, surfaces et volumes), de sorte que les autres logiciels BIM l'ouvrent et le planifient.

## Bon à savoir

- Les murs sont dessinés sur leur ligne médiane. L'épaisseur vient du type de mur.
- Le plan montre les murs dessinés ici remplis, et tout le reste (éléments de bibliothèque, modèles d'autres logiciels) coupé par le même plan, avec ce qui se trouve sous la coupe en traits fins.
- Les murs créés par d'autres logiciels apparaissent dans le plan, mais ne peuvent pas encore être modifiés avec ces outils.
