---
title: Fondations sous les murs
summary: Placez en un clic une dalle sur terre-plein, des murs de soubassement avec une dalle, un vide sanitaire ou un sous-sol sous un bâtiment ; les semelles sont dimensionnées à partir des murs et du nombre de niveaux, et la fondation suit lorsque les murs bougent.
keywords: fondation, semelle, dalle sur terre-plein, bord épaissi, dalle monolithique, mur de soubassement, vide sanitaire, sous-sol, mur de sous-sol, gel, béton, largeur de semelle
from: c23c837a
---

## Ce que vous allez faire

Donnez au bâtiment une fondation qui correspond à ses murs. BimCraft suit l'extérieur des murs, dimensionne les semelles à partir du type de mur et du nombre de niveaux qui reposent dessus, et refait la fondation chaque fois que les murs changent.

## Mettre une fondation

1. Sur le niveau dont les murs reposent dessus (en général le premier), ouvrez {{ui:Build}} et choisissez {{ui:Foundation}}.
2. Choisissez le genre :
   - **Slab on grade** : une dalle béton de 4" dont le dessus est le plancher, avec un bord épaissi sous les murs.
   - **Stem walls and slab** : des murs de fondation jusqu'au plancher, posés sur des semelles, avec une dalle à l'intérieur.
   - **Crawlspace** : des murs de fondation qui s'arrêtent sous la structure du plancher, posés sur des semelles, sans dalle.
   - **Basement** : des murs de fondation de pleine hauteur sur semelles, avec une dalle de sous-sol, sous la structure du plancher.
3. Pointez à l'intérieur du bâtiment : les semelles apparaissent en tirets avec leur dimension. Cliquez.

Cliquer sur un bâtiment qui a déjà une fondation la choisit, de sorte que vous pouvez la modifier au lieu d'en ajouter une seconde.

## La modifier

Choisissez la fondation (cliquez à l'intérieur du bâtiment avec {{ui:Foundation}}, ou cliquez sur l'une de ses parties dans la vue 3D ou dans l'arborescence du modèle) et modifiez-la dans **Propriétés** : le genre, la largeur et la profondeur des semelles, la profondeur de leur sous-face, l'épaisseur du mur, la profondeur à laquelle les murs s'arrêtent sous le plancher, la hauteur du sous-sol et l'épaisseur de la dalle. Chaque modification est une étape d'annulation.

Les dimensions marquées **auto** viennent des murs : semelles de 12", 15" ou 23" de large pour un, deux ou trois niveaux sur dalle ou murs de soubassement, de 18", 22" ou 27" sur vide sanitaire ou sous-sol, et 4" de plus sous des murs en maçonnerie ou en béton. Saisissez une dimension pour fixer la vôtre ; saisissez `0` pour revenir à auto.

:::warning
Les dimensions automatiques sont des valeurs par défaut signalées, pour des maisons courantes à ossature légère, et non un calcul d'ingénierie. Un concepteur ou un ingénieur vérifie les semelles, les profondeurs et les murs pour le sol, la profondeur de gel et les charges.
:::

## Ce qui est enregistré

Une fondation est enregistrée comme un assemblage d'éléments IFC (« Foundation ») composé d'une semelle (ou du bord épaissi d'une dalle), d'un mur de fondation et d'une dalle selon son genre, tous en béton, chacun avec ses quantités : longueurs, largeurs, hauteurs, surfaces et volumes, prêts pour les métrés.

## Bon à savoir

- Déplacer, ajouter ou supprimer des murs refait la fondation sous eux ; dessiner des murs au niveau supérieur élargit les semelles du dessous pour le niveau supplémentaire.
- {{key:Delete}} supprime une fondation choisie avec toutes ses parties.
- Avec le terrain du site dans la maquette (voir [Le terrain du site, la plate-forme du bâtiment et les revêtements](topic:terrain)), les murs de soubassement et les semelles de vide sanitaire descendent avec lui par paliers de 8".
- Les semelles sous les murs intérieurs ne sont pas encore réalisées.
- Les massifs sous les poteaux, les longrines de pieux et les pieux se placent avec {{ui:Build}} › {{ui:Footing}} ; la semelle filante d'ici s'arrête là où un massif prend le relais, et son dessus peut être réglé (voir [Semelles isolées, longrines et pieux](topic:footings-and-piles)).
- La semelle filante a un type (IfcFootingType, STRIP_FOOTING) et Pset_FootingCommon, de sorte qu'elle peut être filtrée et mise dans une nomenclature.
