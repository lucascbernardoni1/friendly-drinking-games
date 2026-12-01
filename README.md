# rodada.

Mini games pra jogar com a galera passando o celular. Site estático feito com SvelteKit + Svelte 5 + TypeScript, com visual neo-brutalista (veja a seção Design do [CLAUDE.md](./CLAUDE.md#design)).

## Rodar localmente

Requer Node 22.17 ou mais novo (a versão usada está em `.nvmrc`).

```sh
nvm use        # opcional, usa a versão do .nvmrc
npm install
npm run dev    # abre em http://localhost:5173
```

Outros comandos:

```sh
npm run check    # checagem de tipos
npm run build    # gera o site estático em build/
npm run preview  # serve o build/ localmente
```

## Deploy

O deploy é automático no GitHub Pages. A cada push na `main`, o workflow `.github/workflows/deploy.yml` roda `npm ci`, `npm run check` e `npm run build`, e publica a pasta `build/` com as actions oficiais do Pages.

O site é um project site do GitHub Pages, servido em `https://lucascbernardoni1.github.io/friendly-drinking-games/`. O base path (`/friendly-drinking-games`) vem do próprio Pages no CI e é passado ao build pela variável `BASE_PATH`; localmente ela fica vazia e o site roda na raiz. Cada rota é pré-renderizada como `<rota>/index.html` e caminhos desconhecidos caem no `404.html`.

Para testar localmente com o base path: `BASE_PATH=/friendly-drinking-games npm run build && BASE_PATH=/friendly-drinking-games npm run preview`.

Configuração única no GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Adicionar um jogo

Veja o passo a passo em [CLAUDE.md](./CLAUDE.md#como-adicionar-um-jogo-novo).
