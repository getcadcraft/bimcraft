---
title: Vérifier la réverbération d'une pièce et l'écouter
summary: Durée de réverbération par bande d'octave pour chaque pièce (Sabine et Eyring) d'après sa taille et ses finitions, un objectif que vous fixez, et une voix, un claquement de mains ou de la musique joués à travers une réponse impulsionnelle calculée de la pièce.
keywords: acoustique, lancer de rayons, tracé, forme de pièce, pièce en L, c80, d50, edt, réverbération, durée de réverbération, rt60, sabine, eyring, absorption, écho, son, écouter, réponse impulsionnelle, parole, salle de classe, bureau, moquette, dalle de plafond, bruit
from: 4e737c10
---

La section {{ui:Room acoustics}} (Acoustique des pièces) du panneau de gauche calcule combien de temps le son persiste dans chaque pièce. Elle lit la surface au sol, la hauteur, les murs, portes et fenêtres de chaque pièce dans le modèle IFC ouvert. Rien dans le modèle n'est modifié.

## Choisir les finitions

Lorsque le modèle indique ce qui recouvre une surface, la pièce le lit : la couche intérieure du type de chaque mur (plâtre, enduit, brique, béton et bloc sont reconnus), le genre du plancher (bois ou béton) et si un plafond est en dalles. L'étiquette à côté de chaque choix indique si cela vient du modèle, d'une valeur par défaut ou de votre sélection ; choisissez une autre finition pour la remplacer. Tout ce que le modèle ne précise pas reste à la valeur par défaut. Les coefficients sont des **valeurs publiées typiques** ; remplacez-les par les données d'essai d'un produit lorsque vous les avez. Saisissez une **cible** (la plus longue réverbération à mi-fréquence que vous voulez) et toute pièce qui la dépasse est signalée, avec l'absorption qui la ramènerait sous cette valeur.

## Lire le tableau

La réverbération est donnée de 125 Hz à 4 kHz. Sabine convient aux pièces vivantes et Eyring aux pièces mortes ; la ligne marquée *Utilisé* prend Eyring lorsque l'absorption moyenne dépasse 0.2. L'absorption de l'air est incluse (elle raccourcit les hautes bandes dans les grandes pièces). C'est un modèle statistique : il suppose que le son se répartit uniformément, de sorte que les pièces longues ou plates et les très petites pièces ne donnent qu'un ordre de grandeur ; le mobilier, les personnes et les portes ouvertes ne sont pas comptés.

## Écouter

{{ui:Play it in this room}} (Le jouer dans cette pièce) joue une voix (créée ici), un claquement de mains, des notes pincées ou **votre propre fichier sonore** (il reste sur votre ordinateur) à travers une réponse impulsionnelle calculée pour la pièce : le son direct, les premières réflexions d'une boîte de cette taille, et une queue qui s'éteint à la durée de réverbération propre de la pièce dans chaque bande. {{ui:Play it dry}} (Le jouer à sec) joue le même son au même niveau, sans la pièce. Vous pouvez enregistrer la réponse impulsionnelle ou le son de la pièce en fichiers WAV. Cela sonne comme une pièce de cette taille et de ces finitions, et non comme une pièce réelle.

## Personnes et mobilier

Saisissez le nombre de **people in this room** (personnes dans cette pièce) pour ajouter leur absorption. Le mobilier que contient le modèle (canapés, lits, chaises, tables, armoires, repérés par leur nom) ajoute la sienne. Les chiffres sont des valeurs de planification approximatives, arrondies ; remplacez-les par des mesures pour une pièce importante.

## Source et auditeur

Sous {{ui:Source and listener}} (Source et auditeur), appuyez sur {{ui:Place the source}} (Placer la source) ou {{ui:Place the listener}} (Placer l'auditeur), puis cliquez sur le plan de la pièce. Le son que vous jouez s'entend alors depuis cet endroit : le son direct arrive après la distance, et la partie réverbérée est au niveau correspondant à cette distance. Effacez les deux pour revenir à la case de distance.

## Tracer la pièce dans sa forme réelle

Sous {{ui:Traced in the room's real shape}} (Tracé dans la forme réelle de la pièce), appuyez sur {{ui:Trace this room}} (Tracer cette pièce). BimCraft construit un modèle fermé de la pièce à partir de son contour dans le plan, de la finition de chaque mur le long duquel elle se trouve, et de ses portes et fenêtres à leur emplacement, puis trace des rayons depuis la source jusqu'à l'auditeur que vous avez placé (ou deux points à travers la pièce). Une pièce en L ou à nombreux côtés garde ici sa forme, alors que le tableau ci-dessus traite chaque pièce comme un espace homogène unique.

Le tableau donne T30, EDT, C80 et D50 pour chaque bande d'octave, avec deux lignes à comparer : Sabine et Eyring sur exactement les mêmes surfaces, et la valeur propre à la pièce avec les personnes et le mobilier. Lorsque le plancher et le plafond absorbent beaucoup plus que les murs, la durée tracée est plus longue que celle de Sabine et Eyring, car le son continue à voyager entre les murs durs ; Fitzroy et Arau-Puchades, ci-dessous, montrent la même chose.

{{ui:Leave out corners closer than (mm)}} (Exclure les angles plus proches que (mm)) simplifie le modèle : un angle situé plus près que cette distance de la ligne de ses voisins, comme une embrasure peu profonde ou un pilastre, est omis, et une remarque indique la surface de plancher que cela a modifiée. Utilisez 0 pour garder chaque angle. Une source ou un auditeur placé sur un mur ou au-delà est ramené juste à l'intérieur de la pièce, et une remarque le signale.

Le tracé est une aide à la conception ; les résultats sont des prévisions, non des mesures. Il n'est pas valable en dessous de la fréquence indiquée par la ligne des modes de la pièce, il ne modélise pas la diffraction du son autour des angles, et il suppose une diffusion de 10 % sur chaque surface. Les personnes et le mobilier ne figurent pas dans le modèle tracé.

## Absorption inégale et modes de la pièce

Sous {{ui:Uneven absorption (box room)}} (Absorption inégale (pièce en boîte)), saisissez la pièce comme une boîte et choisissez les finitions de son plancher, de son plafond et de ses murs. Le tableau ajoute Fitzroy et Arau-Puchades à Sabine et Eyring : ils traitent séparément les trois paires de surfaces opposées, de sorte qu'une pièce moquettée avec un plafond dur n'est pas lue comme trop courte. Lorsque les paires diffèrent beaucoup, une remarque indique laquelle croire. Sous le tableau, **Room modes** (modes de la pièce) liste les plus basses ondes stationnaires de la boîte et la fréquence en dessous de laquelle la pièce a des modes distincts au lieu d'un champ sonore homogène. Ce sont des prévisions pour une pièce en boîte, une aide à la conception et non une mesure.

## Unités

Les surfaces, hauteurs, volumes et distances des pièces sont affichés dans les {{ui:Units}} (Unités) que vous avez choisies (pieds et pouces carrés et cubes, pouces, millimètres, centimètres ou mètres). Le calcul lui-même reste en SI ; seul l'affichage change. Les durées (secondes), les fréquences et les niveaux ne changent pas.
