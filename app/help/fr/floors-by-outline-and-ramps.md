---
title: Dalles de forme quelconque, zones surélevées et abaissées, ouvertures et rampes
summary: Dessinez une dalle par son contour (un balcon, un porte-à-faux, un palier, une toiture-terrasse), découpez-y des ouvertures et dessinez des rampes avec leurs paliers.
keywords: plancher surélevé, plancher abaissé, en contrebas, fosse de conversation, estrade, podium, marche descendante, zone surélevée, cage d'escalier, ouverture de rampe, hauteur sous plafond, rampe courbe, rampe en spirale, rampe hélicoïdale, rampe autour d'un dôme, plancher, dalle, toiture-terrasse, dalle de toiture, contour, balcon, porte-à-faux, palier, platelage, ouverture de plancher, trou, gaine, vide, rampe, pente, rampe accessible, rampe pour fauteuil roulant, 1:12, IfcRamp, IfcSlab
from: 5d1745d3
---

## Ce que vous allez faire

Créez des dalles qui ne suivent pas les pièces, comme un balcon au-delà des murs, et dessinez des rampes entre les niveaux.

## Dessiner une dalle par son contour

1. Activez {{ui:Draw}}, choisissez le niveau, puis {{ui:Build}} › {{ui:Floor by outline}}.
2. Dans la ligne sous les outils, choisissez le genre (dalle béton ou plancher bois), son usage (plancher, palier ou toiture-terrasse), son épaisseur et la hauteur de son dessus au-dessus du niveau (0 = au niveau du plancher du niveau ; une valeur négative la place plus bas).
3. Cliquez les angles. L'outil s'accroche aux murs, aux lignes de trame et à leurs intersections ; maintenez {{key:Shift}} pour garder un côté d'équerre. La longueur de chaque côté et la surface s'affichent au fur et à mesure. {{key:Backspace}} annule le dernier angle.
4. Cliquez à nouveau sur le premier angle, double-cliquez ou appuyez sur {{key:Enter}} pour terminer.

## Surélever ou abaisser une partie d'une dalle

Dessinez une estrade surélevée ou une zone abaissée sur une dalle que vous avez déjà, qu'elle ait été faite avec {{ui:Floor}} ou dessinée par son contour.

1. Dans le groupe Dessin, choisissez {{ui:Floor}} et réglez la première case sur **Raised or sunk area**. (Le même choix existe dans **Floor by outline** comme usage, et une dalle choisie par son contour a un bouton **Draw one on this floor** dans {{ui:Properties}}.)
2. Choisissez **Sunk** (abaissée) ou **Raised** (surélevée) et saisissez **By** : de combien. Laissez l'épaisseur vide pour qu'elle soit aussi épaisse que la dalle situé dessous.
3. Cliquez les angles à l'intérieur de la dalle, et terminez comme pour une dalle. Le contour entier doit se trouver sur une seule dalle ; il peut toucher le bord de cette dalle.

La dalle autour est découpée au contour. La zone est un objet à part : cliquez dessus pour modifier **Sunk/Raised**, **By**, son épaisseur, son matériau et son **Edge face thickness** (épaisseur de face de bord). Déplacez-la, ou faites glisser ses poignées, et la découpe suit ; supprimez-la et la dalle redevient entière. Lorsque la hauteur propre de la dalle change, la zone garde son décrochement. Ses **edge faces** (faces de bord) sont les faces verticales entre les deux dalles : les côtés d'une estrade, ou les côtés d'une zone abaissée. Une zone peut être dessinée à l'intérieur d'une autre zone. 12 pouces est la valeur de départ pour **By** : elle est la nôtre, non tirée d'une norme.

**Guard the edge** dans ses {{ui:Properties}} ajoute un garde-corps ou un muret tout autour de la zone, comme un élément ordinaire à part que vous pouvez ensuite modifier. Il ne suit pas la zone après coup, il fait le tour complet (supprimez-le ou redessinez-le là où il doit y avoir un passage), et rien ici n'indique si un garde-corps est nécessaire ou suffisant. Si une zone est déplacée en partie hors de sa dalle, seule la partie sur la dalle est découpée. Si la dalle sur laquelle elle a été dessinée est supprimée, la zone reste une dalle à part entière.

## Découper une ouverture

Cliquez sur la dalle (dans la vue 3D, ou son contour dans le plan), puis dans {{ui:Properties}} cliquez sur {{ui:Add an opening}} et cliquez les angles de l'ouverture à l'intérieur de la dalle, en terminant comme ci-dessus. Les {{ui:Properties}} de la dalle listent ses ouvertures, chacune avec {{ui:Delete}}, et sa surface sans elles.

## Remodeler une dalle

Cliquez sur une dalle dans le plan (avec {{ui:Select}} actif). Une poignée carrée apparaît à chaque angle, et une poignée ronde au milieu de chaque grand côté.

- **Déplacer un angle :** faites glisser sa poignée carrée. Les deux côtés qui s'y rejoignent suivent. Elle s'accroche comme l'outil Mur ; maintenez {{key:Shift}} pour des angles droits. Les deux longueurs de côté et la surface s'affichent pendant le glissement. Saisissez une longueur et appuyez sur {{key:Enter}} pour régler le côté étiré (mesuré depuis l'angle précédent ; maintenez {{key:Alt}} pour mesurer depuis le suivant).
- **Déplacer un côté :** faites glisser sa poignée ronde. Tout le côté se déplace parallèlement à lui-même et les côtés voisins s'étirent, ce qui permet d'élargir un rectangle. Saisissez une distance et appuyez sur {{key:Enter}} pour un déplacement exact.
- **Ajouter un angle :** maintenez {{key:Ctrl}} (ou {{key:Alt}}) et faites glisser la poignée ronde d'un côté : un nouvel angle apparaît là et suit le pointeur. Un clic avec {{key:Ctrl}} sans bouger ajoute l'angle et le laisse en place.
- **Retirer un angle :** faites-le glisser sur l'angle voisin, ou cliquez sur sa poignée carrée (elle se remplit) et appuyez sur {{key:Delete}}. Une dalle garde toujours au moins trois angles.
- {{key:Esc}} annule un glissement. Chaque glissement est une étape : {{key:Mod+Z}} le défait.

Une modification qui ferait croiser le contour avec lui-même, laisserait une ouverture hors de la dalle, ou réduirait la dalle à moins de 0.1 m² (environ 1 pied carré) est refusée avec un message, et le contour revient à sa place. Les ouvertures restent en place. L'épaisseur, le genre, l'usage, le niveau et **Top above the level** ne changent pas ; le volume, le symbole du plan, la surface dans les nomenclatures, les pièces qu'elle délimite et ce qui suit la dalle sont mis à jour comme après toute autre modification.

Le contour d'une dalle dessinée est fait de droites : il n'y a donc pas de bord courbe à modifier. Une dalle à nombreux petits côtés (les dalles rondes du générateur Dôme en ont 48) est plus facile à manier après **Simplify the outline** dans {{ui:Properties}} : saisissez une tolérance et appuyez sur {{ui:Simplify}}. Les angles situés à moins de cette distance du nouveau contour sont supprimés ; rien ne change tant que vous n'appuyez pas sur le bouton, et les mêmes refus s'appliquent. {{ui:Properties}} indique aussi le nombre d'angles.

## Dessiner une rampe

1. Activez {{ui:Draw}} et choisissez {{ui:Ramp}} (dans le menu **Stairs and ramps** du groupe Dessin). Réglez sa largeur, et si elle va **to the level above** (jusqu'au niveau au-dessus) ou **up a rise** (sur une hauteur que vous saisissez).
2. Choisissez son réglage : **by slope** (pente de 1:12 pour commencer ; la rampe est aussi longue que le dénivelé l'exige) ou **by length** (votre second clic fixe la longueur, et la pente suit).
3. Cliquez sur le pied de la rampe (le milieu de son bord inférieur), puis cliquez le sens de la montée. L'aperçu montre sa longueur, ses volées et sa pente.

Un dénivelé de plus de 30 pouces (760 mm) est découpé en volées séparées par un palier de 5 pieds (1525 mm). Ce sont des valeurs de planification courantes, non votre code : vérifiez les règles du lieu de construction. Une rampe plus raide que 1:12 est signalée dans ses {{ui:Properties}}.

## Dessiner une rampe courbe

1. Choisissez {{ui:Ramp}} dans le menu **Stairs and ramps** du groupe Dessin et réglez **Shape** sur **Curved**. Une case **Way round** apparaît (**Where I click**, **Counter-clockwise** ou **Clockwise**). **Top**, **Rise** et **W** (largeur) fonctionnent comme pour une rampe droite.
2. Choisissez son réglage : **Slope** (pente de 1:12 pour commencer ; la rampe s'enroule autant que le dénivelé l'exige) ou **Angle swept** (l'angle entre votre deuxième et votre troisième clic, paliers compris ; la pente suit).
3. Cliquez le centre de la courbe, puis le pied de la rampe : sa distance au centre est le rayon de la ligne d'axe, et la ligne qui va du centre au pied indique où la rampe commence. Cliquez ensuite le sens de l'enroulement. Au réglage par pente, ce clic choisit seulement le sens horaire ou antihoraire ; au réglage par angle, il fixe aussi l'angle d'enroulement.

La pente se mesure sur la ligne d'axe. Le bord intérieur est plus raide (la pente d'axe multipliée par le rayon intérieur, divisé par le rayon) et le bord extérieur plus plat : l'aperçu, le plan et {{ui:Properties}} indiquent la pente au bord intérieur, et une remarque apparaît lorsqu'elle est plus raide que 1:12, valeur de planification courante et non votre code. Un rayon si petit que le bord intérieur serait plus raide que 1:4, ou un rayon intérieur nul ou négatif, est refusé avec un message. Un dénivelé de plus de 30 pouces (760 mm) est découpé en volées, avec un palier de 5 pieds (1525 mm) de long, mesuré le long de la ligne d'axe, entre elles. Une rampe courbe peut s'enrouler jusqu'à quatre tours.

Dans {{ui:Properties}}, une rampe courbe a **Radius**, **Way round**, **Slope** ou **Angle swept**, et affiche la pente à son bord intérieur ; modifier l'un de ces réglages la redessine. Dans le fichier IFC, c'est un IfcRamp (rampe en spirale) fait de solides IfcRampFlight (spirale) et de dalles de palier.

## La découpe dans le plancher au-dessus

Vous dessinez la rampe ; l'ouverture au-dessus est calculée pour vous. Avec **Cut the floor above** coché (il l'est pour une rampe que vous dessinez), chaque plancher d'un niveau supérieur est découpé sur la partie de la rampe où l'espace entre la rampe et la sous-face de ce plancher est inférieur à la **Headroom** que vous saisissez. Cela fonctionne pour les planchers faits avec {{ui:Floor}} et pour les dalles dessinées par leur contour, dessinés avant ou après la rampe. Modifiez la rampe, sa hauteur sous plafond ou les planchers, et la découpe suit ; décochez la case ou supprimez la rampe, et les planchers redeviennent entiers. Le plan du niveau au-dessus montre la découpe en tirets. La hauteur sous plafond de départ de 7 pieds est une valeur à nous, non tirée d'une norme.

Ce qu'elle ne fait pas : les planchers du niveau de la rampe elle-même (une plateforme vers laquelle monte la rampe) et les toitures-terrasses ne sont jamais découpés ; la découpe fait la largeur de la rampe, sans marge supplémentaire ; les murs, plafonds et poutres sur le chemin ne sont ni découpés ni signalés ; et la surface nette du plancher dans les nomenclatures n'est pas réduite par une ouverture d'escalier ou de rampe. Une rampe faite avant cette version, ou faite par un module complémentaire, ne découpe rien tant que vous n'avez pas coché la case.

## Ce que vous devez voir

- Chaque plancher, ouverture et rampe est une étape : {{key:Mod+Z}} la défait.
- Dans le plan, le contour d'une dalle dessinée (une ouverture est tracée barrée), et le contour d'une rampe, ses volées, ses paliers et une flèche de montée avec sa pente.
- Propriétés pour une dalle dessinée (genre, usage, épaisseur, dessus, surface, angles, simplification, ouvertures) ; des poignées sur une dalle choisie et pour une rampe (largeur, dessus, dénivelé, pente ou longueur ; une rampe courbe ajoute le rayon, le sens d'enroulement et la pente au bord intérieur) ; {{key:Delete}} supprime l'un ou l'autre.
- Une rampe vers le niveau supérieur, droite ou courbe, suit ce niveau lorsque sa hauteur change.
- Dans le fichier IFC : une dalle dessinée est un IfcSlab (un plancher, un palier ou, avec l'usage **Flat roof**, une toiture : PredefinedType ROOF, nommée « Flat roof », marquée extérieure), avec ses ouvertures découpées (IfcOpeningElement) ; une rampe est un IfcRamp fait de volées inclinées (IfcRampFlight) et de dalles de palier, avec sa pente et sa largeur.

:::note
Les dalles dessinées ainsi restent là où vous les avez dessinées. Les dalles faites avec {{ui:Floor}} suivent les pièces lorsque les murs bougent : voir [Pièces, dalles, plafonds et toitures](topic:floors-and-roofs).
:::
