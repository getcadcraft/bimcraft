---
title: Lire un planning de construction sur la maquette
summary: Ouvrez une liste de tâches au format CSV, reliez chaque tâche à des éléments par une propriété, et parcourez les dates pour voir ce qui est construit, en cours et pas encore commencé.
keywords: ressources, équipe, équipement, coffrage, histogramme, nivellement, pénurie, pic, 4d, planning, séquence de construction, frise chronologique, phasage, programme, gantt, tâches, dates, simulation, avancement, construit, csv, étape, phase, lot de travaux, wbs, groupe, programme
from: 4332bc8b
---

## Ce que vous allez faire

Regardez le bâtiment sortir de terre : chaque tâche de votre planning est reliée aux éléments qu'elle construit, affichés jour par jour.

## Étapes

1. Ouvrez un modèle IFC et ouvrez {{ui:4D schedule}} dans le panneau de gauche (sur l'onglet Objet, dans la disposition PRO-cad1).
2. Cliquez sur {{ui:Download a template}} pour obtenir une liste de tâches avec une semaine par niveau, et modifiez-la dans un tableur. Ou écrivez la vôtre.
3. Cliquez sur {{ui:Open a task list…}} et choisissez le CSV.
4. Faites glisser le curseur de date, ou cliquez sur {{ui:Play}}.

## La liste de tâches

Un CSV avec une ligne d'en-tête et les colonnes **Task**, **Start**, **Finish**, **Field** et **Value**. Les virgules ou les points-virgules fonctionnent.

| Task | Start | Finish | Field | Value |
|---|---|---|---|---|
| Level 1 | 2026-11-02 | 2026-11-13 | Storey | Level 1 |
| Roof | 2026-11-16 | 2026-11-20 | Class | IfcRoof |
| Roof | 2026-11-16 | 2026-11-20 | Pset_WallCommon.IsExternal | Yes |

- Écrivez les dates au format AAAA-MM-JJ.
- Une ligne relie la tâche à chaque élément dont **Field** a exactement cette **Value**. Le champ est une propriété comme Storey, Class, Name, Type, Material, Tag ou GlobalId, ou toute propriété écrite avec son ensemble et son nom : `Pset_WallCommon.FireRating`.
- Répétez une tâche sur plusieurs lignes, avec les mêmes dates, pour relier davantage d'éléments.

## Étapes et lots de travaux

Ajoutez une colonne **Stage**, une colonne **Package**, ou les deux, pour regrouper les tâches en étapes et en lots de travaux. Phase et WBS fonctionnent aussi comme noms de colonnes.

| Task | Start | Finish | Field | Value | Stage | Package |
|---|---|---|---|---|---|---|
| Level 1 slab | 2026-11-02 | 2026-11-04 | Class | IfcSlab | Structure | Frame |
| Level 1 walls | 2026-11-05 | 2026-11-13 | Storey | Level 1 | Structure | Frame |
| Doors | 2026-11-30 | 2026-12-04 | Class | IfcDoor | Fit-out | Joinery |

- Une tâche appartient à une étape et à un lot. Si une ligne suivante de la même tâche en nomme un autre, cette ligne est signalée avec son numéro de ligne et ignorée.
- Un même nom de lot dans deux étapes forme deux lots distincts.

Lorsque la liste comporte des groupes, une liste {{ui:Show}} apparaît au-dessus de la date. Choisissez une étape ou un lot, et il se joue comme un seul ensemble :

- le curseur et {{ui:Play}} vont du premier début du groupe à sa dernière fin,
- seules les tâches du groupe sont listées et colorées, et tout ce qui est hors du groupe est transparent,
- la ligne sous la liste indique combien de ses tâches sont terminées, en cours et à venir à cette date,
- {{ui:Select its elements}} sélectionne tous les éléments du groupe, pour {{ui:Show}}, {{ui:Section}} ou une nomenclature.

Choisissez **Toutes les tâches** pour revoir l'ensemble du planning.

## Ce que vous devez voir

- **Construit** : éléments dont toutes les tâches sont terminées, dans leurs propres couleurs.
- **En cours** : éléments dont une tâche est en cours ce jour-là, en ocre. Une tâche est en cours de sa date de début à sa date de fin incluse.
- **Pas encore commencé** : transparent.
- Les éléments qui ne sont dans aucune tâche restent tels quels. La liste indique combien d'éléments chaque tâche a trouvés. Les lignes qui n'ont pas pu être lues, ou qui n'ont rien trouvé, sont listées avec leurs numéros de ligne.

## Liens, diagramme de Gantt et MS Project

- Ouvrez un fichier XML de Microsoft Project (`.xml`) ou un CSV qui comporte une colonne `Predecessors`. Les liens peuvent être fin à début, début à début, fin à fin ou début à fin, chacun avec un décalage (avance ou retard) en jours.
- Sous la liste des tâches, le diagramme de Gantt dessine chaque tâche sous forme de barre, avec des flèches pour les liens. Les tâches du chemin critique sont en rouge. Une boucle de liens ou un prédécesseur inexistant est indiqué dans le panneau.
- {{ui:Save as MS Project XML}} et {{ui:Save CSV with links}} réécrivent le planning avec ses liens.

## Équipes, équipements et coffrages

Indiquez de chaque ressource ce qui est disponible, indiquez ce dont chaque tâche a besoin, et le panneau affiche la demande jour par jour.

- **La liste des ressources.** Sous le diagramme de Gantt, cliquez sur {{ui:Add a resource}} et donnez à chacune un nom, un type (équipe, équipement ou coffrage), un nombre et un coût par jour. {{ui:Save resources}} écrit un CSV avec l'en-tête `Resource,Kind,Count,Cost per day` (virgules ou points-virgules) ; {{ui:Open resources…}} le relit. Les noms sont uniques sans tenir compte des majuscules ; il peut y en avoir 60.
- **Ce dont une tâche a besoin.** Chaque tâche a un champ Besoins. Écrivez le nom, deux-points et le nombre, avec une barre verticale entre les parties : `Carpenters:2|Crane:1`. Un nom seul vaut 1. Une partie illisible est refusée par une phrase, et le champ reste inchangé. Un besoin qui nomme une ressource absente de la liste est affiché comme inconnu et exclu des graphiques.
- **Colonne Resources.** {{ui:Save CSV with links}} ajoute une colonne `Resources` lorsqu'une tâche a des besoins, écrite sur la première ligne de la tâche. Une liste sans besoins est enregistrée exactement comme avant. Un CSV avec une colonne `Resources` s'ouvre avec les besoins en place. Microsoft Project XML ne transporte pas les besoins : ils ne sont enregistrés que par le CSV.
- **Les graphiques.** Un graphique par ressource, sur la même échelle de jours que le diagramme de Gantt : une barre par jour, une ligne en tirets à leur nombre disponible, et les barres au-dessus de la ligne en rouge. Dessous : le pic, les jours en dépassement et le coût (le nombre nécessaire chaque jour multiplié par le coût par jour, additionné). Une tâche mobilise ses ressources chaque jour, de sa date de début à sa date de fin, aux dates que montre le diagramme de Gantt.
- **Dépassements.** Les jours en dépassement voisins sont listés ensemble avec les tâches qui les causent. Cliquez sur l'un d'eux pour amener le curseur de date sur son premier jour.
- **Nivellement.** Le nivellement propose des déplacements simples : il parcourt les jours dans l'ordre ; sur un jour en dépassement, il examine les tâches qui utilisent cette ressource et qui ont encore de la marge (float), la plus grande en premier ; il déplace la première qui peut bouger, du plus petit nombre de jours après lequel elle rentre sous chaque nombre qu'elle utilise, sans dépasser sa marge ; il déplace tout ce qui doit la suivre, pour que chaque lien reste valable ; puis il passe au jour suivant. Il ne modifie jamais la date de fin, ne rompt jamais un lien et ne déplace jamais une tâche du chemin critique. La proposition s'affiche sous forme de tableau (tâche, de, à) avec la date de fin, et ce qui n'a pas pu être résolu est listé dessous. {{ui:Apply}} modifie les dates des tâches en une seule étape ; le diagramme de Gantt, les graphiques et la lecture du modèle suivent. {{ui:Undo leveling}} rétablit les dates précédentes. {{ui:Cancel}} abandonne la proposition. {{ui:Save CSV with links}} enregistre ensuite les dates déplacées.
- **Pas encore disponible.** Calendriers de travail et jours chômés, découpage d'une tâche, nivellement qui laisse glisser la date de fin, et ressources dans Microsoft Project XML ou IFC.

## Suite

- [Trouver des éléments par classe, nom ou propriété](topic:find)
- [Colorer des éléments selon une propriété](topic:color-by-property)
