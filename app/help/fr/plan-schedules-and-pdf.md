---
title: Nomenclatures, cotes et PDF du plan
summary: Des nomenclatures de portes, fenêtres, murs et pièces qui changent pendant que vous dessinez, des cotes sur le plan, et le plan d'un niveau enregistré en PDF à une échelle standard.
keywords: nomenclature, nomenclature des portes, nomenclature des fenêtres, nomenclature des murs, nomenclature des pièces, quantités, métré, surface, csv, tableur, cotes, cote, imprimer, pdf, tracer, échelle, 1/4", 1:50, feuille
from: 2167f7d9
---

## Ce que vous allez faire

Voyez ce que représente le bâtiment que vous dessinez, pendant que vous le dessinez : combien de portes et de fenêtres de chaque taille, quelle longueur de mur de chaque type, la surface de chaque pièce. Placez des cotes sur le plan et enregistrez-le en PDF pour l'imprimer ou l'envoyer.

## Nomenclatures

Avec {{ui:Draw}} activé, **Schedules** dans le panneau de gauche affiche un tableau à la fois :

- **Doors** (portes) et **Windows** (fenêtres) : chacune par son repère (D1, D2 … et W1 …, donné au fur et à mesure du placement), son type, sa largeur, sa hauteur (et son allège), son niveau et le mur dans lequel elle se trouve.
- **Walls by type** (murs par type) : pour chaque type de mur, le nombre de murs, leur épaisseur, leur longueur totale et leur surface latérale, en **Gross area** (surface brute), **Deductions** (déductions) et **Net area** (surface nette), avec un total.
- **Rooms** (pièces) : numéro, nom, niveau, surface et périmètre, avec la surface totale.
- **Floors** (planchers) : chaque plancher avec son niveau, son genre et son épaisseur, et sa surface brute, ses déductions et sa surface nette.
- **Stretch ceilings** (plafonds tendus) : une ligne pour chaque plafond réglé sur Stretch ceiling : niveau et pièce, lés de membrane, longueur des soudures, membrane à commander, longueur du profilé et barres, angles rentrants et saillants, platines et hauteur finie, avec les totaux. La façon dont ils sont comptés est décrite dans [Pièces, dalles, plafonds et toitures](topic:floors-and-roofs).
- **Beam-and-block floors** (planchers à poutrelles et entrevous) : une ligne pour chaque plancher réglé sur Beam and block : niveau, surface, poutrelles, longueur totale des poutrelles, entrevous entiers et coupés et chape en m³, avec les totaux ; et **Beams by length to order** (poutrelles par longueur à commander) pour tout le projet. Cela compte ; cela ne vérifie ni la portée, ni la charge, ni la flèche. Voir [Pièces, dalles, plafonds et toitures](topic:floors-and-roofs).
- **Sunshades** (pare-soleils) : une ligne pour chaque fenêtre qui porte un pare-soleil : repère de fenêtre, niveau, genre, largeur, saillie ou profondeur de lame, valeur nécessaire pour un ombrage complet, ombragé, et hauteur du soleil utilisée. Calculé pour midi solaire le jour le plus long uniquement ; ce n'est pas un calcul d'énergie ni d'éclairement naturel. Voir [Portes et fenêtres](topic:doors-and-windows).
- **Finishes** (finitions) : chaque couche de finition des types de murs (par matériau et côté du mur) et des plafonds, avec le nombre de faces et la surface brute, les déductions et la surface nette.
- **Wall types: takeoff data** (types de murs : données de métré) : ce qui a été saisi une fois pour chaque type de mur (unité, mortier, taux), avec le nombre de murs, leur longueur et leur surface nette, et le taux multiplié par la quantité mesurée. Voir [Compositions de murs](topic:wall-assemblies).

- **Finishes by room** (finitions par pièce), **Finishes by wall** (finitions par mur), **Finishes by zone** (finitions par zone) et **Finish quantities** (quantités de finitions) : ce qui couvre chaque pièce, avec les surfaces, les nombres de carreaux, coupes comprises, et les volumes de support. Voir [Finitions des pièces et nomenclatures de finitions](topic:room-finishes).
- Vos propres **paramétrages** : une nomenclature que vous avez regroupée, totalisée et enregistrée sous un nom. Voir [Mettre en page, enregistrer et exporter une nomenclature](topic:schedule-layouts).

**Un modèle venu d'un autre logiciel.** Lorsque vous ouvrez un fichier IFC au lieu de dessiner le modèle, **Doors**, **Windows**, **Walls by type** et **Rooms** listent aussi les portes, fenêtres, murs et espaces propres au fichier. Leurs dimensions viennent de l'élément lui-même (la largeur et la hauteur hors tout d'une porte), sinon des ensembles de quantités du fichier, sinon elles sont mesurées sur la forme de l'élément : la longueur et l'épaisseur d'un mur à partir du plus petit rectangle qui l'entoure en plan, sa hauteur à partir de sa forme. La surface d'une pièce est la surface nette de plancher propre au fichier lorsqu'il en indique une, sinon elle est mesurée sur le contour de l'espace. Le repère est le repère de l'élément, ou son nom.

Les tableaux changent à chaque modification. Cliquez sur une ligne, ou sur un chiffre, pour choisir les éléments dont elle provient. **Download CSV** enregistre le tableau, pour l'ouvrir dans un tableur ; **Download Excel** et **Copy for Google Sheets** se trouvent en dessous. **Room finishes** et **Specification** ([Rédiger le cahier des charges à partir de la maquette](topic:specification)) s'ouvrent depuis le même endroit.

## Surface et volume de chaque couche

Choisissez **Layers: area and volume** dans la liste Schedules. Elle comporte une ligne pour chaque couche de chaque type de mur, de plancher, de toiture et de plafond utilisé : l'élément, le type et son LOD, la couche (comptée depuis le côté extérieur d'un mur, depuis le dessus d'un plancher, d'une toiture ou d'un plafond), son matériau et sa fonction, son épaisseur, le nombre d'éléments, la **surface nette** et le **volume**.

- La surface est la surface nette des éléments de ce type, mesurée exactement comme dans Walls by type, Floors et Finishes, selon la méthode de mesure du projet. Une toiture se mesure sur la pente ; aucune méthode de mesure n'a de règle pour les toitures.
- Le volume est cette surface multipliée par l'épaisseur propre de la couche.
- Un plancher, une toiture ou un plafond sans type forme une seule ligne : une couche de sa propre épaisseur.
- Une lame d'air est listée avec sa surface et exclue du volume total. Une membrane a une surface et pas de volume.

Cliquez sur une ligne pour choisir ses éléments. **Download CSV** enregistre le tableau.

## Comment les surfaces sont mesurées

Chaque surface se compose de trois nombres qui s'additionnent : la brute moins les déductions donne la nette. La règle est écrite au-dessus de chacun de ces tableaux, et c'est une seule règle : les nomenclatures, les quantités enregistrées dans le fichier IFC et le métré transmis à TakeoffCraft l'appliquent toutes.

- **Un mur** : la surface brute est une face du mur, sa longueur le long de la ligne médiane multipliée par sa hauteur (la vraie face pour un mur à sommet ou pied profilé). Chaque porte, fenêtre et autre ouverture est déduite, largeur × hauteur, chacune une seule fois.
- **Un plancher ou un plafond** : la surface brute est l'aire à l'intérieur de son contour. Chaque ouverture et découpe à l'intérieur est déduite une seule fois.
- **Une finition de mur** : chaque couche de finition du type de mur couvre une face du mur, mesurée comme le mur, avec les mêmes ouvertures déduites. Une finition est une couche du mur : elle est listée sous Finitions et n'est pas ajoutée à la surface du mur, de sorte qu'un mur avec une porte n'est jamais compté deux fois.

C'est la **valeur par défaut de CadCraft** : chaque ouverture est déduite, quelle que soit sa taille ; les longueurs de mur se mesurent le long de la ligne médiane ; les embrasures ne sont pas mesurées. C'est ce qu'utilise chaque projet tant que vous ne choisissez pas une autre méthode.

## Choisir une méthode de mesure

Au-dessus de la nomenclature, **Measurement method** (méthode de mesure) liste les méthodes fournies avec BimCraft, et **Load a method file** (charger un fichier de méthode) reprend celle de votre bureau. Le choix est enregistré dans le fichier IFC, comme une seule étape d'annulation, et trois choses en découlent aussitôt : les nomenclatures, les quantités nettes enregistrées dans le fichier et le métré transmis à TakeoffCraft. La règle au-dessus de chaque tableau commence alors par la méthode, sa source, la date à laquelle la source a été lue et les mots **Unchecked by a quantity surveyor** (non vérifié par un métreur).

Une méthode est un petit fichier de faits, et non du code de programme. Pour chaque quantité, elle indique :

- **la plus petite ouverture déduite** : par exemple, une ouverture de 0.5 m² ou moins reste dans la surface du mur ;
- **comment les jonctions de murs sont mesurées** : le long de la ligne médiane ; ou, pour un mur qui s'arrête contre un autre, jusqu'à la face de cet autre mur ; ou, pour chaque extrémité de mur qui rencontre un autre mur, jusqu'à la face la plus proche ;
- **si les embrasures sont mesurées** pour une finition (les retours de la finition dans les ouvertures), en surface ou, lorsqu'elles sont peu profondes, en longueur. La profondeur d'une embrasure est prise comme la moitié de l'épaisseur du mur ;
- **ce qu'elle dit de la maçonnerie** : comment elle se mesure, et les éventuelles marges de chute ou de mortier qu'elle indique.

Les méthodes fournies avec BimCraft :

| Méthode | Murs : plus petite ouverture déduite | Finitions de murs | Plafonds | Maçonnerie |
|---|---|---|---|---|
| Valeur par défaut de CadCraft | chaque ouverture | chaque ouverture | chaque découpe | aucune marge |
| RICS NRM 2 (Royaume-Uni), 2e édition 2021 | 0.5 m² ou moins reste | 1 m² ou moins reste | 1 m² ou moins reste | par surface ; aucun pourcentage indiqué |
| AAQS Standard Method for Africa 2015 | 0.5 m² ou moins reste | 0.5 m² ou moins reste | 0.5 m² ou moins reste | par surface ; mesurée nette, 0 % de chute |
| IS 1200 (Inde), 1976, maçonnerie de briques | 0.1 m² ou moins reste | valeur par défaut (voir plus bas) | valeur par défaut | par volume |
| BIA Technical Note 10 (États-Unis), 2009 | chaque ouverture | valeur par défaut | valeur par défaut | 5 % de chute sur les unités, 15 % sur le mortier |

Lisez ces limites avant de vous appuyer sur une méthode :

- **Aucun métreur n'a vérifié l'une d'elles.** Chacune a été établie en lisant la source nommée et en consignant ses chiffres avec l'article dont ils proviennent. Si vous êtes métreur et pouvez en vérifier une, les auteurs de l'application seraient heureux de vous lire.
- Lorsqu'une règle n'a pas pu être lue dans la source, la méthode indique **not confirmed** (non confirmée) pour elle, et la valeur par défaut de CadCraft est utilisée. Aucune méthode fournie avec BimCraft n'a une règle confirmée pour les jonctions de murs, les embrasures ou les planchers ; ceux-ci se mesurent donc selon la valeur par défaut dans toutes.
- La norme IS 1200 déduit les ouvertures dans l'enduit en trois tranches. Un fichier de méthode ne peut pas encore contenir de tranches ; les finitions de murs utilisent donc la valeur par défaut sous cette méthode, et la règle le signale.
- Le Standard System of Measuring Building Work sud-africain **ne figure pas** parmi elles : son texte n'a pas pu être lu. La méthode AAQS pour l'Afrique indique qu'elle repose sur l'édition 1991 de ce système, mais c'est un document différent.
- Le BIA Technical Note 10 est une note d'estimation du secteur, non une méthode de mesure normalisée.
- Une ouverture exactement à la plus petite taille suit les termes propres à la méthode (« ne dépassant pas », « inférieur à »). Les tailles situées à moins de 2 parties sur 10 000 de cette valeur comptent comme exactement égales.
- Sous une méthode, la surface latérale nette d'un mur et la surface nette d'un plancher ou d'un plafond enregistrées dans le fichier suivent la méthode, et l'ensemble de quantités en porte le nom. Les surfaces brutes et les volumes du fichier restent tels que dessinés.

**Notes on this method** (remarques sur cette méthode), sous le sélecteur, indique ce que laisse ouvert chaque source. **Open the source** (ouvrir la source) mène au document.

### La méthode propre à votre bureau

Un fichier de méthode est un JSON au format `cadcraft-measurement-method`. Chaque valeur qu'il contient nomme l'article dont elle provient ; une valeur sans article est refusée. Le fichier est vérifié lors du chargement, un champ erroné est nommé, et rien n'est utilisé d'un fichier qui ne passe pas la vérification. Une fois choisi, le fichier est enregistré dans le projet, de sorte que le projet s'ouvre de la même façon sur un autre ordinateur. Son identifiant est un nom simple à vous (il peut ne pas être l'identifiant d'une méthode fournie avec l'application).

## Briques, blocs et mortier

**Wall types: takeoff data** compte les unités et le mortier de chaque type de mur dont l'unité a une longueur et une hauteur (voir [Donner à un type ses données de métré](topic:wall-assemblies#give-a-type-its-takeoff-data)). Voici les formules, exactement telles que calculées :

- **Unités par surface d'un parement** = 1 / ((longueur de l'unité + joint) × (hauteur de l'unité + joint)). Une brique de 215 × 65 mm avec un joint de 10 mm : 1 / (225 × 75 mm) = 59.26 par m².
- **Unités en largeur à travers un parement** = (épaisseur du parement + joint) / (largeur de l'unité + joint), arrondie à un nombre entier, au moins 1. Un parement de 102.5 mm en briques de 102.5 mm fait 1 ; un mur de 215 mm avec les mêmes briques fait 2.
- **Unités** = unités par surface × unités en largeur à travers × la surface nette de la face du mur, additionnées sur les parements de maçonnerie du type.
- **Unités à commander** = unités × (1 + % de chute / 100), arrondie à l'unité supérieure. La chute est celle saisie sur le type ; à défaut, celle de la méthode si elle en indique une ; sinon 0 %.
- **Mortier** = surface nette × épaisseur du parement, moins le volume des unités (unités × longueur × hauteur × largeur), puis plus le pourcentage supplémentaire saisi sur le type pour les alvéoles ou perforations, puis plus la marge de la méthode si elle en indique une. Il faut la largeur de l'unité.

Ce qui est supposé : chaque parement de maçonnerie d'un type est construit de l'unité unique du type ; un parement plus épais qu'une largeur d'unité compte comme autant de largeurs d'unité, chacune comme un parement posé en long, de sorte que les unités coupées, les demi-briques et les formes spéciales ne sont pas comptées à part ; lorsqu'aucune couche n'est cochée comme construite en unités, les couches d'âme sont prises pour parements, et la remarque au-dessus du tableau le dit. **Amount** (montant) est le taux multiplié par ce à quoi s'applique le taux, qui peut aussi être une unité à commander, 1000 unités à commander ou un m³ de mortier.

Les repères sont le repère IFC des éléments : modifiez-en un dans **Propriétés** (Tag) et la nomenclature suit. Pour tout modèle IFC, dessiné ou non, [Totaliser les quantités, lister les éléments et établir des nomenclatures d'espaces](topic:quantity-totals) totalise n'importe quelle propriété.

## Cotes

Le plan affiche la longueur de chaque mur dessiné le long de sa face extérieure (un mur intérieur : le long d'une face) et, pour un mur avec portes ou fenêtres, une chaîne depuis les angles jusqu'à chaque ouverture. {{ui:Dimensions}} dans la barre du modèle les masque, et les affiche à nouveau.

## Enregistrer le plan en PDF

1. Affichez le niveau voulu et réglez les unités dans le panneau **Niveaux**.
2. Cliquez sur {{ui:Print}} dans la barre du modèle.
3. BimCraft enregistre « <fichier> — <niveau>.pdf » : le plan en noir et blanc à la plus grande échelle standard qui tient sur la page (1/4" = 1'-0", 1/8" = 1'-0" … sur Letter en pieds et pouces ; 1:50, 1:100 … sur A4 en millimètres), avec les murs remplis, les portes, fenêtres, noms et surfaces de pièces, les cotes, et un cartouche avec le niveau, le fichier, la hauteur de coupe, la date et l'échelle.

Le PDF est dessiné en traits et en texte ; il reste donc net à n'importe quel zoom, et son texte peut être recherché.

## Bon à savoir

- Les nomenclatures listent ce que les outils de dessin ont produit. Les portes et fenêtres venues d'un autre logiciel apparaissent plutôt dans les Totaux des quantités.
- Pour chiffrer le travail, remettez les quantités à TakeoffCraft : voir [Quantités vers TakeoffCraft](topic:takeoff). Le téléchargement CSV reste disponible pour un tableur.
