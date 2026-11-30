---
title: Eixos e pilares
summary: Trace linhas de eixo com balões numerados e com letras, por espaçamento ou uma a uma, desenhe paredes e pilares sobre elas e veja-as em plantas, elevações e cortes.
keywords: eixo, eixos, linha de eixo, malha de eixos, balão, eixo estrutural, 1 2 3, A B C, pilar, pilares, coluna, snap, IfcGrid, IfcColumn
from: 2cbc75e0
---

## O que você vai fazer

Locar uma edificação sobre uma malha de eixos e, depois, desenhar paredes e posicionar pilares sobre as suas linhas.

## Posicione uma malha inteira

1. Ligue {{ui:Desenhar}} e depois escolha {{ui:Build}} › {{ui:Eixos}}.
2. Clique em {{ui:Posicionar eixos…}}. Diga quantas **linhas numeradas** (1, 2, 3…) e **linhas com letras** (A, B, C…) você quer e a distância entre elas. Digite um espaçamento, ou vários separados por vírgulas para vãos irregulares (por exemplo `20', 24', 20'`). {{ui:Além das últimas linhas}} é quanto cada linha se estende além das linhas externas do outro tipo, e {{ui:Giro (graus)}} gira a malha inteira.
3. Clique em {{ui:Posicionar}} e depois clique onde vai o primeiro cruzamento (1 / A). A prévia segue o ponteiro.

As linhas numeradas correm para cima na planta e são espaçadas ao longo dela; as linhas com letras correm ao longo da planta e são espaçadas para cima. As letras pulam I e O, como nos desenhos, para que nunca sejam lidas como 1 e 0.

## Desenhe linhas de eixo uma a uma

Com {{ui:Eixos}} ligado, clique onde uma linha começa e onde ela termina. Ela recebe o próximo rótulo das linhas ao longo das quais corre (depois do 3 vem o 4; depois do B vem o C). Pressione {{key:Esc}} para parar.

## Altere uma linha de eixo

Com {{ui:Eixos}} ligado, clique em uma linha para escolhê-la. Digite um novo {{ui:Rótulo}} e pressione {{key:Enter}}, ou clique em {{ui:Excluir esta linha}} (ou pressione {{key:Delete}}). {{ui:Balões}} coloca os balões nas duas pontas, no início ou no fim de cada linha, ou em nenhuma. Cada alteração é um passo: {{key:Mod+Z}} a desfaz.

## Escolha, mova e exclua linhas de eixo na planta

Você não precisa da ferramenta {{ui:Eixos}} para isso. Com {{ui:Selecionar}} ligado, clique em uma linha de eixo para escolhê-la (uma linha de outro programa não pode ser escolhida). Mantenha {{key:Shift}} pressionado e arraste uma caixa para escolher várias: da esquerda para a direita escolhe as linhas e paredes que ficam inteiramente dentro, e da direita para a esquerda escolhe tudo o que a caixa toca.

- **Mova-a:** arraste a alça do meio e a linha desliza em esquadro consigo mesma, ou arraste uma alça de extremidade para alongá-la ou encurtá-la. Paredes travadas à linha (veja [Ferramentas de parede](topic:wall-tools)) se movem com ela. Enquanto uma linha está escolhida, as cotas mostram a sua distância até a linha de cada lado. A ferramenta {{ui:Mover}} também move linhas escolhidas, e com {{key:C}} (Copiar) cria uma nova linha com o próximo rótulo.
- **Altere-a em {{ui:Propriedades}}:** o rótulo, a distância até o vizinho, um quadrado de movimento até a linha e o seu comprimento.
- **Exclua-a:** pressione {{key:Delete}}, ou use {{ui:Editar}} › {{ui:Excluir}}. Cada alteração é um passo: {{key:Mod+Z}} a desfaz.
- As extremidades das linhas de eixo podem ser encaixadas, e as ferramentas de desenho podem rastrear a partir delas (o botão Rastreamento na barra do modelo).

## Desenhe ao longo da malha

A ferramenta {{ui:Parede}}, a ferramenta {{ui:Pilar}} e as outras ferramentas de desenho encaixam nas linhas de eixo e nos seus cruzamentos (a marca de encaixe é um pequeno círculo com uma cruz).

**Pilares:** escolha {{ui:Build}} › {{ui:Pilar}}, escolha a forma (retangular, redonda ou um **perfil de aço**), o tamanho, e se o pilar vai **até o nível acima** ou até uma altura fixa; depois clique. Para um perfil de aço, escolha a família (W, HSS, IPE, HEA, HEB, UB, UC e os outros do catálogo de perfis) e depois o tamanho; para um pilar retangular ou redondo, escolha concreto ou madeira. {{ui:Base}} é onde o pilar começa, medido a partir do seu nível: digite `-300` para começá-lo 300 mm abaixo do piso, sobre uma sapata (veja [Sapatas isoladas, blocos de estacas e estacas](topic:footings-and-piles)). {{ui:Em todos os cruzamentos de eixos}} coloca um pilar em cada cruzamento que ainda não tem um. Clique em um pilar para alterar a sua forma, o perfil, o material, o tamanho, a altura, o {{ui:Deslocamento da base}} ou o {{ui:Deslocamento do topo}} em {{ui:Propriedades}}; {{key:Delete}} o remove. As vigas entre os pilares são desenhadas com {{ui:Build}} › {{ui:Viga}} (veja [Vigas](topic:beams)). Pilares que vão até o nível acima acompanham-no quando a altura dele muda.

## O que você deve ver

- A malha na planta de cada nível, com um balão e o seu rótulo nas pontas de cada linha.
- Linhas de eixo no conjunto de desenhos: nas plantas, e nas elevações e cortes onde uma linha é vista de topo, com o seu balão acima da edificação. Veja [Elevações, cortes e folhas](topic:sheets).
- No arquivo IFC: uma malha para a edificação (IfcGrid, com as suas linhas numeradas em uma lista e as suas linhas com letras na outra), e pilares como IfcColumn com o seu tamanho, altura e quantidades. Cada pilar tem um tipo (IfcColumnType) nomeado conforme o seu tamanho, como `W10x49` ou `Concrete 300 x 300`, com o seu perfil e material (um IfcMaterialProfileSet), para que outros programas BIM e de análise possam tabelá-lo. Outros programas BIM mostram os dois.

:::note
Uma malha que veio em um arquivo de outro programa é mostrada, e as ferramentas encaixam nela, mas as suas linhas não podem ser alteradas aqui.
:::
