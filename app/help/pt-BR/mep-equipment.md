---
title: Equipamentos MEP com conexões
summary: Posicione unidades de tratamento de ar genéricas, ventiladores, bombas, caldeiras, aquecedores de água, unidades terminais, difusores, grelhas e reservatórios, dimensionados pelos valores que você digita, cada um com as conexões de tubulação e de duto às quais outros trechos se unem.
keywords: caldeira de parede, caldeira mural, caldeira combinada, coletor, distribuidor, coletor de piso radiante, construir 3d a partir de desenho, desenho do cadcraft, mep, equipamento, unidade de tratamento de ar, uta, ventilador, ventilador em linha, bomba, caldeira, aquecedor de água, unidade terminal, vav, difusor, grelha, registro, reservatório, conexão, bocal, tamanho do pescoço, hvac, hidrossanitário, mecânico, ifc, ifcpump, ifcairterminal, ifcunitaryequipment
from: 36e09d1c
---

## O que você vai fazer

Coloque o equipamento nas extremidades das suas tubulações e dutos. Cada peça é uma forma genérica dimensionada pelos valores que você digita, com as suas conexões como **conexões**: onde uma tubulação ou duto se une a ela, qual sistema, em que sentido o fluxo vai e qual o tamanho. Tubulações e dutos desenhados a partir de uma conexão assumem o seu tamanho e o seu sistema e ficam presos a ela: veja [Conecte tubulações e dutos a equipamentos](topic:mep-connections).

:::note
Isto é um auxílio de desenho e de coordenação, dimensionado por um engenheiro. O equipamento não é um produto de fabricante: não há capacidades, pesos nem tamanhos de conexão de fabricante. Traga o modelo de um fabricante do seu programa MEP como IFC quando precisar.
:::

## Posicione uma peça

1. Ative {{ui:Desenhar}}, abra {{ui:Build}} e escolha {{ui:Equipamentos}}.
2. Na barra, escolha o tipo e digite os seus tamanhos. Cada tipo pede os seus próprios:

| Tipo | Você digita | Suas conexões |
|---|---|---|
| Unidade de tratamento de ar | comprimento, largura, altura; aberturas de insuflamento e de retorno; tamanho e sistema da tubulação da serpentina; tamanho do dreno de condensado | duto de insuflamento de saída, duto de retorno de entrada, entrada e saída da serpentina, dreno de condensado |
| Ventilador em linha | diâmetro, comprimento, sistema | entrada e saída de duto |
| Bomba | tamanho da tubulação, sistema | entrada e saída |
| Caldeira | comprimento, largura, altura, tamanho da tubulação, tamanho do gás, diâmetro da chaminé | saída de ida e entrada de retorno de aquecimento, entrada de gás, saída da chaminé |
| Aquecedor de água | diâmetro, altura, tamanho da tubulação, gás ou elétrico | entrada de água fria, saída de água quente (e entrada de gás e chaminé quando queima gás) |
| Unidade terminal | comprimento, largura, altura, entrada redonda, largura e altura da saída | entrada e saída de ar de insuflamento |
| Difusor | face, pescoço, sistema | o seu pescoço (entrada de ar) |
| Grelha | largura e altura da face, largura e altura do pescoço, sistema | o seu pescoço (saída de ar para o duto de retorno ou de exaustão) |
| Reservatório | diâmetro, altura, tamanho da tubulação, sistema | entrada no topo, saída perto do fundo |
| Radiador | comprimento, altura, profundidade, tamanho da tubulação, sistema | ida no topo de uma extremidade, retorno na base da outra |
| Convector / aquecedor de painel | comprimento, altura, profundidade, tamanho da tubulação, sistema | ida em uma extremidade, retorno na outra |
| Família do fabricante | a família (veja [Padrões de tubulação, válvulas, registros e famílias de fabricantes](topic:pipe-specs)) | as conexões que a sua família recebeu |

3. Defina **Em**, a altura da base dele acima do nível. A altura de um difusor ou de uma grelha é a sua face: digite a altura do forro.
4. Digite uma **Etiqueta** se quiser uma (`AHU-1`); a próxima peça do mesmo tipo recebe o próximo número.
5. Mova o ponteiro sobre a planta: a área ocupada e as suas conexões o acompanham. Pressione {{key:R}} para girá-lo em 90°, depois clique onde ele vai.

Os tamanhos de tubulação são de tubo de aço (ASME B36.10M). Uma tubulação desenhada a partir de uma bomba de outro material assume o mesmo diâmetro nominal no próprio material.

## Caldeira de parede e coletor

**Caldeira de parede:** uma caldeira que pendura na parede. A sua parte de trás é a face da parede (gire-a para que a parte de trás fique contra a parede); ela começa 1200 mm acima do nível (altere a Altura) e tem ida, retorno, gás, entrada de água fria, saída de água quente e uma chaminé no alto, todos conectados como qualquer conexão. É uma IfcBoiler do tipo WATER com o tipo de objeto "Caldeira de parede". **Coletor:** um distribuidor com uma barra de ida e uma barra de retorno, de 2 a 12 pares de saída, e uma ida e um retorno principais em uma extremidade; as saídas se chamam flow-1, return-1 e assim por diante. É uma IfcPipeFitting do tipo JUNCTION com o tipo de objeto "Coletor", a classe que a junta refnet usa. Ambos são genéricos, dimensionados por valores digitados; o engenheiro decide a unidade real. Cada equipamento, esses dois inclusive, é listado em Tabelas, Equipamentos MEP.

## Construa em 3D a partir de um desenho do CadCraft

Na faixa de opções MEP, **Construir em 3D a partir do desenho** lê um desenho feito com o complemento de desenho MEP do CadCraft (um DXF, ou uma lista JSON dos seus registros) e posiciona os seus equipamentos (radiador, caldeira, caldeira de parede, coletor, fan coil, unidade de tratamento de ar, resfriador, reservatório, difusores, grelhas, registros) e os seus trechos de tubulação e de duto no nível atual, em uma única etapa de {{ui:Desfazer}}. Os trechos assumem a altura que o desenho guardou, senão as alturas digitadas no diálogo (dutos 2700 mm, tubulações 300 mm); as extremidades de trecho que estavam em uma conexão de equipamento são unidas a essa conexão. O diálogo lista o que foi deixado de fora e por quê: trocadores de calor (sem equivalente aqui), refrigerantes e os seus próprios serviços (sem sistema), e símbolos de válvula ou registro em linha. Verifique o resultado: é um auxílio de desenho.

## Altere ou remova

Selecione-o na planta ou na vista 3D. **Propriedades** mostra cada tamanho que você digitou, a sua etiqueta, X, Y, altura e giro, e cada conexão: o seu tamanho, sistema, em que sentido o fluxo vai, e se algo está conectado. Cada alteração é uma etapa de {{ui:Desfazer}}; os trechos presos às suas conexões se movem com ele. {{key:Delete}} o remove; os trechos que estavam presos a ele permanecem, e a verificação de Conexões os lista.

## No arquivo IFC

Cada tipo é salvo com a sua classe IFC: IfcUnitaryEquipment (unidade de tratamento de ar), IfcFan (ventilador), IfcPump (bomba), IfcBoiler (caldeira; um aquecedor de água é uma IfcBoiler do tipo água com o tipo de objeto "Aquecedor de água"), IfcAirTerminalBox (unidade terminal), IfcAirTerminal (difusor, grelha) e IfcTank (reservatório), com um tipo compartilhado por cada peça do mesmo tipo e tamanhos. Arquivos IFC2X3 recebem IfcEnergyConversionDevice, IfcFlowMovingDevice, IfcFlowController, IfcFlowTerminal e IfcFlowStorageDevice com os tipos correspondentes. Cada conexão é um IfcDistributionPort posicionado onde a ligação está, voltado para fora, com o seu sentido de fluxo e o seu sistema; outros programas leem qual trecho se liga a qual conexão. A peça se une ao sistema de cada uma das suas conexões e carrega os conjuntos de itens da biblioteca que cada item posicionado tem.
