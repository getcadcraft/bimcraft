---
title: Modifier dans les façades et les coupes, formats de feuille, cartouches et renommage
summary: Déplacez murs, portes, fenêtres et niveaux, et dessinez murs, ouvertures, niveaux, cotes et notes directement dans une façade ou une coupe ; conservez vos formats de feuille et vos cartouches comme données, et renommez familles, dimensions et éléments depuis le navigateur de projet.
keywords: nouveau niveau dans la façade, cote dans la façade, modifier dans la façade, modifier dans la coupe, vue de façade, vue de coupe, déplacer un mur dans la façade, allège de fenêtre, hauteur de niveau, faire glisser un niveau, dessiner un mur dans la coupe, notes sur la façade, annotation, format de feuille, format de feuille personnalisé, format papier, cartouche, modèle de cartouche, format de feuille, cadre, champs, client, dessiné par, révision, renommer famille, renommer type, renommer élément, navigateur de projet
from: 164a857c
---

## Ce que vous allez faire

Modifiez le bâtiment là où vous le voyez de côté, réglez les feuilles que votre bureau utilise, et donnez aux familles, dimensions et éléments les noms que vous voulez.

## Modifier dans une façade ou une coupe

Une façade ou une coupe est une vue, comme un plan d'étage. Elle s'ouvre dans la zone de dessin où s'affichent les plans, et non dans une fenêtre séparée.

1. Activez {{ui:Draw}}. Soit vous cliquez sur un repère de façade dans un plan d'étage (chaque plan d'étage porte un repère pour le Nord, l'Est, le Sud et l'Ouest, à l'extérieur du bâtiment), soit vous ouvrez {{ui:Elevations}} ou {{ui:Sections}} dans le {{ui:Project browser}} et cliquez sur une ligne : la vue s'ouvre aussitôt en édition. Le petit bouton d'impression au bout de la ligne la trace : une nouvelle feuille s'ouvre avec cette vue déjà posée dessus. Dans une disposition à onglets de vue, chaque vue ouverte (plan d'étage, plan de plafond, façade, coupe ou vue 3D) a son propre onglet dans la barre des vues : fermez-le avec son x, et faites glisser un onglet (ou appuyez sur Alt+Gauche ou Alt+Droite sur celui-ci) pour le placer ailleurs.
2. La vue s'ouvre telle que la dessinent les feuilles, avec ce que vous pouvez modifier par-dessus. Sa ligne dans le navigateur de projet est marquée comme vue courante. {{ui:Back to the plan}}, un clic sur une ligne de plan, un autre niveau ou un outil de dessin vous ramènent au plan.
3. Avec {{ui:Select and move}} :
   - faites glisser un mur qui fait face à la vue, le long de lui-même ;
   - faites glisser une porte ou une fenêtre le long de son mur, et une fenêtre vers le haut ou vers le bas pour changer son allège ;
   - faites glisser la ligne d'un niveau vers le haut ou vers le bas pour changer sa hauteur ;
   - faites glisser une note.
4. {{ui:Door}} et {{ui:Window}} : cliquez sur un mur à l'endroit où elle va (une fenêtre à la hauteur où vous cliquez).
5. {{ui:Wall}} (coupes) : cliquez où il commence et où il finit sur le plan de coupe ; il est dessiné sur le niveau sous votre premier clic, jusqu'au niveau suivant.
6. {{ui:Note}} : cliquez puis écrivez dans la case qui s'ouvre dans la vue. Les notes sont conservées dans le fichier et dessinées sur chaque feuille qui montre la vue.
7. {{ui:Level}} : cliquez à la hauteur où va un nouveau niveau. Il a la hauteur de l'écart avec le niveau au-dessus (3000 mm en haut) ; faites glisser sa ligne pour la changer. Un second niveau à moins de 50 mm d'un autre est refusé.
8. {{ui:Dimension}} : cliquez où elle commence et où elle finit. Les clics s'accrochent aux bords des murs, portes, fenêtres et niveaux, et la cote est horizontale ou verticale selon le sens de votre mouvement. Elle est conservée dans le fichier et dessinée, avec sa longueur, sur chaque feuille qui montre la vue. Cliquez dessus avec {{ui:Select and move}} pour la choisir.
9. {{ui:Finish zone}} : posez une finition de mur sur la face que regarde cette vue. Choisissez le type de finition à côté du bouton (créez-en un d'abord dans {{ui:Wall finishes}}, onglet {{ui:Finish types}}), cliquez un angle sur un mur puis l'angle opposé. La zone se mesure le long du mur et en hauteur à partir de son bas, et c'est une seule étape d'annulation. Les zones de finition de cette face sont dessinées sur la vue, et une finition en carrelage montre ses carreaux jusqu'à la ligne de coupe : les carreaux entiers en contour, les carreaux coupés en grisé. {{ui:Show finishes}} désactive le dessin.
10. {{ui:Delete}} ou la touche Suppr supprime le mur, la porte, la fenêtre, la cote ou la note choisi. Ctrl+Z annule la dernière modification pendant que la vue est ouverte. Échap revient à {{ui:Select and move}} ; appuyé à nouveau, il ramène au plan.

Chaque modification est la même que celle du plan, une seule étape d'annulation : le plan, la vue 3D et les feuilles suivent.

## Formats de feuille et cartouches

1. Ouvrez une feuille ({{ui:New sheet}}, ou l'une des vôtres sous {{ui:Sheets}}). À côté de {{ui:Paper}}, il y a {{ui:Title block}} et {{ui:Formats…}}.
2. {{ui:Paper}} liste chaque format standard (de Letter à Arch E, de A4 à A0) et les vôtres.
3. {{ui:Title block}} : {{ui:Strip (bottom)}}, {{ui:Column (right)}} avec les champs habituels, ou le vôtre. Les champs de celui que vous choisissez s'affichent sous le nom de la feuille : saisissez le client, la personne qui a dessiné, la révision.
4. {{ui:Formats…}} crée les vôtres : un format de feuille (nom, largeur, hauteur, cadre) et un cartouche (où il se place, sa largeur, ses champs, un par ligne ; terminez un champ par * pour le rendre grand).
5. {{ui:Export}} les enregistre comme fichier de bibliothèque, et {{ui:Import…}} en ajoute un à un autre modèle. Ils sont conservés dans le modèle, de sorte qu'un modèle les transporte.

## Renommer familles, dimensions et éléments

1. Dans le {{ui:Project browser}}, ouvrez {{ui:Families}}.
2. Le crayon à côté d'une famille la renomme ; le type de chaque dimension prend le nouveau nom.
3. Ouvrez les dimensions d'une famille pour renommer une dimension, ou un élément placé à partir d'elle (jusqu'à 40 par dimension sont listés).

Chaque renommage est une seule étape d'annulation.
