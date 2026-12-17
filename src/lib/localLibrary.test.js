import { describe, expect, it } from 'vitest'
import {
  LIBRARY_STORAGE_KEY,
  clearHistoryItems,
  emptyLibrary,
  getStorage,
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

  it('rejeita entradas estruturalmente inválidas', () => {
    const base = emptyLibrary()
    const cases = [
      { favorites: [null] },
      { favorites: [{}] },
      { favorites: [{ media_id: 550, media_type: 'movie' }] },
      { favorites: [{ media_id: 550, media_type: 'book', title: 'X' }] },
      { watchlist: [{ media_id: 550, media_type: 'movie', title: 'X', status: 'maybe' }] },
      { ratings: [{ media_id: 550, media_type: 'movie', title: 'X', stars: '5' }] },
      { history: [42] },
    ]
    for (const patch of cases) {
      const raw = JSON.stringify({ ...base, ...patch })
      expect(loadLibrary(memoryStorage({ [LIBRARY_STORAGE_KEY]: raw }))).toEqual(emptyLibrary())
    }
  })

  it('limita o histórico carregado a 30 itens', () => {
    const history = Array.from({ length: 31 }, (_, i) => ({
      media_id: i + 1,
      media_type: 'movie',
      title: `Filme ${i + 1}`,
    }))
    const raw = JSON.stringify({ ...emptyLibrary(), history })
    const loaded = loadLibrary(memoryStorage({ [LIBRARY_STORAGE_KEY]: raw }))
    expect(loaded.history).toHaveLength(30)
    expect(loaded.history[0].media_id).toBe(1)
  })

  it('getStorage devolve null quando o acesso ao storage lança erro', () => {
    const blocked = {
      get localStorage() {
        throw new Error('blocked')
      },
    }
    expect(getStorage(blocked)).toBeNull()
    const storage = memoryStorage()
    expect(getStorage({ localStorage: storage })).toBe(storage)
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

  it('avaliar um título que estava em quero assistir troca para assistido sem duplicar', () => {
    const want = setWatchStatusItem(emptyLibrary(), movie, 'want', NOW)
    const state = rateItem(want.state, movie, 4, LATER)
    expect(state.watchlist).toHaveLength(1)
    expect(state.watchlist[0]).toMatchObject({
      media_id: 550,
      status: 'watched',
      created_at: NOW,
      updated_at: LATER,
    })
    expect(state.ratings).toHaveLength(1)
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
