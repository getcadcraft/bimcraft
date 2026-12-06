---
title: Colorer des éléments selon une propriété
summary: Colorez chaque élément selon la valeur d'une propriété, comme sa classe, son type, son niveau, son matériau, son degré coupe-feu ou son coût, lisez la légende, cliquez sur une valeur pour n'afficher que ces éléments, et enregistrez les couleurs sous forme de schéma à utiliser sur d'autres modèles.
keywords: maquette blanche, pastel, aspect prêt, couleur, colorer selon, légende, vue intelligente, apparence, propriété, type, matériau, degré coupe-feu, filtre, isoler, thème, valeurs, schéma, schéma de couleurs, enregistrer les couleurs, réutiliser, équipe, json, échantillon
from: ac361a23
---

## Ce que vous allez faire

Voyez d'un coup d'œil comment une propriété se répartit dans la maquette : quels murs sont extérieurs, quels matériaux sont utilisés où, quels éléments n'ont pas de degré coupe-feu. Chaque élément prend la couleur de sa valeur, et la légende indique ce que signifie chaque couleur et combien d'éléments l'ont.

## Étapes

1. Ouvrez un modèle IFC.
2. Cliquez sur l'onglet {{ui:Color}} à droite.
3. Choisissez une propriété dans la liste. Les premières appartiennent à chaque élément ({{ui:Class}}, {{ui:Type}}, {{ui:Storey}}, {{ui:Material}}, {{ui:Name}}…) ; les autres proviennent des ensembles de propriétés et des ensembles de quantités du modèle, sous le nom de l'ensemble. Le nombre après chacune indique combien d'éléments l'ont.
4. Lisez la légende : une couleur, la valeur et le nombre d'éléments qui l'ont.
5. Cliquez sur une valeur pour n'afficher que ces éléments. Maintenez {{key:Mod}} et cliquez pour en ajouter. Appuyez sur {{key:Shift+H}} pour tout réafficher.
6. Cliquez sur {{ui:Off}} pour revenir aux couleurs propres au modèle.

## Ce que vous devez voir

- Jusqu'à sept valeurs reçoivent chacune leur couleur, la plus fréquente en premier. Au-delà, les autres valeurs partagent un même gris, listé comme **autres valeurs**.
- Un nombre à valeurs très différentes est réparti en six plages égales, du clair (bas) au foncé (haut).
- Les éléments sans la propriété sont d'un gris pâle, listés comme **Aucune valeur**, pour que les éléments colorés ressortent.
- Les couleurs changent avec Papier et Objet, et restent lorsque vous modifiez le modèle.
- La propriété d'un type vaut pour chaque élément de ce type ; lorsqu'un élément a sa propre valeur pour la même propriété, sa propre valeur l'emporte.

## Modifier les couleurs et les garder sous forme de schéma

- Cliquez sur la pastille d'une valeur dans la légende pour choisir une autre couleur. Le modèle est repeint aussitôt.
- {{ui:Save scheme}} télécharge les couleurs dans un petit fichier `.json` nommé d'après la propriété, par exemple `Class colors.json`.
- Sur un autre modèle, ou sur l'ordinateur d'un collègue, cliquez sur {{ui:Open scheme…}} et choisissez ce fichier. Chaque valeur du schéma reçoit sa couleur, de sorte que le même degré coupe-feu ou le même système a la même couleur dans chaque modèle.
- Une valeur que le schéma ne possède pas est peinte en gris et listée comme « absente du schéma » ; les valeurs du schéma que ce modèle n'a pas restent listées avec 0, afin que vous voyiez le schéma entier.
- Un schéma garde ses couleurs dans les deux thèmes. Choisir une propriété dans la liste repart des couleurs automatiques.

## Erreurs fréquentes

- **« Ce modèle n'a pas de valeurs … ».** Le schéma a été enregistré pour une propriété que ce modèle n'a pas (un autre nom d'ensemble de propriétés, par exemple). Ouvrez un schéma fait pour ce type de modèle, ou choisissez une propriété dans la liste.
- **Une propriété manque dans la liste.** Aucun élément de la maquette qui a une forme ne la possède. Les propriétés des niveaux et des espaces eux-mêmes ne sont pas listées.
- **Tout a la même couleur.** Chaque élément a la même valeur, ou aucune : regardez les nombres de la légende.

## Aspects prêts à l'emploi : Maquette blanche et Pastel par genre

Le haut de la liste des propriétés contient deux aspects prêts à l'emploi, avant les propriétés.

- **Maquette blanche.** Chaque élément est d'une seule couleur, blanc sur Papier et gris clair sur Objet pour rester visible. Cochez **Garder le verre** (activé au départ) et les fenêtres et murs-rideaux gardent leur aspect transparent ; décochez-le et ils deviennent blancs aussi.
- **Pastel par genre.** Couleurs douces par genre : murs, dalles et planchers, toitures, portes, fenêtres, escaliers et garde-corps, mobilier, structure, réseaux, site et autres. La légende liste les genres avec leurs nombres ; cliquez sur l'un pour n'afficher que ces éléments, Maj+H les fait revenir.

Modifiez une couleur avec sa pastille, et **Enregistrer le schéma** conserve l'aspect avec vos couleurs ; **Ouvrir un schéma…** l'applique dans un autre modèle. Une version plus ancienne refuse un tel fichier avec « pas un schéma de couleurs BimCraft ». **Désactivé** rétablit les couleurs propres au modèle.

Ces aspects colorent la vue 3D. Les plans, coupes, façades, feuilles et le PDF ne les reprennent pas encore, et l'aspect n'est pas conservé par vue ni dans le fichier enregistré.

## Suite

- [Masquer, isoler et rendre transparents des éléments](topic:hide-and-isolate)
- [Se repérer avec l'arborescence du modèle](topic:model-tree)
