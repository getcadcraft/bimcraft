---
title: Conseils de dessin : les dimensions inhabituelles sont réalisées, avec un avertissement
summary: BimCraft réalise ce que vous demandez. Une dimension hors de l'usuel devient un avertissement dans Problèmes ; cela ne vous empêche jamais de dessiner ni d'enregistrer.
keywords: conseil, avertissement, problèmes, refusé, ne dessinera pas, trop petit, trop étroit, minimum, limite, largeur d'escalier, contremarche, marche, poteau, rampe, taille de porte, ligne de trame, hauteur de niveau, lucarne, escalier en colimaçon, pente de plateforme, mur court, sans blocage
from: 2755dfe2
---

## Ce que vous allez faire

Dessinez une dimension qui n'est pas l'usuelle, et voyez où BimCraft vous le signale.

## Étapes

1. Dessinez ou modifiez l'élément comme vous le voulez : par exemple un escalier de 400 mm de large.
2. BimCraft le réalise comme demandé.
3. Ouvrez {{ui:Problems}} dans la barre supérieure. Sous **Conseils de dessin**, un avertissement nomme l'élément, la dimension donnée et la plage usuelle.
4. Cliquez sur l'avertissement pour sélectionner l'élément. Modifiez la dimension si c'était une erreur, ou laissez-la : un avertissement peut être accepté, avec ou sans motif.

## Qu'est-ce qu'un conseil

Ces cas étaient refusés autrefois. Ils sont désormais réalisés, chacun avec un avertissement :

- **Escaliers** : plus étroits que 500 mm ou plus larges que 5 m ; contremarches hors de 100 à 300 mm ; marches hors de 150 à 600 mm.
- **Escaliers en colimaçon** : un poteau hors de 40 à 400 mm ; marches de moins de 100 mm de profondeur sur la ligne de marche.
- **Poteaux** : moins de 50 mm de côté ou moins de 300 mm de haut.
- **Rampes** : moins de 300 mm de large. Une rampe courbe avertit aussi lorsque son axe, ou son bord intérieur (le plus raide), est plus pentu que 1:12.
- **Portes et fenêtres** : moins de 100 mm de large ou de haut.
- **Lignes de trame** : moins de 100 mm de long.
- **Murs** : un mur réduit à moins de 50 mm de long, par exemple par un ajustement.
- **Niveaux** : moins de 1 m ou plus de 100 m de haut (nouveau bâtiment, niveaux décalés, hauteur d'un niveau).
- **Lucarnes** : largeur hors de 600 mm à 12 m, mur de façade hors de 300 mm à 4 m, débord de plus de 1 m, murs hors de 50 à 400 mm.
- **Plateformes de bâtiment** : pentes latérales hors de 1:1 à 10:1.

## Ce qui reste refusé

Seulement ce qui ne peut ni être construit ni trouvé, chacun avec un message qui en donne la raison :

- Une dimension inférieure à 10 mm (un mur de moins de 1 mm) : il n'y a rien à construire.
- Une lucarne dont la largeur ne dépasse pas deux fois l'épaisseur de son mur : ses deux murs latéraux se rejoindraient.
- Une plateforme de bâtiment dont les pentes latérales sont plus raides que 0.1:1 (c'est un mur de soutènement) ou plus plates que 100:1 (le terrassement se poursuivrait sans fin).
- Quelque chose qui ne rentre pas là où vous l'avez placé, un contour qui se coupe lui-même, ou un élément qui n'est plus dans la maquette.

## Bon à savoir

- Le conseil est calculé à partir de la maquette : il réapparaît lorsque vous rouvrez le fichier plus tard, et disparaît lorsque la dimension est corrigée.
- Les contrôles du modèle, les règles de réglementation et les contrôles IDS ne font aussi que lister ce qu'ils trouvent. Rien dans {{ui:Problems}} ne vous empêche de dessiner ou d'enregistrer.
- Les plages usuelles relèvent des pratiques courantes, et non d'un code de construction. Pour un code, ajoutez le module Réglementation du bâtiment et choisissez votre lieu.

## Suite

- [Vérifier une maquette pour les problèmes courants](topic:model-checks)
- [Escaliers et garde-corps](topic:stairs-and-railings)
