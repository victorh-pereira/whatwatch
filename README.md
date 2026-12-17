# 🎬 WhatWatch

Plataforma web de descoberta de filmes e séries com experiência inspirada na
Netflix: tema escuro, banners em alta qualidade, carrosséis por categoria,
trailers integrados, elenco, plataformas de streaming (Brasil) e uma biblioteca
pessoal com favoritos, listas "quero assistir/assistido", avaliações e histórico.

**🌐 Site oficial:** https://victorh-pereira.github.io/whatwatch/

---

## ✨ Funcionalidades

- **Home dinâmica** — banner com destaques (setas manuais) e carrosséis:
  vistos recentemente, em alta na semana, novos filmes, novas séries, em breve
  nos cinemas, populares, melhores avaliados e gêneros variados.
- **Modal de detalhes** — trailer integrado (PT-BR quando disponível),
  sinopse, ano, classificação indicativa, duração/temporadas, nota, elenco
  principal, plataformas de streaming no Brasil e títulos semelhantes.
- **Busca dinâmica** — sugestões em tempo real enquanto você digita.
- **Exploração com filtros combináveis** — tipo (tudo/filmes/séries), gênero,
  ano e ordenação:
  - **Ano**: lista suspensa de 1950 até o ano atual.
  - **Ordenação**: mais populares, melhor avaliados, mais recentes e maior
    bilheteria (a ordenação por nota exige um mínimo de votos, evitando títulos
    obscuros com poucas avaliações).
  - Botão **Limpar filtros** quando há filtros ativos.
- **Minha Biblioteca (sem login)** — favoritos, "quero assistir",
  "assistidos", avaliações com estrelas (1 a 5) e histórico das últimas 30
  visualizações, salvos no próprio navegador (`localStorage`).
  - Dar uma nota marca o título automaticamente como **assistido**.
  - Marcar como assistido remove o título de "quero assistir".
  - O histórico guarda as últimas 30 visualizações, com botão
    **Limpar histórico**.
  - **Limitações**: a biblioteca fica salva somente no navegador e aparelho
    onde foi criada. Ela **não sincroniza** entre dispositivos e é apagada se
    você limpar os dados do navegador.

---

## 🗺️ Páginas e rotas

As rotas abaixo são relativas ao caminho do site (`/whatwatch/` no GitHub
Pages).

| Rota                | Página           | Descrição                                        |
| ------------------- | ---------------- | ------------------------------------------------ |
| `/`                 | Home             | Banner de destaque e carrosséis por categoria    |
| `/busca`            | Explorar / Busca | Busca com sugestões e filtros combináveis        |
| `/minha-biblioteca` | Minha Biblioteca | Favoritos, listas, avaliações e histórico        |

> O modal de detalhes abre como **overlay** sobre qualquer página, sem trocar
> de rota.

---

## 🧱 Stack

| Camada       | Tecnologia                                        |
| ------------ | ------------------------------------------------- |
| Interface    | React 19 + Vite 6                                 |
| Estilo       | Tailwind CSS 4                                    |
| Rotas        | React Router 7                                    |
| Dados        | [TMDB API](https://www.themoviedb.org/)           |
| Biblioteca   | `localStorage` do navegador (sem backend/login)   |
| Testes       | Vitest                                            |
| Deploy       | GitHub Pages (deploy automático via GitHub Actions) |

---

## 🚀 Rodando localmente

### 1. Pré-requisitos

- [Node.js](https://nodejs.org/) 18 ou superior
- Uma chave da API do TMDB

### 2. Instalar as dependências

```bash
npm install
```

### 3. Configurar as variáveis de ambiente

Copie o arquivo de exemplo e preencha apenas a chave do TMDB:

```bash
cp .env.example .env
```

Conteúdo do `.env`:

```env
# TMDB — https://www.themoviedb.org/settings/api
VITE_TMDB_API_KEY=sua_chave_ou_token_aqui
```

> Aceita tanto a **Chave v3** quanto o **Read Access Token v4** do TMDB.

### 4. Iniciar em modo de desenvolvimento

```bash
npm run dev
```

Acesse **http://localhost:5173/whatwatch/**.

---

## 📜 Scripts disponíveis

| Comando           | Descrição                                                        |
| ----------------- | ---------------------------------------------------------------- |
| `npm run dev`     | Servidor de desenvolvimento com hot reload                       |
| `npm run build`   | Gera a versão de produção em `dist/` (inclui `404.html`)         |
| `npm run preview` | Pré-visualiza a versão de produção                               |
| `npm test`        | Roda os testes automatizados (Vitest)                            |

O `npm run build` gera `dist/index.html` e copia o mesmo arquivo para
`dist/404.html`, garantindo que links diretos como `/whatwatch/busca`
funcionem no GitHub Pages (que não tem fallback SPA próprio).

---

## ☁️ Deploy no GitHub Pages

O site é publicado automaticamente em
**https://victorh-pereira.github.io/whatwatch/** a cada `git push` na branch
`main`.

O workflow `.github/workflows/deploy.yml` executa:

1. `npm ci` — instalação das dependências
2. `npm test` — testes automatizados
3. `npm run build` — build de produção com `VITE_TMDB_API_KEY` vindo do secret
4. Publicação do conteúdo de `dist/` no GitHub Pages

### Configuração do repositório

- **Secret:** em **Settings → Secrets and variables → Actions**, crie o secret
  `VITE_TMDB_API_KEY` com sua chave/token do TMDB.
- **Pages:** em **Settings → Pages**, a origem deve ser **GitHub Actions**
  (`build_type: workflow`).

### Base do build

O caminho base padrão é `/whatwatch/` (GitHub Pages de projeto). Ele pode ser
sobrescrito pela variável `VITE_BASE_PATH` — por exemplo, o `vercel.json`
legado usa `VITE_BASE_PATH=/` para manter um deploy antigo funcionando na raiz.
O `basename` do React Router é derivado automaticamente desse base.

### Publicando alterações

```bash
git add .
git commit -m "descreva a mudança"
git push origin main
```

Pronto — o GitHub Actions roda testes, build e publica sozinho.

---

## 📁 Estrutura do projeto

```
whatwatch/
├─ .github/workflows/
│  └─ deploy.yml             testes, build e deploy no GitHub Pages
├─ docs/                     desenho e plano da migração
├─ public/                   arquivos estáticos
├─ scripts/
│  ├─ copy-404.mjs           copia dist/index.html para dist/404.html
│  └─ copy-404.test.js       testes do script de cópia
├─ src/
│  ├─ components/            Header, Carousel, MediaCard, DetailModal, Stars...
│  ├─ context/               LibraryContext, DetailModalContext
│  ├─ hooks/                 useLibrary (favoritos, listas, avaliações, histórico)
│  ├─ lib/                   tmdb.js (API), localLibrary.js (regras + localStorage)
│  ├─ pages/                 Home, Search, MyList
│  ├─ App.jsx                rotas e providers
│  ├─ main.jsx               ponto de entrada
│  └─ index.css              tema e design tokens
├─ .env.example              modelo da variável de ambiente (TMDB)
├─ LICENSE                   licença MIT
├─ vercel.json               configuração legada de deploy (SPA na raiz)
└─ vite.config.js
```

---

## 🧠 Notas técnicas

Detalhes de implementação que resolvem problemas específicos da API do TMDB e
da biblioteca local:

- **Tipo de mídia seguro** — uma função `resolveMediaType` normaliza o tipo
  (`movie`/`tv`) de qualquer item, evitando requisições para
  `/movie/undefined`.
- **Trailers** — busca vídeos em `pt` e `en-US` e remove duplicados por `key`,
  priorizando o trailer em português.
- **Plataformas de streaming** — o parâmetro `append_to_response` não retorna
  os provedores; por isso é usado o endpoint dedicado
  `/{type}/{id}/watch/providers` (região **BR**).
- **Novos filmes/séries** — usa `/discover` com filtro de data (últimos 90
  dias), em vez de `now_playing`/`on_the_air`, que trazem conteúdo desatualizado.
- **Filtro de ano** — o TMDB exige parâmetros diferentes por tipo:
  `primary_release_year` (filmes) e `first_air_date_year` (séries). Na busca
  com texto, gênero e ano são filtrados no cliente, pois `/search` não os
  suporta nativamente.
- **Biblioteca local** — tudo é salvo sob a chave `whatwatch:library:v1` no
  `localStorage`. A leitura é tolerante a JSON inválido e a storage bloqueado
  (modo privado): nesses casos a biblioteca inicia vazia e o app não quebra;
  se a gravação falhar (quota), o estado continua em memória.
- **Sincronização entre abas** — o hook `useLibrary` escuta o evento `storage`
  e recarrega a biblioteca quando outra aba do mesmo navegador a altera.
- **Regras da biblioteca** — um único status por título na watchlist (clicar de
  novo desmarca); avaliar substitui a nota anterior e marca o título como
  assistido; o histórico tem no máximo 30 itens, mais recente primeiro, sem
  duplicatas (revisualizar move o item para o topo).

---

## 🔒 Segurança e privacidade

- As chaves ficam no arquivo `.env` local, que **nunca** é enviado ao Git; no
  CI, a chave do TMDB vem do secret `VITE_TMDB_API_KEY`.
- A chave do TMDB é de front-end e fica embutida no bundle público por
  natureza; ela não dá acesso a dados de usuários.
- Os dados da biblioteca (favoritos, listas, avaliações e histórico) **nunca
  saem do navegador** — não há backend, login ou banco de dados.

---

## 📄 Licença

O código deste projeto está licenciado sob a licença **MIT** — veja
[`LICENSE`](LICENSE).

Dados e imagens de filmes e séries são fornecidos pelo
[TMDB](https://www.themoviedb.org/) e seguem os termos de uso da TMDB. Este
produto não é endossado ou certificado pela TMDB.
