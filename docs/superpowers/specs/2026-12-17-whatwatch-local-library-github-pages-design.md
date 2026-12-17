# Design — WhatWatch sem Supabase: biblioteca local + GitHub Pages

Data: 2026-12-17
Autor: Victor Hugo Pereira (com OpenCode)

## Intenção e por quê

O WhatWatch é um site de descoberta de filmes/séries gratuito. Hoje ele está
publicado no Vercel, mas login e biblioteca pessoal dependem do Supabase, que
**pausou o projeto gratuito** por inatividade (o domínio
`fmqwemklggzjkmtrhqek.supabase.co` não resolve mais — NXDOMAIN; o Supabase
pausa projetos grátis após 7 dias sem uso e permite restaurar por até ~90
dias). Resultado: o catálogo (TMDB) funciona, mas "Entrar" e "Minha
Biblioteca" estão quebrados.

O objetivo é **tirar essa dependência**: nenhum serviço que possa pausar ou
expirar. A biblioteca pessoal passa a viver no próprio navegador da pessoa
(localStorage), sem login, e o site vai para o GitHub Pages (gratuito,
permanente, deploy automático a cada push na `main`), no mesmo esquema já
usado no projeto analisador-mega-sena.

## Estado atual relevante

- Stack: React 19 + Vite 6 + Tailwind 4 + React Router 7 (`BrowserRouter`,
  rotas `/`, `/busca`, `/minha-biblioteca`). Sem backend, sem testes, sem
  licença.
- Catálogo: `src/lib/tmdb.js` usa `VITE_TMDB_API_KEY` (token v4, Bearer). A
  chave está válida (TMDB responde 200).
- Login/biblioteca: `src/lib/supabase.js`, `src/context/AuthContext.jsx`,
  `src/components/AuthModal.jsx`, `src/hooks/useLibrary.js` (CRUD nas tabelas
  `favorites`, `ratings`, `watch_history`, `watchlist` com RLS). SQL em
  `supabase/schema.sql` e `supabase/schema_watchlist.sql`.
- `AuthModal` é aberto pelo `Header` e pelo `DetailModal`; `MyList` bloqueia
  a biblioteca quando `!isAuthenticated`; `DetailModal` bloqueia
  favoritar/avaliar/quero-assistir/assistido quando `!isAuthenticated`.
- Histórico: registra abertura do modal, máximo 30 itens, limpo em
  login/logout no código atual.
- Chaves públicas do build atual (URL e publishable key do Supabase, token
  TMDB v4) estão embutidas no bundle do site no Vercel.

## Objetivos

- Remover 100% da dependência do Supabase: código, dependência npm, SQL,
  variáveis de ambiente e menções no README.
- Biblioteca pessoal funcionando sem login e sem servidor:
  - favoritos;
  - "quero assistir" / "assistido" (status único por título, clicar de novo
    desmarca);
  - avaliação 1–5 estrelas (avaliar marca automaticamente como assistido);
  - histórico das últimas 30 visualizações, com botão de limpar.
- Manter intactas as funcionalidades de catálogo: home com carrosséis, busca
  dinâmica, filtros, modal de detalhes, trailer, elenco, streaming BR,
  semelhantes.
- Publicar em **https://victorh-pereira.github.io/whatwatch/** com deploy
  automático (testes + build + deploy) via GitHub Actions.
- Licença MIT para o código + README atualizado.

## Não-objetivos

- Login, contas ou sincronização da biblioteca entre aparelhos.
- Migrar os dados antigos do Supabase pausado (só seriam acessíveis
  restaurando o projeto no painel do Supabase; o usuário foi avisado).
- Exportar/importar backup da biblioteca nesta rodada (possível pedido
  futuro).
- Redesenhar a interface.
- Aposentar tecnicamente o deploy antigo do Vercel (sem acesso ao painel).

## Restrições

- Site 100% estático e gratuito para sempre; única dependência externa é a
  API pública do TMDB (grátis; chave de front-end, já pública).
- GitHub Pages de projeto serve em subcaminho `/whatwatch/` → build usa
  `base: '/whatwatch/'` e React Router com `basename` derivado do base
  (`/whatwatch`). O caminho é configurável por `VITE_BASE_PATH` para o
  deploy legado do Vercel continuar funcionando na raiz `/`.
- GitHub Pages não tem fallback SPA → o build deve gerar `dist/404.html`
  copiando `dist/index.html` para links diretos como `/whatwatch/busca`.
- Chave do TMDB no CI via secret do GitHub (`VITE_TMDB_API_KEY`); local via
  `.env` (gitignored). Nada de chave hardcoded no fonte.
- Sem acesso ao painel Supabase/Vercel; tudo via GitHub (`gh` autenticado,
  escopo `workflow` presente).
- Identidade git local no clone: `Victor Hugo Pereira
  <victorh-pereira@users.noreply.github.com>`.

## Abordagens consideradas

1. **GitHub Pages + biblioteca no navegador (localStorage), sem login** —
   **escolhida pelo usuário** ("vamos tirar essa dependência"; era a opção
   recomendada). Grátis para sempre, zero contas em serviços que pausam.
   Trade-off: dados ficam só no navegador/aparelho onde foram salvos; não
   sincronizam entre celular e computador.
2. GitHub Pages + um Supabase novo (login/sincronização) — mantém login,
   mas o plano grátis pausa de novo após 7 dias sem uso (mesmo problema).
3. GitHub Pages + outro backend gratuito com login (Firebase/Cloudflare) —
   mais trabalhoso, exige outra conta externa e tem regras próprias de plano
   grátis; nenhuma vantagem sobre a 1 para o objetivo.

## Como vai funcionar

### 1. Módulo de biblioteca local — `src/lib/localLibrary.js`

- Chave única no localStorage: `whatwatch:library:v1`.
- Formato salvo:
  ```js
  {
    favorites: [/* { media_id, media_type, title, poster_path, backdrop_path, vote_average, release_date, created_at } */],
    watchlist: [/* { media_id, media_type, status: 'want'|'watched', title, poster_path, backdrop_path, vote_average, release_date, created_at, updated_at } */],
    ratings:   [/* { media_id, media_type, title, poster_path, stars, created_at, updated_at } */],
    history:   [/* { media_id, media_type, title, poster_path, backdrop_path, vote_average, release_date, viewed_at } */],
  }
  ```
  (mesmos campos das linhas atuais, sem `user_id`).
- Funções puras que recebem o storage (injetável para teste):
  - `emptyLibrary()` → estado vazio;
  - `loadLibrary(storage)` → lê e valida; JSON corrompido/estrutura inválida
    → estado vazio; erro de acesso (modo privado) → estado vazio;
  - `saveLibrary(storage, state)` → grava JSON; falha (quota/indisponível)
    não derruba o app (estado continua em memória).
- Regras de negócio preservadas das atuais:
  - favorito: adiciona/remove por `media_id + media_type`;
  - watchlist: status único por título (`want`/`watched`); clicar de novo no
    mesmo status remove; upsert por `media_id + media_type`;
  - avaliação: upsert por `media_id + media_type` + `markAsWatched` (status
    `watched`);
  - histórico: upsert por `media_id + media_type`, mais recente primeiro,
    corta em 30 itens; `clearHistory` esvazia.
- `normalizeRow(row)` mantido (mapeia `media_id` → `id`, `name` para séries),
  pois os componentes esperam esse formato.

### 2. Hook `useLibrary` reescrito — `src/hooks/useLibrary.js`

- Mesma superfície pública usada pelos componentes, sem auth:
  `favorites, ratings, history, watchlist, isFavorite, toggleFavorite,
  getStars, setRating, recordView, clearHistory, getWatchStatus,
  setWatchStatus, markAsWatched`.
- Remove `isAuthenticated`, `loading`, `needsAuth`.
- Carrega do localStorage de forma síncrona na inicialização (sem
  skeleton/async); persiste a cada mudança.
- Escuta o evento `storage` (`window.addEventListener('storage', ...)`) para
  refletir mudanças feitas em outra aba do mesmo navegador.
- `LibraryContext` permanece igual.

### 3. Remoção do Supabase e do login

- Remover arquivos: `src/lib/supabase.js`,
  `src/context/AuthContext.jsx`, `src/components/AuthModal.jsx`, pasta
  `supabase/`. Remover dependência `@supabase/supabase-js` do
  `package.json` (lockfile atualizado com `npm install`).
- `src/App.jsx`: remover `AuthProvider`.
- `src/components/Header.jsx`: remover botão "Entrar", avatar/menu de
  usuário, `AuthModal` e estado relacionado; mantém busca e menu mobile
  (hambúrguer).
- `src/components/DetailModal.jsx`: remover `isAuthenticated`, `authOpen`,
  `AuthModal` e o texto "(faça login para avaliar)"; ações (favoritar,
  quero assistir, assistido, estrelas) funcionam direto; mantém feedback
  "Avaliado → marcado como assistido" e o feedback de favorito.
- `src/pages/MyList.jsx`: remover tela de bloqueio "Sua lista espera por
  você"/AuthModal; mostra a biblioteca sempre. Incluir aviso visível de que
  a biblioteca fica salva **somente neste navegador/aparelho** (não
  sincroniza; limpar os dados do navegador apaga a lista). Atualizar a nota
  do histórico: guarda as últimas 30 visualizações e o botão "Limpar
  histórico" apaga; remover referências a login/logout.
- `Footer.jsx`: manter crédito TMDB; adicionar uma linha curta sobre a
  biblioteca ser local (decisão do builder quanto ao texto/estilo).

### 4. GitHub Pages + build

- `vite.config.js`: `base: process.env.VITE_BASE_PATH || '/whatwatch/'`.
- `App.jsx`: `const basename = import.meta.env.BASE_URL.replace(/\/$/, '')`
  e `<BrowserRouter basename={basename}>` → `/whatwatch` no Pages, vazio
  (`''`) quando o base for `/`.
- `vercel.json`: `buildCommand` passa a ser
  `VITE_BASE_PATH=/ npm run build` (mantém o deploy legado do Vercel
  funcionando na raiz `/`; rewrites atuais permanecem).
- Passo de pós-build (script Node cross-platform) copia `dist/index.html`
  para `dist/404.html`; `npm run build` continua sendo o único comando.
- Workflow `.github/workflows/deploy.yml` (espelha o do Mega-Sena):
  - gatilhos: push na `main` e `workflow_dispatch`;
  - permissões: `contents: read`, `pages: write`, `id-token: write`;
  - job `build`: Node 22, `npm ci`, `npm test`, `npm run build` com
    `env: VITE_TMDB_API_KEY: ${{ secrets.VITE_TMDB_API_KEY }}`; actions
    atuais: `actions/checkout@v7`, `actions/setup-node@v7`,
    `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`;
  - job `deploy`: `actions/deploy-pages@v5`, environment `github-pages`.
- Configurar no repo o secret `VITE_TMDB_API_KEY` com o token v4 válido
  extraído do bundle publicado (chave pública de front-end do próprio
  usuário). Criar `.env` local (gitignored) para builds/testes locais.
- Habilitar Pages via API (`build_type=workflow`), fazer push na `main`,
  acompanhar o run até `success` e verificar:
  - `https://victorh-pereira.github.io/whatwatch/` responde 200 e carrega o
    app (sem chamadas a `*.supabase.co` no bundle final);
  - link direto `.../whatwatch/busca` serve o app via `404.html`;
  - TMDB acessível e biblioteca funcionando (localStorage) — checagem
    possível via build/inspeção estática do bundle; verificação interativa
    com o usuário no navegador.
- Atualizar o `homepageUrl` do repositório no GitHub para a URL do Pages.

### 5. Testes e documentação

- Adicionar Vitest (devDependency) + script `npm test`. Testes em ambiente
  node com storage falso em memória para `localLibrary`:
  - estado vazio; round-trip salvar/carregar; JSON corrompido → vazio;
    estrutura inválida → vazio; storage que lança erro → não quebra;
  - regras de negócio (favoritos, watchlist idempotente/upsert, avaliação
    marca assistido, histórico limitado a 30 e ordenado, clearHistory).
  - (Se necessário, extrair as regras para funções puras no módulo para
    testar sem React.)
- `LICENSE`: MIT © 2026 Victor Hugo Pereira.
- `.env.example`: reescrever em UTF-8 apenas com `VITE_TMDB_API_KEY`.
- `README.md`: remover instruções de Supabase e Vercel como oficiais;
  explicar biblioteca local (privacidade, limitações), como rodar local
  (`.env` só com TMDB, `http://localhost:5173/whatwatch/`), deploy no GitHub
  Pages com o secret, site oficial, estrutura atualizada, licença MIT e
  créditos TMDB (dados do TMDB seguem os termos deles).
- Configurar identidade git local do clone e commitar seguindo o padrão de
  mensagens do repo.

## Decisões minhas (builder calls)

- Manter o deploy legado do Vercel funcionando na raiz `/` via
  `VITE_BASE_PATH=/` no `vercel.json` (o build do Pages não define a
  variável e usa `/whatwatch/`). README não anuncia mais o Vercel como site
  oficial.
- Sem export/import de biblioteca nesta rodada.
- Sincronização entre abas via evento `storage`.
- Aviso de dados locais em `MyList` e linha curta no rodapé.
- Testes com Vitest em ambiente node e storage falso em memória.
- Nenhuma chave no código-fonte: TMDB só via `.env` local e secret do
  GitHub Actions.

## O que fica para o builder

- Estrutura interna exata do módulo de storage e das funções puras de
  negócio (para permitir testes sem React).
- Estilos Tailwind dos avisos (seguir tokens `ww-*` existentes).
- Nome/local do script de cópia do `404.html` e integração no script
  `build`.
- Redação final do README e textos dos avisos.

## Aprovação

Nenhuma alteração no código do app será feita antes da aprovação deste
documento pelo usuário.
