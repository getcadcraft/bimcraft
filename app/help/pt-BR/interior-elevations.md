---
title: Elevações internas
summary: Faça uma prancha que mostra as quatro paredes de um ambiente vistas de dentro, com cotas e etiquetas, e salve-a como PDF.
keywords: elevação interna, ambiente, parede, armário, cozinha, elevação, prancha, PDF, cota, etiqueta, espaço, A-501
from: 4dc3e4c3
---

## O que você vai fazer

Escolha um ambiente e obtenha uma prancha que mostra as suas quatro paredes como você as veria de pé dentro dele. Ela é feita para cozinhas, banheiros e qualquer ambiente em que você precise ver os armários, as portas e as janelas de cada parede.

## Faça a prancha

1. Escolha o ambiente. Na planta, com {{ui:Desenhar}} ativado, clique dentro do ambiente. Na vista 3D ou na árvore do modelo, escolha o espaço (um IfcSpace).
2. Em **Propriedades**, clique em {{ui:Elevações internas…}}.
3. O diálogo se abre com a prancha.
4. Clique em {{ui:Baixar PDF}} para salvá-la. O arquivo se chama "<arquivo> — Elevações internas — <ambiente>.pdf" e é um PDF vetorial.
5. Clique em {{ui:Fechar}} quando terminar.

## O que a prancha mostra

A prancha tem quatro vistas, duas por duas, em uma só escala: a maior escala padrão que cabe. São **Parede norte**, **Parede leste**, **Parede sul** e **Parede oeste**. Um carimbo traz o número da prancha A-501, o título "Elevações internas — " com o número e o nome do ambiente, o projeto e a data.

Cada vista é cortada pelo meio do ambiente e olha a parede daquele lado. As paredes laterais, e o que for cortado nelas, como uma janela, aparecem como poché cinza cortado em volta da vista. A vista para logo após a face da parede, de modo que nada atrás dela aparece.

Cada vista traz:

- a largura do ambiente sob ela, de face interna a face interna;
- a altura do ambiente ao lado dela, do piso até o nível acima;
- uma etiqueta em cada porta e em cada janela daquela parede, com a sua marca (D1, W1 e assim por diante): uma caixa nas portas e um hexágono nas janelas, a menos que o projeto indique outra coisa (veja [Portas e janelas](topic:doors-and-windows), Formas de etiqueta);
- uma etiqueta circular com o número do item em cada item da biblioteca posicionado na frente daquela parede: armários, peças fixas e equipamentos.

:::note
As vistas são feitas a partir do modelo cada vez que você abre o diálogo, de modo que sempre correspondem a ele. Mova um armário e abra o diálogo de novo.
:::

## Nas suas próprias pranchas

Cada parede de cada ambiente também é uma vista que você pode colocar em uma prancha que você mesmo faz: no navegador de projeto, clique em {{ui:Nova prancha}}, depois, em **Elevações internas**, acrescente "101 Cozinha — Parede norte" e as outras. Ela vem com as mesmas cotas e etiquetas.

## Ainda não implementado

Elevações internas no conjunto de desenhos gerado (elas vêm das **Propriedades** do ambiente ou das suas próprias pranchas), ambientes que não são em sua maioria retangulares (a vista parece quadrada em cada lado da caixa do ambiente), desenho, notas ou cotas próprias nelas, e a escolha de quais paredes mostrar. Veja [O que ainda não está implementado](topic:not-built-yet).
