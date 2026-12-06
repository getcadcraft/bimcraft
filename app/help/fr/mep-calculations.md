---
title: Dimensionner tuyaux et gaines, vérifier le remplissage des câbles et l'éclairage
summary: Vérifiez le dimensionnement des tuyaux d'alimentation et des gaines avec la perte de charge, faites passer les câbles dans les chemins de câbles et conduits et voyez leur remplissage, et calculez l'éclairement des pièces à partir de fichiers IES ou EULUMDAT. Les valeurs par défaut sont signalées ; saisissez les valeurs du code en vigueur.
keywords: dimensionnement, dimensionnement des tuyaux, dimensionnement des gaines, perte de charge, unités de robinet, demande, hunter, hazen-williams, vitesse, frottement, frottement égal, pression du ventilateur, registre, chemin critique, chemin de câbles, conduit, remplissage, nomenclature des câbles, ies, ldt, eulumdat, photométrie, éclairement, lux, uniformité, calcul d'éclairage, densité de puissance, mep, calculs, problèmes
from: e0caeb28
---

## Ce que vous allez faire

Dessinez les tuyaux, gaines, chemins de câbles et conduits comme d'habitude, puis ouvrez le volet **Calculs**. Chaque onglet lit la maquette, affiche un tableau et liste ce qui ne va pas dans le panneau ⚠ Problèmes. Lorsqu'un dimensionnement corrigerait un problème, **Appliquer les dimensions** modifie les tronçons en une seule étape d'annulation.

Ce sont des aides au dessin. Chaque valeur par défaut est signalée à l'écran, et aucune n'est une table de code : saisissez les nombres de la norme à laquelle vous concevez, et faites relire le résultat par l'ingénieur qui en répond.

## Tuyaux

1. Choisissez la clé de **système** (eau froide `cw`, eau chaude `hw`).
2. Réglez la vitesse maximale et, si vous voulez vérifier la pression, la pression à la source et la pression minimale dont a besoin un appareil.
3. Choisissez la **courbe de demande** (unités de robinet vers débit) :
   - **Hunter 1940, courbe 1 (robinets de chasse)** : les valeurs publiées par Roy B. Hunter lui-même, tirées du rapport BMS65 du National Bureau of Standards des États-Unis (1940, tableau 9), qui relève du domaine public. Là où les réservoirs de chasse dominent, elle donne un peu plus que sa courbe pour réservoirs : du côté de la sécurité.
   - **Le tableau de votre code** : saisissez ou collez le tableau de demande du code de plomberie en vigueur, une ligne d'unités de robinet et de débit à la fois (par exemple `10, 14.6`), en gallons américains par minute ou en litres par seconde. Les tableaux propres aux recueils de codes ne sont pas intégrés, car leurs éditeurs n'autorisent pas leur copie.
   - **Courbe d'exemple** : une courbe fictive, pour essayer l'outil. Ne dimensionnez pas de vrais tuyaux avec elle.
4. Cliquez sur {{ui:Check}}.

Chaque tuyau porte la demande des unités de robinet situées en aval, lue sur la courbe choisie ; le résultat indique la courbe utilisée. Le frottement suit Hazen–Williams, les raccords sont des coefficients de perte, et une élévation coûte 9.8 kPa par mètre. Les unités d'un appareil viennent de son genre, ou du nombre que vous fixez avec l'outil d'assistant `loads_set`.

## Gaines

Réglez le système, le taux de frottement (frottement égal) ou une vitesse, et toute perte de batterie, de filtre ou de silencieux. Les terminaux prennent leur débit d'air de la bouche de soufflage ou de la grille : saisi dans {{ui:Route ducts}} (il est conservé sur chaque terminal) ou réglé avec `loads_set`. Sur un système de soufflage, l'air part de la sortie du ventilateur ou du caisson de traitement d'air ; sur un système de **reprise, d'extraction ou d'air neuf**, il circule dans l'autre sens : la vérification part donc de l'entrée du ventilateur ou du caisson, et les grilles sont les terminaux. Il trouve ce port par lui-même et indique celui qu'il a utilisé. Des notes sous le résultat disent, en mots, ce qu'il a dû deviner ou omettre, comme une grille sans débit d'air. Le tableau affiche la vitesse et le frottement par pièce, la **pression du ventilateur** sur le chemin critique, et la pression que doit absorber le registre de chaque autre terminal. Les pertes des raccords utilisent des coefficients par défaut arrondis, et non une base de données de raccords.

## Chemins de câbles et conduits

Dessinez-les avec l'outil Gaine : les systèmes **Cable tray** (chemin de câbles) et **Conduit** sont enregistrés comme porte-câbles, de sorte que les autres logiciels les lisent comme chemins et conduits. Dans l'onglet Câbles, collez la liste des câbles (repère, diamètre extérieur en mm, nombre, de, à). `de` et `à` sont le repère d'un équipement ou un point `x,y,z` en millimètres. Les câbles suivent le plus court parcours continu à travers les chemins et conduits ; chaque tronçon affiche son remplissage par rapport aux limites que vous saisissez, et la nomenclature s'enregistre en CSV, avec une longueur incluant un pourcentage de mou et les extrémités.

## Éclairage

Donnez à chaque luminaire son fichier IES (LM-63) ou EULUMDAT avec l'outil d'assistant `photometry_set`. Saisissez les valeurs cibles, l'entraxe de la grille et la hauteur du plan de travail. Le résultat est l'éclairement **direct** seulement : pas de réflexions mutuelles ni d'ombres ; c'est donc une valeur minimale dans une pièce.

## Sprinklers incendie

Le module **Fire sprinklers** (sprinklers incendie) a son propre onglet ; voir son aide.
