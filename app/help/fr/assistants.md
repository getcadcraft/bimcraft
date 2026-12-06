---
title: Laisser un assistant IA travailler avec votre modèle
summary: Activez les assistants dans les paramètres pour qu'un assistant ou un script puisse trouver des éléments, lire leurs propriétés, les isoler dans la vue et dessiner murs, portes, fenêtres, dalles, niveaux, trames, poteaux, poutres, semelles, escaliers, toitures, fondations, murs-rideaux, rampes, garde-corps, tuyauteries, gaines et équipements. Désactivé tant que vous ne l'activez pas.
keywords: ia, assistant, mcp, script, automatisation, bimcraftControl, pont de script, console, poteaux, escaliers, toitures, fondations, murs-rideaux, rampes, garde-corps, tuyauteries, gaines, équipements, pièces, studio, trouver des éléments, isoler, propriétés, autorisations, déconnecter, activité, dessiner des murs, ajouter des portes, ajouter des fenêtres, niveaux, trames, dalles, annuler, enregistrer, ligne de commande, cli, sans fenêtre, utiliser avec des assistants IA
from: 30f16cb5
---

## Ce que vous allez apprendre

Comment laisser un assistant IA (tout assistant qui parle MCP) examiner le modèle IFC ouvert et y dessiner, ce qu'il peut et ne peut pas faire, et comment l'arrêter.

## Ce qu'un assistant peut faire dans BimCraft

| Il demande à | Ce qui se passe | Autorisation requise |
|---|---|---|
| Trouver des éléments | Il obtient une liste d'éléments par classe, niveau, nom ou valeur de propriété, comme le fait **Trouver** | Lecture |
| Lire les propriétés | Il obtient les attributs, le type, les ensembles de propriétés et les quantités d'un élément, tels que les affiche **Propriétés** | Lecture |
| Décrire le modèle, lister les murs | Il obtient les niveaux, murs, portes, fenêtres, pièces, dalles, trames et poteaux, ainsi que les extrémités, le type et la hauteur de chaque mur | Lecture |
| Isoler, rendre transparent, masquer ou afficher | La vue 3D change comme si vous aviez utilisé le menu {{ui:Show}} | Modifier la vue et dessiner |
| Dessiner murs, portes, fenêtres, dalles, niveaux ou lignes de trame | La maquette change comme si vous aviez utilisé les outils {{ui:Draw}} : les murs se joignent, les pièces, dalles et toitures suivent | Modifier la vue et dessiner |
| Changer un nom ou une valeur de propriété | Le Nom, la Description, le Type d'objet ou l'Étiquette d'un élément, ou une valeur de propriété. Une valeur qu'il partage avec d'autres éléments est d'abord copiée pour lui ; une valeur de son type ne change que lorsque l'assistant le précise, car chaque élément de ce type suit | Modifier la vue et dessiner |
| Placer colonnes, poutres, semelles, pieux, escaliers, toitures, pans de toiture, fondations, murs-rideaux, rampes, garde-corps, tronçons de tuyauterie et de gaines, équipements MEP | Même effet que les outils {{ui:Build}}, Structure et MEP qui les placent : poteaux et poutres en béton, bois ou profilé d'acier jusqu'au niveau supérieur, semelles isolées et massifs sur pieux avec leurs pieux, escalier avec ses garde-corps et la trémie dans la dalle du dessus, toiture à croupes, à pignon ou en appentis sur les murs, fondation sous eux, tronçon avec ses raccords dans son système, équipement avec ses ports. `building_elements_list` renvoie chaque élément placé avec son GlobalId | Modifier la vue et dessiner |
| Nommer et numéroter les pièces | `rooms_list` donne à chaque pièce les murs qu'elle forme avec sa surface ; `room_set` modifie son nom ou son numéro, comme le fait {{ui:Properties}} | Lecture ; Modifier la vue et dessiner pour écrire |
| Déplacer, supprimer, modifier murs, portes et fenêtres | Les éléments se déplacent ou sont supprimés avec ce qu'ils accueillent. Les murs dessinés avec les outils {{ui:Draw}} changent par leurs extrémités ou leur type, les portes et fenêtres par leur place, leur taille ou leur type ; pièces et jonctions suivent | Modifier la vue et dessiner |
| Paramétrer, disposer et lire une nomenclature | « Une nomenclature des portes par étage, avec le degré coupe-feu et la quincaillerie » : l'assistant nomme la nomenclature, ses colonnes (une propriété ou un repère devient une colonne) et son regroupement ; BimCraft la remplit à partir de la maquette et la met en page, en reprenant pour ce qu'il n'a pas précisé le standard du bureau. Le paramétrage rejoint votre liste des {{ui:Schedules}} › Nomenclatures. Chaque ligne renvoyée nomme ses éléments, de sorte qu'il peut les sélectionner | Lecture pour lire ; Modifier la vue et dessiner pour enregistrer un paramétrage |
| Exporter une nomenclature | CSV, Excel ou texte séparé par des tabulations à coller dans Google Sheets (rien n'est envoyé à Google) | Exporter |
| Lire et régler les finitions des pièces | Les types de finition, la finition du sol, des murs et du plafond de chaque pièce, les zones ; les surfaces, nombres de carreaux et volumes de support sont ensuite issus des nomenclatures de finitions | Lecture ; Modifier la vue et dessiner pour régler |
| Vérifier les conflits | Il lance la même vérification que le panneau {{ui:Conflits}} sur la maquette ouverte, avec les mêmes choix (les deux ensembles, la tolérance, l'exclusion des pièces raccordées à un port) et vous donne le nombre, les catégories d'éléments en conflit et les plus profonds, chacun avec son emplacement, pour pouvoir les corriger et vérifier à nouveau. Les grandes maquettes sont vérifiées par parties : il signale quand un résultat n'est pas la réponse complète. Votre panneau reste tel quel | Lecture |
| Vérifier avec un IDS | Il vérifie la maquette ouverte par rapport à l'IDS chargé ({{ui:Check against IDS}}), ou par rapport à un texte IDS que vous lui donnez, et indique quelles spécifications réussissent et quels objets échouent, avec l'exigence que chacun n'a pas remplie. Rien n'est conservé ni modifié | Lecture |
| Sélectionner des éléments, annuler ses propres étapes | Les éléments sont choisis dans la vue ; sa dernière étape est annulée | Modifier la vue et dessiner |
| Enregistrer | Un nouveau fichier IFC avec toutes les modifications, comme le fait {{ui:Save as IFC}} (l'original n'est jamais modifié) | Enregistrer |
| Exporter en USD | Les maquettes ouvertes au format OpenUSD (.usda, .usdc ou .usdz), comme l'écrit {{ui:USD}} sur la barre d'outils | Exporter |
| Calculer une image, lancer la file de rendu | Une image de la vue 3D, comme la fait la boîte de dialogue {{ui:Render}} avec vos réglages de rendu, sauf si elle en demande d'autres, ou des images haute qualité ajoutées à la file de la boîte de dialogue et calculées les unes après les autres (la file exige WebGPU). Rien ne change dans la maquette ([Calculer un rendu](topic:render)) | Exporter |

Chaque modification faite par un assistant est une étape dans **{{ui:Changes}}**, nommée « Assistant : … » (par exemple « Assistant : ajouter 4 murs ») ; ainsi {{key:Mod+Z}} annule toute son action, et vous voyez à qui appartient chaque étape. Dans la fenêtre, il ne peut pas ouvrir de fichiers : vous ouvrez la maquette, et il travaille avec celle qui est ouverte.

## Activer

Les assistants atteignent BimCraft par CadCraft Studio sur votre ordinateur ; le navigateur simple n'a pas d'accès.

1. Ouvrez {{ui:Settings}} et choisissez l'onglet **BimCraft**.
2. Sous **Assistants**, cochez **Autoriser les assistants IA et les scripts à utiliser BimCraft**.
3. **Lecture** est coché par défaut. Cochez aussi **Modifier la vue et dessiner** si l'assistant peut isoler et masquer des éléments et dessiner, et **Enregistrer** s'il peut enregistrer la maquette sous un nouveau fichier.
4. Connectez l'assistant dans Studio (Studio affiche l'adresse et les réglages à coller dans l'assistant).

## Pendant qu'un assistant est connecté

Une note en haut du panneau de droite indique quel assistant est connecté et ce qu'il peut faire. Cliquez sur {{ui:Disconnect}} pour mettre fin immédiatement à sa session ; il devra se reconnecter pour continuer.

**Activité**, sous **Assistants** dans les paramètres, liste chaque appel effectué par l'assistant, du plus récent au plus ancien, avec l'indication de réussite.

:::tip
Demandez en langage courant, par exemple « isole les murs extérieurs du niveau 1 », « quelles portes n'ont pas de degré coupe-feu ? » ou « dessine une pièce de 6 sur 4 mètres au niveau 1, avec une porte dans le mur sud ». L'assistant trouve les éléments et les affiche dans votre vue, ou il les dessine.
:::

## Sans fenêtre : scripts et ligne de commande

Les mêmes outils de dessin fonctionnent sur des fichiers IFC placés dans les dossiers que vous indiquez, sans fenêtre ouverte : le serveur MCP et la ligne de commande de CadCraft peuvent créer un nouveau bâtiment ou ouvrir un fichier IFC, le décrire, ajouter des murs, portes, fenêtres, dalles, niveaux, trames, poteaux, poutres, semelles, pieux, escaliers, toitures, fondations, murs-rideaux, rampes, garde-corps, tronçons de tuyauterie et de gaines, et équipements, puis annuler et l'enregistrer comme nouveau fichier `.ifc`. Chaque outil prend les mêmes arguments dans la fenêtre et sans fenêtre ; le seul ajout est `doc`, le modèle sur lequel il travaille. Quatre autres outils servent aux scripts : `ifc_batch` exécute jusqu'à 200 étapes de modification en une seule (tout ou rien : une seule annulation reprend tout le lot, et une étape refusée annule le reste et indique son nom) ; `ifc_describe` liste les niveaux et chaque mur avec ses portes et fenêtres ; `ifc_render_png` écrit une image de contrôle en aplat (sans matériaux, textures ni ombres) sans fenêtre ; `usd_export` écrit `.usda`, `.usdc` ou `.usdz`. En ligne de commande, `cadcraft bim script.json --from model.ifc -o out.ifc` exécute un script d'étapes, et `--usd`, `--png` et `--plan` écrivent un fichier USD, une image ou un plan à partir de la même exécution. Vous décidez quels dossiers il peut utiliser et s'il peut modifier ou enregistrer quoi que ce soit.

## Depuis un script de la page : `window.bimcraftControl`

La page porte les mêmes outils sous `window.bimcraftControl`, le canal qu'utilise Studio. Un script que vous lancez dans la console du navigateur (ou un favori de votre cru) peut l'appeler une fois les assistants activés dans les paramètres ; tant qu'ils sont désactivés, il refuse chaque appel. Il prend les mêmes messages qu'un assistant envoie (JSON-RPC 2.0) :

```
const ask = (method, params) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: 1, method, params }, 'my-script');
const { result } = await ask('tools/list', {});
await ask('tools/call', { name: 'columns_add', arguments: { points: [[0, 0], [6000, 0]], width: 400 } });
```

- `tools/list` est le contrat de la version que vous utilisez : le nom de chaque outil, ce qu'il fait et les arguments qu'il prend. Lisez-le au démarrage du script plutôt que de garder une copie, car les outils s'ajoutent d'une version à l'autre. Les mêmes noms et arguments fonctionnent dans le serveur MCP et la ligne de commande de CadCraft.
- Ce que les autorisations permettent est le même que pour un assistant : **Lecture**, **Modifier la vue et dessiner**, **Enregistrer**, **Exporter**.
- Chaque appel est une étape dans **{{ui:Changes}}**, nommée « Assistant : … », et il est listé dans **Activité**.
- Les unités sont en millimètres ; les points sont `[x, y]` dans le plan du niveau, hauteurs au-dessus du niveau.

## Désactiver

Décochez **Autoriser les assistants IA et les scripts à utiliser BimCraft**. Chaque assistant est déconnecté immédiatement, et le réglage est conservé pour la prochaine fois.

## Commencer par ce qu'il peut faire, et les longs travaux

Avant de commencer, un assistant connecté par Studio peut demander un aperçu : quelles applications sont ouvertes et acceptent des assistants, ce que vous avez autorisé dans chacune, ce que lisent, modifient, enregistrent ou exportent les outils de chaque application (une ligne pour chacun), lesquels se contentent de vérifier, les unités de l'application, les parcours prêts à l'emploi qui vont avec, et les outils qui se combinent (par exemple : essayer une modification avec un aperçu, puis lancer une vérification). Cet aperçu est construit à partir de ce que les applications et vos modules autorisés proposent à l'instant ; il n'est donc jamais périmé.

L'assistant est aussi informé lorsque cette liste change. Quand vous ouvrez une application, activez ou désactivez des assistants, modifiez ce qui est autorisé, ou autorisez ou retirez les outils d'un module complémentaire, un assistant connecté avec la commande de connexion de Studio en est averti en quelques secondes et demande lui-même la nouvelle liste. Celui qui se connecte par adresse et jeton voit le changement la prochaine fois qu'il la demande.

Les longs travaux indiquent leur avancement et peuvent être arrêtés. Lorsqu'un assistant cesse d'attendre un long appel, Studio cesse aussi d'attendre et demande à l'application de s'arrêter. Une modification déjà en cours est terminée, jamais laissée à moitié, de sorte qu'elle reste une étape que vous pouvez annuler. Les notes d'avancement parviennent aux assistants qui utilisent le serveur de ligne de commande ; par Studio, ce n'est pas encore le cas.

## Voir aussi

- [Recettes pour assistants IA](common:assistants-recipes) : exemples détaillés, chacun avec les outils qu'il appelle.
- [Trouver des éléments par classe, nom ou propriété](topic:find)
- [Masquer, isoler et rendre transparents des éléments](topic:hide-and-isolate)
- [Paramètres de BimCraft](topic:settings)
