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
- **Servidor de salas** (jogos em que cada um usa o próprio celular): Cloudflare Workers + Durable Objects com
  **PartyServer** (`server/`, Worker `rodada-salas`), cliente **partysocket** no site. Endereço do servidor na
  variável pública `SALA_HOST` (`src/env.ts`, lida com `$app/env/public`); vazia, o site usa
  `<hostname da página>:8787`, o `wrangler dev` local. O CI publica o servidor antes do site

Comandos:

```sh
npm run dev      # servidor local
npm run check    # svelte-check (tipos + diagnósticos Svelte)
npm run build    # gera build/
npm run preview  # serve build/ localmente

npm run sala:test     # testes da sala e dos módulos do Chutômetro, do Impostor, do Paleta, do Sintonia, do Caô, do Meia palavra, do Quem da roda?, do Vai na onda, do Relâmpago, do Tarja preta, do Se passou e do Diferentão (node --test)
npm run server:dev    # servidor de salas local (wrangler dev, porta 8787, aceita a rede de casa)
npm run server:check  # tipos do servidor (tsc com server/tsconfig.json)
npm run server:types  # regenera server/worker-configuration.d.ts depois de mudar wrangler.jsonc
npm run server:deploy # publica o Worker (normalmente é o CI que faz)
npm run server:smoke  # 2 "celulares" jogam uma rodada; padrão ws://localhost:8787, ou passe wss://…
```

Testar com celulares na rede de casa: copie `server/.dev.vars.example` para `server/.dev.vars` (libera
qualquer origem), rode `npm run server:dev` e `npm run dev -- --host`, e abra no celular o endereço de rede
que o Vite mostra (o site procura o servidor no mesmo IP, porta 8787).

Rode `npm run check` e `npm run build` antes de dar uma tarefa por concluída.

Testes de funções puras rodam direto no Node 24 (`node --test`, sem dependência): `npm run paleta:test`
(`tests/paleta/`), `npm run previews:test` (`tests/previews/`, roteiros das prévias da home) e
`npm run escudos:test` (`scripts/escudos/`). Ficam fora de `src/` porque o
`svelte-check` não tem os tipos do Node. Figuras do Paleta, mesmo código para as quatro coleções:
`npm run <coleção>:baixar` e `<coleção>:processar`, com `escudos`, `marcas`, `bandeiras` ou `pokemon` (fonte em
`scripts/<coleção>/fontes.json`). Cada fonte tem `file` (título no Wikimedia Commons, que informa licença e autoria)
ou `url` (SVG fora do Commons, com licença e autoria em `credit`, na coleção em `scripts/escudos/colecoes.ts`): os
Pokémon vêm da arte do Dream World no repositório PokeAPI/sprites, com o endereço preso num commit. Em `fontes.json`,
`tones` são os hex do SVG que viram a região vazada (nos Pokémon, o tom do corpo e o da sombra) e `target` é o
gabarito, quando a cor do arquivo não é a oficial (nos Pokémon, a arte oficial quando a do Dream World erra a matiz).
Nas bandeiras, `variants` entra no lugar de `tones`: cada cor vira uma figura (`brasil-verde`) do mesmo `group`, e a
partida sorteia o país e depois a cor.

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
- Transições de tela: dentro de um `.stage`, `{#key telaAtual}<div in:screenIn out:screenOut>…</div>{/key}` (helpers em `#lib/utils/motion.ts`, que já respeitam `prefers-reduced-motion`). Se a tela seguinte tem um botão no mesmo lugar do que foi tocado, adicione `{@attach settleTaps}` nesse `div`: a tela nova ignora toques por 400ms e o segundo toque de um toque duplo não a atravessa

## Estrutura

```
src/
  app.css                     # tokens CSS + estilos globais (.stage, .visually-hidden, página parada com <dialog> aberto)
  app.html
  env.ts                      # variáveis de ambiente (SALA_HOST)
  lib/
    site.ts                   # nome do site e helper de <title>
    types.ts                  # tipos compartilhados (ScoreEntry, RankedEntry, AccentColor, SurfaceColor, ButtonVariant, PreviewProps)
    components/
      Button.svelte           # botão ou link com cara de botão (pink | yellow | blue | teal | white)
      Card.svelte             # bloco com borda, sombra e cor de fundo
      CategoryCard.svelte     # card de pergunta: fundo do tema da categoria, etiqueta e texto numa caixa lisa
      Chip.svelte             # etiqueta pequena ("2–8 pessoas", "Rodada 1/5")
      ConfirmDialog.svelte    # desenha as perguntas do askConfirm() (montado uma vez, no +layout.svelte)
      GameHeader.svelte       # cabeçalho do jogo: voltar + nome na cor do jogo
      PlayerSetup.svelte      # cadastro de jogadores (min/max)
      PassDevice.svelte       # tela "passe o celular para <nome>"
      FinalScoreboard.svelte  # ranking final + jogar de novo
      ColorSlider.svelte      # barra deslizante acessível (cores e rodadas do Paleta)
      TimerBar.svelte         # barra de tempo com os segundos (Paleta, Meia palavra, Vai na onda, Diferentão e Relâmpago)
      OptionPicker.svelte     # escolha em botões (rodadas, voltas, tempo do Meia palavra, Vai na onda, Diferentão e Tarja preta)
      CheckField.svelte       # liga e desliga com cara de card (Paleta e Impostor)
      Lives.svelte            # vidas em copinhos (assets/shot.webp), apagados quando perdidas; ou copinho + número no placar
    utils/
      random.ts               # shuffle, randomInt, tipo Rng
      seeded.ts               # gerador com semente (sorteios que se repetem, nos testes)
      ranking.ts              # ranking com empates (1, 1, 3)
      confirm.svelte.ts       # askConfirm(): pergunta de sim ou não com dialog do site
      motion.ts               # transições de tela/listas + settleTaps (toque duplo)
      scene.ts                # roteiro de cena em loop das prévias (defineScript, stateAt)
      previewClock.svelte.ts  # relógio das prévias (rAF, pausa com a aba escondida, parado com movimento reduzido)
      storage.ts              # localStorage/sessionStorage tolerante (modo privado, cota)
      format.ts               # números, datas e segundos em pt-BR
      text.ts                 # normalizeText() (sem acento, maiúscula nem pontuação) e editDistance(), para comparar respostas
      wakeLock.ts             # keepScreenOn(): tela acesa (Paleta e salas)
    categorias/
      temas.ts                # lista de temas de categoria e validação (puro, o servidor também usa)
      fundos.ts               # cor e desenhos SVG de cada tema, espalhados por sorteio com semente (só do site)
    novidades/
      types.ts                # tipos de novidade (jogo | novidade | conteudo | correcao) com etiqueta e cor
      data.json               # novidades por dia, da mais nova para a mais antiga; `game` é opcional
      logic.ts                # validação em build do data.json e data da última novidade (link da home)
    home/
      GameCard.svelte         # card de jogo da home: Vitrine (≥ 40rem) e Sanfona (celular) na mesma marcação
    sala/                     # sala genérica do servidor (todo jogo de sala usa)
      code.ts                 # código de 4 letras
      protocol.ts             # mensagens cliente ↔ servidor, erros, PROTOCOL_VERSION
      module.ts               # contrato GameModule que cada jogo de sala implementa
      room.ts                 # regras puras da sala (entrar, começar, sair, tirar, anfitrião…)
      clock.ts                # diferença entre o relógio do servidor e o do celular (SalaClient.serverNow())
      identity.ts             # id do celular e nome salvos no localStorage
      client.svelte.ts        # SalaClient: conexão da página com a sala (runes)
      session.svelte.ts       # SalaSession: conexão, criar/entrar, nome, erros, avisos, link, tela acesa (só do site)
      ui/                     # telas comuns de sala: SalaEntrada, SalaEspera, SalaMembros, SalaAviso,
                              #   SalaAnfitriaoFora, SalaAguardando, SalaTrocarJogo, SalaHeader (só do site)
    games/
      index.ts                # REGISTRO CENTRAL de jogos (a home lê daqui)
      previews.ts             # prévia de cada jogo na home (só a home importa; jogo sem prévia quebra o check)
      <id>/preview.ts         # roteiro e conteúdo fixo da prévia do jogo (puro, testado em tests/previews/)
      <id>/Preview.svelte     # cena da prévia na home (decorativa, aria-hidden)
      <id>/icon.webp          # ícone do jogo (128×128, fundo transparente)
      quiz/
        types.ts              # interfaces de data.json e do estado
        data.json             # perguntas
        logic.ts              # funções puras + validação do data.json
        game.svelte.ts        # classe QuizGame com o estado da partida (runes)
      paleta/                 # modos Clássico (só sorteia cores), Brasileirão Série A (escudos), Marcas (logos),
                              #   Bandeiras (uma cor sorteada por país) e Pokémon; joga em sala (cada um no seu
                              #   celular) ou sozinho
        types.ts              # cores, modos, estado/ações/visão da sala
        color.ts              # HSV/RGB/Lab, ΔE2000 e nota (0–1000)
        modes.ts              # modos (sorteio, tempos, limite de rodadas): createModes(figuras), sem JSON
        catalog.ts            # MODES com as figuras dos JSONs (site, testes e server/modules.ts)
        timeline.ts           # fases do jogo sozinho e calendário da sala (fase pela hora do servidor, avisos do celular)
        module.ts             # createPaletaModule(figuras): GameModule do modo sala
        text.ts               # textos curtos da sala ("Faltam Beto e Lia", escolhas do anfitrião)
        game.svelte.ts        # classe PaletaGame do modo sozinho (runes)
        PaletaSala.svelte     # modo sala
        PaletaSolo.svelte     # modo sozinho
        ModePicker, PickerField, SettingsSummary, Countdown, MemorizeScreen, PaintScreen,
        ResultPair, PositionCard, RoundRow, RoundDialog, Mural (.svelte)  # peças de tela (PositionCard,
                              #   Mural e SettingsSummary só na sala)
        swatches.ts           # SwatchProps, desenho de cada modo (SWATCHES) e pré-carga das figuras (só do site)
        ClassicSwatch.svelte  # desenho da cor do modo clássico
        FiguraSwatch.svelte   # escudo, logo ou bandeira inline com a região vazada pintada pela cor
        demo.ts               # prévia do modo na escolha: exemplo sorteado e vaivém da matiz
        ModeDemo.svelte       # prévia animada no card do modo escolhido (parada com movimento reduzido)
        figuras.ts            # carrega os SVGs das coleções sob demanda e valida os JSONs
        validarFiguras.ts     # tipos e validação das figuras (também usado pelos scripts)
        svgIds.ts             # sufixo por instância nos ids do SVG inline
        viewBox.ts            # proporção do SVG (contorno das bandeiras)
        escudos/              # gerado por escudos:processar (não editar à mão): SVGs + escudos.json
        marcas/               # gerado por marcas:processar (não editar à mão): SVGs + marcas.json
        bandeiras/            # gerado por bandeiras:processar (não editar à mão): SVGs + bandeiras.json
        pokemon/              # gerado por pokemon:processar (não editar à mão): SVGs + pokemon.json
      chutometro/             # jogo de sala; perguntas do Se passou
        types.ts              # estado, ações e visão
        rules.ts              # quem perde, leitura do chute, régua, placar
        module.ts             # createChutometroModule(data): GameModule usado pelo servidor
        regua.ts              # posições dos marcadores e rótulos da régua
        Regua.svelte          # régua da revelação
      impostor/               # dois modos: um celular só (passando) e sala (cada um no seu, votação no app)
        types.ts              # pares, estado do modo local e estado/ações/visão do modo sala
                              #   impostorKnows (opção da rodada): o impostor é avisado e joga sem palavra (fake null)
        deal.ts               # sorteio puro: par, quem é o impostor, quem começa, par escrito, baralho
        game.svelte.ts        # classe ImpostorGame do modo local (runes)
        module.ts             # createImpostorModule(data): GameModule do modo sala (cada rodada = uma partida)
        votes.ts              # resumo dos votos da revelação
        ImpostorLocal.svelte  # modo de passar o celular
        ImpostorSala.svelte   # modo sala
        WordPair.svelte, PickList.svelte, CustomPairForm.svelte  # peças dos dois modos
      se-passou/              # dois modos: um celular só e sala (chutes falados; qualquer vivo toca em "Se passou!" e
                              #   o anfitrião escolhe quem perde a vida, ou ninguém)
        types.ts              # perguntas, estado do modo local e estado/ações/visão do modo sala
        data.json             # perguntas por categoria (o Chutômetro usa as mesmas)
        draw.ts               # sorteio em rodízio de categorias, com histórico
        rules.ts              # vidas, resposta formatada e placar da sala (sem JSON)
        logic.ts              # validação em build do data.json
        storage.ts            # histórico (localStorage) e partida local (sessionStorage)
        game.svelte.ts        # classe SePassouGame do modo local (runes)
        module.ts             # createSePassouModule(data): GameModule do modo sala
        SePassouLocal.svelte  # modo de um celular só
        SePassouSala.svelte   # modo sala
      sintonia/               # jogo de sala: guia vê alvo num espectro e escreve a dica, resto chuta na barra
        types.ts              # categorias, espectros, estado, ações e visão
        data.json             # espectros por categoria
        rules.ts              # faixas 4/3/2, média da guia, sorteio sem repetição, layout dos pinos
        logic.ts              # validação em build do data.json
        module.ts             # createSintoniaModule(data): GameModule usado pelo servidor
        EspectroBar.svelte    # barra de espectro (guia com faixas, slider interativo e revelação com pinos)
      cao/                    # jogo de sala: inventar mentira pra completar fato/verbete e votar na verdade
        types.ts              # categorias, prompts, estado, ações e visão
        data.json             # fatos bizarros, curiosidades e verbetes por categoria
        rules.ts              # normalização, checagem da verdade, agrupamento de caôs, pontuação e validação
        logic.ts              # validação em build do data.json
        module.ts             # createCaoModule(data): GameModule usado pelo servidor
      meia-palavra/           # jogo de sala com tempo: a frase começa, cada um escreve o resto; pontos por rodada
        types.ts              # categorias, frases, estado, ações e visão
        data.json             # frases por categoria; accept = outras respostas que valem, source = origem mostrada no fim
        match.ts              # correção: perdoa acento, artigo, forma falada e erro de digitação
        rules.ts              # opções da partida, pontos (2 + 1 do primeiro) e validação
        logic.ts              # validação em build do data.json
        timeline.ts           # prazo pela hora do servidor e o que o celular manda sozinho (WritingRoundView: o Vai na
                              #   onda usa o mesmo relógio)
        module.ts             # createMeiaPalavraModule(data): GameModule usado pelo servidor
        RoundList.svelte      # respostas e pontos da revelação, com Aceitar/Recusar do anfitrião
      quem-da-roda/           # jogo de sala: apontar alguém da mesa em segredo; fora da maioria perde vida
        types.ts              # níveis (leve/picante), estado, ações e visão
        data.json             # perguntas separadas em De boa e Picante
        rules.ts              # apuração da maioria com júri dos eliminados, sorteio por clima e placar
        logic.ts              # validação em build do data.json
        module.ts             # createQuemDaRodaModule(data): GameModule usado pelo servidor
      vai-na-onda/            # jogo de sala: cada um escreve o que acha que a maioria vai escrever; 1 ponto por igual
        types.ts              # categorias, perguntas, estado, ações e visão
        data.json             # categorias-pergunta ("Uma fruta vermelha") em 8 temas
        group.ts              # quais respostas contam como a mesma (artigo, plural, erro de digitação)
        rules.ts              # opções da partida, pontos por grupo e validação
        logic.ts              # validação em build do data.json
        module.ts             # createVaiNaOndaModule(data): GameModule usado pelo servidor (relógio do Meia palavra)
        GroupList.svelte      # grupos da revelação, com Juntar/Separar da anfitriã
      diferentao/             # jogo de sala, oposto do Vai na onda: só pontua (1) a resposta que ninguém repetiu; usa o
                              #   agrupamento, as opções e a validação dele e o relógio do Meia palavra
        types.ts              # estado, ações e visão (as perguntas têm o formato das do Vai na onda)
        data.json             # temas com muitas respostas possíveis, em 8 categorias
        rules.ts              # pontos da rodada e separação de grupos
        logic.ts              # validação em build do data.json
        module.ts             # createDiferentaoModule(data): GameModule usado pelo servidor
        AnswerList.svelte     # respostas da revelação, com Invalidar/Aceitar/Juntar/Separar do anfitrião
      relampago/              # jogo de sala com tempo: provas de reflexo de poucos segundos; o pior perde um copinho
        types.ts              # provas, estado, ações e visão
        rules.ts              # tempos, faixas válidas, quem perde, rodízio das provas, placar e textos dos resultados
        timeline.ts           # bordas da prova pela hora do servidor, fase na tela e o aviso para fechar
        module.ts             # createRelampagoModule(): GameModule usado pelo servidor (sem data.json)
        taps.ts               # entrada das provas (clique, toque, espaço ou Enter) e relógio local
        SinalVerde, CronometroCego, Metralhadora (.svelte)  # as provas: medem no aparelho e mandam o número uma vez
        ProvaResultado.svelte # resultado da prova: quem perdeu copinho e a lista do melhor pro pior
      tarja-preta/            # jogo de sala com tempo: leilão reverso de censura + 2ª chance em cascata pro Detetive
        types.ts              # categorias, itens, estado, ações e visão
        data.json             # pistas por categoria; accept = outras respostas que valem
        match.ts              # correção tolerante e sanitização de palpites
        rules.ts              # tokenização, leilão reverso, cascata, pontuação e validação do data.json
        timeline.ts           # prazo da censura pela hora do servidor e envio automático
        logic.ts              # validação em build do data.json
        module.ts             # createTarjaPretaModule(data): GameModule usado pelo servidor
        DossierCard.svelte, AttemptList.svelte, SubmissionGallery.svelte  # peças de tela
  routes/
    +layout.ts                # prerender + trailingSlash
    +layout.svelte            # importa app.css, contêiner da página
    +page.svelte              # home: cabeçalho + cards com prévia (Vitrine no computador, Sanfona no celular)
    +error.svelte             # 404 / erro
    novidades/+page.svelte    # novidades do site (patch notes), por dia
    quiz/+page.svelte         # página do Quiz
    paleta/+page.svelte       # página do Paleta: monta PaletaSala ou PaletaSolo
    se-passou/+page.svelte    # página do Se passou: monta SePassouSala ou SePassouLocal
    chutometro/+page.svelte   # página do Chutômetro (sala no servidor)
    impostor/+page.svelte     # página do Impostor: monta ImpostorSala ou ImpostorLocal
    sintonia/+page.svelte     # página do Sintonia (sala no servidor)
    cao/+page.svelte          # página do Caô (sala no servidor)
    meia-palavra/+page.svelte # página do Meia palavra (sala no servidor)
    quem-da-roda/+page.svelte # página do Quem da roda? (sala no servidor)
    vai-na-onda/+page.svelte  # página do Vai na onda (sala no servidor)
    diferentao/+page.svelte   # página do Diferentão (sala no servidor)
    relampago/+page.svelte    # página do Relâmpago (sala no servidor)
    tarja-preta/+page.svelte  # página do Tarja preta (sala no servidor)
server/                       # Worker do servidor de salas
  index.ts                    # confere origem e código, entrega a conexão ao Durable Object
  sala.ts                     # Durable Object Sala: guarda o estado, chama room.ts, manda snapshots
  modules.ts                  # jogos de sala que o servidor conhece (aqui entram os data.json)
  wrangler.jsonc              # config do Worker (binding Sala, ALLOWED_ORIGINS)
  worker-configuration.d.ts   # gerado por server:types
scripts/sala/smoke.ts         # teste de ponta a ponta do servidor
static/
  .nojekyll                   # GitHub Pages não processa com Jekyll
tests/previews/               # roteiros das prévias e conteúdo conferido contra cada data.json (node --test)
tests/sala/, tests/chutometro/, tests/impostor/, tests/sintonia/, tests/cao/, tests/meia-palavra/, tests/quem-da-roda/,
tests/vai-na-onda/, tests/relampago/, tests/tarja-preta/, tests/se-passou/, tests/diferentao/  # sala e módulos de jogo (npm run sala:test, com tests/utils/
                              #   e tests/paleta/module.test.ts)
.github/workflows/deploy.yml  # servidor (Cloudflare) e depois site (Pages) a cada push na main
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
   	icon: mimicaIcon, // import mimicaIcon from './mimica/icon.webp'
   	color: 'blue',
   	minPlayers: 4,
   	maxPlayers: 12,
   	route: 'mimica/'
   }
   ```
   `icon` é o desenho do card da home: PNG com fundo transparente, cortado rente ao desenho, centralizado num
   quadrado e salvo como WebP 128×128 em `src/lib/games/mimica/icon.webp`. A folga até a borda da caixa vem do
   CSS do `GameCard`. `icon` é obrigatório: não use emoji como ícone de jogo.

   `color` é uma das cores de destaque (`pink | yellow | blue | teal | orange`) e pinta o card na home, o título no cabeçalho e a tela de passar o celular. Varie entre jogos vizinhos e evite `orange` (no tema ele significa erro). `route` é tipado pelas rotas existentes: a rota precisa existir (passo 2) ou o `npm run check` falha. Na página, pegue os metadados com `getGame('mimica')`.

4. **Prévia da home**: a home mostra uma cena curta do jogo no card.
   - `src/lib/games/mimica/preview.ts`: conteúdo fixo e curto tirado do `data.json` e o roteiro com `defineScript` (`#lib/utils/scene.ts`): `cycle` em ms, `cues` (estado a partir de cada instante) e `final`, o quadro parado, que precisa contar o jogo sozinho (ex.: a resposta errada e a certa)
   - `tests/previews/mimica.test.ts`: confere o conteúdo contra o `data.json` e os instantes do roteiro (`npm run previews:test`)
   - `src/lib/games/mimica/Preview.svelte`: recebe `PreviewProps` (`playing`), cria o relógio com `createPreviewClock(() => playing)` e mostra `stateAt(roteiro, clock.elapsed)` enquanto `clock.running`, senão o `final`. Raiz com `aria-hidden="true"`, medidas em `em` (a telinha define o tamanho), `--teal` para acerto e `--orange` para erro. Animações CSS só dentro de `prefers-reduced-motion: no-preference` (o relógio já fica parado com movimento reduzido)
   - Entrada em `src/lib/games/previews.ts`: o tipo exige uma por jogo do registro, então o `npm run check` falha sem ela

5. **Verifique**: `npm run check && npm run build && npm run previews:test` e confirme que existe `build/mimica/index.html`.

## Novidades

Mudança que o jogador percebe (jogo novo, opção nova, conteúdo, correção) ganha um item no dia em
`src/lib/novidades/data.json`, com texto para jogador, não de commit. Refactor, docs e servidor ficam de fora.

## Como adicionar um jogo de sala

Jogo em que cada um joga no próprio celular, com o estado no servidor. Modelo: o Chutômetro.

1. **Módulo** (`src/lib/games/<id>/module.ts`): implemente `GameModule` de `#lib/sala/module.ts` com funções
   puras (`start`, `act`, `leave`, `finish`, `view`, `isOver`, `carry`, os `parse*`). O servidor é a
   autoridade: `view` filtra o que cada celular pode ver (nada de resposta ou chute alheio antes da hora).
   O estado tem de ser JSON puro (sem `undefined`, `Map`, `Date`): é salvo no storage da sala. Dados (JSON)
   entram por parâmetro, como `createChutometroModule(data)`. Os ids de jogador são os ids de lugar
   (sorteados pelo servidor e públicos); o clientId é o segredo do aparelho e nunca sai do servidor.
   Ações que dependem do que estava na tela levam uma marca (no Chutômetro, `turn`) para o servidor
   recusar a que chegar atrasada.
2. **Testes** em `tests/<id>/` (`node --test`), incluídos em `sala:test`.
3. **Servidor**: adicione o id em `ROOM_GAME_IDS` (`#lib/sala/protocol.ts`) e o módulo em `MODULES`
   (`server/modules.ts`, o único lugar que importa o `data.json`).
4. **Página**: crie uma `SalaSession` (`#lib/sala/session.svelte.ts`) na inicialização do componente e chame
   `session.mount()` no `onMount`. Ela cuida da conexão, do link no hash (`<rota>/#CÓDIGO`) e da tela acesa.
   As telas de sala vêm de `#lib/sala/ui/` (`SalaEntrada` com o card de abertura, `SalaEspera`,
   `SalaHeader`, `SalaAguardando`, `SalaMembros`, `SalaAviso`, `SalaAnfitriaoFora`, `SalaTrocarJogo`); nunca as reescreva na página. A página
   troca `session.screen === 'jogo' | 'fim'` pelas telas do jogo, lidas de `session.view` (visão do módulo).
   Ações: `session.send(action)`; começar: `session.start(settings?)`; trocar de jogo na mesma sala: `SalaTrocarJogo` (já incluído na `SalaEspera`, e montado na tela `fim`).
   O cabeçalho é o `SalaHeader`: confirma a saída (do anfitrião, sempre, com a opção de trocar de jogo) e monta
   a escolha do próximo jogo (`SalaEscolherJogo`).
5. **Registro** em `src/lib/games/index.ts` e **prévia da home**, como os outros jogos (passos 3 e 4 de
   "Como adicionar um jogo novo").

Jogo com os dois modos (um celular só e sala): modelo é o Impostor. Um componente por modo
(`ImpostorLocal`, `ImpostorSala`), a página escolhe qual montar, e o núcleo puro (`deal.ts`) e as peças de
tela ficam compartilhados. Nada de código comentado para "desligar" um modo.

Jogo de sala **com tempo**: modelo é o Paleta. O servidor não tem despertador (a sala hiberna entre mensagens),
então:
- O estado guarda horários na hora do servidor (`ctx.now`), e a fase é função pura da visão e de
  `client.serverNow()` (`salaPhaseAt`), chamada a cada quadro. Nunca use `Date.now()` do celular para isso
- No prazo, o celular manda sozinho o que falta (`salaDuty`: o palpite e o aviso para fechar a rodada). O
  servidor confere a hora, com folga para as mensagens em trânsito, e é ele que fecha
- Toda ação leva a rodada, e o registro do que o celular já mandou leva a partida (`startedAt`): "Jogar de novo"
  repete os números das rodadas
- Espera sem prazo (o anfitrião passa as rodadas, `manual`): a hora em que a fase acaba fica `null` no estado
  (`nextAt`) até a ação `next`. O módulo não sabe quem está conectado: depois de `HOST_AWAY_MS` ele aceita o toque
  de qualquer jogador, e a tela só mostra o botão se o anfitrião tiver caído
- `leave` e `finish` não recebem a hora: se alguém sai e todos os que restam já jogaram, quem fecha a rodada é o
  aviso dos celulares

O que o servidor importa (`src/lib/sala/*.ts` menos `client.svelte.ts` e `session.svelte.ts`, e o `module.ts`/regras de cada
jogo) não pode importar Svelte, `$app`, `#lib/components` nem JSON: roda no Worker e no `node --test`.
Mudança incompatível no protocolo ou no formato do estado salvo sobe `PROTOCOL_VERSION`.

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
| `--lime` / `--tan` / `--cyan` / `--lilac` | `#B8F28B` / `#E3C08D` / `#7FDBEA` / `#C4A1FF` | cores extras de superfície (etiquetas de categoria, cards); não usar como cor de jogo nem de botão |
| `--night` / `--velvet` / `--field` | `#24307A` / `#8E2B45` / `#4CBF82` | só fundo de categoria (`CategoryCard`); nunca texto direto em cima |
| `--border` / `--border-thin` | `3px` / `2px solid var(--ink)` | contorno de tudo / chips e detalhes pequenos |
| `--radius-sm` / `--radius` / `--radius-pill` | `4px` / `8px` / `999px` | badges / cards e botões / chips |
| `--shadow-sm` / `--shadow-md` / `--shadow` / `--shadow-lg` | `2px` / `3px` / `4px` / `6px` deslocados, `0` de desfoque | botões / hover de botão / cards / destaque |
| `--bg-pattern` | SVG de pontos de `--ink` a 20%, 22px | fundo pontilhado do `body` (é uma imagem SVG, não gradiente) |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | mola: passa do ponto e volta (hover dos cards da home, prévias, sanfona) |
| `--text-sm` … `--text-2xl`, `--text-display` | | `--text-display` é o título gigante (hero, nome do jogador) |
| `--content-width` / `--page-width` | `32rem` / `56rem` | coluna das telas de jogo / largura da home |

Significado fixo das cores: `--teal` = acerto, `--orange` = erro/aviso, `--yellow` = destaque/primeiro lugar, `--pink` = ação principal.

Palpite, voto ou resposta enviados ficam verdes em todo jogo: um `Card color="teal"` toma o lugar do botão de confirmar ("Chute travado! Agora é esperar a galera.") e quem já mandou aparece em `--teal` na lista. A escolha antes de confirmar fica em `--yellow`.

### Home

Um `GameCard` por jogo, mesma marcação nos dois layouts, trocados por CSS em `40rem`. **Vitrine** (≥ 40rem): grade de 3 colunas, o card inteiro é o link e a prévia roda no hover ou no foco (em tela larga sem mouse, enquanto visível); parada, mostra o quadro final. **Sanfona** (< 40rem): um jogo por linha, um aberto por vez (começa no primeiro), tocar no aberto fecha e todos fechados vale; aberto mostra prévia, descrição e "Jogar".

### Regras

- Todo bloco, botão, input e chip tem borda preta (`--border` ou `--border-thin`)
- Sombra só sólida e deslocada (`--shadow*`). Nada de gradiente, `blur`, `backdrop-filter` ou sombra com desfoque. Única exceção: o gradiente dentro da faixa das barras do Paleta (`ColorSlider`): nas de cor ele é o próprio controle; a de rodadas repete o arco-íris da Matiz para combinar. As prévias do Paleta (no modo e na home) desenham a mesma faixa da Matiz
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

- `color`: `white` (padrão), uma cor de destaque ou uma cor extra (`lime | tan | cyan | lilac`). `padding`: `md` (linhas de lista), `lg` (padrão), `xl` (hero e telas cheias). `as`: tag HTML
- O card é uma coluna flex com `gap`. Para outro layout, envolva o conteúdo num elemento seu dentro do card (estilos com escopo do pai não alcançam o elemento raiz do Card)
- Cor cheia para telas de impacto (passar o celular, resultado de resposta); branco para conteúdo neutro (pergunta, linhas do placar)

**CategoryCard** (`#lib/components/CategoryCard.svelte`): toda pergunta com categoria usa este card.

```svelte
<CategoryCard theme={v.question.categoryTheme} name={v.question.categoryName}>
	{#snippet chips()}<Chip>Guia: {nome}</Chip>{/snippet}  <!-- opcional -->
	<h2>{v.question.text}</h2>
</CategoryCard>
```

- `theme` vem do campo `theme` da categoria no `data.json` (no Quiz, de `THEMES` em `logic.ts`). `color` pinta a caixa (ex.: `teal` na resposta certa); `bare` tira a caixa, para conteúdo que já tem borda
- Tema novo: id em `temas.ts` e fundo em `fundos.ts` (o tipo exige). Desenho não pode entregar resposta. Categorias do mesmo jogo não repetem tema nem cor (`tests/categorias/`)

**Chip** (`#lib/components/Chip.svelte`): etiqueta não interativa com `--border-thin`, ex.: `<Chip>2–8 pessoas</Chip>`, `<Chip color="blue">{categoria}</Chip>`.

**askConfirm** (`#lib/utils/confirm.svelte.ts`): toda confirmação passa por ele. Nunca use `alert`, `confirm` ou `prompt` do navegador.

```ts
const ok = await askConfirm({
	title: 'Pular a pergunta?',
	text: 'Os chutes dessa rodada somem.', // opcional
	accept: 'Pular', // o verbo da ação
	key: () => `${view?.turn}/${view?.phase}`
});
if (ok) act({ type: 'skip' });
```

- A página segue viva por trás do dialog. `key` diz em que situação a pergunta vale: se o valor mudar (a rodada virou), o dialog fecha e a resposta é não. Em sala, passe sempre
- Encerrar a partida já vem pronto em `session.confirmFinish()`, e sair do jogo no `GameHeader` (`confirmLeave`, `leaveTitle`, `leaveText`)

### Copy

Português informal, curto, com humor de grupo de amigos. Sem gíria gamer forçada e sem tom infantil. Ex.: "Bora", "Quem vai?", "Passe o celular pro(a) <nome>", "Jogar de novo", "Errou! Acontece.".

Imperativo na forma de "você" (subjuntivo), não na de "tu": "Decore", "Pinte", "Escolha", "Toque", "Prepare-se"; nunca "Decora", "Pinta", "Escolhe", "Toca", "Se prepara". Para o grupo, plural: "Contem 3, 2, 1 e toquem juntos". O tom continua informal no resto da frase ("pro", "tá").
