---
title: Familles et leurs dimensions
summary: Les portes, fenêtres et meubles existent en familles. Chaque dimension d'une famille est un type dans le fichier IFC ; la liste des types reste donc courte dans BimCraft, tandis que les autres logiciels lisent des types simples.
keywords: famille, familles, type, types, dimension, dimensions, type de porte, type de fenêtre, mobilier, table, étagère, meuble bas, nouvelle dimension, dupliquer, placer une famille, fichier de famille, ccfamily, bibliothèque IFC, bibliothèque du projet, groupe, visibilité, IfcDoorType, IfcWindowType, IfcGroup
from: 15adb031
---

## Ce qu'est une famille

Une famille est un même objet décliné en plusieurs dimensions : une porte à un vantail qui existe en 32, 36 et 42 pouces de large, ou une table qui existe en version longue et courte. Dans BimCraft, vous voyez la famille une seule fois, avec ses dimensions dessous, au lieu d'une longue liste de types.

IFC ne connaît pas les familles. Dans le fichier, chaque dimension est un type ordinaire (un type de porte, un type de fenêtre, un type de mobilier…), et la famille est un groupe qui liste ses dimensions. Les autres logiciels BIM lisent les types et le groupe tels quels ; BimCraft reconstitue la famille à partir d'eux.

## Où les trouver

- Le groupe **Familles** du navigateur de projet liste les familles de ce modèle, avec le nombre de dimensions de chacune et le nombre d'éléments placés. En dessous, les **Familles de départ** : les portes et fenêtres des outils Porte et Fenêtre, ainsi qu'une table, un élément d'étagère et un meuble bas.
- {{ui:Build}} › {{ui:Families…}} affiche la même liste dans une fenêtre.
- Cliquez sur une famille pour l'ouvrir : ses dimensions, les valeurs de chacune, et le nombre d'éléments qui utilisent chacune.

## Portes et fenêtres

Les outils Porte et Fenêtre listent les familles de leur genre, puis une **liste de tailles** à côté. Choisissez une taille, ou saisissez **L** et **H** : une largeur et une hauteur qu'aucune taille ne possède encore deviennent une nouvelle taille de la famille lorsque vous placez la porte. Les portes de même taille partagent un seul type.

Dans {{ui:Properties}}, une porte ou fenêtre choisie affiche sa **Famille** et sa **Taille**. Choisissez une autre taille dans la liste, ou saisissez une nouvelle largeur ou hauteur. {{ui:Open the family}} ouvre la famille à laquelle elle appartient.

Le cadre de chaque porte ou fenêtre suit l'épaisseur de son propre mur, comme auparavant. Le type de la dimension conserve aussi la porte dessinée dans un mur de 140 mm, pour les logiciels qui lisent les types.

## Nouvelle taille à partir de cette famille

1. Ouvrez la famille.
2. Sous **Nouvelle taille à partir de cette famille**, saisissez ses valeurs (Largeur, Hauteur et les autres paramètres de la famille) et, si vous le voulez, un nom. Sans nom, elle est nommée d'après ses valeurs.
3. Cliquez sur {{ui:Make the size}}.

Deux tailles ne peuvent pas avoir les mêmes valeurs. **Renommer** change le nom d'une taille ; **Retirer** supprime une taille que personne n'utilise ; **Sélectionner** choisit les éléments de cette taille.

## Placer du mobilier

1. {{ui:Build}} › {{ui:Place family}}, ou {{ui:Place}} dans la fenêtre d'une famille.
2. Dans la barre, choisissez la famille et sa taille.
3. Cliquez sur le plan pour le placer sur le niveau. Appuyez sur {{key:R}} pour le tourner de 90° avant de cliquer. {{key:Esc}} arrête.

Les **Propriétés** d'un élément posé indiquent sa taille, son emplacement et son angle de rotation ; {{key:Delete}} le supprime. Chaque élément d'une même taille partage la forme de cette taille : modifier la famille les modifie tous.

## Genres

Lorsque vous créez une famille ({{ui:New family}}), vous choisissez son genre : portes, fenêtres, mobilier, meubles de rangement, appareils électroménagers, appareils sanitaires, luminaires, équipements et appareillages électriques, équipements mécaniques, poteaux structurels, ossature et fondations, équipements spécialisés, signalétique, site, plantations, aménagements, ou **Modèle générique**. Chaque genre porte la classe IFC et le type prédéfini sous lesquels la famille est écrite (une famille de luminaire devient un IfcLightFixture, un poteau structurel un IfcColumn), la manière dont elle est accueillie par défaut, et si elle apparaît dans le plan.

- Le groupe **Familles** du navigateur de projet et la fenêtre des familles listent les familles par genre ; la liste **Afficher le genre** de la fenêtre la restreint à un seul.
- {{ui:Save family schedule}} dans la fenêtre des familles enregistre un tableau des familles placées, comptées par genre, famille et taille.
- Une famille créée avant les genres apparaît comme **Modèle générique** (ou comme le genre que représente son type, tel que Portes), et conserve la classe IFC qu'elle avait.
- Un genre écrit dans sa propre classe IFC exige un fichier qui possède cette classe : dans un fichier IFC2X3, les classes qui manquent à ce format (prises, signalétique, éléments géographiques) sont écrites comme éléments de bâtiment génériques (building element proxies).
- La liste des genres est un fichier de données (`family-categories.json` dans l'application) ; on ajoute un genre en ajoutant une ligne à ce fichier.

## Accueillir une famille sur une surface

Pendant que vous placez une famille, elle suit la face sous le pointeur. La barre indique comment elle est accueillie et ce qui se trouve sous le pointeur ; le bouton de mode (ou {{key:H}}) fait défiler quatre modes :

| Mode | Ce qu'il fait |
|---|---|
| Face sous le pointeur | Le dessus d'une dalle (dessinée ou faite sur les murs), un pan de toiture ou un plan de référence sous le pointeur, ou, pour les luminaires et les bouches d'air, le plafond (un plafond dessiné, sinon la sous-face de la dalle au-dessus, sinon la hauteur du niveau) |
| Niveau | Le niveau lui-même (ou le plan de travail, lorsqu'il s'agit d'un plan de référence horizontal) |
| Face verticale | La face de mur (ou le plan de référence vertical) le plus proche du pointeur, le dos contre le mur et face vers l'extérieur, à la hauteur de pose du genre |
| Libre | Aucun accueil : là où se trouve le pointeur, à la hauteur du sol |

Chaque genre démarre dans son propre mode (le mobilier sur le niveau, les luminaires au plafond, les prises sur une face de mur). Une famille accueillie sur une dalle, un pan de toiture, un mur ou un plan de référence reste attachée : lorsque cet accueil bouge, la famille bouge avec lui. Si l'accueil est supprimé, la famille reste là où elle se trouvait. Un pan de toiture fixe la hauteur à laquelle se tient la famille ; la famille reste verticale.

Pour déplacer une famille placée sur un autre accueil, choisissez-la et sélectionnez {{ui:Pick new host}} dans {{ui:Properties}}, appuyez sur {{key:H}} pour choisir le mode, puis cliquez sur la surface. {{key:Esc}} arrête. Chaque modification est une seule étape d'annulation.

## Dimensions à partir d'un tableau

{{ui:Sizes from a table…}} dans la fenêtre d'une famille lit un fichier CSV (virgule, point-virgule ou tabulation). La première ligne nomme les colonnes : le nom ou l'étiquette d'un paramètre, et, facultativement, `Name`. Les longueurs sont en millimètres, sauf si vous écrivez une unité (`1.2 m`, `36 in`). Les colonnes Oui / Non acceptent yes, no, true, false, 1 ou 0 ; un paramètre sans colonne garde sa valeur par défaut. Chaque ligne devient une dimension, en une seule étape que vous pouvez annuler ; une dimension déjà présente est ignorée. Une seule ligne illisible, ou que la famille ne peut pas dessiner, refuse tout le tableau et indique son numéro de ligne. 200 lignes et 1 Mo au maximum. {{ui:Save the sizes as a table}} réécrit le tableau dans l'autre sens.

## Réglages par élément

Un paramètre marqué **Par élément** dans l'éditeur (un Oui / Non qui ajoute une imposte, une étiquette, un matériau) ne fait pas partie d'une dimension : deux portes de même taille peuvent différer. Choisissez l'élément, et **Propriétés** affiche ces paramètres ; modifiez-en un et cet élément est redessiné avec sa propre forme (le mobilier et les appareils reçoivent une forme qui leur est propre, les portes et fenêtres sont refaites dans leurs murs). Remettez-les tous à leurs valeurs par défaut, et il reprend la forme de sa dimension.

## Niveau de détail

{{ui:Build}} › {{ui:Families…}} › **Niveau de détail** règle, pour chaque famille du modèle, ce qui est enregistré dans les solides et dessiné dans les symboles du plan : **Fin** garde tout, **Moyen** et **Grossier** omettent les parties que l'éditeur marque comme plus fines (fichiers plus légers, vues plus rapides). **Automatique** enregistre tout et laisse la vue d'une feuille choisir selon son échelle : 1:50 et plus, fin ; 1:100, moyen ; 1:200 et moins, grossier. Une seule étape que vous pouvez annuler.

## Dupliquer une famille

Vous n'avez pas à partir de rien. {{ui:Duplicate}} copie une famille avec ses paramètres, ses solides et ses dimensions sous un nouveau nom. Modifiez la copie dans l'éditeur ; l'original reste tel qu'il était.

## Fichiers de famille

- {{ui:Save the family file}} enregistre un `.ccfamily.json` : les paramètres, les solides et les dimensions de la famille. Ouvrez-le dans un autre modèle avec {{ui:Open a family file…}} dans le groupe Familles.
- {{ui:Save as IFC}} enregistre la famille comme un petit fichier IFC : les types de ses dimensions et son groupe, déclarés par une bibliothèque de projet IFC. Les autres logiciels l'ouvrent comme un ensemble de types ; BimCraft le rouvre comme famille.

Un fichier de famille ouvert ici est lu comme des données et vérifié avant que quoi que ce soit ne soit écrit. Une famille dont la clé existe déjà dans le modèle arrive comme famille distincte. Une famille qui en contient d'autres (voir Familles imbriquées, dans l'aide de l'éditeur) les amène avec elle : le fichier les liste, et le modèle conserve celles qu'il possède déjà.

## Familles de la Bibliothèque

Ouvrez {{ui:Families…}} et choisissez {{ui:From the Library…}} pour voir les familles partagées dans la Bibliothèque. {{ui:Add to this project}} lit l'une d'elles comme un fichier de famille : BimCraft vérifie chaque champ avant de créer quoi que ce soit, la famille arrive comme famille à part entière, et elle s'ouvre dans l'éditeur. L'ajout est une seule étape d'annulation. Pour partager la vôtre, utilisez {{ui:Save all as a library}} et envoyez le fichier à la Bibliothèque (son personnel publie un fichier de famille par une commande, et chaque famille est un élément distinct avec ses dimensions). Si la Bibliothèque est injoignable, la liste l'indique et rien ne change.

## Types d'autres logiciels

Les types créés par d'autres logiciels apparaissent aussi dans le groupe Familles, regroupés selon une supposition : par la partie du nom de leurs éléments située avant le premier deux-points, à défaut par des noms de types qui ne diffèrent que par leurs numéros. La fenêtre des familles indique la supposition utilisée. Ils sont listés, et vous pouvez sélectionner leurs éléments, mais ils ne sont pas modifiés ici : ils n'ont pas de recette de famille.

:::note
Les portes et fenêtres de départ sont dessinées exactement comme avant les familles. Les fichiers créés avant les familles s'ouvrent sans changement : leurs portes et fenêtres apparaissent sous leur famille avec les dimensions utilisées, et passent sur une dimension qui leur est propre la première fois que vous les modifiez.
:::

Voir aussi [Modifier une famille](topic:family-editor) et [Portes et fenêtres](topic:doors-and-windows).
