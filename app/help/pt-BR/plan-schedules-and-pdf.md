---
title: Tabelas, cotas e um PDF da planta
summary: Tabelas de portas, janelas, paredes e ambientes que mudam enquanto você desenha, cotas na planta, e a planta de um nível salva como PDF em uma escala padrão.
keywords: tabela, tabela de portas, tabela de janelas, tabela de paredes, tabela de ambientes, quantidades, levantamento de quantitativos, área, csv, planilha, cotas, cota, imprimir, pdf, plotar, escala, 1/4", 1:50, prancha
from: 2167f7d9
---

## O que você vai fazer

Veja o que o edifício que você desenhou soma, enquanto o desenha: quantas portas e janelas de cada tamanho, quanta parede de cada tipo, quão grande é cada ambiente. Coloque cotas na planta e salve-a como PDF para imprimir ou enviar.

## Tabelas

Com {{ui:Desenhar}} ativado, **Tabelas** no painel esquerdo mostra uma tabela de cada vez:

- **Portas** e **Janelas**: cada uma pela sua marca (D1, D2 … e W1 …, dadas à medida que você as posiciona), o seu tipo, largura, altura (e peitoril), nível e a parede em que está.
- **Paredes por tipo**: para cada tipo de parede, quantas paredes, a sua espessura, o seu comprimento total e a sua área lateral como **Área bruta**, **Deduções** e **Área líquida**, com um total.
- **Ambientes**: número, nome, nível, área e perímetro, com a área total.
- **Pisos**: cada piso com o seu nível, tipo e espessura, e a sua área bruta, deduções e área líquida.
- **Forros estendidos**: uma linha para cada forro definido como Forro estendido: nível e ambiente, faixas de película, comprimento de emenda, película a encomendar, comprimento do perfil e barras, cantos internos e externos, plataformas e a altura acabada, com totais. Como essas grandezas são contadas está em [Ambientes, pisos, forros e coberturas](topic:floors-and-roofs).
- **Pisos de vigota e bloco**: uma linha para cada piso definido como Vigota e bloco: nível, área, vigas, comprimento total das vigas, blocos inteiros e cortados e o capeamento em m3, com totais; e **Vigas por comprimento de pedido** para o projeto inteiro. Ela conta; não verifica vão, carga nem deformação. Veja [Pisos](topic:floors-and-roofs).
- **Brises**: uma linha para cada janela que tem um brise: marca da janela, nível, tipo, largura, projeção ou profundidade das lâminas, o valor necessário para sombra total, se está sombreada e a altura do sol usada. Calculado apenas para o meio-dia solar do dia mais longo; não é um cálculo de energia nem de luz natural. Veja [Portas e janelas](topic:doors-and-windows).
- **Acabamentos**: cada camada de acabamento dos tipos de parede (por material e lado da parede) e os forros, com o número de faces e bruto, deduções e líquido.
- **Tipos de parede: dados de levantamento**: o que foi digitado uma vez em cada tipo de parede (unidade, argamassa, preço unitário), com o número de paredes, o seu comprimento e a área líquida, e o preço unitário vezes a quantidade medida. Veja [Composições de parede](topic:wall-assemblies).
- **Acabamentos por ambiente**, **Acabamentos por parede**, **Acabamentos por zona** e **Quantidades de acabamento**: o que cobre cada ambiente, com áreas, contagens de peças incluindo cortes e volumes de substrato. Veja [Acabamentos de ambientes e tabelas de acabamento](topic:room-finishes).
- As suas próprias **configurações**: uma tabela que você agrupou, totalizou e salvou com um nome. Veja [Organizar, salvar e exportar uma tabela](topic:schedule-layouts).

**Um modelo de outro programa.** Quando você abre um arquivo IFC em vez de desenhar o modelo, **Portas**, **Janelas**, **Paredes por tipo** e **Ambientes** listam também as portas, janelas, paredes e espaços do próprio arquivo. Os seus tamanhos vêm do próprio elemento (a largura e a altura totais de uma porta), senão dos conjuntos de quantidades do arquivo, senão são medidos pela forma do elemento: o comprimento e a espessura de uma parede a partir do menor retângulo que a envolve na planta, a sua altura pela sua forma. A área de um ambiente é a área líquida de piso do próprio arquivo quando ele a informa, senão é medida pelo contorno do espaço. A marca é a etiqueta do elemento, ou o seu nome.

As tabelas mudam a cada alteração. Clique em uma linha, ou em um único número, para selecionar os elementos de que ele vem. {{ui:Baixar CSV}} salva a tabela para abrir em uma planilha; **Baixar Excel** e **Copiar para o Google Sheets** ficam abaixo dela. **Acabamentos de ambientes** e a **Especificação** ([Escrever a especificação a partir do modelo](topic:specification)) se abrem a partir do mesmo lugar.

## Área e volume de cada camada

Escolha **Camadas: área e volume** na lista de Tabelas. Ela tem uma linha para cada camada de cada tipo de parede, piso, cobertura e forro em uso: o elemento, o tipo e o seu LOD, a camada (contada a partir do lado externo de uma parede, a partir do topo de um piso, de uma cobertura ou de um forro), o seu material e função, a sua espessura, quantos elementos, a **área líquida** e o **volume**.

- A área é a área líquida dos elementos daquele tipo, medida exatamente como em Paredes por tipo, Pisos e Acabamentos, pelo método de medição do projeto. Uma cobertura é medida na inclinação; nenhum método de medição tem uma regra para coberturas.
- O volume é essa área vezes a própria espessura da camada.
- Um piso, cobertura ou forro sem tipo é uma linha: uma camada da sua própria espessura.
- Uma câmara de ar é listada com a sua área e deixada de fora do volume total. Uma membrana tem área e não tem volume.

Clique em uma linha para selecionar os seus elementos. {{ui:Baixar CSV}} salva a tabela.

## Como as áreas são medidas

Cada área são três números que se somam: o bruto menos as deduções é o líquido. A regra está escrita acima de cada uma dessas tabelas, e é uma única regra: as tabelas, as quantidades salvas no arquivo IFC e o levantamento enviado ao TakeoffCraft usam todas a mesma.

- **Uma parede**: o bruto é uma face da parede, o seu comprimento ao longo da linha de centro vezes a sua altura (a face real, para uma parede com topo ou base com forma). Toda porta, janela e outra abertura é deduzida, largura vezes altura, cada abertura uma vez.
- **Um piso ou um forro**: o bruto é a área dentro do seu contorno. Toda abertura e todo recorte dentro dele é deduzido uma vez.
- **Um acabamento de parede**: cada camada de acabamento do tipo de parede cobre uma face da parede, medida como a parede, com as mesmas aberturas deduzidas. Um acabamento é uma camada da parede: é listado em Acabamentos e não é somado à área da parede, de modo que uma parede com uma porta nunca é contada duas vezes.

Isso é o **padrão CadCraft**: toda abertura é deduzida, qualquer que seja o seu tamanho; os comprimentos das paredes são ao longo da linha de centro; as ombreiras não são medidas. É o que todo projeto usa até você escolher outro método.

## Escolha um método de medição

Acima da tabela, **Método de medição** lista os métodos que acompanham o BimCraft, e **Carregar um arquivo de método** carrega o do seu escritório. A escolha é salva no arquivo IFC, como uma etapa de desfazer, e três coisas a seguem de imediato: as tabelas, as quantidades líquidas salvas no arquivo e o levantamento enviado ao TakeoffCraft. A regra acima de cada tabela passa a começar pelo método, a sua fonte, a data em que a fonte foi lida e as palavras **Não verificado por um quantitativista**.

Um método é um pequeno arquivo de fatos, não código de programa. Para cada quantidade ele diz:

- **a menor abertura deduzida**: por exemplo, uma abertura de 0.5 m² ou menos permanece na área da parede;
- **como as junções de paredes são medidas**: ao longo da linha de centro; ou com uma parede que termina contra outra medida até a face dessa parede; ou com cada extremidade de parede que encontra outra medida até a face próxima;
- **se as ombreiras são medidas** para um acabamento (os retornos do acabamento nas aberturas), como área ou, quando rasas, como comprimento. A profundidade de uma ombreira é tomada como metade da espessura da parede;
- **o que ele diz sobre alvenaria**: como é medida, e qualquer desperdício ou margem de argamassa que informe.

Os métodos que acompanham o BimCraft:

| Método | Paredes: menor abertura deduzida | Acabamentos de parede | Forros | Alvenaria |
|---|---|---|---|---|
| Padrão CadCraft | toda abertura | toda abertura | todo recorte | sem margens |
| RICS NRM 2 (Reino Unido), 2ª edição 2021 | 0.5 m² ou menos permanece | 1 m² ou menos permanece | 1 m² ou menos permanece | por área; sem percentuais informados |
| AAQS Standard Method for Africa 2015 | 0.5 m² ou menos permanece | 0.5 m² ou menos permanece | 0.5 m² ou menos permanece | por área; medida líquida, 0% de desperdício |
| IS 1200 (Índia), 1976, alvenaria | 0.1 m² ou menos permanece | padrão (veja abaixo) | padrão | por volume |
| BIA Technical Note 10 (Estados Unidos), 2009 | toda abertura | padrão | padrão | 5% de desperdício em unidades, 15% em argamassa |

Leia estes limites antes de confiar em um método:

- **Nenhum quantitativista verificou nenhum deles.** Cada um foi feito lendo a fonte indicada e registrando os seus números com as cláusulas de onde vêm. Se você é um quantitativista e pode verificar algum, os criadores do aplicativo gostariam de saber.
- Quando uma regra não pôde ser lida na fonte, o método diz **não confirmada** para ela e o padrão CadCraft é usado. Nenhum método que acompanha o BimCraft tem uma regra confirmada para junções de parede, ombreiras ou pisos, de modo que estes são medidos do jeito padrão em todos eles.
- A IS 1200 deduz as aberturas no reboco em três faixas. Um arquivo de método ainda não consegue conter faixas, de modo que os acabamentos de parede usam o padrão nesse método, e a regra diz isso.
- O Standard System of Measuring Building Work sul-africano **não** está entre eles: o seu texto não pôde ser lido. O método AAQS para a África diz que foi feito sobre a edição de 1991 desse sistema, mas é um documento diferente.
- A BIA Technical Note 10 é uma nota de orçamento do setor, não um método padrão de medição.
- Uma abertura exatamente do menor tamanho segue as próprias palavras do método ("não excedendo", "menor que"). Tamanhos dentro de 2 partes em 10 000 dele contam como exatamente ele.
- Sob um método, a área lateral líquida de uma parede e a área líquida de um piso ou forro, no arquivo, seguem o método, e o conjunto de quantidades informa o seu nome. As áreas brutas e os volumes no arquivo permanecem como desenhados.

**Notas sobre este método**, sob o seletor, diz o que cada fonte deixa em aberto. **Abrir a fonte** vai ao documento.

### O método próprio do seu escritório

Um arquivo de método é JSON no formato `cadcraft-measurement-method`. Cada valor nele nomeia a cláusula de onde vem; um valor sem cláusula é recusado. O arquivo é verificado quando você o carrega, um campo errado é nomeado, e nada é usado de um arquivo que não passa. Uma vez escolhido, o arquivo é salvo dentro do projeto, de modo que o projeto abre igual em outro computador. O seu id é um nome simples seu (pode não ser o id de um método que acompanha o aplicativo).

## Tijolos, blocos e argamassa

**Tipos de parede: dados de levantamento** conta as unidades e a argamassa de cada tipo de parede cuja unidade tem um comprimento e uma altura (veja [Dê a um tipo os seus dados de levantamento](topic:wall-assemblies#give-a-type-its-takeoff-data)). Estas são as fórmulas, exatamente como são calculadas:

- **Unidades por área de uma folha** = 1 / ((comprimento da unidade + junta) × (altura da unidade + junta)). Um tijolo de 215 × 65 mm com uma junta de 10 mm: 1 / (225 × 75 mm) = 59.26 por m².
- **Unidades em largura através de uma folha** = (espessura da folha + junta) / (largura da unidade + junta), arredondado para um número inteiro, no mínimo 1. Uma folha de 102.5 mm de tijolos de 102.5 mm é 1; uma parede de 215 mm dos mesmos tijolos é 2.
- **Unidades** = unidades por área × unidades em largura × a área líquida da face da parede, somadas sobre as folhas de alvenaria do tipo.
- **Unidades a encomendar** = unidades × (1 + desperdício % / 100), arredondado para cima em uma unidade inteira. O desperdício é o que foi digitado no tipo; sem nenhum digitado, o do método, se ele informar um; senão 0%.
- **Argamassa** = área líquida × espessura da folha, menos o volume das unidades (unidades × comprimento × altura × largura), depois mais o percentual extra digitado no tipo para furos ou perfurações, depois mais a margem do método, se ele informar uma. Precisa da largura da unidade.

O que se assume: toda folha de alvenaria de um tipo é feita de uma só unidade desse tipo; uma folha mais espessa que uma largura de unidade é contada como essa quantidade de larguras de unidade, cada uma como uma folha assentada no sentido do comprimento, de modo que unidades cortadas, fechos e peças especiais não são contados à parte; quando nenhuma camada está marcada como feita da unidade, as camadas do núcleo são tomadas como as folhas, e a nota acima da tabela diz isso. **Quantidade** é o preço unitário vezes aquilo a que o preço unitário se refere, que agora também pode ser uma unidade a encomendar, 1000 unidades a encomendar ou um m³ de argamassa.

As marcas são a etiqueta IFC dos elementos: altere uma em **Propriedades** (Etiqueta) e a tabela acompanha. Para todo modelo IFC, desenhado ou não, [Somar quantidades, listar elementos e tabelar espaços](topic:quantity-totals) soma qualquer propriedade.

## Cotas

A planta mostra o comprimento de cada parede desenhada ao longo da sua face externa (uma parede interna: ao longo de uma face) e, para uma parede com portas ou janelas, uma cadeia dos cantos até cada abertura. {{ui:Cotas}} na barra do modelo as oculta e as mostra de novo.

## Salve a planta como PDF

1. Mostre o nível que você quer e defina as unidades no painel **Níveis**.
2. Clique em {{ui:Imprimir}} na barra do modelo.
3. O BimCraft salva "<arquivo> — <nível>.pdf": a planta em preto e branco na maior escala padrão que cabe na página (1/4" = 1'-0", 1/8" = 1'-0" … em Letter em pés e polegadas; 1:50, 1:100 … em A4 em milímetros), com as paredes preenchidas, portas, janelas, nomes e áreas dos ambientes, cotas, e uma faixa de título com o nível, o arquivo, a altura do corte, a data e a escala.

O PDF é desenhado como linhas e texto, de modo que fica nítido em qualquer zoom e o seu texto pode ser pesquisado.

## Bom saber

- As tabelas listam o que as ferramentas de desenho criaram. Portas e janelas vindas de outro programa aparecem em Totais de quantitativos.
- Para orçar a obra, entregue as quantidades ao TakeoffCraft: veja [Quantidades para o TakeoffCraft](topic:takeoff). O download em CSV permanece para uma planilha.
