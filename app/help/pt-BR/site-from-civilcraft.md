---
title: Edificações vizinhas e o lote do CivilCraft
summary: Use as edificações e o lote que o Endereço para terreno do CivilCraft encontrou em torno de um endereço como sugestões, e acrescente as que você marcar.
keywords: terreno, endereço, lote, vizinhos, contexto, civilcraft, ccsite, edificações, contorno do terreno, sugerir, vizinhos
from: 770e03cc
---

## O que faz

No CivilCraft, Superfície › Mais › Endereço para terreno encontra as edificações, o lote, o zoneamento, a zona de inundação e o solo em torno de um endereço a partir de dados abertos. O seu botão "Enviar ao BimCraft como sugestões" (ou "Salvar o terreno como arquivo", e depois abrir o `.ccsite.json` aqui) as traz para o BimCraft. Nada é acrescentado até você dizer.

## Como usar

1. Inicie ou abra um modelo. O ponto do endereço fica na origem do nível em que você está.
2. Uma caixa lista cada edificação vizinha e o lote, com uma caixa de seleção. Desmarque o que você não quer.
3. Edificações cuja altura a fonte não informou usam a altura digitada no topo da caixa. Uma edificação que informou apenas o número de níveis conta 3 m por nível, e a caixa diz isso.
4. Pressione "Adicionar as marcadas". As edificações se tornam paredes em torno das suas áreas de implantação, tão altas quanto listado, em uma etapa de desfazer. O lote se torna o contorno do terreno, como uma segunda etapa de desfazer.

Zoneamento, zona de inundação e solo são listados apenas para informação; não são desenhados.

## O que saber

- Os contornos são tão bons quanto os dados abertos: as camadas de OpenStreetMap e de lotes de municípios diferem muito de um lugar para outro. Confira o que importa contra um levantamento.
- As posições são metros a leste e ao norte do ponto do endereço, numa aproximação plana, precisas a alguns metros dentro de poucos quilômetros.
- Os dados trazem as licenças das suas fontes (OpenStreetMap é ODbL); a caixa mostra a linha de crédito.

## Um terreno, editado nos dois aplicativos

Além das sugestões únicas acima, o BimCraft e o CivilCraft podem compartilhar um terreno que os dois aplicativos mantêm atualizado. Este é o link do terreno.

1. No CivilCraft, abra {{ui:Link do terreno}} e pressione {{ui:Iniciar um link e abrir o BimCraft}}. O terreno natural, os muros de arrimo, os trechos de via, os meios-fios, os estacionamentos e as cercas são enviados. (Você também pode pressionar {{ui:Salvar arquivo do link do terreno}} no CivilCraft e abrir o arquivo no BimCraft.)
2. No BimCraft, os objetos chegam como elementos reais do terreno: você pode selecioná-los, vê-los na planta e em 3D, e colocá-los em tabelas. O botão {{ui:Link do terreno}} lista o que está vinculado e o que mudou, com o tipo de cada objeto: {{ui:Terreno existente}}, {{ui:Muro de arrimo}}, {{ui:Trecho de via}}, {{ui:Meio-fio}}, {{ui:Estacionamento}} e {{ui:Cerca}}.
3. Quando o CivilCraft envia o terreno de novo, o BimCraft mostra uma barra: "Terreno alterado no CivilCraft: N alterados, N novos, N removidos." Pressione {{ui:Atualizar}} para aceitar, {{ui:Mostrar o que mudou}} para vê-lo antes, ou marque {{ui:Atualizar automaticamente}}.

Esses objetos são feitos no CivilCraft e editados ali. Uma parede ou lote vinculado mostra "Feito no CivilCraft" em {{ui:Propriedades}}, com o seu estado (vinculado, alterado no CivilCraft, alterado aqui e aguardando, removido no CivilCraft). Alguns valores podem ser alterados no BimCraft: a {{ui:Espessura}} de um muro de arrimo, e a região de estacionamento e o {{ui:Ângulo da vaga}} de um estacionamento. O campo pede ao CivilCraft que faça a alteração ({{ui:Pedir ao CivilCraft para alterar}}), e o objeto mostra a nova versão quando o CivilCraft envia o terreno de novo. Se o CivilCraft não aceitar uma alteração, o BimCraft informa isso, e {{ui:Restaurar minha alteração}} traz de volta a sua edição.

O que o BimCraft envia no sentido contrário: pressione {{ui:Enviar minhas edificações e regiões ao CivilCraft}} para enviar as suas edificações, o contorno do terreno e as suas regiões de terreno. O CivilCraft pode criar uma plataforma ou um lote a partir delas.

O terreno natural do CivilCraft chega como terreno editável: veja [O terreno natural do sítio, a plataforma da edificação e a pavimentação](topic:terrain).

## Estacionamento e meios-fios, incluindo vagas do Reino Unido

Um estacionamento vindo do CivilCraft é um conjunto de vagas em uma região cuja tabela de tamanhos ele segue. As regiões são {{ui:Estados Unidos}}, {{ui:Reino Unido}}, {{ui:Reino Unido (Surrey)}}, {{ui:Austrália}} e {{ui:Europa}}; o CivilCraft também tem um conjunto de Buckinghamshire para vagas acessíveis. Cada tamanho mostra a fonte de onde foi lido. Altere a região do estacionamento em {{ui:Propriedades}} do BimCraft (o campo {{ui:Região de estacionamento}}) e o CivilCraft redesenha as vagas nos tamanhos dessa região. Os meios-fios chegam como partes de meio-fio e aparecem na lista do {{ui:Link do terreno}} como {{ui:Meio-fio}}.
