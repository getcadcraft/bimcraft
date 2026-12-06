---
title: Elevações, cortes e pranchas
summary: Desenhe linhas de corte na planta e depois abra Pranchas para um conjunto pronto para impressão feito a partir do modelo: plantas de cada nível, as quatro elevações, cortes do edifício, tabelas e estrutura de paredes, com legendas e escalas, como um único PDF.
keywords: pranchas, conjunto de desenhos, documentos de construção, imprimir, plotar, pdf, elevação, elevações, elevação norte, corte, corte do edifício, linha de corte, cortar, linhas ocultas, legenda, número da prancha, escala, 1/4" = 1'-0", 1:50, 1:100, papel, 11x17, 24x36, A3, A1, conjunto para licença
from: 3760e0f7
---

## O que você vai fazer

Faça um conjunto de desenhos a partir do modelo: a planta de cada nível, as elevações norte, leste, sul e oeste, um corte do edifício para cada linha de corte, as tabelas de portas, janelas, ambientes e madeiramento, e uma elevação de cada parede com estrutura. O conjunto é desenhado de novo a partir do modelo cada vez que você o abre, de modo que sempre corresponde ao que você construiu.

## Desenhe uma linha de corte

1. Em um nível, abra {{ui:Build}} e escolha {{ui:Linha de corte}}.
2. Clique onde a linha começa e onde termina. O traço curto no seu meio mostra o lado para o qual o corte olha: a esquerda da linha, indo do primeiro clique ao segundo.
3. A linha aparece na planta com as suas pontas e a sua letra (A, depois B, e assim por diante).

Escolha a linha para alterá-la em **Propriedades**: a sua letra, **Inverter a vista** para olhar para o outro lado, e **Olhar até** para parar a vista a uma distância definida atrás do corte (0 mostra tudo o que está atrás dele). Pressione {{key:Delete}} para removê-la.

## Abra as pranchas

1. Clique em {{ui:Pranchas}} na barra do modelo (ao lado de {{ui:Imprimir}}).
2. As pranchas são listadas à esquerda: **A-101** e as seguintes para as plantas, **A-201** para as elevações, **A-301** para os cortes, **A-401** para as tabelas e **S-101** para a estrutura de paredes. Clique em uma para vê-la.
3. Escolha o **Papel**: Letter, Tabloid (11 × 17), Arch D (24 × 36), A3 ou A1. O papel mantém o seu nome padrão, e o seu tamanho é escrito na **Unidades** que você escolheu, por exemplo *Letter · 8.5 × 11 in* ou *A3 · 297 × 420 mm*.
4. Clique em {{ui:Baixar o conjunto em PDF}}: uma página por prancha.
5. Ou clique em {{ui:DWG ou DXF}} para cada planta, elevação e corte em um único desenho CAD em tamanho real: veja [Salvar uma planta, elevação ou corte como DWG ou DXF](topic:save-dwg-dxf).

## Notas padrão de um pacote de normas

Em uma prancha, {{ui:Notas padrão}} permite colocar notas de um pacote de normas (por disciplina) na coluna da direita da prancha. Cada nota guarda o pacote e a cláusula de onde veio, e a prancha impressa diz quando esse pacote não foi verificado. As notas são um ponto de partida: a pessoa responsável pelo desenho decide o que elas dizem. Elas exigem o complemento Normas de construção.

## O que há nas pranchas

- **Plantas** mostram paredes, portas, janelas, ambientes com as suas áreas, cotas e linhas de corte, na maior escala padrão que cabe: 1/4" = 1'-0" ou menor (1:50 ou menor em milímetros).
- **Elevações** são desenhadas a partir do modelo 3D com as linhas ocultas removidas, duas por prancha, todas na mesma escala, com uma linha de terreno sob elas. A cobertura, as fundações e o terreno aparecem como foram modelados.
- **Cortes** preenchem o que o corte atravessa (paredes, pisos, a cobertura) e desenham o que se vê além dele.
- **Elevações e cortes trazem as suas notas:** uma marca para cada nível com o seu nome e a sua altura à direita, a altura entre níveis à esquerda, e, em uma elevação, a largura do edifício sob ela e uma etiqueta (D1, W1) em cada porta e janela de uma parede voltada para você. Para as paredes de um ambiente, veja [Elevações internas](topic:interior-elevations).
- **Tabelas** são as mesmas tabelas de {{ui:Tabelas}} da barra do modelo.
- **Estrutura** mostra os montantes, travessas, vergas e peitoris de cada parede com estrutura vista do seu lado externo, para que uma equipe possa locá-la. Veja [Estrutura de paredes, pisos e coberturas](topic:framing).
- **Cada nível com algo sobre ele tem a sua planta**, também em um modelo aberto a partir de outro programa (não apenas os níveis com paredes que você desenhou).
- **Plantas de estrutura:** cada nível com vigas, peças ou pilares recebe uma planta de estrutura (**S-1xx**, depois das plantas): apenas esses elementos, vistos de cima. A exportação DWG ou DXF ainda não leva as plantas de estrutura.

Cada prancha tem uma legenda com o seu número, o seu título, o nome do arquivo e a data.

Em uma prancha própria, clique duas vezes em uma vista posicionada para abri-la, e use {{ui:Na prancha}} acima de uma vista aberta para voltar (tópico de ajuda: Vistas e pranchas).

:::tip
As pranchas vêm do modelo: para alterar um desenho, altere o modelo e abra {{ui:Pranchas}} de novo.
:::

:::note
Elevações e cortes mostram apenas linhas e preenchimentos: cotas, marcas de nível e notas sobre eles ainda não foram construídas.
:::

:::tip
Uma legenda que você desenha pode imprimir os campos próprios do projeto, como o cliente ou o número da licença, com os mesmos campos em todas as pranchas (tópico de ajuda: Informações do projeto, com campos e grupos próprios).
:::
