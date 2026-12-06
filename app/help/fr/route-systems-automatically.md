---
title: Tracer automatiquement gaines, évacuations, tuyauteries d'eau et de fluide frigorigène
summary: Dans la vérification des conflits, BimCraft trouve un chemin à travers la maquette ouverte pour les gaines, l'évacuation gravitaire, l'eau froide et chaude, et les tuyauteries de fluide frigorigène en split ou multi-split, puis dessine les tronçons avec leurs raccords en une seule étape d'annulation. Une aide au dessin : dimensions, pentes et vérifications proviennent des tables du logiciel et des nombres que vous saisissez ; rien ici n'indique qu'un projet respecte un code.
keywords: tracé automatique, traçage automatique, tracer les gaines, tracer les tuyaux, évacuation, eaux usées, gravitaire, colonne, ventilation, siphon, eau, eau chaude, boucle de retour, recirculation, fluide frigorigène, split, multi-split, VRF, longueur équivalente, kit de dérivation, culotte
from: 73ceac5b
---

## Ce que vous allez faire

Laissez BimCraft organiser un réseau de tronçons entre les connecteurs qui se trouvent déjà dans la maquette, en contournant murs et poutres, puis vérifiez-le par rapport à des nombres que vous pouvez voir.

## Étapes

1. Ouvrez la maquette et la vérification des conflits. Sous **Route ducts automatically** (tracer les gaines automatiquement), choisissez une centrale de traitement d'air et ses terminaux, et saisissez le débit d'air de chaque terminal ; ou, sous **Route other systems automatically** (tracer les autres systèmes automatiquement), choisissez un système. Le débit d'air saisi est conservé sur chaque terminal (dans la maquette et dans le fichier IFC enregistré), de sorte que {{ui:Calculations}} > **Ducts** dimensionne à partir de lui sans que vous le ressaisissiez.
2. **Évacuation des eaux usées par gravité.** Saisissez la position de la sortie et, si vous les avez, celles des colonnes. Cochez **Route every storey in one go** (tracer tous les niveaux d'un coup) pour prendre chaque niveau qui comporte des appareils : les évacuations de chaque niveau rejoignent la colonne à leur propre hauteur, et la colonne va du dessus du robinet le plus haut jusqu'à son pied. Appuyez sur {{ui:Route}}.
3. **Siphon jusqu'à la ventilation.** Le panneau liste la distance de chaque siphon à sa ventilation. Saisissez le maximum autorisé par votre code dans **Most from a trap to its vent** (au plus à partir d'un siphon jusqu'à sa ventilation) ; tout appareil qui le dépasse est listé comme non traité, avec le nombre de millimètres en trop. Cochez **Vent through the stack** (ventilation par la colonne) lorsque les appareils n'ont pas leur propre piquage de ventilation : la distance se mesure alors jusqu'à la colonne. BimCraft ne fournit pas de table de code pour cela : c'est vous qui saisissez le nombre.
4. **Eau froide et chaude.** Choisissez la source, saisissez la pression à la source et la pression dont vous avez besoin à un appareil. Cochez **Hot water** (eau chaude), choisissez le raccord chaud du chauffe-eau, et cochez **Return loop** (boucle de retour) pour terminer une ligne de retour sur le raccord **hot-return** du chauffe-eau, ou sur tout autre raccord que vous choisissez (celui-ci s'arrête 150 mm avant, ouvert, pour que vous le raccordiez).
5. **Split, multi-split et VRF.** Choisissez l'unité extérieure, cochez les unités intérieures et saisissez la puissance de chacune. Saisissez les limites indiquées par les données de votre fabricant. Saisissez la **longueur équivalente** d'un coude et d'un kit de dérivation (valeurs du fabricant) ; la plus longue et la longueur totale sont alors vérifiées sur les longueurs équivalentes.
6. Appuyez sur {{ui:Route}}. Le panneau indique combien de tronçons il a dessinés, et ce qu'il n'a pas pu faire et pourquoi. {{ui:Undo}} annule tout en une seule étape.

## Ce que vous devez voir

Des tuyaux avec coudes, tés et réductions (une colonne de gaine descend à la dimension propre de chaque diffuseur par une transition, de sorte que Vérifier les raccordements ne trouve aucune dimension incompatible) ; des évacuations qui descendent au moins de la plus petite pente de leur dimension ; des piquages de ventilation sur les appareils ; des tronçons de fluide frigorigène en paire liquide et gaz qui tourne dans le même sens à chaque angle, avec un kit de dérivation marqué là où une branche quitte la conduite principale.

## Bon à savoir

- Lorsqu'une évacuation rejoint une autre évacuation, la dérivation s'incline vers elle à 45 degrés dans le sens de l'écoulement, et la maquette y dessine une **wye** (culotte, un raccord de tuyau de type jonction, nommé Wye). Lorsque l'évacuation n'a pas la place droite nécessaire (un coude, un changement de dimension ou une autre dérivation proche) ou que le bras incliné rencontrerait quelque chose dans la maquette, la dérivation arrive d'équerre et la maquette dessine un té. Vérifier si la distance du siphon à la ventilation est admise vous revient.
- L'eau chaude utilise le raccord chaud propre de l'appareil lorsque sa famille en a un, et un raccord situé à 100 mm à côté du raccord froid lorsqu'elle n'en a pas.
- Les tronçons de fluide frigorigène commencent entre les deux ports de chaque unité. Lorsque les deux ports d'une unité sont trop proches pour un coude, la paire reste centrée entre eux.
- Le réseau d'eau utilise la courbe de demande et les nombres de frottement affichés dans les calculs ; remplacez-les par ceux de votre code avant de vous fier aux pressions.
- Les grandes maisons peuvent prendre une demi-minute ou plus, surtout pour le réseau d'eau chaude.
- C'est une aide au dessin. Une personne qualifiée vérifie les dimensions, pentes, ventilations et pressions par rapport au code applicable.

## Suite

[Vérifier les conflits](topic:clash-check) · [Vérifier les tuyaux et gaines par rapport à la structure](topic:mep-against-structure) · [Raccordements entre tuyauteries et équipements](topic:mep-connections)
