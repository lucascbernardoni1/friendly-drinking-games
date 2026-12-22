# Tarja preta

Data: 2026-12-22. Estado: aprovado em 2026-12-22.

## Intenção

Jogo de sala em leilão reverso de censura. Em cada rodada, um jogador é o **Detetive** e todos os outros são **Censores**. Os censores recebem a mesma resposta secreta e uma pista de 10 a 18 palavras, e competem passando tarjas pretas nas palavras.

Quem arriscar deixar **menos palavras visíveis** vence o leilão e envia seu documento censurado para o Detetive tentar adivinhar. O risco paga mais pontos, mas cortar demais custa ponto e abre a **2ª chance em cascata** com o documento do próximo censor mais ousado.

## Regras

Aprovadas pelo usuário:

1. Em sala, cada um no próprio celular, de 3 a 12 pessoas.
2. **Pontos por voltas** (1, 2 ou 3 voltas; padrão 1): todo mundo é Detetive o mesmo número de vezes; ninguém é eliminado.
3. **Tempo na fase de censura** (20, 30, 45 ou 60 segundos; padrão 30), controlado pela hora do servidor (padrão do Paleta/Meia palavra).
4. O **Detetive digita o palpite no celular**, com correção automática tolerante (acento, maiúscula, pontuação, artigo, forma falada e pequeno erro de digitação) e **Aceitar / Recusar** do anfitrião na revelação.
5. **Cascata de 2ª chance:** se o Detetive errar (ou passar) na pista mais censurada, aquele censor leva penalidade ("cortou demais!") e abre o próximo documento distinto menos censurado para o Detetive tentar de novo.

Detalhes de desenho e invariantes:

6. Para travar a censura, o censor precisa cobrir pelo menos **1 palavra** e deixar pelo menos **1 palavra visível**. No fim do tempo, o rascunho válido vai sozinho (`auto: true`); quem não cobriu nenhuma palavra fica de fora da disputa da rodada.
7. **Desempate do leilão:** menos palavras visíveis → envio manual antes de automático → ordem de chegada.
8. **Cascata sem repetição:** a 2ª chance escolhe o próximo envio no ranking cujo conjunto de tarjas seja diferente do 1º. Se só houve 1 envio (ou todos idênticos), a rodada vai direto para a revelação após o erro.
9. **Sem envios:** se o tempo acabar e ninguém tiver censurado nada, a rodada vai direto para a revelação sem pontos (a partida nunca trava).
10. **Pontuação** (função pura das tentativas da rodada, recalculada se o anfitrião usar Aceitar/Recusar):
    - **Bônus de risco do censor:** 1–2 palavras visíveis `+2`, 3–4 palavras `+1`, 5+ palavras `+0`.
    - **Acertou na 1ª tentativa:** Detetive `+2`, Censor #1 `+2 + bônus de risco` (até `+4`).
    - **Acertou na 2ª chance:** Detetive `+1`, Censor #2 `+1 + bônus de risco` (até `+3`).
    - **Errou ou passou ("cortou demais!"):** o censor daquela tentativa leva `-1` ponto.
    - Se o anfitrião aceitar retroativamente a 1ª tentativa na revelação, ela passa a valer e a 2ª tentativa fica anulada (`0` pontos, sem premiar nem punir o Censor #2).
11. O Detetive também tem o botão **"Não sei (passar)"** para não precisar digitar texto aleatório diante de uma pista impossível; desistência não pode ser marcada como "Aceitar" pelo anfitrião.
12. **Segredo e autoridade:** o servidor nunca envia resposta, nota nem palavras censuradas no snapshot de quem não pode vê-las. Para o Detetive e espectadores na fase de palpite, cada palavra censurada chega apenas como `{ text: null, size: 'sm' | 'md' | 'lg' }`.
13. **Saídas e anfitrião fora:** quem sai mantém os pontos no placar; com menos de 3 jogadores ativos, a partida termina. Se o Detetive sair durante a rodada, ela é cancelada com revelação da resposta. Na revelação, qualquer jogador pode avançar após 30s se o anfitrião cair.
14. **Histórico:** itens já usados não repetem até acabarem todos, em rodízio de categorias (`drawQuestion`). O histórico é salvo no celular do anfitrião e validado no servidor via `parseCarry`.

## Estrutura no projeto

- `src/lib/games/tarja-preta/`: `types.ts`, `data.json`, `match.ts`, `rules.ts`, `timeline.ts`, `logic.ts`, `module.ts`, `DossierCard.svelte`, `AttemptList.svelte`, `SubmissionGallery.svelte`, `preview.ts`, `Preview.svelte`.
- `src/routes/tarja-preta/+page.svelte`
- Registro em `src/lib/sala/protocol.ts`, `server/modules.ts`, `src/lib/games/index.ts`, `src/lib/games/previews.ts`, `package.json` e `CLAUDE.md`.
- Testes em `tests/tarja-preta/` e `tests/previews/tarja-preta.test.ts`.
