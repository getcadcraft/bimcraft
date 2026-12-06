---
title: Exigences locales sous forme de jeux de règles
summary: Un jeu de règles peut contenir plus que des règles : la procédure d'approbation, le format de dépôt, les plans à remettre, les conventions de dessin et les notes standard d'un lieu.
keywords: jeu de règles, procédure d'approbation, format de dépôt, conventions de dessin, notes standard, notes générales, hauteur de texte, épaisseur de trait, nord, exigences locales, commune, pays, format de jeu
from: 3273ab61
---

## Ce que vous allez faire

Découvrez ce qu'exige votre lieu, et faites-le utiliser par BimCraft : les étapes pour obtenir un permis, ce qu'il faut remettre et dans quel format, l'aspect que doivent avoir les plans, et les notes standard à y mettre. Un seul jeu les contient, à côté des règles du bâtiment, et vous le choisissez une fois.

Un jeu est un guide. L'administration et le professionnel inscrit décident de ce qui est exigé. Chaque jeu indique son degré de fiabilité : **unchecked** (non vérifié, personne ne l'a confirmé), **draft** (brouillon, rédigé à partir de pages publiées, non encore relu par un professionnel) ou **reviewed** (relu). Un jeu d'exemple fictif affiche MADE-UP partout.

## Étapes

1. Ajoutez le module Réglementation du bâtiment et ouvrez {{ui:Settings}} › {{ui:Building regulations}}.
2. Cochez le jeu de votre lieu. Ouvrez-le : {{ui:Also holds}} liste ce qu'il contient.
3. Dans le dossier de permis, choisissez sa liste : les étapes, le format et les plans à remettre apparaissent. Voir [Le dossier de permis](topic:permit-package).
4. Dans une feuille, {{ui:Standard notes}} place les notes du jeu. Voir [Feuilles](topic:sheets).
5. Dans {{ui:Annotation sizes}}, {{ui:Use a regulation pack's sizes}} reprend les hauteurs de texte du jeu. Voir [Dessiner à taille réelle, annoter à l'échelle](topic:annotation-sizes).

## Ce que peut contenir un jeu

- **Procédure d'approbation :** les étapes dans l'ordre, qui fait chacune, ce qui est remis, les documents. Un montant ou un délai n'apparaît qu'avec la page dont il a été lu et la date de lecture.
- **Format de dépôt :** formats de feuille, orientation, formats de fichier, nombre d'exemplaires, noms de fichiers, champs du cartouche, et les plans (avec leurs échelles) et les formats papier qu'un dépôt exige. Un élément manquant est une remarque dans Problèmes, jamais un arrêt.
- **Conventions de dessin :** hauteurs de texte sur papier, épaisseurs de trait, un tableau de plumes, et des repères comme la flèche du nord ou une échelle graphique. Certains sont vérifiés comme règles.
- **Notes standard :** des notes par discipline, dans les propres termes du jeu, chacune avec son article.

## Bon à savoir

- Un jeu de ville s'appuie sur celui de son pays : ses propres étapes, plans et notes l'emportent, ceux du pays restent.
- Tout ce qui n'a pas été lu sur une page officielle est marqué comme exemple ou non vérifié dans le jeu et à l'endroit où il est affiché.
- Vous pouvez rédiger un jeu pour votre lieu et l'ajouter dans {{ui:Upload a regulations file}} ; il est toujours affiché comme le vôtre, jamais comme relu.

## Jeux pour le Royaume-Uni

Il existe un jeu pour chaque nation du Royaume-Uni, toutes marquées **unchecked** et rédigées à partir des documents publiés :

- **Angleterre :** Building Regulations (escaliers, portes, rampes et distance d'évacuation), et un second jeu pour les informations nationales exigées par la demande de permis d'urbanisme.
- **Pays de Galles :** Building Regulations (escaliers, portes, rampes et distance d'évacuation).
- **Écosse :** Building Standards (escaliers, portes et rampes, usage domestique).
- **Irlande du Nord :** Building Regulations (escaliers, portes, rampes et distance d'évacuation).

Cochez la nation où vous construisez sous {{ui:Building regulations}}. Le jeu d'urbanisme liste ce que doit contenir une demande ; il ne comporte aucune règle, de sorte que rien n'est vérifié par rapport à lui.

## Rédiger votre propre jeu

Un jeu est un seul fichier JSON : à qui et où il s'adresse, son degré de confiance (`review`), le document dont il est tiré (`source`, avec son adresse web et le jour où vous l'avez lu), et une liste de règles. Chaque règle a un `id`, un opérateur (`<=`, `>=` ou `between`), une unité, une valeur, un libellé et l'article dont elle provient. Une règle que BimCraft connaît garde son propre opérateur et son unité, et un jeu qui en écrit une autre est refusé, avec la raison. Un jeu ne contient jamais le texte d'une norme.

1. Rédigez le fichier, avec un article pour chaque règle.
2. Dans {{ui:Settings}} › {{ui:Building regulations}}, choisissez-le sous {{ui:Upload a regulations file}}. S'il est refusé, le message énumère chaque raison.
3. Il apparaît sous {{ui:Your pack}} ; cochez-le, ouvrez un modèle et lisez les vérifications dans le panneau Problèmes.

Chaque champ, chaque genre de règle avec un exemple, et la façon d'envoyer un jeu à la Bibliothèque se trouvent dans [Rédiger un jeu de règles et le tester](topic:write-a-regulation-pack).
