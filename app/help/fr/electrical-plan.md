---
title: Le plan électrique
summary: Placez prises, interrupteurs, luminaires, capteurs, boîtes de dérivation et tableaux sur le plan avec les mêmes symboles que le module Électricité de CadCraft, reliez les interrupteurs aux luminaires qu'ils commandent, et listez les appareils et les circuits dans les nomenclatures.
keywords: électricité, plan électrique, prise, prise de courant, double prise, interrupteur, va-et-vient, variateur, luminaire, plafonnier, spot encastré, downlight, détecteur de mouvement, boîte de dérivation, tableau, tableau de distribution, circuit, charge, watts, ampères, départ d'interrupteur, nomenclature des appareils, nomenclature des tableaux
from: d42cd070
---

## Ce que vous allez faire

Dessinez le plan électrique de la maison dans la maquette : prises, interrupteurs et tableaux sur les murs, luminaires et capteurs au plafond. Chaque appareil est un véritable élément électrique du fichier IFC, avec son repère, son circuit et sa charge, et les interrupteurs se souviennent des luminaires qu'ils commandent.

## Placer des appareils

1. Sur un niveau, ouvrez {{ui:Build}} et choisissez {{ui:Electrical}}.
2. Choisissez l'appareil : prises (puissance, données, téléphone, audio-vidéo), interrupteurs et capteurs (un thermostat et une minuterie aussi), luminaires, détecteurs et alarmes, une boîte de dérivation, un tableau ou un sous-tableau.
3. Saisissez un **Circuit** si vous le connaissez (un nom quelconque : 1, 2, A-3). Laissez **Hauteur de pose** vide pour la hauteur habituelle de cet appareil.
4. Cliquez sur le plan. Les prises, interrupteurs et tableaux se posent sur la face du mur le plus proche, tournée vers la pièce ; les luminaires, capteurs et boîtes de dérivation se posent au plafond, à l'endroit où vous cliquez.

Les appareils reçoivent leur repère au moment de leur placement : **R** pour les prises, **S** pour les interrupteurs, **L** pour les luminaires, **M** pour les détecteurs de mouvement, **J** pour les boîtes de dérivation, **P** pour les tableaux. Les appareils posés sur un mur se déplacent avec lui lorsque vous déplacez le mur.

Vous préférez parcourir par image ? Ouvrez la **Palette de symboles** depuis {{ui:Build}} pour trouver un appareil par son nom, marquez ceux que vous utilisez et placez-les d'un clic : voir [La palette de symboles](topic:symbol-palette).

## Relier les interrupteurs aux luminaires

1. Choisissez un interrupteur (ou un détecteur de mouvement) et cliquez sur **Relier les luminaires** dans **Propriétés**.
2. Cliquez sur chaque luminaire qu'il commande. Cliquez à nouveau sur un luminaire relié pour le dissocier.
3. Appuyez sur {{key:Enter}} ou cliquez sur **Terminé**.

Le plan trace une courbe en tirets de l'interrupteur à chacun de ses luminaires. Les **Propriétés** d'un luminaire indiquent quels interrupteurs le commandent.

## La pièce où se trouve un appareil

Chaque appareil connaît la pièce où il se trouve. Un appareil posé sur un mur est dans la pièce qu'il regarde ; un appareil de plafond est dans la pièce qu'il surplombe. Les Propriétés affichent **Pièce**, et la nomenclature **Appareils électriques** a une colonne **Pièce** (numéro et nom, par exemple 101 Cuisine).

Elle reste à jour : renommez ou renumérotez la pièce, déplacez l'appareil ou déplacez un mur, et la pièce suit dans la même étape. Un appareil posé sur la face extérieure d'un bâtiment, ou dans un espace qui n'est pas une pièce, indique qu'il n'est pas dans une pièce.

La pièce est aussi écrite dans le fichier, dans l'ensemble de propriétés de l'appareil `CadCraft_Location` (Room, RoomNumber, RoomName) ; ainsi Rechercher, Colorer selon une propriété et une nomenclature d'étiquettes peuvent l'utiliser, tout comme un autre logiciel. Les symboles du plan et les éléments liés à un symbole reçoivent le même ensemble ; voir [Palette de symboles](topic:symbol-palette).

## Laisser votre assistant les placer

Avec un assistant connecté (Paramètres › Assistants, avec les modifications autorisées), vous pouvez demander des appareils en mots : « place une double prise tous les 2 m le long des murs du séjour, à 300 mm de hauteur, sur le circuit 3 », ou « ajoute un plafonnier avec son interrupteur près de la porte ». L'assistant utilise cinq outils : `devices_add`, `device_change`, `lights_set`, `devices_delete` et `devices_list`. Ils créent les mêmes appareils que l'outil Électricité, sur les mêmes murs et avec les mêmes repères, circuits, charges et hauteurs, et chaque appel est une seule étape d'annulation.

Un appareil ne reçoit jamais un genre que l'outil Électricité ne possède pas : un genre inconnu est refusé et l'assistant reçoit la liste. Une prise ou un interrupteur doit se trouver à moins de 600 mm d'une face de mur, comme un clic, sinon l'appel est refusé et rien n'est placé. Les hauteurs par défaut sont en millimètres : 300 pour les prises, 1100 pour les interrupteurs ; un appareil de plafond est suspendu au plafond.

## Modifier et lister

Choisissez un appareil pour modifier son repère, son circuit, sa charge (en watts) et sa hauteur de pose. Choisissez-en plusieurs pour les mettre tous sur un même circuit d'un coup. Appuyez sur {{key:Delete}} pour en retirer un ; un luminaire supprimé est retiré de ses interrupteurs.

Un circuit peut être plus qu'une étiquette : il peut appartenir à un tableau, avec un disjoncteur et un câble, et être vérifié pour la charge et la chute de tension. Voir [Circuits, nomenclature des tableaux et chute de tension](topic:electrical-circuits). Si vos murs sont dans un modèle lié, voir [Utiliser les pièces et les murs d'un modèle lié](topic:linked-models-for-services).

Dans {{ui:Schedules}}, choisissez **Appareils électriques** pour chaque appareil avec son niveau, son circuit, sa charge, sa hauteur et les luminaires que commande chaque interrupteur, ou **Circuits** pour les appareils de chaque circuit, la charge totale et le courant. Les deux figurent aussi sur la nomenclature de la jeu de plans : voir [Façades, coupes et feuilles](topic:sheets).

:::note
Les hauteurs de pose et les charges sont des valeurs de planification par défaut (une prise à 16" de haut et 200 W, un interrupteur à 48", un plafonnier de 60 W), et non un dimensionnement : l'électricien ou l'ingénieur dimensionne les circuits et vérifie le code.
:::

:::tip
Les symboles sont ceux que le module Électricité de CadCraft dessine sur les plans d'installation : un plan issu de l'une ou l'autre application se lit donc de la même façon.
:::
