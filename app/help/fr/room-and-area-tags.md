---
title: Repères de pièces et de surfaces
summary: Placez un repère portant le numéro, le nom et la surface sur une pièce ou une surface. Le repère la suit et sa taille se règle par sa hauteur sur papier.
keywords: repère, repère de pièce, repère de surface, repérer la pièce, repérer la surface, tout repérer, tout repérer ce qui ne l'est pas, étiquette, hauteur du texte, hauteur sur papier, annotation
from: 83b52b07
---

## Ce que vous allez faire

Repérez les pièces et les surfaces une à une ou toutes à la fois, et déplacez un repère là où il se lit bien.

## Où se trouvent les outils

- Dispositions à ruban : {{ui:Architecture}} › **Room & Area** › {{ui:Tag Room}} et {{ui:Tag Area}}.
- Disposition classique : la barre Dessin › menu {{ui:Rooms}}.
- Une pièce ou une surface choisie : Propriétés › {{ui:Add a tag}}.

## Étapes

1. Choisissez {{ui:Tag Room}} (Repérer la pièce) et cliquez dans une pièce, à l'endroit où le repère doit se trouver.
2. Ou appuyez sur {{ui:Tag all untagged}} (Repérer tout ce qui ne l'est pas) dans la ligne : chaque pièce de ce niveau qui n'a pas de repère en reçoit un, en son milieu. C'est une seule étape d'annulation.
3. Pour déplacer un repère, choisissez-le avec Sélectionner et faites-le glisser. Propriétés comporte {{ui:Put it back in the middle}} (Le remettre au milieu).
4. {{ui:Tag Area}} (Repérer la surface) fonctionne de la même façon pour les surfaces.

## Ce que fait un repère

- Il indique le numéro, le nom et la surface, dans vos unités d'affichage.
- Il suit sa pièce : renommez la pièce, déplacez un mur, et les mots et l'emplacement du repère changent dans la même étape.
- Sa taille se règle sur papier : {{ui:Text height on paper}} (Hauteur du texte sur papier) est en millimètres (2.5 au départ). À l'échelle de vue 1:50, un repère de 2.5 mm mesure 125 mm de haut dans la maquette ; à 1:100, 250 mm.
- Une pièce qui a un repère affiche le repère au lieu de son étiquette simple.
- Lorsque sa pièce ou sa surface disparaît, le repère disparaît avec elle. Annuler les rétablit tous deux.

## Sur un modèle venu d'un autre logiciel

Lorsque vous ouvrez un fichier IFC au lieu de dessiner le modèle, ses pièces sont les espaces propres au fichier. {{ui:Tag Room}} et {{ui:Tag all untagged}} les repèrent aussi : cliquez à l'intérieur d'un espace sur le plan. Le contour de l'espace est tiré de sa forme, le repère se place en son milieu, et la surface est la surface nette de plancher propre au fichier lorsqu'il en indique une, sinon l'aire de ce contour. {{ui:Room}} choisit un tel espace et affiche sa surface et son périmètre ; son nom et son numéro restent tels que le fichier les donne.

## Dans l'IFC

Un repère est une IfcAnnotation (ObjectType ROOMTAG ou AREATAG) dont le texte est un littéral de texte, avec le GlobalId de l'élément qu'il désigne. Le texte du fichier donne la surface en mètres carrés.

## Pas encore disponible

- Les formes de repères que vous dessinez vous-même, et une ligne de repère. Les formes de repères de portes et de fenêtres sont réalisées : rectangle, cercle, hexagone ou pilule, avec une deuxième ligne (voir [Portes et fenêtres](topic:doors-and-windows)). Les formes de repères de pièces et de surfaces restent telles quelles.
- Les repères sur les murs font l'objet d'un outil distinct (voir les styles de repères des feuilles).

Voir aussi [Pièces et séparateurs de pièces](topic:rooms-and-separators).
