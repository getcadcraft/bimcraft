---
title: Trace um nível, defina canetas por vista, esboce uma escada, abra um OBJ
summary: Mostre outro nível tracejado sob a planta e alinhe-o, dê às paredes, portas e janelas a sua própria caneta em uma vista, desenhe uma linha de percurso para obter uma escada, e abra uma malha Wavefront OBJ.
keywords: trace, referência, fantasma, sob-desenho, caneta, espessura de linha, tipo de linha, substituição, escada, esboço, patamar, OBJ, malha, importar, Wavefront
from: b88b7b64
---

## Trace um nível

Escolha {{ui:Decalque}} no menu {{ui:Build}}, depois uma vista na lista: a planta de outro nível, o plano de forro de um nível ou uma chamada (cortada no seu recorte). As suas paredes, pilares e pisos aparecem tracejados sob a planta que você está desenhando. Mova-a clicando em um ponto-base da referência e depois no lugar em que esse ponto deve ir, ou digite X, Y e um ângulo (ela gira em torno do seu próprio centro). {{ui:Redefinir}} a devolve ao lugar, {{ui:Ocultar}} a remove. É apenas uma referência: nada a escolhe, ela não é impressa e não é salva no IFC. O BimCraft lembra dela para cada nível neste navegador.

## Canetas por vista

Escolha {{ui:Canetas}}. Diga para que serve a caneta: todas as paredes, todas as portas, todas as janelas, o tipo do elemento escolhido, ou os elementos escolhidos. Escolha uma espessura, um traço (contínuo, tracejado, pontilhado) e uma cor, depois {{ui:Aplicar}}. A mudança vale apenas para a planta deste nível. Uma escolha individual vence um tipo, e um tipo vence uma categoria inteira. {{ui:Limpar tudo}} as remove. Elas ficam guardadas neste navegador. Marque **Cores de caneta em 3D** para pintar as canetas coloridas no modelo na vista 3D (uma espessura ou um traço é da linha, então só a cor aparece ali); desmarque para voltar. {{ui:Imprimir}} as desenha no PDF da planta: a espessura é escalada a partir da tela (a caneta padrão de parede de 1.75 pixels é 0.5 mm), traços continuam sendo traços, e uma cor é impressa no seu valor do tema de papel.

## Uma escada a partir de um esboço

Escolha {{ui:Esboçar escada}} e clique nos cantos da linha de percurso, começando pelo primeiro degrau. Uma linha é uma escada reta, duas linhas que se encontram em ângulo reto são um L, e três linhas (subindo, atravessando, voltando) são um U. Pressione {{key:L}} para desenhar um patamar: clique nos seus cantos e pressione {{key:Enter}}, e o seu lado curto define a largura da escada. Pressione {{key:Enter}} para posicionar a escada. Cada piso é calculado a partir do comprimento da sua linha e do número de espelhos que a altura exige. Depois disso, ela é uma escada comum: altere-a em Propriedades, e o vão da escada e os corrimãos acompanham.

Com uma caneta, você pode desenhar a linha de percurso em um só traço em vez de clicar nela. Onde a caneta está ligada para os aplicativos (Configurações › Global › Dispositivos de entrada › Caneta), escolha {{ui:Esboçar escada}}, encoste a caneta no primeiro degrau e desenhe a linha sem levantá-la, virando onde a escada vira. O BimCraft encontra os cantos no traço (uma reta, um L ou um U) e mostra a linha de percurso; pressione {{key:Enter}} para posicionar a escada, ou desenhe de novo para substituí-la. Um tremor menor que um décimo do traço não é um canto. Traços feitos com um mouse ou com o dedo não fazem isso: clique nos cantos como acima.

Marque **Transformar em família** na linha da ferramenta (ou pressione {{key:F}}) antes de {{key:Enter}} para posicionar a escada como uma família (uma escada reta, em L ou em U). Ela entra como um único elemento e abre no editor de famílias com a sua largura, o seu piso, a altura total, os pisos de cada lance e o vão de um U como parâmetros, para que você possa acrescentar tamanhos, um símbolo de planta ou hotspots. Os degraus e a altura do espelho seguem desses valores. Ela não tem corrimãos nem vão de escada: essas coisas pertencem a uma escada comum.

## Abra um OBJ

Abra um arquivo `.obj` como qualquer outro arquivo. Um OBJ não tem unidades, então o BimCraft lê metros com Y para cima, como a maioria dos programas o grava. Cada objeto ou grupo se torna um elemento de malha em um único nível, e você pode então ver, medir, cortar, posicioná-lo em um modelo e salvá-lo como IFC. Linhas, curvas e superfícies são deixadas de fora, e a linha de status informa isso.

Um objeto que é exatamente um prisma reto (uma malha fechada com duas faces de extremidade paralelas e idênticas e faces laterais planas em esquadro com elas: uma laje, um poste, um bloco de parede, uma chapa com furos) é salvo no IFC como a extrusão sólida própria do IFC, com o seu contorno e a sua profundidade, e não como uma lista de triângulos. Outros programas o leem como um sólido real, ele fica pequeno, e a sua profundidade e o seu contorno podem ser editados depois. A linha de status informa quantos objetos foram mantidos dessa forma. Qualquer coisa que não seja exatamente um prisma (uma forma afilada, uma malha com um vértice deslocado, uma malha com um vão) continua como triângulos. Um arquivo STEP é lido da mesma forma.
