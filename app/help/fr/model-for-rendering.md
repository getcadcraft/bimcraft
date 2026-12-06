---
title: Envoyer la maquette vers un logiciel de rendu
summary: Enregistrez ce que montre la vue 3D sous forme de modèle glTF (.glb), avec ses matériaux, ses textures et ses lampes, pour les logiciels de rendu et de visualisation qui lisent le glTF.
keywords: glb, gltf, format de transmission glTF, export, rendu, rendre, visualisation, temps réel, archviz, matériaux, textures, lampes, lumières, ressource, ressource personnalisée
from: a67c89b7
---

{{ui:For rendering}} dans la barre d'outils enregistre ce que montre la vue 3D dans un seul fichier **.glb** (glTF 2.0, le format ouvert du Khronos Group). Les logiciels de rendu qui lisent le glTF l'ouvrent avec les matériaux et les lampes de la maquette ; Twinmotion liste le glTF et le GLB parmi les fichiers de géométrie qu'il importe et conserve leurs lumières (documentation d'Epic, « Importing geometry in Twinmotion ») : utilisez {{ui:For rendering}} puis importez le .glb là-bas. Rien n'est téléversé : le fichier est produit sur cet ordinateur.

## L'enregistrer

1. Ouvrez le modèle IFC et réglez la vue 3D : masquez les niveaux, les éléments ou les modèles liés que vous ne voulez pas, et [peignez les matériaux](topic:paint-materials) que vous voulez voir.
2. Cliquez sur {{ui:For rendering}} (ou tapez `GLB`).
3. Le fichier se télécharge sous le nom « <nom du modèle>.glb ». La barre d'état indique combien de triangles, de matériaux et de lampes il contient.

## Ce que contient le fichier

- **La géométrie** de chaque élément que montre la vue 3D, en mètres, avec Y vers le haut (les axes propres au glTF). Un objet par niveau et par matériau, nommé « Level 1 — Brick, red », afin que vous puissiez choisir un matériau dans le logiciel de rendu et le remplacer par le sien.
- **Matériaux :** chaque couleur avec l'aspect que vous lui avez donné dans [Rendu](topic:render) (mat, satiné, brillant, métal, verre…), et chaque matériau de bibliothèque peint avec sa couleur, sa rugosité et sa **texture** (son image est dans le fichier, à sa taille réelle : une brique a la taille d'une brique). Le verre est transparent.
- **Lampes :** chaque luminaire allumé dans Rendu › Lampes, sous forme de source ponctuelle ou de projecteur, avec sa luminosité (les lumens convertis en candelas), sa couleur et son angle de faisceau.
- **Emplacement du site :** la latitude et la longitude du site sont écrites dans le fichier, à titre de référence. Les logiciels de rendu ont leur propre soleil : saisissez-y le lieu.

## Ce qu'il omet

- La coupe de section (les éléments entiers sont inclus) et les éléments affichés transparents (ils sont omis).
- Les objets élément par élément (un objet par niveau et par matériau à la place), les propriétés IFC, les cartes de relief, les vues enregistrées et les parcours enregistrés.
- Les arêtes et le fond.

## Enscape et autres moteurs de rendu en module d'extension

Enscape fonctionne à l'intérieur d'un autre logiciel de conception et n'a pas de fichier à ouvrir pour un projet entier. Deux façons :

- Ouvrez l'**IFC** du modèle (Fichier › Enregistrer) dans le logiciel où fonctionne Enscape ; la plupart lisent l'IFC. Les couleurs suivent ; les matériaux de bibliothèque arrivent avec leurs couleurs.
- Apportez une **petite partie** (un meuble, un appareil) comme ressource personnalisée : isolez-la d'abord, puis cliquez sur {{ui:For Enscape (.gltf)}}. La bibliothèque de ressources personnalisées d'Enscape liste les fichiers .gltf, .obj et .fbx, non .glb ; ce bouton enregistre donc la même scène en un seul fichier **.gltf** autonome (les données binaires et les images sont dans le fichier ; rien d'autre n'est à copier avec lui). Enscape conseille de petites ressources (moins de 20 000 triangles environ).

:::note
Dans CadCraft Studio, le même fichier glTF (et un fichier USD) peut aussi être enregistré depuis {{ui:Render}} › Engine › **glTF file** / **USD file**, ou ouvert directement dans un logiciel de cet ordinateur : voir [Ouvrir la scène dans un autre logiciel](topic:render-open-in). Une extension ou un lien en direct pour Enscape ou Twinmotion n'est pas réalisé. BimCraft écrit aussi le FBX ({{ui:FBX}} sur la barre d'outils : voir [Exporter la maquette en FBX](topic:fbx)) ; les fichiers Datasmith ne sont pas écrits.
:::
