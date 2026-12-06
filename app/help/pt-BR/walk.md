---
title: Percorrer um modelo
summary: Percorra um modelo IFC na altura dos olhos com o teclado, com a gravidade mantendo você no piso e as paredes impedindo a passagem.
keywords: caminhar, percorrer, passeio, primeira pessoa, voar, navegar, altura dos olhos, gravidade, colisão, wasd, dentro, tour
from: d8e169a4
---

## O que você vai fazer

Ver um modelo como alguém que está dentro dele: caminhar por um corredor, entrar em um ambiente, subir uma escada.

## Passos

1. Abra um modelo IFC e clique em {{ui:Caminhar}} na barra de ferramentas.
2. Clique no piso onde você quer ficar. Você fica ali com os olhos na {{ui:Altura dos olhos}} (1,6 m para começar, mostrada e digitada nas {{ui:Unidades}} que você escolheu: 5'-3" em pés e polegadas, 1600 em milímetros; um número sem unidade está nessa unidade, ou escreva uma unidade como 1.8 m), olhando na direção em que a vista olhava.
3. Mova-se com {{key:W}} {{key:A}} {{key:S}} {{key:D}} ou as teclas de seta. Segure {{key:Shift}} para ir mais rápido. Arraste na vista para olhar ao redor.
4. Pressione {{key:Esc}} ou clique em {{ui:Concluir}} para parar. A vista permanece onde você estava, pronta para orbitar.

## O que você deve ver

- A **gravidade** mantém você sobre o piso abaixo de você e leva você para cima de degraus e escadas. Desligue-a para flutuar: {{key:E}} ou {{key:PageUp}} sobe, {{key:Q}} ou {{key:PageDown}} desce.
- **Parar nas paredes** faz você parar pouco antes de paredes, portas e qualquer outra coisa no caminho, e permite deslizar ao longo delas. Desligue-o para atravessar.
- **Portas se abrem sozinhas** (ligado no início): uma porta se abre quando você se aproxima dela, de frente ou logo depois, e se fecha cerca de um segundo depois que você está a mais de 2 m de distância. Uma porta de uma folha gira do modo como a planta a desenha, uma porta dupla abre as duas folhas, uma porta de correr desliza ao longo da parede, e qualquer outra porta (sanfonada, giratória, de enrolar, ou uma que o arquivo não informa nenhum modo de abrir) desaparece e reaparece. A porta é a peça inteira da porta, batente e folha juntos, de modo que o batente se move com ela. Uma porta mais de quatro quintos aberta não o detém; a parede e o que restou do batente, sim.
- Com **Portas se abrem sozinhas** desligado, uma porta fechada o detém. Pressione {{key:F}} para abrir a porta à sua frente, ou clique nela. Afastar-se a fecha de novo.
- Uma porta cuja propriedade personalizada **Trancada** é Sim (ou Verdadeiro, ou 1; na porta ou no seu tipo, em qualquer conjunto de propriedades) permanece fechada, detém você, e informa isso quando você pressiona {{key:F}} ou clica nela.
- As portas se movem apenas na vista: o modelo, o arquivo e Desfazer não mudam, e quando você pressiona {{key:Esc}} cada porta volta ao lugar em que o arquivo a tem. Um percurso salvo reproduz as portas se abrindo à medida que você passou por elas, depois que você caminhou neste modelo; um vídeo renderizado de um percurso ainda não mostra portas abertas. Janelas, portas de garagem e elevadores não se movem.
- Elementos ocultos e transparentes, e o que um corte remove, não detêm você e não são pisados.

## Erros comuns

- **Nada acontece quando pressiono W.** As teclas vão para uma caixa em que você está digitando: clique na vista primeiro.
- **Caí de uma grande altura.** Não havia piso sob o ponto (uma abertura, ou o piso está oculto). Desligue a gravidade, ou comece em um piso.

## Próximos passos

- [Ocultar, isolar e deixar elementos transparentes](topic:hide-and-isolate)
- [Cortar um modelo IFC com um plano de corte](topic:section-plane)
