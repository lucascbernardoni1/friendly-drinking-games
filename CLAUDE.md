# CLAUDE.md

Site estático de mini games para jogar com amigos passando o celular. Hospedado no GitHub Pages como project site, em `/friendly-drinking-games/`. O base path vem da variável `BASE_PATH` (no CI, da saída `base_path` do `actions/configure-pages`; vazia em dev). Nunca escreva caminhos absolutos à mão (`"/..."`): use `resolve` para links e `import` para assets.

## Stack

- **SvelteKit 3** + **Svelte 5** + **TypeScript** (estrito, com `noUncheckedIndexedAccess`)
- **Vite 8**. A configuração do SvelteKit (adapter, compilerOptions, paths) fica em `vite.config.ts`, dentro de `sveltekit({ ... })`. Não crie `svelte.config.js`
- **@sveltejs/adapter-static**: gera `build/` com um HTML por rota (`pages` e `assets` = `build`, fallback `404.html`)
- **Node ≥ 22.17**, versão fixada em `.nvmrc` (24). O CI usa o mesmo arquivo
- Sem bibliotecas de UI. CSS próprio; os tokens (cores, bordas, sombras, espaçamentos, raios, tipografia) ficam em `src/app.css` como variáveis CSS
- Fonte Space Grotesk self-hosted via `@fontsource/space-grotesk` (pesos 400, 500 e 700, importados em `src/routes/+layout.svelte`)
- Tema claro neo-brutalista (ver [Design](#design)), mobile-first, retrato

Comandos:

```sh
npm run dev      # servidor local
npm run check    # svelte-check (tipos + diagnósticos Svelte)
npm run build    # gera build/
npm run preview  # serve build/ localmente
```

Rode `npm run check` e `npm run build` antes de dar uma tarefa por concluída.

## Regras obrigatórias

### Svelte 5: apenas runes

- Props: `let { a, b = 1 }: Props = $props();`, **nunca** `export let`
- Estado: `$state(...)`. Valores derivados: `$derived(...)` / `$derived.by(() => ...)`. **Nunca** `$:`
- Efeitos colaterais: `$effect(...)`, só quando realmente necessário (prefira `$derived`)
- **Não use stores** (`writable`, `readable`, `$store`) para estado local ou de jogo
- Estado de partida fica em uma classe com runes num arquivo `.svelte.ts` (ex.: `src/lib/games/quiz/game.svelte.ts`)
- Eventos como atributos (`onclick={...}`), não `on:click`. Conteúdo filho via `Snippet` + `{@render ...}`, não `<slot>`
- O compilador está em runes mode forçado (`vite.config.ts`), então sintaxe antiga gera erro

### Imports e rotas

- Alias da lib: `#lib/...` (subpath imports do `package.json`; o Kit 3 removeu `$lib` e dá erro se usado). Use a extensão explícita: `#lib/games/index.ts`, `#lib/components/Button.svelte`
- Links internos sempre com `resolve` de `$app/paths`: `resolve('/')` para a home, `resolve('quiz/')` para rotas (paths relativos, com barra final). Os tipos são gerados das rotas, então um link errado é erro de compilação
- `src/routes/+layout.ts` define `prerender = true` e `trailingSlash = 'always'` para o site todo. Não sobrescreva isso nas rotas

### Estilo

- Use as variáveis de `src/app.css` (cores, `--border*`, `--shadow*`, `--radius*`, `--space-*`, `--text-*`, `--tap-size`). Não use cores hardcoded nos componentes
- Alvos de toque com pelo menos `var(--tap-size)` de altura
- Siga a seção [Design](#design)
- Transições de tela: dentro de um `.stage`, `{#key telaAtual}<div in:screenIn out:screenOut>…</div>{/key}` (helpers em `#lib/utils/motion.ts`, que já respeitam `prefers-reduced-motion`)

## Estrutura

```
src/
  app.css                     # tokens CSS + estilos globais (.stage, .visually-hidden)
  app.html
  lib/
    site.ts                   # nome do site e helper de <title>
    types.ts                  # tipos compartilhados (ScoreEntry, RankedEntry, AccentColor, SurfaceColor, ButtonVariant)
    components/
      Button.svelte           # botão ou link com cara de botão (pink | yellow | blue | teal | white)
      Card.svelte             # bloco com borda, sombra e cor de fundo
      Chip.svelte             # etiqueta pequena ("2–8 pessoas", "Rodada 1/5")
      GameHeader.svelte       # cabeçalho do jogo: voltar + nome na cor do jogo
      PlayerSetup.svelte      # cadastro de jogadores (min/max)
      PassDevice.svelte       # tela "passe o celular para <nome>"
      FinalScoreboard.svelte  # ranking final + jogar de novo
    utils/
      random.ts               # shuffle
      ranking.ts              # ranking com empates (1, 1, 3)
      motion.ts               # transições de tela/listas
    games/
      index.ts                # REGISTRO CENTRAL de jogos (a home lê daqui)
      quiz/
        types.ts              # interfaces de data.json e do estado
        data.json             # perguntas
        logic.ts              # funções puras + validação do data.json
        game.svelte.ts        # classe QuizGame com o estado da partida (runes)
  routes/
    +layout.ts                # prerender + trailingSlash
    +layout.svelte            # importa app.css, contêiner da página
    +page.svelte              # home: lista `games` do registro
    +error.svelte             # 404 / erro
    quiz/+page.svelte         # página do Quiz
static/
  .nojekyll                   # GitHub Pages não processa com Jekyll
.github/workflows/deploy.yml  # build + deploy no Pages a cada push na main
```

## Como adicionar um jogo novo

Exemplo com um jogo de id `mimica`.

1. **Pasta do jogo**: crie `src/lib/games/mimica/` com:
   - `types.ts`: interfaces do `data.json` e do estado. Ex.:
     ```ts
     export interface MimicaData {
     	words: { word: string; difficulty: 'facil' | 'dificil' }[];
     }
     ```
   - `data.json`: o conteúdo do jogo, seguindo exatamente a interface acima
   - `logic.ts`: funções puras. Importe o JSON e **passe-o por uma função tipada** para o TypeScript validar o formato no `npm run check` (e valide em runtime o que o tipo não cobre, como índices e listas vazias; um `throw` aqui quebra o build, o que é o comportamento desejado):
     ```ts
     import rawData from './data.json';
     import type { MimicaData } from './types.ts';

     export function validateMimicaData(data: MimicaData): MimicaData {
     	if (data.words.length === 0) throw new Error('mimica/data.json: lista vazia.');
     	return data;
     }

     export const mimicaData = validateMimicaData(rawData);
     ```
   - `game.svelte.ts` (se o jogo tiver estado de partida): uma classe com `$state`/`$derived` e métodos para as ações, como `QuizGame`

2. **Rota**: crie `src/routes/mimica/+page.svelte`. Reaproveite os componentes:
   - `GameHeader` com `title` e `color` do registro (passe `confirmLeave` durante a partida)
   - `PlayerSetup` com `minPlayers`/`maxPlayers` vindos do registro
   - `PassDevice` entre turnos, se o jogo for de passar o celular, com `color` do registro
   - `FinalScoreboard` no fim
   - Telas dentro de `<div class="stage">{#key tela}<div in:screenIn out:screenOut>…</div>{/key}</div>`

   Use `src/routes/quiz/+page.svelte` como modelo.

3. **Registro**: adicione uma entrada em `games` de `src/lib/games/index.ts`:
   ```ts
   {
   	id: 'mimica',
   	name: 'Mímica',
   	description: 'Faça mímica e seu time adivinha.',
   	emoji: '🎭',
   	color: 'blue',
   	minPlayers: 4,
   	maxPlayers: 12,
   	route: 'mimica/'
   }
   ```
   `color` é uma das cores de destaque (`pink | yellow | blue | teal | orange`) e pinta o card na home, o título no cabeçalho e a tela de passar o celular. Varie entre jogos vizinhos e evite `orange` (no tema ele significa erro). `route` é tipado pelas rotas existentes: a rota precisa existir (passo 2) ou o `npm run check` falha. Na página, pegue os metadados com `getGame('mimica')`.

4. **Verifique**: `npm run check && npm run build` e confirme que existe `build/mimica/index.html`.

## Design

Neo-brutalismo claro e colorido: blocos de cor chapada, bordas pretas grossas e sombra sólida deslocada. Tudo vem dos tokens de `src/app.css`.

### Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--bg` | `#F4F4F0` | fundo da página |
| `--ink` | `#111111` | texto, bordas e sombras |
| `--ink-soft` | `#4D4D4D` | texto secundário, só sobre `--bg`/`--white` (placeholder, dicas, desabilitado) |
| `--white` | `#FFFFFF` | cards e botões neutros, inputs |
| `--pink` / `--yellow` / `--blue` / `--teal` / `--orange` | `#FF90E8` / `#FFC900` / `#90A8ED` / `#23A094` / `#FF7051` | cores de destaque |
| `--border` / `--border-thin` | `3px` / `2px solid var(--ink)` | contorno de tudo / chips e detalhes pequenos |
| `--radius-sm` / `--radius` / `--radius-pill` | `4px` / `8px` / `999px` | badges / cards e botões / chips |
| `--shadow-sm` / `--shadow-md` / `--shadow` / `--shadow-lg` | `2px` / `3px` / `4px` / `6px` deslocados, `0` de desfoque | botões / hover de botão / cards / destaque |
| `--text-sm` … `--text-2xl`, `--text-display` | | `--text-display` é o título gigante (hero, nome do jogador) |
| `--content-width` / `--page-width` | `32rem` / `56rem` | coluna das telas de jogo / largura da home |

Significado fixo das cores: `--teal` = acerto, `--orange` = erro/aviso, `--yellow` = destaque/primeiro lugar, `--pink` = ação principal.

### Regras

- Todo bloco, botão, input e chip tem borda preta (`--border` ou `--border-thin`)
- Sombra só sólida e deslocada (`--shadow*`). Nada de gradiente, `blur`, `backdrop-filter` ou sombra com desfoque
- Texto sempre `--ink` sobre qualquer cor. Nunca texto branco, nunca texto colorido sobre fundo claro (use um Chip/Card colorido com texto escuro)
- Títulos em peso 700, corpo em 400/500. Nada de outros pesos (só esses são carregados)
- Foco visível em tudo que é interativo: o global é `outline: 3px solid var(--ink)` com offset; inputs usam `--blue`
- Estado desabilitado: fundo `--bg`, sem sombra, texto `--ink-soft` (não use `opacity`, que derruba o contraste)
- Movimento: transições do Svelte de 150–250ms via `#lib/utils/motion.ts`. Translações em hover/active e animações (ex.: shake) ficam dentro de `@media (prefers-reduced-motion: no-preference)`; efeitos de hover dentro de `@media (hover: hover)`

### Componentes

**Button** (`#lib/components/Button.svelte`)

```svelte
<Button onclick={start}>Bora</Button>                         <!-- pink: ação principal -->
<Button variant="white" onclick={back}>Trocar jogadores</Button> <!-- secundária -->
<Button href={resolve('quiz/')} variant="white" block>Jogar</Button> <!-- com href vira <a> -->
<Button square variant="white" aria-label="Voltar">←</Button>   <!-- só ícone -->
```

- `variant`: `pink` (padrão, uma ação principal por tela), `yellow`, `blue`, `teal`, `white` (secundária, ou qualquer botão sobre um Card colorido)
- `block` ocupa a largura toda. Altura mínima é `--tap-size`
- Já tem hover (sobe 1px, sombra maior) e active (afunda 2px, sem sombra). Não recrie isso; para algo com cara de botão que não seja o Button (ex.: alternativas do Quiz), copie o mesmo padrão
- Sobre um Card colorido, use `variant="white"`

**Card** (`#lib/components/Card.svelte`)

```svelte
<Card color="yellow" padding="xl" as="section">…</Card>
<Card as="li" color={entry.rank === 1 ? 'yellow' : 'white'} padding="md">…</Card>
```

- `color`: `white` (padrão) ou uma cor de destaque. `padding`: `md` (linhas de lista), `lg` (padrão), `xl` (hero e telas cheias). `as`: tag HTML
- O card é uma coluna flex com `gap`. Para outro layout, envolva o conteúdo num elemento seu dentro do card (estilos com escopo do pai não alcançam o elemento raiz do Card)
- Cor cheia para telas de impacto (passar o celular, resultado de resposta); branco para conteúdo neutro (pergunta, linhas do placar)

**Chip** (`#lib/components/Chip.svelte`): etiqueta não interativa com `--border-thin`, ex.: `<Chip>2–8 pessoas</Chip>`, `<Chip color="blue">{categoria}</Chip>`.

### Copy

Português informal, curto, com humor de grupo de amigos. Sem gíria gamer forçada e sem tom infantil. Ex.: "Bora", "Quem vai?", "Passa o celular pro(a) <nome>", "Jogar de novo", "Errou! Acontece.".
