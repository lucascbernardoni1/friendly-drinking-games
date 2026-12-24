# Impostor sabe que é o impostor: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** checkbox do anfitrião, a cada rodada, para o impostor saber que é o impostor e jogar sem palavra.

**Architecture:** `impostorKnows` entra nas settings, no estado e na visão. Com a opção ligada, `pair.fake`
é `null` no próprio estado, então a palavra falsa não existe na rodada e não tem como vazar.

**Tech Stack:** SvelteKit 3, Svelte 5 (runes), TypeScript, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-24-impostor-sabe-design.md`

## Global Constraints

- Rótulo "Impostor sabe que é o impostor"; dica "Ele não recebe palavra e tem que blefar."
- Impostor: "Você é o impostor" e "Descubra a palavra sem se entregar."; outros: "Nessa rodada, o impostor sabe".
- Começa desmarcado, guarda a última escolha; desmarcado, o jogo é o de hoje.
- `PROTOCOL_VERSION` = 6. Sem commit até o Lucas pedir.

## Review Focus

- Impostor inspeciona as mensagens do servidor: não acha a palavra em nenhuma fase antes da revelação.
- Outro jogador inspeciona: vê que a opção está ligada, não quem é o impostor.
- Quem está de fora manda par com duas palavras com a opção ligada, ou uma só com ela desligada: recusado.
- Anfitrião marca e toca em Começar em seguida: a rodada usa a escolha nova.
- Baralho: a palavra única consome o par inteiro.

### Task 1: regras e servidor

**Files:** `src/lib/games/impostor/{types,deal,module}.ts`, `src/lib/sala/protocol.ts`; testes em `tests/impostor/`.

**Interfaces (produz):** `OrientedPair.fake: string | null`; `Hand.word: string | null`;
`cleanCustomPair(real: string, fake: string | null): OrientedPair | null`;
`ImpostorSalaSettings = { outId: string | null; impostorKnows: boolean }`;
`ImpostorSalaView.impostorKnows: boolean` e `.isImpostor: boolean`.

- [ ] Testes de settings, visões, par de uma palavra, baralho e `dealRound` sem palavra falsa; ver falhar
- [ ] Implementar; `npm run sala:test` e `npm run server:check` passam

### Task 2: telas da sala e do celular único

**Files:** mover `paleta/CheckField.svelte` para `src/lib/components/`; `ImpostorSala.svelte`,
`ImpostorLocal.svelte`, `game.svelte.ts`, `WordPair.svelte`, `CustomPairForm.svelte` (prop `single: boolean`), `CLAUDE.md`.

- [ ] Checkbox, aviso do impostor, aviso dos outros, textos no singular para quem está de fora
- [ ] `npm run check`, `npm run build`, `npm run previews:test`; jogar uma rodada no navegador
