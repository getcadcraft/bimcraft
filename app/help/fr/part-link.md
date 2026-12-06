---
title: Envoyer un élément vers PartCraft ou ModelCraft, puis le reprendre
summary: Choisissez un support, une console, un garde-corps ou un équipement, concevez-le dans PartCraft ou ModelCraft avec le bâtiment autour, et acceptez la nouvelle forme dans la maquette.
keywords: partcraft, modelcraft, pièce, extrusion, solide, csg, envoyer, lien, élément, support, console, clôture, garde-corps, équipement, conception, aller-retour, accepter, modifié, liens de pièces
from: 2c329bbe
---

## Ce que vous allez faire

Concevez un élément du bâtiment dans une autre application : envoyez-le vers PartCraft (couper, ajouter, percer, redimensionner) ou ModelCraft (pousser, tirer, dessiner dessus), modifiez-le là-bas, et ramenez la nouvelle forme dans la maquette.

## Étapes

1. Choisissez un élément dans la maquette : un élément générique, un équipement, un poteau, une poutre, un garde-corps ou un meuble.
2. Choisissez {{ui:Part links}} dans la barre d'outils, puis {{ui:Send to PartCraft}} ou {{ui:Send to ModelCraft}}. L'application s'ouvre dans un nouvel onglet avec l'élément à l'intérieur (une pièce dans PartCraft, un groupe dans ModelCraft). Les éléments situés à moins de 3 m sont dessinés en gris à côté, pour que vous le conceviez en place. Ils ne peuvent pas y être modifiés.
3. Modifiez-le là-bas, puis choisissez {{ui:File}} › {{ui:Export}} › {{ui:Save back to BimCraft}} dans cette application. Vous pouvez renvoyer autant de fois que vous le voulez.
4. De retour dans BimCraft, le bouton {{ui:Part links}} affiche un compteur, et la fiche liste l'élément comme {{ui:Changed in PartCraft}} (ou {{ui:Changed in ModelCraft}}) avec la variation de dimension et de volume décrite en mots.
5. Choisissez {{ui:Show}} pour le regarder, puis {{ui:Accept}} pour donner à l'élément la nouvelle forme, ou {{ui:Keep mine}} pour le laisser tel qu'il était.

## Ce que vous devez voir

- Accepter est une seule étape d'annulation. L'élément garde sa place, son GlobalId, son type, son matériau et ses propriétés. Seul son volume est remplacé.
- L'élément reçoit un ensemble de propriétés {{ui:CadCraft_PartLink}} avec le lien, son statut et la révision.
- {{ui:Send again}} ouvre une fois de plus le même élément, sur le même lien, dans l'application d'où il est revenu en dernier.

## Bon à savoir

- Les murs, dalles, toitures, portes, fenêtres, escaliers, rampes et espaces sont dessinés par les outils de construction à partir d'un contour, et reconstruits après chaque modification. Un volume venu d'une autre application serait écrasé ; ces éléments sont donc refusés, avec la raison.
- La forme revient sous forme de solides propres à IFC lorsque c'en est une. Une pièce faite dans PartCraft à partir d'un élément droit, avec des extrusions et des trous, revient sous forme d'extrusion avec chaque détail ajouté ou découpé ({{ui:CSG}}). Une forme qui est un seul prisme droit, venant de l'une ou l'autre application, revient sous forme d'une seule extrusion ({{ui:SweptSolid}}). Tout le reste (congés, formes courbes ou sculptées) revient sous forme de maillage (une tessellation IFC). La ligne d'état après {{ui:Accept}} indique laquelle.
- BimCraft vérifie que les solides reconstruisent la forme envoyée (volume et dimensions). Si ce n'est pas le cas, il écrit le maillage à la place et le signale.
- Les congés, les répétitions et le reste de l'historique de la pièce restent dans PartCraft.
- Si l'élément a changé dans la maquette après l'envoi, la fiche le signale avant que vous acceptiez : accepter remplace ces modifications.
- Rien n'est téléversé. Les deux applications sont des pages d'un même site et se transmettent l'élément dans ce navigateur. Les deux doivent être ouvertes dans le même navigateur.
- L'élément doit se refermer en un solide dans PartCraft. Un élément dont la forme présente de grands vides ouverts est refusé là-bas, avec le nombre d'arêtes ouvertes.
- Pour accepter, rendez active la maquette qui contient l'élément.
