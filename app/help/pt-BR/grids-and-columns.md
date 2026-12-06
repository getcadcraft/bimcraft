---
title: Eixos e pilares
summary: Trace linhas de eixo com bolhas numeradas e com letras, por espaçamento ou uma a uma, desenhe paredes e pilares ao longo delas e veja-as em plantas, elevações e cortes.
keywords: eixo, eixos, linha de eixo, eixo de pilares, bolha, linha de grade, eixo estrutural, 1 2 3, A B C, pilar, pilares, coluna, poste, encaixe, IfcGrid, IfcColumn
from: 23d81fc1
---

## O que você vai fazer

Locale o edifício em uma malha de eixos, depois desenhe paredes e posicione pilares ao longo das suas linhas.

## Posicione uma malha inteira

1. Ative {{ui:Desenhar}} e depois escolha {{ui:Build}} › {{ui:Eixos}}.
2. Clique em {{ui:Posicionar eixos…}}. Informe quantas **linhas numeradas** (1, 2, 3…) e **linhas com letras** (A, B, C…) você quer e a distância entre elas. Digite um espaçamento, ou vários separados por vírgulas para vãos desiguais (por exemplo `20', 24', 20'`). {{ui:Além das últimas linhas}} é quanto cada linha avança além das linhas externas do outro tipo, e {{ui:Giro (graus)}} gira a malha inteira.
3. Clique em {{ui:Posicionar}} e depois clique onde vai o primeiro cruzamento (1 / A). A pré-visualização acompanha o ponteiro.

As linhas numeradas sobem a planta e são espaçadas por ela; as linhas com letras correm pela planta e são espaçadas para cima. As letras pulam I e O, como nos desenhos, para que nunca sejam lidas como 1 e 0.

## Desenhe linhas de eixo uma a uma

Com {{ui:Eixos}} ativado, clique onde uma linha começa e onde termina. Ela recebe o próximo rótulo das linhas ao longo das quais corre (depois do 3 vem o 4; depois do B vem o C). Pressione {{key:Esc}} para parar.

## Altere uma linha de eixo

Com {{ui:Eixos}} ativado, clique em uma linha para selecioná-la. Digite um novo {{ui:Rótulo}} e pressione {{key:Enter}}, ou clique em {{ui:Excluir esta linha}} (ou pressione {{key:Delete}}). {{ui:Bolhas}} põe as bolhas nas duas extremidades, no início ou no fim de cada linha, ou em nenhuma. Cada alteração é uma etapa: {{key:Mod+Z}} a desfaz.

## Selecione, mova e exclua linhas de eixo na planta

Você não precisa da ferramenta {{ui:Eixos}} para isso. Com {{ui:Selecionar}} ativado, clique em uma linha de eixo para selecioná-la (uma linha de outro programa não pode ser selecionada). Segure {{key:Shift}} e arraste uma caixa para selecionar várias: da esquerda para a direita seleciona as linhas e paredes que ficam inteiramente dentro, da direita para a esquerda seleciona tudo o que a caixa toca. Para arrastar uma caixa sem {{key:Shift}}, como em outros programas CAD, defina {{ui:Configurações}} › {{ui:BimCraft}} › {{ui:Arrastar em espaço vazio da planta}} como {{ui:Seleciona (janela ou cruzamento)}}; então você desloca com o botão do meio ou o direito do mouse, ou segurando {{key:Space}} e arrastando.

Para alinhar a próxima linha de eixo às extremidades da primeira, ative {{ui:Rastreamento}} (o botão de alvo na barra da planta, ou {{key:F11}} sobre a planta), pouse o ponteiro sobre uma extremidade da primeira linha até aparecer uma pequena cruz, e depois mova-se: uma linha pontilhada passa por essa extremidade e o ponteiro encaixa nela.

- **Mova-a:** arraste a alça do meio e a linha desliza em esquadro com ela mesma, ou arraste uma alça de extremidade para alongá-la ou encurtá-la. Paredes travadas na linha (veja [Ferramentas de parede](topic:wall-tools)) se movem com ela. Enquanto uma linha está selecionada, as cotas mostram a sua distância até a linha em cada lado: clique em uma, digite o espaçamento desejado (por exemplo `2500` ou `8'-3"`) e pressione {{key:Enter}}. Essa linha se move em esquadro com ela mesma, as outras permanecem, e as paredes travadas nela acompanham. {{key:Esc}} deixa a cota como estava. É uma etapa de desfazer. A ferramenta {{ui:Mover}} também move linhas selecionadas, e com {{key:C}} (Copiar) cria uma nova linha com o próximo rótulo.
- **Altere-a em {{ui:Propriedades}}:** o rótulo, a distância até a vizinha, um movimento em esquadro até a linha, e o seu comprimento.
- **Exclua-a:** pressione {{key:Delete}}, ou use {{ui:Editar}} › {{ui:Excluir}}. Cada alteração é uma etapa: {{key:Mod+Z}} a desfaz.
- As extremidades das linhas de eixo podem ser encaixadas, e as ferramentas de Parede e de desenho podem rastrear a partir delas (o botão Rastreamento na barra do modelo).

## Desenhe ao longo da malha

A ferramenta {{ui:Parede}}, a ferramenta {{ui:Pilar}} e as outras ferramentas de desenho encaixam nas linhas de eixo e onde elas se cruzam (a marca de encaixe é um pequeno círculo com uma cruz).

**Pilares:** escolha {{ui:Build}} › {{ui:Pilar}}, escolha a forma (retangular, redonda ou **perfil de aço**), o tamanho, e se o pilar vai **até o nível acima** ou até uma altura fixa, depois clique. Para um perfil de aço, escolha a família (W, HSS, IPE, HEA, HEB, UB, UC e os outros do catálogo de perfis) e depois o tamanho; para um pilar retangular ou redondo, escolha concreto ou madeira. {{ui:Base}} é onde o pilar começa, medido a partir do seu nível: digite `-300` para começá-lo 300 mm abaixo do piso, sobre uma sapata (veja [Sapatas isoladas, blocos de estacas e estacas](topic:footings-and-piles)). {{ui:Em cada cruzamento de eixos}} coloca um pilar em cada cruzamento que ainda não tem um. Clique em um pilar para alterar a sua forma, perfil, material, tamanho, altura, {{ui:Deslocamento da base}} ou {{ui:Deslocamento do topo}} em {{ui:Propriedades}}; {{key:Delete}} o remove. As vigas entre os pilares são desenhadas com {{ui:Build}} › {{ui:Viga}} (veja [Vigas](topic:beams)). Pilares que vão até o nível acima acompanham a sua altura quando ela muda.

## O que você deve ver

- A malha na planta de cada nível, com uma bolha e o seu rótulo nas extremidades de cada linha.
- Linhas de eixo no conjunto de desenhos: nas plantas, e nas elevações e cortes onde uma linha é vista de topo, com a sua bolha acima do edifício. Veja [Elevações, cortes e pranchas](topic:sheets).
- No arquivo IFC: uma malha para o edifício (IfcGrid, com as suas linhas numeradas em uma lista e as suas linhas com letras na outra), e pilares como IfcColumn com o seu tamanho, altura e quantidades. Cada pilar tem um tipo (IfcColumnType) com o nome do seu tamanho, como `W10x49` ou `Concrete 300 x 300`, com o seu perfil e material (um IfcMaterialProfileSet), para que outros programas BIM e de análise possam tabelá-lo. Outros programas BIM mostram os dois.

:::note
Uma malha que veio de um arquivo de outro programa é mostrada, e as ferramentas encaixam nela, mas as suas linhas não podem ser alteradas aqui.
:::
