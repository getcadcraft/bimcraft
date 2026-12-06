---
title: Famílias e os seus tamanhos
summary: Portas, janelas e móveis vêm em famílias. Cada tamanho de uma família é um tipo no arquivo IFC, então a lista de tipos fica curta no BimCraft enquanto outros programas leem tipos simples.
keywords: família, famílias, tipo, tipos, tamanho, tamanhos, tipo de porta, tipo de janela, mobiliário, mesa, prateleira, armário, novo tamanho, duplicar, posicionar família, arquivo de família, ccfamily, biblioteca IFC, biblioteca do projeto, grupo, visibilidade, IfcDoorType, IfcWindowType, IfcGroup
from: 15adb031
---

## O que é uma família

Uma família é um tipo de coisa em vários tamanhos: uma porta de giro simples que vem com 32, 36 e 42 polegadas de largura, ou uma mesa que vem comprida e curta. No BimCraft você vê a família uma vez, com os seus tamanhos abaixo dela, em vez de uma longa lista de tipos.

O IFC não tem famílias. No arquivo, cada tamanho é um tipo comum (um tipo de porta, de janela, de mobiliário…), e a família é um grupo que lista os seus tamanhos. Outros programas BIM leem os tipos e o grupo como estão; o BimCraft lê a família de volta a partir deles.

## Onde encontrá-las

- O grupo **Famílias** do navegador de projeto lista as famílias deste modelo, com quantos tamanhos cada uma tem e quantas estão posicionadas. Abaixo delas ficam as **Famílias iniciais**: as portas e janelas das ferramentas Porta e Janela, e uma mesa, um módulo de prateleira e um armário de base.
- {{ui:Build}} › {{ui:Famílias…}} mostra a mesma lista em uma janela.
- Clique em uma família para abri-la: os seus tamanhos, os valores de cada tamanho e quantos elementos usam cada um.

## Portas e janelas

As ferramentas Porta e Janela listam as famílias daquele tipo, e ao lado delas uma **lista de tamanhos**. Escolha um tamanho, ou digite **W** e **H**: uma largura e altura que nenhum tamanho tem ainda se tornam um novo tamanho da família quando você posiciona a porta. Portas do mesmo tamanho compartilham um tipo.

Em {{ui:Propriedades}}, uma porta ou janela selecionada mostra a sua **Família** e o seu **Tamanho**. Escolha outro tamanho da lista, ou digite uma nova largura ou altura. {{ui:Abrir a família}} abre a família a que ela pertence.

O batente de cada porta ou janela acompanha a espessura da própria parede, como antes das famílias. O tipo do tamanho também mantém a porta desenhada em uma parede de 140 mm, para os programas que leem tipos.

## Novo tamanho a partir desta família

1. Abra a família.
2. Em **Novo tamanho a partir desta família**, digite os seus valores (Largura, Altura e os demais parâmetros da família) e, se quiser, um nome. Sem nome, ele recebe um nome a partir dos seus valores.
3. Clique em {{ui:Criar o tamanho}}.

Dois tamanhos não podem ter os mesmos valores. **Renomear** altera o nome de um tamanho; **Remover** retira um tamanho que ninguém usa; **Selecionar** escolhe os elementos daquele tamanho.

## Posicione mobiliário

1. {{ui:Build}} › {{ui:Posicionar família}}, ou {{ui:Posicionar}} na janela de uma família.
2. Na barra, escolha a família e o seu tamanho.
3. Clique na planta para posicioná-la no nível. Pressione {{key:R}} para girá-la 90° antes de clicar. {{key:Esc}} para.

As **Propriedades** de uma peça posicionada mostram o seu tamanho, onde ela está e quanto está girada; {{key:Delete}} a remove. Cada peça de um tamanho compartilha a forma desse tamanho, então alterar a família altera todas elas.

## Categorias

Ao criar uma família ({{ui:Nova família}}), você escolhe a sua categoria: portas, janelas, mobiliário, marcenaria, aparelhos, aparelhos sanitários, luminárias, equipamentos e acessórios elétricos, equipamentos mecânicos, pilares estruturais, estrutura e fundações, equipamentos especiais, sinalização, terreno, plantio, entourage ou **Modelo genérico**. Cada categoria traz a classe IFC e o tipo predefinido em que a família é escrita (uma família de iluminação vira um IfcLightFixture, um pilar estrutural vira um IfcColumn), a forma como ela é hospedada por padrão e se ela aparece na planta.

- O grupo **Famílias** do navegador de projeto e a janela de famílias listam as famílias por categoria; a lista **Mostrar categoria** da janela a restringe a uma.
- {{ui:Salvar tabela de famílias}} na janela de famílias salva uma tabela das famílias posicionadas, contadas por categoria, família e tamanho.
- Uma família feita antes das categorias aparece como **Modelo genérico** (ou como a categoria que o seu tipo representa, como Portas) e mantém a classe IFC que tinha.
- Uma categoria gravada como classe IFC própria exige um arquivo que tenha essa classe: em um arquivo IFC2X3, as classes que esse formato não tem (tomadas, sinalizações, elementos geográficos) são gravadas como elementos de construção genéricos (building element proxy).
- A lista é um arquivo de dados (`family-categories.json` no aplicativo); uma categoria é acrescentada adicionando uma linha a ele.

## Hospede uma família em uma superfície

Enquanto você posiciona uma família, ela segue a face sob o ponteiro. A barra mostra como ela está hospedada e o que está sob o ponteiro; o botão de modo (ou {{key:H}}) alterna entre quatro modos:

| Modo | O que faz |
|---|---|
| Face sob o ponteiro | A superfície superior de um piso (desenhado ou feito sobre as paredes), um plano de telhado ou um plano de referência sob o ponteiro, ou, para luminárias e terminais de ar, o forro (um forro desenhado, senão a face inferior do piso acima, senão a altura do nível) |
| Nível | O próprio nível (ou o plano de trabalho, quando é um plano de referência horizontal) |
| Face vertical | A face da parede (ou o plano de referência vertical) mais próxima do ponteiro, com as costas na parede e voltada para fora, na altura de montagem da categoria |
| Livre | Sem hospedeiro: onde o ponteiro está, na altura do solo |

Cada categoria começa no seu próprio modo (mobiliário no nível, iluminação no forro, tomadas em uma face de parede). Uma família hospedada em um piso, plano de telhado, parede ou plano de referência continua presa: quando esse hospedeiro se move, a família se move com ele. Se o hospedeiro for excluído, a família fica onde estava. Um plano de telhado define a altura em que a família fica; a família permanece em pé.

Para mover uma família posicionada para outro hospedeiro, selecione-a e escolha {{ui:Escolher nova hospedagem}} em {{ui:Propriedades}}, pressione {{key:H}} para escolher o modo e clique na superfície. {{key:Esc}} para. Cada alteração é um passo de desfazer.

## Tamanhos a partir de uma tabela

{{ui:Tamanhos de uma tabela…}} na janela de uma família lê um arquivo CSV (vírgula, ponto e vírgula ou tabulação). A primeira linha nomeia as colunas: o nome ou rótulo de um parâmetro e, opcionalmente, `Name`. Os comprimentos são em milímetros, a menos que você escreva uma unidade (`1.2 m`, `36 in`); colunas Sim / Não aceitam `yes`, `no`, `true`, `false`, `1` ou `0`, e um parâmetro sem coluna mantém o seu valor padrão. Cada linha vira um tamanho, em um único passo que você pode desfazer; um tamanho que já existe é ignorado. Uma linha que não pode ser lida, ou que a família não consegue desenhar, recusa a tabela inteira e informa a sua linha. No máximo 200 linhas e 1 MB. {{ui:Salvar os tamanhos como tabela}} grava a mesma tabela de volta.

## Definido em cada elemento

Um parâmetro marcado como **Por elemento** no editor (um Sim / Não que acrescenta uma travessa, uma etiqueta ou um material) não faz parte de um tamanho: duas portas de um mesmo tamanho podem diferir. Selecione o elemento, e **Propriedades** mostra esses parâmetros; altere um, e aquele elemento é desenhado de novo com a sua própria forma (mobiliário e aparelhos recebem forma própria; portas e janelas são refeitas nas suas paredes). Defina todos de volta aos padrões, e ele volta à forma do seu tamanho.

## Nível de detalhe

{{ui:Build}} › {{ui:Famílias…}} › **Nível de detalhe** define, para cada família do modelo, o que é salvo nos sólidos e desenhado nos símbolos de planta: **Fino** mantém tudo; **Médio** e **Grosso** deixam de fora as partes que o editor marca como mais finas (arquivos menores, vistas mais rápidas). **Automático** salva tudo e deixa a vista de uma folha escolher pela escala: 1:50 e maiores, finos; 1:100, médio; 1:200 e menores, grosso. Um passo que você pode desfazer.

## Duplique uma família

Você não precisa começar do zero. {{ui:Duplicar}} copia uma família com os seus parâmetros, sólidos e tamanhos sob um novo nome. Altere a cópia no editor; a original permanece como estava.

## Arquivos de família

- {{ui:Salvar o arquivo da família}} salva um `.ccfamily.json`: os parâmetros, sólidos e tamanhos da família. Abra-o em outro modelo com {{ui:Abrir um arquivo de família…}} no grupo Famílias.
- {{ui:Salvar como IFC}} salva a família como um pequeno arquivo IFC: os tipos dos seus tamanhos e o seu grupo, declarados por uma biblioteca de projeto IFC. Outros programas o abrem como um conjunto de tipos; o BimCraft o abre de novo como família.

Um arquivo de família aberto aqui é lido como dados e verificado antes de qualquer coisa ser gravada. Uma família cuja chave já está no modelo entra como uma família separada. Uma família que contém outras (veja Famílias dentro, na ajuda do editor) traz essas consigo: o arquivo as lista, e o modelo mantém as que já tem.

## Famílias na Biblioteca

Abra {{ui:Famílias…}} e escolha {{ui:Da Biblioteca…}} para ver as famílias que foram compartilhadas na Biblioteca. {{ui:Adicionar a este projeto}} lê uma delas como um arquivo de família: o BimCraft verifica cada campo antes de criar qualquer coisa, a família entra como uma família própria e abre no editor. Adicioná-la é um passo de desfazer. Para compartilhar as suas, use {{ui:Salvar todas como biblioteca}} e envie o arquivo para a Biblioteca (a equipe da Biblioteca publica um arquivo de família com um comando, e cada família é um item próprio com os seus tamanhos). Se a Biblioteca não puder ser acessada, a lista informa isso e nada muda.

## Tipos de outros programas

Tipos feitos por outros programas aparecem também no grupo Famílias, agrupados por um palpite: pela parte do nome dos seus elementos antes do primeiro dois-pontos, ou pelos nomes de tipo que diferem apenas nos números. A janela de famílias diz qual palpite usou. Eles são listados e você pode selecionar os seus elementos, mas não são editados aqui: não têm uma receita de família.

:::note
As portas e janelas iniciais são desenhadas exatamente como eram antes das famílias. Arquivos feitos antes das famílias abrem sem alterações: as suas portas e janelas aparecem sob a sua família, com os tamanhos em uso, e passam para um tamanho próprio na primeira vez que você as altera.
:::

Veja também [Edite uma família](topic:family-editor) e [Portas e janelas](topic:doors-and-windows).
