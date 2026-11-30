---
title: Verifique a reverberação de um ambiente e ouça-o
summary: Tempo de reverberação por banda de oitava para cada ambiente (Sabine e Eyring) a partir do seu tamanho e dos seus acabamentos, uma meta própria, e uma voz, uma palma ou música reproduzida por uma resposta ao impulso calculada do ambiente.
keywords: acústica, traçado de raios, traçado, forma do ambiente, ambiente em L, c80, d50, edt, reverberação, tempo de reverberação, rt60, sabine, eyring, absorção, eco, som, ouvir, resposta ao impulso, fala, sala de aula, escritório, carpete, forro de placas, ruído
from: 0d878db9
---

A seção {{ui:Acústica de ambientes}} do painel esquerdo calcula quanto tempo o som permanece em cada ambiente. Ela lê a área de piso, a altura, as paredes, as portas e as janelas de cada ambiente a partir do modelo IFC aberto. Nada no modelo é alterado.

## Escolha os acabamentos

Onde o modelo informa o que há em uma superfície, o ambiente o lê: a camada interna do tipo de cada parede (gesso, reboco, tijolo, concreto e bloco são conhecidos), o tipo do piso (madeira ou concreto) e se um forro é de placas. A etiqueta ao lado de cada escolha diz se vem do modelo, é um padrão ou é a sua escolha; escolha outro acabamento para substituí-lo. O que o modelo não informa fica no padrão. Os coeficientes são **valores publicados típicos**; substitua-os pelos dados de ensaio de um produto quando você os tiver. Digite uma **meta** (a maior reverberação de frequências médias que você quer) e qualquer ambiente acima dela é um aviso, com a absorção que a faria cair.

## Leia a tabela

A reverberação é dada de 125 Hz a 4 kHz. Sabine serve a salas vivas e Eyring as mortas; a linha marcada como *Usada* usa Eyring onde a absorção média é maior que 0.2. A absorção do ar está incluída (ela encurta as bandas agudas em salas grandes). É um modelo estatístico: supõe que o som se espalha uniformemente, então salas longas ou achatadas e salas muito pequenas são um guia aproximado, e móveis, pessoas e portas abertas não são contados.

## Ouça

{{ui:Reproduzir neste ambiente}} toca uma voz (feita aqui), uma palma, notas dedilhadas ou **um arquivo de som seu** (ele fica no seu computador) através de uma resposta ao impulso calculada para o ambiente: o som direto, as primeiras reflexões de uma caixa desse tamanho, e uma cauda que se extingue na reverberação do próprio ambiente em cada banda. {{ui:Reproduzir seco}} toca o mesmo som no mesmo nível, sem o ambiente. Você pode salvar a resposta ao impulso ou o som do ambiente como arquivos WAV. Soa como um ambiente desse tamanho e acabamento, não como qualquer ambiente real.

## Pessoas e móveis

Digite o número de **pessoas neste ambiente** para acrescentar a absorção delas. Móveis que o modelo tem (sofás, camas, cadeiras, mesas, guarda-roupas, encontrados pelo nome) acrescentam a sua própria. Os números são valores aproximados de planejamento, arredondados; substitua-os por medições em um ambiente que importe.

## Fonte e ouvinte

Em {{ui:Fonte e ouvinte}}, pressione {{ui:Colocar a fonte}} ou {{ui:Colocar o ouvinte}} e clique na planta do ambiente. O som que você reproduz é então ouvido a partir dali: o som direto chega depois da distância, e a parte reverberante está no nível daquela distância. Limpe os dois para voltar à caixa de distância.

## Trace o ambiente na sua forma real

Em {{ui:Traçado na forma real do ambiente}}, pressione {{ui:Traçar este ambiente}}. O BimCraft constrói um modelo fechado do ambiente a partir do seu contorno na planta, do acabamento de cada parede ao longo da qual ele está, e das suas portas e janelas onde estão, depois traça raios da fonte até o ouvinte que você colocou (ou dois pontos atravessando o ambiente). Um ambiente em forma de L ou com muitos lados mantém a sua forma aqui, onde a tabela acima trata cada ambiente como um espaço uniforme único.

A tabela dá T30, EDT, C80 e D50 para cada banda de oitava, com duas linhas para comparar: Sabine e Eyring sobre exatamente as mesmas superfícies, e a própria figura do ambiente com pessoas e móveis. Quando o piso e o forro absorvem muito mais que as paredes, o tempo traçado é maior que o de Sabine e Eyring, porque o som continua viajando entre as paredes duras; Fitzroy e Arau-Puchades abaixo mostram o mesmo.

{{ui:Deixar de fora cantos mais próximos que (mm)}} simplifica o modelo: um canto mais próximo que isso da linha dos seus vizinhos, como um rebaixo raso ou um pilar, é deixado de fora, e uma nota diz quanto piso isso alterou. Use 0 para manter todos os cantos. Uma fonte ou ouvinte colocado sobre ou além de uma parede é movido para dentro do ambiente, e uma nota diz isso.

O traçado é um auxílio de projeto; os resultados são previsões, não medições. Ele não é válido abaixo da frequência que a linha de modos do ambiente indica, não modela o som se curvando em cantos, e supõe 10 % de espalhamento em cada superfície. Pessoas e móveis não estão no modelo traçado.

## Absorção irregular e modos do ambiente

Em {{ui:Absorção irregular (sala em caixa)}}, digite o ambiente como uma caixa e escolha os seus acabamentos de piso, forro e paredes. A tabela acrescenta Fitzroy e Arau-Puchades a Sabine e Eyring: eles tratam os três pares de superfícies opostas separadamente, então um ambiente com carpete e forro duro não é lido como curto demais. Quando os pares diferem muito, uma nota diz em qual confiar. Abaixo da tabela, **Modos do ambiente** lista as menores ondas estacionárias da caixa e a frequência abaixo da qual o ambiente tem modos separados em vez de um campo sonoro uniforme. Estas são previsões para um ambiente em caixa, um auxílio de projeto e não uma medição.

## Unidades

Áreas, alturas, volumes e distâncias dos ambientes são mostrados nas {{ui:Unidades}} que você escolheu (pés quadrados e cúbicos, polegadas, milímetros, centímetros ou metros). O cálculo em si permanece no SI; só a exibição muda. Tempos (segundos), frequências e níveis não mudam.
