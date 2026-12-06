---
title: Requisitos locais como pacotes de normas
summary: Um pacote de normas pode conter mais do que regras: o processo de aprovação, o formato de envio, os desenhos a entregar, as convenções de desenho e as notas padrão de um lugar.
keywords: pacote de normas, processo de aprovação, formato de envio, convenções de desenho, notas padrão, altura de texto, espessura de linha, seta do norte, requisitos locais, município, país, formato do pacote
from: 3273ab61
---

## O que você vai fazer

Descubra o que o seu local exige e faça o BimCraft usar isso: os passos para obter uma licença, o que entregar e em qual formato, como os desenhos devem ser, e as notas padrão que devem ser colocadas neles. Um pacote guarda tudo isso, ao lado das regras de construção, e você o escolhe uma vez.

Um pacote é um guia. A autoridade e o responsável técnico habilitado decidem o que é exigido. Cada pacote diz o quanto pode ser confiável: **não verificado** (ninguém confirmou), **rascunho** (escrito a partir de páginas publicadas, ainda não revisado por um profissional) ou **revisado**. Um pacote de exemplo inventado diz FICTÍCIO em todo lugar.

## Passos

1. Adicione o complemento Normas de construção e abra {{ui:Configurações}} › {{ui:Normas de construção}}.
2. Marque o pacote do seu local. Abra-o: {{ui:Também contém}} lista o que ele traz.
3. No pacote de licença, escolha a sua lista: os passos, o formato e os desenhos a entregar aparecem. Veja [O pacote de licença](topic:permit-package).
4. Em uma prancha, {{ui:Notas padrão}} posiciona as notas do pacote. Veja [Pranchas](topic:sheets).
5. Em {{ui:Tamanhos de anotação}}, {{ui:Usar os tamanhos de um pacote de normas}} aplica as alturas de texto do pacote. Veja [Desenhe em tamanho real, anote pela escala](topic:annotation-sizes).

## O que um pacote pode conter

- **Processo de aprovação:** os passos em ordem, quem faz cada um, o que é entregue, os documentos. Uma taxa ou um prazo só aparece junto com a página de onde foi lido e a data da leitura.
- **Formato de envio:** tamanhos de prancha, orientação, formatos de arquivo, cópias, nomes de arquivo, campos da legenda, e os desenhos (com escalas) e papéis que um envio precisa. Um item faltante é uma nota em Problemas, nunca uma parada.
- **Convenções de desenho:** alturas de texto no papel, espessuras de linha, uma tabela de canetas, e marcas como uma seta do norte ou uma barra de escala. Algumas são verificadas como regras.
- **Notas padrão:** notas por disciplina, com as palavras do próprio pacote, cada uma com a sua cláusula.

## Bom saber

- Um pacote de uma cidade se apoia no pacote do seu país: os seus próprios passos, desenhos e notas prevalecem, e os do país permanecem.
- Tudo o que não foi lido de uma página oficial é marcado como amostra ou não verificado no pacote e no lugar em que é mostrado.
- Você pode escrever um pacote para o seu local e acrescentá-lo em {{ui:Enviar um arquivo de normas}}; ele é sempre mostrado como seu, nunca como revisado.

## Pacotes do Reino Unido

Há um pacote para cada nação do Reino Unido, todos marcados como **não verificados** e escritos a partir dos documentos publicados:

- **Inglaterra:** Building Regulations (escadas, portas, rampas e distância de fuga), e um segundo pacote para as informações nacionais exigidas no pedido de licença de planejamento.
- **País de Gales:** Building Regulations (escadas, portas, rampas e distância de fuga).
- **Escócia:** Building Standards (escadas, portas e rampas, residencial).
- **Irlanda do Norte:** Building Regulations (escadas, portas, rampas e distância de fuga).

Marque a nação em que você constrói em {{ui:Normas de construção}}. O pacote de planejamento lista o que um pedido precisa conter; ele não tem regras, de modo que nada é verificado contra ele.

## Escreva o seu próprio pacote

Um pacote é um arquivo JSON: para quem e onde ele serve, o quanto confiar nele (`review`), o documento de que foi lido (`source`, com o seu endereço web e o dia em que você o leu), e uma lista de regras. Cada regra tem um `id`, um operador (`<=`, `>=` ou `between`), uma unidade, um valor, um rótulo e a cláusula de onde vem. Uma regra que o BimCraft conhece mantém o seu próprio operador e a sua unidade, e um pacote que escreva outro é recusado com o motivo. Um pacote nunca guarda o texto de uma norma.

1. Escreva o arquivo, com uma cláusula em cada regra.
2. Em {{ui:Configurações}} › {{ui:Normas de construção}}, escolha-o em {{ui:Enviar um arquivo de normas}}. Se for recusado, a mensagem lista cada motivo.
3. Ele aparece como {{ui:Seu pacote}}; marque-o, abra um modelo e leia as verificações no painel Problemas.

Cada campo, cada tipo de regra com um exemplo, e como enviar um pacote à Biblioteca estão em [Escrever um pacote de normas e testá-lo](topic:write-a-regulation-pack).
