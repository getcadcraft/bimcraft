---
title: A planta elétrica
summary: Posicione tomadas, interruptores, luzes, sensores, caixas de passagem e quadros na planta com os mesmos símbolos do complemento Elétrica do CadCraft, ligue interruptores às luzes que eles acendem e liste dispositivos e circuitos nas tabelas.
keywords: elétrica, planta elétrica, tomada, ponto de tomada, tomada dupla, interruptor, three-way, paralelo, dimmer, luz, luminária de teto, luz embutida, spot, sensor de presença, caixa de passagem, quadro, quadro de distribuição, circuito, carga, watts, amperes, retorno do interruptor, tabela de dispositivos, tabela de quadro
from: 1cd8debd
---

## O que você vai fazer

Desenhe a planta elétrica da casa no modelo: tomadas, interruptores e quadros nas paredes, luzes e sensores no forro. Cada dispositivo é um elemento elétrico real no arquivo IFC, com a sua etiqueta, circuito e carga, e os interruptores lembram as luzes que acendem.

## Posicione dispositivos

1. Em um nível, abra {{ui:Build}} e escolha {{ui:Elétrica}}.
2. Escolha o dispositivo: tomadas (força, dados, telefone, áudio e vídeo), interruptores e sensores (um termostato e um temporizador também), luzes, detectores e alarmes, uma caixa de passagem, um quadro ou um subquadro.
3. Digite um **Circuito** se você souber (qualquer nome: 1, 2, A-3). Deixe **Altura de montagem** em branco para a altura usual daquele dispositivo.
4. Clique na planta. Tomadas, interruptores e quadros vão na face da parede mais próxima, voltados para dentro do ambiente; luzes, sensores e caixas de passagem vão no forro, onde você clicar.

Os dispositivos recebem etiqueta ao serem posicionados: **R** para tomadas, **S** para interruptores, **L** para luzes, **M** para sensores de presença, **J** para caixas de passagem, **P** para quadros. Dispositivos em uma parede se movem com ela quando você move a parede.

Prefere procurar por imagem? Abra a **Paleta de símbolos** a partir de {{ui:Build}} para encontrar um dispositivo pelo nome, marcar os que você usa e posicioná-lo com um clique: veja [A paleta de símbolos](topic:symbol-palette).

## Ligue interruptores às luzes

1. Escolha um interruptor (ou um sensor de presença) e clique em **Ligar luzes** em **{{ui:Propriedades}}**.
2. Clique em cada luz que ele acende. Clique em uma luz já ligada de novo para desligá-la.
3. Pressione {{key:Enter}} ou clique em **Concluir**.

A planta desenha uma curva tracejada do interruptor até cada uma das suas luzes. As **Propriedades** de uma luz mostram quais interruptores a acendem.

## O ambiente em que um dispositivo está

Cada dispositivo sabe em qual ambiente está. Um dispositivo na parede está no ambiente para o qual ela está voltada; um dispositivo no forro está no ambiente sobre o qual ele está. Propriedades mostra **Ambiente**, e a tabela **Dispositivos elétricos** tem uma coluna **Ambiente** (número e nome, como 101 Cozinha).

Ele fica sempre atualizado: renomeie ou renumere o ambiente, mova o dispositivo, ou mova uma parede, e o ambiente acompanha no mesmo passo. Um dispositivo na face externa de um edifício, ou em um espaço que não é um ambiente, informa que não está em um ambiente.

O ambiente também é gravado no arquivo, no conjunto de propriedades do dispositivo `CadCraft_Location` (Room, RoomNumber, RoomName), para que Localizar, Colorir por propriedade e uma tabela de etiquetas possam usá-lo, e outro programa também. Os símbolos da planta e os elementos ligados a um símbolo recebem o mesmo conjunto; veja [Paleta de símbolos](topic:symbol-palette).

## Deixe o seu assistente posicioná-los

Com um assistente conectado (Configurações › Assistentes, com edições permitidas), você pode pedir dispositivos com palavras: "coloque uma tomada dupla a cada 2 m ao longo das paredes da sala, a 300 mm do piso, no circuito 3", ou "adicione uma luz de teto com o interruptor perto da porta". O assistente usa cinco ferramentas: `devices_add`, `device_change`, `lights_set`, `devices_delete` e `devices_list`. Elas criam os mesmos dispositivos que a ferramenta Elétrica cria, nas mesmas paredes e com as mesmas etiquetas, circuitos, cargas e alturas, e cada chamada é um passo de desfazer.

Um dispositivo nunca recebe um tipo que a ferramenta Elétrica não tem: um tipo desconhecido é recusado, e o assistente recebe a lista. Uma tomada ou um interruptor deve ficar a menos de 600 mm de uma face de parede, como um clique, ou a chamada é recusada e nada é posicionado. As alturas padrão são em milímetros: 300 para tomadas, 1100 para interruptores; um dispositivo de teto fica pendurado do forro.

## Altere e liste

Escolha um dispositivo para alterar a sua etiqueta, circuito, carga (watts) e altura de montagem. Escolha vários para colocá-los todos no mesmo circuito de uma vez. Pressione {{key:Delete}} para remover um; uma luz excluída é retirada dos seus interruptores.

Um circuito pode ser mais que um rótulo: ele pode pertencer a um quadro, com um disjuntor e um cabo, e ser verificado quanto a carga e queda de tensão. Veja [Circuitos, a tabela do quadro e a queda de tensão](topic:electrical-circuits). Se as suas paredes estiverem em um modelo vinculado, veja [Use os ambientes e paredes de um modelo vinculado](topic:linked-models-for-services).

Em {{ui:Tabelas}}, escolha **Dispositivos elétricos** para cada dispositivo, com o seu nível, circuito, carga, altura e as luzes que cada interruptor acende, ou **Circuitos** para os dispositivos de cada circuito, a carga total e a corrente. As duas também estão na folha de tabelas do conjunto de desenhos: veja [Elevações, cortes e folhas](topic:sheets).

:::note
As alturas de montagem e as cargas são valores padrão de planejamento (uma tomada a 16" de altura e 200 W, um interruptor a 48", uma luz de teto de 60 W), não um projeto: o eletricista ou o engenheiro dimensiona os circuitos e verifica o código.
:::

:::tip
Os símbolos são os que o complemento Elétrica do CadCraft desenha nos planos de instalação, então uma planta de qualquer um dos dois aplicativos se lê do mesmo jeito.
:::
