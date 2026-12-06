---
title: Finitions des pièces et nomenclatures de finitions
summary: Indiquez ce qui recouvre le sol, les murs et le plafond de chaque pièce, ajoutez des zones comme une crédence carrelée, et obtenez des nomenclatures de finitions par pièce, par mur et par zone, avec les surfaces, les nombres de carreaux coupes comprises et les volumes de support.
keywords: papier peint, rouleaux de papier peint, lés, répétition de motif, demi-chute, plan de coupe, finition, finitions, nomenclature des finitions, finitions de pièces, finition de sol, finition de mur, finition de plafond, plinthe, carrelage, carreaux, carreaux coupés, nombre de carreaux, chute, support, chape, panneau de fond, plâtre, zone, crédence, lambris d'appui, zone humide, intérieur, quantités
from: 841852ec
---

## Ce que vous allez faire

Indiquez une fois à BimCraft la finition de chaque pièce. Les nomenclatures de finitions donnent ensuite les surfaces, les carreaux à commander et les volumes de support, et suivent le modèle.

## Étapes

1. Activez {{ui:Draw}}, ouvrez **Schedules** dans le panneau de gauche et cliquez sur **Room finishes**.
2. Sous **Finish types** (types de finition), cliquez sur **Add a finish type** (ajouter un type de finition). Donnez-lui un nom, un genre (Tile, Sheet, Coat ou Board, soit carrelage, feuille, enduit ou panneau) et une épaisseur. Pour un carreau, indiquez la longueur et la largeur du carreau, le joint et une marge de chute en pourcentage. Si quelque chose se trouve sous la finition (une chape, un panneau de fond, une couche d'enduit), nommez-le sous **Substrate** (support) et indiquez son épaisseur.
3. Sous **Rooms** (pièces), choisissez la finition de sol, de mur et de plafond de chaque pièce. Saisissez un nom de plinthe et sa hauteur si la pièce en a une.
4. Sous **Zones**, cliquez sur **Add a zone** (ajouter une zone) pour une partie de pièce qui reçoit une autre finition :
   - une zone de **mur** est une bande comprise entre deux hauteurs au-dessus du sol (une crédence carrelée de 0 à 1200, un lambris d'appui). Elle se trouve sur chaque mur de la pièce, ou choisissez des murs de cette pièce dans le modèle et cliquez sur le bouton **On** pour la limiter à ceux-là ;
   - une zone de **sol** ou de **plafond** est une surface que vous saisissez. Elle est retirée de la finition propre à la pièce.
5. Cliquez sur **Save**. C'est une étape d'annulation. Les longueurs se saisissent dans les unités du projet.

## Les nomenclatures

Quatre entrées s'ajoutent à la liste Schedules :

- **Finishes by room** (finitions par pièce) : chaque pièce avec sa finition de sol, de mur et de plafond, leurs surfaces, et la plinthe avec sa longueur.
- **Finishes by wall** (finitions par mur) : chaque tronçon de mur du côté d'une pièce et la bande de celui-ci couverte par une finition, avec sa longueur, sa surface brute, les déductions, la surface nette et, pour les carreaux, les carreaux entiers, les carreaux coupés et les carreaux à commander.
- **Finishes by zone** (finitions par zone) : chaque zone avec sa finition, sa surface nette, ses carreaux et son volume de support.
- **Finish quantities** (quantités de finitions) : une ligne par finition : surface nette, carreaux entiers et coupés, carreaux à commander, le support et son volume, et le volume de la finition elle-même.

Regroupez, totalisez, enregistrez et exportez-les comme toute nomenclature : voir [Mettre en page, enregistrer et exporter une nomenclature](topic:schedule-layouts). Cliquez sur un chiffre pour choisir ce dont il provient : les déductions d'un mur sélectionnent ses portes et fenêtres.

## Comment les finitions sont mesurées

- **Murs** : chaque tronçon de mur du côté de la pièce, sa longueur le long de la pièce multipliée par la hauteur que couvre la finition, moins la partie de chaque porte et fenêtre située dans cette hauteur. Un mur moins haut que la pièce est fini jusqu'à son propre sommet. La méthode de mesure du projet décide quelles ouvertures sont trop petites pour être déduites ([Nomenclatures](topic:plan-schedules-and-pdf)).
- **Planchers et plafonds** : la pièce à l'intérieur de ses faces de murs, moins les îlots qu'elle contient.
- **Plinthes** : la longueur de murs de la pièce, moins la largeur de ses portes.
- **Carreaux** : posés selon une trame à partir d'un angle de la surface, avec un joint entre les carreaux. Un carreau entièrement sur la surface est un carreau entier ; un carreau en partie sur elle (en bordure, autour d'une ouverture) est un carreau coupé. Les carreaux à commander sont les entiers plus les coupés, plus la marge de chute, arrondis à l'unité supérieure. Chaque carreau coupé est compté comme un carreau neuf : les chutes ne sont pas réutilisées.
- **Volume de support** : la surface nette multipliée par l'épaisseur du support.
- **Papier peint** : une finition en feuille vendue en rouleaux se compte en lés et en rouleaux, et non en surface : voir « Papier peint en rouleaux » ci-dessous.
- Un comptage marqué **≈** est calculé à partir de la surface au lieu d'être posé carreau par carreau : une surface dont une zone réglée est retirée, ou une très grande surface.

## Papier peint en rouleaux

Cochez **Sold in rolls** (vendu en rouleaux) sur une finition **Sheet** (feuille) et indiquez la **roll width** (largeur de rouleau), la **roll length** (longueur de rouleau), la **repeat** (répétition du motif ; 0 pour un papier uni), la manière d'assembler le motif (**No match** (sans raccord), **Straight** (raccord droit) ou **Half-drop** (demi-chute)) et une **trim** (marge de découpe) ajoutée à chaque lé. Une pièce qui a cette finition sur ses murs reçoit un choix **Start at** (commencer à) : le bord de mur où part le premier lé (le premier bord par défaut). Dès qu'une finition est vendue en rouleaux, une entrée **Wallpaper** (papier peint) s'ajoute à la liste Schedules ; sans cela, elle n'existe pas.

- **Lés** : les murs sont parcourus depuis l'angle de départ, en contournant les angles, par lés d'une largeur de rouleau. Le dernier lé d'un parcours compte entier. Un lé a la longueur de la hauteur couverte par la finition plus la marge de découpe.
- **Portes et fenêtres** : un lé entièrement dans une porte est un petit morceau au-dessus d'elle ; entièrement dans une fenêtre, il en fait deux, au-dessus et en dessous jusqu'à l'allège. Un lé qui ne touche qu'en partie une ouverture est de pleine longueur.
- **Zones** : un mur que une autre finition couvre entièrement perd ses lés ; lorsqu'une zone ne couvre qu'une partie de la hauteur, le lé est coupé à la hauteur restante.
- **Motif** : un lé entier commence sur le rouleau au multiple suivant de la répétition. En demi-chute, chaque deuxième lé commence une demi-répétition plus loin.
- **Rouleaux** : les lés entiers sont coupés en premier, dans l'ordre des murs, et un nouveau rouleau est ouvert lorsque le lé suivant ne rentre pas. Chaque petit morceau est ensuite coupé dans ce qui reste en fin des rouleaux précédents, à une marque qui correspond, ou dans un nouveau rouleau. Le résultat est toujours le même.
- **Nomenclature** : par pièce et finition, les lés, les petits morceaux, la longueur coupée et les rouleaux touchés ; par finition, une ligne de total avec les rouleaux à acheter, la chute en longueur et en pourcentage.
- **Plan de coupe (CSV)** : le bouton sous la nomenclature enregistre une ligne par morceau : finition, rouleau, morceau, pièce, mur, longueur et marque de départ sur le rouleau. Un rouleau plus court qu'un lé est signalé dans la remarque de la nomenclature, et aucun plan n'est établi.

Non calculé : les murs inclinés ou courbes, les plafonds, les lés dessinés sur les façades. Les dimensions de rouleaux en unités impériales se saisissent comme toute longueur.

## Bon à savoir

- Les finitions sont conservées dans le fichier du bâtiment (ensemble de propriétés `CadCraft_Finishes` sur le projet). Chaque pièce qui a une finition reçoit aussi l'ensemble de propriétés IFC standard `Pset_SpaceCoveringRequirements`, de sorte que les autres logiciels lisent les noms.
- La pose des carreaux commence à un angle. Une pose centrée sur la pièce, un motif (chevrons, appareil de brique) et la réutilisation des chutes ne sont pas calculés.
- Un mur courbe, et une limite de pièce qui n'est pas un mur (un séparateur de pièce), sont listés comme **Other boundary** (autre limite) avec leur longueur et sans ouvertures.
- L'entrée **Finishes** qui existait déjà liste les couches de finition des types de murs ; **Layers: area and volume** liste chaque couche de chaque type à couches. Les finitions de pièces d'ici sont celles appliquées à la pièce par-dessus ces couches.
- Un assistant peut régler les finitions à votre place avec `finishes_set` : voir [Laisser un assistant IA travailler avec votre modèle](topic:assistants).
- Les rideaux et stores des fenêtres de chaque pièce ont leur propre nomenclature : voir [Rideaux et stores pour chaque fenêtre](topic:curtains-and-blinds).
