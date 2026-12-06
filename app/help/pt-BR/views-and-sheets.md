---
title: Vistas, intervalos de vista e as suas próprias pranchas
summary: Encontre cada planta, elevação, corte, vista 3D, tabela e prancha no navegador de projeto, defina como cada planta é cortada e o que mostra, faça chamadas, desenhe linhas e hachuras em uma só vista, guarde configurações em modelos de vista e organize pranchas próprias.
keywords: somente anotações, verificar anotações, esmaecer o modelo, ocultar o modelo, isolar anotações, chamada, vista de chamada, vista de detalhe, planta ampliada, desenho, linhas de detalhe, linhas de desenho, hachura, região hachurada, região preenchida, padrão de preenchimento, planta de forro refletida, rcp, planta de forro, grade de forro, luminárias, navegador de projeto, vistas, intervalo de vista, recorte, região de recorte, vista recortada, escala da vista, sobreposição, mostrar outro nível, meio-tom, plano de corte, altura de corte, topo, base, profundidade da vista, visibilidade, categorias, ocultar na vista, modelo de vista, modelos, prancha, pranchas, legenda, janela de visualização, escala, organizar pranchas, layout, pdf, configurações da planta, navegador
from: 5b2f8442
---

## O que você vai fazer

Trabalhe do jeito como os projetos BIM são organizados: cada vista em uma só lista, cada planta cortada onde você quer, as mesmas configurações para várias plantas por meio de um modelo, e pranchas que você mesmo organiza.

## O navegador de projeto

1. Ative {{ui:Desenhar}}. O painel à esquerda tem um {{ui:Navegador do projeto}} sob os modelos.
2. Ele lista:
   - **Plantas baixas**: cada nível. Clique em uma para ver a sua planta. O botão de controle deslizante ao lado dela define o seu intervalo de vista (abaixo). Uma planta que segue um modelo mostra o nome do modelo.
   - **Plantas de forro**: a planta de forro refletida de cada nível (abaixo).
   - **Chamadas**: cada chamada com a vista em que é desenhada, e {{ui:Nova chamada}}. **Ausentes** lista chamadas cujas vistas não existem mais.
   - **Elevações** e **Cortes**: os quatro lados e cada linha de corte. Clique em uma para abri-la como uma vista na mesma área de desenho onde as plantas aparecem, do mesmo modo que uma planta baixa se abre. A aberta é marcada como atual, e um clique em uma linha de planta leva você de volta à planta. O conjunto de desenhos (as pranchas em que essas vistas são desenhadas) tem o seu próprio botão, {{ui:Conjunto de pranchas…}}, sob **Pranchas**. Veja [Editar em elevações e cortes](topic:edit-in-elevations).
   - **Vistas 3D**: as vistas que você salvou com {{ui:Vistas}}.
   - **Tabelas**: clique em uma para mostrá-la sob a planta.
   - **Pranchas**: as pranchas que você fez, {{ui:Nova prancha}}, e {{ui:Conjunto de pranchas…}} para o conjunto inteiro feito a partir do modelo.
   - **Modelos de vista**, com {{ui:Novo modelo de vista}}, e **Vínculos** (os modelos vinculados).
   - Muitas vistas? Mantenha-as em pastas próprias com {{ui:Por pasta}} (veja Pastas próprias, abaixo).

## Defina o intervalo de vista de uma planta

1. Clique no botão de controle deslizante ao lado de um nível em **Plantas baixas**.
2. Defina as alturas, acima desse nível:
   - **Cortar em**: onde a planta corta paredes, portas e janelas (1200 mm, cerca de 4 pés, a menos que você altere).
   - **Topo**: coisas acima do corte e abaixo do topo são desenhadas tracejadas (um armário alto, uma viga). Deixe vazio para a altura do nível.
   - **Base** e **Profundidade abaixo da base**: coisas mais baixas que o corte são desenhadas em linhas finas até a base, e até essa distância sob ela.
3. Em **Mostrado nesta planta**, desmarque o que esta planta deixa de fora: mobiliário, ambientes, pilares e assim por diante.
4. Para deixar de fora elementos isolados: selecione-os na planta ou na vista 3D, abra o diálogo e clique em {{ui:Ocultar aqui os selecionados}}. {{ui:Mostrar todos}} os traz de volta.
5. Clique em {{ui:Usar estas configurações}}.

A planta é cortada de novo imediatamente, e o conjunto de pranchas e as suas pranchas a acompanham. O corte de uma nuvem de pontos também segue a altura de corte.

## Recorte uma planta, dê-lhe uma escala, mostre outro nível sob ela

As três coisas estão no mesmo diálogo (o botão de controle deslizante ao lado de um nível):

- **Escala**: a escala em que a planta é impressa ({{ui:Imprimir}} na barra da planta) e com que entra em uma prancha. **Ajustar** escolhe a maior escala padrão que cabe.
- **Região de recorte**: clique em {{ui:Desenhar na planta…}}, e depois clique em um canto e no canto oposto na planta ({{key:Esc}} para). A planta fora da região é velada na tela, e você ainda pode trabalhar ali; impressa, em pranchas e no conjunto de desenhos, a planta mostra apenas o que está dentro. {{ui:Limpar}} retira o recorte. {{ui:Ajustar}} ajusta o recorte.
- **Sobreposição**: escolha outro nível. As suas paredes, elementos cortados, portas e janelas são desenhadas claras sob esta planta, para alinhar as coisas com o nível de baixo ou de cima. Você não pode selecioná-los aqui, e eles são impressos em cinza claro.

Um modelo de vista leva a escala junto com as alturas e as categorias. A região de recorte e a sobreposição sempre pertencem a uma só planta.

## A planta de forro de um nível

Cada nível tem uma planta de forro refletida ao lado da sua planta baixa: a planta vista de baixo, para dispor os forros e o que pende deles.

1. Clique no nível sob **Plantas de forro** no navegador, ou escolha {{ui:Planta de forro}} ao lado do nível na barra da planta.
2. As paredes são cortadas a 2300 mm (cerca de 7'-6"). O que fica acima desse corte e abaixo da altura do nível é desenhado: forros com a sua grade e uma etiqueta de altura (`CLG 2438`), luminárias, vigas. Portas, janelas e o que fica abaixo do corte são deixados de fora.
3. Para fazer um forro, use {{ui:Forro}} como na planta baixa, depois selecione-o e escolha o seu **Padrão** em Propriedades. Veja [Ambientes, pisos, forros e coberturas](topic:floors-and-roofs).
4. Para pendurar uma luminária nele, posicione o item da biblioteca enquanto a planta de forro estiver sendo mostrada: ele vai em **No forro**. Veja [Posicionar equipamentos e mobiliário da biblioteca](topic:place-from-library).
5. O botão de controle deslizante ao lado de uma planta de forro define o seu corte e topo, escala, categorias, região de recorte e sobreposição, como em uma planta baixa. Plantas de forro não aceitam modelo de vista.

Ela é desenhada do mesmo lado da planta baixa (uma planta refletida, não uma imagem espelhada). Um forro mais baixo que o corte não é desenhado: baixe o corte para a planta de forro desse nível. As plantas de forro vão para as suas próprias pranchas como as plantas; o conjunto de desenhos não as acrescenta por conta própria.

## Faça uma chamada

Uma chamada mostra uma parte de uma planta maior, na sua própria escala, como uma vista própria: uma cozinha, uma escada, um canto de parede.

1. Mostre a planta, a planta de forro ou a chamada a que ela pertence.
2. Escolha {{ui:Anotar}} › {{ui:Chamada}} na barra da planta (ou {{ui:Nova chamada}} no navegador), e depois clique em um canto da área e no canto oposto. {{key:Esc}} para.
3. A chamada é feita em 1:20 (1/2" = 1'-0" em pés e polegadas). O seu retângulo e uma etiqueta redonda são desenhados na planta.
4. Clique na etiqueta com {{ui:Selecionar}}, ou na chamada no navegador, para abri-la: a planta mostra apenas essa área, na escala da chamada. A barra diz {{ui:Chamada:}} e o seu nome; {{ui:Subir}} volta à vista em que ela é desenhada.
5. O botão de controle deslizante ao lado dela (no navegador ou na barra) a renomeia, altera a sua escala, desenha o seu retângulo de novo ou a exclui.

Uma chamada mostra o que a sua vista mostra: o mesmo corte, as mesmas categorias, os forros de uma planta de forro. Uma chamada de uma chamada funciona do mesmo modo. Coloque uma chamada em uma prancha como uma planta; a sua etiqueta então diz onde ela está (`1 / A-501`: a primeira vista na prancha A-501). {{ui:Imprimir}} em uma chamada imprime apenas essa área, na sua escala.

Excluir uma chamada também exclui as chamadas desenhadas dentro dela, e as linhas e hachuras desenhadas nelas (você é consultado antes). Se o nível em que uma chamada é desenhada for excluído, a chamada permanece em **Ausentes** até você excluí-la, e as pranchas em que ela está a informam como ausente.

## Desenhe linhas e hachuras em uma só vista

O desenho é um trabalho 2D que pertence a uma só vista: notas em linhas, uma área hachurada de concreto ou terra, uma região preenchida. Ele nunca fica na vista 3D nem em outra planta.

1. Mostre a planta baixa, a planta de forro ou a chamada em que quer desenhar.
2. Escolha em {{ui:Anotar}} na barra da planta:
   - {{ui:Linha}}: clique onde ela começa e onde termina. A próxima linha começa onde a última terminou; {{key:Enter}} recomeça.
   - {{ui:Polilinha}}: clique nos seus pontos; {{key:Enter}} ou um duplo clique a termina, um clique no seu primeiro ponto a fecha.
   - {{ui:Retângulo}}: dois cantos opostos.
   - {{ui:Região hachurada}}: escolha o **Padrão** (Sólido, Diagonal, Hachura cruzada, Concreto, Isolamento, Terra) e a sua escala na barra, depois clique nos cantos; {{key:Enter}}, um duplo clique ou um clique no primeiro canto a fecham. Com {{ui:Preencher um ambiente}} marcado, um clique em um ambiente hachura o seu contorno.
3. Os pontos encaixam como nas paredes; {{key:Shift}} mantém uma linha em esquadro, e você pode digitar um comprimento como para as paredes. {{key:Backspace}} desfaz o último ponto.

Selecione uma linha ou uma hachura com {{ui:Selecionar}} na planta. Propriedades altera o padrão e a escala de uma hachura e tem {{ui:Mover…}} (clique no ponto de onde mover e depois onde ele vai). {{key:Delete}} a exclui. Cada linha, hachura e alteração é uma etapa.

Linhas e hachuras são impressas com a planta, vão para as suas pranchas com ela e estão no conjunto de desenhos. Desmarque **Anotações** em um intervalo de vista para deixá-las de fora dessa vista.

## Escadas em uma vista

As configurações de uma planta têm **Escadas nesta vista**: contorno, simples, completa ou por escala, com números de pisos e uma linha de quebra. Veja o tópico Escadas e guarda-corpos, seção Como as escadas são desenhadas em uma vista.

## Verifique as anotações de uma vista

Antes de emitir uma planta, você pode tirar o modelo do caminho por um minuto e examinar o que está escrito nela: cada porta tem a sua etiqueta, nenhuma cota está duplicada, a nota está onde deveria estar.

1. Mostre a planta baixa, a planta de forro ou a chamada.
2. Ao lado do tipo da vista, escolha **Somente anotações**: **Modelo esmaecido** desenha paredes, portas, preenchimentos e linhas em cinza claro único e deixa as anotações inteiras; **Modelo oculto** não desenha modelo algum. As marcas de eixo e as marcas de cortes, elevações e chamadas permanecem em ambos. Um aviso na planta diz "Somente anotações" e tem **Desligar**.
3. Escolha um tipo para olhar apenas uma coisa: **Todas as anotações**, **Somente cotas**, **Somente etiquetas** (etiquetas de ambientes), **Somente notas** ou **Somente marcas**.
4. Segure {{key:Shift}} e arraste sobre a planta para pegar as cotas e notas dentro da caixa; um clique pega uma. Apenas anotações são pegas enquanto a chave está ligada. {{key:Delete}} as exclui, e {{key:Ctrl}}+{{key:Z}} as traz de volta.

A chave vale apenas para esta sessão e esta vista. Ela não é salva no arquivo, em uma cópia da vista ou em um modelo de vista, e não altera o que a vista deixa de fora: **Desligar** devolve a planta exatamente como era. Uma vista que deixa anotações de fora no seu intervalo informa isso no aviso; **Mostrá-las para a verificação** as exibe até você desligar a chave, sem alterar as configurações da vista.

{{ui:Imprimir}} com a chave ligada pergunta antes: **Imprimir como mostrado** ou **Imprimir a vista completa**. Pranchas sempre usam a vista completa. Linhas de detalhe e hachuras são desenhadas com o modelo, de modo que Modelo oculto as tira também.

## Guarde as configurações em um modelo de vista

1. Clique em {{ui:Novo modelo de vista}} no navegador, ou em {{ui:Salvar como modelo de vista…}} no intervalo de vista de uma planta (essa planta passa então a usá-lo).
2. Dê-lhe um nome, defina as alturas e categorias, e clique em {{ui:Salvar o modelo de vista}}.
3. No intervalo de vista de qualquer planta, escolha o modelo. A planta assume as suas alturas e categorias; altere o modelo para alterar cada planta que o usa. Elementos que você ocultou um a um permanecem ocultos na sua própria planta.
4. Clique em um modelo no navegador para alterá-lo, renomeá-lo ou excluí-lo. Excluir um deles deixa as suas plantas com as suas configurações como próprias.

## Organize uma prancha própria

1. Clique em {{ui:Nova prancha}}. Digite o seu número e título e escolha o papel.
2. Clique em {{ui:Adicionar}} ao lado de uma planta, planta de forro, chamada, elevação, corte ou tabela. Ela cai no meio da prancha.
3. Arraste-a para onde deve ir. Com ela escolhida, escolha uma **Escala**, ou deixe a escala da própria planta (quando a planta tem uma), senão a escala que cabe em um terço da prancha. {{ui:Tirar da prancha}} a remove.
4. Clique em {{ui:Salvar a prancha}}. Ela é listada em **Pranchas**; clique nela para alterá-la mais tarde.
5. {{ui:Baixar em PDF}} salva essa prancha como uma página.

### Pastas próprias

Um projeto com muitas vistas pode mantê-las juntas em pastas que você nomeia: o conjunto para licença, as vistas da cozinha, a fase 2. Uma pasta pode conter qualquer tipo de vista, e as listas por tipo permanecem como são.

- Alterne o topo do Navegador de projeto entre {{ui:Por tipo}} e {{ui:Por pasta}}. A escolha é guardada neste navegador. Por pasta mostra as suas pastas primeiro, depois **Fora de pasta** com as outras vistas, listadas por tipo.
- {{ui:Nova pasta}} (ou clique com o botão direito) pede um nome de 1 a 60 caracteres. As pastas vão **até três níveis** de profundidade no máximo, e um projeto comporta até 200.
- **Arraste** uma linha de vista para uma pasta para colocá-la nela. Uma vista fica em no máximo uma pasta. Arraste sobre outra vista em uma pasta para pô-la antes ou depois dessa, e arraste uma pasta para reordená-la ou aninhá-la. Arraste uma vista sobre **Fora de pasta** para tirá-la dali.
- **Clique com o botão direito** em uma linha de vista (também em Por tipo) para {{ui:Mover para a pasta}}: a pasta em que ela está fica marcada. O mesmo menu tem {{ui:Mover para cima}} e {{ui:Mover para baixo}}; {{key:Alt+Up}} e {{key:Alt+Down}} fazem isso pelo teclado.
- **Renomeie** uma pasta no lugar com {{key:F2}} ou pelo seu menu. **Excluir** uma pasta pergunta antes e informa que as suas vistas permanecem: elas voltam para **Fora de pasta**, e uma vista nunca é excluída com a sua pasta. Desfazer traz a pasta de volta com o que havia nela.
- O menu de uma pasta tem {{ui:Abrir todas as vistas}} (com guias de vista ativadas, uma guia para cada uma; sem elas, a primeira abre e a linha de status nomeia as demais) e {{ui:Colocar todas em uma nova prancha}}, que abre uma nova prancha com as vistas da pasta nela. Elas incluem as vistas das suas subpastas.
- Uma vista que você duplica cai na mesma pasta da vista de que foi feita. Uma vista que você exclui deixa a sua pasta.
- As pastas são itens de árvore com um estado expandido: use as teclas de seta para se mover entre as linhas, Direita e Esquerda para abrir e fechar uma pasta.
- As pastas são mantidas no arquivo do projeto com as vistas, de modo que voltam quando você o abre, e arquivos mais antigos abrem sem pastas. Elas são apenas para vistas; pranchas e pastas que se preenchem por uma regra ainda não estão construídas.

### Abra uma vista colocada em uma prancha

- **Clique duas vezes** em uma vista colocada no editor de pranchas (ou escolha-a e pressione Enter) para abri-la. Um arrasto a move e nunca a abre.
- **Clique com o botão direito** nela para {{ui:Abrir vista}} ou {{ui:Abrir todas as vistas desta prancha}}. No Navegador do Projeto, o pequeno botão na linha de uma prancha, {{ui:Abrir suas vistas}}, faz o mesmo.
- Com guias de vista ativadas, cada vista abre em uma guia própria; sem elas, a primeira abre e a linha de status nomeia as outras.
- Uma tabela colocada abre a tabela. Uma legenda, uma imagem ou um bloco de notas não tem vista, e a linha de status informa isso.
- O editor de pranchas fecha para mostrar a vista: alterações de prancha que você não salvou não são mantidas. Abrir uma vista não altera nada no modelo e não acrescenta etapa de desfazer.
- **Na prancha**: uma vista aberta que está colocada em uma prancha mostra {{ui:Na prancha A-101}} acima dela (várias pranchas: uma lista curta). Clique nele para abrir essa prancha; a moldura da vista pisca.

## O que você deve ver

- Plantas cortadas nas suas alturas, com o que está acima do corte tracejado e o que você limpou deixado de fora.
- Uma planta recortada, velada na tela fora da sua região e cortada para ela no papel, na escala que você deu.
- Uma planta de forro com as grades dos forros e as suas etiquetas de altura, e as luminárias no forro.
- Chamadas com o seu retângulo e etiqueta na planta, cada uma abrindo na sua própria escala.
- Linhas e hachuras apenas na vista em que você as desenhou.
- As suas pranchas desenhadas de novo a partir do modelo cada vez que você as abre, de modo que sempre correspondem a ele. Uma vista cujo nível ou linha de corte foi excluído é informada, não desenhada.
- Cada alteração aqui é uma etapa: {{key:Mod+Z}} a desfaz.

:::note
Tudo isso é guardado no arquivo IFC como conjuntos de propriedades que outros programas deixam em paz: o intervalo de vista e a planta de forro de cada nível no próprio nível, os modelos, as chamadas e as suas pranchas no projeto. Linhas e hachuras são anotações IFC no seu nível, de modo que outros programas as veem como curvas 2D e áreas hachuradas (o seu próprio desenho de cada padrão), embora não saibam a qual vista pertencem.
:::

:::tip
Outros programas BIM chamam o corte de intervalo de vista ou plano de corte, os modelos de modelos de vista, linhas de desenho de linhas de detalhe, e regiões hachuradas de regiões preenchidas. As ideias são as mesmas; as configurações de vista não viajam para eles.
:::
