---
title: Solução de problemas
summary: Mensagens que o BimCraft mostra, o que as causa e o que fazer, para abrir arquivos, pastas, modelos 3D, desenhos e edições.
keywords: problema, erro, não funciona, não abre, falhou, incompleto, corrompido, lento, travou, em branco, faltando, mensagem, ajuda
from: c75114b5
---

As mensagens aparecem na linha de status na parte inferior da área central, em vermelho quando algo falhou. Encontre a mensagem abaixo.

## Abrindo arquivos

**"*nome* não é um arquivo IFC, RVT, RFA, DWG ou DXF."**
O BimCraft não reconheceu o arquivo. Verifique a extensão e se o arquivo não está vazio. PDFs, imagens e arquivos de escritório não abrem.

**".ifczip ainda não é suportado. Salve ou exporte o modelo como um arquivo .ifc simples."** (também para `.ifcxml`)
Descompacte o `.ifczip` (é um zip comum que contém um `.ifc`) ou exporte um IFC simples.

**"… é um arquivo de projeto que o BimCraft ainda não lê."**
Um arquivo `.pln`, `.pla`, `.tpl` ou `.bpn`. Exporte IFC ou DWG dele e abra esse: veja [Abra arquivos de projeto .pln e .pla](topic:pln-project-files).

**"Este arquivo IFC não pôde ser lido."**
O arquivo IFC está danificado ou não é realmente IFC. Abra-o em um editor de texto: um arquivo IFC real começa com `ISO-10303-21;`. Exporte-o de novo.

**"Este arquivo está incompleto: tem … MB, mas o seu próprio índice aponta para dados que vão até pelo menos … MB. …"**
O arquivo de projeto ou de família foi cortado enquanto era copiado, enviado ou sincronizado. Um arquivo de unidade em nuvem que está "somente online" tem a mesma aparência. Um arquivo aberto sozinho ainda abre, com esta mensagem no topo do cartão e "Mostrando o que foi recuperado; copie o original de novo para o modelo completo.": o cartão mostra apenas as partes cujos bytes estão todos no arquivo, e lista o resto em **Não está no arquivo**. Disponibilize o arquivo offline na sua unidade em nuvem, ou copie o original de novo, e reabra-o. Em uma pasta, o BimCraft mostra a cópia de segurança completa mais recente.

**"… A lista de conteúdo do próprio arquivo também está na parte que falta, então nada nele pode ser aberto."**
O arquivo foi cortado tão cedo que nem a sua lista de conteúdo está ali. Nada pode ser recuperado desta cópia. Copie o original de novo e reabra-o.

**"Este arquivo composto não tem um fluxo BasicFileInfo, então não é um arquivo Revit."**
O arquivo é um contêiner composto de outro tipo (documentos de escritório antigos usam o mesmo contêiner). Verifique se você escolheu o arquivo certo.

**"Ainda trabalhando no anterior…"**
O BimCraft ainda está ocupado com o arquivo ou a pasta anterior. Aguarde a linha de status terminar e tente de novo.

**O seletor de arquivos esmaece o meu arquivo.**
O seletor só oferece `.ifc`, `.rvt`, `.rfa`, `.rte`, `.rft`, `.dwg` e `.dxf`. Arraste outros arquivos para a página, e o BimCraft informa se consegue lê-los.

## Abrindo pastas

**"Esta pasta tem mais de 20.000 arquivos. Escolha uma pasta menor, como a de um projeto."**
Você escolheu uma pasta alta demais, como um drive inteiro. Escolha uma pasta de projeto.

**"O navegador não deu acesso a *nome*. Escolha-a de novo com Abrir uma pasta."**
Você clicou em {{ui:Reabrir}} em uma pasta recente e a permissão do navegador foi recusada ou expirou. Escolha a pasta de novo, ou arraste-a para dentro.

**O navegador diz que vai "enviar" arquivos.**
É a forma como o próprio navegador descreve a entrega de arquivos a uma página. O BimCraft não os envia a lugar nenhum. Arraste a pasta para dentro para evitar a pergunta.

**Nada acontece em um celular ou tablet.**
Muitos navegadores móveis não conseguem escolher pastas. Abra arquivos isolados, ou use um computador.

## O BimCraft não termina de iniciar

**Um cartão diz "O BimCraft não conseguiu terminar de iniciar. Um arquivo de que ele precisa não foi carregado".**
Parte do aplicativo não chegou ao navegador, então ele não consegue rodar. O cartão nomeia o arquivo. A causa comum é um bloqueador de anúncios ou de rastreadores (uma extensão do navegador como uBlock Origin ou AdGuard, ou o bloqueio do próprio navegador): ele pode impedir um arquivo por causa do seu nome. Permita getcadcraft.com no bloqueador, ou abra o BimCraft em uma janela sem extensões, depois pressione {{ui:Recarregar}}. Se ainda parar, a conexão pode ter caído enquanto o aplicativo carregava: recarregue mais uma vez.

## O motor IFC carrega na primeira vez

**A linha de status fica em "Iniciando o motor IFC…", ou mostra um erro como "Failed to fetch".**
O motor IFC não pôde ser baixado. Você pode estar offline, ou um firewall ou bloqueador de conteúdo o está impedindo.

:::offline
Você está offline. Se o botão da barra do aplicativo não disser {{ui:Pronto para uso off-line}}, o motor IFC nunca foi salvo neste navegador. Reconecte, abra o arquivo de novo, depois clique em {{ui:Salvar para uso off-line}} para que ele funcione offline da próxima vez. Veja [Online e offline](topic:online-offline).
:::

:::online
Recarregue a página e tente de novo. Em uma rede de trabalho, peça à sua equipe de TI que libere os arquivos `.wasm` do site.
:::

## Salvando para uso offline

**O botão diz {{ui:Não foi possível salvar}}.**
Alguns arquivos não foram baixados, geralmente porque a conexão caiu. Verifique a sua conexão e clique no botão de novo. Qualquer cópia offline anterior é mantida até que uma nova esteja completa.

**O botão diz {{ui:Uso off-line indisponível}}.**
Esta janela não pode manter uma cópia offline, por exemplo uma janela privativa ou um computador de trabalho gerenciado. Veja [Trabalhando offline](common:offline).

**O botão fica em "Salvando *n* de *m*" por algum tempo.**
A cópia do BimCraft tem cerca de 11 MB, a maior parte o motor IFC. Mantenha a aba aberta até que ela diga {{ui:Pronto para uso off-line}}.

**O BimCraft abriu offline, mas parece desatualizado.**
A sua cópia salva é de uma visita anterior. Quando estiver online, clique em {{ui:Pronto para uso off-line}} e escolha {{ui:Salvar de novo (obter a versão mais nova)}}.

## Vista 3D

**O modelo não está onde eu esperava, ou está minúsculo.**
Pressione {{key:F}} ou clique em {{ui:Ajustar}}. Ajustar sempre enquadra tudo no modelo, incluindo pavimentos que você desmarcou e elementos soltos longe da edificação, então a edificação pode parecer pequena. Dê zoom a partir dali.

**Clicar não escolhe nada.**
Mantenha o mouse parado enquanto clica: um pequeno arraste orbita. Elementos de pavimentos desmarcados não podem ser escolhidos. Com {{ui:Espaços}} ligado, os espaços transparentes são escolhidos antes do que está dentro deles.

**O botão {{ui:Arestas}} está esmaecido: "Arestas desligadas para modelos muito grandes".**
O modelo tem mais de 1.5 milhão de triângulos. As arestas ficam desligadas para economizar memória.

**A aba fica lenta, branca, ou mostra a página de falha do navegador.**
O modelo é grande demais para a memória que o navegador dá à aba. Feche outras abas e recarregue. Exporte um IFC menor: uma edificação, uma especialidade ou menos pavimentos. Veja [Navegadores, dispositivos e memória](topic:platforms).

**A vista 3D fica em branco.**
O WebGL pode estar desligado ou bloqueado. Nas configurações do navegador, ative a aceleração de hardware (ou aceleração gráfica) e reinicie o navegador.

## Editando IFC

**"Use um número."** O valor é numérico. Digite um número simples, sem unidades, como `2.4`.

**"Use um número inteiro."** O valor é uma contagem ou um inteiro. Remova as casas decimais.

**"Apenas propriedades de valor único podem ser editadas."** Listas, enumerações e quantidades são somente leitura.

**{{key:Mod+S}} abre a janela "Salvar página" do navegador.**
Não há alterações não salvas, então o BimCraft deixou a tecla para o navegador. Feche a janela.

**{{key:Mod+Z}} não faz nada.**
Funciona apenas enquanto há alterações não salvas e você não está digitando em um campo. Após um salvamento, não há mais nada a desfazer.

**A lista {{ui:Alterações}} ainda mostra edições depois que eu as descartei e abri um desenho ou uma pasta.**
Quando você responde "Descartá-las?" com OK e depois abre algo diferente de um modelo IFC, as edições antigas são mantidas na memória, e {{ui:Salvar como IFC}} ainda as salvaria. Para realmente começar do zero, abra o IFC original de novo, ou recarregue a página.

**Minha edição alterou mais elementos do que eu escolhi.**
Você alterou uma propriedade em um conjunto marcado como "(tipo)". Propriedades de tipo se aplicam a todos os elementos do tipo. Clique em {{ui:Desfazer}}. Veja [Altere uma propriedade de tipo para todos os elementos de um tipo](topic:type-vs-instance).

## Desenhos

**"*nome* não pôde ser lido. Pode estar danificado, ou salvo em um formato que o leitor ainda não trata (…)."**
Salve o desenho a partir do programa que o criou como um DWG mais antigo (2018 ou anterior) ou como DXF, e tente de novo.

**"Este desenho não tem nada para mostrar."** ou **"*nome* é um desenho vazio: não tem linhas, textos nem blocos."**
O desenho está vazio, ou contém apenas coisas que o BimCraft ainda não desenha (veja **Ainda não desenhado** à direita).

**"Este desenho é muito grande; apenas uma parte dele é mostrada."**
O BimCraft parou de desenhar para continuar responsivo. Desligue as camadas que você não precisa, ou abra as folhas de que precisa a partir de um desenho menor.

**Partes de uma folha estão faltando.**
Desenhos vinculados podem estar faltando: procure **Desenhos vinculados** à direita. Veja [Encontre desenhos vinculados e imagens](topic:dwg-linked-files). As camadas também podem estar desligadas: clique em {{ui:Todas ligadas}}.

**Uma imagem aparece como um quadro vazio.**
O arquivo dela não foi encontrado, ou é um TIFF ("TIFF não pode ser exibido em um navegador"). Acrescente uma cópia PNG ou JPEG com {{ui:Adicionar imagens…}}.

**Rolar o trackpad dá zoom em vez de mover o desenho.**
É assim que os desenhos funcionam no BimCraft. Clique e arraste para deslocar.

## Ainda travado

Leia [O que ainda não está implementado](topic:not-built-yet): o que você procura pode não existir nesta versão.
