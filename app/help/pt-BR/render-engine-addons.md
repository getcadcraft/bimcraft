---
title: Adicione um motor de renderização com um complemento
summary: O que um complemento pode acrescentar à lista Motor da caixa Renderizar, a permissão de que ele precisa para executar um programa, e o que o Studio verifica e pergunta.
keywords: complemento, addon, motor, motor de renderização, desenvolvedor, engine.run, permissão, programa, script, assinado, studio, api
from: 01735b92
---

Um complemento (Configurações › Complementos) pode acrescentar um motor à lista Motor de {{ui:Renderizar}}. Para autores de complementos, [Escreva um complemento para o BimCraft](topic:addon-api) diz onde a API está descrita; em resumo:

- O complemento registra um motor com um id que começa com o seu próprio, um nome, configurações opcionais e **ou** um programa a executar **ou** uma função em JavaScript que desenha a imagem.
- Um motor que executa um programa precisa da permissão **`engine.run`**, mostrada antes da instalação e nas Configurações. Ele roda apenas no Studio; no navegador aparece como um arquivo a salvar.
- O complemento nomeia o programa (um nome de arquivo simples: nunca um shell), um script que está **dentro do complemento assinado**, e argumentos feitos de marcadores e palavras simples. O Studio encontra o programa ou pede que você aponte para ele uma vez.
- Na primeira vez que um complemento executa um programa, o **Studio pergunta em sua própria caixa de diálogo**: qual complemento, qual programa, e que um script pode fazer qualquer coisa que o programa pode. Permita isso apenas para um complemento em que você confia. A sua resposta fica lembrada para aquele complemento e aquele programa.
- O pacote (a cena em USD e um arquivo de configurações, com o arquivo glTF quando o complemento o pede) e o script do complemento vão para uma pasta temporária nova, o programa roda ali, e a imagem volta marcada com o nome do motor do complemento.

:::note
Os complementos só podem acrescentar motores de renderização a partir da API de complementos 1.4. Um exemplo completo para um renderizador de linha de comando de código aberto está no seu próprio repositório; ele ainda não foi executado nesse renderizador.
:::
