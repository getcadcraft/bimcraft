---
title: Mover, copiar, girar, espelhar, matriz, alinhar, distribuir e fixar elementos da construção
summary: Mova, copie, gire, espelhe e repita paredes, pisos, pilares, escadas e itens posicionados, alinhe-os ou espace-os igualmente, e fixe o que não deve se mover, na planta ou a partir de uma seleção em 3D.
keywords: mover, copiar, girar, virar, espelhar, inverter, matriz, repetir, fixar, desafixar, travar, alinhar, distribuir, espaçamento, deslocamento, ponto base, deslocamento, paredes, pilares, pisos, MOVE, COPY, ROTATE, MIRROR, ARRAY, PIN, UNPIN, ALIGN, DISTRIBUTE, Shift+M, Shift+R, Shift+I
from: a235e7c2
---

## O que você vai fazer

Desloque uma parede, um pilar, um piso ou um item posicionado da biblioteca para um novo lugar, faça cópias dele, ou alinhe vários, sem desenhá-los de novo.

## Nomes e teclas

Os comandos se chamam {{ui:Mover}}, {{ui:Copiar}}, {{ui:Girar}}, {{ui:Espelhar}}, {{ui:Matriz}}, {{ui:Alinhar}}, {{ui:Distribuir}}, {{ui:Fixar}} e {{ui:Desafixar}}. Você pode digitar `MOVE`, `COPY`, `ROTATE`, `MIRROR`, `ARRAY`, `ALIGN`, `DISTRIBUTE`, `PIN`, `UNPIN` e `UNPINALL` na linha de comando, como no aplicativo de desenho do CadCraft. Todos estão no menu {{ui:Modificar}} (ao lado de {{ui:Editar}} na barra de ferramentas; um menu ou guia {{ui:Modificar}} nos outros layouts), e na guia {{ui:Modificar}} da faixa de opções acoplada. No BimCraft {{key:M}} é Medir, então Mover tem a sua própria tecla, {{key:Shift+M}}; Girar é {{key:Shift+R}} e Espelhar é {{key:Shift+I}} ({{key:R}} sozinho ainda gira um item posicionado, e {{key:I}} sozinho é Inserir). Pressione {{key:Esc}} para voltar um passo ou parar.

## Mover

1. Escolha o que mover, na planta ou na vista 3D. Paredes, pisos, pilares e itens posicionados da biblioteca podem ir em uma só seleção.
2. Pressione {{key:Shift+M}} ou escolha {{ui:Mover}}.
3. Clique em um ponto base e depois em um segundo ponto. Ou, depois do ponto base, digite uma distância e pressione {{key:Enter}}: ele vai no sentido para o qual o ponteiro aponta a partir do ponto base. Você também pode digitar `dx,dy` (ou `@dx,dy`), ou `comprimento<ângulo`.
4. Pressione {{key:C}} para ligar {{ui:Copiar}}: cada movimento então faz cópias e fica pronto para o próximo. Pressione {{key:Esc}} para parar.

Os dois pontos também podem ser clicados na vista 3D: com Mover ativado, o ponteiro encontra a altura do piso do nível, de modo que um clique ali é um ponto da planta. Segure {{key:Shift}} enquanto clica para selecionar outro elemento. Use uma planta, Topo, Frontal ou Lateral como preferir: os pontos sempre ficam sobre esse nível.

Uma parede leva as suas portas e janelas consigo. Um piso desenhado leva as suas aberturas. Ambientes, pisos e forros que acompanham as paredes são atualizados. Paredes que estavam unidas à parede movida permanecem onde estão.

Cada movimento é uma alteração: um {{key:Mod+Z}} o desfaz, e ele chega a todos em uma sessão Live TeamWork. Copiar funciona para paredes (com as suas portas e janelas), pisos, pilares, escadas, rampas, guarda-corpos, planos de cobertura, luminárias e outros dispositivos que não estão em uma parede, pavimentações e itens posicionados da biblioteca. Uma imagem de fundo não é copiada.

## Girar

1. Escolha o que girar, depois pressione {{key:Shift+R}} ou escolha {{ui:Girar}}.
2. Clique no centro da rotação.
3. Digite um ângulo em graus e pressione {{key:Enter}} (um ângulo positivo gira no sentido anti-horário, um negativo no sentido horário), ou clique em uma direção de referência e depois na nova direção. A rotação segue o ponteiro em passos de 15°; segure {{key:Shift}} para qualquer ângulo. A barra também tem uma caixa {{ui:Ângulo}} e um botão {{ui:Girar}}.
4. Pressione {{key:C}} (ou {{ui:Copiar}} na barra) para deixar os originais onde estão e girar uma cópia.

Uma parede leva as suas portas e janelas junto com ela. Uma parede fora da seleção que termina em uma extremidade de uma parede girada acompanha essa extremidade, de modo que um ambiente permanece fechado. Pilares e escadas giram com a seleção; um item da biblioteca gira em torno do centro e vira pelo mesmo ângulo. Os encaixes são os mesmos que Mover usa. É uma etapa em **Alterações**.

## Espelhar

1. Escolha o que espelhar, depois pressione {{key:Shift+I}} ou escolha {{ui:Espelhar}}.
2. Clique em dois pontos: eles formam a linha de espelhamento. Ou segure {{key:Alt}} e clique em uma parede para espelhar em torno da linha de centro dela.
3. {{ui:Copiar}} está ligado, de modo que os originais permanecem e a imagem espelhada é acrescentada. Pressione {{key:C}} antes do segundo clique para espelhar os próprios originais.

Uma parede espelhada mantém o seu externo como externo: o seu lado externo, uma linha de localização à esquerda ou à direita e uma curva trocam de lado, de modo que as camadas de uma parede externa permanecem na ordem certa. Portas e janelas vêm junto, voltam-se para a face espelhada e mantêm a sua extremidade de dobradiça. Uma escada sobe no sentido espelhado (o seu giro e o lado do seu guarda-corpo trocam), e uma rampa curva gira para o outro lado.

Algumas coisas ainda não podem ser espelhadas corretamente: itens posicionados da biblioteca, imagens de fundo e paredes com um perfil editado, topo anexado ou inclinação. O BimCraft informa qual é e não altera nada; tire-a da seleção e tente de novo.

## Matriz

Escolha o que repetir e escolha {{ui:Matriz}}. As cópias são cópias simples: não são vinculadas entre si.

- **Linha**: defina {{ui:Contar}} (quantas no total, contando o original) e o espaçamento. Clique em um ponto base e em um segundo ponto para dar o espaçamento, ou digite-o em {{ui:Espaçamento}} (`1000`, `dx,dy` ou `comprimento<ângulo`) e pressione {{ui:Aplicar}}. Com {{ui:Ajustar}} ligado, a distância que você dá é a série inteira: a última cópia cai ali e as demais são espaçadas igualmente entre elas.
- **Em torno de um centro**: defina {{ui:Contar}} e {{ui:Ângulo de preenchimento}} (360 vai em volta inteira), depois clique no centro. Cada cópia é girada com o centro.

A matriz inteira é uma etapa em **Alterações**.

## Fixar e desafixar

{{ui:Fixar}} prende o que está selecionado no lugar. Um elemento fixado não pode ser movido, girado, espelhado, aparado, dividido, esticado por uma edição de parede unida, nem excluído até você {{ui:Desafixar}} ele. Tentar diz, por exemplo, "Parede está fixada. Desafixe-a primeiro." Um elemento fixado ainda pode ser copiado, e o seu tipo e as suas propriedades ainda podem ser alterados.

Fixar funciona em qualquer coisa que você possa selecionar, inclusive elementos que outro programa desenhou. Uma pequena marca de fixação aparece em um elemento selecionado que está fixado, e **Propriedades** tem uma caixa de marcação **Fixada**. {{ui:Desafixar tudo}} no menu {{ui:Modificar}} libera todos os elementos fixados de uma vez. A fixação é guardada no arquivo, de modo que continua ali depois que você salva e abre de novo.

## Alinhar

Selecione dois ou mais elementos, escolha {{ui:Alinhar}}, depois um lado (esquerda, centro, direita, topo, meio ou base) e com o que alinhar: a seleção, o primeiro selecionado, o último selecionado, ou um ponto que você clicar. Pressione {{ui:Alinhar}} na barra.

## Distribuir

Selecione três ou mais elementos, escolha {{ui:Distribuir}}, depois uma direção (no sentido horizontal ou vertical) e o espaçamento: intervalos iguais entre eles ou centros iguais. Os dois das extremidades permanecem onde estão.

Paredes que {{ui:Alinhar}} ou {{ui:Distribuir}} movem mantêm as suas uniões, como com Mover: uma parede unida a uma parede movida desliza a sua extremidade ao longo da própria linha para permanecer unida, paredes de divisão que se encostam nela vêm junto, e duas paredes unidas que são ambas movidas mantêm o canto onde as suas novas linhas se encontram. Ambientes permanecem fechados. É uma etapa em **Alterações**.
