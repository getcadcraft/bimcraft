---
title: Élévations intérieures
summary: Créez une feuille qui montre les quatre murs d'une pièce vus de l'intérieur, avec cotes et repères, et enregistrez-la en PDF.
keywords: élévation intérieure, pièce, mur, meuble, cuisine, élévation, feuille, PDF, cote, repère, espace, A-501
from: 4dc3e4c3
---

## Ce que vous allez faire

Choisissez une pièce et obtenez une feuille qui montre ses quatre murs tels que vous les verriez en vous tenant à l'intérieur. Elle est conçue pour les cuisines, les salles de bains et toute pièce où vous devez voir les meubles, portes et fenêtres de chaque mur.

## Produire la feuille

1. Choisissez la pièce. Dans le plan, avec {{ui:Draw}} actif, cliquez à l'intérieur de la pièce. Dans la vue 3D ou dans l'arborescence du modèle, choisissez l'espace (un IfcSpace).
2. Dans **Propriétés**, cliquez sur {{ui:Interior elevations…}}.
3. La boîte de dialogue s'ouvre avec la feuille.
4. Cliquez sur {{ui:Download PDF}} pour l'enregistrer. Le fichier est nommé « <fichier> — Élévations intérieures — <pièce>.pdf » et c'est un PDF vectoriel.
5. Cliquez sur {{ui:Close}} lorsque vous avez terminé.

## Ce que montre la feuille

La feuille comporte quatre vues, deux par deux, à une seule échelle : la plus grande échelle standard qui tient. Ce sont **North wall** (mur nord), **East wall** (mur est), **South wall** (mur sud) et **West wall** (mur ouest). Un cartouche porte le numéro de feuille A-501, le titre « Élévations intérieures — » suivi du numéro et du nom de la pièce, le projet et la date.

Chaque vue est coupée au milieu de la pièce et regarde le mur de ce côté. Les murs latéraux, et tout ce qui y est coupé, comme une fenêtre, apparaissent en hachures grises autour de la vue. La vue s'arrête juste au-delà de la face du mur, de sorte que rien de ce qui se trouve derrière le mur n'apparaît.

Chaque vue comporte :

- la largeur de la pièce, indiquée dessous, de face intérieure à face intérieure ;
- la hauteur de la pièce, indiquée à côté, du sol jusqu'au niveau supérieur ;
- un repère sur chaque porte et chaque fenêtre de ce mur, avec sa marque (D1, W1 et ainsi de suite) : un rectangle pour les portes et un hexagone pour les fenêtres, sauf si le projet en dispose autrement (voir [Portes et fenêtres](topic:doors-and-windows), Formes des repères) ;
- un repère circulaire portant le numéro d'article sur chaque élément de bibliothèque placé devant ce mur : meubles, appareils et équipements.

:::note
Les vues sont produites à partir de la maquette chaque fois que vous ouvrez la boîte de dialogue ; elles correspondent donc toujours à la maquette. Déplacez un meuble, puis ouvrez à nouveau la boîte de dialogue.
:::

## Sur vos propres feuilles

Chaque mur de chaque pièce est aussi une vue que vous pouvez placer sur une feuille que vous créez : dans le navigateur de projet, cliquez sur {{ui:New sheet}}, puis, sous **Interior elevations**, ajoutez « 101 Kitchen — North wall » et les autres. Elle reçoit les mêmes cotes et repères.

## Pas encore disponible

Les élévations intérieures dans le jeu de plans généré (elles proviennent des **Propriétés** de la pièce ou de vos propres feuilles), les pièces qui ne sont pas majoritairement rectangulaires (la vue se présente comme un carré sur chaque côté de la boîte de la pièce), le dessin, les notes ou vos propres cotes sur ces vues, et le choix des murs à afficher. Voir [Ce qui n'est pas encore réalisé](topic:not-built-yet).
