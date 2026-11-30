---
title: Dicas de desenho: tamanhos fora do usual são feitos, com um aviso
summary: O BimCraft faz o que você pede. Um tamanho fora do usual vira um aviso em Problemas; ele nunca impede você de desenhar ou salvar.
keywords: dica, aviso, problemas, recusado, não desenha, muito pequeno, muito estreito, mínimo, limite, largura de escada, espelho, piso, pilar, rampa, tamanho de porta, linha de eixo, altura de nível, água-furtada, escada em caracol, declividade de plataforma, parede curta, sem bloqueios
from: e94bac6e
---

## O que você vai fazer

Desenhe um tamanho que não é o usual e veja onde o BimCraft avisa você sobre ele.

## Passos

1. Desenhe ou altere o elemento como quiser: por exemplo, uma escada de 400 mm de largura.
2. O BimCraft o faz como pedido.
3. Abra {{ui:Problemas}} na barra superior. Em **Dica de desenho** há um aviso que nomeia o elemento, o tamanho que você deu e a faixa usual.
4. Clique no aviso para selecionar o elemento. Altere o tamanho se foi um deslize, ou deixe-o: um aviso pode ser aceito, com ou sem motivo.

## O que é dica

Estes casos antes eram recusados. Agora são feitos, cada um com um aviso:

- **Escadas**: mais estreitas que 500 mm ou mais largas que 5 m; espelhos fora de 100 a 300 mm; pisos fora de 150 a 600 mm.
- **Escadas em caracol**: um poste fora de 40 a 400 mm; pisos com menos de 100 mm de profundidade na linha de caminhada.
- **Pilares**: menores que 50 mm de lado ou menores que 300 mm de altura.
- **Rampas**: menores que 300 mm de largura. Uma rampa curva também avisa quando a sua linha de centro, ou a sua borda interna (a mais íngreme), é mais íngreme que 1:12.
- **Portas e janelas**: menores que 100 mm de largura ou altura.
- **Linhas de eixo**: menores que 100 mm de comprimento.
- **Paredes**: uma parede com menos de 50 mm de comprimento, por exemplo após um aparar.
- **Níveis**: menores que 1 m ou mais altos que 100 m (nova edificação, níveis em meio pavimento, altura de um nível).
- **Água-furtadas**: fora de 600 mm a 12 m de largura, uma parede frontal fora de 300 mm a 4 m, um beiral maior que 1 m, paredes fora de 50 a 400 mm.
- **Plataformas de edificação**: taludes laterais fora de 1:1 a 10:1.

## O que ainda é recusado

Apenas o que não pode ser construído ou encontrado, cada caso com uma mensagem que diz por quê:

- Um tamanho menor que 10 mm (uma parede menor que 1 mm): não há o que construir.
- Uma água-furtada não mais larga que o dobro da espessura da sua parede: as suas duas paredes laterais se encontrariam.
- Uma plataforma de edificação com taludes laterais mais íngremes que 0.1:1 (isso é um muro de arrimo) ou mais planos que 100:1 (a terraplenagem continuaria sem fim).
- Algo que não cabe onde você o colocou, um contorno que se cruza, ou um elemento que não está mais no modelo.

## Bom saber

- A dica é calculada a partir do modelo, então ela reaparece quando você abre o arquivo depois, e desaparece quando o tamanho é corrigido.
- Verificações de modelo, pacotes de normas e verificações IDS também listam apenas o que encontram. Nada em {{ui:Problemas}} impede você de desenhar ou salvar.
- As faixas usuais são prática geral, não um código de obras. Para um código, adicione o complemento Normas de construção e escolha o seu local.

## Próximo

- [Verifique um modelo quanto a problemas comuns](topic:model-checks)
- [Escadas e guarda-corpos](topic:stairs-and-railings)
