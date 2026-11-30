---
title: Verificar interferências
summary: Encontre onde elementos de um conjunto entram em elementos de outro — dutos atravessando vigas, paredes entrando em lajes — em um modelo ou em vários, com uma tolerância, e transforme uma interferência em uma ocorrência.
keywords: interferência, detecção de interferências, verificação de interferências, interferência rígida, colisão, coordenação, sobreposição, tolerância, mep, estrutura
from: 81ef249b
---

## O que você vai fazer

Encontre os lugares onde dois conjuntos de elementos se atravessam, por exemplo tudo do modelo de instalações contra a estrutura, e depois examine cada um e mantenha como ocorrências os que importam.

## Passos

1. Abra um modelo IFC, e adicione os outros com {{ui:Adicionar um modelo…}} se estiver verificando entre modelos. Veja [Veja vários modelos IFC juntos](topic:several-models).
2. Abra {{ui:Verificação de interferências}} no painel esquerdo.
3. Em {{ui:Verificar}} e {{ui:Contra}}, escolha dois conjuntos: os elementos que você selecionou, uma classe (em todos os modelos abertos), um conjunto de busca salvo (veja [Localizar elementos por classe, nome ou propriedade](topic:find)) ou tudo.
4. Defina quanta sobreposição ignorar, em metros. 0.01 ignora elementos que apenas se encostam.
5. Deixe {{ui:Deixar de fora peças conectadas em uma porta}} marcado para ignorar uma conexão e o tubo ou duto a que ela se liga: eles se encontram na porta comum por projeto. Desmarque para verificar esses pares também.
6. Clique em {{ui:Executar}}. A verificação roda em segundo plano; {{ui:Cancelar}} a interrompe.
7. Clique em um resultado para vê-lo: os dois elementos são selecionados e mostrados, todo o resto fica transparente, e a vista dá zoom neles.
8. Clique em {{ui:Criar uma ocorrência com ela}} sob um resultado para registrá-lo na guia {{ui:Ocorrências}}. Veja [Ocorrências e arquivos BCF](topic:issues-bcf).

## O que você deve ver

- As interferências listadas com os nomes dos dois elementos (e os seus arquivos, quando vários modelos estão abertos) e o quanto se sobrepõem, a mais profunda primeiro.
- Faces que apenas se tocam, como uma parede apoiada em uma laje ou uma porta em seu vão, não são interferências.

## Bom saber

- Esta é uma verificação básica de interferência rígida: elementos cujas superfícies se cruzam. Um elemento escondido inteiramente dentro de outro (um tubo embutido em uma parede) ainda não é encontrado.
- A profundidade é o quanto os limites dos dois elementos se sobrepõem, no mínimo: uma orientação, não uma medida exata.

## Próximo

- [Meça distâncias, áreas de faces e localizações em 3D](topic:measure)
- [Oculte, isole e torne transparentes os elementos](topic:hide-and-isolate)
