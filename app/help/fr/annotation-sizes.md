---
title: Dessiner à taille réelle, annoter à l'échelle
summary: Le bâtiment est toujours dessiné en grandeur réelle. Textes, cotes, repères, noms de pièces, bulles de trame et symboles sont dimensionnés sur papier, en millimètres tels qu'imprimés, et gardent cette taille lorsque l'échelle d'un dessin passe de 1:100 à 1:50.
keywords: échelle d'annotation, annotatif, taille du texte, hauteur du texte, hauteur sur papier, taille du texte de cote, taille de repère, taille du nom de pièce, bulle de trame, taille de symbole, échelle du dessin, 1:50, 1:100, standard de bureau, lettrage, dessiner au 1:1, grandeur réelle, texte de feuille
from: eb90ac5d
---

## Ce que vous allez faire

Réglez une fois pour le bâtiment la hauteur des caractères de vos dessins sur papier. Vous ne mettez jamais la maquette à l'échelle et vous ne redimensionnez jamais un texte selon une échelle : BimCraft calcule la taille à partir de la hauteur sur papier et de l'échelle du dessin.

## Fonctionnement

- La maquette est en grandeur réelle. Un mur de 10 m de long fait 10 000 mm à toutes les échelles.
- Une annotation a une **hauteur sur papier** : la hauteur d'une lettre capitale sur la feuille imprimée, en millimètres.
- À l'échelle 1:100, un texte de 2.5 mm fait 250 mm de haut dans la maquette ; à 1:50, 125 mm. Sur papier, il fait 2.5 mm dans les deux cas.
- Les symboles de plan (électricité, plomberie) sont dessinés en millimètres sur papier et suivent la même règle.

## Étapes

1. Ouvrez le navigateur de projet. Sous {{ui:Sheets}}, cliquez sur {{ui:Annotation sizes…}}.
2. Saisissez une hauteur en millimètres pour les types que vous voulez régler : {{ui:Notes and labels}}, {{ui:Dimension text}}, {{ui:Tags and level names}}, {{ui:Room names}}, {{ui:Grid bubble letters}}, {{ui:View titles on sheets}} et {{ui:Schedule text}}. Une case vide conserve la taille propre à BimCraft, affichée en gris.
3. Cliquez sur {{ui:Save}}. C'est une seule étape que vous pouvez annuler.

La même boîte de dialogue règle la forme et la deuxième ligne des repères de portes et de fenêtres : voir [Portes et fenêtres](topic:doors-and-windows), Formes des repères.

Toute feuille, le jeu de plans, le PDF du plan, ainsi que les façades et les coupes, utilisent désormais ces dimensions. L'écart entre une ligne de cote et son texte, la taille d'une bulle de trame et la hauteur d'une ligne de nomenclature grandissent avec leur texte.

## Un plan avec une échelle propre

Donnez une échelle au plan dans sa portée de vue ({{ui:Scale}}, voir [Vues et feuilles](topic:views-and-sheets)). Alors :

- à l'écran, les noms de pièces, les repères, les textes de cote et les bulles de trame sont dessinés à leur taille imprimée par rapport à la maquette, de sorte que ce que vous voyez est ce que montrera la feuille ;
- les symboles de plan et leurs repères sont dimensionnés pour cette échelle. Passez de 1:100 à 1:50 : ils sont deux fois plus petits dans la maquette et identiques sur papier.

Un plan sans échelle propre garde son texte d'écran fixe, et ses symboles sont dimensionnés pour 1:50 (1/4" = 1'-0" en pieds et pouces), comme auparavant.

## Les dimensions de votre bureau

Avec le module Default Policies activé, réglez les hauteurs du bureau dans Paramètres › Général › Default Policies › {{ui:Annotation sizes on paper}}, soit Dimensions des annotations sur papier. Un nouveau bâtiment les reprend lorsque vous cliquez sur {{ui:Create}}. Dans un bâtiment déjà commencé, la boîte de dialogue propose {{ui:Use my office's sizes}}. Voir [Default Policies](topic:default-policies).

## Les dimensions d'un jeu de règles

Un jeu de règles peut donner les hauteurs de texte qu'exige son lieu (le module Réglementation du bâtiment, conventions de dessin). Cochez le jeu dans Paramètres › {{ui:Building regulations}}, puis, dans la boîte de dialogue, cliquez sur {{ui:Use a regulation pack's sizes}} : les cases se remplissent ; vérifiez-les et enregistrez. Une taille donnée en points par un jeu est une taille de police, et elle est convertie en hauteur de capitale : vérifiez-la. Rien n'est réglé tant que vous n'avez pas enregistré.

## Ce que vous devez voir

- La même hauteur de texte en millimètres sur une feuille au 1:100 et sur une feuille au 1:50, alors que le plan lui-même est deux fois plus grand au 1:50.
- Les dimensions suivent le bâtiment : elles sont enregistrées dans son fichier IFC.

## Bon à savoir

- Les dimensions propres à BimCraft sont celles que ses feuilles ont toujours utilisées (environ 1.5 mm pour les capitales des cotes). Ce ne sont pas des normes de dessin : réglez celles de votre bureau.
- Une hauteur doit être comprise entre 0.5 et 50 mm.
- Le lettrage du cartouche et les légendes de repères ne sont pas concernés : ils gardent leurs propres tailles.
