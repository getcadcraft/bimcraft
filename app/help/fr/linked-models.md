---
title: Lier d'autres modèles pour la coordination
summary: Affichez un autre modèle IFC à côté du vôtre par référence (jamais fusionné), placez-le par coordonnées partagées, coordonnées cartographiques ou deux points, accrochez-vous à lui pendant le dessin, et rechargez-le lorsque son fichier change.
keywords: lien, modèle lié, référence, xref, coordination, fédération, structure, MEP, bureau d'études, coordonnées partagées, relevé, coordonnées cartographiques, recharger, décharger, référence de document, IfcDocumentReference
from: b66c30c6
---

## Ce que vous allez faire

Dessinez en vous référant au modèle d'un bureau d'études (la structure, les réseaux, le bâtiment existant) sans rien copier dans votre propre fichier.

Un **modèle lié** est affiché dans la vue 3D et coupé dans vos plans, mais il n'est jamais modifié et jamais enregistré dans votre modèle. Votre modèle ne conserve que le lien : le nom du fichier et l'endroit où il se place.

## Lier un modèle

1. Dans la section {{ui:Linked models}} du panneau de gauche, cliquez sur {{ui:Link a model…}} et choisissez le fichier IFC. Il s'affiche aussitôt, et sa ligne indique **Shown** (affiché).
2. Choisissez son emplacement dans {{ui:Placement}} :
   - **Shared coordinates** (coordonnées partagées, par défaut) : ses coordonnées sont les vôtres, comme si les deux modèles avaient été implantés à partir de la même origine.
   - **Map coordinates** (coordonnées cartographiques) : les coordonnées cartographiques des deux fichiers les alignent (les deux doivent avoir une conversion cartographique ; BimCraft le signale lorsque l'un n'en a pas).
   - **By two points…** (par deux points) : cliquez un point sur le modèle lié, puis l'endroit où il va dans le vôtre ; puis une seconde paire. Le lien est déplacé et tourné (autour de la verticale) pour s'ajuster.
3. Chaque lien et chaque changement d'emplacement est une étape : {{key:Mod+Z}} l'annule.

## Travailler avec lui

- Les plans montrent le modèle lié coupé à la hauteur de coupe du niveau, en traits fins, et l'outil {{ui:Wall}} ainsi que les autres outils de dessin s'accrochent à ses angles et à ses arêtes.
- Choisissez ses éléments dans la vue 3D pour lire leurs propriétés ; un modèle lié n'est jamais celui que vous modifiez, son bouton radio dans {{ui:Models}} est donc désactivé.
- **Le fichier a changé ?** Lorsque le navigateur peut surveiller le fichier (un fichier ouvert par son sélecteur de fichiers, ou dans Studio), BimCraft recharge le lien tout seul quelques secondes après un nouvel enregistrement du fichier, et l'indique. Sinon, cliquez sur {{ui:Reload}}.
- {{ui:Unload}} masque le lien et libère la mémoire ; le lien reste dans votre modèle. {{ui:Load…}} le réaffiche (vous choisissez le fichier : un navigateur ne peut pas ouvrir seul un fichier par son nom).
- La croix × retire le lien de votre modèle.

## Ce que vous devez voir

- Dans votre fichier IFC : une IfcDocumentReference pour chaque lien (le nom du fichier), rattachée au projet, et l'endroit où il se place dans l'ensemble de propriétés du projet CadCraft_Links. Lorsque vous rouvrez votre modèle, ses liens sont listés comme **Not loaded** (non chargés) jusqu'à ce que vous les chargiez.

:::note
Les détections de conflits, la comparaison et la recherche peuvent utiliser un lien chargé comme tout autre modèle ouvert : voir [Afficher plusieurs modèles IFC ensemble](topic:several-models).
:::

:::tip
Un modèle des réseaux peut placer ses prises, interrupteurs et tableaux sur les murs d'un lien chargé, et lancer la vérification d'éclairage et la charge par pièce sur les pièces du lien : voir [Utiliser les pièces et les murs d'un modèle lié](topic:linked-models-for-services).
:::
