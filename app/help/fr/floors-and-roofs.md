---
title: Pièces, dalles, plafonds et toitures
summary: Les pièces apparaissent à mesure que les murs les referment ; donnez à une pièce ou à tout le bâtiment un plancher et un plafond, et posez une toiture à croupes ou à pignons sur les murs. Tous suivent lorsque les murs bougent.
keywords: pièce, pièces, espace, surface, périmètre, plancher, dalle, sous-plancher, plafond, toiture, toit à croupes, toit à pignons, pente, débord, égout, faîtage, noue, 6/12
from: 20a6a03e
---

## Ce que vous allez faire

Achevez l'enveloppe du bâtiment. Les pièces se créent d'elles-mêmes à partir des murs ; les dalles, les plafonds et la toiture demandent un seul clic chacun. Comme ils sont déduits des murs, ils suivent lorsque les murs bougent.

## Pièces

Tout espace fermé par des murs dessinés est une pièce. Elle apparaît dès que le dernier mur la referme, avec un numéro (101, 102… au premier niveau, 201… au suivant) et un nom (**Room 1**, **Room 2**…), et sa surface s'affiche en son centre dans le plan.

- Avec {{ui:Select}} actif, cliquez à l'intérieur d'une pièce pour la choisir. Dans **Propriétés**, modifiez son **Nom** (par exemple `Kitchen`) et son **Numéro** ; sa surface et son périmètre sont affichés.
- Supprimez un mur entre deux pièces et elles n'en font plus qu'une ; dessinez un mur à travers une pièce et elle devient deux. Une pièce garde son nom et son numéro lorsque les murs qui l'entourent bougent.
- Une pièce ne peut pas être supprimée seule : elle est l'espace que forment les murs.

Les surfaces se mesurent à l'intérieur des faces des murs. Les pièces sont enregistrées comme espaces IFC avec leur surface au sol, leur périmètre, leur hauteur et leur volume, de sorte que les nomenclatures les lisent (voir [Totaliser les quantités, lister les éléments et établir des nomenclatures d'espaces](topic:quantity-totals)).

## Dalles

1. Cliquez sur {{ui:Floor}}. (Sa première case propose aussi **Raised or sunk area**, pour une estrade ou une partie creusée d'une dalle que vous avez : voir [Dalles de forme quelconque, zones surélevées et abaissées, ouvertures et rampes](topic:floors-by-outline-and-ramps).)
2. Choisissez **This room** (cette pièce) ou **The whole building** (tout le bâtiment), le **Kind** (plancher bois ou dalle béton) et son épaisseur.
3. Pointez à l'intérieur d'une pièce (ou n'importe où dans le bâtiment). Ce que couvrirait la dalle est mis en évidence avec sa surface.
4. Cliquez. Le dessus de la dalle est le sol du niveau ; elle descend de son épaisseur. Une dalle de tout le bâtiment atteint les faces extérieures des murs.

## Plafonds

1. Cliquez sur {{ui:Ceiling}}.
2. Choisissez **This room** ou **The whole building**, et sa **Height** au-dessus du sol.
3. Pointez à l'intérieur et cliquez.
4. Pour le voir par-dessous, avec sa trame et les luminaires qui s'y trouvent, passez le plan au plan de plafond : voir [Vues, portées de vue et vos propres feuilles](topic:views-and-sheets).

### Un plafond par contour, et un plafond dans chaque pièce

- **Par contour.** Dans la première case de l'outil Plafond, choisissez **By outline** (ou ouvrez le menu des autres outils et choisissez **Ceiling by outline**). Cliquez les angles du plafond dans le plan, où vous voulez (une partie de pièce, une mezzanine, une salle des machines au-dessus d'un couloir) ; cliquez à nouveau sur le premier angle, double-cliquez ou appuyez sur {{key:Enter}} pour terminer. Retour arrière retire le dernier angle, et {{key:Esc}} recommence. La hauteur est la case **Height** : la distance dont la sous-face du plafond est au-dessus du sol du niveau. Un plafond par contour est un IfcCovering CEILING comme les autres : choisissez-le et modifiez sa hauteur, son épaisseur ou sa trame dans **Propriétés**, ou choisissez **Draw the outline again**. Une pièce située dessous a la hauteur du plafond.
- **Remplir les pièces.** Le bouton **Fill the rooms** de l'outil Plafond pose un plafond à la **Height** dans chaque pièce du niveau qui n'en a pas encore, en une seule étape (une seule annulation les retire tous). Une pièce qui a déjà un plafond le garde, et le dit lorsque toutes en ont déjà un.
- Un plafond par contour reste là où vous l'avez dessiné lorsque les murs bougent ; un plafond par pièce ou par bâtiment suit les murs.

### Le plan de plafond, et une trame de faux plafond

Le travail de plafond a sa propre vue. Dans le groupe Vue, choisissez **Ceiling plan** dans la deuxième liste : le plan montre le niveau par-dessous, et un groupe **Ceiling** d'outils apparaît dans la barre : **Ceiling**, **Ceiling by outline**, **Fill the rooms** et **Ceiling grid**. Revenez à **Floor plan** et ce groupe disparaît ; les outils du plan d'étage sont comme avant.

Pour poser un faux plafond avec des panneaux :

1. Mettez un plafond dans la pièce : **Fill the rooms**, ou **Ceiling by outline**.
2. Choisissez **Ceiling grid**. Dans sa ligne, choisissez la taille de panneau : 600 × 600, 600 × 1200, 2' × 2', 2' × 4', ou **Custom size** et saisissez la **Panel width** et la **Panel length**. Saisissez un **Grid angle** en degrés si la trame doit être inclinée.
3. Cliquez sur le plafond dans le plan de plafond, à l'endroit où doit se trouver un angle de panneau. La trame part de là et les panneaux apparaissent aussitôt. Les panneaux que coupe le bord du plafond sont marqués d'un fin trait diagonal, pour voir lesquels sont coupés. Chaque clic est une étape d'annulation ; cliquez à nouveau pour déplacer le départ de la trame.

Les mêmes panneaux sont dessinés sur les feuilles de plan de plafond. Un plafond garde sa trame dans le fichier (comme simples propriétés du plafond), de sorte qu'elle est toujours là lorsque vous rouvrez le projet. Choisissez le plafond pour voir, modifier ou effacer sa trame dans **Propriétés** : **Pattern**, la taille personnalisée, le **Grid angle**, l'**origine de trame** (**Center the grid** pour effacer un départ choisi) et les **Panels**, le nombre de panneaux entiers et coupés. Les luminaires sont placés depuis la Bibliothèque avec **Mount: ceiling** et apparaissent sur le plan de plafond.

### Plafonds tendus

Un plafond tendu est une membrane soudée à partir de lés, tendue sur un profilé autour des murs. Choisissez un plafond et réglez **Ceiling type** sur **Stretch ceiling** dans **Propriétés**. Un plafond tendu n'a pas de trame de panneaux ; ses réglages sont **Film width** (3.20 m pour commencer), **Shrink allowance** (7 %), **Profile bar length** (2.50 m), **Drop below the structure** (50 mm) et **Strips run**. Choisir **Plain or panel grid** le redevient un plafond ordinaire.

Ce que montrent les Propriétés et la nomenclature **Stretch ceilings** :

- **Lés et soudures.** Les lés sont posés en bandes de la largeur de la membrane, suivant les axes propres du plafond (le **Grid angle** les tourne). **Strips run: Fewest strips** prend la direction qui demande moins de lés ; si les deux en demandent autant, celle dont les soudures sont les plus courtes. Ou choisissez **Along x** ou **Along y** vous-même. Une pièce plus étroite que la membrane a un lé et aucune soudure. Exemple : 5.00 × 4.00 m avec une membrane de 3.20 m fait 2 lés dans les deux sens ; dans le sens y, la soudure fait 4.00 m, dans le sens x, 5.00 m ; **Fewest strips** part donc selon y avec une soudure de 4.00 m.
- **Membrane à commander.** La somme des rectangles englobants des lés (largeur × longueur), **moins** le pourcentage de rétractation : la membrane est coupée plus petite que le plafond et tendue pour s'y adapter. Pour la pièce de 5.00 × 4.00 m : 20.00 m² de lés × (1 − 7 %) = 18.60 m².
- **Profilé mural.** La longueur du pourtour et de chaque colonne ou autre trou, et les barres : cette longueur divisée par la longueur de barre, arrondie au-dessus (18.00 m avec des barres de 2.50 m font 8 barres).
- **Angles.** Les angles rentrants sont les angles où la pièce se retourne vers l'intérieur, comme chaque angle d'un rectangle (4) ; les angles saillants tournent dans l'autre sens, comme l'angle intérieur d'une pièce en L (un rectangle : 4 et 0 ; un L : 5 et 1). Une colonne dans la pièce ajoute 4 angles saillants. Des points dans un mur droit n'en ajoutent aucun.
- **Platines.** Une pour chaque appareil accroché au plafond à l'intérieur du plafond et hors de toute colonne : chaque luminaire créé avec l'outil Électricité (luminaires, spots, éclairages linéaires, de secours et de sortie) et les autres appareils qu'il pose au plafond (détecteurs de mouvement, détecteurs de fumée et de chaleur, boîtes de dérivation). Si vous en sortez un de la pièce, le compte baisse. Les bouches d'air et les appareils importés d'autres logiciels ne sont pas comptés.
- **Hauteur finie.** La **Height** du plafond au-dessus du sol.

Sur le plan de plafond, les soudures sont dessinées en tirets là où serait la trame de panneaux ; modifiez **Strips run** et elles tournent. Les réglages sont conservés dans le fichier comme simples propriétés du plafond. Non couvert : les plafonds sur deux niveaux, les profilés courbes et les membranes imprimées ; les pièces à murs courbes ne sont pas vérifiées.

## Une toiture

1. Sur le niveau dont les murs portent la toiture, cliquez sur {{ui:Roof}}.
2. Saisissez la **Pitch** sous forme de hauteur sur 12 (`6/12`) ou en degrés (`30`), et le **Overhang** (débord).
3. Choisissez les **Ends** : **Hip roof** (toit à croupes, toutes les faces en pente), **Gables on the short sides** ou **Gables on the long sides** (pignons sur les petits ou les grands côtés, pour un bâtiment à quatre côtés), ou **Shed** (appentis).
4. Pointez à l'intérieur du bâtiment : l'égout et le faîtage s'affichent sur le plan. Cliquez.

La toiture repose sur les murs, au niveau au-dessus d'eux, et sa sous-face rejoint la face extérieure des murs. Les pignons sont remplis par un mur de pignon de la même épaisseur que le mur situé dessous. Un bâtiment en L, en T ou en U reçoit un toit à croupes dont les ailes se rejoignent en noues.

## Un plancher en solives

Un plancher n'a pas besoin d'être une dalle pleine. Dans **Propriétés** (ou dans la ligne de l'outil Dalle), réglez **Construction** sur **Framed: joists** : le plancher est alors un platelage sur solives. Son épaisseur est celle du platelage et des solives ensemble, de sorte que chaque coupe, nomenclature et hauteur de pièce qui lit l'épaisseur du plancher reste juste.

- **Hauteur de solive**, **Espacement des solives** (d'axe en axe), **Joists run at** (le sens, en degrés depuis l'axe x ; le sens de départ traverse le côté le plus court), **Sheathing** (platelage) et **Joist width** (largeur de solive).
- Les valeurs de départ (espacement 16 pouces ou 400 mm, largeur de solive 1.5 pouce ou 38 mm, platelage 3/4 de pouce, une hauteur qui donne 10 pouces d'épaisseur au plancher) sont les nôtres, **non tirées d'une norme** : saisissez les vôtres dans chaque case. Rien ici ne vérifie une portée ni une résistance.
- **Joists in 3D** dessine chaque solive comme son propre solide ; sans lui, la zone des solives est un bloc unique sous le platelage, de sorte qu'une coupe ne montre que deux couches.
- Propriétés compte les solives et leur longueur totale, et le fichier porte ces valeurs dans les quantités du plancher (`CadCraft_FloorFrameQuantities` : nombre de solives, longueur de solives, surface de platelage, volume de solives). Une trémie percée dans le plancher coupe les solives qu'elle traverse. Les planchers du générateur Dôme utilisent la même construction.
- **Concrete slab** ramène le plancher à un seul solide plein.

Une trappe d'accès peut être découpée dans un plafond ou un plancher : voir [Trappes d'accès dans les plafonds et les planchers](topic:access-hatches).

## Planchers à poutrelles et entrevous

Un rez-de-chaussée peut être construit de poutrelles préfabriquées avec des entrevous entre elles et une chape coulée par-dessus. Dans **Propriétés**, réglez **Construction** sur **Beam and block**. Le plancher reste une seule dalle : son épaisseur est celle de la chape plus la plus haute entre la poutrelle et l'entrevous, de sorte que chaque coupe, nomenclature et hauteur de pièce qui le lit reste juste.

**Cela compte et dessine. Cela ne vérifie ni la portée, ni la charge, ni la flèche : ce sont les tableaux du fabricant de poutrelles qui le font.** Chaque valeur de départ est la nôtre, **non tirée d'un fabricant ou d'une norme** : poutrelle de 125 de large et 150 de haut, 100 d'appui à chaque extrémité, entrevous de 440 en travers de l'entraxe, 215 le long de la poutrelle et 100 de haut, chape de 50, plus petite bande pour les entrevous coupés 50, longueurs de commande par pas de 50 (en mm ; en pieds et pouces, arrondissez les valeurs en pouces). Saisissez les vôtres par-dessus chacune.

- **Ce qui est posé.** Les poutrelles suivent le sens de **Beams run at** (degrés depuis l'axe x ; le sens de départ traverse le côté le plus court, de sorte que les poutrelles franchissent le sens court). Elles sont posées à des entraxes d'une largeur de poutrelle plus une longueur d'entrevous. **First beam's center from the edge** (la valeur de départ est la moitié d'une largeur de poutrelle) se mesure depuis le bord bas de la boîte du contour, en travers des poutrelles ; à 90 degrés, ce bord est celui qui a le plus grand x. Chaque poutrelle est coupée au contour et là où son axe rencontre une ouverture, de sorte qu'une trémie d'escalier qui traverse trois poutrelles les coupe en deux.
- **Ce qui est compté.** Les poutrelles par longueur à commander : la longueur découpée plus l'appui aux deux extrémités, arrondie au pas. Les entrevous de chaque travée entre deux poutrelles voisines : la longueur de la travée divisée par la largeur de l'entrevous ; les entiers, et un entrevous coupé pour le reste. La bande entre la dernière poutrelle et le bord : une largeur libre égale à la plus petite bande ou plus (et inférieure à un entrevous) compte comme entrevous coupés, tous comptés comme coupés ; une bande plus étroite est remplie de chape sur toute la hauteur. La **chape** est la surface du plancher multipliée par l'épaisseur de chape, plus ces bandes remplies. Le **poids** au mètre carré est une valeur haute : une poutrelle est comptée pour sa largeur pleine fois sa hauteur, un entrevous coupé comme un entrevous entier.
- **5.00 par 4.00 m, valeurs de départ.** Les poutrelles vont dans le sens de 4.00 m : 9 poutrelles, chacune commandée à 4.20 m (4000 + 2 × 100) ; 8 travées de 18 entrevous entiers et 1 coupé, et la bande de 355 mm au bord comptée en 19 coupés : 144 entiers, 27 coupés ; chape 1.000 m³. Mettez le sens à 0 et les poutrelles vont dans le sens de 5.00 m : 7 poutrelles commandées à 5.20 m.
- **Beams in 3D** dessine chaque poutrelle comme son propre solide ; sans lui, la zone poutrelles-entrevous est un bloc unique sous la chape.
- **Catalogue.** **Load a catalog...** lit un fichier CSV : une première ligne avec les noms de colonnes `name`, `beamWidth`, `beamDepth`, `blockLength`, `blockWidth`, `blockDepth` et, si vous le voulez, `maxSpan` (dans n'importe quel ordre, en majuscules ou minuscules, séparés par `,` ou `;`, dimensions en mm, 500 lignes au maximum). Par exemple :

```
name,beamWidth,beamDepth,blockLength,blockWidth,blockDepth,maxSpan
A,100,150,440,215,100,4500
B,125,175,440,215,140,3500
C,150,200,500,215,140,6000
```

  Une ligne qui ne peut pas être lue est omise et son numéro de ligne s'affiche ; les bonnes lignes se chargent. Choisissez une ligne et les réglages changent, et les quantités suivent. Si une ligne a un `maxSpan`, Propriétés indique combien de poutrelles le dépassent ; rien d'autre n'est vérifié. Les lignes sont conservées dans ce navigateur seulement, et non dans le projet : le plancher conserve les réglages que vous avez choisis, et non la liste.
- Propriétés affiche les poutrelles par longueur à commander, les entrevous entiers et coupés, la chape en m³, et le poids. Le fichier porte ces valeurs dans l'ensemble de propriétés et les quantités du plancher (`CadCraft_FloorFrame`, `CadCraft_FloorFrameQuantities`). La nomenclature **Beam-and-block floors** les liste pour chaque plancher, avec un second tableau des poutrelles par longueur sur tout le projet.
- Une version plus ancienne du logiciel ouvre un tel fichier et affiche le plancher comme une simple dalle.
- Non réalisé : poutrelles doublées sous les murs, réarmement des poutrelles autour des grandes ouvertures, entrevous isolants comme couche propre.

## Les modifier

Choisissez un plancher, un plafond ou une toiture (dans la vue 3D, dans l'arborescence du modèle, ou une toiture en cliquant à l'intérieur de son contour au niveau supérieur) et modifiez-le dans **Propriétés** : le genre d'un plancher, son épaisseur et la hauteur de son dessus au-dessus du niveau ; la hauteur, l'épaisseur et le **Pattern** d'un plafond (la trame que dessine le plan de plafond : aucune, 600 × 600, 600 × 1200, 2' × 2', 2' × 4' ou une taille personnalisée, avec son angle, son point de départ et un nombre de panneaux) ; la pente, le débord, les extrémités et l'épaisseur d'une toiture. Chaque modification est une étape d'annulation.

## Donner à un plancher, un plafond ou une toiture un type à couches

Un plancher, un plafond et une toiture peuvent recevoir un **type**, comme un mur : une composition nommée de couches, chacune avec son matériau et son épaisseur réelle.

- **Au moment de la pose.** Les outils Floor, Ceiling, Roof et Draw floor ont une liste **Type** sur leur ligne. **No type** le pose comme auparavant, avec sa propre épaisseur. Un type le pose de l'épaisseur totale de ses couches.
- **Plus tard.** Choisissez le plancher, le plafond ou la toiture, puis **Type** dans Propriétés. L'élément reste le même élément : sa place, sa pièce et ses données sont conservées et rien n'est redessiné. Seuls son type, son épaisseur et son matériau changent. C'est ainsi qu'un élément au stade de l'esquisse devient un élément développé : remplacez son type générique par un vrai type.
- **Modifier le type…** ouvre l'éditeur de type : couches du **haut** vers le bas, l'âme, la fonction de chaque couche, et l'étiquette LOD du type. Enregistrer modifie chaque élément du type en une seule étape, qu'une seule annulation défait. Modifier un type de départ enregistre une copie comme votre propre type.
- Tant qu'un élément a un type, son **Thickness** est celui du type et ne peut pas être saisi. Choisissez un autre type, ou **No type**, pour le changer.

Les types de départ sont un type **générique** pour chacun (une couche du matériau générique, étiquetée LOD 200) et deux types à couches (étiquetés LOD 300) : un plancher bois sur solives et un plancher béton avec chape ; une toiture bois et une toiture-terrasse béton ; un plafond en plaques de plâtre et un faux plafond à dalles. Ce sont des valeurs de départ, non des constructions éprouvées : vérifiez les couches avant de vous y fier.

La nomenclature **Layers: area and volume** liste chaque couche de chaque type utilisé ; voir [Nomenclatures, cotes et PDF](topic:plan-schedules-and-pdf). Les types de plancher, de toiture et de plafond voyagent d'un projet à l'autre dans un paquet de types ou comme élément de la Bibliothèque ; voir [Paquets de types](topic:type-packs).

## Bon à savoir

- Déplacer, ajouter ou supprimer des murs refait les pièces, les planchers, les plafonds et la toiture qui les recouvrent.
- Une toiture s'adapte à n'importe quel contour. Pour donner à chaque mur sa propre pente, son pignon ou son appentis, une sablière surélevée, une bavette et un soffite, ou pour dessiner un seul pan de toiture, voir [Toitures : une pente pour chaque mur, pignons, appentis et pans de toiture](topic:roofs).
- {{key:Delete}} supprime le plancher, le plafond ou la toiture choisi.
