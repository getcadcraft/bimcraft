---
title: Excluir, recortar, copiar e colar elementos da construção
summary: Selecione paredes, portas, mobiliário ou qualquer outro item em um modelo IFC; exclua-os, recorte-os, ou copie e cole-os onde você clicar, no mesmo lugar, ou em outro pavimento.
keywords: excluir, remover, apagar, recortar, copiar, colar, duplicar, mover, selecionar tudo, pegar tudo, elemento da construção, parede, porta, janela, escada, abertura, desfazer
from: 110a69eb
---

## O que você vai fazer

Altere o que está em um modelo IFC: retire elementos que não quer, copie uma parede ou um conjunto de móveis para outro lugar, ou mova elementos recortando e colando. Cada alteração é uma etapa que você pode desfazer, e salvar grava um novo arquivo, de modo que o seu original permanece como estava.

## Passos

1. Abra um modelo IFC. Veja [Abrir um modelo IFC e olhar em 3D](topic:open-ifc-model).
2. Selecione o que quer alterar: clique em um elemento, segure {{key:Mod}} ou {{key:Shift}} e clique para selecionar mais, ou pressione {{key:Mod+A}} ({{ui:Mais}}, {{ui:Selecionar tudo}}) para selecionar todos os elementos exibidos.
3. Depois:
   - **Excluir:** pressione {{key:Delete}}, ou {{ui:Mais}}, {{ui:Excluir}}.
   - **Copiar:** pressione {{key:Mod+C}} ou clique em {{ui:Copiar}}.
   - **Recortar:** pressione {{key:Mod+X}}, ou {{ui:Mais}}, {{ui:Recortar}}. Os elementos saem, e você pode colá-los.
4. Para colar, pressione {{key:Mod+V}} ou clique em {{ui:Colar}}. Uma caixa transparente do tamanho do que você copiou segue o ponteiro, no pavimento escolhido na barra de posicionamento. Pressione {{key:R}} para girá-la em 90°, e clique onde ela deve ir. Cada clique coloca outra cópia; pressione {{key:Esc}} para parar.
5. Ou pressione {{key:Mod+Shift+V}} ({{ui:Mais}}, {{ui:Colar no lugar}}): depois de um recorte, os elementos voltam exatamente para onde estavam; depois de uma cópia, a cópia fica bem ao lado dos originais.
6. Clique em {{ui:Salvar como IFC}} para baixar o modelo editado.

## Clique com o botão direito para as mesmas ferramentas

Clique com o botão direito em um elemento na planta ou na vista 3D e um menu se abre no ponteiro: {{ui:Mover}}, {{ui:Copiar}}, {{ui:Girar}}, {{ui:Espelhar}}, {{ui:Alinhar}}, {{ui:Matriz}}, {{ui:Excluir}}, {{ui:Duplicar}} e {{ui:Fixar}} ou {{ui:Desafixar}}, e {{ui:Dividir parede}} quando o elemento é uma parede. O elemento sob o ponteiro é escolhido primeiro. Cada item inicia a mesma ferramenta da barra de ferramentas. Clique com o botão direito em espaço vazio para {{ui:Colar}}, {{ui:Colar no lugar}}, {{ui:Selecionar tudo}} e {{ui:Ajustar}}. Enquanto uma ferramenta está em execução, um clique com o botão direito funciona como antes (na planta, encerra a parede que você está desenhando), e arrastar com o botão direito desloca onde o seu estilo de mouse permitir. {{key:Esc}} fecha o menu.

## O que acompanha um elemento

- **Partes:** uma escada leva os seus lances, uma fachada-cortina leva os seus painéis; qualquer coisa feita de partes leva todas elas.
- **Aberturas:** uma parede leva as aberturas recortadas nela. Excluir uma porta ou janela também leva a abertura que ela preenchia, de modo que a parede se fecha, como acontece em um programa de autoria. Excluir uma parede desenhada no BimCraft também exclui as suas portas e janelas e une de novo as paredes que sobraram. Excluir uma parede de um arquivo feito em outro lugar deixa as suas portas e janelas onde estavam.
- **Dados:** uma cópia tem o mesmo tipo, materiais, conjuntos de propriedades e quantidades do original, e um novo GlobalId. Alterar um valor da cópia depois não mexe no original.
- **Itens da biblioteca** mantêm os dados da biblioteca; uma cópia recebe o próximo número de item livre, e um item recortado que é colado de volta mantém o seu próprio.

## O que você deve ver

- "Excluído: …" ou "Colado: …" na lista {{ui:Alterações}}. {{key:Mod+Z}} desfaz a última alteração; {{key:Mod+Y}} a refaz.
- Depois de uma exclusão, a linha de status diz quantas partes e aberturas também saíram.
- Os elementos colados ficam selecionados, de modo que você pode colar no mesmo lugar de novo para fazer uma fileira, ou excluí-los.

## Bom saber

- Cópias usam a mesma geometria do original (o IFC permite que elementos compartilhem geometria), de modo que o arquivo cresce muito pouco.
- Elementos da construção são colados no modelo de onde foram copiados, na mesma guia. Para usar itens da biblioteca já posicionados em outro modelo, copie um item de cada vez: veja [Copiar, colar e duplicar itens da biblioteca](topic:copy-paste).
- Pavimentos, espaços, edifícios e o sítio não podem ser excluídos nem copiados. Selecione os elementos que estão neles. Um ambiente desenhado no BimCraft vem das paredes ao seu redor: exclua uma parede para unir dois ambientes.
- Paredes, portas e janelas desenhadas com as ferramentas próprias do BimCraft para parede, porta e janela não podem ser copiadas, recortadas ou duplicadas ainda; a linha de status informa isso. Desenhe-as de novo. Excluir funciona.
- Copiar também coloca os nomes e as propriedades do que você copiou na área de transferência como texto, para colar em uma planilha ou em um e-mail.

## Erros comuns

- **{{ui:Excluir}} está esmaecido.** Nada está selecionado, ou somente pavimentos ou espaços estão. Aponte para ele para ler o motivo.
- **Colar diz que os elementos vieram de outro modelo.** Você abriu outro modelo depois de copiar. Abra o primeiro modelo de novo e copie-os ali.
- **A cópia colada está em outro andar.** A {{ui:Pavimento}} da barra de posicionamento decide onde ela vai; escolha o pavimento antes de clicar.

## Relacionados

- [Ocultar, isolar e deixar elementos transparentes](topic:hide-and-isolate)
- [Teclas e mouse](topic:keyboard#edit)
