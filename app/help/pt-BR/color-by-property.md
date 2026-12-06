---
title: Colorir elementos por uma propriedade
summary: Pinte cada elemento pelo valor de uma propriedade, como sua classe, tipo, pavimento, material, resistência ao fogo ou custo, leia a legenda, clique em um valor para mostrar apenas esses elementos e salve as cores como um esquema para usar em outros modelos.
keywords: modelo branco, pastel, aspecto pronto, cor, colorir por, legenda, vista inteligente, aparência, propriedade, tipo, material, resistência ao fogo, filtro, isolar, tema, valores, esquema, esquema de cores, salvar cores, reutilizar, equipe, json, amostra
from: ac361a23
---

## O que você vai fazer

Veja de relance como uma propriedade se distribui pelo modelo: quais paredes são externas, quais materiais são usados onde, quais elementos não têm resistência ao fogo. Cada elemento recebe a cor do seu valor, e a legenda diz o que cada cor significa e quantos elementos a têm.

## Passos

1. Abra um modelo IFC.
2. Clique na guia {{ui:Cor}} à direita.
3. Escolha uma propriedade na lista. As primeiras pertencem a todos os elementos ({{ui:Classe}}, {{ui:Tipo}}, {{ui:Pavimento}}, {{ui:Material}}, {{ui:Nome}}…); as demais vêm dos conjuntos de propriedades e conjuntos de quantidades do modelo, sob o nome do conjunto. O número depois de cada uma é quantos elementos a possuem.
4. Leia a legenda: uma cor, o valor e quantos elementos o têm.
5. Clique em um valor para mostrar somente esses elementos. Segure {{key:Mod}} e clique para acrescentar mais valores. Pressione {{key:Shift+H}} para mostrar tudo de novo.
6. Clique em {{ui:Desligado}} para voltar às cores do próprio modelo.

## O que você deve ver

- Até sete valores, cada um com a sua cor, o mais comum primeiro. Mais valores do que isso dividem um mesmo cinza, listado como **outros valores**.
- Um número com muitos valores diferentes é dividido em seis faixas iguais, do claro (baixo) ao escuro (alto).
- Elementos sem a propriedade ficam cinza claro, listados como **Sem valor**, para que os coloridos se destaquem.
- As cores mudam com Papel e Modelo, e permanecem enquanto você edita o modelo.
- A propriedade de um tipo vale para todo elemento daquele tipo; quando um elemento tem valor próprio para a mesma propriedade, o valor próprio prevalece.

## Altere as cores e guarde-as como um esquema

- Clique na amostra de um valor na legenda para escolher outra cor para ele. O modelo é repintado na hora.
- {{ui:Salvar esquema}} baixa as cores como um pequeno arquivo `.json` com o nome da propriedade, por exemplo `Class colors.json`.
- Em outro modelo, ou no computador de um colega de equipe, clique em {{ui:Abrir esquema…}} e escolha esse arquivo. Cada valor do esquema recebe a sua cor, de modo que a mesma resistência ao fogo ou o mesmo sistema tenham a mesma cor em todos os modelos.
- Um valor que o esquema não tem é pintado de cinza e listado como "não está no esquema"; valores do esquema que este modelo não tem continuam listados com 0, para que você veja o esquema inteiro.
- Um esquema mantém as suas cores nos dois temas. Escolher uma propriedade na lista começa de novo pelas cores automáticas.

## Erros comuns

- **"Este modelo não tem valores de …".** O esquema foi salvo para uma propriedade que este modelo não tem (outro nome de conjunto de propriedades, por exemplo). Abra um esquema feito para este tipo de modelo, ou escolha uma propriedade na lista.
- **Uma propriedade não aparece na lista.** Nenhum elemento com forma no modelo a possui. As propriedades dos próprios pavimentos e espaços não são listadas.
- **Tudo tem a mesma cor.** Todos os elementos têm o mesmo valor, ou nenhum: veja as contagens da legenda.

## Aspectos prontos: Modelo branco e Pastel por tipo

No topo da lista de propriedades há dois aspectos prontos, antes das propriedades.

- **Modelo branco.** Cada elemento tem uma só cor, branco no Papel e cinza claro no Modelo, para que continue visível. Marque **Manter vidro** (ligado no início) e janelas e fachadas-cortina mantêm o aspecto transparente; desmarque e elas também ficam brancas.
- **Pastel por tipo.** Cores suaves por tipo: paredes, pisos e lajes, coberturas, portas, janelas, escadas e guarda-corpos, mobiliário, estrutura, instalações, sítio e outros. A legenda lista os tipos com contagens; clique em um deles para mostrar somente esses elementos, e Shift+H os devolve.

Altere uma cor pela sua amostra, e **Salvar esquema** guarda o aspecto com as suas cores; **Abrir esquema…** o aplica em outro modelo. Uma versão mais antiga recusa esse arquivo com "não é um esquema de cores do BimCraft". **Desligado** devolve as cores do próprio modelo.

Esses aspectos pintam a vista 3D. Plantas, cortes, elevações, pranchas e o PDF ainda não os recebem, e o aspecto ainda não é guardado por vista nem no arquivo salvo.

## Próximos passos

- [Ocultar, isolar e deixar elementos transparentes](topic:hide-and-isolate)
- [Encontre o seu caminho com a árvore do modelo](topic:model-tree)
