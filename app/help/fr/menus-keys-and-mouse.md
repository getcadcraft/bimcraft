---
title: Menus, touches et souris
summary: Choisissez un style de menus qui correspond à votre façon de travailler, donnez à n'importe quelle commande votre propre touche, déplacez des commandes d'un menu à l'autre, et réglez ce que fait la molette et chaque bouton de la souris.
keywords: style de menus, menus, barre de menus, ruban, ligne de commande, raccourcis clavier, raccourcis, touches, personnaliser, réaffecter, souris, molette, inverser, sens du zoom, bouton central, panoramique, orbite, touches à deux lettres, exporter, importer, changer, habitudes
from: 59bc3c0a
---

Les commandes de BimCraft sont les mêmes quelle que soit la façon dont vous les atteignez. Un **style de menus** décide seulement où elles se trouvent à l'écran, comment elles s'appellent et quelles touches les lancent, afin que vous puissiez garder vos habitudes. Choisissez-en un dans {{ui:Settings}} ({{key:Mod+,}}) › {{ui:BimCraft}} › {{ui:Menus, keys and mouse}} ; le changement est immédiat, et ce navigateur s'en souvient.

## Les cinq styles

| Style | Ce que vous obtenez |
|---|---|
| {{ui:CadCraft}} | La barre d'outils et les touches propres à BimCraft ({{key:W}} mur, {{key:D}} porte, {{key:N}} fenêtre, {{key:X}} coupe, {{key:F}} ajuster). Le point de départ. |
| {{ui:Home design}} | Une barre de menus (Fichier, Édition, Build, Bibliothèque, 3D, CAO, Outils, Vue) au-dessus d'une rangée d'outils de construction, comme le font les logiciels de conception résidentielle. Les mêmes touches simples, plus {{key:Mod+L}} pour la bibliothèque, {{key:F9}} pour la vue 3D, {{key:F10}} pour le plan et {{key:F11}} pour les deux. |
| {{ui:BIM ribbon}} | Des onglets de grands boutons (Architecture, Insérer, Annoter, Modifier, Vue, Sortie) avec un menu Fichier et des boutons rapides à droite. Touches à deux lettres : {{key:W}} puis {{key:A}} pour un mur, {{key:D}} {{key:R}} porte, {{key:W}} {{key:N}} fenêtre, {{key:S}} {{key:C}} coupe, {{key:Z}} {{key:F}} ajuster. Le bouton central fait un panoramique ; en 3D, {{key:Shift}} et le bouton central font l'orbite, et un glissement au bouton gauche ou droit ne fait rien. |
| {{ui:Drafting classic}} | Un petit ruban et une ligne de commande, pour ceux qui tapent les commandes : WALL, DOOR, WINDOW, ROOF, U (annuler), ZOOM, SECTION, PLOT, INSERT, HELP. Commencez à taper n'importe où et les lettres vont à la ligne de commande ; {{key:Enter}} lance, {{key:Enter}} sans rien répète la dernière commande, {{key:Esc}} l'efface. Le bouton central fait un panoramique ; en 3D, {{key:Shift}} et le bouton central font l'orbite, et un glissement au bouton gauche ou droit ne fait rien. |
| {{ui:Viewer}} | Pour ouvrir et vérifier des modèles plutôt que pour les dessiner : les menus {{ui:File}}, {{ui:View}}, {{ui:Show}}, {{ui:Check}} et {{ui:Edit}} au-dessus d'une rangée d'outils de visualisation (ajuster, dessus, face, côté, coupe, mesurer, masquer, isoler, transparence, tout afficher, parcours). Les outils de construction attendent dans un menu {{ui:Model}} à la fin. Les mêmes touches que le style propre à BimCraft. |

Les menus et rubans apparaissent dès qu'un modèle est ouvert ou que vous commencez un nouveau bâtiment ; avant cela, le panneau de gauche ouvre les fichiers et démarre les bâtiments.

:::tip
Une touche qui appartient à la disposition propre à BimCraft mais pas au style que vous avez choisi ne fait rien, et la ligne d'état indique où sa commande est passée (« Dans Ruban BIM, Coupe est SC »). {{key:Delete}}, {{key:Esc}}, {{key:Enter}}, {{key:Tab}}, {{key:Space}} et les flèches gardent toujours leur sens, et un outil en cours garde ses propres touches : {{key:R}} et {{key:Tab}} pendant un placement, {{key:W}} {{key:A}} {{key:S}} {{key:D}} pendant un parcours, {{key:H}} avec les outils porte et fenêtre, les chiffres pendant la saisie d'une longueur.
:::

## Ce que change le style

Un style change davantage que l'emplacement des boutons. Il peut aussi changer vos raccourcis clavier et ce que font les boutons de la souris. Sous les cartes de style, {{ui:Settings}} liste ce que fait le style choisi : ce qui est à l'écran, ce que fait un glissement en 3D, quels boutons font un panoramique, la molette et le clavier. La disposition de l'écran sous {{ui:Settings}} › {{ui:Global}} › {{ui:Layout}} est un choix distinct : une disposition dont le nom contient « Ribbon » n'est pas la même chose qu'un style de menus en ruban.

:::tip
**Un glissement à gauche ne fait plus tourner le modèle 3D ?** {{ui:BIM ribbon}} et {{ui:Drafting classic}} le font exprès, comme les logiciels qu'ils suivent. Dans ces styles, maintenez {{key:Shift}} et faites glisser avec le bouton central pour orbiter, ou utilisez le ViewCube. Pour retrouver l'orbite au glissement gauche, choisissez le style propre à l'application (la première carte), ou cliquez sur {{ui:Customize…}}, ouvrez {{ui:Mouse}} et réglez le bouton gauche sous {{ui:Drag in the 3D views}} sur orbite.
:::

## Le personnaliser

1. Choisissez le style le plus proche de ce que vous voulez, puis cliquez sur {{ui:Customize…}}.
2. Dans {{ui:Keys and menus}}, trouvez une commande (la zone de recherche aide). Cliquez sur {{ui:Add a key}} et appuyez sur la touche, ou sur deux touches à la suite pour une touche à deux lettres. Cliquez sur une touche pour la retirer.
3. Avec une barre de menus ou un ruban, {{ui:Where it sits}} déplace la commande vers un autre menu ou panneau, ou vers {{ui:Keys only}} (touches seulement).
4. Dans {{ui:Mouse}}, réglez la molette, les boutons qui font un panoramique du plan, et ce que fait chaque bouton dans les vues 3D.
5. Donnez-lui un nom et cliquez sur {{ui:Save}}.

Enregistrer un style intégré crée votre propre copie (« Mon Conception résidentielle ») ; le style intégré, lui, ne change jamais. Une touche attribuée à deux commandes, ou une touche qui serait lancée avant qu'une touche à deux lettres ait pu être tapée, apparaît en rouge et doit être corrigée avant l'enregistrement.

## Souris

- **Molette :** {{ui:Scroll up zooms in}} (le réglage de départ) ou {{ui:Scroll up zooms out}}, et sa vitesse. Un pincement sur le pavé tactile zoome toujours dans le sens de vos doigts.
- **Panoramique du plan et des dessins avec :** n'importe lequel des boutons gauche, central et droit. {{key:Space}} et un glissement font aussi un panoramique ; un glissement à gauche ne fait un panoramique que là où un clic ne choisirait pas ni ne dessinerait.
- **Glisser dans les vues 3D :** {{ui:Each view's own}} conserve les boutons de BimCraft (gauche : orbite, droit : panoramique). Ou réglez chaque bouton sur orbite, panoramique, zoom ou rien ; {{key:Shift}} avec le bouton échange orbite et panoramique. Un clic sans glissement choisit toujours.

## Aide et À propos

{{key:F1}} ou le bouton {{ui:Help}} ouvre cette aide à côté du dessin. Le menu Aide contient aussi {{ui:About BimCraft}}, qui affiche la version et l'édition que vous utilisez, un lien vers la page de l'application et un bouton {{ui:Report a problem}} ; la palette de commandes le trouve aussi.

## Emportez-le avec vous

{{ui:Export}} enregistre le style utilisé comme petit fichier `.ccinput.json` ; {{ui:Import…}} en ajoute un, depuis un autre ordinateur ou d'un collègue. Un fichier importé ne peut pointer que vers les commandes propres à BimCraft : tout le reste (une commande que cette version n'a pas, une touche qui ne fonctionne pas ici) est omis et compté dans la ligne d'état. {{ui:Delete this style}} supprime l'un de vos propres styles.

:::note
Ces réglages restent dans ce navigateur. {{ui:Use this style in every app}}, sous les cartes de style, fait ouvrir chaque application dans son style correspondant (sa propre barre d'outils, une barre de menus, un ruban ou Dessin classique ; {{ui:Viewer}} est propre à BimCraft et n'a pas d'équivalent ailleurs), avec les modifications que vous avez faites dans chaque application ; une application sans style correspondant garde le sien. Choisir un autre style dans une application ne change que cette application.
:::

Voir aussi : [Clavier et souris](topic:keyboard) · [Paramètres de BimCraft](topic:settings) · [Venir d'autres logiciels BIM et de dessin](topic:coming-from)
