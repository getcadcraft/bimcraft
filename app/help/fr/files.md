---
title: Fichiers que BimCraft ouvre et enregistre
summary: Chaque format que BimCraft ouvre, ce qu'il conserve, ce qu'il enregistre, où vont les fichiers enregistrés, et ce qui change selon le navigateur et lorsque vous êtes hors ligne.
keywords: formats, ouvrir, enregistrer, exporter, télécharger, ifc, ifcopenshell, validateur, ifc valide, étiquette, type prédéfini, rvt, rfa, rte, rft, dwg, dxf, step, stp, csv, téléverser, confidentialité, taille de fichier
from: da6d9d43
---

BimCraft lit les fichiers sur votre ordinateur, dans l'onglet du navigateur. **Rien n'est téléversé** vers CadCraft ni vers qui que ce soit. Lorsque vous enregistrez, BimCraft remet au navigateur un nouveau fichier à télécharger ; il n'écrase jamais un fichier que vous avez ouvert.

## Ce qu'il ouvre

| Format | Extensions | Ce que vous obtenez |
|---|---|---|
| IFC | `.ifc` | La maquette en 3D, les niveaux, le nombre d'éléments et les propriétés de chaque élément. Les noms, étiquettes et valeurs de propriétés uniques peuvent être modifiés. |
| Fichiers de projet et de famille | `.rvt` `.rfa` `.rte` `.rft` | Une fiche du fichier : version, build, travail partagé, informations du projet, paramètres de famille, fichiers liés et image d'aperçu. Pas de 3D. |
| DWG | `.dwg` | Le dessin en 2D : espace objet, chaque feuille, calques, dessins liés, images et vue d'impression. Espace objet en 3D aussi. Les formats d'AutoCAD 2000 à 2018 sont ceux qui ont été vérifiés. |
| DXF | `.dxf` | Identique au DWG. |
| STEP | `.step` `.stp` | Une pièce, un équipement ou le modèle d'un fournisseur (AP203, AP214, AP242) en 3D : chaque solide devient un élément (un building element proxy) d'un petit modèle IFC sur un niveau, lu en triangles à sa vraie taille, un assemblage avec chaque pièce là où le fichier la place. Ensuite, il fonctionne comme tout IFC : propriétés, coupes, mesure, enregistrement en IFC. Les couleurs et l'arbre d'assemblage ne sont pas lus. |
| Nuages de points | `.las` `.laz` `.e57` `.ply` `.pcd` `.ptx` `.pts` `.xyz` | Le relevé dans la vue 3D, à côté d'un modèle ou seul : voir [Afficher un nuage de points à côté du modèle](topic:point-clouds). |
| Lot de projet | `.ccbundle.zip` | Le modèle avec ses vues, présentations et groupes de propriétés : voir [Ouvrir un lot de projet](topic:open-project-bundle). |
| Un dossier | tous | Un rapport de chaque modèle, dessin et lot de projet qu'il contient. Tout IFC, modèle, dessin ou lot du rapport s'ouvre d'un clic. |

[Ce que BimCraft lit dans chaque format](topic:file-formats) détaille la question.

BimCraft décide ce qu'est un fichier en regardant ses premiers octets autant que son nom ; un fichier de projet à extension inhabituelle s'ouvre donc tout de même comme fiche.

### Non ouverts

- `.ifczip` et `.ifcxml` : BimCraft affiche « .ifczip n'est pas encore pris en charge. Enregistrez ou exportez le modèle en .ifc simple. » Décompressez le `.ifczip` (il contient un `.ifc` simple) ou exportez à nouveau en IFC simple.
- Les dessins DGN sont listés dans le rapport d'un dossier, mais ne s'ouvrent pas.
- Les PDF, images et fichiers bureautiques ne s'ouvrent pas seuls. Les images sont utilisées comme images dans un DWG, et {{ui:Build}} › {{ui:From a drawing…}} transforme les pages d'un PDF ou d'un scan en murs : voir [Murs à partir d'un jeu de plans](topic:walls-from-plans).

## Ce qu'il enregistre

{{ui:Close}} (dans le menu {{ui:File}}, le panneau de gauche et le groupe {{ui:File}} de la barre d'outils) ferme la maquette ou le dessin ouvert et revient au point de départ, en demandant d'abord s'il reste des modifications non enregistrées. Si vous avez masqué la carte de démarrage avec {{ui:Don't show this again}}, la scène vide affiche toujours {{ui:New building}} et {{ui:Open}}, et le menu {{ui:File}} propose les deux.

| Vous cliquez sur | Vous obtenez | Où |
|---|---|---|
| {{ui:Save as IFC}} | Un nouveau fichier IFC avec vos modifications, nommé « *nom d'origine* (edited).ifc » | Le dossier de téléchargements de votre navigateur |
| {{ui:Download CSV}} dans la nomenclature des équipements | Un CSV des articles de la liste, nommé « *nom du dessin* equipment.csv » | Le dossier de téléchargements de votre navigateur |

### Ce que vérifie Enregistrer au format IFC pour les lecteurs stricts

Le fichier que vous enregistrez est conçu pour passer le validateur d'IfcOpenShell et les contrôles de buildingSMART, afin que d'autres logiciels et scripts puissent le lire :

- Les textes courts, comme l'étiquette d'un élément, sont écrits en texte simple, comme le demande le schéma (et non comme un libellé typé).
- Un élément qui a un type laisse son type prédéfini (porte, mur, cuvette, chaudière…) à son type, et les ensembles de propriétés d'un type sont rattachés au type lui-même.
- Une forme qu'aucun élément n'utilise est omise.

Ceci est fait sur le fichier en cours d'écriture ; la maquette sur laquelle vous travaillez n'est pas modifiée. Une maquette sans position cartographique reçoit une remarque dans la ligne d'état : {{ui:Measure}} › {{ui:Map origin…}} ajoute un système de coordonnées projetées et une conversion cartographique (voir [Géoréférencer avec n'importe quelle projection](topic:georeference-any-projection)).

### La version IFC

À côté de {{ui:Save as IFC}}, une liste nommée {{ui:IFC version}} indique en quel IFC le fichier est enregistré. Un fichier que vous avez ouvert est enregistré dans sa propre version : un fichier IFC4 en IFC4, un fichier IFC2x3 en IFC2x3, un fichier IFC 4.3 en IFC 4.3 (il n'est jamais ramené à une version plus ancienne). Pour un fichier IFC4, vous pouvez choisir **IFC 4.3 (ADD2)** : BimCraft écrit le modèle en IFC4, puis le fait passer en 4.3 et vérifie chaque valeur par rapport au schéma 4.3. Si quoi que ce soit ne peut pas être reporté exactement (une valeur que 4.3 n'autorise pas, une classe que 4.3 n'a plus), une liste de remarques s'affiche d'abord, et vous pouvez enregistrer ou annuler ; rien n'est omis sans remarque. Le même choix sert à l'IFC contenu dans le paquet de remise, le paquet de permis et les jeux émis. Votre choix de 4.3 est mémorisé pour le prochain fichier IFC4.

Un fichier IFC2x3 peut être enregistré en IFC2x3, IFC4 ou IFC 4.3 : BimCraft le fait passer d'un schéma à l'autre, une étape à la fois, et vérifie le résultat par rapport au schéma nommé. IFC2x3 stockait les dates en enregistrements séparés, IFC4 les tient en texte ; une frontière d'espace sans élément de bâtiment est omise (IFC4 l'exige), et une classe qu'IFC4 n'a pas d'équivalent pour interrompt l'enregistrement et est nommée dans le message, de sorte que vous n'obtenez jamais un fichier converti à moitié. Les ensembles de propriétés de géoréférencement (ePSet_MapConversion, ePSet_ProjectedCRS) sont conservés tels qu'ils étaient.

Les fichiers IFC 4.3 de CivilCraft s'ouvrent tels quels. Leurs tracés (axes de route et de voie ferrée avec leur abscisse) sont dessinés en lignes dans la vue 3D et listés, avec le point kilométrique de départ, la longueur, la présence ou non d'un profil en long et de dévers, sous {{ui:Quantity totals}} › {{ui:Infrastructure (IFC 4.3)}}. BimCraft conserve chaque ligne de tracé exactement telle qu'elle était à l'enregistrement : le dessin et la modification des tracés se font dans CivilCraft.

D'autres éléments sont enregistrés là où ils sont produits, chacun dans sa propre rubrique : {{ui:USD}} ([Exporter la maquette en USD](topic:usd)), {{ui:Collada}} (.dae et .kmz pour Google Earth : [Exporter la maquette en Collada ou pour Google Earth](topic:collada)), {{ui:FBX}} ([Exporter la maquette en FBX](topic:fbx)), le .glb de {{ui:For rendering}}, les images calculées, les feuilles et plans en PDF, les plans, façades et coupes en DWG ou DXF ([Enregistrer un plan, une façade ou une coupe en DWG ou DXF](topic:save-dwg-dxf)), les nomenclatures et listes en CSV, les problèmes BCF, le tableur COBie, les fichiers de famille, et les relevés enregistrés en LAS ou E57. BimCraft n'enregistre pas les fichiers de projet, et il ne modifie jamais les fichiers que vous avez ouverts.

:::chromium
Chrome et Edge enregistrent les téléchargements dans le dossier défini dans leurs paramètres, en général Téléchargements. Pour être invité à choisir l'emplacement à chaque fois, activez « Demander où enregistrer chaque fichier avant de le télécharger » dans les paramètres de téléchargement du navigateur.
:::

:::firefox
Firefox enregistre dans le dossier Téléchargements, sauf si vous l'avez réglé sur « Toujours demander où enregistrer les fichiers » dans ses paramètres.
:::

:::safari
Safari enregistre dans Téléchargements, sauf si vous choisissez un autre dossier sous **Safari > Réglages > Général > Emplacement des téléchargements de fichiers**.
:::

## Enregistrer une deuxième fois

Chaque enregistrement télécharge la maquette entière avec **toutes les modifications depuis son ouverture**, et non seulement celles faites après le dernier enregistrement. La liste {{ui:Changes}} repart vide après chaque enregistrement ; vous ne pouvez donc pas annuler au-delà d'un enregistrement. Pour repartir de l'original, rouvrez le fichier original.

## Fichiers volumineux et mémoire

- Les fichiers **IFC** sont lus entièrement dans la mémoire de l'onglet, et la géométrie 3D en prend davantage. Une maquette de plusieurs centaines de mégaoctets peut être trop pour un ordinateur portable. Au-delà de 1.5 million de triangles, les arêtes sont désactivées pour économiser la mémoire (« Les arêtes sont désactivées pour les très grands modèles »).
- Les **fichiers de projet** ne sont pas lus en entier. BimCraft ne lit que les petites parties dont il a besoin, environ 40 Ko à 100 Ko quelle que soit la taille du fichier : une maquette centrale de 500 Mo sur un lecteur réseau s'ouvre donc en un instant.
- Les fichiers **DWG et DXF** sont lus entièrement. Un dessin très volumineux affiche « Ce dessin est très volumineux ; seule une partie est affichée. »
- Les **dossiers** jusqu'à 20 000 fichiers s'ouvrent. Seuls les quelques kilo-octets nécessaires à la fiche de chaque modèle sont lus.

Voir [Navigateurs, appareils et mémoire](topic:platforms) pour en savoir plus.

## En ligne et hors ligne

Ouvrir des fichiers n'exige jamais Internet. Un seul lecteur se charge depuis le site la première fois que vous en avez besoin : le moteur IFC, à la première ouverture d'un modèle IFC (« Démarrage du moteur IFC… »). Les lecteurs DWG et DXF font partie de l'application.

:::offline
Vous êtes hors ligne. Si le bouton de la barre de l'application indique {{ui:Offline ready}}, chaque format s'ouvre comme d'habitude. Sinon, un modèle IFC ne peut s'ouvrir que s'il a déjà été ouvert dans cet onglet : reconnectez-vous d'abord. Voir [En ligne et hors ligne](topic:online-offline).
:::

Pour utiliser BimCraft sans connexion, cliquez sur {{ui:Save for offline}} dans la barre de l'application pendant que vous êtes en ligne, et attendez {{ui:Offline ready}}. La copie enregistrée fait environ 33 Mo ; elle comprend le moteur IFC, de sorte que les modèles IFC s'ouvrent aussi hors ligne. [Travailler hors ligne](common:offline) explique les copies enregistrées en général.

## Enregistrement dans le cloud

L'enregistrement dans le cloud n'est pas encore disponible. Enregistrez vos copies modifiées sur votre propre ordinateur ou sur le serveur de fichiers de votre bureau, comme n'importe quel autre fichier. Voir [Vos fichiers](common:your-files).
