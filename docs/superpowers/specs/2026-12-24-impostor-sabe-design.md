# Impostor sabe que é o impostor (opção da rodada)

## Intenção

Hoje o impostor recebe uma palavra parecida e não sabe que é o impostor. O anfitrião passa a poder
marcar, no início de cada partida (rodada), que o impostor saiba.

## Decidido pelo Lucas

- É um checkbox, a critério do anfitrião, no início de cada partida.
- Marcado, o impostor vê só o aviso de que é o impostor. Não recebe palavra nenhuma: não saber a
  resposta faz parte do jogo.

## Propostas (a confirmar)

- Rótulo: "Impostor sabe que é o impostor". Dica: "Ele não recebe palavra e tem que blefar."
- Fica acima de "Começar" / "Próxima rodada" e vale também para "Alguém fica de fora".
- Começa desmarcado e guarda a última escolha entre rodadas. Desmarcado, o jogo é o de hoje.
- Vale na sala e no celular único (lá, marca quem estiver com o celular).
- Tela do impostor: "Você é o impostor" e "Descubra a palavra sem se entregar.", no lugar da palavra.
- Tela dos outros: a palavra, com o aviso "Nessa rodada, o impostor sabe". O aviso aparece para todos.
- Quem começa perguntando continua sorteado entre todos, impostor incluído: tirá-lo do sorteio
  inocentaria quem começa.
- A palavra falsa some da rodada: quem fica de fora vê, troca ou escreve só uma palavra, e a revelação
  mostra só a palavra da galera.

## Abordagens

1. **Opção nas settings da sala, copiada para o estado da rodada (escolhida).** Usa o caminho que o
   `outId` já usa, e a rodada em andamento não muda se a opção mudar depois.
2. Jogo ou modo separado: duplica telas e regras por causa de um booleano.
3. Esconder a palavra só na tela: o servidor ainda a mandaria ao celular do impostor.

## Construção

- `impostorKnows: boolean` em `ImpostorSalaSettings`, no estado e na visão. A visão ganha
  `isImpostor`, verdadeiro antes da revelação só para o próprio impostor e só com a opção ligada.
- Com a opção ligada, `myWord` do impostor é `null` na visão do servidor, e a palavra falsa não sai
  para ninguém.
- `ImpostorGame` (celular único) guarda a mesma opção. A tela de passar o celular é igual para todos.
- `CheckField` sai de `paleta/` para `#lib/components/`.
- Os textos "que nem sabe disso" deixam de valer sempre: a entrada fica neutra, e o lobby segue a opção.
- `PROTOCOL_VERSION` vai de 5 para 6: salas abertas durante o deploy são zeradas.
- Testes: settings, visão de cada papel com a opção ligada e desligada, palavra única escrita por quem
  está de fora, e opção mantida entre rodadas. Depois, `check`, `build`, `sala:test`, `server:check`.

## Fora do escopo

Chute da palavra pelo impostor no fim, pontuação e dica de categoria.
