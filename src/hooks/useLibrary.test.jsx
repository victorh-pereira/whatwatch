// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLibrary } from './useLibrary'
import { LIBRARY_STORAGE_KEY, emptyLibrary } from '../lib/localLibrary'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const movie = {
  id: 550,
  media_type: 'movie',
  title: 'Clube da Luta',
  poster_path: '/p.jpg',
  backdrop_path: '/b.jpg',
  vote_average: 8.4,
  release_date: '1999-10-15',
}

let container
let root
let api

function Harness() {
  api = useLibrary()
  return null
}

async function mount() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(<Harness />)
  })
}

async function unmount() {
  if (root) {
    await act(async () => root.unmount())
    root = null
  }
  if (container) {
    container.remove()
    container = null
  }
  api = null
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(async () => {
  await unmount()
  vi.restoreAllMocks()
})

describe('useLibrary (localStorage)', () => {
  it('não quebra quando o acesso a window.localStorage lança erro', async () => {
    const hadOwn = Object.prototype.hasOwnProperty.call(window, 'localStorage')
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked')
      },
    })
    try {
      await mount()
      expect(api.favorites).toEqual([])
      await act(async () => {
        api.toggleFavorite(movie)
      })
      expect(api.favorites).toHaveLength(1)
    } finally {
      if (hadOwn) Object.defineProperty(window, 'localStorage', original)
      else delete window.localStorage
    }
  })

  it('inicia vazia quando há entradas estruturais inválidas no storage', async () => {
    localStorage.setItem(
      LIBRARY_STORAGE_KEY,
      JSON.stringify({ ...emptyLibrary(), favorites: [null] })
    )
    await mount()
    expect(api.favorites).toEqual([])
    expect(api.history).toEqual([])
  })

  it('persiste mudanças no localStorage', async () => {
    await mount()
    await act(async () => {
      api.toggleFavorite(movie)
    })
    await act(async () => {
      api.setWatchStatus(movie, 'want')
    })
    await act(async () => {
      api.setRating(movie, 5)
    })
    const saved = JSON.parse(localStorage.getItem(LIBRARY_STORAGE_KEY))
    expect(saved.favorites).toHaveLength(1)
    expect(saved.favorites[0].media_id).toBe(550)
    expect(saved.watchlist).toHaveLength(1)
    expect(saved.watchlist[0].status).toBe('watched')
    expect(saved.ratings).toHaveLength(1)
    expect(saved.ratings[0].stars).toBe(5)
  })

  it('continua funcionando em memória quando a gravação falha (quota)', async () => {
    await mount()
    const spy = vi
      .spyOn(window.Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('quota')
      })
    await act(async () => {
      api.toggleFavorite(movie)
    })
    expect(api.favorites).toHaveLength(1)
    spy.mockRestore()
  })

  it('recarrega a biblioteca quando outra aba altera o storage', async () => {
    await mount()
    const external = {
      ...emptyLibrary(),
      favorites: [{ media_id: 550, media_type: 'movie', title: 'Clube da Luta' }],
    }
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(external))
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: LIBRARY_STORAGE_KEY,
          newValue: JSON.stringify(external),
        })
      )
    })
    expect(api.favorites).toHaveLength(1)
    expect(api.favorites[0].id).toBe(550)
  })
})
