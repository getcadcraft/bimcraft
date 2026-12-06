---
title: Déplacer, copier, faire pivoter, symétriser, répéter, aligner, répartir et épingler les éléments de bâtiment
summary: Déplacez, copiez, tournez, symétrisez et répétez murs, dalles, poteaux, escaliers et éléments placés, alignez-les ou répartissez-les régulièrement, et épinglez ce qui ne doit pas bouger, dans le plan ou à partir d'une sélection en 3D.
keywords: déplacer, copier, pivoter, tourner, symétrie, retourner, réseau, répéter, épingler, désépingler, verrouiller, aligner, répartir, espacement, décalage, point de base, déplacement, murs, poteaux, dalles, MOVE, COPY, ROTATE, MIRROR, ARRAY, PIN, UNPIN, ALIGN, DISTRIBUTE, Maj+M, Maj+R, Maj+I
from: a235e7c2
---

## Ce que vous allez faire

Déplacez un mur, un poteau, une dalle ou un élément de bibliothèque placé vers un nouvel endroit, faites-en des copies, ou alignez plusieurs éléments, sans les redessiner.

## Noms et touches

Les commandes s'appellent {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Array}}, {{ui:Align}}, {{ui:Distribute}}, {{ui:Pin}} et {{ui:Unpin}}. Vous pouvez taper `MOVE`, `COPY`, `ROTATE`, `MIRROR`, `ARRAY`, `ALIGN`, `DISTRIBUTE`, `PIN`, `UNPIN` et `UNPINALL` dans la ligne de commande, comme dans l'application de dessin CadCraft. Elles figurent toutes dans le menu {{ui:Modify}} (à côté de {{ui:Edit}} dans la barre d'outils ; un menu ou onglet {{ui:Modify}} dans les autres dispositions), et dans l'onglet {{ui:Modify}} du ruban ancré. Dans BimCraft, {{key:M}} est Mesurer ; Déplacer a donc sa propre touche, {{key:Shift+M}} ; Rotation est {{key:Shift+R}} et Symétrie est {{key:Shift+I}} ({{key:R}} seul fait toujours tourner un élément placé, et {{key:I}} seul est Insérer). Appuyez sur {{key:Esc}} pour revenir en arrière ou arrêter.

## Déplacer

1. Choisissez ce qu'il faut déplacer, dans le plan ou dans la vue 3D. Murs, dalles, poteaux et éléments de bibliothèque placés peuvent tous être choisis d'un seul coup.
2. Appuyez sur {{key:Shift+M}} ou choisissez {{ui:Move}}.
3. Cliquez un point de base, puis un second point. Ou, après le point de base, saisissez une distance et appuyez sur {{key:Enter}} : l'élément part dans la direction que montre le pointeur depuis le point de base. Vous pouvez aussi taper `dx,dy` (ou `@dx,dy`), ou `longueur<angle`.
4. Appuyez sur {{key:C}} pour activer {{ui:Copy}} : chaque déplacement crée alors des copies et reste prêt pour la suivante. Appuyez sur {{key:Esc}} pour arrêter.

Les deux points peuvent aussi être cliqués dans la vue 3D : avec Déplacer actif, le pointeur rencontre la hauteur du sol du niveau, de sorte qu'un clic là-bas est un point du plan. Maintenez {{key:Shift}} pendant un clic pour choisir un autre élément à la place. Utilisez une vue en plan, de dessus, de face ou de côté comme vous le voulez : les points se trouvent toujours sur ce niveau.

Un mur emporte ses portes et fenêtres. Une dalle dessinée emporte ses ouvertures. Les pièces, dalles et plafonds qui suivent les murs sont mis à jour. Les murs qui étaient raccordés au mur déplacé restent où ils sont.

Chaque déplacement est une seule modification : un {{key:Mod+Z}} l'annule, et elle est transmise à tous les participants d'une session Live TeamWork. Copier fonctionne pour les murs (avec leurs portes et fenêtres), les dalles, les poteaux, les escaliers, les rampes, les garde-corps, les pans de toiture, les luminaires et les autres appareils qui ne sont pas sur un mur, les revêtements extérieurs et les éléments de bibliothèque placés. Une image de fond n'est pas copiée.

## Faire pivoter

1. Choisissez ce qu'il faut tourner, puis appuyez sur {{key:Shift+R}} ou choisissez {{ui:Rotate}}.
2. Cliquez le centre de la rotation.
3. Soit vous saisissez un angle en degrés et appuyez sur {{key:Enter}} (un angle positif tourne dans le sens antihoraire, un négatif dans le sens horaire), soit vous cliquez une direction de référence puis la nouvelle direction. La rotation suit le pointeur par pas de 15° ; maintenez {{key:Shift}} pour un angle quelconque. La barre comporte aussi une case {{ui:Angle}} et un bouton {{ui:Rotate}}.
4. Appuyez sur {{key:C}} (ou {{ui:Copy}} dans la barre) pour laisser les originaux en place et tourner une copie.

Un mur emporte ses portes et fenêtres dans sa rotation. Un mur hors de la sélection qui se termine sur une extrémité d'un mur tourné suit cette extrémité, de sorte qu'une pièce reste fermée. Les poteaux et escaliers tournent avec la sélection ; un élément de bibliothèque tourne autour du centre du même angle. Les accrochages sont ceux qu'utilise Déplacer. C'est une étape dans **Modifications**.

## Symétrie

1. Choisissez ce qu'il faut symétriser, puis appuyez sur {{key:Shift+I}} ou choisissez {{ui:Mirror}}.
2. Cliquez deux points : ils forment l'axe de symétrie. Ou maintenez {{key:Alt}} et cliquez un mur pour symétriser autour de l'axe de ce mur.
3. {{ui:Copy}} est activé, de sorte que les originaux restent et que l'image symétrique est ajoutée. Appuyez sur {{key:C}} avant le second clic pour symétriser les originaux eux-mêmes.

Un mur symétrisé garde son extérieur à l'extérieur : son côté extérieur, une ligne de référence gauche ou droite et une courbe changent de côté ; les couches d'un mur extérieur restent ainsi dans le bon ordre. Les portes et fenêtres suivent, s'ouvrent vers la face symétrisée et gardent leur côté de charnière. Un escalier monte dans le sens symétrique (son sens de tour et le côté de son garde-corps s'inversent), et une rampe courbe s'enroule dans l'autre sens.

Certaines choses ne peuvent pas encore être symétrisées correctement : les éléments de bibliothèque placés, les images de fond, et les murs dont le profil a été modifié, le sommet rattaché ou le biais. BimCraft le signale et ne modifie rien ; retirez cet élément de la sélection et recommencez.

## Répéter

Choisissez ce qu'il faut répéter, puis {{ui:Array}}. Les copies sont de simples copies : elles ne sont pas liées entre elles.

- **En ligne :** réglez {{ui:Count}} (le nombre total, l'original compris) et l'espacement. Cliquez un point de base et un second point pour donner l'espacement, ou saisissez-le dans {{ui:Spacing}} (`1000`, `dx,dy` ou `longueur<angle`) puis cliquez sur {{ui:Apply}}. Avec {{ui:Fit}} activé, la distance indiquée est la longueur totale : la dernière copie tombe là, et les autres sont réparties régulièrement entre.
- **Autour d'un centre :** réglez {{ui:Count}} et {{ui:Fill angle}} (360 fait un tour complet), puis cliquez le centre. Chaque copie est tournée autour du centre.

La répétition entière est une étape dans **Modifications**.

## Épingler et désépingler

{{ui:Pin}} fixe en place ce qui est choisi. Un élément épinglé ne peut pas être déplacé, tourné, symétrisé, ajusté, coupé, étiré par une modification d'un mur raccordé, ni supprimé tant que vous ne l'avez pas {{ui:Unpin}} (désépinglé). La tentative indique par exemple « Le mur est épinglé. Désépinglez-le d'abord. » Un élément épinglé peut encore être copié, et son type et ses propriétés peuvent encore être modifiés.

Épingler fonctionne sur tout ce que vous pouvez choisir, y compris les éléments dessinés par un autre logiciel. Une petite marque d'épingle apparaît sur un élément choisi qui est épinglé, et **Propriétés** comporte une case **Épinglé**. {{ui:Unpin all}} dans le menu {{ui:Modify}} libère tous les éléments épinglés d'un coup. L'épingle est conservée dans le fichier : elle est toujours là après un enregistrement et une réouverture.

## Aligner

Choisissez deux éléments ou plus, choisissez {{ui:Align}}, puis un côté (gauche, centre, droite, haut, milieu ou bas) et l'élément d'alignement : l'ensemble choisi, le premier choisi, le dernier choisi, ou un point que vous cliquez. Appuyez sur {{ui:Align}} dans la barre.

## Répartir

Choisissez trois éléments ou plus, choisissez {{ui:Distribute}}, puis une direction (en travers ou en bas) et l'espacement : des intervalles égaux entre eux, ou des centres équidistants. Les deux éléments situés aux extrémités restent en place.

Les murs que Aligner ou Répartir déplacent gardent leurs jonctions, comme avec Déplacer : un mur raccordé à un mur déplacé fait glisser son extrémité le long de sa propre ligne pour rester raccordé, les cloisons qui s'y appuient le suivent, et deux murs raccordés qui sont tous deux déplacés gardent leur angle là où leurs nouvelles lignes se rencontrent. Les pièces restent fermées. C'est une étape dans **Modifications**.
