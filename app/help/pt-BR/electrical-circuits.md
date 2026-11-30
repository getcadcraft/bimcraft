---
title: Circuitos, a tabela do quadro e a queda de tensão
summary: Crie circuitos que pertencem a um quadro, cada um com o seu disjuntor, o seu cabo e os dispositivos que alimenta; leia a tabela do quadro que resulta deles; verifique a carga contra o disjuntor, a queda de tensão e a bitola do fio; e salve-os no arquivo IFC como objetos de circuito reais.
keywords: circuito, circuito elétrico, disjuntor, dispositivo de proteção, cabo, bitola, condutor, queda de tensão, ampacidade, capacidade de condução de corrente, tabela do quadro, quadro de distribuição, carga, amperes, fase, IfcDistributionCircuit, IfcProtectiveDevice, IfcCableSegment, cobre, alumínio, AWG, mm2
from: 657f9313
---

## O que você vai fazer

Transforme as etiquetas de circuito dos seus dispositivos em circuitos que possam ser verificados. Um circuito pertence a um quadro, tem um disjuntor e um cabo, e alimenta dispositivos. A partir disso, o BimCraft calcula a carga e a corrente de cada circuito, o comprimento do seu cabo e a tensão que sobra no seu último dispositivo, e lista os circuitos de um quadro como uma tabela.

Você precisa de um quadro no modelo: posicione um com {{ui:Build}}, {{ui:Elétrica}}, **Quadro**. Veja [A planta elétrica](topic:electrical-plan).

## Crie os circuitos

1. Abra a aba {{ui:Cálculos}} do painel direito e escolha {{ui:Circuitos}}.
2. Escolha o **Quadro**.
3. Clique em {{ui:Criar circuitos a partir das etiquetas dos dispositivos}}. Cada etiqueta de circuito que os seus dispositivos já trazem (a caixa **Circuito** da ferramenta Elétrica) se torna um circuito deste quadro, alimentando os dispositivos que a trazem. É um único passo: {{key:Mod+Z}} o desfaz.
4. Ou clique em {{ui:Adicionar um circuito}} para um vazio, e marque os seus dispositivos.

## Configure um circuito

Clique em um circuito na tabela. Abaixo da tabela você pode alterar:

- o seu **nome** e o seu **número** no quadro (a etiqueta de circuito dos dispositivos segue o número);
- a **corrente nominal do disjuntor** em amperes, os **polos** (3 polos é um circuito trifásico) e a **fase** em que está;
- a **tensão** (deixe em branco para a tensão usual dos seus dispositivos);
- o **condutor**: cobre ou alumínio, e a sua **bitola** em mm², como um calibre AWG (12 AWG, 1/0) ou em kcmil;
- o **comprimento do cabo**. Deixe em branco e o BimCraft o calcula a partir da planta: do quadro até o dispositivo mais próximo, depois até o próximo mais próximo, e assim por diante, medido em esquadro com a edificação e com as alturas dos dispositivos. Digite um comprimento para usar o seu.

Marque ou desmarque os dispositivos que o circuito alimenta. Um dispositivo está em um circuito de cada vez: marcá-lo aqui o tira do outro.

## Leia a tabela do quadro

A tabela é a tabela do quadro: número, circuito, disjuntor, carga em watts, corrente, fio, comprimento do cabo, queda de tensão e se passa. Embaixo dela está a carga em cada fase. {{ui:Salvar a tabela (CSV)}} salva cada coluna, com os polos, a fase, a tensão e o número de dispositivos também.

A tabela não é digitada: ela é lida dos circuitos. Mova um dispositivo para outro circuito, altere uma carga, ou mova uma tomada ao longo da sua parede, e a tabela acompanha.

## Verifique os circuitos

Clique em {{ui:Verificar}}. Cada circuito é verificado quanto a:

- **Carga.** A corrente dos seus dispositivos contra a corrente nominal do disjuntor.
- **Queda de tensão.** A queda no último dispositivo contra o limite (3 % para começar).
- **Bitola do fio contra o disjuntor.** Somente quando você informou uma tabela de capacidade (abaixo).

Os problemas são listados sob a tabela e no painel Problemas. Quando uma bitola maior seria aprovada, {{ui:Usar o tamanho proposto}} a altera em um único passo.

## Como os números são calculados

Nada aqui vem de tabelas de um código de instalações.

- **A resistência** vem do metal: cobre 1.7241e-8 Ω·m e alumínio 2.8264e-8 Ω·m a 20 °C (os valores padrão publicados), corrigidos para a temperatura do condutor que você define (75 °C para começar), sobre a seção nominal do condutor.
- **A corrente** é a carga dividida pela tensão em uma fase, e, em trifásico, dividida por √3 vezes a tensão de linha.
- **A queda de tensão** é 2 × corrente × comprimento × resistência por metro em uma fase (ida e volta), e √3 × corrente × comprimento × resistência por metro em trifásico. Cada dispositivo retira a sua corrente no ponto em que está ao longo do cabo, então um circuito com a carga distribuída cai menos do que um com tudo na extremidade. Um comprimento de cabo digitado coloca a carga inteira na sua extremidade.
- **As bitolas AWG** são calculadas a partir da própria definição do calibre, e as bitolas métricas são as seções nominais padrão.

A resistência é a de um condutor sólido do tamanho nominal. Um cabo encordoado tem alguns por cento a mais: defina o **Fator de resistência** em {{ui:Limites e tabela de capacidade}} se precisar. Você também pode definir o fator de potência e uma reatância do cabo ali.

## A sua tabela de capacidade

Quanta corrente um cabo pode transportar depende da sua isolação, de como ele é instalado, de quantos cabos correm juntos e da temperatura ao redor. O seu código elétrico tabela isso, e o BimCraft não inclui a tabela de nenhum código.

Abra {{ui:Limites e tabela de capacidade}}, diga o que é a sua tabela, e digite ou cole as suas linhas, uma bitola por linha: a bitola, uma vírgula, os amperes. Por exemplo, uma linha para 2.5 mm² e uma linha para 4 mm², com as correntes da sua própria tabela. Clique em {{ui:Salvar no modelo}}. A tabela fica guardada no arquivo do modelo, então todos que o abrem verificam contra a mesma.

Com uma tabela, um fio que transporta menos que a corrente nominal do seu disjuntor é um problema, e uma bitola proposta também precisa transportar a corrente nominal do disjuntor. Sem uma tabela, o BimCraft informa isso: as bitolas são julgadas apenas pela queda de tensão, e a capacidade não é verificada.

## O que há no arquivo IFC

Salve como IFC e os circuitos são objetos que outro programa pode ler:

- cada circuito é um IfcDistributionCircuit (em um modelo IFC2X3: IfcElectricalCircuit) que agrupa os seus dispositivos, o seu disjuntor e o seu cabo;
- o disjuntor é um IfcProtectiveDevice, um disjuntor, que faz parte do quadro, com a sua corrente nominal, tensão e polos;
- o cabo é um IfcCableSegment com a seção do seu condutor, o seu material e o seu comprimento; uma porta o liga ao disjuntor;
- o quadro tem um IfcDistributionSystem elétrico feito dos seus circuitos, atendendo a edificação.

Cada dispositivo ainda leva o seu número de circuito como texto, então arquivos mais antigos e outras tabelas continuam lendo como antes.

## Deixe o seu assistente fazer isso

Com um assistente conectado (Configurações, Assistentes, com edições permitidas), você pode pedir em palavras: "crie circuitos a partir das etiquetas do quadro P1, dê aos circuitos de tomadas disjuntores de 16 A e cobre de 2.5 mm², depois verifique-os". As ferramentas são `circuits_list`, `circuits_check`, `panel_schedule_get`, `circuit_add`, `circuit_change`, `circuit_devices_set`, `circuits_delete`, `circuits_convert` e `circuit_settings_set`. Cada alteração é um passo de desfazer, e `circuits_check` diz quais verificações executou e como.

:::warning
Este é um auxílio de projeto, não uma aprovação. As cargas são os valores de planejamento dos dispositivos até que você digite cargas reais, nenhuma diversidade é aplicada, a rota do cabo é uma estimativa até que você digite o comprimento dele, e a capacidade de condução de corrente só é tão boa quanto a tabela que você digitar. O eletricista ou engenheiro dimensiona a instalação e verifica o código.
:::

:::note
O cabo não tem rota desenhada nem forma no modelo: ele é um registro com um comprimento. Eletrocalhas e eletrodutos são desenhados e verificados quanto ao preenchimento na aba **Cabos**.
:::
