# Se passou em sala: design

Status: aprovado em 2026-12-24.

## Intenção

Hoje só quem está com o celular vê a pergunta e revela a resposta. Na sala, todos veem a pergunta e as vidas no
próprio aparelho e qualquer jogador vivo pode apertar "Se passou". O anfitrião define quem perde a vida.

## Decidido pelo usuário

- Dá para criar sala; todos veem a pergunta; todos podem apertar "Se passou".
- O anfitrião escolhe de quem sai a vida.
- Os chutes são **falados** (mesa ou chamada de voz), não digitados. É uma exceção à regra "tudo digitado" das
  salas, só para este jogo.

## Fora do escopo

Chutes ou ordem de vez no app, tempo por rodada, mudança de regras do modo de um celular só.

## Partida

2 a 12 pessoas, 3 vidas, último vivo ganha. `question → revealed → result → question … → end`.

1. **question**: pergunta, vidas e botão "Se passou!" para quem está vivo. A resposta não sai do servidor.
   O anfitrião também pode pular a pergunta, mesmo já fora da partida.
2. **revealed**: o primeiro toque vale. Todos veem a resposta e "Bia falou que passou". O anfitrião escolhe um
   vivo e confirma; os outros veem "Esperando Ana decidir quem perde a vida".
3. **result**: todos veem quem perdeu e quantas vidas restam. O anfitrião segue para a próxima ou para o placar.

```
 Celular da Bia (question)          Celular da Ana, anfitriã (revealed)
 [Geografia]                        [Geografia]
 Quantos países tem a África?       Quantos países tem a África?
 [      Se passou!      ]           Resposta: 54   Bia falou que passou
 Ana 3  Bia 2  Caio 3               Quem perde 1 vida?  Ana / Bia / [Caio]
                                    [ Tirar 1 vida de Caio ]
                                    [ Ninguém perde ]
```

## Propostas minhas

- **"Ninguém perde"** para o anfitrião em `revealed`: com o botão na mão de todos, toque sem querer vai acontecer.
- Quem está fora assiste, sem botão. Se o anfitrião for eliminado, continua decidindo.
- Quem sai da sala no meio conta como desistência. Sobrou um vivo, acaba.
- Se o anfitrião cair, a sala espera ele voltar (`SalaAnfitriaoFora`), como nos outros jogos.
- Não muda `PROTOCOL_VERSION`: só entra um jogo novo na lista, como no Tarja preta.
- O histórico de perguntas do anfitrião é o mesmo do modo local e do Chutômetro.
- A página abre na sala, com "Jogar num celular só". Se houver partida local salva na aba, abre direto nela.

## Abordagens

1. **Módulo próprio `se-passou` + dois componentes (escolhida)**: mesmo desenho do Impostor. O modo local fica
   intacto e o jogo entra em "Trocar de jogo". Custo: algumas peças de tela parecidas nos dois modos.
2. **Opção dentro do Chutômetro**: menos arquivos, mas mistura duas mecânicas (chute secreto e chute falado).
3. **Um estado só para local e sala**: menos repetição, mas exige reescrever o modo local, que já funciona.

Só a primeira segue o que o projeto já faz.

## Construção

- `src/lib/games/se-passou/module.ts`: `createSePassouModule(data)`, puro. Ações `call`, `skip`, `lose`
  (`playerId`), `spare` e `next`, todas com `turn`, para recusar toque atrasado.
- `SePassouLocal.svelte` (a página atual, movida) e `SePassouSala.svelte`; a rota só escolhe o modo.
- `STARTING_LIVES` sai de `logic.ts`, que importa JSON, para um arquivo puro que o módulo possa usar.
- Registro em `ROOM_GAME_IDS` e `server/modules.ts`; `CLAUDE.md` e `sala:test` atualizados.
- Testes em `tests/se-passou/`: resposta escondida, primeiro toque, permissões do anfitrião, `turn` atrasado,
  eliminação, desistência, fim e histórico. Depois `check`, `build`, `server:check`, `previews:test` e uma
  partida no navegador com dois aparelhos.
