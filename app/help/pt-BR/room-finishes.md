---
title: Acabamentos de ambientes e tabelas de acabamento
summary: Defina o que cobre o piso, as paredes e o forro de cada ambiente, acrescente zonas como um revestimento de respingo com azulejos, e obtenha tabelas de acabamento por ambiente, parede e zona, com áreas, contagens de peças incluindo cortes e volumes de substrato.
keywords: papel de parede, rolos de papel de parede, faixas, repetição do desenho, meia queda, plano de corte, acabamento, acabamentos, tabela de acabamentos, acabamentos de ambientes, acabamento de piso, acabamento de parede, acabamento de forro, rodapé, azulejo, azulejos, peças cortadas, contagem de peças, desperdício, substrato, contrapiso, placa de base, reboco, zona, revestimento de respingo, saia, área úmida, interno, quantitativos
from: 841852ec
---

## O que você vai fazer

Diga ao BimCraft uma vez com que cada ambiente é acabado. As tabelas de acabamento então dão as áreas, as peças a encomendar e os volumes de substrato, e acompanham o modelo.

## Passos

1. Ative {{ui:Desenhar}}, abra **Tabelas** no painel esquerdo e clique em **Acabamentos de ambientes**.
2. Em **Tipos de acabamento**, clique em **Adicionar um tipo de acabamento**. Dê um nome, um tipo (Azulejo, Folha, Revestimento ou Placa) e uma espessura. Para um azulejo, informe o comprimento e a largura da peça, a junta e um percentual de desperdício. Se algo for colocado sob o acabamento (um contrapiso, uma placa de base, uma camada de reboco), dê-lhe um nome em **Substrato** e informe a sua espessura.
3. Em **Ambientes**, escolha o acabamento do piso, da parede e do forro de cada ambiente. Digite um nome de rodapé e a sua altura se o ambiente tiver um.
4. Em **Zonas**, clique em **Adicionar uma zona** para uma parte de um ambiente que recebe outro acabamento:
   - uma zona de **parede** é uma faixa entre duas alturas acima do piso (um revestimento de respingo com azulejos de 0 a 1200, uma saia). Ela fica em toda parede do ambiente, ou escolha as paredes desse ambiente no modelo e clique no botão **Ligado** para restringi-la a elas;
   - uma zona de **piso** ou de **forro** é uma área que você digita. Ela é retirada do próprio acabamento do ambiente.
5. Clique em **Salvar**. É uma etapa de desfazer. Os comprimentos são digitados nas unidades do projeto.

## As tabelas

Quatro entradas se juntam à lista de Tabelas:

- **Acabamentos por ambiente**: cada ambiente com o seu acabamento de piso, parede e forro, as suas áreas, e o rodapé com o seu comprimento.
- **Acabamentos por parede**: cada trecho de parede do lado de um ambiente e a faixa dele que um acabamento cobre, com o seu comprimento, área bruta, deduções, área líquida e, para azulejos, peças inteiras, peças cortadas e peças a encomendar.
- **Acabamentos por zona**: cada zona com o seu acabamento, área líquida, peças e volume de substrato.
- **Quantidades de acabamento**: uma linha por acabamento: área líquida, peças inteiras e cortadas, peças a encomendar, o substrato e o seu volume, e o próprio volume do acabamento.

Agrupe, totalize, salve e exporte-as como qualquer tabela: veja [Organizar, salvar e exportar uma tabela](topic:schedule-layouts). Clique em um número para selecionar o que o originou: as deduções de uma parede selecionam as suas portas e janelas.

## Como os acabamentos são medidos

- **Paredes**: cada trecho de parede do lado do ambiente, o seu comprimento ao longo do ambiente vezes a altura que o acabamento cobre, menos a parte de cada porta e janela dentro dessa altura. Uma parede mais baixa que o ambiente é acabada até o seu próprio topo. O método de medição do projeto decide quais aberturas são pequenas demais para deduzir ([Tabelas](topic:plan-schedules-and-pdf)).
- **Pisos e forros**: o ambiente dentro das faces internas das paredes, menos as ilhas nele.
- **Rodapés**: o comprimento de parede do ambiente menos a largura das suas portas.
- **Azulejos**: assentados como uma malha a partir de um canto da superfície, com uma junta entre as peças. Uma peça totalmente sobre a superfície é uma peça inteira; uma peça parcialmente sobre ela (em uma borda, em volta de uma abertura) é uma peça cortada. Peças a encomendar são as inteiras mais as cortadas, mais a margem de desperdício, arredondadas para cima. Cada peça cortada é contada como uma peça nova: as sobras não são reaproveitadas.
- **Volume do substrato**: a área líquida vezes a espessura do substrato.
- **Papel de parede**: um acabamento de folha vendido em rolos é contado em faixas e rolos, não por área: veja "Papel de parede em rolos", abaixo.
- Uma contagem marcada **≈** é calculada a partir da área em vez de ser desenhada peça por peça: uma superfície com uma zona digitada retirada dela, ou uma muito grande.

## Papel de parede em rolos

Marque **Vendido em rolos** em um acabamento de **Folha** e informe a **largura do rolo**, o **comprimento do rolo**, a **repetição** do desenho (0 para um papel liso), como o desenho é casado (**Sem casamento**, **Reto** ou **Meia queda**) e uma **margem** acrescentada a cada faixa. Um ambiente que tem esse acabamento nas paredes recebe a escolha **Começar em**: a aresta da parede onde a primeira faixa vai (a primeira aresta por padrão). Quando qualquer acabamento é vendido em rolos, um item **Papel de parede** se junta à lista de Tabelas; sem nenhum, ele não aparece.

- **Faixas**: as paredes são percorridas a partir do canto inicial, em volta dos cantos, em faixas de uma largura de rolo. A última faixa de um percurso conta inteira. Uma faixa tem o comprimento da altura que o acabamento cobre mais a margem.
- **Portas e janelas**: uma faixa totalmente dentro de uma porta é um pedaço curto acima dela; totalmente dentro de uma janela são dois pedaços, acima e abaixo dela até o peitoril. Uma faixa que só encontra parcialmente uma abertura tem comprimento total.
- **Zonas**: uma parede que outro acabamento cobre inteiramente perde as suas faixas; onde uma zona cobre só parte da altura, a faixa é cortada na altura que sobra.
- **Desenho**: uma faixa inteira começa no rolo, no próximo múltiplo da repetição. Com meia queda, cada segunda faixa começa meia repetição depois.
- **Rolos**: as faixas inteiras são cortadas primeiro, na ordem das paredes, e um novo rolo é aberto quando a próxima faixa não cabe. Cada pedaço curto é então cortado do que sobra no fim dos rolos anteriores, em uma marca que case, ou de um novo rolo. O resultado é o mesmo sempre.
- **Tabela**: por ambiente e acabamento, as faixas, os pedaços curtos, o comprimento cortado e os rolos que ela toca; por acabamento, uma linha de total com os rolos a comprar, o desperdício em comprimento e em percentual.
- **Plano de corte (CSV)**: o botão abaixo da tabela salva uma linha por pedaço: acabamento, rolo, pedaço, ambiente, parede, comprimento e a marca inicial no rolo. Um rolo mais curto que uma faixa é informado na nota da tabela, e nenhum plano é feito.

Não calculado: paredes inclinadas ou curvas, forros, faixas desenhadas em elevações. Tamanhos de rolo em polegadas são digitados como qualquer comprimento.

## Bom saber

- Os acabamentos são guardados no arquivo do edifício (conjunto de propriedades `CadCraft_Finishes` no projeto). Cada ambiente que tem um acabamento também recebe o conjunto de propriedades IFC padrão `Pset_SpaceCoveringRequirements`, para que outros programas leiam os nomes.
- O layout dos azulejos começa em um canto. Um layout centralizado no ambiente, um desenho (espinha de peixe, aparelho de tijolo) e o reaproveitamento de sobras não são calculados.
- Uma parede curva, e um limite de ambiente que não é uma parede (um separador de ambientes), é listado como **Outro limite** com o seu comprimento e sem aberturas.
- A entrada **Acabamentos** que já existia lista as camadas de acabamento dos tipos de parede; **Camadas: área e volume** lista cada camada de cada tipo em camadas. Os acabamentos de ambiente aqui são o que é aplicado ao ambiente por cima dessas.
- Um assistente conectado pode definir acabamentos para você com `finishes_set`: veja [Deixe um assistente de IA trabalhar com o seu modelo](topic:assistants).
- Cortinas e persianas das janelas de cada ambiente têm a sua própria tabela: veja [Cortinas e persianas de cada janela](topic:curtains-and-blinds).
