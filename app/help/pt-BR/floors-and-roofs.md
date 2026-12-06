---
title: Ambientes, pisos, forros e coberturas
summary: Os ambientes aparecem à medida que as paredes os fecham; dê a um ambiente ou a todo o edifício um piso e um forro, e coloque uma cobertura de quatro águas ou de duas águas sobre as paredes. Tudo acompanha quando as paredes se movem.
keywords: ambiente, ambientes, espaço, área, perímetro, piso, laje, contrapiso, forro, cobertura, telhado de quatro águas, telhado de duas águas, inclinação, beiral, cumeeira, vale, 6/12
from: 20a6a03e
---

## O que você vai fazer

Conclua a envoltória do edifício. Os ambientes saem sozinhos das paredes; pisos, forros e a cobertura levam um clique cada. Como são encontrados a partir das paredes, acompanham quando elas se movem.

## Ambientes

Todo espaço fechado por paredes desenhadas é um ambiente. Ele aparece assim que a última parede o fecha, com um número (101, 102 … no primeiro nível, 201 … no seguinte) e um nome (**Ambiente 1**, **Ambiente 2** …), e a sua área aparece no meio dele na planta.

- Com {{ui:Selecionar}} ativado, clique dentro de um ambiente para selecioná-lo. Em **Propriedades**, altere o seu **Nome** (por exemplo `Cozinha`) e o **Número**; a área e o perímetro são mostrados.
- Exclua uma parede entre dois ambientes e eles se tornam um; desenhe uma parede atravessando um ambiente e ele se torna dois. Um ambiente mantém o seu nome e número enquanto as paredes ao redor se movem.
- Um ambiente não pode ser excluído sozinho: ele é o espaço que as paredes formam.

As áreas são medidas dentro das faces das paredes. Os ambientes são salvos como espaços IFC com a sua área de piso, perímetro, altura e volume, para que as tabelas os leiam (veja [Somar quantidades, listar elementos e tabelar espaços](topic:quantity-totals)).

## Pisos

1. Clique em {{ui:Piso}}. (A sua primeira caixa também tem **Área elevada ou rebaixada**, para uma plataforma ou uma parte rebaixada de um piso que você tenha: veja [Pisos de qualquer forma, áreas elevadas e rebaixadas, aberturas e rampas](topic:floors-by-outline-and-ramps).)
2. Escolha **Este ambiente** ou **O edifício inteiro**, o **Tipo** (piso de madeira ou laje de concreto) e a sua espessura.
3. Aponte para dentro de um ambiente (ou para qualquer ponto dentro do edifício). O que o piso cobriria fica destacado, com a sua área.
4. Clique. O topo do piso fica no nível do piso; ele desce pela sua espessura. Um piso do edifício inteiro alcança as faces externas das paredes.

## Forros

1. Clique em {{ui:Forro}}.
2. Escolha **Este ambiente** ou **O edifício inteiro**, e a sua **Altura** acima do piso.
3. Aponte para dentro e clique.
4. Para vê-lo de baixo, com a sua grade e as luminárias, mude a planta para a sua planta de forro: veja [Vistas, faixas de vista e as suas próprias pranchas](topic:views-and-sheets).

### Forro por contorno e forro em cada ambiente

- **Por contorno.** Na primeira caixa da ferramenta Forro, escolha **Por contorno** (ou abra o menu de mais ferramentas e escolha **Forro por contorno**). Clique nos cantos do forro na planta, onde quiser (uma parte de um ambiente, um mezanino, uma casa de máquinas sobre um corredor); clique de novo no primeiro canto, dê um duplo clique ou pressione {{key:Enter}} para terminar, Backspace retira o último canto e {{key:Esc}} recomeça. A altura é a caixa **Altura**: quanto a face inferior do forro fica acima do piso do nível. Um forro por contorno é um IfcCovering CEILING como qualquer outro: selecione-o e altere a sua altura, espessura ou grade em **Propriedades**, ou escolha **Desenhar o contorno de novo**. Um ambiente sob ele tem a altura do forro.
- **Preencher os ambientes.** O botão **Preencher os ambientes** da ferramenta Forro coloca um forro na **Altura** em todo ambiente do nível que ainda não tem um, em uma única etapa (um Desfazer os retira todos). Um ambiente que já tem forro o mantém, e isso é informado quando todos já têm um.
- Um forro por contorno permanece onde você o desenhou quando as paredes se movem; um forro por ambiente ou pelo edifício acompanha as paredes.

### A planta de forro e uma grade de forro suspenso

O trabalho de forro tem a sua própria vista. No grupo Vista, escolha **Planta de forro** na segunda lista: o painel da planta mostra o nível visto de baixo, e aparece na barra de ferramentas um grupo **Forro** com as ferramentas **Forro**, **Forro por contorno**, **Preencher os ambientes** e **Grade de forro**. Volte para **Planta baixa** e o grupo desaparece; as ferramentas da planta baixa permanecem como antes.

Para assentar um forro suspenso (falso teto) com painéis:

1. Coloque um forro no ambiente: **Preencher os ambientes**, ou **Forro por contorno**.
2. Escolha **Grade de forro**. Na sua linha, escolha o tamanho do painel: 600 × 600, 600 × 1200, 2' × 2', 2' × 4', ou **Tamanho personalizado** e digite a **Largura do painel** e o **Comprimento do painel**. Digite um **Ângulo da grade** em graus se a grade for rodada.
3. Clique no forro na planta de forro, no ponto onde um canto de painel deve ficar. A grade começa ali e os painéis aparecem de imediato. Painéis cortados pela borda do forro são marcados com uma linha diagonal fina, para que você veja quais estão cortados. Cada clique é uma etapa de desfazer; clique de novo para mover o início da grade.

Os mesmos painéis são desenhados nas pranchas da planta de forro. Um forro mantém a sua grade no arquivo (como propriedades simples do forro), de modo que ela continua ali quando você reabre o projeto. Escolha o forro para ver, alterar ou limpar a grade em **Propriedades**: **Padrão**, o tamanho personalizado, **Ângulo da grade**, **Origem da grade** (com **Centralizar a grade** para limpar um início escolhido) e **Painéis**, a contagem de painéis inteiros e cortados. Luminárias são posicionadas pela Biblioteca com **Montagem: forro** e aparecem na planta de forro.

### Forros estendidos

Um forro estendido é uma película soldada a partir de faixas, esticada em um perfil ao redor das paredes. Escolha um forro e defina **Tipo de forro** como **Forro estendido** em **Propriedades**. Um forro estendido não tem grade de painéis; as suas configurações são **Largura da película** (3.20 m para começar), **Folga para encolhimento** (7 %), **Comprimento da barra de perfil** (2.50 m), **Queda abaixo da estrutura** (50 mm) e **Faixas correm**. Escolher **Grade de painéis ou liso** o transforma de novo em um forro comum.

O que **Propriedades** e a tabela **Forros estendidos** mostram:

- **Faixas e emendas da película.** As faixas são dispostas em faixas da largura da película ao longo dos próprios eixos do forro (o **Ângulo da grade** as gira). **Faixas correm: Menos faixas** escolhe a direção que precisa de menos faixas; quando as duas precisam do mesmo número, a que tem as emendas soldadas mais curtas. Ou escolha **Ao longo de x** ou **Ao longo de y** você mesmo. Um ambiente mais estreito que a película tem uma faixa e nenhuma emenda. Exemplo: 5.00 × 4.00 m com película de 3.20 m são 2 faixas em qualquer caso; correndo ao longo de y a emenda tem 4.00 m, ao longo de x tem 5.00 m, de modo que Menos faixas corre ao longo de y com uma emenda de 4.00 m.
- **Película a encomendar.** A soma dos retângulos envolventes das faixas (largura × comprimento), **menos** o percentual de encolhimento: a película é cortada menor que o forro e esticada para caber. O ambiente de 5.00 × 4.00 m: 20.00 m² de faixas × (1 − 7 %) = 18.60 m².
- **Perfil de parede.** O comprimento em volta do contorno e em volta de cada pilar ou outro furo, e as barras: esse comprimento dividido pelo comprimento da barra, arredondado para cima (18.00 m com barras de 2.50 m são 8 barras).
- **Cantos.** Cantos internos são os cantos em que o ambiente vira para dentro, como cada canto de um retângulo (4); cantos externos viram no sentido oposto, como o canto interno de um ambiente em forma de L (um retângulo: 4 e 0; um L: 5 e 1). Um pilar no ambiente acrescenta 4 cantos externos. Pontos em uma parede reta não acrescentam nenhum.
- **Plataformas.** Uma para cada peça fixada ao forro dentro do forro e fora de qualquer pilar: cada luminária feita com a ferramenta Elétrica (luminárias, spots, luminárias lineares, de emergência e de saída) e os outros dispositivos que ela põe no forro (sensores de presença, detectores de fumaça e de calor, caixas de passagem). Tire uma do ambiente e a contagem diminui. Terminais de ar e peças importadas de outros programas não são contados.
- **Altura acabada.** A **Altura** do forro acima do piso.

Na planta de forro, as emendas soldadas são desenhadas como linhas tracejadas onde a grade de painéis estaria; altere **Faixas correm** e elas mudam. As configurações são guardadas no arquivo como propriedades simples do forro. Não cobertos: forros em dois níveis, perfis curvos e película impressa; ambientes com paredes curvas não são verificados.

## Uma cobertura

1. No nível cujas paredes sustentam a cobertura, clique em {{ui:Cobertura}}.
2. Digite a **Inclinação** como elevação sobre 12 (`6/12`) ou em graus (`30`), e o **Beiral**.
3. Escolha as **Extremidades**: **Telhado de quatro águas** (todos os lados inclinados), **Empenas nos lados curtos** ou **Empenas nos lados longos** (um edifício com quatro lados), ou **Telhado de uma água**.
4. Aponte para dentro do edifício: o beiral e a cumeeira aparecem na planta. Clique.

A cobertura assenta sobre as paredes, no nível acima delas, e a sua face inferior encontra a face externa das paredes. As extremidades de empena são preenchidas com uma parede de empena tão espessa quanto a parede de baixo. Um edifício em forma de L, T ou U recebe um telhado de quatro águas cujas abas se encontram em vales.

## Um piso feito de vigotas

Um piso não precisa ser uma laje maciça. Em **Propriedades** (ou na linha da ferramenta Piso) defina **Construção** como **Estruturado: vigotas**: o piso é então um forro sobre vigotas. A sua espessura é o forro e as vigotas juntos, de modo que cada corte, tabela e altura de ambiente que lê a espessura do piso continua correto.

- **Altura da vigota**, **Espaçamento das vigotas** (de eixo a eixo), **Vigotas correm a** (o sentido, em graus a partir do eixo x; o sentido inicial corre pelo lado mais curto), **Forro** e **Largura da vigota**.
- Os valores iniciais (espaçamento de 16 in ou 400 mm, largura de vigota de 1.5 in ou 38 mm, forro de 3/4 in, e uma altura que torna o piso com 10 in de espessura) são nossos, **não de uma norma**: digite os seus em cada caixa. Nada aqui verifica um vão ou uma resistência.
- **Vigotas em 3D** desenha cada vigota como um sólido próprio; sem ele a zona de vigotas é um único bloco sob o forro, de modo que um corte ainda mostra duas camadas.
- Propriedades conta as vigotas e o seu comprimento total, e o arquivo as leva nas quantidades do piso (`CadCraft_FloorFrameQuantities`: contagem de vigotas, comprimento de vigotas, área de forro, volume de vigotas). Um furo feito no piso corta as vigotas que passam por ele. Os pisos do gerador Cúpula usam a mesma construção.
- **Laje de concreto** devolve o piso a uma única peça maciça.

Um alçapão de acesso pode ser recortado em um forro ou piso: veja [Alçapões de acesso em forros e pisos](topic:access-hatches).

## Pisos de vigota e bloco

Um piso térreo pode ser feito de vigas pré-moldadas com blocos de enchimento entre elas e um capeamento concretado por cima. Em **Propriedades** defina **Construção** como **Vigota e bloco**. O piso continua sendo uma laje só: a sua espessura é o capeamento mais a maior entre a viga e o bloco, de modo que cada corte, tabela e altura de ambiente que a lê continua correto.

**Isto conta e desenha. Não verifica vão, carga nem deformação: isso cabe às tabelas do fabricante da viga.** Todos os valores iniciais são nossos, **não de um fabricante ou de uma norma**: viga de 125 de largura e 150 de altura, apoio de 100 em cada extremidade, bloco de 440 entre eixos, 215 ao longo da viga e 100 de altura, capeamento de 50, a menor faixa para blocos cortados de 50, comprimentos de pedido em passos de 50 (tudo em mm; figuras arredondadas em polegadas, em pés e polegadas). Digite os seus sobre cada um.

- **O que é assentado.** As vigas correm como indica **Vigas correm a** (graus a partir do eixo x; o sentido inicial é pelo lado mais curto, de modo que as vigas vencem o lado curto). Elas ficam em eixos de uma largura de viga mais um comprimento de bloco. **O centro da primeira viga a partir da borda** (o valor inicial é meia largura de viga) é medido a partir da borda inferior da caixa do contorno, através das vigas; a 90 graus essa borda é a de maior x. Cada viga é cortada no contorno e onde o seu eixo encontra uma abertura, de modo que um furo de escada que atravessa três vigas as corta em duas.
- **O que é contado.** Vigas pelo comprimento de pedido: o comprimento cortado mais o apoio nas duas extremidades, arredondado para cima ao passo. Blocos em cada vão entre duas vigas vizinhas: o comprimento do vão dividido pela largura do bloco; os inteiros, e um bloco cortado para o que sobra. A faixa entre a última viga e a borda: uma largura livre da menor faixa ou mais (e menor que um bloco) são blocos cortados, todos contados como cortados; uma mais estreita é preenchida com capeamento até a altura total. O **Capeamento** é a área do piso vezes a espessura do capeamento mais essas faixas preenchidas. O **peso** por metro quadrado é um valor superior: uma viga é tomada como a sua largura total vezes a altura, um bloco cortado como um inteiro.
- **5.00 por 4.00 m, valores iniciais.** As vigas correm no sentido de 4.00 m: 9 vigas, cada uma pedida com 4.20 m (4000 + 2 x 100); 8 vãos de 18 blocos inteiros e 1 cortado, e a faixa de 355 mm na borda como 19 cortados: 144 inteiros, 27 cortados; capeamento de 1.000 m3. Mude a direção para 0 e as vigas correm no sentido de 5.00 m: 7 vigas pedidas com 5.20 m.
- **Vigas em 3D** desenha cada viga como um sólido próprio; sem ele a zona de vigas e blocos é um único bloco sob o capeamento.
- **Catálogo.** **Carregar um catálogo...** lê um arquivo CSV: uma primeira linha com os nomes das colunas `name`, `beamWidth`, `beamDepth`, `blockLength`, `blockWidth`, `blockDepth` e, se quiser, `maxSpan` (em qualquer ordem, em qualquer maiúscula, `,` ou `;` entre eles, tamanhos em mm, no máximo 500 linhas). Por exemplo:

```
name,beamWidth,beamDepth,blockLength,blockWidth,blockDepth,maxSpan
A,100,150,440,215,100,4500
B,125,175,440,215,140,3500
C,150,200,500,215,140,6000
```

  Uma linha que não pode ser lida é deixada de fora e o seu número de linha é mostrado; as boas linhas são carregadas. Escolha uma linha e as configurações mudam e as contagens acompanham. Se uma linha tiver um `maxSpan`, Propriedades informa quantas vigas são maiores que ele; nada mais é verificado. As linhas ficam guardadas somente neste navegador, não no projeto: o piso guarda as configurações que você escolheu, não a lista.
- Propriedades mostra as vigas pelo comprimento de pedido, os blocos inteiros e cortados, o capeamento em m3 e o peso. O arquivo as leva no conjunto de propriedades e nas quantidades do piso (`CadCraft_FloorFrame`, `CadCraft_FloorFrameQuantities`). A tabela **Pisos de vigota e bloco** lista-as por piso, com uma segunda tabela de vigas por comprimento em todo o projeto.
- Uma versão mais antiga do programa abre esse arquivo e mostra o piso como uma laje comum.
- Não feito: vigas duplas sob as paredes, recorte de vigas em volta de grandes aberturas, blocos isolantes como uma camada própria.

## Altere-os

Selecione um piso, forro ou cobertura (na vista 3D, na árvore do modelo, ou uma cobertura clicando dentro do seu contorno no nível acima) e altere-o em **Propriedades**: o tipo de um piso, a sua espessura e quanto o topo fica acima do nível; a altura, a espessura e o **Padrão** de um forro (a grade que a planta de forro desenha nele: nenhuma, 600 × 600, 600 × 1200, 2' × 2', 2' × 4' ou um tamanho personalizado, com o seu ângulo, o seu ponto inicial e uma contagem de painéis); a inclinação, o beiral, as extremidades e a espessura de uma cobertura. Cada alteração é uma etapa de desfazer.

## Dê a um piso, forro ou cobertura um tipo com camadas

Um piso, um forro e uma cobertura podem receber um **tipo**, como uma parede: uma composição nomeada de camadas, cada uma com o seu material e a sua espessura real.

- **Ao posicioná-lo.** As ferramentas Piso, Forro, Cobertura e Desenhar piso têm uma lista **Tipo** na sua linha. **Sem tipo** o posiciona como antes, com a sua própria espessura. Um tipo o posiciona com a espessura igual à soma das camadas do tipo.
- **Depois.** Selecione o piso, forro ou cobertura e escolha **Tipo** em Propriedades. O elemento continua sendo o mesmo: o seu lugar, o seu ambiente e os seus dados são mantidos e nada é desenhado de novo. Só o seu tipo, a sua espessura e o seu material mudam. É assim que um elemento de fase de esboço vira um elemento desenvolvido: troque o seu tipo genérico por um real.
- **Editar o tipo…** abre o editor de tipo nesse tipo: camadas de cima para baixo, o núcleo, a função de cada camada e a etiqueta LOD do tipo. Salvar altera todo elemento do tipo em uma única etapa, e um Desfazer a desfaz. Alterar um tipo inicial salva uma cópia como tipo seu.
- Enquanto um elemento tem um tipo, a sua **Espessura** é a do tipo e não pode ser digitada. Escolha outro tipo, ou **Sem tipo**, para alterá-la.

Os tipos iniciais são um tipo **genérico** para cada um (uma camada do material genérico, etiquetado LOD 200) e dois com camadas (etiquetados LOD 300): um piso de vigotas de madeira e um piso de concreto com regularização; uma cobertura de madeira e uma cobertura plana de concreto; um forro de placas de gesso e um forro de telhas suspenso. São valores iniciais, não construções testadas: verifique as camadas antes de confiar nelas.

A tabela **Camadas: área e volume** lista cada camada de cada tipo em uso; veja [Tabelas, cotas e PDF](topic:plan-schedules-and-pdf). Tipos de piso, cobertura e forro viajam entre projetos em um pacote de tipos ou como item da Biblioteca; veja [Pacotes de tipos](topic:type-packs).

## Bom saber

- Mover, acrescentar ou excluir paredes refaz os ambientes, pisos, forros e a cobertura sobre elas.
- Uma cobertura se ajusta a qualquer contorno. Para dar a cada parede a sua própria inclinação, empena ou extremidade de galpão, uma platibanda elevada, um friso e um forro de beiral, ou para desenhar um único plano de cobertura, veja [Coberturas: uma inclinação para cada parede, empenas, telhados de uma água e planos de cobertura](topic:roofs).
- {{key:Delete}} exclui um piso, forro ou cobertura selecionado.
