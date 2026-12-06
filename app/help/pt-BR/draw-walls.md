---
title: Desenhar paredes
summary: Desenhe paredes na planta de um nível clicando nos seus cantos ou digitando comprimentos; os cantos se unem sozinhos, e as paredes são salvas como IFC.
keywords: rastreamento, rastreamento de snap de objeto, otrack, f11, curva, arco, linha de localização, justificação, parede, paredes, desenhar, planta, planta baixa, ambiente, canto, junção, tipo de parede, 2x6, 2x4, cmu, concreto, altura, nível, níveis, pavimento, comprimento digitado, orto, snap
from: 5947040b
---

## O que você vai fazer

Desenhe as paredes de um edifício sobre a planta de cada nível. Clique onde uma parede começa e depois em cada canto; o BimCraft une os cantos para você, dá a cada parede as suas camadas (revestimento externo, painel, montantes, gesso acartonado…) e a leva até o nível acima. A vista 3D mostra as paredes à medida que você as desenha.

## Abra a planta

1. Comece uma nova edificação ([Começar uma nova edificação](topic:start-a-new-building)) ou abra um modelo IFC.
2. Clique em {{ui:Desenhar}} na barra de ferramentas. Uma nova edificação já abre com ela ativada.
3. A planta de um nível aparece à esquerda e a vista 3D à direita. Escolha o nível na lista no topo da planta, ou pelo botão redondo ao lado dele no painel **Níveis**.
4. {{ui:Planta}}, {{ui:Dividir}} e {{ui:3D}} são ferramentas da linha {{ui:Vista}} da barra de ferramentas (os comandos PLAN, SPLIT e as teclas funcionam como antes). Use {{ui:Planta}} só para a planta, {{ui:Dividir}} para as duas, {{ui:3D}} para fechar a planta. Quando a janela é estreita (ou o tamanho da interface é grande), {{ui:Dividir}} coloca a planta acima da vista 3D, em vez de ao lado.

A planta corta o nível a 4'-0" (1200 mm) acima do seu piso, como faz uma planta baixa. Role para aproximar, arraste com o botão do meio ou o direito (ou segure {{key:Space}} e arraste) para deslocar; com {{ui:Selecionar}} ativado, um arrasto simples também desloca. {{key:F}} com o ponteiro sobre a planta a ajusta à tela.

## Desenhe um ambiente

1. Clique em {{ui:Parede}} (ou pressione {{key:W}}).
2. Escolha o tipo de parede na primeira lista, por exemplo **Externa 2×6** ou **Interna 2×4**.
3. Escolha a altura: **Até o nível acima** (a parede segue esse nível se ele for movido), **Até** um nível mais alto para uma parede que atravessa vários níveis (um hall de escada, um pé-direito duplo, um empena alta), ou **Altura fixa** e digite-a. Uma parede assim pertence ao nível em que você a desenhou; as plantas dos níveis que ela atravessa a mostram mais clara, os ambientes ali se fecham contra ela, e você pode clicar em portas e janelas nela a partir dessas plantas (uma porta fica sobre o piso daquele nível). Para mover ou remodelar a própria parede, vá ao nível em que ela começa.
4. Clique onde a primeira parede começa.
5. Clique em cada canto. Cada clique cria uma parede; a seguinte começa onde a anterior terminou. O comprimento e o ângulo aparecem ao lado do ponteiro.
6. Clique no primeiro ponto de novo para fechar o ambiente. A linha de status diz quantas paredes o ambiente tem, e no modo de linha de centro cada parede recebe a sua camada externa do lado de fora do ambiente.
7. Pressione {{key:Esc}} (ou clique com o botão direito, ou dê um duplo clique) para parar sem fechar.

Os cantos se unem sozinhos: duas paredes se encontram em meia-esquadria, uma parede que termina em outra para na sua face (um T), e três ou mais paredes em um ponto compartilham o canto. Paredes que se cruzam permanecem como estão.

Um ambiente inteiro de uma vez: abra {{ui:Formas}} para um retângulo, um retângulo girado, um polígono, arcos, paredes sobre linhas escolhidas ou em volta de um contorno (veja [Formas de parede, dividir, deslocar, esticar e travar](topic:wall-tools)).

## Escolha a referência de desenho

Escolha **Linha de centro**, **Face interna** ou **Face externa** antes do primeiro clique. Com uma face selecionada, os seus cliques e os comprimentos digitados descrevem essa face; o BimCraft desloca a linha de centro da parede pela metade da espessura total e une os cantos consecutivos. Escolha **Externo à esquerda** ou **Externo à direita** em relação ao sentido em que você desenha. Para um contorno fechado desenhado no sentido anti-horário, o externo fica à direita; no sentido horário, à esquerda. Com **Face interna**, o corpo da parede vai para o lado externo da sua linha; com **Face externa**, para o outro lado. O desenho pela face mantém o lado externo escolhido quando você fecha o laço. Na linha de centro, paredes que não fecham um ambiente tomam o lado externo que você escolheu; ao fechar um ambiente, cada parede tem o seu externo definido para o exterior do ambiente automaticamente, qualquer que seja o sentido em que você desenhou.

Alterar o tipo de parede, a referência ou o lado externo encerra a cadeia atual. Perto de um canto que inverte o sentido, as meia-esquadrias longas são cortadas deixando extremidades em esquadro.

Enquanto desenha, um ponto de extremidade no espaço vazio pode se alinhar horizontal ou verticalmente com a extremidade de uma parede ou com um canto anterior. Uma guia tracejada une esse ponto ao ponteiro encaixado. {{key:Shift}} mantém o sentido do desenho em esquadro; o alinhamento então para ao longo desse sentido. Extremidades próximas, pontos médios e interseções de paredes têm prioridade sobre um alinhamento distante.

## Rastreie a partir de um canto

Ative {{ui:Rastreamento}} (o botão de alvo na linha {{ui:Vista}} da planta, ou {{key:F11}} com o ponteiro sobre a planta) para alinhar pontos aos cantos em que você parou, sem desenhar linhas auxiliares. Ele funciona em {{ui:Parede}}, nas ferramentas de desenho ({{ui:Linha}}, {{ui:Polilinha}}, {{ui:Retângulo}}, {{ui:Região hachurada}}) e nas outras ferramentas que encaixam na planta.

1. Inicie uma ferramenta e, então, pouse o ponteiro sobre a extremidade de uma parede, um canto de face, o meio ou uma interseção de eixos por meio segundo, sem clicar. Uma pequena cruz marca o ponto: ele foi adquirido. Pouse de novo sobre ele para soltá-lo.
2. Afaste-se em linha reta a partir dele, na horizontal ou na vertical. Uma linha pontilhada passa por ele e pelo ponteiro, e o rótulo mostra `Track: 1200 < 0°`. Clique, ou digite um comprimento e pressione {{key:Enter}}: o comprimento é medido ao longo da linha pontilhada a partir do ponto adquirido.
3. Adquira um segundo ponto e mova-se até onde uma linha que passa por um encontra uma linha que passa pelo outro (ou uma linha a partir do último ponto clicado): o ponteiro encaixa nesse cruzamento.

Até sete pontos são mantidos até você trocar de ferramenta. {{key:Shift}} mantém o sentido em esquadro a partir do último ponto. A escolha fica lembrada neste navegador.

## Linha de localização

Com **Referência** em **Face externa** ou **Face interna**, a parede mantém essa face como sua linha de localização. Depois, se a parede engrossar ou o seu externo for invertido, essa face permanece no lugar e a parede cresce ou inverte em torno dela. Uma parede reta que a encontre em um canto acompanha, de modo que o canto continua fechado. Você pode alterar a linha de localização depois em **Propriedades**: veja [Alterar uma parede, porta ou janela](topic:change-a-wall-or-door).

## Desenhe uma parede curva

1. Clique em {{ui:Parede}}, depois escolha **Curva** na lista **Forma** da linha de opções.
2. Clique onde a parede começa e depois onde ela termina.
3. Clique em um ponto do seu arco. Ou digite a altura do arco e pressione {{key:Enter}}.
4. A cadeia continua a partir do fim da parede. Pressione {{key:Esc}} para encerrá-la.

Uma parede curva se une às paredes nas suas extremidades (cantos e junções em T funcionam), forma ambientes e recebe portas e janelas ao longo do seu arco. Elas permanecem unidades retas, em esquadro com a parede no meio, e a sua distância é medida ao longo do arco. Uma parede pode girar no máximo três quartos de círculo. Ela encaixa nas suas extremidades e no meio do seu arco.

Ainda não implementados para paredes curvas: {{ui:Aparar / estender}} e {{ui:Canto}}, estrutura, cotas automáticas na planta e encaixe ao longo do arco. Veja [O que ainda não está construído](topic:not-built-yet).

## Digite um comprimento em vez de clicar

Depois do primeiro clique, digite e pressione {{key:Enter}}:

| Digite | Desenha |
|---|---|
| `12'6"` ou `3810` | uma parede desse comprimento, no sentido que o ponteiro indica |
| `12'6"<90` | esse comprimento, nesse ângulo (graus, no sentido anti-horário a partir da direita) |
| `@3000,0` | até um ponto a essa distância do último, na horizontal e na vertical |
| `1200,3400` | até esse ponto na planta |

Digitar um número com a ferramenta Parede ativada vai direto para a caixa {{ui:Comprimento}}. Em pés e polegadas, um número sem unidade é em polegadas; em milímetros, é em milímetros. Você sempre pode digitar a unidade: `3.5 m`, `10 ft`, `6 1/2"`.

## Encaixes

Toda ferramenta que escolhe um ponto na planta (Parede, {{ui:Mover}}, {{ui:Girar}}, {{ui:Espelhar}}, {{ui:Matriz}}, as ferramentas de cota e texto, linhas de desenho, pilares, vigas, pisos) encaixa por uma mesma lista. Veja [Snap](topic:snapping) para cada tipo, o seu marcador e as configurações. Para paredes:

- Extremidades de paredes e cantos de faces, e o meio de uma parede, encaixam quando o ponteiro está perto deles (um quadrado, um triângulo).
- Onde duas paredes se cruzam, linha de centro com linha de centro ou face com face, o ponteiro encaixa na interseção (uma cruz em um quadrado). A interseção tem prioridade sobre o meio de uma parede e sobre o ponto mais próximo de uma parede.
- A partir do último ponto, o ponteiro encaixa no pé da perpendicular de uma parede, de modo que uma nova parede se encontra com ela a 90 graus (um ângulo reto).
- O ponteiro encaixa na linha de centro de uma parede ou em qualquer uma das faces (uma cruz).
- A partir do último ponto, o sentido se mantém a cada 15 graus quando está próximo (altere o passo em {{ui:Configurações}}, {{ui:Snap}}); segure {{key:Shift}} para mantê-lo em 0, 90, 180 ou 270 graus.
- Sentidos livres arredondam o comprimento para 1/2" (ou 10 mm); defina o seu próprio passo em {{ui:Configurações}}, {{ui:Snap}}.

## Altere, desfaça, exclua

- Cada parede é uma etapa em **Alterações**: {{ui:Desfazer}} e {{ui:Refazer}} tiram paredes e as colocam de volta.
- Com {{ui:Selecionar}} ativado, clique em uma parede na planta para selecioná-la; a vista 3D e **Propriedades** acompanham. {{key:Delete}} exclui as paredes selecionadas, e as paredes que elas uniam são limpas de novo.

## Níveis

O painel **Níveis** lista cada nível com a sua elevação e altura.

- Digite um novo nome, elevação ou altura e pressione {{key:Enter}}. Alterar a altura (ou a elevação) de um nível move os níveis acima dele na mesma medida, e as paredes que sobem até um nível acompanham.
- {{ui:Adicionar um nível no topo}} acrescenta um nível acima do superior, com a mesma altura dele.
- {{ui:Adicionar um nível abaixo}} acrescenta um nível sob o mais baixo (um subsolo), com a mesma altura dele: a sua elevação é negativa quando o nível mais baixo está em 0, e nenhum outro nível se move. Desfazer o retira de novo.
- {{ui:Copiar este nível…}} desenha de novo o que está no nível que você está vendo, em outro nível ou em um novo nível sobre o topo: as suas paredes com as suas portas e janelas, pisos e forros (não coberturas). Paredes que subiam até o nível acima passam a subir até o nível acima do novo; os ambientes aparecem sozinhos. Um {{ui:Desfazer}} desfaz tudo. Se o outro nível já tiver paredes, a cópia é acrescentada a elas.
- {{ui:Unidades}} na barra de ferramentas escolhe as unidades (pés e polegadas, polegadas, pés decimais, milímetros, centímetros ou metros) de tudo o que as ferramentas de desenho mostram e leem.

## Salvar

Clique em {{ui:Salvar como IFC}}. Cada parede é uma parede IFC com a sua linha de centro, a sua forma unida, o seu tipo e camadas, `Pset_WallCommon` e quantidades de base (comprimento, altura, áreas e volumes), de modo que outros programas BIM a abram e a tabelem.

## Bom saber

- As paredes são desenhadas na sua linha de centro. A espessura vem do tipo de parede.
- A planta mostra as paredes desenhadas aqui preenchidas, e tudo o mais (itens da biblioteca, modelos de outros programas) cortado pelo mesmo plano, com o que está abaixo do corte em linhas finas.
- Paredes feitas por outros programas aparecem na planta, mas ainda não podem ser alteradas com estas ferramentas.
