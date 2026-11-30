---
title: Tubulações e dutos
summary: Desenhe trechos de tubulação e de duto na planta pelas suas linhas de centro; as curvas, tês, reduções e transições são feitos para você, os trechos pertencem a sistemas com conexões no arquivo IFC, e aparecem em plantas, tabelas e no quantitativo.
keywords: tubulação, tubulações, encanamento, hidráulica, duto, dutos, dutos de ar, hvac, mep, mecânica, curva, tê, redutor, transição, conexão, conexões, válvula, válvulas, registro de gaveta, registro esfera, registro globo, válvula de retenção, prumada, declividade, ralo, esgoto, pluvial, ventilação, água fria, água quente, água gelada, aquecimento, gás, combate a incêndio, ar de insuflamento, ar de retorno, exaustão, ar externo, sistema, sistemas, porta, portas, conector, conectores, aparelho sanitário, lavatório, pia, vaso sanitário, chuveiro, tanque, unidades de aparelho, uhc, dfu, dimensionar esgotos, ramal, coletor, vazão de ar, cfm, atrito, atrito igual, dimensionamento, tabela, quantitativo, nbr, nbr 5648, nbr 5688, nbr 8160, pvc soldável, esgoto, dn
from: 71ba956d
---

## O que você vai fazer

Desenhe as tubulações e os dutos de uma edificação como você desenha paredes: clique nos cantos da linha de centro de um trecho na altura que você definir. O BimCraft faz as conexões, coloca cada peça no seu sistema e as liga, para que outros programas leiam o trecho como um sistema conectado.

## Desenhe uma tubulação

1. Ligue {{ui:Desenhar}}, abra {{ui:Build}} e escolha {{ui:Tubulação}}.
2. Na barra, escolha o **sistema** (água fria, água quente, esgoto sanitário, gás…). Ele define um material usual: cobre para água, PVC para esgoto e ventilação, aço para aquecimento, água gelada, gás e combate a incêndio. Altere o **material**, a **classe** e o **tamanho** se precisar. Os tamanhos e as espessuras vêm de normas públicas: tubo de aço ASME B36.10M, cobre ASTM B88, PVC ASTM D1785 e PEX ASTM F876. Projetos brasileiros podem usar **tubo de PVC para água (NBR 5648)**, o PVC soldável para água fria, e **tubo de PVC para esgoto (NBR 5688)**, série normal ou reforçada, para esgoto e ventilação: os seus tamanhos são designados por DN (DN 25, DN 100). Depois que você escolher um deles, escolher outro sistema mantém os tubos brasileiros (tubo de PVC para esgoto para um esgoto sanitário depois do tubo de PVC para água).
3. Defina **Em**: a altura da linha de centro da tubulação acima do nível.
4. Clique onde a tubulação começa, depois em cada canto. Dê um clique duplo, ou pressione {{key:Enter}}, no último ponto. {{key:Backspace}} desfaz o último canto; {{key:Esc}} descarta o trecho.

A tubulação encaixa como as paredes, e nos outros trechos: comece na extremidade de uma tubulação para continuar a partir dela, ou termine na linha de uma tubulação para derivar dela. Um trecho novo assume a altura da tubulação em que encaixa.

Um trecho começado ou terminado na porta de um equipamento assume o seu tamanho e sistema e fica fixo a ele: veja [Equipamentos MEP com portas](topic:mep-equipment) e [Conecte tubulações e dutos a equipamentos](topic:mep-connections).

## Defina o padrão de instalações hidráulicas do projeto

A primeira lista da barra de tubulação é o **padrão de instalações hidráulicas** do modelo: **US (IPC, polegadas)** ou **Brasil (ABNT, DN)**. Ele é salvo no modelo, então todos que abrem o arquivo começam os trechos do mesmo jeito. Em **US**, um trecho novo começa em cobre (água) ou PVC Schedule 40 (esgoto), em polegadas, com a declividade do International Plumbing Code. Em **Brasil**, a água fria começa como PVC soldável DN 25, esgotos sanitários e pluviais e ventilações como PVC esgoto DN 100 com a declividade da NBR 8160, e a água quente em cobre. Ele também vale para um trecho iniciado em um conector de aparelho ou em uma porta de equipamento. As tubulações já desenhadas mantêm o seu material e as suas próprias tabelas; a lista de materiais continua aberta, então você ainda pode desenhar um trecho brasileiro em um modelo US de propósito. Um arquivo sem escolha se comporta como antes: um trecho novo segue o material em uso.

## Desenhe um duto

1. Escolha {{ui:Duto}}. Escolha o sistema (insuflamento, retorno, exaustão ou ar externo) e a forma: redonda, retangular ou oval achatada.
2. Digite a largura e a altura (a largura de um duto redondo é o seu diâmetro), e **Em** para a altura da linha de centro.
3. Para dimensioná-lo a partir da vazão de ar, digite a **Vazão de ar** e a taxa de **Atrito** e clique em {{ui:Dimensionar}}. O duto é dimensionado por atrito igual, o método do capítulo de projeto de dutos do ASHRAE Handbook, e arredondado para um tamanho disponível em estoque, então o atrito sai igual ou abaixo da taxa que você digitou. Sem taxa digitada, usa 0.08 in. de coluna de água por 100 ft (0.8 Pa/m). Um duto retangular mantém a altura que você digitou e recebe uma largura; o BimCraft informa quando os seus lados têm mais de 4 para 1.
4. Clique nos cantos como para uma tubulação.

## Aparelhos sanitários

{{ui:Build}} › {{ui:Posicionar família}} oferece cinco aparelhos para começar, cada um com um ralo e um conector de água fria: um **Vaso sanitário**, um **Lavatório**, uma **Pia de cozinha**, um **Boxe de chuveiro** e um **Tanque de lavar roupa**. A sua frente fica voltada para você ao posicioná-los, e as costas ficam contra a parede. Os seus ralos ficam no menor diâmetro de ralo de aparelho da NBR 8160 (DN 100 para o vaso sanitário, DN 50 para a pia de cozinha, DN 40 para os outros); a água é DN 20. Altere os seus tamanhos, ou edite-os como qualquer família: veja [Famílias e os seus tamanhos](topic:families).

Uma família diz qual aparelho ela é em {{ui:Aparelho sanitário}} na aba {{ui:Conectores}} do editor de famílias. O seu ralo é então contado em unidades de aparelho: 6 UHC para um vaso sanitário, 1 para um lavatório, 3 para uma pia de cozinha ou um tanque, 2 para um chuveiro (NBR 8160), ou as unidades de aparelho de drenagem da Tabela 709.1 do IPC.

## A partir do conector de um aparelho

Elementos posicionados a partir de uma família com conectores (o ralo e a torneira de um lavatório, o pescoço de um terminal de ar: veja [Edite uma família](topic:family-editor)) mostram os seus conectores livres como pontos enquanto {{ui:Tubulação}} ou {{ui:Duto}} está ligado, e o ponteiro encaixa neles.

- **Comece em um conector**: o trecho assume o seu sistema e tamanho (a tubulação do material da barra no tamanho do conector ou logo acima; um duto redondo do seu diâmetro). Quando o conector aponta para baixo ou para cima, como um ralo sob um lavatório, o trecho primeiro desce ou sobe em linha reta até a altura em **Em**, depois segue pelos seus cliques.
- **Termine em um conector**: o trecho desce ou sobe até ele e termina ali.

O trecho fica ligado ao elemento no arquivo IFC, então outros programas veem o aparelho como parte do seu sistema. Um elemento posicionado depois, com um conector na extremidade de um trecho, também fica ligado a ele. Um trecho afastado de um conector deixa de estar ligado a ele.

## As conexões, feitas para você

| Onde | O que o BimCraft faz |
|---|---|
| Um trecho faz uma curva | Uma curva. Tubo de aço no raio longo da ASME B16.9 (1.5 × o tamanho), outros tubos em um diâmetro externo; duto redondo em 1.5 diâmetro; duto retangular no lado que fica na curva: a sua largura para uma curva em planta, a sua altura para uma curva para cima ou para baixo, e de novo a sua largura quando uma prumada faz a curva pelo seu lado largo |
| Um trecho termina sobre a linha de outro trecho, ou dentro dela | Um tê; o outro trecho é dividido ali. Uma extremidade que apenas chega perto de um trecho (ao lado ou abaixo dele) não é ligada a ele |
| Dois trechos se encontram ponta a ponta com tamanhos diferentes | Uma redução (tubos) ou uma transição (dutos); o trecho reto fica mais curto pelo seu comprimento. Em um canto: uma curva do primeiro tamanho, depois a redução no trecho em que ele faz a curva |
| Dois trechos do mesmo tamanho se encontram ponta a ponta com um ângulo | Uma curva |

Quando você altera, move ou exclui um trecho, cada conexão daquele nível é feita de novo. Se um trecho for curto demais para as conexões nas suas extremidades, o BimCraft informa isso e não altera nada. A mensagem nomeia o trecho, as conexões (tês, curvas, reduções, válvulas) e o espaço que elas precisam, e a planta marca em vermelho o trecho e cada uma dessas conexões: afaste um canto ou um tê.

:::note
As conexões e válvulas são genéricas: desenhadas a partir do tamanho do tubo ou do duto, não de um catálogo de fabricante. Conexões de encaixe, prensa e ranhurada, corpos de válvulas e equipamentos têm tamanhos próprios de cada fabricante; confirme-os com o seu fornecedor antes de pedir.
:::

## Prumadas

Enquanto desenha, digite uma nova altura em **Em** e pressione {{key:Enter}}: o trecho sobe ou desce em linha reta no último canto, com uma curva em cada ponta. Uma prumada pode subir até o nível acima. Cada nível mostra as partes de um trecho que a sua faixa de vista alcança, com **UP** ou **DN** na prumada.

## Ralos e a sua declividade

Os esgotos sanitários e pluviais começam com a menor declividade que o International Plumbing Code permite para o seu tamanho: 1/4 in. por pé até 2-1/2 in., 1/8 in. por pé de 3 a 6 in., 1/16 in. por pé a partir de 8 in. Um tubo de PVC para esgoto brasileiro começa com a declividade da NBR 8160: 2 % até DN 75, 1 % a partir de DN 100. Digite outra declividade na barra ou em Propriedades: `1/4"/ft`, `2 %` ou `1:50`. O trecho desce a partir do seu primeiro ponto, então desenhe os ralos no sentido em que eles escoam. A planta mostra a queda e uma seta. Propriedades avisa quando um ralo é mais plano que o mínimo do código.

## Dimensione os esgotos por unidades de aparelho

Escolha um ralo sanitário: **Unidades de aparelho** em Propriedades diz quantas ele transporta e o menor tamanho de que precisa. Conta todo aparelho sanitário cujo conector de ralo está no trecho, e também todo ralo que nele desemboca: desenhe os ralos no sentido em que escoam, cada um terminando no ralo para o qual escoa.

- Os ralos de PVC para esgoto brasileiro contam **UHC** e seguem a NBR 8160; os outros contam **DFU** e seguem o International Plumbing Code.
- **Ralo**: um **Ramal** é dimensionado pela tabela do código para ramais de aparelhos; um **Coletor predial** pela sua tabela por declividade, então a sua **Declividade** importa.
- Um ralo nunca é menor que os ralos dos aparelhos que atende (um vaso sanitário precisa de DN 100, ou 3 in.), nem menor que um ralo que nele desemboca. Pela NBR 8160, um coletor predial é DN 100 no mínimo.

{{ui:Dimensionar os esgotos}} torna cada ralo sanitário do modelo que está pequeno demais para as suas unidades de aparelho do tamanho de que ele precisa, em um único passo que você pode desfazer. Um ralo desenhado maior do que precisa é deixado como está. Quando um ralo transporta mais do que o maior tamanho do seu tubo consegue, na sua declividade, o BimCraft informa isso: dê-lhe uma declividade maior ou outro tubo.

:::note
As tabelas são as de ralos horizontais. Colunas, ventilações e esgotos pluviais não são dimensionados aqui: verifique-os, e o projeto inteiro, contra o código que se aplica ao projeto.
:::

## Válvulas

1. Escolha {{ui:Válvula}} e o tipo: gaveta, esfera, globo ou retenção.
2. Clique em uma tubulação onde ela vai. A tubulação é cortada em volta dela, e a válvula é ligada aos dois lados.

As Propriedades do trecho listam as suas válvulas, cada uma com {{ui:Remover}}.

Mais tipos de válvula, um filtro, registros em dutos, as suas próprias especificações de tubulação e famílias de fabricantes: veja [Especificações de tubulação, válvulas, registros e famílias de fabricantes](topic:pipe-specs).

## Altere um trecho

Escolha qualquer parte de um trecho, na planta ou na vista 3D. Em Propriedades:

- **Sistema**, **Material**, **Classe** e **Tamanho** (tubulações), ou **Forma**, **Largura**, **Altura** (dutos).
- **Altura acima do nível** move o trecho inteiro para cima ou para baixo.
- **Isolamento**: a sua espessura, guardada para a verificação de folga e a lista de aberturas (nada é desenhado para ele): veja [Verifique tubulações e dutos contra a estrutura](topic:mep-against-structure).
- Tubulação de aço: **Cortar em carretéis**: veja [Carretéis de tubulação de aço e folhas de carretéis](topic:pipe-spools).
- **Declividade** (tubulações).
- **Vazão** com {{ui:Dimensionar}}: para água, o menor tamanho que mantém a água a 8 ft/s (2.4 m/s), ou 5 ft/s (1.5 m/s) para água quente; a 3 m/s para o tubo de PVC brasileiro para água (NBR 5626). Para dutos, a velocidade e a taxa de atrito do duto como desenhado. Os esgotos sanitários são dimensionados pelas suas unidades de aparelho: veja **Dimensione os esgotos por unidades de aparelho** acima.

Cada alteração é um passo de {{ui:Desfazer}}. {{key:Delete}} remove o trecho inteiro.

## Plantas

- Tubulações menores que 150 mm (cerca de 6 in.) são desenhadas como uma linha sobre a sua linha de centro; tubulações maiores e todos os dutos como duas linhas na sua largura.
- Cada sistema tem a sua própria cor; o PDF da planta as imprime em preto.
- Cada trecho é rotulado com o seu tamanho e sistema (por exemplo `2" CW` ou `16×10 SA`).
- O alcance de vista de uma planta decide quais trechos ela mostra, e {{ui:Mostrado nesta planta}} pode deixar de fora **Tubulações** ou **Dutos**: veja [Vistas, alcances de vista e as suas próprias folhas](topic:views-and-sheets).

## Tabelas e o quantitativo

O painel {{ui:Tabelas}} acrescenta **Tubulações** (por sistema, material e tamanho, com os seus comprimentos), **Dutos** (por sistema, forma e tamanho, com comprimentos e a área da superfície externa) e **Conexões e válvulas** (por tipo e tamanho, contados). Clique em uma linha para escolher o que ela lista; {{ui:Baixar CSV}} a baixa.

{{ui:Quantitativos}} leva os trechos para o TakeoffCraft: tubulação e duto por tamanho, como trechos desenhados na planta (os esgotos com declividade medidos ao longo da sua declividade), e conexões e válvulas contadas onde estão: veja [Envie os quantitativos do modelo para o TakeoffCraft](topic:takeoff). As prumadas ficam de fora dessa folha, porque uma planta não consegue medi-las; a tabela Tubulações tem o seu comprimento.

## No arquivo IFC

Cada trecho é um conjunto que contém as suas partes: segmentos de tubulação e de duto, conexões e válvulas, cada um com o seu tipo, material, uma cor para o seu sistema e as suas portas. Portas que se tocam são ligadas, e cada parte pertence ao seu sistema de distribuição (arquivos IFC2X3 recebem o mesmo como segmentos de fluxo, conexões de fluxo e controladores em um sistema). Outros programas que leem sistemas IFC veem um trecho conectado por sistema. A definição do próprio trecho é mantida com ele, então o BimCraft o refaz do mesmo jeito quando você o altera.
