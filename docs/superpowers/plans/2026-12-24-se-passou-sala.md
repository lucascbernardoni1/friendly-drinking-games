# Se passou em sala: plano

> Execução nativa, direto na sessão (autorizada pelo usuário). Sem commit nem push: ficam para o usuário pedir.

**Goal:** Se passou jogável em sala, com botão "Se passou!" para todos e o anfitrião tirando a vida.

**Architecture:** módulo puro `createSePassouModule(data)` no contrato `GameModule`; `SePassouSala.svelte` sobre
`SalaSession`; o modo atual vira `SePassouLocal.svelte`; a rota escolhe o modo.

**Spec:** `docs/superpowers/specs/2026-12-24-se-passou-sala-design.md`

## Global Constraints

- 2 a 12 pessoas, 3 vidas, último vivo ganha. Chutes falados. A resposta não sai do servidor antes do toque.
- Só runes, tokens de `app.css`, copy em "você" imperativo. Módulo e regras sem Svelte, `$app` nem JSON.
- `PROTOCOL_VERSION` não muda. Não tocar em `paleta/modes.ts` (mudança do usuário em andamento).

## Review Focus

- Dois toques quase juntos em "Se passou!": vale o primeiro, o segundo é recusado (Task 1).
- Ação atrasada de uma pergunta anterior: recusada pelo `turn` (Task 1).
- Quem está escolhido sai da sala antes da confirmação: `lose` recusado, a escolha some da tela (Tasks 1 e 2).
- O vencedor sai na tela do último resultado: a partida fecha e ele continua vencedor (Task 1).
- Recarregar no meio de uma partida local volta para ela; link de sala tem prioridade (Task 2).

### Task 1: regras e módulo do servidor

**Files:** criar `src/lib/games/se-passou/{rules,module}.ts`, `tests/se-passou/module.test.ts`; mudar
`se-passou/{types,logic,game.svelte}.ts`, `src/lib/sala/protocol.ts`, `server/modules.ts`, `package.json`,
`tests/sala/protocol.test.ts`.

**Interfaces (produz):**
- `rules.ts`: `STARTING_LIVES`, `formatAnswer({ answer, unit? })` (vindos de `logic.ts`), `scoreEntries(players)`
- `types.ts`: `SePassouSalaState`, `SePassouSalaView`, `SePassouSalaAction` =
  `call | skip | spare | next` com `turn`, e `lose` com `playerId` e `turn`
- `createSePassouModule(data: SePassouData): SePassouModule`

- [x] Escrever os testes (início, segredo, `call`, permissões, `lose`, `spare`, `turn`, fim, saída, histórico) e ver falhar
- [x] Implementar e registrar no protocolo e no servidor
- [x] `npm run sala:test` e `npm run server:check` passam

### Task 2: telas

**Files:** criar `SePassouLocal.svelte` (conteúdo da rota atual) e `SePassouSala.svelte`; reescrever
`src/routes/se-passou/+page.svelte`; atualizar `CLAUDE.md`.

- [x] Mover o modo local e criar a sala, com uma tela por fase (`settleTaps` protege do toque duplo)
- [x] Rota: sala por padrão; sem hash e com partida local salva, abre o modo local
- [x] `npm run check`, `npm run build`, `npm run previews:test` passam
- [x] Partida real no navegador com dois aparelhos: criar, entrar, tocar, tirar vida, "Ninguém perde", fim, jogar
  de novo; e recarregar no modo local
