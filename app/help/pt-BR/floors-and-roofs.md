---
title: Ambientes, pisos, forros e telhados
summary: Os ambientes aparecem à medida que as paredes os fecham; dê a um ambiente ou a toda a edificação um piso e um forro, e coloque um telhado de quatro águas ou de duas águas sobre as paredes. Todos acompanham quando as paredes se movem.
keywords: ambiente, ambientes, espaço, área, perímetro, piso, laje, contrapiso, forro, telhado, telhado de quatro águas, telhado de duas águas, inclinação, beiral, cumeeira, calha, 6/12
from: d7092810
---

## O que você vai fazer

Termine o envelope da edificação. Os ambientes surgem sozinhos das paredes; pisos, forros e o telhado levam um clique cada. Como são encontrados a partir das paredes, acompanham quando as paredes se movem.

## Ambientes

Todo espaço fechado por paredes desenhadas é um ambiente. Ele aparece assim que a última parede o fecha, com um número (101, 102 … no primeiro nível, 201 … no seguinte) e um nome (**Ambiente 1**, **Ambiente 2** …), e a sua área aparece no meio dele na planta.

- Com {{ui:Selecionar}} ligado, clique dentro de um ambiente para escolhê-lo. Em **{{ui:Propriedades}}** altere o seu **Nome** (por exemplo `Cozinha`) e o **Número**; a sua área e o seu perímetro são mostrados.
- Exclua uma parede entre dois ambientes e eles se tornam um; desenhe uma parede atravessando um ambiente e ele se torna dois. Um ambiente mantém o seu nome e número enquanto as paredes ao redor se movem.
- Um ambiente não pode ser excluído sozinho: ele é o espaço que as paredes formam.

As áreas são medidas dentro das faces das paredes. Os ambientes são salvos como espaços IFC com a sua área de piso, perímetro, altura e volume, para que as tabelas os leiam (veja [Some quantidades, liste elementos e tabele espaços](topic:quantity-totals)).

## Pisos

1. Clique em {{ui:Piso}}. (A sua primeira caixa também tem **Área elevada ou rebaixada**, para uma plataforma ou uma parte rebaixada de um piso que você tenha: veja [Pisos de qualquer forma, áreas elevadas e rebaixadas, aberturas e rampas](topic:floors-by-outline-and-ramps).)
2. Escolha **Este ambiente** ou **Toda a edificação**, o **Tipo** (piso de madeira ou laje de concreto) e a sua espessura.
3. Aponte dentro de um ambiente (ou em qualquer ponto dentro da edificação). O que o piso cobriria fica destacado com a sua área.
4. Clique. A parte superior do piso é o piso do nível; ele desce pela sua espessura. Um piso de toda a edificação alcança as faces externas das paredes.

## Forros

1. Clique em {{ui:Forro}}.
2. Escolha **Este ambiente** ou **Toda a edificação**, e a sua **Altura** acima do piso.
3. Aponte dentro e clique.
4. Para vê-lo por baixo, com a sua grelha e as luzes nele, troque a planta para a planta de forro: veja [Vistas, alcances de vista e as suas próprias folhas](topic:views-and-sheets).

### Um forro por contorno, e um forro em cada ambiente

- **Por contorno.** Na primeira caixa da ferramenta Forro escolha **Por contorno** (ou abra o menu de mais ferramentas e escolha **Forro por contorno**). Clique nos cantos do forro na planta, onde quiser (uma parte de um ambiente, um sótão, uma casa de máquinas sobre um corredor); clique no primeiro canto de novo, dê um clique duplo ou pressione {{key:Enter}} para terminar; Backspace retira o último canto e {{key:Esc}} recomeça. A altura é a caixa **Altura**: quanto a face inferior do forro fica acima do piso do nível. Um forro por contorno é um IfcCovering CEILING como qualquer outro: escolha-o e altere a sua altura, espessura ou grelha em **Propriedades**, ou escolha **Desenhar o contorno de novo**. Um ambiente sob ele tem a altura do forro.
- **Preencher os ambientes.** O botão **Preencher os ambientes** da ferramenta Forro coloca um forro na **Altura** em cada ambiente do nível que ainda não tem um, em um único passo (um Desfazer tira todos). Um ambiente que já tem forro o mantém, e isso é informado quando todos já têm um.
- Um forro por contorno continua onde você o desenhou quando as paredes se movem; um forro por ambiente ou por edificação acompanha as paredes.

## Um telhado

1. No nível cujas paredes sustentam o telhado, clique em {{ui:Cobertura}}.
2. Digite a **Inclinação** como elevação sobre 12 (`6/12`) ou em graus (`30`), e o **Beiral**.
3. Escolha as **Extremidades**: **Telhado de quatro águas** (todos os lados inclinados), **Empenas nos lados curtos** ou **Empenas nos lados longos** (uma edificação de quatro lados), ou **Água única**.
4. Aponte dentro da edificação: o beiral e a cumeeira aparecem na planta. Clique.

O telhado se assenta sobre as paredes, no nível acima delas, e a sua face inferior encontra a face externa das paredes. As extremidades de empena são preenchidas com uma parede de empena tão espessa quanto a parede de baixo. Uma edificação em forma de L, T ou U recebe um telhado de quatro águas cujas abas se encontram em calhas.

## Um piso feito de vigotas

Um piso não precisa ser uma laje maciça. Em **Propriedades** (ou na linha da ferramenta Piso) defina **Construção** como **Estruturado: vigotas**: o piso passa a ser um forro sobre vigotas. A sua espessura é a do forro e das vigotas juntos, então cada corte, tabela e altura de ambiente que lê a espessura do piso continua correto.

- **Altura da vigota**, **Espaçamento das vigotas** (de eixo a eixo), **Vigotas correm em** (a direção, em graus a partir do eixo x; a direção inicial corre pelo lado mais curto), **Revestimento** e **Largura da vigota**.
- Os valores iniciais (espaçamento de 16 in ou 400 mm, largura de vigota de 1.5 in ou 38 mm, revestimento de 3/4 in, e uma altura que faz o piso ter 10 in de espessura) são nossos, **não de uma norma**: digite os seus em cada caixa. Nada aqui verifica um vão ou uma resistência.
- **Vigotas em 3D** desenha cada vigota como um sólido próprio; sem ela, a zona das vigotas é um único bloco sob o revestimento, então um corte ainda mostra duas camadas.
- Propriedades conta as vigotas e o comprimento total delas, e o arquivo traz isso nas quantidades do piso (`CadCraft_FloorFrameQuantities`: contagem de vigotas, comprimento das vigotas, área do revestimento, volume das vigotas). Um furo feito no piso corta as vigotas que passam por ele. Os pisos gerados pelo Gerador de Cúpulas usam a mesma construção.
- **Laje de concreto** volta o piso a um único sólido.

Uma abertura de acesso pode ser feita em um forro ou piso: veja [Alçapões de acesso em forros e pisos](topic:access-hatches).

## Altere-os

Escolha um piso, forro ou telhado (na vista 3D, na árvore do modelo, ou um telhado clicando dentro do seu contorno no nível acima) e altere-o em **Propriedades**: o tipo de piso, a espessura e quanto a sua face superior fica acima do nível; a altura, a espessura e o **Padrão** de um forro (a grelha que a planta de forro desenha nele: nenhuma, 600 × 600, 600 × 1200, 2' × 2' ou 2' × 4'); a inclinação, o beiral, as extremidades e a espessura de um telhado. Cada alteração é um passo de desfazer.

## Dê a um piso, forro ou telhado um tipo com camadas

Um piso, um forro e um telhado podem receber um **tipo**, como uma parede: uma composição nomeada de camadas, cada uma com o seu material e a sua espessura real.

- **Ao posicioná-lo.** As ferramentas Piso, Forro, Cobertura e Desenhar piso têm uma lista **Tipo** na sua linha. **Sem tipo** o posiciona como antes, com a sua própria espessura. Um tipo o posiciona com a espessura de todas as camadas do tipo juntas.
- **Depois.** Selecione o piso, forro ou telhado e escolha **Tipo** em Propriedades. O elemento continua sendo o mesmo elemento: o seu lugar, o seu ambiente e os seus dados são mantidos e nada é desenhado de novo. Só o tipo, a espessura e o material mudam. É assim que um elemento de fase de esboço se torna um elemento desenvolvido: troque o seu tipo genérico por um real.
- **Editar o tipo…** abre o editor de tipos naquele tipo: camadas da **parte superior** para baixo, o núcleo, a função de cada camada e a etiqueta LOD do tipo. Salvar altera todos os elementos do tipo em um único passo, e um Desfazer o desfaz. Alterar um tipo inicial salva uma cópia como seu próprio tipo.
- Enquanto um elemento tem um tipo, a sua **Espessura** é a do tipo e não pode ser digitada. Escolha outro tipo, ou **Sem tipo**, para alterá-la.

Os tipos iniciais são um tipo **genérico** para cada um (uma camada do material genérico, etiquetada LOD 200) e dois com camadas (etiquetados LOD 300): um piso de vigotas de madeira e um piso de concreto com regularização; um telhado de madeira e uma cobertura plana de concreto; um forro de placa de gesso e um forro de placas suspensas. São valores iniciais, não construções testadas: confira as camadas antes de depender delas.

A tabela **Camadas: área e volume** lista cada camada de cada tipo em uso; veja [Tabelas, cotas e PDF](topic:plan-schedules-and-pdf). Tipos de piso, telhado e forro viajam entre projetos em um pacote de tipos ou como item da Biblioteca; veja [Pacotes de tipos](topic:type-packs).

## Bom saber

- Mover, acrescentar ou excluir paredes refaz os ambientes, pisos, forros e o telhado sobre elas.
- Um telhado cabe em qualquer contorno. Para dar a cada parede a sua própria inclinação, empena ou extremidade de água única, uma cinta elevada, testeira e forro de beiral, ou para desenhar um único plano de telhado, veja [Telhados: uma inclinação para cada parede, empenas, águas únicas e planos de telhado](topic:roofs).
- {{key:Delete}} exclui um piso, forro ou telhado escolhido.
