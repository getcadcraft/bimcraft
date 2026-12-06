---
title: Ce que BimCraft lit dans chaque format
summary: Ce que BimCraft lit exactement dans les fichiers IFC, de projet et de famille, DWG et DXF, et ce qu'il laisse de côté.
keywords: formats, ifc, ifc2x3, ifc4, rvt, rfa, rte, rft, dwg, dxf, dgn, ifczip, versions, compatibilité, ce qui est lu
from: 2df1a0b8
---

## IFC

| Lu | Détails |
|---|---|
| Géométrie | Chaque élément ayant une forme, coloré comme l'indique le fichier. Les pièces et espaces sont dessinés transparents et masqués au départ |
| Niveaux | Les niveaux du bâtiment dans l'ordre des altitudes, et les éléments posés sur chacun. Les éléments sur aucun niveau sont regroupés sous « Hors niveau » |
| Nombres d'éléments | Combien d'éléments de chaque genre (murs, portes, dalles…), affichés dans {{ui:Elements}} |
| Informations du projet | Nom du projet, nom long et phase ; schéma ; le logiciel d'export, l'auteur et la date d'export, tirés de l'en-tête du fichier |
| Données des éléments | Nom, type, type d'objet, étiquette, description, GlobalId ; chaque ensemble de propriétés et ensemble de quantités de l'élément et de son type |

Modifiables : nom, type d'objet, étiquette, description et valeurs de propriétés uniques. Enregistrés comme nouveau fichier IFC. Les schémas IFC2X3, IFC4 et IFC4X3 s'ouvrent, lus par le moteur IFC propre à BimCraft ; ce qu'il ne sait pas encore dessiner est listé sous **Pas encore dessiné** dans le panneau {{ui:File}}. La maquette est ramenée à l'origine à l'ouverture, de sorte qu'un modèle placé loin de celle-ci apparaît tout de même au centre de l'écran. `.ifczip` et `.ifcxml` ne s'ouvrent pas.

## Fichiers de projet et de famille

`.rvt` projets, `.rte` gabarits de projet, `.rfa` familles et `.rft` gabarits de famille.

| Lu | Détails |
|---|---|
| Informations sur le fichier | Version et build, travail partagé, chemin du modèle central, chemin de la dernière sauvegarde, nom de l'utilisateur, langue, GUID du document |
| Informations sur le projet | Les champs propres au projet (nom, numéro, client, adresse, statut…), sans les valeurs par défaut d'un nouveau projet |
| Informations sur la famille | Nom de la famille, genre, version, dernière mise à jour, et ses paramètres par groupe |
| Liens | La liste des modèles liés, des liens CAO, des images et des tableaux de légendes que le fichier désigne |
| Image d'aperçu | La vignette enregistrée dans le fichier |

Non lus : le modèle 3D, les éléments, les vues, les feuilles et les nomenclatures. Ils sont stockés dans un format non documenté. BimCraft ne lit que quelques dizaines de kilo-octets de chaque fichier, de sorte que la taille du fichier compte à peine.

## Fichiers de projet .pln, .pla, .tpl et .bpn

Pas encore lus : BimCraft le signale lorsque vous en ouvrez un. Exportez l'IFC pour la maquette et le DWG pour les dessins ; voir [Ouvrir les fichiers de projet .pln et .pla](topic:pln-project-files).

## DWG et DXF

| Lu | Détails |
|---|---|
| Espaces | L'espace objet et chaque feuille (présentation), dans l'ordre des onglets |
| Fenêtres de présentation | Les fenêtres de chaque feuille, avec leur échelle, leur rotation et leurs calques gelés |
| Calques | Nom, couleur, activé ou désactivé, gelé, indicateur de tracé et épaisseur de ligne |
| Objets | Lignes, polylignes, arcs, cercles, ellipses, splines, hachures et solides, textes et textes multilignes, blocs et attributs, cotes, repères et repères multiples, tableaux, points, images |
| Références externes | Dessinées à l'endroit où elles sont insérées, lorsque leurs fichiers sont trouvés |
| Images | Dessinées à partir des fichiers image lorsqu'ils sont trouvés (PNG, JPEG, GIF, BMP, WebP ; pas TIFF) |
| Repères d'équipements | Repères d'articles de restauration (attributs `KCL-ITEM`), pour la nomenclature des équipements |

Tout le reste est compté sous **Pas encore dessiné**, sans jamais être deviné. Les formats DWG d'AutoCAD 2000 à 2018 sont ceux qui ont été vérifiés (les fichiers R13 et R14 sont acceptés, mais aucun ne figurait dans le jeu de test ; les DWG plus anciens ne s'ouvrent pas) ; le panneau {{ui:Drawing}} affiche le code de format (comme AC1032). Les fichiers DXF de toutes les versions s'ouvrent, R12 compris. Les deux sont lus par les lecteurs propres à BimCraft, dans cet onglet. Un dessin ouvert n'est jamais réenregistré ; les plans, façades et coupes de BimCraft peuvent être enregistrés comme nouveaux fichiers DWG ou DXF : voir [Enregistrer un plan, une façade ou une coupe en DWG ou DXF](topic:save-dwg-dxf).

## Dans un dossier

| Genre | Extensions | Dans le rapport |
|---|---|---|
| Modèles | `.rvt` `.rfa` `.rte` `.rft` | Regroupés avec leurs sauvegardes numérotées, contrôlés, fiche lue, liens vérifiés |
| IFC | `.ifc` | Listés ; s'ouvrent en 3D |
| CAO | `.dwg` `.dxf` `.dgn` | Listés avec les modèles qui les lient ; DWG et DXF s'ouvrent en 2D, DGN ne s'ouvre pas |
| Restes | `.dwl` `.dwl2` `.bak` `.err` `.log` `.tmp` `.sv$` `.ac$` `.lck` `.slog` | Listés sous **Mis de côté** |
| Dossiers de maintenance | `*_backup`, `*_log`, `Revit_temp`, dossiers cachés | Listés sous **Mis de côté**, non lus |

Voir [Rapport de dossier : rôles, statuts et liens](topic:folder-roles).
