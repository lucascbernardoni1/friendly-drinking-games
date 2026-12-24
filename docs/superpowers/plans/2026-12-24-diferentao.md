# Diferentão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** jogo de sala em que só pontua a resposta que ninguém repetiu.

**Architecture:** `GameModule` próprio em `src/lib/games/diferentao/`, com `group.ts` e a validação de perguntas do
Vai na onda e o relógio do Meia palavra. Página e prévia no padrão dos outros jogos de sala.

**Tech Stack:** SvelteKit 3, Svelte 5 (runes), TypeScript, PartyServer, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-24-diferentao-design.md`

## Global Constraints

- 3 a 12 pessoas; rodadas 5/8/10/12 (8); segundos 20/30/45/60 (30); resposta de até 40 letras.
- Servidor não importa Svelte, `$app` nem JSON no módulo. Estado é JSON puro.
- Tokens de `src/app.css`, runes, `resolve` nos links. Copy no imperativo de "você".

## Review Focus

- "cerveja" e "cereja" agrupadas pelo app: Separar dá 1 ponto a cada uma.
- Separar grupo com erro de digitação e junção manual: desfaz só a junção primeiro.
- Juntar resposta a um grupo inválido: assume a validade do destino.
- Ninguém respondeu: revela lista vazia sem quebrar.
- Convidado tentando invalidar, ou anfitrião com `turn` antigo: recusado.

### Task 1: Regras e módulo

**Files:** Create `src/lib/games/diferentao/{types,rules,module}.ts`; Modify `src/lib/games/vai-na-onda/rules.ts`;
Test `tests/diferentao/module.test.ts`

**Interfaces:** `validatePrompts(file: string, data): VaiNaOndaData` (Vai na onda);
`splitGroup(answers, group): DiferentaoAnswer[] | null`; `roundPoints(answers): Record<string, number>`;
`createDiferentaoModule(data)`; ação nova `{ type: 'judge'; group; valid; turn }`.

- [ ] Escrever os testes (Review Focus, pontos, segredo na escrita, saída, fim) e ver falhar
- [ ] Implementar e ver passar com `node --test tests/diferentao/*.test.ts`

### Task 2: Conteúdo e servidor

**Files:** Create `data.json`, `logic.ts`; Modify `src/lib/sala/protocol.ts`, `server/modules.ts`, `package.json`,
`tests/sala/protocol.test.ts`, `tests/categorias/fundos.test.ts`; Test `tests/diferentao/data.test.ts`

- [ ] 8 categorias com 25 perguntas cada, temas e cores sem repetir; `npm run sala:test` e `npm run server:check`

### Task 3: Telas, home e novidades

**Files:** Create `AnswerList.svelte`, `preview.ts`, `Preview.svelte`, `icon.webp`,
`src/routes/diferentao/+page.svelte`, `tests/previews/diferentao.test.ts`; Modify `src/lib/games/index.ts`,
`src/lib/games/previews.ts`, `src/lib/novidades/data.json`, `CLAUDE.md`

- [ ] `npm run check`, `npm run build`, `npm run previews:test`
- [ ] Jogar uma rodada com 3 navegadores: invalidar, aceitar, juntar, separar e conferir o placar
