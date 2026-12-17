# WhatWatch sem Supabase — Biblioteca Local + GitHub Pages: Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover toda a dependência do Supabase, guardar a biblioteca pessoal no localStorage do navegador (sem login) e publicar o WhatWatch no GitHub Pages em `https://victorh-pereira.github.io/whatwatch/` com deploy automático.

**Architecture:** App React/Vite estático. As regras da biblioteca viram funções puras em `src/lib/localLibrary.js` (testadas com Vitest) e o hook `useLibrary` persiste no localStorage (`whatwatch:library:v1`) com sincronização entre abas. Login, `AuthContext`, `AuthModal`, `supabase-js` e SQL são removidos. O build usa base configurável (`VITE_BASE_PATH`, padrão `/whatwatch/`) com `basename` derivado no React Router e cópia `dist/index.html` → `dist/404.html`; GitHub Actions testa, builda com `VITE_TMDB_API_KEY` secreto e publica no Pages; `vercel.json` usa `VITE_BASE_PATH=/` para o deploy legado continuar na raiz.

**Tech Stack:** React 19, Vite 6, Tailwind 4, React Router 7, Vitest 3, GitHub Actions/Pages, `gh` CLI, PowerShell (Windows).

**Spec:** `docs/superpowers/specs/2026-12-17-whatwatch-local-library-github-pages-design.md`

## Global Constraints

- Repositório local: `C:\Users\victor.pereira.2\whatwatch` (branch `main`, remoto `victorh-pereira/whatwatch`).
- Identidade git local antes do 1º commit: `Victor Hugo Pereira` / `victorh-pereira@users.noreply.github.com`.
- Sem nenhuma dependência/referência ao Supabase no código final (código, npm, SQL, env, README).
- Chave localStorage: `whatwatch:library:v1`.
- Histórico: máximo 30 itens, mais recente primeiro, upsert por `media_id + media_type`.
- Base do Pages: `/whatwatch/`; sobrescrita por `VITE_BASE_PATH` (Vercel legado usa `/`).
- `npm run build` deve gerar `dist/index.html` e `dist/404.html` idêntico.
- TMDB somente via `VITE_TMDB_API_KEY` (`.env` local gitignored; secret `VITE_TMDB_API_KEY` no GitHub Actions). Nunca hardcoded no fonte.
- `LICENSE` MIT © 2026 Victor Hugo Pereira.
- Actions atuais: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`; Node 22 no CI.
- URL pública final: `https://victorh-pereira.github.io/whatwatch/`.
- Sem alterar as funcionalidades de catálogo/TMDB (home, busca, filtros, modal, trailer, elenco, streaming, semelhantes).

## Review Focus

1. localStorage indisponível/bloqueado (modo privado) ou cheio (quota): a biblioteca continua funcionando em memória e o app não quebra — teste em Task 1 (`loadLibrary`/`saveLibrary` com storage que lança erro).
2. Conteúdo salvo corrompido ou com formato inválido: o app inicia com biblioteca vazia em vez de travar — teste em Task 1.
3. Avaliar duas vezes ou alternar status da watchlist: sem duplicatas, status único por título, avaliar força "assistido" — teste em Task 1.
4. Histórico acima de 30 itens e revisualização de um item: corta em 30 e move o existente para o topo sem duplicar — teste em Task 1.
5. Build de produção: assets no subcaminho `/whatwatch/` e `404.html` idêntico ao `index.html` para links diretos como `/whatwatch/busca` — teste em Task 3 (`copy404`) + verificações de build.

---

### Task 1: Módulo de biblioteca local + testes (Vitest)

**Files:**
- Create: `src/lib/localLibrary.js`
- Create: `src/lib/localLibrary.test.js`
- Modify: `package.json`, `package-lock.json` (adicionar devDependency `vitest` e script `test`)

**Interfaces:**
- Consumes: nada (primeiro módulo).
- Produces (assinaturas usadas pelas Tasks 2 e 3):
  - `LIBRARY_STORAGE_KEY = 'whatwatch:library:v1'`
  - `emptyLibrary() => { favorites: [], watchlist: [], ratings: [], history: [] }`
  - `loadLibrary(storage) => LibraryState`
  - `saveLibrary(storage, state) => boolean`
  - `toggleFavoriteItem(state, item, now) => { state, added: boolean }`
  - `setWatchStatusItem(state, item, status, now) => { state, status: 'want' | 'watched' | null }`
  - `rateItem(state, item, stars, now) => LibraryState`
  - `markWatchedItem(state, item, now) => LibraryState`
  - `recordViewItem(state, item, now) => LibraryState`
  - `clearHistoryItems(state) => LibraryState`
  - `normalizeRow(row) => { ...row, id: row.media_id, name: row.media_type === 'tv' ? row.title : undefined, title: row.title }`
  - `item` recebido pelas ações: `{ id, media_type, title, poster_path?, backdrop_path?, vote_average?, release_date? }`.
  - `now`: string ISO (`new Date().toISOString()`).

- [ ] **Step 0: Configurar identidade git local, commitar desenho/plano e instalar Vitest**

```powershell
cd C:\Users\victor.pereira.2\whatwatch
git config user.name "Victor Hugo Pereira"
git config user.email "victorh-pereira@users.noreply.github.com"
git add docs/superpowers
git commit -m "docs: desenho e plano da migracao para biblioteca local"
npm install -D vitest@^3
npm pkg set scripts.test="vitest run"
```

- [ ] **Step 1: Escrever os testes que falham**

Criar `src/lib/localLibrary.test.js` com exatamente estes casos (storage falso em memória):

```js
import { describe, expect, it } from 'vitest'
import {
  LIBRARY_STORAGE_KEY,
  clearHistoryItems,
  emptyLibrary,
  loadLibrary,
  markWatchedItem,
  normalizeRow,
  rateItem,
  recordViewItem,
  saveLibrary,
  setWatchStatusItem,
  toggleFavoriteItem,
} from './localLibrary'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  }
}

const movie = {
  id: 550,
  media_type: 'movie',
  title: 'Clube da Luta',
  poster_path: '/p.jpg',
  backdrop_path: '/b.jpg',
  vote_average: 8.4,
  release_date: '1999-10-15',
}
const NOW = '2026-12-17T12:00:00.000Z'
const LATER = '2026-12-18T12:00:00.000Z'

describe('loadLibrary / saveLibrary', () => {
  it('começa vazia quando não há nada salvo', () => {
    expect(loadLibrary(memoryStorage())).toEqual(emptyLibrary())
  })

  it('faz round-trip do estado salvo', () => {
    const storage = memoryStorage()
    const state = {
      ...emptyLibrary(),
      favorites: [{ media_id: 550, media_type: 'movie', title: 'Clube da Luta' }],
    }
    expect(saveLibrary(storage, state)).toBe(true)
    expect(loadLibrary(storage)).toEqual(state)
  })

  it('ignora JSON corrompido e formato inválido', () => {
    expect(loadLibrary(memoryStorage({ [LIBRARY_STORAGE_KEY]: '{oops' }))).toEqual(emptyLibrary())
    expect(loadLibrary(memoryStorage({ [LIBRARY_STORAGE_KEY]: '{"favorites":"x"}' }))).toEqual(emptyLibrary())
  })

  it('não quebra se o storage lançar erro', () => {
    const broken = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
    }
    expect(loadLibrary(broken)).toEqual(emptyLibrary())
    expect(saveLibrary(broken, emptyLibrary())).toBe(false)
  })
})

describe('toggleFavoriteItem', () => {
  it('adiciona e remove o mesmo título', () => {
    const added = toggleFavoriteItem(emptyLibrary(), movie, NOW)
    expect(added.added).toBe(true)
    expect(added.state.favorites).toEqual([
      {
        media_id: 550,
        media_type: 'movie',
        title: 'Clube da Luta',
        poster_path: '/p.jpg',
        backdrop_path: '/b.jpg',
        vote_average: 8.4,
        release_date: '1999-10-15',
        created_at: NOW,
      },
    ])
    const removed = toggleFavoriteItem(added.state, movie, NOW)
    expect(removed.added).toBe(false)
    expect(removed.state.favorites).toEqual([])
  })
})

describe('setWatchStatusItem / markWatchedItem', () => {
  it('mantém um único status por título e desmarca ao repetir', () => {
    const want = setWatchStatusItem(emptyLibrary(), movie, 'want', NOW)
    expect(want.status).toBe('want')
    expect(want.state.watchlist).toHaveLength(1)
    const watched = setWatchStatusItem(want.state, movie, 'watched', LATER)
    expect(watched.status).toBe('watched')
    expect(watched.state.watchlist).toHaveLength(1)
    expect(watched.state.watchlist[0]).toMatchObject({
      media_id: 550,
      status: 'watched',
      created_at: NOW,
      updated_at: LATER,
    })
    const cleared = setWatchStatusItem(watched.state, movie, 'watched', NOW)
    expect(cleared.status).toBeNull()
    expect(cleared.state.watchlist).toEqual([])
  })

  it('markWatchedItem força assistido mesmo vindo de quero assistir', () => {
    const want = setWatchStatusItem(emptyLibrary(), movie, 'want', NOW)
    const state = markWatchedItem(want.state, movie, LATER)
    expect(state.watchlist).toHaveLength(1)
    expect(state.watchlist[0].status).toBe('watched')
  })
})

describe('rateItem', () => {
  it('substitui a nota e marca como assistido', () => {
    let state = rateItem(emptyLibrary(), movie, 4, NOW)
    state = rateItem(state, movie, 5, LATER)
    expect(state.ratings).toHaveLength(1)
    expect(state.ratings[0]).toMatchObject({
      media_id: 550,
      stars: 5,
      created_at: NOW,
      updated_at: LATER,
    })
    expect(state.watchlist).toHaveLength(1)
    expect(state.watchlist[0].status).toBe('watched')
  })
})

describe('recordViewItem / clearHistoryItems', () => {
  it('move para o topo sem duplicar e limita a 30', () => {
    let state = emptyLibrary()
    for (let i = 1; i <= 31; i++) {
      state = recordViewItem(state, { ...movie, id: 1000 + i, title: `Filme ${i}` }, NOW)
    }
    expect(state.history).toHaveLength(30)
    expect(state.history[0]).toMatchObject({ media_id: 1031, title: 'Filme 31', viewed_at: NOW })
    expect(state.history.some((h) => h.media_id === 1001)).toBe(false)
    state = recordViewItem(state, movie, NOW)
    state = recordViewItem(state, { ...movie, id: 1031, title: 'Filme 31' }, LATER)
    expect(state.history).toHaveLength(30)
    expect(state.history[0].media_id).toBe(1031)
    expect(state.history.filter((h) => h.media_id === 1031)).toHaveLength(1)
    expect(state.history.filter((h) => h.media_id === 550)).toHaveLength(1)
  })

  it('clearHistoryItems limpa só o histórico', () => {
    let state = toggleFavoriteItem(emptyLibrary(), movie, NOW).state
    state = recordViewItem(state, movie, NOW)
    const cleared = clearHistoryItems(state)
    expect(cleared.history).toEqual([])
    expect(cleared.favorites).toHaveLength(1)
  })
})

describe('normalizeRow', () => {
  it('mapeia media_id para id e name só para séries', () => {
    expect(normalizeRow({ media_id: 1396, media_type: 'tv', title: 'Breaking Bad' })).toMatchObject({
      id: 1396,
      name: 'Breaking Bad',
      title: 'Breaking Bad',
    })
    const normalizedMovie = normalizeRow({ media_id: 550, media_type: 'movie', title: 'Clube da Luta' })
    expect(normalizedMovie).toMatchObject({ id: 550, title: 'Clube da Luta' })
    expect(normalizedMovie.name).toBeUndefined()
  })
})
```

- [ ] **Step 2: Rodar e verificar que falha**

Run: `npm test`
Expected: FAIL — `Failed to resolve import "./localLibrary"`.

- [ ] **Step 3: Implementar `src/lib/localLibrary.js`**

Implementação mínima:
- `loadLibrary(storage)`: `getItem` em try/catch; sem valor → `emptyLibrary()`; `JSON.parse` em try/catch; se o resultado não for objeto ou qualquer uma das 4 chaves não for array → `emptyLibrary()`; senão devolver `{ favorites, watchlist, ratings, history }` (sem mutar o original).
- `saveLibrary(storage, state)`: `setItem(KEY, JSON.stringify(state))` em try/catch; retorna `true`/`false`.
- Todas as funções de mutação são puras (não mutam `state`/arrays de entrada) e identificam um título por `media_id === item.id && media_type === item.media_type`.
- `toggleFavoriteItem`: se existe, remove e `added: false`; senão insere no início com `media_id/media_type/title/poster_path/backdrop_path/vote_average/release_date/created_at: now` e `added: true`.
- `setWatchStatusItem(state, item, status, now)`: `nextStatus = existente?.status === status ? null : status`; se `null` remove; senão upsert no início com `status: nextStatus`, `created_at: existente?.created_at ?? now`, `updated_at: now`; retorna `{ state, status: nextStatus }`.
- `markWatchedItem(state, item, now)`: força upsert na watchlist com `status: 'watched'`, preservando `created_at` existente ou `now`, `updated_at: now`.
- `rateItem(state, item, stars, now)`: upsert no início de `ratings` com `{ media_id, media_type, title, poster_path, stars, created_at: existente?.created_at ?? now, updated_at: now }`; depois aplica `markWatchedItem` e retorna o estado (não muta os arrays originais).
- `recordViewItem(state, item, now)`: remove existente de mesmo `media_id/media_type` do histórico, insere no início `{ media_id, media_type, title, poster_path, backdrop_path, release_date, vote_average, viewed_at: now }`, corta `.slice(0, 30)`.
- `clearHistoryItems(state)`: retorna `{ ...state, history: [] }`.
- `normalizeRow(row)`: `{ ...row, id: row.media_id, name: row.media_type === 'tv' ? row.title : undefined, title: row.title }`.

- [ ] **Step 4: Rodar e verificar que passa**

Run: `npm test`
Expected: PASS — todos os testes verdes.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/localLibrary.js src/lib/localLibrary.test.js package.json package-lock.json
git commit -m "feat: biblioteca local em localStorage com testes"
```

---

### Task 2: Hook `useLibrary` local + telas sem login + remoção do Supabase

**Files:**
- Modify: `src/hooks/useLibrary.js`, `src/App.jsx`, `src/components/Header.jsx`, `src/components/DetailModal.jsx`, `src/pages/MyList.jsx`, `src/components/Footer.jsx`
- Delete: `src/lib/supabase.js`, `src/context/AuthContext.jsx`, `src/components/AuthModal.jsx`, `supabase/schema.sql`, `supabase/schema_watchlist.sql`
- Modify: `package.json`, `package-lock.json` (remover `@supabase/supabase-js`)

**Interfaces:**
- Consumes: todas as funções/constantes de `src/lib/localLibrary.js` (Task 1).
- Produces: `useLibrary()` retorna `{ favorites, ratings, history, watchlist, isFavorite, toggleFavorite, getStars, setRating, recordView, clearHistory, getWatchStatus, setWatchStatus, markAsWatched }` — sem `isAuthenticated`, `loading` ou `needsAuth`. `toggleFavorite(item)` retorna `{ added }`; `setWatchStatus(item, status)` retorna `{ status }`; `setRating(item, stars)` retorna `{ ok: true }`; `recordView(item)`, `clearHistory()`, `markAsWatched(item)` retornam `undefined`.

- [ ] **Step 1: Reescrever `src/hooks/useLibrary.js`**

- Estado: `const [library, setLibrary] = useState(() => loadLibrary(window.localStorage))`.
- Persistência: `useEffect(() => { saveLibrary(window.localStorage, library) }, [library])`.
- Outra aba: `useEffect` registra `window.addEventListener('storage', ...)`: se `event.key === LIBRARY_STORAGE_KEY`, faz `setLibrary(loadLibrary(window.localStorage))`; remove no cleanup.
- Ações:
  - `toggleFavorite(item)`: `const result = toggleFavoriteItem(library, item, new Date().toISOString()); setLibrary(result.state); return result` (dependência `[library]`).
  - `setWatchStatus(item, status)`: `const result = setWatchStatusItem(library, item, status, new Date().toISOString()); setLibrary(result.state); return result` (dependência `[library]`).
  - `setRating(item, stars)`: `setLibrary((prev) => rateItem(prev, item, stars, new Date().toISOString())); return { ok: true }` (dependência `[]`).
  - `markAsWatched(item)`: `setLibrary((prev) => markWatchedItem(prev, item, new Date().toISOString()))` (dependência `[]`).
  - `recordView(item)`: `setLibrary((prev) => recordViewItem(prev, item, new Date().toISOString()))` (dependência `[]` — identidade estável, o efeito do `DetailModal` depende disso).
  - `clearHistory()`: `setLibrary((prev) => clearHistoryItems(prev))` (dependência `[]`).
  - Seletores: `isFavorite(mediaId, mediaType)` e `getWatchStatus(mediaId, mediaType)` e `getStars(mediaId, mediaType)` sobre os arrays crus de `library` (dependências `[library.favorites]`, `[library.watchlist]`, `[library.ratings]`).
- Retorno: arrays crus mapeados com `normalizeRow` (`favorites`, `ratings`, `history`, `watchlist`) + todos os seletores/ações acima.

- [ ] **Step 2: Atualizar os componentes para funcionar sem login**

- `src/App.jsx`: remover import/wrapper `AuthProvider` (o restante — providers e rotas — permanece).
- `src/components/Header.jsx`: remover `AuthModal`, `useAuth`, `useNavigate`, `signOut`, `handleSignOut`, estado `authOpen` e todo o bloco do menu de usuário/"Entrar" (`isAuthenticated ? ... : ...`); manter logo, nav, `SearchBar`, botão hambúrguer mobile, menu mobile e `menuOpen`. Remover o `<AuthModal />` do final.
- `src/components/DetailModal.jsx`:
  - remover import `AuthModal`, estado `authOpen`, destructuring de `isAuthenticated`.
  - `handleFavorite`, `handleRate`, `handleWatch`: remover o `if (!isAuthenticated) { setAuthOpen(true); return }` e, no favorito, mostrar feedback direto com `result?.added` (sem `needsAuth`).
  - na área "Sua nota": remover o ramo `!isAuthenticated` com "(faça login para avaliar)", mantendo `currentStars > 0 && <span ...>Avaliado → marcado como assistido</span>`.
  - remover `<AuthModal open={authOpen} ... />` e o import não usado.
- `src/pages/MyList.jsx`:
  - remover import `AuthModal`, estado `authOpen`, `isAuthenticated`, `loading` e `() => setAuthOpen(...)`.
  - remover o bloco `if (!isAuthenticated) { ... }` (tela "Sua lista espera por você").
  - adicionar aviso (bloco com tokens `ww-*`, ex.: `<p className="mt-4 rounded-lg border border-ww-border bg-ww-surface px-4 py-3 text-xs text-ww-muted">💾 Sua biblioteca fica salva somente neste navegador e aparelho. Ela não sincroniza entre dispositivos e é apagada se você limpar os dados do navegador.</p>`).
  - trocar a nota do histórico por: `💡 O histórico guarda suas últimas 30 visualizações. Use "Limpar histórico" para apagá-lo.`
  - remover o ramo `loading ? (skeleton) :` da renderização (mostrar direto `items.length === 0 ? ... : ...`).
- `src/components/Footer.jsx`: adicionar linha curta `<p className="mt-1 text-xs text-ww-muted">Sua biblioteca fica salva apenas neste navegador.</p>`.

- [ ] **Step 3: Remover arquivos e dependência do Supabase**

```powershell
cd C:\Users\victor.pereira.2\whatwatch
Remove-Item src\lib\supabase.js, src\context\AuthContext.jsx, src\components\AuthModal.jsx -Force
Remove-Item supabase -Recurse -Force
npm uninstall @supabase/supabase-js
```

- [ ] **Step 4: Verificar testes, build e ausência de resquícios**

Run:
```powershell
npm test
npm run build
git grep -n -i -E "supabase|AuthModal|AuthContext|isAuthenticated|needsAuth|signIn|signOut" -- src
```
Expected: `npm test` PASS; `npm run build` conclui sem erro; `git grep` sem saída (exit 1 = nenhuma ocorrência). Se o build reclamar de import não usado/quebrado, corrigir antes de commitar.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "refactor: remove Supabase e usa biblioteca local sem login"
```

---

### Task 3: Build para GitHub Pages (preservando o Vercel legado) + workflow

**Files:**
- Modify: `vite.config.js`, `src/App.jsx`, `vercel.json`, `package.json`
- Create: `scripts/copy-404.mjs`
- Create: `scripts/copy-404.test.js`
- Create: `.github/workflows/deploy.yml`

**Interfaces:**
- Consumes: `App.jsx` já sem `AuthProvider` (Task 2); `npm test` configurado (Task 1).
- Produces: `copy404(distDir)` exportada de `scripts/copy-404.mjs` (copia `index.html` → `404.html` dentro de `distDir`); `npm run build` executa `vite build && node scripts/copy-404.mjs`; workflow `Deploy no GitHub Pages` com secret `VITE_TMDB_API_KEY`.

- [ ] **Step 1: Escrever teste falho de `copy404`**

Criar `scripts/copy-404.test.js`:

```js
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { copy404 } from './copy-404.mjs'

let dir
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
})

describe('copy404', () => {
  it('copia index.html para 404.html dentro de dist', () => {
    dir = mkdtempSync(join(tmpdir(), 'whatwatch-'))
    writeFileSync(join(dir, 'index.html'), '<html>app</html>')
    copy404(dir)
    expect(readFileSync(join(dir, '404.html'), 'utf8')).toBe('<html>app</html>')
  })

  it('falha se index.html não existir', () => {
    dir = mkdtempSync(join(tmpdir(), 'whatwatch-'))
    expect(() => copy404(dir)).toThrow()
  })
})
```

- [ ] **Step 2: Rodar e verificar que falha**

Run: `npm test`
Expected: FAIL — não resolve `./copy-404.mjs`.

- [ ] **Step 3: Implementar script, base configurável e workflow**

- `scripts/copy-404.mjs`:
  - `export function copy404(distDir)`: `copyFileSync(join(distDir, 'index.html'), join(distDir, '404.html'))`.
  - Execução direta (comparar `process.argv[1]` resolvido com `fileURLToPath(import.meta.url)`): `copy404(resolve('dist'))`.
- `package.json`: `"build": "vite build && node scripts/copy-404.mjs"` (via `npm pkg set scripts.build=...` ou edição direta).
- `vite.config.js`: adicionar `base: process.env.VITE_BASE_PATH || '/whatwatch/'` (demais opções iguais).
- `src/App.jsx`: `const basename = import.meta.env.BASE_URL.replace(/\/$/, '')` dentro ou fora do componente e `<BrowserRouter basename={basename}>`.
- `vercel.json`: `"buildCommand": "VITE_BASE_PATH=/ npm run build"` (manter `framework`, `outputDirectory`, `rewrites`).
- `.github/workflows/deploy.yml`:

```yaml
name: Deploy no GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v7

      - name: Configurar Node
        uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm

      - name: Instalar dependências
        run: npm ci

      - name: Testes
        run: npm test

      - name: Build
        run: npm run build
        env:
          VITE_TMDB_API_KEY: ${{ secrets.VITE_TMDB_API_KEY }}

      - name: Configurar Pages
        uses: actions/configure-pages@v6

      - name: Empacotar dist
        uses: actions/upload-pages-artifact@v5
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Publicar
        id: deployment
        uses: actions/deploy-pages@v5
```

- [ ] **Step 4: Testar e verificar os dois builds**

Run:
```powershell
npm test
npm run build
Select-String -Path dist\index.html -Pattern '/whatwatch/assets/'
(Get-FileHash dist\index.html).Hash -eq (Get-FileHash dist\404.html).Hash
$env:VITE_BASE_PATH='/'; npm run build; Remove-Item Env:VITE_BASE_PATH
Select-String -Path dist\index.html -Pattern 'src="/assets/|href="/assets/'
npm run build
```
Expected: testes PASS; 1º build com assets `/whatwatch/assets/` e hashes iguais (True); 2º build (base `/`) com assets `/assets/`; 3º build restaura a saída padrão do Pages.

- [ ] **Step 5: Commit**

```powershell
git add vite.config.js src/App.jsx vercel.json package.json scripts/copy-404.mjs scripts/copy-404.test.js .github/workflows/deploy.yml
git commit -m "feat: build para GitHub Pages preservando deploy legado"
```

---

### Task 4: Licença MIT, `.env.example` e README

**Files:**
- Create: `LICENSE`
- Modify: `.env.example` (sobrescrever em UTF-8; o atual está em UTF-16)
- Modify: `README.md`

**Interfaces:**
- Consumes: estado final das Tasks 1–3 (nomes de arquivos, scripts, URL, secret).
- Produces: documentação pública coerente com o app (sem Supabase/Vercel como oficiais).

- [ ] **Step 1: Criar `LICENSE`**

MIT License, `Copyright (c) 2026 Victor Hugo Pereira` (texto padrão completo, igual ao usado no analisador-mega-sena).

- [ ] **Step 2: Reescrever `.env.example` em UTF-8**

```env
# ============================================================
# WhatWatch — Variáveis de Ambiente
# Copie este arquivo para .env e preencha os valores
# ============================================================

# TMDB — https://www.themoviedb.org/settings/api
# Aceita tanto a Chave v3 quanto o Read Access Token v4
VITE_TMDB_API_KEY=sua_chave_ou_token_aqui
```

- [ ] **Step 3: Atualizar `README.md`**

Reescrever mantendo o tom e o conteúdo ainda válido (funcionalidades de catálogo, notas técnicas do TMDB, créditos), com estas mudanças:
- Site oficial no topo: `https://victorh-pereira.github.io/whatwatch/` (remover link do Vercel e qualquer seção/instrução de Supabase ou Vercel).
- Funcionalidades: biblioteca pessoal (favoritos, quero assistir/assistido, avaliações em estrelas, histórico das últimas 30 visualizações) salva no navegador, sem login; destacar limitações (só naquele navegador/aparelho, não sincroniza, limpar dados do navegador apaga).
- Stack: React 19 + Vite 6 + Tailwind 4 + React Router 7; TMDB API; biblioteca em `localStorage`; deploy GitHub Pages.
- Rodando localmente: Node 18+; `npm install`; `cp .env.example .env` e preencher apenas `VITE_TMDB_API_KEY`; `npm run dev` → `http://localhost:5173/whatwatch/`.
- Scripts: `dev`, `build` (gera `dist/index.html` + `dist/404.html`), `preview`, `test`.
- Deploy (GitHub Pages): push na `main` dispara `.github/workflows/deploy.yml` (testes → build → deploy); secret `VITE_TMDB_API_KEY` em Settings → Secrets and variables → Actions; base `/whatwatch/` configurável por `VITE_BASE_PATH` (o `vercel.json` legado usa `VITE_BASE_PATH=/`).
- Estrutura do projeto atualizada (sem pasta `supabase/`; incluir `src/lib/localLibrary.js`, `src/lib/localLibrary.test.js`, `scripts/copy-404.mjs`, `.github/workflows/deploy.yml`, `docs/`).
- Notas técnicas: manter as do TMDB; substituir as de Supabase/login por: chave `whatwatch:library:v1`; leitura tolerante a JSON inválido/storage bloqueado; sincronização entre abas via evento `storage`; histórico limitado a 30; avaliar marca como assistido.
- Segurança/Privacidade: a chave do TMDB é de front-end (fica no bundle; no CI vem de secret); dados da biblioteca nunca saem do navegador (não há backend).
- Licença: código MIT (`LICENSE`); dados/imagens do TMDB seguem os termos do TMDB; créditos e aviso de não endosso mantidos.

- [ ] **Step 4: Verificar documentação**

Run:
```powershell
git grep -n -i "supabase" -- README.md .env.example
node -e "const b=require('fs').readFileSync('.env.example'); console.log('tem NUL?', b.includes(0), '| bytes', b.length)"
```
Expected: `git grep` sem saída; `tem NUL? false`.

- [ ] **Step 5: Commit**

```powershell
git add LICENSE .env.example README.md
git commit -m "docs: licenca MIT e README da biblioteca local no GitHub Pages"
```

---

### Task 5: Publicar no GitHub Pages e verificar o site

**Files:**
- Nenhum arquivo novo no repo (exceto `.env` local, que é gitignored).
- Configuração externa: secret do repo, Pages habilitado, homepage do repo.

**Interfaces:**
- Consumes: commits das Tasks 1–4; `gh` autenticado com escopos `gist, read:org, repo, workflow`.
- Produces: site publicado em `https://victorh-pereira.github.io/whatwatch/`; secret `VITE_TMDB_API_KEY`; Pages `build_type=workflow`; homepage do repo apontando para o Pages.

- [ ] **Step 1: Extrair o token TMDB válido do bundle publicado e configurar secret + `.env`**

Extrair com Node o JWT (token v4) próximo de `api.themoviedb.org/3` no bundle `https://whatwatch-tau.vercel.app/assets/index-ZSnfDMpg.js` (se o hash do asset mudar, ler o `<script src>` do HTML do site). Depois:
```powershell
cd C:\Users\victor.pereira.2\whatwatch
gh secret set VITE_TMDB_API_KEY --repo victorh-pereira/whatwatch --body "<TOKEN_EXTRAIDO>"
# criar .env local (gitignored) com VITE_TMDB_API_KEY=<TOKEN_EXTRAIDO>
git status --short   # .env não deve aparecer
gh secret list --repo victorh-pereira/whatwatch
```
Expected: secret listado; `.env` fora do `git status`.

- [ ] **Step 2: Habilitar GitHub Pages via API**

Run: `gh api --method POST repos/victorh-pereira/whatwatch/pages -f build_type=workflow`
Expected: JSON com `"build_type":"workflow"` e `"html_url":"https://victorh-pereira.github.io/whatwatch/"` (se já existir, seguir).

- [ ] **Step 3: Enviar os commits e acompanhar o deploy**

```powershell
git status -sb
git push origin main
Start-Sleep -Seconds 8
gh run list --repo victorh-pereira/whatwatch --limit 1 --json databaseId,status,headSha
gh run watch <DATABASE_ID> --repo victorh-pereira/whatwatch --exit-status --interval 10
gh run view <DATABASE_ID> --repo victorh-pereira/whatwatch --json status,conclusion --jq "{status, conclusion}"
```
Expected: `main` sincronizada; run com `conclusion: success` (build + deploy).

- [ ] **Step 4: Verificar o site ao vivo**

Checagens (script Node ou PowerShell):
- `GET https://victorh-pereira.github.io/whatwatch/` → HTTP 200; HTML contém `WhatWatch`, `/whatwatch/assets/`.
- `GET https://victorh-pereira.github.io/whatwatch/busca` → HTTP 404 (comportamento esperado do Pages) mas o corpo é igual ao `index.html` (fallback SPA) e referencia `/whatwatch/assets/`.
- Baixar o bundle JS referenciado e confirmar: contém `whatwatch:library:v1`; **não** contém `supabase.co` nem `fmqwemklggzjkmtrhqek`; tamanho > 100 KB.
- Conteúdo remoto sem `supabase/`: `gh api repos/victorh-pereira/whatwatch/contents --jq ".[].name"`.
- Legado Vercel (após ~1 min do push): `GET https://whatwatch-tau.vercel.app/` → HTTP 200 e assets em `/assets/` (base raiz). Se o Vercel não tiver reconectado, registrar o resultado sem bloquear a entrega.

- [ ] **Step 5: Atualizar a homepage do repositório e conferir estado final**

```powershell
gh repo edit victorh-pereira/whatwatch --homepage "https://victorh-pereira.github.io/whatwatch/"
git status -sb
git log --oneline -6
```
Expected: homepage atualizada; árvore limpa; `main` = `origin/main`; 5 commits novos (Tasks 1–4 + docs).

---

## Notas de execução (Windows/PowerShell)

- Mensagens de erro no stderr de `git push`/`gh` são ruído do PowerShell; conferir o código de saída e a saída real.
- Aspas com `?` em URLs do `gh api` falham no PowerShell — preferir scripts Node temporários em `C:\Users\victor.pereira.2\AppData\Local\Temp\opencode\` para chamadas HTTP/JSON.
- `npm ci` no CI exige `package-lock.json` atualizado (o `npm install`/`npm uninstall` das Tasks 1 e 2 atualizam).
- Se `git add` reclamar de `dist/`, confirmar que `dist/` continua ignorado (não commitar build).
