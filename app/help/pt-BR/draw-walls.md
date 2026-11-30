---
title: Desenhar paredes
summary: Desenhe paredes na planta de um nível clicando nos seus cantos ou digitando comprimentos; os cantos se unem sozinhos, e as paredes são salvas como IFC.
keywords: rastreamento, rastreamento de snap de objeto, otrack, f11, curva, arco, linha de localização, justificação, parede, paredes, desenhar, planta, planta baixa, ambiente, canto, união, tipo de parede, 2x6, 2x4, cmu, concreto, altura, nível, níveis, pavimento, comprimento digitado, orto, snap
from: 8d5ff3a2
---

## O que você vai fazer

Desenhe as paredes de um edifício sobre uma planta de cada nível. Clique onde uma parede começa e depois em cada canto; o BimCraft une os cantos para você, dá a cada parede as suas camadas (revestimento, painel, montantes, gesso acartonado …) e a leva até o nível acima. A vista 3D mostra as paredes à medida que você avança.

## Abra a planta

1. Comece uma nova edificação ([Comece uma nova edificação](topic:start-a-new-building)) ou abra um modelo IFC.
2. Clique em {{ui:Desenhar}} na barra de ferramentas. Uma nova edificação já abre com ela ligada.
3. A planta de um nível aparece à esquerda e a vista 3D à direita. Escolha o nível na lista no topo da planta, ou com o botão redondo ao lado dele no painel **Níveis**.
4. {{ui:Planta}}, {{ui:Dividir}} e {{ui:3D}} são ferramentas da linha {{ui:Vista}} da barra (os comandos PLAN, SPLIT e as teclas funcionam como antes). Use {{ui:Planta}} só para a planta, {{ui:Dividir}} para as duas, e {{ui:3D}} para fechar a planta. Quando a janela estiver estreita (ou o tamanho da interface grande), {{ui:Dividir}} coloca a planta acima da vista 3D em vez de ao lado.

A planta corta o nível 4'-0" (1200 mm) acima do seu piso, como faz uma planta baixa. Role para dar zoom; arraste com o botão do meio ou o direito (ou mantenha {{key:Space}} pressionado e arraste) para deslocar. Com {{ui:Selecionar}} ligado, um arraste simples também desloca. {{key:F}} com o ponteiro sobre a planta a ajusta à tela.

## Desenhe um ambiente

1. Clique em {{ui:Parede}} (ou pressione {{key:W}}).
2. Escolha o tipo de parede na primeira lista, por exemplo **Externa 2×6** ou **Interna 2×4**.
3. Escolha a altura: **Até o nível acima** (a parede acompanha se esse nível se mover), **Até** um nível mais alto para uma parede que atravessa vários níveis (um hall de escada, um ambiente de pé-direito duplo, um empena alta), ou **Altura fixa** e digite-a. Uma parede assim pertence ao nível em que você a desenhou; as plantas dos níveis que ela atravessa a mostram mais clara, os ambientes ali se fecham contra ela, e você pode clicar em portas e janelas nela a partir dessas plantas (uma porta fica sobre o piso daquele nível). Para mover ou remodelar a própria parede, vá ao nível em que ela começa.
4. Clique onde a primeira parede começa.
5. Clique em cada canto. Cada clique faz uma parede; a próxima começa onde a anterior terminou. O comprimento e o ângulo aparecem ao lado do ponteiro.
6. Clique no primeiro ponto de novo para fechar o ambiente. A linha de status diz quantas paredes o ambiente tem, e, no modo de linha de centro, cada parede recebe a sua camada externa do lado de fora do ambiente.
7. Pressione {{key:Esc}} (ou clique com o botão direito, ou dê um clique duplo) para parar sem fechar.

Os cantos se unem sozinhos: duas paredes se encontram em uma meia-esquadria, uma parede que termina em outra para na face dela (um T), e três ou mais paredes em um ponto compartilham o canto. Paredes que se cruzam ficam como estão.

Um ambiente inteiro de uma vez: abra {{ui:Formas}} para um retângulo, um retângulo girado, um polígono, arcos, paredes sobre linhas escolhidas ou em volta de um contorno (veja [Formas, dividir, deslocar, esticar e travar paredes](topic:wall-tools)).

## Escolha a referência de desenho

Escolha **Linha de centro**, **Face interna** ou **Face externa** antes do primeiro clique. Com uma face selecionada, seus cliques e comprimentos digitados descrevem essa face; o BimCraft desloca a linha de centro da parede por metade da espessura total e une os cantos consecutivos. Escolha **Externa à esquerda** ou **Externa à direita** em relação ao sentido em que você desenha. Para um contorno fechado desenhado no sentido anti-horário, o lado externo fica à direita; no sentido horário, à esquerda. Com **Face interna**, o corpo da parede vai para o lado externo da sua linha; com **Face externa**, para o outro lado. Desenhar pela face mantém o lado externo escolhido quando você fecha o laço. Na linha de centro, as paredes que não fecham um ambiente recebem o lado externo que você escolheu; fechar um ambiente define o lado externo de cada parede como o lado de fora do ambiente, qualquer que seja o sentido em que você desenhou.

Mudar o tipo de parede, a referência ou o lado externo encerra a cadeia atual. Perto de um canto de retorno, as meias-esquadrias longas são limitadas deixando extremidades quadradas.

Enquanto desenha, um ponto extremo sobre espaço vazio pode se alinhar, na horizontal ou na vertical, com a extremidade de uma parede ou com um canto anterior. Uma guia tracejada une esse ponto ao ponteiro encaixado. Shift mantém a direção do desenho em esquadro; o alinhamento então para ao longo dessa direção. Extremidades próximas, pontos médios e interseções de paredes têm prioridade sobre o alinhamento distante.

## Rastreie a partir de um canto

Ligue {{ui:Rastreamento}} (o botão de alvo na linha {{ui:Vista}} da planta, ou {{key:F11}} com o ponteiro sobre a planta) para alinhar pontos com cantos onde você repousou, sem desenhar linhas auxiliares. Funciona em {{ui:Parede}}, nas ferramentas de desenho ({{ui:Linha}}, {{ui:Polilinha}}, {{ui:Retângulo}}, {{ui:Região hachurada}}) e nas outras ferramentas que encaixam na planta.

1. Inicie uma ferramenta e deixe o ponteiro repousar sobre a extremidade de uma parede, um canto de face, um ponto médio ou um cruzamento de eixos por meio segundo, sem clicar. Uma pequena cruz marca o ponto: ele foi adquirido. Repouse sobre ele de novo para soltá-lo.
2. Afaste-se em linha reta a partir dele, na horizontal ou na vertical. Uma linha pontilhada passa por ele e pelo ponteiro, e a etiqueta mostra `Track: 1200 < 0°`. Clique, ou digite um comprimento e pressione {{key:Enter}}: o comprimento é medido ao longo da linha pontilhada a partir do ponto adquirido.
3. Adquira um segundo ponto e mova até onde uma linha que passa por um encontra uma linha que passa pelo outro (ou uma linha a partir do último ponto clicado): o ponteiro encaixa nessa interseção.

Até sete pontos são mantidos até você trocar de ferramenta. {{key:Shift}} mantém a direção em esquadro a partir do último ponto. A opção fica lembrada neste navegador.

## Linha de localização

Com **Referência** em **Face externa** ou **Face interna**, a parede mantém essa face como a sua linha de localização. Depois, se a parede ficar mais espessa ou o lado externo for invertido, essa face continua no lugar e a parede cresce ou inverte em torno dela. Uma parede reta que a encontra em um canto acompanha, então o canto continua fechado. Você pode mudar a linha de localização depois em **Propriedades**: veja [Altere uma parede, porta ou janela](topic:change-a-wall-or-door).

## Desenhe uma parede curva

1. Clique em {{ui:Parede}}, depois escolha **Curva** na lista **Forma** da linha de opções.
2. Clique onde a parede começa, depois onde ela termina.
3. Clique em um ponto no seu arco. Ou digite a altura do arco e pressione {{key:Enter}}.
4. A cadeia continua a partir do fim da parede. Pressione {{key:Esc}} para encerrá-la.

Uma parede curva se une às paredes nas suas extremidades (cantos e uniões em T funcionam), forma ambientes e abriga portas e janelas ao longo do seu arco. Elas continuam sendo unidades retas, em esquadro com a parede no meio, e a sua distância é medida ao longo do arco. Uma parede pode girar no máximo três quartos de círculo. Ela encaixa nas suas extremidades e no ponto médio do seu arco.

**Ainda não implementado** para paredes curvas: {{ui:Aparar / estender}} e {{ui:Canto}}, estrutura, cotas automáticas na planta e encaixe ao longo do arco. Veja [O que ainda não está implementado](topic:not-built-yet).

## Digite um comprimento em vez de clicar

Depois do primeiro clique, digite e pressione {{key:Enter}}:

| Digite | Desenha |
|---|---|
| `12'6"` ou `3810` | uma parede desse comprimento, na direção que o ponteiro mostra |
| `12'6"<90` | desse comprimento, nesse ângulo (graus, no sentido anti-horário a partir da direita) |
| `@3000,0` | até um ponto a essa distância do último, para o lado e para cima |
| `1200,3400` | até esse ponto na planta |

Digitar um número com a ferramenta Parede ligada vai direto para a caixa {{ui:Comprimento}}. Em pés e polegadas, um número simples é em polegadas; em milímetros, é em milímetros. Você sempre pode digitar a unidade: `3.5 m`, `10 ft`, `6 1/2"`.

## Encaixes

- Extremidades de parede, os seus cantos de face e os pontos médios das paredes encaixam quando o ponteiro está perto (um quadrado, um triângulo).
- O ponteiro encaixa na linha de centro de uma parede ou em qualquer uma das faces (uma cruz).
- A partir do último ponto, a direção se mantém a cada 15° quando está próxima; mantenha {{key:Shift}} pressionado para mantê-la em 0°, 90°, 180° ou 270°.
- Direções livres arredondam o comprimento para 1/2" (ou 10 mm).

## Altere, desfaça, exclua

- Cada parede é um passo em **{{ui:Alterações}}**: {{ui:Desfazer}} e {{ui:Refazer}} tiram paredes e as devolvem.
- Com {{ui:Selecionar}} ligado, clique em uma parede na planta para escolhê-la; a vista 3D e **{{ui:Propriedades}}** a acompanham. {{key:Delete}} exclui as paredes escolhidas, e as paredes a que elas estavam unidas são arrumadas de novo.

## Níveis

O painel **Níveis** lista cada nível com a sua elevação e altura.

- Digite um novo nome, elevação ou altura e pressione {{key:Enter}}. Mudar a altura (ou a elevação) de um nível move os níveis acima dele na mesma medida, e as paredes que sobem até um nível acompanham.
- {{ui:Adicionar um nível no topo}} adiciona um nível acima do mais alto, com a mesma altura dele.
- {{ui:Adicionar um nível abaixo}} adiciona um nível sob o mais baixo (um subsolo), com a mesma altura dele: a sua elevação é negativa quando o nível mais baixo está em 0, e nenhum outro nível se move. Desfazer o retira de novo.
- {{ui:Copiar este nível…}} desenha de novo o que está no nível que você está vendo em outro nível, ou em um novo nível acima: as suas paredes com portas e janelas, pisos e forros (não coberturas). As paredes que subiam até o nível acima passam a subir até o nível acima do novo; os ambientes aparecem sozinhos. Um único {{ui:Desfazer}} desfaz tudo. Se o outro nível já tiver paredes, a cópia é acrescentada a elas.
- {{ui:Unidades}} na barra de ferramentas escolhe as unidades (pés e polegadas, polegadas, pés decimais, milímetros, centímetros ou metros) para tudo o que as ferramentas de desenho mostram e leem.

## Salvar

Clique em {{ui:Salvar como IFC}}. Cada parede é uma parede IFC com a sua linha de centro, a sua forma unida, o seu tipo e as suas camadas, `Pset_WallCommon` e quantidades de base (comprimento, altura, áreas e volumes), para que outros programas BIM a abram e a incluam em tabelas.

## Bom saber

- As paredes são desenhadas pela linha de centro. A espessura vem do tipo de parede.
- A planta mostra as paredes desenhadas aqui preenchidas, e tudo o mais (itens da biblioteca, modelos de outros programas) cortado pelo mesmo plano, com o que fica abaixo do corte em linhas finas.
- Paredes feitas por outros programas aparecem na planta, mas ainda não podem ser alteradas com essas ferramentas.
