---
title: Posicione um bloco paramétrico no tamanho que você precisa
summary: Alguns itens da biblioteca são blocos paramétricos: um item, qualquer tamanho. Defina os seus tamanhos na aba Biblioteca, veja a planta acompanhar e depois posicione. Para mudar um tamanho depois, troque o item.
keywords: bloco paramétrico, paramétrico, tamanhos, largura, profundidade, tabela de tamanhos, esticar, bloco dinâmico, biblioteca, librarycraft, posicionar, trocar, variante
from: 4747c62f
---

## O que você vai fazer

Posicione um item da biblioteca que não tem um tamanho fixo: uma mesa de qualquer largura, uma fileira de vagas de estacionamento com qualquer número de vagas, uma seção de aço escolhida em uma tabela de tamanhos. Você define os tamanhos antes de posicioná-lo.

## Defina os tamanhos e posicione

1. Abra a aba {{ui:Biblioteca}}, pesquise o item e clique no seu cartão. Pesquisar `parametric` lista o conjunto inicial.
2. Sob o nome, {{ui:Tamanhos}} lista o que você pode definir. Sob cada campo está o que ele aceita, por exemplo `600 a 3000, passos de 50`.
3. Digite um tamanho, ou escolha em uma lista. Um valor entre passos vai para o passo mais próximo. A planta, a largura e a profundidade acompanham.
4. Clique em {{ui:Posicionar na planta}} (ou {{ui:Posicionar no modelo}} na vista 3D) e posicione-o como qualquer item: veja [Posicione equipamentos e móveis da biblioteca](topic:place-from-library).

Alguns blocos têm uma tabela de tamanhos no topo de {{ui:Tamanhos}}: escolher uma linha define vários tamanhos de uma vez. Altere um deles à mão e a tabela mostra {{ui:Personalizado}}. Um valor marcado como "calculado a partir dos outros" acompanha os tamanhos que você definiu.

{{ui:Voltar aos tamanhos com que veio}} limpa o que você digitou.

## O que é posicionado

O elemento posicionado recebe o nome do item e dos tamanhos que você alterou, por exemplo *Mesa paramétrica, retangular — Largura 2400, Profundidade 900*. Em {{ui:Propriedades}}, a caixa **Item da biblioteca** tem uma linha **Variante** com esses tamanhos, e o IFC guarda cada valor em `CadCraft_LibraryItem` (`VariantValues`), para que uma tabela ou outro programa possa lê-lo.

## Altere um tamanho depois

Um bloco posicionado é um elemento comum. Para alterar um tamanho:

1. Escolha-o e clique em {{ui:Trocar item…}} na caixa **Item da biblioteca**. A aba {{ui:Biblioteca}} abre.
2. Abra o mesmo bloco, defina os novos tamanhos e clique em {{ui:Trocar … por este}}.

:::note
No CadCraft, um bloco paramétrico continua editável depois de posicionado: você arrasta as suas pegas ou digita tamanhos em Propriedades. No BimCraft você define os tamanhos antes. Os dois desenham o mesmo bloco a partir dos mesmos valores.
:::

## Ainda não disponível

- Pegas no elemento posicionado. Os tamanhos são definidos na aba Biblioteca.
- Um corpo 3D que acompanha os tamanhos, para um bloco cujo corpo é uma malha. Um bloco sem corpo, ou com um corpo de caixa, acompanha.
