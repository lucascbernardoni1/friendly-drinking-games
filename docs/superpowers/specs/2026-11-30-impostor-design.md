# Impostor

Data: 2026-11-30

## Intenção

O Impostor é o jogo que motivou o site. O grupo joga uma variante em que **o impostor não sabe que é
o impostor**: todo mundo recebe uma palavra, um recebe uma palavra parecida mas diferente, e ninguém
sabe de qual lado está. Hoje alguém precisa inventar o par e fica de fora; o app resolve isso com uma
lista de pares prontos, distribui as palavras passando o celular e revela o impostor no fim.

Não tem placar nem eliminação: é rodada atrás de rodada, sem ninguém precisar pensar em par.

## Regras (definidas pelo usuário)

1. Cada rodada tem um par de palavras parecidas: uma **real** e uma **falsa** (ex.: Messi e CR7).
2. Todos recebem a real, menos um, que recebe a falsa: esse é o impostor.
3. Ninguém sabe se recebeu a real ou a falsa. A tela mostra só a palavra.
4. Os jogadores fazem perguntas ao vivo, tentando não entregar informação demais. **Fora do app.**
5. O grupo decide junto quando votar. **Fora do app, sem cronômetro.**
6. Na contagem "1, 2, 3 e já", todos apontam quem acham que é o impostor. **Fora do app.**
7. O app revela quem era o impostor e as duas palavras. Segue para a próxima rodada.

Opções pedidas pelo usuário, unificadas num caminho só ("alguém fica de fora"), aprovado por ele:

- **Ver o par antes**: uma pessoa fica de fora da rodada, vê o par sorteado e pode trocar por outro até
  achar um bom.
- **Escrever o par**: a pessoa de fora digita a palavra real e a falsa.
- Nos dois casos, a pessoa de fora escolhe quem é o impostor (ou toca em "Sortear").
- Quem fica de fora é escolhido **por rodada** e volta automaticamente na rodada seguinte.

## Objetivos

1. Jogo Impostor completo: setup, rodada padrão, rodada com alguém de fora, distribuição das palavras,
   revelação, próxima rodada.
2. Uns 120 pares em `data.json`, com bastante cultura pop, coisas atuais e coisas genéricas.
3. Sorteio em função pura que recebe o gerador de números aleatórios (ver Abordagens).
4. Entrada no registro: o jogo ocupa um dos cards "Em breve" da home.

## Não objetivos

- Votação, placar, eliminação ou cronômetro no app.
- Modo "cada um no seu celular" (código de sala com semente). Só fica o caminho aberto pela abordagem
  escolhida.
- Filtro por categoria na tela (a categoria existe só nos dados).
- Mais de um impostor por rodada.
- Lembrar pares já usados entre visitas: o baralho fica só em memória, como no Se passou.
- Manter a rodada num reload. A lista de jogadores já sobrevive (lista global); a rodada recomeça.

## Anti-objetivos (seria falha mesmo funcionando)

- **A palavra de alguém ficar visível para o próximo.** A tela da palavra só sai com um toque explícito
  ("Já vi, esconder"), e a próxima tela é sempre a de passar o celular, sem palavra.
- **Qualquer pista de quem é o impostor na tela da palavra.** A tela do impostor é idêntica à dos
  outros (texto, cor, layout, animação, botões); só a palavra muda. Nada de "real"/"falsa" nessa tela.
- **Pista pela ordem.** A ordem de passar o celular e quem começa perguntando não podem ter relação
  com quem é o impostor.
- **Revelar o impostor sem querer.** Revelar pede confirmação.
- **A pessoa de fora receber palavra, ser sorteada impostor ou ser sorteada para começar.**
- **Pares ruins:** iguais, sinônimos diretos, um contido no outro (fruta/maçã), sem relação nenhuma
  (impostor cai na primeira pergunta) ou com uma palavra que quase ninguém conhece.
- O app atrapalhar o jogo ao vivo com toques demais entre rodadas.

## Restrições

- Todas as regras do `CLAUDE.md`: runes, imports `#lib/...` com extensão, `resolve`, tokens de
  `app.css`, `--tap-size`, transições de tela com `.stage` + `{#key}` + `screenIn`/`screenOut`.
- Um celular só, site estático (abordagem A da discussão de escopo).
- Lista global de jogadores, igual ao Se passou: `roster.load()` em `onMount`, setup renderizado só
  depois de `roster.loaded`, `initialNames` vindo de `roster.names`, `roster.save(names)` no "Bora".
- O projeto não tem test runner. A verificação é `npm run check`, `npm run build` e o navegador.

## Abordagens (como sortear)

1. **Sorteio direto na classe, como Quiz e Se passou.** `shuffle` com `Math.random` dentro dos
   métodos. Mais simples, mas um modo "cada um no seu celular" no futuro exigiria tirar o sorteio da
   classe e reescrever.
2. **Sorteio como função pura que recebe o gerador (escolhida).** `logic.ts` tem uma função que recebe
   jogadores, par e gerador, e devolve quem recebe o quê e quem começa. Hoje o jogo passa
   `Math.random`; um modo com código de sala só trocaria o gerador por um com semente, sem mexer na
   lógica. Custo: umas poucas linhas.
3. **Sorteio por código de sala já agora.** Prepara o outro modo, mas constrói algo que ninguém pediu e
   não melhora o modo de um celular. Descartada.

O usuário escolheu a **2**.

## Design

### Registro (`src/lib/games/index.ts`)

```ts
{
	id: 'impostor',
	name: 'Impostor',
	description: 'Todo mundo tem a mesma palavra. Menos um, que nem sabe disso.',
	emoji: '🕵️',
	color: 'yellow',
	minPlayers: 3,
	maxPlayers: 12,
	route: 'impostor/'
}
```

- Entra depois do Se passou. Cor `yellow` para diferenciar dos vizinhos (Quiz `pink`, Se passou
  `blue`). *Call do designer.*
- Mínimo 3: o impostor e mais dois com a palavra real. Com alguém de fora, a lista precisa de pelo
  menos 4 (ver Rodada com alguém de fora).

### Dados (`src/lib/games/impostor/`)

Arquivos `types.ts`, `data.json`, `logic.ts`, `game.svelte.ts`, no padrão do CLAUDE.md.

```ts
export interface ImpostorPair {
	/** As duas palavras. Qual é a real é sorteado a cada rodada. */
	a: string;
	b: string;
	/** Só para organizar e equilibrar o conteúdo; não aparece na tela. */
	category: string;
}

export interface ImpostorData {
	pairs: ImpostorPair[];
}
```

- `a`/`b` em vez de uma tupla: o import de JSON infere `string[]`, não `[string, string]`, e quebraria
  a checagem de tipo do `validateImpostorData`.
- **Validação em `logic.ts`** (um `throw` quebra o build): lista não vazia; `a`, `b` e `category` não
  vazios depois de `trim`; `a` diferente de `b` (ignorando maiúsculas e espaços nas pontas); nenhum par
  repetido, em qualquer ordem (Messi/CR7 = CR7/Messi); cada palavra com no máximo
  `MAX_WORD_LENGTH = 32` caracteres (a palavra aparece em fonte gigante).

**Conteúdo (pedido do usuário: cultura pop, atual e genérico)**

- Uns 120 pares. Mais ou menos 60% cultura pop e coisas atuais (famosos BR e gringos, esporte, séries,
  filmes, novelas, música, internet e memes, games, apps e marcas) e 40% genéricos (comidas, bebidas,
  lugares, objetos, animais, profissões, situações do dia a dia). *Proporção é call do designer.*
- Par bom: mesma categoria, muita coisa em comum, mas dá para separar com duas ou três perguntas
  específicas. Modelo: Messi/CR7. Exemplos do tipo certo: Coxinha/Pastel, Netflix/Prime Video,
  Anitta/Ludmilla, Praia/Piscina.
- Público brasileiro. Palavras que o grupo inteiro reconhece; "atual" sim, mas nada tão efêmero que
  ninguém lembre daqui a seis meses.
- Evitar política e religião (para não virar briga) e pessoas que não são públicas. *Call do designer.*
- Nada de par inventado às pressas: cada par tem que funcionar pelas regras de "par bom" acima.

### Sorteio (`src/lib/utils/random.ts` e `logic.ts`)

- `random.ts` ganha `export type Rng = () => number` e `shuffle(items, rng: Rng = Math.random)`. Quem
  já chama `shuffle(items)` (Quiz, Se passou) não muda. Ganha também um helper para inteiro aleatório
  (ex.: `randomInt(max, rng = Math.random)`), usado no sorteio.
- `logic.ts`, funções puras:
  - `orientPair(pair, rng): { real: string; fake: string }`: cara ou coroa entre `a` e `b`.
  - `dealRound({ players, real, fake, impostor? }, rng)`: `players` são só os nomes que recebem palavra,
    na ordem de passar o celular. Se `impostor` vier (escolhido pela pessoa de fora), usa; senão sorteia
    um entre `players`. Sorteia `starter` (quem começa perguntando) entre todos de `players`,
    **independente** do impostor (o impostor pode começar). Devolve
    `{ real, fake, impostor, starter, hands: { name, word }[] }`, com `hands` na ordem de `players`.
  - Lança erro se `players` tiver menos de 3 nomes ou se `impostor` não estiver em `players`.
- **Ordem de passar o celular** = ordem da lista de jogadores do setup, pulando quem ficou de fora.
  Como o impostor é sorteado, a ordem não entrega nada, e o celular anda pela roda sem pular de um
  lado para o outro. *Call do designer.*

### Estado (`game.svelte.ts`, classe `ImpostorGame`)

- `players: string[]`, `round: number`, `phase`, `outName: string | null` (quem está de fora nesta
  rodada), `deal` (resultado do `dealRound`), `handIndex` (de quem é a vez na distribuição).
- Baralho de pares embaralhado guardado na instância (`#deck`), reembaralhado só quando acaba, como no
  Se passou. Fica entre rodadas e ao trocar jogadores, para não repetir par.
- Construtor recebe os pares (padrão: `impostorData.pairs`) e um `rng` (padrão: `Math.random`), passado
  adiante para `shuffle`, `orientPair` e `dealRound`.

**Fases**

```
setup
  └─▶ lobby (Rodada N)
        ├─ [Começar] ──────────────────────────────────────────────────────────────┐
        └─ [Alguém fica de fora] ─▶ pick-out ─▶ pass-out ─▶ preview ─▶ pick-impostor ─┤
                                                             └▶ custom ─▶ pick-impostor ─┤
                                                                                        ▼
                     pass ⇄ word (um por jogador que recebe palavra) ─▶ discuss ─▶ reveal
                                                                                    │
                                                         [Próxima rodada] ─▶ lobby (N+1)
```

**Ações**

- `start(names)`: guarda jogadores, `round = 1`, vai para `lobby`.
- `startRound()`: no `lobby`. Tira o próximo par do baralho, `orientPair`, `dealRound` com todos os
  jogadores e impostor sorteado. `handIndex = 0`, vai para `pass`.
- `chooseOut()`: no `lobby`, só com 4+ jogadores. Vai para `pick-out`.
- `setOut(name)`: em `pick-out`. Guarda `outName` e vai para `pass-out`.
- `showPair()`: em `pass-out` (a pessoa de fora pegou o celular). Tira um par do baralho já orientado e
  vai para `preview`.
- `nextPair()`: em `preview`. Troca por outro par do baralho (o descartado é consumido).
- `writeOwn()`: em `preview`, vai para `custom`. `submitCustom(real, fake)`: em `custom`, valida e vai
  para `pick-impostor`. Par escrito não mexe no baralho.
- `acceptPair()`: em `preview`, vai para `pick-impostor` com o par mostrado.
- `pickImpostor(name | null)`: em `pick-impostor`. `null` = sortear. Chama `dealRound` com os jogadores
  menos `outName`. Vai para `pass`.
- `cancelOut()`: em `pick-out`, `pass-out`, `preview`, `custom` ou `pick-impostor`. Limpa `outName` e volta para o
  `lobby` da mesma rodada.
- Todo par que a pessoa de fora viu é consumido do baralho, inclusive quando ela cancela ou escreve o
  próprio par. Se voltasse ao baralho, poderia sair numa rodada em que essa pessoa joga e já sabe as
  palavras.
- `showWord()`: em `pass`, vai para `word`.
- `hideWord()`: em `word`. Se faltar alguém, `handIndex + 1` e volta para `pass`; senão `discuss`.
- `reveal()`: em `discuss`, vai para `reveal` (a confirmação é da tela, ver abaixo).
- `nextRound()`: em `reveal`. `round + 1`, `outName = null`, `deal` limpo, vai para `lobby`.
- `changePlayers()`: no `lobby`, volta para `setup` com os nomes atuais.

### Telas (`src/routes/impostor/+page.svelte`)

Cabeçalho: `GameHeader` com `title`/`color` do registro e chip "Rodada N" fora do setup.
`confirmLeave` ligado de `pick-out` até `discuss` (no `lobby` e no `reveal` não há nada a perder).
O texto do `confirm` hoje fala de placar ("O placar dessa partida se perde."), que o Impostor não tem:
`GameHeader` ganha uma prop opcional `leaveMessage` (padrão: o texto atual), e o Impostor passa algo
como "Vai sair mesmo? A rodada se perde." Quiz e Se passou não mudam.

Telas dentro de `.stage` com `{#key}` e `screenIn`/`screenOut`. A chave muda a cada fase e, na
distribuição, a cada jogador.

**Lobby**

```
┌─────────────────────────────┐
│ Rodada 3                    │  Card amarelo
│ [ Começar ]                 │  botão branco (sobre card colorido)
└─────────────────────────────┘
[ Alguém fica de fora ]           botão branco
  Precisa de 4 pessoas pra alguém ficar de fora.   (dica, só com 3 jogadores; botão desabilitado)
Trocar jogadores                  botão branco
```

**Rodada com alguém de fora**

- `pick-out`: "Quem fica de fora?" + um botão por jogador. Tocar escolhe e avança. "Cancelar" volta.
- `pass-out` (decidido pelo usuário): `PassDevice` com o nome de quem fica de fora, antes de qualquer
  palavra aparecer. Quem tocou em "Alguém fica de fora" pode não ser quem vai ficar de fora, e a tela
  seguinte mostra o par inteiro. "Cancelar" também disponível (ex.: botão branco abaixo do card).
- `preview`: dois cards lado a lado ou empilhados: "Palavra da galera: MESSI" e "Palavra do impostor:
  CR7". Botões: "Usar esse par" (rosa), "Outro par", "Escrever o meu", "Cancelar".
- `custom`: dois inputs ("Palavra da galera", "Palavra do impostor"), `maxlength` 32. Botão de
  continuar só habilita com as duas preenchidas e diferentes (ignorando maiúsculas e espaços); dica
  "As duas palavras estão iguais." quando for o caso.
- `pick-impostor`: "Quem vai ser o impostor?" + "Sortear" (rosa, avança direto) + um botão por jogador
  que recebe palavra (sem quem está de fora). Tocar num nome seleciona (como a escolha de quem perde
  vida no Se passou) e aparece "Começar com <nome> de impostor". Um toque errado não decide sozinho.
- Ao entrar em `pass`, quem está de fora entrega o celular para o primeiro da lista.

**Distribuição**

- `pass`: `PassDevice` com o nome, `color` do registro e `context` tipo "Rodada 3 · 2 de 5".
- `word`: card **branco** igual para todos: rótulo "Sua palavra", a palavra em `--text-display`
  (com `overflow-wrap: anywhere`), dica curta ("Guarda pra você.") e o botão "Já vi, esconder".
- Nada na tela `word` muda entre impostor e galera além da palavra.
- **Toque duplo:** durante a transição, o "Bora" do próximo jogador aparece no lugar do "Já vi,
  esconder". Um segundo toque rápido não pode abrir a palavra do próximo para quem ainda está com o
  celular. Requisito: toques em "Bora" logo depois de "Já vi" (até uns 500ms, cobrindo a transição) são
  ignorados; o mesmo vale no sentido contrário e na entrada de toda tela de passar o celular (inclusive
  `pass-out`, logo depois de escolher o nome). A forma de fazer (guarda de tempo na classe com relógio
  injetável, `inert` durante a transição etc.) fica com o implementador.

**Discussão (`discuss`)**

```
┌─────────────────────────────┐
│ Todo mundo viu!             │  Card amarelo
│ Beto começa perguntando.    │
│ Perguntem, desconfiem e,    │
│ quando a galera topar:      │
│ 1, 2, 3 e já!               │
└─────────────────────────────┘
[ Revelar impostor ]
```

- Confirmação na própria tela, sem `window.confirm`: o primeiro toque troca o botão por "Já votaram?
  [Revelar] [Ainda não]". *Call do designer.*
- Se alguém está de fora, uma linha lembra: "Ana tá de fora nessa."

**Revelação (`reveal`)**

- Card amarelo: "O impostor era" + nome em `--text-display`. Abaixo: "Palavra da galera: Messi" e
  "Palavra do impostor: CR7".
- Botão "Próxima rodada" (vai para o `lobby`).

## Calls do designer (para o usuário conferir)

- Cor `yellow`, emoji 🕵️ e descrição do card na home.
- Ordem de passar o celular = ordem da lista do setup.
- Proporção 60/40 do conteúdo, e evitar política e religião.
- `GameHeader` com `leaveMessage` opcional.
- Confirmação de revelar na própria tela, em dois toques.
- Par visto pela pessoa de fora é consumido do baralho ("Outro par", cancelar, escrever o próprio).
- Toques em "Bora" logo depois de "Já vi" são ignorados (proteção contra toque duplo).

## O que fica para o implementador

- Copy final de cada tela, no tom do CLAUDE.md.
- Os pares do `data.json`, seguindo as regras de conteúdo acima, e os nomes das categorias.
- Detalhes de CSS e layout dentro dos tokens e das regras de Design.
- Nomes exatos de tipos e fases.

## Verificação

- `npm run check` e `npm run build` passam; existe `build/impostor/index.html`; a home mostra o card do
  Impostor no lugar de um "Em breve".
- No navegador:
  - Rodada padrão com 3 jogadores até a revelação; a tela da palavra do impostor é igual à dos outros.
  - Rodada com alguém de fora: depois de escolher o nome aparece "Passa o celular" para essa pessoa,
    antes do par; "Outro par" troca o par; quem está de fora não aparece na distribuição,
    não pode ser impostor e não é sorteado para começar.
  - Par escrito à mão com impostor escolhido: o escolhido recebe a palavra falsa.
  - Com 3 jogadores, "Alguém fica de fora" está desabilitado com a dica.
  - Revelar pede confirmação; "Próxima rodada" volta ao lobby com a rodada seguinte e ninguém de fora.
  - Reload no setup mantém os nomes.
