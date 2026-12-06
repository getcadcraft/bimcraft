---
title: Raccorder tuyaux et gaines aux équipements
summary: Commencez ou terminez un tuyau ou une gaine sur un port pour qu'il prenne la dimension et le système du port et reste fixé à lui, puis vérifiez les raccordements : ports ouverts, incompatibilités de dimension et de système, tronçons sans source.
keywords: mep, raccorder, raccordement, raccordements, port, ports, port ouvert, dimension incompatible, système incompatible, source, vérifier les raccordements, fixé, suivre, déplacer un équipement, ifcrelconnectsports, coordination
from: 6e37ca65
---

## Ce que vous allez faire

Reliez les tronçons aux équipements pour que la maquette forme un seul système raccordé : la sortie d'une pompe au tuyau qui en part, le col d'une bouche à sa gaine de branchement. Laissez ensuite BimCraft lister ce qui n'est pas relié.

## Dessiner à partir d'un port

1. Choisissez {{ui:Pipe}} ou {{ui:Duct}}.
2. Placez le pointeur sur un port d'un équipement (les petits cercles ; un port ouvert est dessiné dans la couleur d'avertissement). Le pointeur s'y accroche et indique **on a port** (sur un port).
3. Cliquez : le tronçon part à la hauteur du port et **prend sa dimension et son système** (un tuyau prend aussi le matériau habituel du système). La ligne d'état indique ce qu'il a pris.
4. Dessinez normalement. Terminer un tronçon sur un autre port fixe aussi cette extrémité.

L'extrémité d'un tronçon sur un port lui est **fixée** : déplacez ou tournez l'équipement (dans Propriétés), et l'extrémité du tronçon le suit ; modifiez le tronçon, et cette extrémité reste sur le port. Lorsqu'un réseau de gaines a été tracé depuis l'équipement, le reste suit : les angles de la gaine principale restent d'équerre, les tronçons de la principale bougent ensemble, et les branches qui reposent sur la principale les suivent, avec un petit décrochement placé dans une branche là où un diffuseur doit rester en place. Lorsque l'étirement des branches ne peut pas garder chaque branche raccordée (un déplacement latéral plus grand que ce qu'une branche peut absorber, une branche devenue trop courte pour ses raccords, ou un déplacement au-delà d'un té), le réseau de gaines entre l'équipement et ses diffuseurs est tracé à nouveau avec le même traceur que Tracer les gaines automatiquement. Les dimensions, le système, l'isolation et les autres réglages de chaque tronçon sont conservés ; la ligne d'état indique que le réseau a été retracé, et une seule annulation remet ensemble le déplacement et les anciens tracés. Si aucun tracé ne peut être trouvé, le déplacement a tout de même lieu et les gaines restent raccordées autant que possible ; la ligne d'état nomme chaque branche laissée ouverte et la raison, et Vérifier les raccordements liste les mêmes extrémités ouvertes avec la raison. Si même cela laissait une branche trop courte pour ses raccords, le déplacement est refusé et rien ne change. Les gaines ne sont retracées que lorsque tout le réseau n'a qu'une seule source ; les tuyaux et les tronçons dessinés à la main, avec leurs propres extrémités ouvertes, suivent comme auparavant.

## Vérifier les raccordements

Ouvrez {{ui:Build}} et cliquez sur {{ui:Check connections}}. La liste sous la barre affiche :

| Ligne | Ce que cela signifie |
|---|---|
| Un port n'est pas raccordé | Un équipement a un raccord auquel rien n'est dessiné |
| Rien à son extrémité | Un tronçon se termine dans le vide |
| Ports raccordés de dimensions différentes | Un tronçon d'une dimension rencontre un port ou un tronçon d'une autre, sans réduction (dimension nominale d'un tuyau, forme et côtés d'une gaine) |
| Ports raccordés de systèmes différents | Par exemple une gaine de reprise sur un diffuseur de soufflage |
| Un tuyau raccordé à une gaine | Deux raccords de natures différentes se rencontrent |
| Aucun équipement de son réseau ne l'alimente | Rien de ce à quoi un tronçon est raccordé, aussi loin que ce soit, n'a de sortie. Les évacuations, eaux pluviales et ventilations ne sont pas soumises à cette vérification : leur eau provient des appareils |
| Fixé à un port d'équipement qui n'est plus dans la maquette | L'équipement a été supprimé ; redessinez l'extrémité ou supprimez le tronçon |

Les erreurs viennent en premier. Cliquez sur une ligne pour choisir ce qu'elle désigne. {{ui:Close}} masque la liste. La vérification lit la maquette telle qu'elle est dessinée : elle contrôle les raccordements et les dimensions, jamais les débits, les pressions ni l'équilibrage.
