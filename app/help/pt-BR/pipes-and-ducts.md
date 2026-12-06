---
title: Tubulações e dutos
summary: Desenhe trechos de tubulação e de duto na planta pelas suas linhas de centro; as curvas, tês, reduções e transições são feitos para você, os trechos pertencem a sistemas com conexões ligadas no arquivo IFC, e aparecem nas plantas, tabelas e no levantamento de quantitativos.
keywords: duto flexível, duto flex, duto redondo, tipo de duto, tubulação, tubulações, encanamento, hidráulica, duto, dutos, tubulação de dutos, hvac, mep, mecânico, cotovelo, tê, redução, transição, conexão, conexões, válvula, válvulas, válvula gaveta, válvula esfera, válvula globo, válvula de retenção, prumada, caimento, ralo, esgoto, pluvial, ventilação, água fria, água quente, água gelada, aquecimento, gás, combate a incêndio, ar de insuflamento, ar de retorno, exaustão, sistema, sistemas, conexão, conexões, conector, conectores, aparelho sanitário, pia, vaso sanitário, lavatório, pia de cozinha, chuveiro, tanque de lavanderia, unidades de aparelho, uhc, dfu, dimensionar esgotos, dimensionamento de esgoto, ramal, coletor, vazão, cfm, atrito, atrito igual, dimensionamento, tabela, quantitativo, nbr, nbr 5648, nbr 5688, nbr 8160, pvc soldável, esgoto, dn
from: a4f6edfb
---

## O que você vai fazer

Desenhe as tubulações e os dutos de um edifício do mesmo jeito que desenha paredes: clique nos cantos da linha de centro de um trecho na altura que você definir. O BimCraft cria as conexões, põe cada peça no seu sistema e as liga, para que outros programas leiam o trecho como um sistema conectado.

## Desenhe uma tubulação

1. Ative {{ui:Desenhar}}, abra {{ui:Build}} e escolha {{ui:Tubulação}}.
2. Na barra, escolha o **sistema** (água fria, água quente, esgoto sanitário, gás…). Ele define um material habitual: cobre para água, PVC para esgoto e ventilação, aço para aquecimento, água gelada, gás e combate a incêndio. Altere o **material**, a **classe** e o **tamanho** se precisar. Os tamanhos e as espessuras vêm de normas públicas: tubo de aço ASME B36.10M, tubo de cobre ASTM B88, PVC ASTM D1785 e PEX ASTM F876. Projetos brasileiros podem usar **Tubo de PVC para água (NBR 5648)**, o PVC soldável para água fria, e **Tubo de PVC para esgoto (NBR 5688)**, série normal ou reforçada, para esgoto e ventilação: os seus tamanhos são nomeados por DN (DN 25, DN 100). Depois que você escolhe um deles, escolher outro sistema se mantém nas tubulações brasileiras (tubo de PVC para esgoto para um esgoto sanitário depois de PVC para água).
3. Defina **Em**: a altura do eixo da tubulação acima do nível.
4. Clique onde a tubulação começa, depois em cada canto. Dê um duplo clique, ou pressione {{key:Enter}}, no último ponto. {{key:Backspace}} retira o último canto; {{key:Esc}} descarta o trecho.

A tubulação encaixa como as paredes, e nos outros trechos: comece em uma extremidade de tubulação para continuar a partir dela, ou termine em uma linha de tubulação para derivar dela. Um trecho novo assume a altura da tubulação em que encaixa.

Um trecho iniciado ou terminado em uma conexão de um equipamento assume o seu tamanho e o seu sistema e fica preso a ela: veja [Equipamentos MEP com conexões](topic:mep-equipment) e [Conecte tubulações e dutos a equipamentos](topic:mep-connections).

## Defina o padrão de hidráulica do projeto

A primeira lista da barra de tubulação é o **padrão de hidráulica** do modelo: **US (IPC, polegadas)** ou **Brasil (ABNT, DN)**. Ele é salvo no modelo, de modo que todos que abrem o arquivo começam os trechos do mesmo jeito. Em **US**, um trecho novo começa em cobre (água) ou PVC Schedule 40 (esgoto), em polegadas, com a declividade do International Plumbing Code. Em **Brasil**, a água fria começa como PVC soldável DN 25, esgotos sanitários e pluviais e ventilações como PVC esgoto DN 100 com a declividade da NBR 8160, e a água quente em cobre. Ele também vale para um trecho iniciado em um conector de aparelho ou em uma conexão de equipamento. Tubulações já desenhadas mantêm o seu material e as suas próprias tabelas; a lista de materiais continua aberta, de modo que você ainda pode desenhar um trecho brasileiro em um modelo US de propósito. Um arquivo sem escolha se comporta como antes: um trecho novo segue o material em uso.

## Desenhe um duto

1. Escolha {{ui:Duto}}. Escolha o sistema (insuflamento, retorno, exaustão ou ar externo) e a forma: redonda, retangular ou oval plana.
2. Digite a largura e a altura (a largura de um duto redondo é o seu diâmetro), e **Em** para a altura da linha de centro.
3. Para dimensioná-lo pela vazão de ar, digite a **Vazão** e a taxa de **Atrito** e clique em {{ui:Dimensionar}}. O duto é dimensionado por atrito igual, o método do capítulo de dutos do ASHRAE Handbook, e arredondado para um tamanho disponível em estoque, de modo que o atrito fique igual ou abaixo da taxa que você digitou. Sem taxa digitada, usa 0.08 in. de coluna de água por 100 ft (0.8 Pa/m). Um duto retangular mantém a altura que você digitou e recebe uma largura; o BimCraft informa isso quando os seus lados têm mais de 4 para 1.
4. Clique nos cantos como para uma tubulação.

## Duto flexível

Na barra da ferramenta Duto, a lista Forma agora tem **Redondo flexível** ao lado de Redondo, Retangular e Oval plano. Escolha-o, digite o diâmetro e clique no trecho como para qualquer duto; um trecho que começa em um pescoço de difusor ou grelha assume o tamanho do pescoço e continua flexível quando o pescoço é redondo. As curvas são arcos suaves de raio de um diâmetro, não cotovelos rígidos, e o corpo é desenhado mais claro que um duto rígido para que você os distinga em 3D. O duto flexível tem a sua própria rugosidade (3 mm, totalmente esticado) nos cálculos de perda de carga e em Dimensionar, de modo que perde mais pressão que o mesmo tamanho em chapa. Ele é listado como Flexível na tabela de dutos, com o seu comprimento, e a lista de corte de dutos conta cada trecho como um só comprimento em vez de peças de 1.5 m. No arquivo IFC é um IfcDuctSegment do tipo FLEXIBLESEGMENT.

## Aparelhos sanitários

{{ui:Build}} › {{ui:Posicionar família}} oferece cinco aparelhos para começar, cada um com um ralo e um conector de água fria: uma **Bacia sanitária**, um **Lavatório**, uma **Pia de cozinha**, uma **Base de chuveiro** e um **Tanque de lavanderia**. A sua frente fica voltada para você quando os posiciona, e a parte de trás encosta na parede. Os seus ralos ficam no menor ralo de aparelho da NBR 8160 (DN 100 para a bacia sanitária, DN 50 para a pia de cozinha, DN 40 para os outros); a água é DN 20. Altere os seus tamanhos, ou edite-os, como qualquer família: veja [Famílias e os seus tamanhos](topic:families).

Uma família diz qual aparelho ela é em {{ui:Aparelho sanitário}} na guia {{ui:Conectores}} do editor de famílias. O seu ralo então é contado em unidades de aparelho: 6 UHC para uma bacia sanitária, 1 para um lavatório, 3 para uma pia de cozinha ou um tanque de lavanderia, 2 para um chuveiro (NBR 8160), ou as unidades de aparelho de drenagem da Tabela 709.1 do IPC.

## A partir do conector de um aparelho

Elementos posicionados a partir de uma família com conectores (o ralo e a torneira de um lavatório, o pescoço de um terminal de ar: veja [Editar uma família](topic:family-editor)) mostram os seus conectores livres como pontos enquanto {{ui:Tubulação}} ou {{ui:Duto}} está ativado, e o ponteiro encaixa neles.

- **Começar em um conector**: o trecho assume o sistema e o tamanho dele (a tubulação do material da barra no tamanho do conector ou logo acima; um duto redondo do seu diâmetro). Quando o conector aponta para baixo ou para cima, como um ralo sob um lavatório, o trecho primeiro desce ou sobe em linha reta até a altura em **Em**, e depois segue pelos seus cliques.
- **Terminar em um conector**: o trecho desce ou sobe até ele e termina ali.

O trecho fica ligado ao elemento no arquivo IFC, de modo que outros programas veem o aparelho como parte do seu sistema. Um elemento posicionado depois com um conector na extremidade de um trecho também se liga a ele. Um trecho afastado de um conector deixa de estar ligado a ele.

## As conexões, feitas para você

| Onde | O que o BimCraft cria |
|---|---|
| Um trecho faz uma curva | Um cotovelo. Tubo de aço no raio longo de ASME B16.9 (1.5 × o tamanho), outros tubos com um diâmetro externo, duto redondo com 1.5 diâmetro, duto retangular no lado que fica na curva: a sua largura para uma curva na planta, a sua altura para uma curva para cima ou para baixo, e a sua largura de novo quando uma prumada vira através do seu lado largo |
| Um trecho termina na linha de outro trecho, ou dentro dela | Um tê; o outro trecho é partido ali. Um ramal de esgoto que o roteamento automático marcou como **Y** e que chega inclinado no sentido do fluxo, a 60 graus ou menos do ralo, recebe um corpo de Y mais longo. Uma extremidade que apenas chega perto de um trecho (ao lado ou embaixo dele) não é unida a ele |
| Dois trechos se encontram ponta a ponta em tamanhos diferentes | Uma redução (tubulações) ou uma transição (dutos); o trecho reto é encurtado pelo seu comprimento. Em um canto: um cotovelo do primeiro tamanho, depois a redução no trecho em que ele vira |
| Dois trechos do mesmo tamanho se encontram ponta a ponta em um ângulo | Um cotovelo |

Quando você altera, move ou exclui um trecho, cada conexão daquele nível é refeita. Se uma perna for curta demais para as conexões nas suas extremidades, o BimCraft informa isso e não altera nada. A mensagem nomeia a perna, as conexões (tês, cotovelos, reduções, válvulas) e quanto espaço elas precisam, e a planta marca em vermelho a perna e cada uma dessas conexões: afaste um canto ou um tê.

:::note
As conexões e válvulas são genéricas: desenhadas a partir do tamanho do tubo ou do duto, não de um catálogo de fabricante. Conexões de encaixe, de pressão e ranhuradas, corpos de válvulas e equipamentos têm tamanhos próprios de fabricante; confirme-os com o seu fornecedor antes de encomendar.
:::

## Colunas de queda

Enquanto desenha, digite uma nova altura em **Em** e pressione {{key:Enter}}: o trecho sobe ou desce em linha reta no último canto, com um cotovelo em cada extremidade. Uma coluna de queda pode subir até o nível acima. Cada nível mostra as partes de um trecho que a sua faixa de vista alcança, com **UP** ou **DN** na coluna.

## Ralos e a sua declividade

Os esgotos sanitários e pluviais começam com a menor declividade que o International Plumbing Code permite para o seu tamanho: 1/4 in. por pé até 2-1/2 in., 1/8 in. por pé de 3 a 6 in., 1/16 in. por pé a partir de 8 in. O tubo de PVC para esgoto brasileiro começa com a declividade da NBR 8160: 2 % até DN 75, 1 % a partir de DN 100. Digite outra declividade na barra ou em Propriedades: `1/4"/ft`, `2 %` ou `1:50`. O trecho cai a partir do seu primeiro ponto, de modo que você deve desenhar os ralos no sentido em que escoam. A planta mostra a queda e uma seta. Propriedades avisa quando um ralo é mais plano que o mínimo do código.

## Dimensione os ralos por unidades de aparelho

Escolha um ralo de esgoto sanitário: **Unidades de aparelho** em Propriedades informa quantas ele transporta e o menor tamanho de que precisam. Todo aparelho sanitário cujo conector de ralo está no trecho é contado, e também todo ralo que nele escoa: desenhe os ralos no sentido em que escoam, cada um terminando no ralo em que escoa.

- Ralos em tubo de PVC para esgoto brasileiro contam **UHC** e seguem a NBR 8160; os outros contam **DFU** e seguem o International Plumbing Code.
- **Ralo**: um **Ramal** é dimensionado pela tabela do código para ramais de aparelhos; um **Coletor predial** pela sua tabela por declividade, então a sua **Declividade** importa.
- Um ralo nunca é menor que os ralos de aparelho que atende (uma bacia sanitária precisa de DN 100, ou 3 in.), nem menor que um ralo que escoe nele. Pela NBR 8160, um coletor predial tem pelo menos DN 100.

{{ui:Dimensionar os esgotos}} torna cada ralo sanitário do modelo que é pequeno demais para as suas unidades de aparelho do tamanho de que precisa, como uma única etapa que você pode desfazer. Um ralo desenhado maior do que precisa é deixado como está. Quando um ralo transporta mais do que o maior tamanho do seu tubo consegue na sua declividade, o BimCraft informa: dê a ele uma declividade mais forte ou outro tubo.

:::note
As tabelas são as de ralos horizontais. Prumadas, ventilações e drenagens pluviais não são dimensionadas aqui: verifique-as, e o projeto inteiro, contra a norma que se aplica ao projeto.
:::

## Válvulas

1. Escolha {{ui:Válvula}} e o tipo: gaveta, esfera, globo ou retenção.
2. Clique sobre uma tubulação onde ela deve ir. A tubulação é cortada ao redor dela e a válvula é ligada aos dois lados.

As Propriedades do trecho listam as suas válvulas, cada uma com {{ui:Remover}}.

Mais tipos de válvula, um filtro, registros em dutos, as suas próprias especificações de tubulação e famílias de fabricantes: veja [Padrões de tubulação, válvulas, registros e famílias de fabricantes](topic:pipe-specs).

## Altere um trecho

Selecione qualquer parte de um trecho, na planta ou na vista 3D. Em Propriedades:

- **Sistema**, **Material**, **Classe** e **Tamanho** (tubulações), ou **Forma**, **Largura**, **Altura** (dutos).
- **Altura acima do nível** move o trecho inteiro para cima ou para baixo.
- **Isolamento**: a sua espessura, guardada para a verificação de folgas e a lista de aberturas (nada é desenhado para ele): veja [Verifique tubulações e dutos contra a estrutura](topic:mep-against-structure).
- Tubulação de aço: **Cortar em carretéis**: veja [Carretéis de tubulação de aço e pranchas de carretéis](topic:pipe-spools).
- **Declividade** (tubulações).
- **Vazão** com {{ui:Dimensionar}}: para água, o menor tamanho que mantém a água a 8 ft/s (2.4 m/s), ou 5 ft/s (1.5 m/s) para água quente; a 3 m/s para o tubo de PVC brasileiro para água (NBR 5626). Para dutos, a velocidade e a taxa de atrito do duto como desenhado. Os esgotos sanitários são dimensionados pelas suas unidades de aparelho: veja **Dimensionar os ralos por unidades de aparelho** acima.

Cada alteração é uma etapa de {{ui:Desfazer}}. {{key:Delete}} remove o trecho inteiro.

## Plantas

- Tubulações menores que 150 mm (cerca de 6 in.) são desenhadas como uma linha em sua linha de centro; tubulações maiores e todos os dutos como duas linhas na sua largura.
- Cada sistema tem a sua própria cor; a planta em PDF as imprime em preto.
- Cada trecho é rotulado com o seu tamanho e sistema (por exemplo `2" CW` ou `16×10 SA`).
- A faixa de vista de uma planta decide quais trechos ela mostra, e {{ui:Mostrado nesta planta}} pode deixar de fora **Tubulações** ou **Dutos**: veja [Vistas, faixas de vista e as suas próprias pranchas](topic:views-and-sheets).

## Tabelas e o levantamento de quantitativos

O painel {{ui:Tabelas}} acrescenta **Tubulações** (por sistema, material e tamanho, com os seus comprimentos), **Dutos** (por sistema, forma e tamanho, com comprimentos e a área externa) e **Conexões e válvulas** (por tipo e tamanho, contadas). Clique em uma linha para selecionar o que ela lista; {{ui:Baixar CSV}} a baixa.

{{ui:Quantitativos}} leva os trechos para o TakeoffCraft: tubulação e duto por tamanho, como trechos desenhados na planta (os ralos com declividade são medidos ao longo da sua declividade), conexões e válvulas contadas onde estão: veja [Enviar os quantitativos do modelo ao TakeoffCraft](topic:takeoff). As colunas de queda ficam de fora dessa folha, porque uma planta não consegue medi-las; a tabela de Tubulações tem o seu comprimento.

## No arquivo IFC

Cada trecho é um conjunto que contém as suas partes: segmentos de tubulação e de duto, conexões e válvulas, cada um com o seu tipo, material, uma cor para o seu sistema e as suas conexões. Conexões que se tocam ficam ligadas, e cada parte pertence ao seu sistema de distribuição (arquivos IFC2X3 recebem o mesmo como segmentos de fluxo, conexões e controladores em um sistema). Outros programas que leem sistemas IFC veem um trecho conectado por sistema. A definição do próprio trecho é guardada com ele, de modo que o BimCraft o refaz da mesma forma quando você o altera.
