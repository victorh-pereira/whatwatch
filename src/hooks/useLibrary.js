import { useCallback, useEffect, useState } from 'react'
import {
  LIBRARY_STORAGE_KEY,
  clearHistoryItems,
  getStorage,
  loadLibrary,
  markWatchedItem,
  normalizeRow,
  rateItem,
  recordViewItem,
  saveLibrary,
  setWatchStatusItem,
  toggleFavoriteItem,
} from '../lib/localLibrary'

/**
 * Hook central da biblioteca pessoal do usuário, salva no localStorage:
 * - favoritos (lista pessoal)
 * - watchlist: "quero assistir" (want) / "assistido" (watched)
 * - avaliações (estrelas 1-5) — avaliar marca automaticamente como assistido
 * - histórico de visualizações (últimas 30)
 *
 * Sem login/servidor: os dados vivem apenas neste navegador.
 */
export function useLibrary() {
  const [library, setLibrary] = useState(() => loadLibrary(getStorage(window)))

  useEffect(() => {
    saveLibrary(getStorage(window), library)
  }, [library])

  // Reflete mudanças feitas em outra aba do mesmo navegador.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === LIBRARY_STORAGE_KEY) {
        setLibrary(loadLibrary(getStorage(window)))
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const isFavorite = useCallback(
    (mediaId, mediaType) =>
      library.favorites.some(
        (f) => f.media_id === mediaId && f.media_type === mediaType
      ),
    [library.favorites]
  )

  const toggleFavorite = useCallback(
    (item) => {
      const result = toggleFavoriteItem(library, item, new Date().toISOString())
      setLibrary(result.state)
      return result
    },
    [library]
  )

  const getStars = useCallback(
    (mediaId, mediaType) =>
      library.ratings.find(
        (r) => r.media_id === mediaId && r.media_type === mediaType
      )?.stars ?? 0,
    [library.ratings]
  )

  const getWatchStatus = useCallback(
    (mediaId, mediaType) =>
      library.watchlist.find(
        (w) => w.media_id === mediaId && w.media_type === mediaType
      )?.status ?? null,
    [library.watchlist]
  )

  const setWatchStatus = useCallback(
    (item, status) => {
      const result = setWatchStatusItem(
        library,
        item,
        status,
        new Date().toISOString()
      )
      setLibrary(result.state)
      return result
    },
    [library]
  )

  const markAsWatched = useCallback((item) => {
    setLibrary((prev) => markWatchedItem(prev, item, new Date().toISOString()))
  }, [])

  const setRating = useCallback((item, stars) => {
    setLibrary((prev) => rateItem(prev, item, stars, new Date().toISOString()))
    return { ok: true }
  }, [])

  const recordView = useCallback((item) => {
    setLibrary((prev) => recordViewItem(prev, item, new Date().toISOString()))
  }, [])

  const clearHistory = useCallback(() => {
    setLibrary((prev) => clearHistoryItems(prev))
  }, [])

  return {
    favorites: library.favorites.map(normalizeRow),
    ratings: library.ratings.map(normalizeRow),
    history: library.history.map(normalizeRow),
    watchlist: library.watchlist.map(normalizeRow),
    isFavorite,
    toggleFavorite,
    getStars,
    setRating,
    recordView,
    clearHistory,
    getWatchStatus,
    setWatchStatus,
    markAsWatched,
  }
}
