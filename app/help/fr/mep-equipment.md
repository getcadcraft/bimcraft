---
title: Équipements CVC et plomberie avec ports
summary: Placez des centrales de traitement d'air, ventilateurs, pompes, chaudières, chauffe-eau, unités terminales, diffuseurs, grilles et réservoirs génériques, dimensionnés par les valeurs que vous saisissez, chacun avec les raccords de tuyauterie et de gaines auxquels d'autres tronçons se joignent.
keywords: chaudière murale, chaudière suspendue, chaudière à condensation, collecteur, distributeur, collecteur de plancher chauffant, construire en 3D à partir d'un dessin, dessin cadcraft, mep, équipement, centrale de traitement d'air, cta, ventilateur, ventilateur en ligne, pompe, chaudière, chauffe-eau, unité terminale, vav, diffuseur, grille, bouche, réservoir, port, ports, raccord, piquage, dimension de col, cvc, plomberie, mécanique, ifc, ifcpump, ifcairterminal, ifcunitaryequipment
from: 36e09d1c
---

## Ce que vous allez faire

Placez les équipements aux extrémités de vos tuyaux et gaines. Chaque pièce est une forme générique dimensionnée par les valeurs que vous saisissez, dont les raccords sont des **ports** : l'endroit où un tuyau ou une gaine s'y joint, le système, le sens de l'écoulement et la dimension. Les tuyaux et gaines dessinés depuis un port prennent sa dimension et son système, et restent fixés à lui : voir [Raccorder tuyaux et gaines aux équipements](topic:mep-connections).

:::note
C'est une aide au dessin et à la coordination, dimensionnée par un ingénieur. L'équipement n'est pas un produit d'un fabricant : pas de capacités, de poids ni de dimensions de raccord propres à un constructeur. Apportez le modèle d'un fabricant depuis votre logiciel MEP en IFC lorsque vous en avez besoin.
:::

## Placer une pièce

1. Activez {{ui:Draw}}, ouvrez {{ui:Build}} et choisissez {{ui:Equipment}}.
2. Dans la barre, choisissez le genre et saisissez ses dimensions. Chaque genre demande les siennes :

| Genre | Vous saisissez | Ses ports |
|---|---|---|
| Centrale de traitement d'air | longueur, largeur, hauteur ; ouvertures de soufflage et de reprise ; dimension du tuyau de batterie et système ; dimension de l'évacuation des condensats | gaine de soufflage en sortie, gaine de reprise en entrée, batterie en entrée et en sortie, évacuation des condensats |
| Ventilateur en ligne | diamètre, longueur, système | gaine en entrée et en sortie |
| Pompe | dimension du tuyau, système | aspiration et refoulement |
| Chaudière | longueur, largeur, hauteur, dimension du tuyau, dimension du gaz, diamètre du conduit de fumée | départ chauffage en sortie et retour en entrée, gaz en entrée, fumées en sortie |
| Chauffe-eau | diamètre, hauteur, dimension du tuyau, gaz ou électrique | eau froide en entrée, eau chaude en sortie (et gaz en entrée ainsi qu'un conduit de fumée s'il brûle du gaz) |
| Unité terminale | longueur, largeur, hauteur, entrée ronde, largeur et hauteur de sortie | air de soufflage en entrée et en sortie |
| Diffuseur | face, col, système | son col (air en entrée) |
| Grille | largeur et hauteur de face, largeur et hauteur de col, système | son col (air en sortie vers la gaine de reprise ou d'extraction) |
| Réservoir | diamètre, hauteur, dimension du tuyau, système | entrée en haut, sortie près du bas |
| Radiateur | longueur, hauteur, profondeur, dimension du tuyau, système | départ en entrée en haut d'une extrémité, retour en sortie en bas de l'autre |
| Convecteur / panneau rayonnant | longueur, hauteur, profondeur, dimension du tuyau, système | départ en entrée d'une extrémité, retour en sortie de l'autre |
| Famille du fabricant | la famille (voir [Spécifications des tuyaux, vannes, registres et familles des fabricants](topic:pipe-specs)) | les ports que lui a donnés sa famille |

3. Réglez **At**, la hauteur de la base au-dessus du niveau. La hauteur d'un diffuseur ou d'une grille est celle de sa face : saisissez la hauteur du plafond.
4. Saisissez un **Tag** si vous voulez un repère (`AHU-1`) ; la pièce suivante du même genre reçoit le numéro suivant.
5. Déplacez le pointeur sur le plan : l'encombrement et ses ports le suivent. Appuyez sur {{key:R}} pour le tourner de 90°. Cliquez à l'endroit où il va.

Les dimensions de tuyaux sont des dimensions de tubes en acier (ASME B36.10M). Un tuyau dessiné depuis une pompe dans un autre matériau prend la même dimension nominale dans son propre matériau.

## Chaudière murale et collecteur

**Chaudière murale :** une chaudière suspendue au mur. Son dos est la face du mur (tournez-la pour que le dos soit contre le mur) ; elle commence à 1200 mm au-dessus du niveau (modifiez Height) et possède un départ, un retour, du gaz, une entrée d'eau chaude sanitaire froide, une sortie d'eau chaude sanitaire chaude, et un conduit de fumée en haut, tous raccordés comme n'importe quel port. C'est une IfcBoiler de type WATER avec le type d'objet « Wall-hung boiler ». **Collecteur :** un distributeur avec une barre de départ et une barre de retour, de 2 à 12 paires de sorties, et un départ et un retour principaux à une extrémité ; les sorties sont nommées flow-1, return-1 et ainsi de suite. C'est une IfcPipeFitting de type JUNCTION avec le type d'objet « Manifold », la classe qu'utilise le raccord de réseau refnet. Les deux sont génériques, dimensionnés par des valeurs saisies ; l'ingénieur décide de l'unité réelle. Chaque équipement, ces deux compris, est listé dans Nomenclatures, Équipements MEP.

## Construire la 3D à partir d'un dessin CadCraft

Dans le ruban MEP, **Build 3D from drawing** lit un dessin réalisé avec le module de dessin MEP de CadCraft (un DXF, ou une liste JSON de ses enregistrements) et place ses équipements (radiateur, chaudière, chaudière murale, collecteur, ventilo-convecteur, centrale de traitement d'air, groupe froid, réservoir, diffuseurs, grilles, bouches) et ses tronçons de tuyauterie et de gaines sur le niveau courant, en une seule étape d'{{ui:Undo}}. Les tronçons prennent la hauteur enregistrée dans le dessin, sinon les hauteurs saisies dans la boîte de dialogue (gaines 2700 mm, tuyaux 300 mm) ; les extrémités de tronçon qui étaient sur un port d'équipement sont raccordées à ce port. La boîte de dialogue liste ce qui a été omis et pourquoi : échangeurs de chaleur (pas d'équivalent ici), fluides frigorigènes et vos propres réseaux (pas de système), et symboles de vannes ou de registres en ligne. Vérifiez le résultat : c'est une aide au dessin.

## Modifier ou retirer

Choisissez-la dans le plan ou dans la vue 3D. Propriétés affiche chaque dimension saisie, son repère, X, Y, la hauteur et la rotation, et chaque port : sa dimension, son système, le sens de l'écoulement, et si quelque chose y est raccordé. Chaque modification est une étape d'{{ui:Undo}} ; les tronçons fixés à ses ports le suivent. {{key:Delete}} la supprime ; les tronçons qui lui étaient fixés restent, et la vérification des raccordements les liste.

## Dans le fichier IFC

Chaque genre est enregistré sous sa classe IFC : IfcUnitaryEquipment (centrale de traitement d'air), IfcFan (ventilateur), IfcPump (pompe), IfcBoiler (chaudière ; un chauffe-eau est une IfcBoiler de type water avec le type d'objet « Water heater »), IfcAirTerminalBox (unité terminale), IfcAirTerminal (diffuseur, grille) et IfcTank (réservoir), avec un type partagé par chaque pièce du même genre et de mêmes dimensions. Les fichiers IFC2X3 reçoivent IfcEnergyConversionDevice, IfcFlowMovingDevice, IfcFlowController, IfcFlowTerminal et IfcFlowStorageDevice avec les types correspondants. Chaque port est un IfcDistributionPort placé à l'endroit du raccord, orienté vers l'extérieur, avec son sens d'écoulement et son système ; les autres logiciels lisent quel tronçon se raccorde à quel port. La pièce rejoint le système de chacun de ses ports, et porte les ensembles de données de bibliothèque que possède chaque élément de bibliothèque placé.
