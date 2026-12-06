---
title: Portes et fenêtres
summary: Placez des portes et des fenêtres dans les murs dessinés : pointez un mur, voyez le sens d'ouverture et les distances aux angles, cliquez ; l'ouverture se découpe elle-même dans le mur.
keywords: niche, niches, renfoncement, étagère, étagère de douche, porte, portes, fenêtre, fenêtres, ouverture, sens d'ouverture, charnière, côté, inverser, porte coulissante, porte à galandage, porte de garage, porte double, fenêtre à battant, fenêtre à guillotine, fenêtre à guillotine double, fenêtre coulissante, fenêtre fixe, allège, linteau, porte pliante, placard, portes-fenêtres, porte de grange, impostes, porte d'entrée, fenêtre à soufflet, fenêtre panoramique, imposte, marquise, avant-toit, débord, ailettes, lames, brise-soleil, ombrage
from: 6f7d69d0
---

## Ce que vous allez faire

Placez des portes et des fenêtres dans les murs que vous avez dessinés ([Dessiner des murs](topic:draw-walls)). Pointez un mur : la porte ou la fenêtre apparaît à l'endroit où elle irait, avec son sens d'ouverture et sa distance à chaque angle. Cliquez, et l'ouverture se découpe elle-même dans le mur, dans le plan et en 3D.

## Placer une porte

1. Avec {{ui:Draw}} actif, cliquez sur {{ui:Door}} (ou appuyez sur {{key:D}}).
2. Choisissez le type : **Porte à un vantail**, **Porte à deux vantaux**, **Porte coulissante**, **Porte à galandage**, **Porte de garage**, **Porte de placard pliante**, **Portes-fenêtres**, **Porte de grange (sur le mur)** ou **Porte d'entrée avec impostes latérales**. Sa taille habituelle remplit **L** et **H** ; choisissez-en une autre dans la liste des tailles à côté, ou saisissez-en d'autres, par exemple `2'-8"` ou `800`. La liste propose aussi les familles de portes de ce modèle (voir [Familles et leurs dimensions](topic:families)).
3. Pointez un mur. Le symbole de la porte suit le pointeur le long du mur, et la distance depuis chaque extrémité de cette face s'affiche sur le plan.
4. La porte s'ouvre du côté du mur où se trouve le pointeur. Appuyez sur {{key:H}} (ou cliquez sur {{ui:Flip}}) pour mettre les charnières à l'autre extrémité.
5. Cliquez. La porte est posée et l'outil reste actif pour la suivante. Pointez le milieu d'un mur et la porte se centre d'elle-même.

Pour la placer à une distance exacte, pointez le mur près de l'angle à partir duquel vous mesurez, saisissez la distance (par exemple `2'` ou `600`) et appuyez sur {{key:Enter}}. La distance va de l'extrémité la plus proche de la face du mur jusqu'au bord de la porte.

## Placer une fenêtre

1. Cliquez sur {{ui:Window}} (ou appuyez sur {{key:N}}).
2. Choisissez le type : **Fenêtre fixe**, **Fenêtre à guillotine simple**, **Fenêtre à guillotine double**, **Fenêtre à battant**, **Fenêtre coulissante**, **Fenêtre à soufflet**, **Fenêtre panoramique** ou **Imposte**, puis réglez sa **L**, sa **H** et son **Allège** (la hauteur du bas de la fenêtre au-dessus du sol).
3. Pointez un mur et cliquez, ou saisissez une distance et appuyez sur {{key:Enter}} comme pour les portes. Une fenêtre se place du côté extérieur du mur.

## Définir le sens d'ouverture sur l'image

Sélectionnez une porte ou une fenêtre : **Propriétés** affiche une petite **Image** de celle-ci dans son mur. Le mur est vu de dessus (sa face extérieure marquée en couleur), avec l'ouverture dessinée comme la dessine le plan, et l'ouverture vue de face en dessous. Pointez un endroit de l'image du haut : le résultat apparaît en transparence, avec une ligne de mots qui dit ce que c'est ; cliquez, et les charnières et le sens d'ouverture sont réglés. Le plan et la 3D suivent, et une seule {{ui:Undo}} remet tout en place.

- **Une porte à un vantail** a quatre emplacements, un dans chaque quart : l'extrémité où sont les charnières, et la face vers laquelle elle s'ouvre. La face gauche est le côté gauche du mur vu depuis son début jusqu'à sa fin.
- **Les portes coulissantes, à galandage et de grange** ont deux emplacements : l'extrémité vers laquelle elles s'ouvrent.
- **Les portes doubles, les portes-fenêtres, les portes pliantes et les portes de garage** ont deux emplacements, un pour chaque face vers laquelle elles s'ouvrent ou se rangent.
- **Une fenêtre à battant** a deux emplacements sur l'ouvrant (le bord où sont les charnières) et deux sur le mur (la face sur laquelle se trouve le cadre). Les autres fenêtres ont le côté du cadre.
- **Plusieurs éléments sélectionnés :** l'image montre le premier ; un clic les règle tous.
- **Au clavier :** appuyez sur {{key:Tab}} pour aller à l'image ; les touches fléchées passent d'un emplacement à l'autre (chacun est annoncé), et {{key:Enter}} le règle.
- **Avant de placer :** les outils {{ui:Door}} et {{ui:Window}} affichent la même image dans leurs options. Un clic règle la façon dont la suivante entrera ; {{key:H}} inverse les charnières, et l'image suit. Après avoir cliqué sur un côté, la porte garde ce côté quel que soit le pointeur : appuyez sur **Suivre le pointeur** pour rendre le côté au pointeur.

Les boutons {{ui:Flip}} restent. Les portes et fenêtres de la Bibliothèque ont leur propre forme et n'affichent pas d'image : utilisez leurs boutons {{ui:Flip}}. L'image montre un mur courbe comme droit. Ne se règlent pas depuis l'image : le type, la taille et l'allège.

## Déplacer, inverser, supprimer

- Avec {{ui:Select}} actif, faites glisser une porte ou une fenêtre le long de son mur. Faites-la glisser sur un autre mur pour la déplacer là.
- {{key:Delete}} supprime les portes et fenêtres sélectionnées ; le mur se referme.
- Déplacer ou supprimer un mur déplace ou supprime ce qu'il contient. Lorsque le début d'un mur se déplace le long de sa propre ligne, ses portes et fenêtres gardent leur place.
- {{ui:Undo}} et {{ui:Redo}} défont et refont chaque pose, déplacement ou suppression.

## Renfoncements

Un renfoncement est un creux dans une face d'un mur, comme une étagère dans un mur de douche. Il se place comme une porte ou une fenêtre, mais il ne traverse pas le mur.

1. Cliquez sur {{ui:Niche}}.
2. Saisissez sa **L**, sa **H**, son **Allège** (la hauteur de son bord inférieur au-dessus du sol) et sa **Profondeur** dans la barre. La barre rappelle la règle : la profondeur est d'au moins 20 mm, et le mur garde toujours un fond d'au moins 40 mm. Une profondeur qui laisserait moins est ramenée à la plus grande autorisée, et une ligne de texte le signale.
3. Pointez le mur. Le renfoncement se place du côté du mur où se trouve le pointeur ; choisissez **Face gauche** ou **Face droite** dans la barre pour imposer un côté. Cliquez pour le placer.

Cliquez sur un renfoncement avec {{ui:Select}} pour modifier ses dimensions, sa profondeur ou sa position le long du mur dans Propriétés, pour **Inverser le côté**, ou pour le supprimer. Faites glisser la poignée en son milieu pour le faire coulisser le long du mur : il s'arrête à une porte, une fenêtre ou un autre renfoncement. Annuler et rétablir fonctionnent pour chacune de ces opérations.

Dans un plan dont la hauteur de coupe traverse le renfoncement, le contour du mur rentre de la profondeur sur la largeur du renfoncement ; lorsque le renfoncement est entièrement au-dessus ou au-dessous de la coupe, son contour est tracé en tirets sur la face du mur. Les coupes, façades et la 3D ne coupent le mur qu'à la profondeur. La liste {{ui:Schedules}} comporte un tableau **Niches**.

Le volume net du mur dans {{ui:Quantities}} est son volume moins largeur × hauteur × profondeur. Sa surface latérale n'est pas modifiée : les faces intérieures du renfoncement ne sont pas comptées. Un renfoncement est enregistré comme un élément d'ouverture IFC de type recess, sans remplissage, et se rouvre avec ses dimensions. Les murs courbes n'acceptent pas de renfoncement (l'outil le signale). Les renfoncements écrits par d'autres logiciels sont laissés tels quels. Les niches cintrées, les étagères et doublages, et les couches de mur enveloppées dans le renfoncement ne sont pas réalisés.

## Ce qui est refusé

- **Cela ne rentre pas dans ce mur.** La porte ou la fenêtre est plus large que le mur, ou dépasserait à son extrémité. Essayez une largeur plus petite ou un mur plus long.
- **Elle est plus haute que le mur.** L'allège plus la hauteur dépasse le sommet du mur.

## Ce qui est enregistré

Chaque porte ou fenêtre est une porte ou fenêtre IFC, avec sa taille, son fonctionnement (par exemple battant simple à gauche), son type de taille (un type pour chaque taille de sa famille), `Pset_DoorCommon` ou `Pset_WindowCommon` et ses quantités de base, et remplit une ouverture IFC dans son mur. La surface latérale nette et le volume du mur excluent l'ouverture. Les autres logiciels BIM l'ouvrent comme une porte dans un mur.

## Bon à savoir

- Le plan montre les portes ouvertes à 90° avec leur sens d'ouverture, les portes coulissantes comme deux vantaux, les portes à galandage rentrant dans le mur, les portes de garage en trait tireté en hauteur, et les fenêtres avec leur cadre et leurs lignes de vitrage.
- La largeur est la largeur hors tout du cadre ; le vantail est la largeur moins les deux tableaux.
- La copie de portes et fenêtres dessinées n'est pas encore réalisée : placez-en une autre.

## Formes des repères

La marque d'une porte ou d'une fenêtre (D1, W3) sur les façades, les coupes et les façades intérieures, et donc sur leurs feuilles, PDF et fichiers DXF, est dessinée dans une forme que vous choisissez une fois pour le bâtiment. Dans le navigateur de projet, sous Feuilles, choisissez **Dimensions des annotations…** ; sous **Repères de portes** et **Repères de fenêtres**, réglez :

- **Forme** : Rectangle, Cercle, Hexagone ou Pilule (un rectangle aux bouts demi-ronds). Un bâtiment qui n'a pas été réglé dessine les portes dans un rectangle et les fenêtres dans un hexagone, comme auparavant.
- **Deuxième ligne** : Aucune, Dimension (largeur × hauteur dans l'unité de longueur du bâtiment), Nom de type, ou une propriété que vous avez définie comme étiquette (par exemple Degré coupe-feu). La marque est dessinée au-dessus d'un filet fin, et la deuxième ligne en dessous, plus petite ; la forme grandit pour les contenir toutes deux. Une deuxième ligne longue est réduite, puis coupée par … pour rester dans la forme. Un élément sans la valeur n'affiche que la marque.

Ce choix est enregistré dans le fichier du bâtiment, donc chaque feuille le suit ; **Enregistrer** dans la boîte de dialogue est une seule étape d'annulation.

Pas encore réalisé : les formes que vous dessinez vous-même, les lignes de repère, et les formes pour les repères de pièces.

## Fenêtre d'évacuation de sous-sol et puits

Choisissez **Basement egress with well** dans la liste des types de fenêtre. Elle démarre comme une fenêtre à battant de 36 × 48 pouces, avec une allège à 36 pouces au-dessus du niveau. Le puits est à l'extérieur du mur, avec au moins 48 pouces de largeur libre, 36 pouces de saillie et un fond 6 pouces sous l'allège. Il apparaît en traits tiretés dans le plan et en trois côtés ouverts en haut dans la 3D. Le puits fait partie du corps IFC de la fenêtre : enregistrer, déplacer, redimensionner ou supprimer la fenêtre l'emporte avec elle. Le redimensionnement garde au moins 6 pouces de chaque côté des tableaux.

Ce sont des valeurs de modélisation par défaut, et non une certification de conformité pour l'évacuation. Vérifiez séparément l'ouverture libre réelle du fabricant, les exigences locales, le niveau du terrain, l'évacuation des eaux et tout échelon nécessaire. La profondeur et la hauteur du puits sont des dimensions préréglées ; elles ne suivent pas le terrain.

## Pare-soleil

Une fenêtre peut porter un pare-soleil. Sélectionnez la fenêtre et, dans la partie **Pare-soleil** des Propriétés, réglez **Genre** :

- **Auvent** : une dalle au-dessus de la fenêtre, écartée du mur de sa **Saillie**, avec sa face inférieure à une distance fixe au-dessus de la tête de la fenêtre, et débordant d'une distance fixe de chaque côté.
- **Ailettes** : deux plaques verticales ou plus, aussi hautes que la fenêtre et écartées du mur. Deux se placent, une à chaque tableau, à l'extérieur de l'ouverture.
- **Lames** : une grille de lames sur la hauteur de la fenêtre, chacune d'une profondeur donnée, espacée d'une distance donnée et écartée du mur d'une distance donnée, inclinée vers l'extérieur si vous le demandez, avec un rail de chaque côté.

Le pare-soleil fait partie du corps de la fenêtre : il apparaît en 3D et dans les façades (les façades n'ont pas encore été vérifiées), il est tracé en tirets dans le plan à l'extérieur du mur, et il se déplace, se redimensionne et se supprime avec la fenêtre. Chaque modification est une étape d'annulation. Les valeurs de départ sont les nôtres : des valeurs rondes que vous pouvez changer.

### Calculer

**Calculer** règle la **Saillie** (auvent) ou la **Profondeur des lames** (lames) à la plus petite valeur, arrondie au-dessus à 10 mm, qui protège le vitrage entier du soleil. Il ne calcule qu'un seul moment : **midi solaire le jour le plus long**, le 21 juin dans l'hémisphère nord et le 21 décembre dans l'hémisphère sud. Il utilise :

- la **latitude** : le lieu du projet s'il en a un, sinon la valeur saisie dans le champ Latitude, conservée avec la fenêtre ;
- la direction vers laquelle regarde la face extérieure de la fenêtre : à partir de la direction du mur dans le plan, du côté où se trouve le cadre de la fenêtre (son extérieur) et du nord du projet, qui peut être tourné ;
- la hauteur du soleil et sa direction de boussole à ce moment, et à partir d'elles l'angle d'ombre à travers le mur : un soleil placé d'un côté est plus haut en profil, donc il faut moins de saillie.

Trois indications affichent le soleil de midi (« Soleil de midi le 21 juin : 73.4° de haut »), la valeur nécessaire pour un ombrage complet, et si la valeur saisie le donne (**Ombragé** : oui ou non). Un auvent doit atteindre l'allège avec l'ombre de son bord avant ; les lames doivent garder le soleil hors du vitrage entre chaque paire de lames.

Il refuse dans deux cas. Lorsque le mur n'est pas au soleil à midi ce jour-là (il est tourné à l'opposé du soleil), il le dit et ne calcule rien. Pour les **Ailettes**, il ne calcule rien : un soleil placé droit devant passe entre elles, donc la partie indique que les ailettes ne sont pas calculées.

Calcul uniquement pour midi solaire le jour le plus long. Ce n'est ni un calcul d'énergie ni un calcul d'éclairement naturel.

### Nomenclature

La nomenclature **Pare-soleils** liste chaque fenêtre qui en a un : repère de fenêtre, niveau, genre, largeur, saillie ou profondeur de lame, valeur nécessaire, ombragé et hauteur du soleil utilisée. Elle se télécharge en CSV et passe sur les feuilles sous forme de tableau. Voir [Nomenclatures, feuilles et PDF](topic:plan-schedules-and-pdf).

### Pas encore réalisé

Auvents en toile, pergolas, écrans et stores ; d'autres jours ou heures ; le pare-soleil comme élément d'ombrage propre dans le fichier IFC ; son effet dans les études d'éclairage naturel et de charges thermiques ; pare-soleils sur portes et murs-rideaux. Pas encore testés : les fenêtres dans des murs courbes, les projets dont le nord est tourné (vérifié seulement dans Node), les dessins de coupe, les fenêtres dans Studio.
