---
title: Ambientes e separadores de ambiente
summary: Escolha um ambiente para nomeá-lo e numerá-lo e ler a sua área, perímetro e volume. Desenhe um separador de ambiente onde dois ambientes se encontram sem parede entre eles.
keywords: limite de espaço, IfcRelSpaceBoundary, altura do ambiente, altura do forro, volume do ambiente, ambiente, ambientes, separador de ambiente, linha de separação, espaço, IfcSpace, nome, número, área, perímetro, volume, planta aberta, dividir um ambiente, cozinha e sala, não fechado
from: f0cff36c
---

## O que você vai fazer

Dê nome aos ambientes que as paredes formam, e divida um ambiente aberto em dois sem uma parede.

## Onde estão as ferramentas

- Layouts de faixa: {{ui:Arquitetura}} › **Ambiente e área** › {{ui:Ambiente}} e {{ui:Separador de ambiente}}.
- Layout clássico: a barra Desenhar › menu {{ui:Ambientes}}.
- Qualquer estilo de menu: os comandos se chamam Room e Room Separator; a paleta de comandos os encontra.

## Passos

1. Desenhe as paredes. Todo laço fechado de paredes já é um ambiente: o BimCraft o cria, o numera e lhe dá a sua área à medida que você desenha.
2. Escolha {{ui:Ambiente}}. Passe sobre a planta: o ambiente sob o ponteiro acende com a sua área, perímetro e volume.
3. Para nomear ambientes rapidamente, digite primeiro um {{ui:Nome}} e um {{ui:Número}} na linha, depois clique no ambiente. O número sobe um a cada ambiente seguinte (101, 102; A-09, A-10).
4. Ou simplesmente clique em um ambiente: ele é escolhido, e Propriedades tem o seu nome, número, área, perímetro, volume e a sua etiqueta.
5. Para dividir um ambiente aberto, escolha {{ui:Separador de ambiente}} e clique em dois pontos: de parede a parede, ou de parede a outro separador. Continue clicando para uma cadeia; Enter, Esc ou um clique duplo encerram.

## O que um separador faz

- Ele delimita ambientes como uma parede sem espessura. As áreas dos dois ambientes somam exatamente o ambiente que eles eram.
- O ambiente que contém o meio do antigo mantém o seu nome e número. O outro é novo.
- Um separador que para no vazio, sem tocar nada em uma das pontas, não divide nada. Estenda-o e ele passará a dividir.
- A parte de um separador que fica dentro de uma parede é ignorada, então você pode encaixar nas linhas de centro das paredes.
- Escolha um separador e pressione Delete para removê-lo: os dois ambientes voltam a ser um. Desfazer o recoloca.

## Se não há ambiente onde você clica

A linha de status informa isso: as paredes não fecham ali. Feche a lacuna, ou desenhe um separador atravessando-a. Nada é recusado; simplesmente ainda não há um ambiente fechado.

## No IFC

Um ambiente é um IfcSpace com o seu número (Name), o seu nome (LongName) e Qto_SpaceBaseQuantities: NetFloorArea, NetPerimeter, Height, FinishCeilingHeight, NetVolume. A sua altura é a altura do forro desenhado nele ({{ui:Build}} › {{ui:Forro}}) quando isso é menor que o nível, senão a altura até o nível acima; o volume é a área vezes essa altura. Altere ou exclua o forro e o ambiente acompanha.

Cada ambiente é ligado ao que o delimita por limites de espaço (IfcRelSpaceBoundary, chamados 1stLevel): um para cada parede ao longo da qual ele corre (marcado como EXTERNAL para uma parede na face externa da edificação, INTERNAL para uma parede interna), e um para o seu piso e o seu forro quando são desenhados. Cada um leva a face como geometria: a face da parede até a altura do ambiente, e o piso e o forro como o contorno do ambiente. Ferramentas de área e de energia leem estes dados. Um modelo salvo com um BimCraft mais antigo os recebe na próxima vez que algo naquele nível mudar.

Um separador de ambiente é um IfcVirtualElement, a entidade que o IFC tem para um limite que não é construído. Ele tem uma linha e nenhum corpo, então outro programa não lê nenhuma parede nele e não conta nada para ele.

## Não implementado

- Separadores curvos.
- Um ambiente que acompanha um forro inclinado: o volume é a área vezes uma altura.
- Limites de espaço para separadores de ambiente (VIRTUAL), e limites de segundo nível (faces de parede com as portas e janelas recortadas, divididas onde o outro lado muda).

Veja também [Etiquetas de ambientes e áreas](topic:room-and-area-tags), [Áreas e limites de área](topic:areas-and-area-boundaries).
