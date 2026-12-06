---
title: Decalcar um nível, definir canetas por vista, esboçar uma escada, abrir um OBJ
summary: Mostre outro nível tracejado sob a planta e alinhe-o, dê às paredes, portas e janelas a sua própria caneta em uma só vista, desenhe uma linha de caminhada para obter uma escada, e abra uma malha Wavefront OBJ.
keywords: referência de decalque, fantasma, sobreposição, caneta, espessura de linha, tipo de linha, substituição, escada, esboço, patamar, OBJ, malha, importar, Wavefront
from: 1fbf2860
---

## Decalque um nível

Escolha {{ui:Decalque}} no menu {{ui:Build}} e, depois, uma vista na lista: a planta de outro nível, a planta de forro de um nível ou uma chamada (cortada na sua área de recorte). As suas paredes, pilares e pisos aparecem tracejados sob a planta em que você desenha. Mova-a clicando em um ponto-base na referência e depois no lugar onde esse ponto deve ir, ou digite X, Y e um ângulo (ela gira em torno do seu próprio centro). {{ui:Redefinir}} a devolve ao lugar, {{ui:Ocultar}} a remove. É apenas uma referência: nada a seleciona, ela não é impressa e não é salva no IFC. O BimCraft lembra dela para cada nível neste navegador.

## Canetas por vista

Escolha {{ui:Canetas}}. Diga para que serve a caneta: todas as paredes, todas as portas, todas as janelas, o tipo do elemento escolhido, ou os elementos escolhidos. Escolha uma espessura, um traço (contínuo, tracejado, pontilhado) e uma cor, e depois {{ui:Aplicar}}. A alteração vale apenas para a planta deste nível. Um elemento escolhido prevalece sobre um tipo, e um tipo prevalece sobre uma categoria inteira. {{ui:Limpar tudo}} as remove. Elas ficam guardadas neste navegador. Marque **Cores de caneta em 3D** para pintar as canetas coloridas no modelo na vista 3D (a espessura ou o traço pertencem à linha, de modo que só a cor aparece ali); desmarque para voltar. {{ui:Imprimir}} as desenha no PDF da planta: a espessura é escalada a partir da tela (a caneta padrão de parede de 1,75 pixel é 0,5 mm), os tracejados permanecem tracejados e uma cor é impressa no seu valor do tema de papel.

### Estilo de linha

Na linha Canetas, **Estilo de linha** transforma as linhas retas de uma planta em um aspecto desenhado à mão: Mão firme, Solta, Lápis ou Nanquim. **Intensidade** define quão irregulares são as linhas; em 0 o desenho é o reto. Paredes, portas e janelas, linhas de desenho e elementos cortados tremem um pouco e ultrapassam nos cantos; nomes de ambientes e números de cotas permanecem nítidos. A oscilação é dimensionada em milímetros no papel, de modo que 1:50 e 1:200 se parecem, e uma linha é desenhada do mesmo modo a cada nova renderização. O estilo fica guardado no modelo com a vista, uma etapa de desfazer, e Duplicar o leva junto. Espessura, traço e cor ainda vêm das canetas. Seleção, encaixe e medição usam as linhas verdadeiras. Construído até agora apenas para a planta baixa na tela; cortes, elevações, pranchas, o PDF e o SVG desenham retas, e o DWG e o DXF sempre gravam linhas retas.

## Uma escada a partir de um esboço

Escolha {{ui:Esboçar escada}} e clique nos cantos da linha de caminhada, começando pelo primeiro degrau. Uma linha é uma escada reta, duas linhas que se encontram em ângulo reto são uma escada em L, e três linhas (subindo, atravessando, voltando) são uma escada em U. Pressione {{key:L}} para desenhar um patamar: clique nos seus cantos e pressione {{key:Enter}}, e o seu lado curto define a largura da escada. Pressione {{key:Enter}} para posicionar a escada. Cada piso é calculado a partir do comprimento da sua linha e do número de espelhos que a altura exige. Depois disso, é uma escada comum: altere-a em Propriedades, e o vão e os corrimãos acompanham.

Com uma caneta, você pode desenhar a linha de caminhada em um só traço, em vez de clicá-la. Onde a caneta está ativada para os aplicativos (Configurações › Global › Dispositivos de entrada › Caneta), escolha {{ui:Esboçar escada}}, encoste a caneta no primeiro degrau e desenhe a linha sem levantá-la, virando onde a escada vira. O BimCraft encontra os cantos no traço (uma reta, um L ou um U) e mostra a linha de caminhada; pressione {{key:Enter}} para posicionar a escada, ou desenhe de novo para substituí-la. Um tremor menor que um décimo do traço não é um canto. Traços feitos com um mouse ou com o dedo não fazem isso: clique nos cantos como acima.

Marque **Fazer uma família** na linha da ferramenta (ou pressione {{key:F}}) antes de {{key:Enter}} para posicionar a escada como uma família (uma escada reta, em L ou em U). Ela entra como um único elemento e se abre no editor de famílias com a sua largura, o seu piso, a altura total, os pisos de cada lance e o vão de um U como parâmetros, de modo que você pode acrescentar tamanhos, um símbolo de planta ou pontos de controle. Os degraus e a altura do espelho seguem deles. Ela não tem corrimãos nem poço de escada: esses pertencem a uma escada comum.

## Abra um OBJ

Abra um arquivo `.obj` como qualquer outro arquivo. Um OBJ não tem unidades, de modo que o BimCraft lê metros com Y para cima, como a maioria dos programas o grava. Cada objeto ou grupo se torna um elemento de malha em um único nível, e você pode então ver, medir, cortar, posicionar em um modelo e salvar como IFC. Linhas, curvas e superfícies ficam de fora, e a linha de status informa isso.

Um objeto que é exatamente um prisma reto (uma malha fechada com duas faces de extremidade paralelas e idênticas e lados planos em esquadro com elas: uma laje, um pilar, um bloco de parede, uma chapa com furos) é salvo no IFC como o sólido extrudado do próprio IFC, com o seu contorno e a sua profundidade, e não como uma lista de triângulos. Outros programas o leem como um sólido real, ele permanece pequeno, e a sua profundidade e o seu contorno podem ser editados depois. A linha de status informa quantos objetos foram mantidos desse modo. Qualquer coisa que não seja exatamente um prisma (uma forma afilada, uma malha com um vértice deslocado, uma malha com uma fresta) permanece como triângulos. Um arquivo STEP é lido do mesmo modo.
