---
title: Tabelas, cotas e um PDF da planta
summary: Tabelas de portas, janelas, paredes e ambientes que mudam à medida que você desenha, cotas na planta, e a planta de um nível salva como PDF em uma escala padrão.
keywords: tabela, tabela de portas, tabela de janelas, tabela de paredes, tabela de ambientes, quantitativos, levantamento, área, csv, planilha, cotas, cota, imprimir, pdf, plotar, escala, 1/4", 1:50, folha
from: 55751282
---

## O que você vai fazer

Veja o que o edifício que você desenhou soma, enquanto desenha: quantas portas e janelas de cada tamanho, quanto de parede de cada tipo, quão grande é cada ambiente. Coloque cotas na planta e salve-a como PDF para imprimir ou enviar.

## Tabelas

Com {{ui:Desenhar}} ligado, **Tabelas** no painel esquerdo mostra uma tabela de cada vez:

- **Portas** e **Janelas**: cada uma pela sua marca (D1, D2 … e W1 …, dadas à medida que você as posiciona), o seu tipo, largura, altura (e peitoril), nível e a parede em que está.
- **Paredes por tipo**: para cada tipo de parede, quantas paredes, a sua espessura, o seu comprimento total e a sua área lateral como **Área bruta**, **Deduções** e **Área líquida**, com um total.
- **Ambientes**: número, nome, nível, área e perímetro, com a área total.
- **Pisos**: cada piso com o seu nível, tipo e espessura, e a sua área bruta, deduções e área líquida.
- **Acabamentos**: cada camada de acabamento dos tipos de parede (por material e lado da parede) e os forros, com o número de faces e bruta, deduções e líquida.
- **Tipos de parede: dados de quantitativo**: o que foi digitado uma vez em cada tipo de parede (unidade, argamassa, taxa), com o número de paredes, o seu comprimento e a área líquida, e a taxa vezes a quantidade medida. Veja [Composições de parede](topic:wall-assemblies).
- **Acabamentos por ambiente**, **Acabamentos por parede**, **Acabamentos por zona** e **Quantidades de acabamento**: o que cobre cada ambiente, com áreas, contagens de peças incluindo cortes e volumes de substrato. Veja [Acabamentos de ambientes e tabelas de acabamento](topic:room-finishes).
- As suas próprias **configurações**: uma tabela que você agrupou, totalizou e salvou com um nome. Veja [Organize, salve e exporte uma tabela](topic:schedule-layouts).

**Um modelo de outro programa.** Quando você abre um arquivo IFC em vez de desenhar o modelo, **Portas**, **Janelas**, **Paredes por tipo** e **Ambientes** listam também as portas, janelas, paredes e espaços próprios do arquivo. As suas medidas vêm do próprio elemento (a largura e a altura totais de uma porta), senão dos conjuntos de quantidades do arquivo, senão são medidas a partir da forma do elemento: o comprimento e a espessura de uma parede a partir do menor retângulo em volta dela na planta, e a altura a partir da sua forma. A área de um ambiente é a área líquida de piso que o arquivo informa, quando informa uma, senão é medida a partir do contorno do espaço. A marca é a etiqueta do elemento, ou o seu nome.

As tabelas mudam a cada alteração. Clique em uma linha, ou em um único número, para escolher os elementos de onde ele vem. {{ui:Baixar CSV}} salva a tabela, para abrir em uma planilha; {{ui:Baixar Excel}} e {{ui:Copiar para o Google Planilhas}} ficam abaixo dela. **Acabamentos de ambientes** e **Especificação** ([Escreva a especificação a partir do modelo](topic:specification)) abrem a partir do mesmo lugar.

## Área e volume de cada camada

Escolha **Camadas: área e volume** na lista de Tabelas. Ela tem uma linha para cada camada de cada tipo de parede, piso, cobertura e forro em uso: o elemento, o tipo e o seu LOD, a camada (contada a partir do lado externo de uma parede, ou do topo de um piso, cobertura ou forro), o seu material e função, a sua espessura, quantos elementos há, a **área líquida** e o **volume**.

- A área é a área líquida dos elementos daquele tipo, medida exatamente como em Paredes por tipo, Pisos e Acabamentos, pelo método de medição do projeto. Uma cobertura é medida na inclinação; nenhum método de medição tem uma regra para coberturas.
- O volume é essa área vezes a espessura da própria camada.
- Um piso, cobertura ou forro sem tipo é uma linha: uma camada da sua própria espessura.
- Uma câmara de ar é listada com a sua área e deixada de fora do volume total. Uma membrana tem área e nenhum volume.

Clique em uma linha para escolher os seus elementos. {{ui:Baixar CSV}} salva a tabela.

## Como as áreas são medidas

Cada área são três números que se somam: a bruta menos as deduções é a líquida. A regra está escrita acima de cada uma destas tabelas, e é uma única regra: as tabelas, as quantidades salvas no arquivo IFC e o quantitativo enviado ao TakeoffCraft usam todas a mesma.

- **Uma parede**: a bruta é uma face da parede, o seu comprimento ao longo da linha de centro vezes a sua altura (a face real para uma parede com topo ou base com forma). Cada porta, janela e outra abertura é deduzida, largura vezes altura, cada abertura uma vez.
- **Um piso ou um forro**: a bruta é a área dentro do seu contorno. Cada abertura e recorte dentro dele é deduzido uma vez.
- **Um acabamento de parede**: cada camada de acabamento do tipo de parede cobre uma face da parede, medida como a parede, com as mesmas aberturas deduzidas. Um acabamento é uma camada da parede: ele é listado em Acabamentos e não é somado à área da parede, então uma parede com uma porta nunca é contada duas vezes.

Essa é a **medição padrão do CadCraft**: toda abertura é deduzida, qualquer que seja o seu tamanho; os comprimentos das paredes são ao longo da linha de centro; os reveses não são medidos. É o que todo projeto usa até que você escolha outro.

## Escolha um método de medição

Acima da tabela, **Método de medição** lista os métodos que vêm com o BimCraft, e **Carregar um arquivo de método** recebe o do método do seu escritório. A escolha é salva no arquivo IFC, como um passo de desfazer, e três coisas a seguem de imediato: as tabelas, as quantidades líquidas salvas no arquivo e o quantitativo enviado ao TakeoffCraft. A regra acima de cada tabela então começa com o método, a sua fonte, a data em que a fonte foi lida, e as palavras **Não verificado por um engenheiro de quantitativos**.

Um método é um pequeno arquivo de dados, não código de programa. Para cada quantidade ele diz:

- **a menor abertura deduzida**: por exemplo, uma abertura de 0.5 m² ou menor fica na área da parede;
- **como as uniões de paredes são medidas**: ao longo da linha de centro; ou com uma parede que termina contra outra medida até a face dessa parede; ou com cada extremidade de parede que encontra outra medida até a face mais próxima;
- **se os reveses são medidos** para um acabamento (os retornos do acabamento nas aberturas), como área ou, quando rasos, como comprimento. A profundidade de um revés é tomada como metade da espessura da parede;
- **o que ele diz sobre alvenaria**: como é medida, e qualquer margem de perda ou de argamassa que ele informe.

Os métodos que vêm com o BimCraft:

| Método | Paredes: menor abertura deduzida | Acabamentos de parede | Forros | Alvenaria |
|---|---|---|---|---|
| Padrão do CadCraft | toda abertura | toda abertura | todo recorte | sem margens |
| RICS NRM 2 (Reino Unido), 2ª edição 2021 | 0.5 m² ou menos fica | 1 m² ou menos fica | 1 m² ou menos fica | por área; sem percentuais informados |
| AAQS Standard Method for Africa 2015 | 0.5 m² ou menos fica | 0.5 m² ou menos fica | 0.5 m² ou menos fica | por área; medida líquida, 0% de perda |
| IS 1200 (Índia), 1976, alvenaria | 0.1 m² ou menos fica | padrão (veja abaixo) | padrão | por volume |
| BIA Technical Note 10 (Estados Unidos), 2009 | toda abertura | padrão | padrão | 5% de perda em unidades, 15% em argamassa |

Leia estes limites antes de confiar em um método:

- **Nenhum engenheiro de quantitativos verificou nenhum deles.** Cada um foi feito lendo a fonte citada e registrando os seus números com a cláusula de onde vêm. Se você é engenheiro de quantitativos e pode verificar um, os criadores do aplicativo gostariam de ouvi-lo.
- Quando uma regra não pôde ser lida na fonte, o método diz **não confirmada** para ela, e o padrão do CadCraft é usado. Nenhum método que vem com o BimCraft tem uma regra confirmada para uniões de paredes, reveses ou pisos, então esses são medidos do modo padrão em todos eles.
- A IS 1200 deduz aberturas em reboco em três faixas. Um arquivo de método ainda não consegue conter faixas, então os acabamentos de parede usam o padrão nesse método, e a regra diz isso.
- O South African Standard System of Measuring Building Work **não** está entre eles: o seu texto não pôde ser lido. O método AAQS para a África diz que foi baseado na edição de 1991 desse sistema, mas é um documento diferente.
- A BIA Technical Note 10 é uma nota de estimativa do setor, não um método padrão de medição.
- Uma abertura exatamente do menor tamanho segue as próprias palavras do método ("não excedendo", "menor que"). Tamanhos dentro de 2 partes em 10 000 dele contam como exatamente ele.
- Sob um método, a área lateral líquida de uma parede e a área líquida de um piso ou forro do arquivo seguem o método, e o conjunto de quantidades informa o nome dele. As áreas brutas e os volumes do arquivo permanecem como desenhados.

**Notas sobre este método**, sob o seletor, diz o que cada fonte deixa em aberto. **Abrir a fonte** vai ao documento.

### O método próprio do escritório

Um arquivo de método é um JSON no formato `cadcraft-measurement-method`. Cada valor nele nomeia a cláusula de onde vem; um valor sem cláusula é recusado. O arquivo é verificado quando você o carrega, um campo errado é nomeado, e nada é usado de um arquivo que não passa. Depois de escolhido, o arquivo é salvo dentro do projeto, para que o projeto abra do mesmo jeito em outro computador. O seu id é um nome simples seu (ele não pode ser o id de um método que vem com o aplicativo).

## Tijolos, blocos e argamassa

**Tipos de parede: dados de quantitativo** conta as unidades e a argamassa de cada tipo de parede cuja unidade tem um comprimento e uma altura (veja [Dê ao tipo os seus dados de quantitativo](topic:wall-assemblies#give-a-type-its-takeoff-data)). Estas são as fórmulas, exatamente como calculadas:

- **Unidades por área de uma folha** = 1 / ((comprimento da unidade + junta) × (altura da unidade + junta)). Um tijolo de 215 × 65 mm com junta de 10 mm: 1 / (225 × 75 mm) = 59.26 por m².
- **Unidades de largura através de uma folha** = (espessura da folha + junta) / (largura da unidade + junta), arredondado para um número inteiro, no mínimo 1. Uma folha de 102.5 mm de tijolos de 102.5 mm é 1; uma parede de 215 mm dos mesmos tijolos é 2.
- **Unidades** = unidades por área × unidades de largura através × a área líquida da face da parede, somada sobre as folhas de alvenaria do tipo.
- **Unidades a encomendar** = unidades × (1 + perda % / 100), arredondado para cima para uma unidade inteira. A perda é a que foi digitada no tipo; sem nenhuma digitada, a do método, se ele informar uma; senão 0%.
- **Argamassa** = área líquida × espessura da folha, menos o volume das unidades (unidades × comprimento × altura × largura), depois mais o percentual extra digitado no tipo para furos ou perfurações, depois mais a margem do método, se ele informar uma. Precisa da largura da unidade.

O que se supõe: cada folha de alvenaria de um tipo é feita da única unidade do tipo; uma folha mais espessa que uma largura de unidade é contada como essas larguras de unidade, cada uma como uma folha assentada no comprimento, então tijolos cortados, fechos e peças especiais não são contados à parte; onde nenhuma camada é marcada como feita da unidade, as camadas do núcleo são tomadas como as folhas, e a nota acima da tabela diz isso. **Quantidade** é a taxa vezes aquilo a que a taxa se refere, que agora também pode ser uma unidade a encomendar, 1000 unidades a encomendar ou um m³ de argamassa.

As marcas são a etiqueta IFC dos elementos: altere uma em {{ui:Propriedades}} (Etiqueta) e a tabela acompanha. Para todo modelo IFC, desenhado ou não, [Some quantidades, liste elementos e tabele espaços](topic:quantity-totals) soma qualquer propriedade.

## Dimensões

A planta mostra o comprimento de cada parede desenhada ao longo da sua face externa (uma parede interna: ao longo de uma face) e, para uma parede com portas ou janelas, uma corrente dos cantos até cada abertura. {{ui:Dimensões}} na barra do modelo as oculta e as mostra de novo.

## Salve a planta como PDF

1. Mostre o nível que você quer e defina as unidades no painel **Níveis**.
2. Clique em {{ui:Imprimir}} na barra do modelo.
3. O BimCraft salva "<arquivo> — <nível>.pdf": a planta em preto e branco na maior escala padrão que cabe na página (1/4" = 1'-0", 1/8" = 1'-0" … em Carta, em pés e polegadas; 1:50, 1:100 … em A4, em milímetros), com as paredes preenchidas, portas, janelas, nomes e áreas dos ambientes, cotas, e uma faixa de título com o nível, o arquivo, a altura de corte, a data e a escala.

O PDF é desenhado como linhas e texto, então fica nítido em qualquer zoom e o seu texto pode ser pesquisado.

## Bom saber

- As tabelas listam o que as ferramentas de desenho criaram. Portas e janelas de outros programas aparecem em Totais de quantitativos.
- Para orçar a obra, envie os quantitativos ao TakeoffCraft: veja [Quantitativos para o TakeoffCraft](topic:takeoff). O download em CSV continua para uma planilha.
