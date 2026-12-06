---
title: Supprimer, couper, copier et coller des éléments de bâtiment
summary: Sélectionnez murs, portes, mobilier ou tout autre élément d'un modèle IFC ; supprimez-les, coupez-les, ou copiez-les et collez-les à l'endroit où vous cliquez, à la même position ou sur un autre niveau.
keywords: supprimer, retirer, effacer, couper, copier, coller, dupliquer, déplacer, tout sélectionner, choisir tout, élément de bâtiment, mur, porte, fenêtre, escalier, ouverture, annuler
from: 110a69eb
---

## Ce que vous allez faire

Modifiez le contenu d'un modèle IFC : retirez les éléments dont vous ne voulez pas, copiez un mur ou un ensemble de mobilier vers un autre endroit, ou déplacez des éléments en les coupant puis en les collant. Chaque modification est une étape que vous pouvez annuler, et l'enregistrement écrit un nouveau fichier : votre original reste tel qu'il était.

## Étapes

1. Ouvrez un modèle IFC. Voir [Ouvrir un modèle IFC et regarder en 3D](topic:open-ifc-model).
2. Choisissez ce que vous voulez modifier : cliquez sur un élément, maintenez {{key:Mod}} ou {{key:Shift}} et cliquez pour en choisir d'autres, ou appuyez sur {{key:Mod+A}} ({{ui:More}}, {{ui:Select all}}) pour choisir tous les éléments affichés.
3. Puis :
   - **Supprimer :** appuyez sur {{key:Delete}}, ou {{ui:More}}, {{ui:Delete}}.
   - **Copier :** appuyez sur {{key:Mod+C}} ou cliquez sur {{ui:Copy}}.
   - **Couper :** appuyez sur {{key:Mod+X}}, ou {{ui:More}}, {{ui:Cut}}. Les éléments disparaissent, et vous pouvez les coller.
4. Pour coller, appuyez sur {{key:Mod+V}} ou cliquez sur {{ui:Paste}}. Une boîte transparente de la taille de ce que vous avez copié suit le pointeur sur le niveau choisi dans la barre de placement. Appuyez sur {{key:R}} pour la tourner de 90°, puis cliquez où elle doit aller. Chaque clic place une copie ; appuyez sur {{key:Esc}} pour arrêter.
5. Ou appuyez sur {{key:Mod+Shift+V}} ({{ui:More}}, {{ui:Paste in place}}) : après une coupe, les éléments reviennent exactement à leur place ; après une copie, la copie se place juste à côté des originaux.
6. Cliquez sur {{ui:Save as IFC}} pour télécharger la maquette modifiée.

## Le clic droit donne les mêmes outils

Faites un clic droit sur un élément dans le plan ou dans la vue 3D : un menu s'ouvre au pointeur, avec {{ui:Move}}, {{ui:Copy}}, {{ui:Rotate}}, {{ui:Mirror}}, {{ui:Align}}, {{ui:Array}}, {{ui:Delete}}, {{ui:Duplicate}} et {{ui:Pin}} ou {{ui:Unpin}}, ainsi que {{ui:Split wall}} lorsque l'élément est un mur. L'élément sous le pointeur est choisi en premier. Chaque entrée lance le même outil que la barre d'outils. Faites un clic droit dans l'espace vide pour {{ui:Paste}}, {{ui:Paste in place}}, {{ui:Select all}} et {{ui:Fit}}. Pendant qu'un outil est actif, le clic droit fonctionne comme avant (dans le plan, il termine le mur en cours de dessin), et un glissement au bouton droit panoramique là où le style de votre souris le prévoit. {{key:Esc}} ferme le menu.

## Ce qui accompagne un élément

- **Parties :** un escalier emporte ses volées, un mur-rideau ses panneaux ; tout ce qui est composé de parties les emporte toutes.
- **Ouvertures :** un mur emporte les ouvertures découpées dedans. Supprimer une porte ou une fenêtre supprime aussi l'ouverture qu'elle remplissait, de sorte que le mur se referme, comme dans un logiciel de modélisation. Supprimer un mur dessiné dans BimCraft supprime aussi ses portes et fenêtres, et rejoint les murs qui restent. Supprimer un mur issu d'un fichier créé ailleurs laisse ses portes et fenêtres à leur place.
- **Données :** une copie a le même type, les mêmes matériaux, les mêmes ensembles de propriétés et les mêmes quantités que l'original, ainsi qu'un nouveau GlobalId. Modifier ensuite une valeur de la copie ne touche pas l'original.
- **Éléments de bibliothèque :** ils gardent leurs données de bibliothèque ; une copie reçoit le prochain numéro libre, et un élément coupé puis recollé garde le sien.

## Ce que vous devez voir

- « Supprimé : … » ou « Collé : … » dans la liste {{ui:Changes}}. {{key:Mod+Z}} annule la dernière modification ; {{key:Mod+Y}} la rétablit.
- Après une suppression, la ligne d'état indique combien de parties et d'ouvertures ont également disparu.
- Les éléments collés sont sélectionnés : vous pouvez donc les coller à nouveau à la même position pour faire une rangée, ou les supprimer.

## Bon à savoir

- Les copies utilisent la même géométrie que l'original (IFC permet aux éléments de la partager), de sorte que le fichier grossit très peu.
- Les éléments de bâtiment se collent dans le modèle où ils ont été copiés, dans le même onglet. Pour utiliser des éléments de bibliothèque placés dans un autre modèle, copiez un élément à la fois : voir [Copier, coller et dupliquer des éléments de bibliothèque](topic:copy-paste).
- Les niveaux, espaces, bâtiments et le site ne peuvent pas être supprimés ni copiés. Sélectionnez plutôt les éléments qu'ils contiennent. Une pièce dessinée dans BimCraft vient des murs qui l'entourent : supprimez un mur pour réunir deux pièces.
- Les murs, portes et fenêtres dessinés avec les outils propres de BimCraft ne peuvent pas encore être copiés, coupés ou dupliqués ; la ligne d'état l'indique. Redessinez-les. La suppression fonctionne.
- Copier place aussi dans votre presse-papiers, sous forme de texte, les noms et propriétés de ce que vous avez copié, à coller dans un tableur ou un courriel.

## Erreurs fréquentes

- **{{ui:Delete}} est grisé.** Rien n'est sélectionné, ou seuls des niveaux ou des espaces le sont. Placez le pointeur dessus pour lire la raison.
- **Le collage indique que les éléments viennent d'un autre modèle.** Vous avez ouvert un autre modèle depuis la copie. Rouvrez le premier modèle et copiez-les là.
- **La copie collée se trouve sur un autre étage.** Le choix {{ui:Storey}} de la barre de placement décide où elle va : choisissez le niveau avant de cliquer.

## Liens

- [Masquer, isoler et rendre transparents des éléments](topic:hide-and-isolate)
- [Clavier et souris](topic:keyboard#edit)
