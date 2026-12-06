---
title: Ajouter un moteur de rendu avec un module complémentaire
summary: Ce qu'un module complémentaire peut ajouter à la liste Engine de la boîte de dialogue Rendu, l'autorisation nécessaire pour lancer un logiciel, et ce que Studio vérifie et demande.
keywords: module complémentaire, addon, moteur, moteur de rendu, développeur, engine.run, autorisation, logiciel, script, signé, studio, api
from: 01735b92
---

Un module complémentaire (Paramètres › Modules complémentaires) peut ajouter un moteur à la liste Engine de {{ui:Render}} (Rendu). Pour les auteurs de modules, [Écrire un module complémentaire pour BimCraft](topic:addon-api) indique où l'API est décrite ; en bref :

- Le module enregistre un moteur avec un identifiant qui commence par le sien, un nom, des réglages facultatifs, et **soit** un logiciel à lancer **soit** une fonction en JavaScript qui dessine l'image.
- Un moteur qui lance un logiciel exige l'autorisation **`engine.run`**, affichée avant l'installation et dans les paramètres. Il ne fonctionne que dans Studio ; dans le navigateur, il apparaît comme un fichier à enregistrer.
- Le module nomme le logiciel (un simple nom de fichier, jamais un interpréteur de commandes), un script qui se trouve **à l'intérieur du module signé**, et des arguments faits d'espaces réservés et de mots simples. Studio trouve le logiciel, ou vous demande de le désigner une fois.
- La première fois qu'un module lance un logiciel, **Studio vous le demande dans sa propre boîte de dialogue** : quel module, quel logiciel, et le fait qu'un script peut faire tout ce que le logiciel peut faire. N'autorisez cela que pour un module de confiance. Votre réponse est mémorisée pour ce module et ce logiciel.
- Le paquet (la scène en USD et un fichier de réglages, avec le fichier glTF lorsque le module le demande) et le script du module sont placés dans un dossier temporaire neuf, le logiciel s'y exécute, et l'image revient marquée du nom du moteur du module.

:::note
Les modules complémentaires ne peuvent ajouter des moteurs de rendu qu'à partir de l'API de modules 1.4. Un exemple détaillé pour un moteur de rendu libre en ligne de commande figure dans son propre dépôt ; il n'a pas encore été exécuté dans ce moteur.
:::
