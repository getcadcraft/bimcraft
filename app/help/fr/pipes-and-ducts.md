---
title: Tuyauteries et gaines
summary: Dessinez les tronçons de tuyauterie et de gaine sur le plan par leur axe ; les coudes, tés, réductions et transitions sont faits pour vous, les tronçons appartiennent à des systèmes avec des ports raccordés dans le fichier IFC, et ils apparaissent dans les plans, nomenclatures et le métré.
keywords: gaine souple, gaine flexible, gaine ronde, type de gaine, tuyau, tuyaux, tuyauterie, plomberie, gaine, gaines, conduits de ventilation, cvc, mep, mécanique, coude, té, réduction, transition, raccord, raccords, vanne, vannes, vanne à opercule, vanne à boisseau sphérique, robinet à soupape, clapet anti-retour, colonne montante, pente, évacuation, eaux usées, eaux pluviales, ventilation, eau froide, eau chaude, eau glacée, chauffage, gaz, protection incendie, air neuf, air soufflé, air repris, extraction, système, systèmes, port, ports, connecteur, connecteurs, appareil sanitaire, appareils sanitaires, lavabo, évier, toilettes, cuvette, douche, bac de buanderie, unités de robinet, dimensionnement des évacuations, branchement, collecteur, débit d'air, cfm, frottement, frottement égal, dimensionnement, nomenclature, métré, nbr, nbr 5648, nbr 5688, nbr 8160, pvc à coller, dn
from: a4f6edfb
---

## Ce que vous allez faire

Dessinez les tuyauteries et gaines d'un bâtiment comme vous dessinez des murs : cliquez les angles de l'axe d'un tronçon à la hauteur que vous avez réglée. BimCraft crée les raccords, place chaque pièce dans son système et les relie, de sorte que les autres logiciels lisent le tronçon comme un seul système raccordé.

## Dessiner un tuyau

1. Activez {{ui:Draw}}, ouvrez {{ui:Build}} et choisissez {{ui:Pipe}}.
2. Dans la barre, choisissez le **système** (eau froide, eau chaude, évacuation des eaux usées, gaz…). Il fixe un matériau habituel : cuivre pour l'eau, PVC pour les évacuations et les ventilations, acier pour le chauffage, l'eau glacée, le gaz et la protection incendie. Modifiez le **matériau**, la **classe** et la **dimension** si nécessaire. Les dimensions et les épaisseurs viennent de normes publiques : tube d'acier ASME B36.10M, tube de cuivre ASTM B88, PVC ASTM D1785 et PEX ASTM F876. Les projets brésiliens peuvent utiliser le **tuyau d'eau en PVC (NBR 5648)**, en PVC à coller pour l'eau froide, et le **tuyau d'évacuation en PVC (NBR 5688)**, série normale ou renforcée, pour les évacuations et les ventilations : leurs dimensions se désignent par DN (DN 25, DN 100). Dès que vous en choisissez un, le choix d'un autre système reste sur les tuyaux brésiliens (tuyau d'évacuation en PVC pour une évacuation d'eaux usées après le tuyau d'eau en PVC).
3. Réglez **At** : la hauteur de l'axe du tuyau au-dessus du niveau.
4. Cliquez là où le tuyau commence, puis chaque angle. Double-cliquez, ou appuyez sur {{key:Enter}}, au dernier point. {{key:Backspace}} retire le dernier angle ; {{key:Esc}} abandonne le tronçon.

Le tuyau s'accroche comme les murs, et aux autres tronçons : commencez sur l'extrémité d'un tuyau pour le prolonger, ou terminez sur l'axe d'un tuyau pour y faire une dérivation. Un nouveau tronçon prend la hauteur du tuyau auquel il s'accroche.

Un tronçon commencé ou terminé sur un port d'équipement prend sa dimension et son système, et reste fixé à lui : voir [Équipements CVC et plomberie avec ports](topic:mep-equipment) et [Raccorder tuyaux et gaines aux équipements](topic:mep-connections).

## Régler la norme de plomberie du projet

La première liste de la barre des tuyaux est la **norme de plomberie** de la maquette : **US (IPC, inches)** ou **Brazil (ABNT, DN)**. Elle est enregistrée dans la maquette, de sorte que chacun qui ouvre le fichier commence les tronçons de la même façon. Avec **US**, un nouveau tronçon commence en cuivre (eau) ou en PVC Schedule 40 (évacuations), en pouces, avec la pente de l'International Plumbing Code. Avec **Brazil**, l'eau froide commence en PVC à coller DN 25, les évacuations d'eaux usées et pluviales et les ventilations en PVC pour eaux usées DN 100 avec la pente de la NBR 8160, et l'eau chaude en cuivre. Ce réglage s'applique aussi à un tronçon commencé sur le raccord d'un appareil ou sur un port d'équipement. Les tuyaux déjà dessinés gardent leur matériau et leurs propres tables ; la liste des matériaux reste ouverte, de sorte que vous pouvez toujours dessiner volontairement un tronçon brésilien dans une maquette US. Un fichier sans choix se comporte comme avant : un nouveau tronçon suit le matériau utilisé.

## Dessiner une gaine

1. Choisissez {{ui:Duct}}. Choisissez le système (soufflage, reprise, extraction ou air neuf) et la forme : ronde, rectangulaire ou ovale aplatie.
2. Saisissez la largeur et la hauteur (la largeur d'une gaine ronde est son diamètre), et **At** pour la hauteur de l'axe.
3. Pour la dimensionner à partir du débit d'air, saisissez le **Airflow** (débit d'air) et le taux de **Friction** (frottement), puis cliquez sur {{ui:Size it}}. La gaine est dimensionnée par frottement égal, la méthode du chapitre de conception des gaines du manuel ASHRAE, et arrondie à une dimension disponible en stock, de sorte que le frottement obtenu soit égal ou inférieur au taux saisi. Sans taux saisi, il utilise 0.08 pouce de colonne d'eau pour 100 pieds (0.8 Pa/m). Une gaine rectangulaire garde la hauteur que vous avez saisie et reçoit une largeur ; BimCraft le signale lorsque ses côtés dépassent un rapport de 4 à 1.
4. Cliquez les angles comme pour une tuyauterie.

## Gaine souple

Dans la barre de l'outil Gaine, la liste Forme comporte désormais **Flexible round** (souple rond) à côté de Round (rond), Rectangular (rectangulaire) et Flat oval (ovale aplati). Choisissez-la, saisissez le diamètre et cliquez le tronçon comme pour toute gaine ; un tronçon commencé sur le col d'un diffuseur ou d'une grille prend la dimension de ce col et reste souple lorsque le col est rond. Les coudes sont des courbes continues d'un rayon égal à un diamètre, et non des coudes rigides ; le corps est dessiné plus clair qu'une gaine rigide, pour les distinguer en 3D. La gaine souple a sa propre rugosité (3 mm, entièrement tendue) dans les calculs de perte de charge et dans Dimensionner, de sorte qu'elle perd plus de pression qu'une même dimension en tôle. Elle est listée comme souple dans la nomenclature des gaines avec sa longueur, et la liste de coupe des gaines compte chaque tronçon comme une seule longueur au lieu de morceaux de 1.5 m. Dans le fichier IFC, c'est une IfcDuctSegment de type FLEXIBLESEGMENT.

## Appareils sanitaires

{{ui:Build}} › {{ui:Place family}} propose cinq appareils de départ, chacun avec un raccord d'évacuation et un raccord d'eau froide : une **Water closet** (cuvette), un **Lavatory** (lavabo), un **Kitchen sink** (évier de cuisine), un **Shower tray** (receveur de douche) et un **Laundry tub** (bac de buanderie). Leur face avant vous fait face lorsque vous les placez, et leur arrière se place contre le mur. Leurs évacuations sont au plus petit diamètre d'évacuation d'appareil de la NBR 8160 (DN 100 pour la cuvette, DN 50 pour l'évier de cuisine, DN 40 pour les autres) ; l'eau est en DN 20. Modifiez leurs dimensions, ou éditez-les, comme toute famille : voir [Familles et leurs dimensions](topic:families).

Une famille indique quel appareil elle est sous {{ui:Plumbing fixture}} (appareil sanitaire) dans l'onglet {{ui:Connectors}} (connecteurs) de l'éditeur de famille. Son évacuation est alors comptée en unités de robinet : 6 UHC pour une cuvette, 1 pour un lavabo, 3 pour un évier de cuisine ou un bac de buanderie, 2 pour une douche (NBR 8160), ou les unités d'évacuation de l'IPC, table 709.1.

## Depuis le connecteur d'un appareil

Les éléments placés depuis une famille qui a des connecteurs (l'évacuation et le robinet d'un lavabo, le col d'une bouche : voir [Modifier une famille](topic:family-editor)) montrent leurs connecteurs libres sous forme de points lorsque {{ui:Pipe}} ou {{ui:Duct}} est activé, et le pointeur s'y accroche.

- **Commencer sur un connecteur** : le tronçon prend son système et sa dimension (le tuyau du matériau de la barre, de la dimension du connecteur ou juste au-dessus ; une gaine ronde de son diamètre). Lorsque le connecteur est orienté vers le bas ou vers le haut, comme une évacuation sous un lavabo, le tronçon descend ou monte d'abord droit jusqu'à la hauteur réglée dans **At**, puis continue selon vos clics.
- **Terminer sur un connecteur** : le tronçon descend ou monte jusqu'à lui et s'arrête là.

Le tronçon est raccordé à l'élément dans le fichier IFC, de sorte que les autres logiciels voient l'appareil comme faisant partie de son système. Un élément placé plus tard, avec un connecteur à l'extrémité d'un tronçon, y est aussi raccordé. Un tronçon écarté d'un connecteur n'y est plus raccordé.

## Les raccords, faits pour vous

| Où | Ce que BimCraft crée |
|---|---|
| Un tronçon tourne | Un coude. Tube d'acier au grand rayon de l'ASME B16.9 (1.5 × la dimension), autre tuyauterie à un diamètre extérieur, gaine ronde à 1.5 diamètre, gaine rectangulaire du côté situé dans le virage : sa largeur pour un virage en plan, sa hauteur pour un virage vers le haut ou le bas, sa largeur de nouveau lorsqu'une colonne tourne en travers de son grand côté |
| Un tronçon se termine sur l'axe d'un autre, ou à l'intérieur de celui-ci | Un té ; l'autre tronçon est coupé à cet endroit. Une dérivation d'évacuation que le traçage automatique a marquée comme **wye** (culotte, branchement oblique) et qui arrive en s'inclinant avec l'écoulement, à 60 degrés ou moins de l'évacuation, reçoit à la place un corps de culotte plus long. Une extrémité qui ne fait que s'approcher d'un tronçon (à côté ou dessous) ne s'y raccorde pas |
| Deux tronçons se rejoignent bout à bout à des dimensions différentes | Une réduction (tuyaux) ou une transition (gaines) ; le tronçon droit est raccourci de sa longueur. Dans un angle : un coude de la première dimension, puis la réduction sur le tronçon dans lequel il tourne |
| Deux tronçons de même dimension se rejoignent bout à bout selon un angle | Un coude |

Lorsque vous modifiez, déplacez ou supprimez un tronçon, chaque raccord de ce niveau est refait. Si une branche est trop courte pour les raccords à ses extrémités, BimCraft le signale et ne modifie rien. Le message nomme la branche, les raccords (tés, coudes, réductions, vannes) et la place qu'ils exigent ; le plan marque la branche et chacun de ces raccords en rouge : éloignez un angle ou un té.

:::note
Les raccords et vannes sont génériques : dessinés à partir de la dimension du tuyau ou de la gaine, et non d'un catalogue de fabricant. Les raccords à emboîtement, à sertir et à rainure, les corps de vannes et les équipements ont leurs propres dimensions chez chaque fabricant ; vérifiez-les auprès de votre fournisseur avant de commander.
:::

## Colonnes montantes

Pendant le dessin, saisissez une nouvelle hauteur dans **At** et appuyez sur {{key:Enter}} : le tronçon monte ou descend droit au dernier angle, avec un coude à chaque extrémité. Une colonne peut monter jusque dans le niveau supérieur. Chaque niveau affiche les parties d'un tronçon atteintes par sa portée de vue, avec **UP** (monte) ou **DN** (descend) au niveau de la colonne.

## Évacuations et leur pente

Les évacuations d'eaux usées et pluviales commencent à la plus petite pente que l'International Plumbing Code autorise pour leur dimension : 1/4 de pouce par pied jusqu'à 2-1/2 pouces, 1/8 de pouce par pied de 3 à 6 pouces, 1/16 de pouce par pied à partir de 8 pouces. Un tuyau d'évacuation brésilien en PVC commence à la pente de la NBR 8160 : 2 % jusqu'à DN 75, 1 % à partir de DN 100. Saisissez une autre pente dans la barre ou dans Propriétés : `1/4"/ft`, `2 %` ou `1:50`. Le tronçon descend depuis son premier point ; dessinez donc les évacuations dans le sens de leur écoulement. Le plan montre la descente et une flèche. Les propriétés signalent une évacuation plus plate que le minimum du code.

## Dimensionner les évacuations par unités de robinet

Choisissez une évacuation d'eaux usées : **Fixture units** (unités de robinet) dans Propriétés indique combien elle en porte et la plus petite dimension dont elle a besoin. Chaque appareil sanitaire dont le connecteur d'évacuation est sur le tronçon est compté, de même que chaque évacuation qui s'y déverse : dessinez les évacuations dans le sens de leur écoulement, chacune se terminant sur l'évacuation dans laquelle elle se déverse.

- Les évacuations en PVC brésilien comptent en **UHC** et suivent la NBR 8160 ; les autres comptent en **DFU** et suivent l'International Plumbing Code.
- **Drain** (évacuation) : une **Branch** (branchement) se dimensionne d'après la table du code pour les branchements d'appareils ; un **Building drain** (collecteur de bâtiment) d'après sa table selon la pente, donc sa **Slope** compte.
- Une évacuation n'est jamais plus petite que les évacuations des appareils qu'elle dessert (une cuvette demande DN 100, soit 3 pouces), ni que celle qui s'y déverse. Sous la NBR 8160, un collecteur de bâtiment fait au moins DN 100.

{{ui:Size the drains}} › « Dimensionner les évacuations » donne à chaque évacuation d'eaux usées de la maquette qui est trop petite pour ses unités de robinet la dimension dont elle a besoin, en une seule étape que vous pouvez annuler. Une évacuation dessinée plus grande que nécessaire est laissée telle quelle. Lorsqu'une évacuation porte plus que la plus grande dimension de son tuyau ne peut porter à sa pente, BimCraft le signale : donnez-lui une pente plus forte ou un autre tuyau.

:::note
Les tables sont celles des évacuations horizontales. Les colonnes, ventilations et évacuations pluviales ne sont pas dimensionnées ici : vérifiez-les, ainsi que l'ensemble du projet, par rapport au code applicable au projet.
:::

## Vannes

1. Choisissez {{ui:Valve}} et le genre : à opercule, à boisseau sphérique, à soupape ou clapet anti-retour.
2. Cliquez sur un tuyau à l'endroit voulu. Le tuyau est coupé autour d'elle et la vanne est raccordée des deux côtés.

Propriétés du tronçon liste ses vannes, chacune avec {{ui:Remove}} (Retirer).

Davantage de genres de vannes, un filtre, des registres sur les gaines, vos propres spécifications de tuyaux et les familles de fabricants : voir [Spécifications des tuyaux, vannes, registres et familles des fabricants](topic:pipe-specs).

## Modifier un tronçon

Choisissez n'importe quelle partie d'un tronçon, dans le plan ou dans la vue 3D. Dans Propriétés :

- **System** (système), **Material** (matériau), **Class** (classe) et **Size** (dimension) pour les tuyaux, ou **Shape** (forme), **Width** (largeur), **Height** (hauteur) pour les gaines.
- **Height above the level** (hauteur au-dessus du niveau) déplace tout le tronçon vers le haut ou le bas.
- **Insulation** (isolation) : son épaisseur, conservée pour la vérification des dégagements et la liste des réservations (rien n'est dessiné pour elle) : voir [Vérifier les tuyaux et gaines par rapport à la structure](topic:mep-against-structure).
- Tuyau d'acier : **Cut into spools** (découper en tronçons) : voir [Tronçons de tuyauterie en acier et feuilles de tronçons](topic:pipe-spools).
- **Slope** (pente) pour les tuyaux.
- **Flow** (débit) avec {{ui:Size it}} : pour l'eau, la plus petite dimension qui maintient l'eau à 8 ft/s (2.4 m/s), ou à 5 ft/s (1.5 m/s) pour l'eau chaude ; à 3 m/s pour le tuyau d'eau brésilien en PVC (NBR 5626). Pour les gaines, la vitesse et le taux de frottement de la gaine telle que dessinée. Les évacuations d'eaux usées se dimensionnent plutôt par leurs unités de robinet : voir **Dimensionner les évacuations par unités de robinet** ci-dessous.

Chaque modification est une étape d'{{ui:Undo}}. {{key:Delete}} supprime tout le tronçon.

## Plans

- Les tuyaux de moins de 150 mm (environ 6 pouces) sont dessinés en un seul trait sur leur axe ; les tuyaux plus gros et toutes les gaines sont dessinés en deux traits à leur largeur.
- Chaque système a sa propre couleur ; le PDF du plan les imprime en noir.
- Chaque tronçon porte une étiquette avec sa dimension et son système (par exemple `2" CW` ou `16×10 SA`).
- La portée de vue d'un plan décide des tronçons qu'il montre, et {{ui:Shown in this plan}} (affiché dans ce plan) peut omettre les **Pipes** (tuyaux) ou les **Ducts** (gaines) : voir [Vues, portées de vue et vos propres feuilles](topic:views-and-sheets).

## Nomenclatures et métré

Le panneau {{ui:Schedules}} ajoute **Pipes** (tuyaux, par système, matériau et dimension, avec leurs longueurs), **Ducts** (gaines, par système, forme et dimension, avec longueurs et surface extérieure) et **Fittings and valves** (raccords et vannes, par genre et dimension, comptés). Cliquez sur une ligne pour choisir ce qu'elle liste ; {{ui:Download CSV}} la télécharge.

{{ui:Takeoff}} transmet les tronçons à TakeoffCraft : tuyauterie et gaine par dimension, comme tronçons dessinés sur le plan (les évacuations en pente mesurées le long de leur pente), raccords et vannes comptés là où ils se trouvent : voir [Envoyer les quantités de la maquette vers TakeoffCraft](topic:takeoff). Les colonnes sont exclues de cette feuille, car un plan ne peut pas les mesurer ; la nomenclature des tuyaux donne leur longueur.

## Dans le fichier IFC

Chaque tronçon est un assemblage qui contient ses parties : segments de tuyau et de gaine, raccords et vannes, chacun avec son type, son matériau, une couleur pour son système et ses ports. Les ports qui se touchent sont raccordés, et chaque partie appartient à son système de distribution (les fichiers IFC2X3 reçoivent la même chose sous forme de segments d'écoulement, de raccords et de régulateurs dans un système). Les autres logiciels qui lisent les systèmes IFC voient un tronçon raccordé par système. La définition propre du tronçon est conservée avec lui, de sorte que BimCraft le refait de la même façon lorsque vous le modifiez.
