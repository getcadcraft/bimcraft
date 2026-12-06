---
title: Documents issus du modèle
summary: Rédigez une fois un cahier des charges ou une description sous forme de modèle, avec des champs pour les quantités, les propriétés et les étiquettes, et des blocs de calcul avec unités, puis remplissez-le à partir de l'IFC ouvert, en PDF ou en document Word.
keywords: calcul, calculs, bloc de calcul, formule, unités, mathcad, document, documents, cahier des charges, spécification, description, modèle, markdown, rapport, word, docx, pdf, quantités, nomenclature, corps d'état, nomenclature des portes, finitions, documentcad
from: 0f9cd450
---

## Ce que vous allez faire

Un modèle est un texte en Markdown avec des champs entre doubles accolades. BimCraft remplit les champs à partir de la maquette ouverte (comptages, quantités par type, propriétés, vos [étiquettes](topic:tags-and-schedules)) et enregistre le résultat en PDF, en document Word (.docx) ou en Markdown.

## Étapes

1. Ouvrez un modèle IFC.
2. Dans le panneau de gauche, sous {{ui:Quantities}}, ouvrez {{ui:Documents from the model}}.
3. Choisissez un modèle : {{ui:Doors and hardware}}, {{ui:Walls, linings and finishes}} ou {{ui:Calculation example}}, ou {{ui:Load a template (.md)…}} pour le vôtre.
4. Si le modèle lit des étiquettes que la maquette ne définit pas encore, cliquez sur {{ui:Add this template’s tags}}, puis étiquetez des éléments sous {{ui:Tags}}.
5. Modifiez le texte comme vous voulez et cliquez sur {{ui:Show the document}}.
6. Cliquez sur {{ui:PDF}} (choisissez d'abord A4 ou Letter) ou sur {{ui:Word (.docx)}}.

## Ce que vous devez voir

- Le document rempli sous les boutons, avec ses tableaux.
- Une liste d'avertissements lorsqu'un champ ne peut pas être lu (une étiquette non définie, une propriété que la maquette n'a pas, un bloc jamais fermé) ; un tel champ s'imprime sous la forme `[?…]`.
- Les pages PDF avec le titre du document et « Page 1 sur 3 » au pied de chaque page ; les longs tableaux reportent leur ligne d'en-tête.

## Champs

| Champ | Donne |
|---|---|
| `{{project}}`, `{{project description}}`, `{{file}}`, `{{date}}` | le nom et la description du projet, le nom du fichier, la date du jour |
| `{{count IfcDoor}}` | le nombre de portes |
| `{{sum IfcWall NetSideArea}}` | un total, avec son unité |
| `{{calc [sum IfcWall NetSideArea] * 1.1 round 1 unit m²}}` | un calcul arithmétique (`+ - * /` et parenthèses) sur des termes entre crochets : `[sum …]`, `[count …]`, et, dans un each, `[qty Width]`. `round n` fixe le nombre de décimales, `unit` ajoute une unité. Ce qu'il ne peut pas lire, ou une division par zéro, s'imprime `[?…]` et produit un avertissement |
| `{{qty IfcWall NetSideArea by Type}}` | un tableau : une ligne par type, avec son nombre et son total, et une ligne de total |
| `{{table IfcDoor cols Mark, Type, Width, tag:Fire rating}}` | un tableau, une ligne par élément |
| `{{tag Finish}}` | dans une boucle, la valeur de l'élément ; ailleurs, chaque valeur utilisée (Oak, Paint) |
| `{{tags}}` | les définitions des étiquettes, sous forme de tableau |
| `{{#each IfcDoor}} … {{else}} … {{/each}}` | le texte une fois par élément ; la partie après `{{else}}` lorsqu'il n'y en a aucun |
| `{{#group IfcWall by Type}} … {{/group}}` | le texte une fois par type, avec `{{value}}`, `{{count}}`, `{{sum Length}}` et un `{{#each}}` simple à l'intérieur |

Dans `{{#each}}` : `{{name}}`, `{{type}}`, `{{storey}}`, `{{class}}`, `{{material}}`, `{{mark}}` (le repère IFC), `{{guid}}`, `{{n}}` (1, 2, 3 …), `{{prop Pset_DoorCommon.FireRating}}`, `{{qty Width}}` (celle de l'élément, avec son unité).

Une classe peut être plusieurs (`IfcDoor|IfcWindow`) ou tous les éléments (`*`). Restreignez-en une avec `where` : `{{#each IfcDoor where Fire rating >= 60}}`, `{{count IfcWall where Wall finish hasnot}}`. Les tests sont `=`, `!=`, `~` (contient), `>`, `<`, `>=`, `<=`, `has` et `hasnot` ; reliez-en plusieurs avec `and` ; mettez une valeur contenant des espaces entre « guillemets ». `sort Name` trie une boucle.

## Calculs dans un document

Un bloc de calcul détermine des valeurs, avec unités, à partir de la maquette et des nombres que vous saisissez, et les imprime sous forme de tableau dans le document, le PDF et le fichier Word. Il utilise le même moteur que le panneau {{ui:Calculations}}, de sorte que les unités et les fonctions sont les mêmes.

```
{{#calc Paint estimate}}
# a line starting with # is a note
wall_area = [sum IfcWall NetSideArea]
coats = 2
coverage = 10 m^2/L
litres = wall_area * coats / coverage to L
tins = ceil(litres / 5 L)
{{/calc}}
```

- Chaque ligne est un **nom**, un signe égal et une **formule**. Une formule peut utiliser les noms situés au-dessus, des nombres avec unités (`6 m`, `10 m^2/L`, `5 kN/m`), `+ - * / ^`, des parenthèses, `to` pour afficher le résultat dans une autre unité, et des fonctions comme `sqrt`, `min`, `max`, `round`, `ceil`, `floor`, `if`.
- **Les termes entre crochets lisent la maquette** : `[count IfcDoor]`, `[sum IfcWall NetSideArea]`, avec `where` comme partout (`[count IfcDoor where Fire rating >= 60]`), et, dans un `{{#each}}`, la valeur `[qty Width]` de l'élément. Une quantité arrive avec l'unité qu'utilise le fichier. Un champ `{{count IfcDoor}}` ou `{{sum …}}` placé dans le bloc est d'abord rempli et fonctionne aussi.
- Le tableau comporte le nom, la formule telle que vous l'avez écrite et le résultat avec son unité. Ajouter des mètres à des kilonewtons, un nom inexistant ou une quantité que la maquette n'a pas s'imprime `[?…]` dans cette ligne et apparaît dans les avertissements ; les autres lignes fonctionnent toujours.
- Le titre placé après `{{#calc` est facultatif et s'imprime au-dessus du tableau. Un bloc ne modifie jamais la maquette.

Le modèle {{ui:Calculation example}} contient une estimation de peinture, la quincaillerie des portes et un bloc par porte que vous pouvez modifier.

Pas encore disponible : lire les lignes de vos feuilles {{ui:Calculations}} enregistrées depuis un document, un total sur les lignes par élément d'un each, et des graphiques des résultats.

## Nomenclatures et cahier des charges dans un document

`{{schedule doors}}` imprime une nomenclature de la maquette sous forme de tableau, dans votre mise en page de bureau : `doors`, `windows`, `walls`, `rooms`, `floors`, `roomfinishes`, `wallfinishes`, `zonefinishes`, `finishtotals`, `layers`, ou le nom d'un paramétrage enregistré dans {{ui:Schedules}}. `{{specification}}` imprime le cahier des charges du projet. Les modèles **Nomenclatures de plans d'exécution** et **Cahier des charges** les utilisent. Dans l'aperçu, cliquez sur un chiffre d'une telle nomenclature pour sélectionner les éléments dont il provient. Voir [Mettre en page, enregistrer et exporter une nomenclature](topic:schedule-layouts) et [Rédiger le cahier des charges à partir de la maquette](topic:specification).

## Bon à savoir

- Un champ désigne un élément intégré (Name, Type, Storey, Class, Material, Mark), une étiquette (`tag:Fire rating`, ou son nom), une propriété (`Pset_WallCommon.FireRating`) ou simplement le nom d'une propriété (`NetSideArea`, `Width`) : un nom nu lit l'ensemble propre à chaque élément, les ensembles de quantités d'abord, de sorte que `Width` sur une porte est la largeur de la porte, et non l'épaisseur d'un mur. Dans `where`, un nom nu lit l'ensemble que la plupart des éléments choisis ont.
- Les quantités sont ce que disent les ensembles de quantités du fichier (BimCraft les écrit pour ce qu'il dessine) ; les unités viennent des réglages d'unités du fichier.
- Les mots de champs (`count`, `sum`, `qty`, `by`, `cols`, `where`, `each`, `group` …) restent en anglais dans toutes les langues. Les modèles d'exemple sont en anglais.
- Un texte venant de la maquette ne devient jamais une mise en forme : un nom contenant `*` ou `|` s'imprime tel quel.
- Conservez un modèle que vous avez modifié avec {{ui:Keep in this browser}} (seul ce navigateur le garde) ou avec {{ui:Download the template}}.
- Le texte PDF utilise les polices PDF standard : un caractère hors du texte d'Europe occidentale s'imprime « ? », et la ligne d'état indique combien il y en a.
- Les modèles par corps d'état se trouvent dans la Bibliothèque (genre Modèle de document). Dans Documents issus du modèle, choisissez {{ui:From the Library…}}, choisissez-en un, et son texte ainsi que les étiquettes qu'il lit arrivent ; modifiez-le à votre guise. Publier votre propre modèle dans la Bibliothèque est le même téléversement que pour tout autre élément.
