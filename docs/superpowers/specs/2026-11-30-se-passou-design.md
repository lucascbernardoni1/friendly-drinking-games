# Se passou + home 3×2 + jogadores globais

Data: 2026-11-30

## Intenção

O site de mini games passa a ter um segundo jogo, **Se passou**, e uma home em grade 3×2 que mostra
os jogos disponíveis (e espaço para os próximos). A lista de jogadores deixa de ser de cada partida e
vira uma lista só, compartilhada entre os jogos, para a galera não redigitar nomes a cada troca de jogo.

## Se passou: regras (definidas pelo usuário)

- Perguntas cuja resposta é um número (ex.: "Quantos gols o Messi tem na carreira?").
- Quem está com o celular é o host da rodada: lê a pergunta em voz alta e vê a resposta, que começa
  **escondida** e só aparece quando ele toca em "revelar".
- Os outros dão palpites ao vivo, cada um maior que o anterior. **Nada disso passa pelo app.**
- Em algum momento alguém fala "Se passou" para quem acabou de chutar. O host revela a resposta.
  Perde 1 vida: o acusado, se o palpite dele passou da resposta; senão, quem acusou.
- Cada jogador começa com **3 vidas**. Zerou, está fora. O último vivo ganha.
- **O app não controla quem é o host.** O host é só quem pegou o celular, vivo ou eliminado; ele
  apenas não joga naquela rodada. Por isso não existe tela de "passa o celular" nem rodízio no app.
- O app também não registra quem acusou nem os palpites: só pergunta **quem perde a vida**.

## Objetivos

1. Home com grade de 3 colunas × 2 linhas: Quiz, Se passou e 4 cards "Em breve".
2. Lista global de jogadores, salva no navegador, que pré-preenche o setup de todos os jogos.
3. Jogo Se passou completo: setup, rodadas, vidas, eliminação, placar final, jogar de novo.

## Não objetivos

- Rodízio ou escolha de host no app.
- Entrada de palpites, timer, registro de quem acusou.
- Criar os jogos dos 4 cards "Em breve".
- Cadastro de jogadores na home (descartado, ver Abordagens).

## Anti-objetivos (seria falha mesmo funcionando)

- O app atrapalhar o jogo ao vivo: muitos toques por rodada ou passos que o grupo precisa esperar.
- Resposta aparecer antes da hora (sem toque explícito em "revelar").
- Tirar vida da pessoa errada sem chance de corrigir por um toque acidental.
- Perder a lista de nomes num reload no meio da festa.

## Abordagens (lista global de jogadores)

- **A) Cada jogo abre com a lista global pré-preenchida (escolhida).** O "Quem vai?" de cada jogo
  continua existindo, já preenchido com os nomes do último jogo e editável. Ao tocar em "Bora", a
  lista global é atualizada e salva no `localStorage`. Mexe pouco no que existe, cada jogo continua
  validando o próprio mínimo/máximo, e link direto para um jogo funciona.
- **B) Cadastro na home e jogos pulam o setup.** Cadastra uma vez só, mas a home fica pesada, link
  direto para um jogo sem lista precisa de fallback e min/max por jogo vira aviso. Descartada.
- **Só em memória (sem `localStorage`)**: um reload apaga todos. Descartada.

O usuário escolheu **A**.

## Design

### 1. Lista global de jogadores

- Novo módulo `src/lib/players.svelte.ts` com uma classe (runes) exportada como instância única,
  ex.: `export const roster = new PlayerRoster()`, com `names` (`$state<string[]>`) e métodos
  `load()` e `save(names)`.
- Persistência em `localStorage` (chave sugerida: `rodada:players`). Erros de storage (modo privado,
  JSON inválido) são ignorados em silêncio: a lista só fica vazia.
- **Prerender**: no build não existe `localStorage`, então o HTML sempre sai com a lista vazia. A
  leitura acontece só no cliente, depois da hidratação (ex.: `onMount`/`$effect` na página do jogo, ou
  `load()` chamado ali). Como `PlayerSetup` copia `initialNames` só ao montar (`untrack`), a página
  precisa garantir que o componente receba os nomes carregados: renderizar o setup só depois do
  `load()`, ou usar `{#key}` quando os nomes chegarem. Não pode haver mismatch de hidratação.
- A lista é salva no "Bora" (`onstart`), não a cada nome adicionado.
- **Quiz** passa a usar a lista global: setup pré-preenchido com `roster.names` e `roster.save(names)`
  no início da partida. O fluxo "Trocar jogadores" continua igual.
- **Lista maior que o máximo do jogo** (ex.: 10 nomes salvos e o Quiz aceita 8): hoje o
  `PlayerSetup` só bloqueia *adicionar* acima do máximo e deixaria começar com 10. Ele passa a
  bloquear o botão de começar quando `names.length > maxPlayers`, com dica do tipo
  "Lotou: tira 2 pessoas pra começar."

### 2. Home 3×2

- Grade sempre com 3 colunas (`repeat(3, minmax(0, 1fr))`), inclusive no celular.
- Cards "Em breve" completam a grade até 6: `6 - games.length` placeholders, calculado. Quando um
  jogo novo entra no registro, ele ocupa o lugar de um "Em breve" sem mexer na home.
- **Celular (< 40rem)**: card compacto (~100px de largura), só emoji + nome, e o **card inteiro é o
  link** (alvo de toque grande). Descrição, chip de pessoas e botão "Jogar" ficam escondidos.
- **Tela larga (≥ 40rem)**: card completo como hoje (emoji, chip, nome, descrição, botão).
- Card "Em breve": visual de desabilitado do tema (fundo `--bg`, sem sombra, texto `--ink-soft`,
  borda mantida), sem link, emoji neutro (ex.: "🔒" ou "…"), texto "Em breve".
- O hero amarelo e o título "Escolhe o jogo" continuam.

### 3. Jogo Se passou

**Registro** (`src/lib/games/index.ts`):

```ts
{
	id: 'se-passou',
	name: 'Se passou',
	description: 'Cada um chuta mais alto que o anterior. Passou da conta, perdeu vida.',
	emoji: '📈',
	color: 'blue',
	minPlayers: 3,
	maxPlayers: 12,
	route: 'se-passou/'
}
```

Mínimo 3: quem segura o celular + pelo menos 2 chutando. Cor `blue` para diferenciar do Quiz (`pink`).

**Dados** (`src/lib/games/se-passou/`): `types.ts`, `data.json`, `logic.ts`, `game.svelte.ts`,
seguindo o padrão do Quiz e do CLAUDE.md.

```ts
export interface SePassouQuestion {
	question: string;
	answer: number;
	/** Unidade exibida junto da resposta: "gols", "km", "anos". Opcional. */
	unit?: string;
	/** Data em que a resposta foi conferida (ISO, "2026-11-30"), para respostas que mudam com o tempo. */
	asOf?: string;
}
export interface SePassouData {
	questions: SePassouQuestion[];
}
```

- Validação em `logic.ts` (quebra o build): lista não vazia, `question` não vazia, `answer` número
  finito, perguntas sem duplicata, `asOf` (se houver) uma data ISO válida.
- Resposta exibida formatada em pt-BR (`toLocaleString('pt-BR')`), com a unidade se houver.
  `asOf` aparece como "atualizado em 30/11/26".
- Conteúdo: umas 40 perguntas com respostas numéricas de faixa larga (boas para leilão de palpites).
  Preferir fatos estáveis e conferíveis. Respostas que mudam com o tempo só com `asOf` e valor
  conferido; nada de número inventado.
- **Dificuldade (pedido do usuário)**: variar, mas o alvo é o tipo "dá pra ter uma noção, mas quase
  ninguém sabe o número exato", como a velocidade máxima de um galgo. Evitar perguntas que todo mundo
  sabe de cor (lados de um hexágono) e perguntas sem nenhuma referência intuitiva. Misturar temas:
  animais, corpo humano, geografia, esporte, história, tecnologia, cotidiano.

**Estado** (`game.svelte.ts`, classe `SePassouGame`):

- Jogador: `{ name, lives, eliminatedRound: number | null }`. `STARTING_LIVES = 3`.
- Fases: `setup` → `question` (resposta escondida) → `revealed` (escolher quem perde) →
  `result` → `question` … → `end`.
- Baralho de perguntas embaralhado e guardado na instância. Reembaralha só quando acaba, então
  "Jogar de novo" continua sem repetir pergunta enquanto houver.
- Ações:
  - `start(names)`: todos com 3 vidas, rodada 1, próxima pergunta.
  - `reveal()`: `question` → `revealed`.
  - `skip()`: só em `question` (antes de revelar). Troca a pergunta sem tirar vida e sem contar
    rodada. Serve para pergunta ruim ou que alguém sabe de cor.
  - `select(name)`: em `revealed`, marca quem vai perder a vida (pode trocar a seleção).
  - `confirmLoss()`: tira 1 vida do selecionado. Zerou: `eliminatedRound = round`. Vai para `result`.
  - `next()`: em `result`. Se sobrou 1 vivo, `end`; senão rodada + 1 e próxima pergunta.
  - `playAgain()`, `changePlayers()` como no Quiz.
- Só há uma eliminação por rodada, então o ranking final nunca empata.

**Tela da rodada** (`src/routes/se-passou/+page.svelte`):

```
┌ ← │ Se passou │ Rodada 4 ┐
┌─────────────────────────────┐
│ Quantos gols o Messi tem    │   Card branco: pergunta
│ na carreira?                │
│ atualizado em 30/11/26      │
└─────────────────────────────┘
┌─────────────────────────────┐
│        ••••••••             │   Card azul: resposta escondida
│   [ Revelar resposta ]      │   → depois de revelar: "950 gols"
└─────────────────────────────┘
  Pular pergunta                   (só antes de revelar, botão branco)

Quem perde 1 vida?                 (lista vira tocável só depois de revelar)
┌ Ana       ♥ ♥ ♥ ┐
┌ Beto      ♥ ♥ ♡ ┐  ← selecionado (destacado)
┌ Carla     ♥ ♡ ♡ ┐
┌ Davi      fora  ┐  (eliminado: visual desabilitado, não tocável)
[ Tirar 1 vida do Beto ]           (botão rosa, aparece com uma seleção)
```

- Antes de revelar, a lista de jogadores aparece só como placar (vidas de cada um). Depois de
  revelar, os vivos viram botões selecionáveis (padrão de botão do tema, como as alternativas do Quiz).
- **Resultado**: card fixo no rodapé (como o feedback do Quiz): "Beto perdeu 1 vida. Restam 2." ou,
  em laranja, "Beto tá fora!", com o botão "Próxima pergunta" (ou "Ver quem ganhou" na última).
- Cabeçalho: `GameHeader` com `confirmLeave` durante a partida e chip "Rodada N".
- Telas dentro de `.stage` com `{#key}` + `screenIn`/`screenOut`. A troca de tela acontece por
  pergunta; revelar e escolher acontecem na mesma tela.
- Corações: texto (♥/♡) com `aria-label` do tipo "2 vidas". Sem cor no texto: `--ink`.

**Placar final**: reaproveita `FinalScoreboard`.

- Ordem: vencedor; depois quem saiu por último; e o primeiro eliminado por último, que "paga a pizza".
  Ex.: `score` = rodada de eliminação, com o vencedor recebendo um valor maior que todas.
- O componente hoje só sabe exibir "x pontos" ou "x/y". Ganha uma prop opcional para formatar o texto
  da linha (ex.: `formatScore?: (entry: ScoreEntry) => string`) para mostrar "♥ 2 sobrando" no
  vencedor e "saiu na rodada 5" nos demais. O Quiz continua como está.

## Calls do implementador

- Nome exato da chave do `localStorage`, emoji do "Em breve", textos finais de copy (seguindo o tom
  do CLAUDE.md).
- Quais perguntas entram no `data.json`, respeitando as regras de conteúdo acima.
- Detalhes de CSS do card compacto, dentro dos tokens e regras de Design.

## Verificação

- `npm run check` e `npm run build` passam; existe `build/se-passou/index.html`.
- No navegador: cadastrar nomes no Quiz, abrir Se passou e ver os nomes preenchidos; reload mantém os
  nomes; partida completa de Se passou até o placar; home mostra 3×2 no celular e no desktop.
