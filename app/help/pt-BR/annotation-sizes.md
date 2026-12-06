---
title: Desenhe em tamanho real, anote pela escala
summary: O edifício é sempre desenhado em tamanho real. Textos, cotas, etiquetas, nomes de ambientes, bolhas de eixos e símbolos são dimensionados no papel, em milímetros como impressos, e mantêm esse tamanho quando a escala de um desenho muda de 1:100 para 1:50.
keywords: escala de anotação, anotativo, tamanho do texto, altura do texto, altura no papel, tamanho do texto de cota, tamanho da etiqueta, tamanho do nome de ambiente, bolha de eixo, tamanho do símbolo, escala do desenho, 1:50, 1:100, padrão do escritório, letras, desenhar em 1:1, tamanho real, texto da prancha
from: eb90ac5d
---

## O que você vai fazer

Defina uma vez, para o edifício, a altura das letras dos seus desenhos no papel. Você nunca escala o modelo nem redimensiona o texto para cada escala: o BimCraft calcula o tamanho a partir da altura no papel e da escala do desenho.

## Como funciona

- O modelo está em tamanho real. Uma parede de 10 m de comprimento tem 10 000 mm de comprimento em qualquer escala.
- Uma anotação tem uma **altura no papel**: a altura de uma letra maiúscula na prancha impressa, em milímetros.
- Em escala 1:100, um texto de 2.5 mm tem 250 mm de altura no modelo; em 1:50, 125 mm. No papel ele tem 2.5 mm nas duas situações.
- Símbolos de planta (elétricos, hidrossanitários) são desenhados em milímetros de papel e seguem a mesma regra.

## Passos

1. Abra o navegador de projeto. Em {{ui:Pranchas}}, clique em {{ui:Tamanhos de anotação…}}.
2. Digite uma altura em milímetros para os tipos que quiser definir: {{ui:Notas e rótulos}}, {{ui:Texto de cotas}}, {{ui:Etiquetas e nomes de nível}}, {{ui:Nomes de ambientes}}, {{ui:Letras das bolhas de grade}}, {{ui:Títulos de vistas nas folhas}} e {{ui:Texto de tabelas}}. Uma caixa vazia mantém o tamanho próprio do BimCraft, mostrado em cinza.
3. Clique em {{ui:Salvar}}. É uma única etapa, que pode ser desfeita.

O mesmo diálogo define a forma e a segunda linha das etiquetas de portas e janelas: veja [Portas e janelas](topic:doors-and-windows), Formas de etiqueta.

Cada prancha, o conjunto de desenhos, a planta em PDF e as elevações e cortes passam a usar esses tamanhos a partir daí. A distância entre a linha de cota e o seu texto, o tamanho de uma bolha de eixo e a altura de uma linha de tabela crescem junto com o texto.

## Uma planta com escala própria

Dê à planta uma escala na sua faixa de vista ({{ui:Escala}}; veja [Vistas e pranchas](topic:views-and-sheets)). Então:

- na tela, nomes de ambientes, etiquetas, textos de cotas e bolhas de eixos são desenhados no tamanho impresso em relação ao modelo, de modo que o que você vê é o que a prancha vai mostrar;
- símbolos de planta e as suas etiquetas são dimensionados para essa escala. Ao mudar a escala de 1:100 para 1:50, eles ficam com a metade do tamanho no modelo e o mesmo tamanho no papel.

Uma planta sem escala própria mantém o texto fixo da tela, e os seus símbolos são dimensionados para 1:50 (1/4" = 1'-0" em pés e polegadas), como antes.

## Os tamanhos do seu escritório

Com o complemento Políticas padrão ativado, defina as alturas do escritório em Configurações › Global › Políticas padrão › {{ui:Tamanhos de anotação no papel}}. Um novo edifício as recebe ao clicar em {{ui:Criar}}. Em um edifício já iniciado, o diálogo tem {{ui:Usar os tamanhos do meu escritório}}. Veja [Políticas padrão](topic:default-policies).

## Os tamanhos de um pacote de normas

Um pacote de normas pode fornecer as alturas de texto que o local exige (o complemento Normas de construção, convenções de desenho). Marque o pacote em Configurações › Normas de construção e, no diálogo, clique em {{ui:Usar os tamanhos de um pacote de normas}}: as caixas são preenchidas, e você as confere e salva. Um tamanho que o pacote informa em pontos é um tamanho de fonte e é convertido em altura de maiúscula, por isso confira. Nada é definido até você salvar.

## O que você deve ver

- A mesma altura de texto em milímetros em uma prancha 1:100 e em uma prancha 1:50, enquanto a própria planta fica duas vezes maior em 1:50.
- Os tamanhos acompanham o edifício: são salvos no arquivo IFC dele.

## Bom saber

- Os tamanhos próprios do BimCraft são os que as suas pranchas sempre usaram (cerca de 1.5 mm de maiúsculas para o texto de cotas). Não são um padrão de desenho: defina os do seu escritório.
- Uma altura deve estar entre 0.5 e 50 mm.
- Os letreiros da legenda e as legendas de keynote não fazem parte disto: mantêm os próprios tamanhos.
