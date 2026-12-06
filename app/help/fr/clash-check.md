---
title: Détecter les conflits
summary: Trouvez les endroits où des éléments d'un ensemble heurtent des éléments d'un autre (gaines à travers des poutres, murs dans des dalles), dans une maquette ou dans plusieurs, avec une tolérance, et transformez un conflit en problème.
keywords: conflit, détection de conflits, vérification de conflits, conflit dur, interférence, collision, coordination, chevauchement, tolérance, mep, structure
from: 58b7f619
---

## Ce que vous allez faire

Trouvez les endroits où deux ensembles d'éléments se heurtent, par exemple tout le modèle des réseaux contre la structure, puis examinez chacun et gardez comme problèmes ceux qui comptent.

## Étapes

1. Ouvrez un modèle IFC, et ajoutez les autres avec {{ui:Add a model…}} si vous vérifiez sur plusieurs modèles. Voir [Afficher plusieurs modèles IFC ensemble](topic:several-models).
2. Ouvrez {{ui:Clash check}} dans le panneau de gauche.
3. Dans {{ui:Check}} et {{ui:Against}}, choisissez deux ensembles : les éléments que vous avez sélectionnés, une classe (dans tous les modèles ouverts), un jeu de recherche enregistré (voir [Trouver des éléments par classe, nom ou propriété](topic:find)), ou tout.
4. Réglez le chevauchement à ignorer, en mètres. 0.01 ignore les éléments qui se touchent à peine.
5. Laissez {{ui:Leave out parts joined at a port}} coché pour ignorer un raccord et la tuyauterie ou la gaine qu'il relie : ils se rejoignent à leur port commun par conception. Décochez-le pour vérifier aussi ces paires.
6. Cliquez sur {{ui:Run}}. La vérification s'exécute en arrière-plan ; {{ui:Cancel}} l'arrête.
7. Cliquez sur un résultat pour le voir : les deux éléments sont sélectionnés et affichés, tout le reste est transparent, et la vue se cadre sur eux.
8. Cliquez sur {{ui:Make an issue of it}} sous un résultat pour le rédiger dans l'onglet {{ui:Issues}}. Voir [Problèmes et fichiers BCF](topic:issues-bcf).

## Utiliser un jeu de règles

Un jeu de règles conserve tout un paramétrage sous un nom, pour qu'une équipe lance toujours la même vérification.

1. Dans {{ui:Clash check}}, ouvrez {{ui:Rule sets}} et cliquez sur {{ui:New rule set}}.
2. Donnez-lui un nom. Ajoutez des paires : chaque paire compare la première catégorie à la seconde ({{ui:Add a pair}}). Une catégorie est l'un des choix que propose le formulaire : une classe, un jeu de recherche enregistré, les jeux de structure, ou tout.
3. Réglez la tolérance et, si vous voulez des conflits de dégagement (souples), {{ui:Keep clear by}} : les pièces qui s'approchent à moins de cette distance sans se toucher sont listées aussi, marquées {{ui:Clearance}}. 0 ne vérifie que les chevauchements.
4. Sous {{ui:Ignore}}, choisissez ce qu'il faut exclure : les pièces raccordées à un port, les pièces d'un même système, une pièce et l'élément qui la porte (une porte et son mur), et les chevauchements jusqu'à une taille que vous saisissez, ce qui sert pour les choses qui se touchent seulement.
5. Cliquez sur {{ui:Save rule set}}. Il est enregistré avec le fichier. Choisissez-le dans {{ui:Rule set}} et cliquez sur {{ui:Run}} : les choix propres au formulaire sont remplacés par ceux du jeu de règles.
6. {{ui:Copy}} crée un second jeu à modifier ; {{ui:Export}} écrit un jeu (ou {{ui:Export all}}) dans un petit fichier JSON ; {{ui:Import}} lit un tel fichier dans ce modèle. Un nom déjà utilisé reçoit un numéro.

La vérification de dégagement mesure depuis les coins de chaque pièce jusqu'aux faces de l'autre, dans les deux sens. Elle est exacte pour des maillages ordinaires ; deux longues arêtes qui se croisent sans coin proche peuvent passer inaperçues lorsqu'elles ne sont qu'à peine dans la distance.

## Comparer avec la dernière exécution

Chaque exécution est enregistrée avec le fichier et indique, pour chaque conflit, s'il est {{ui:New}}, {{ui:Still active}} ou, dans la liste {{ui:Resolved since the last run}}, disparu. Un conflit est reconnu par sa paire d'éléments ; si un élément a été redessiné et porte un nouvel identifiant, le conflit est rapproché par son emplacement, dans la tolérance, de sorte qu'il n'est pas compté comme résolu puis nouveau.

- {{ui:Approve this clash}} (sous le résultat ouvert) le marque accepté tel quel. Il reste approuvé dans les exécutions suivantes, et l'approbation est enregistrée dans le fichier. {{ui:Take approval back}} l'annule.
- Fermez le fichier et rouvrez-le : la dernière exécution est de nouveau listée, et une nouvelle exécution est comparée avec elle.

## Regrouper les conflits

Plusieurs conflits ayant une même cause peuvent être traités comme un groupe. Un groupe a un nom, un statut (ouvert, en revue, approuvé, résolu) et un nombre.

- {{ui:Group by element}} : les conflits d'une même gaine, d'une même tuyauterie ou d'un même mur vont ensemble.
- {{ui:Group by level}} : un groupe pour chaque niveau.
- {{ui:Group by nearby}} : les conflits situés à moins de la distance saisie, en mètres, les uns des autres (en chaîne) vont ensemble.
- À la main : cochez les conflits dans la liste, saisissez un nom et cliquez sur {{ui:Group picked clashes}}.
- {{ui:Show}} sur un groupe affiche tous ses éléments. Passer un groupe à approuvé approuve tous ses conflits. Un groupe dont tous les conflits ont disparu passe à résolu de lui-même.
- {{ui:Make issues from the groups (BCF)}} ajoute un problème pour chaque groupe, avec ses conflits listés dans la description, à l'onglet {{ui:Issues}}, et enregistre un fichier BCF. Un conflit hors de tout groupe devient un problème à part entière ; les conflits approuvés sont exclus.

## Ce que vous devez voir

- Les conflits listés avec les noms des deux éléments (et leurs fichiers, lorsque plusieurs modèles sont ouverts) et leur profondeur de chevauchement, le plus profond en premier.
- Les faces qui se touchent seulement, comme un mur posé sur une dalle ou une porte dans son ouverture, ne sont pas des conflits.

## Bon à savoir

- C'est une vérification de base des conflits durs : des éléments dont les surfaces se croisent. Un élément entièrement caché dans un autre (une tuyauterie noyée dans un mur) n'est pas encore détecté.
- Chaque exécution est enregistrée dans le fichier IFC et comparée à la dernière exécution enregistrée : voir Comparer avec la dernière exécution ci-dessus. Rien d'autre dans la maquette ne change.
- La profondeur est le plus petit chevauchement des enveloppes des deux éléments : un repère, et non une mesure exacte.

## Suite

- [Mesurer des distances, des surfaces de faces et des emplacements en 3D](topic:measure)
- [Masquer, isoler et rendre transparents des éléments](topic:hide-and-isolate)
