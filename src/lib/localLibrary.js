export const LIBRARY_STORAGE_KEY = 'whatwatch:library:v1'

const LIBRARY_KEYS = ['favorites', 'watchlist', 'ratings', 'history']

const isRowObject = (row) =>
  Boolean(row) && typeof row === 'object' && !Array.isArray(row)

const hasIdentity = (row) =>
  isRowObject(row) &&
  typeof row.media_id === 'number' &&
  Number.isFinite(row.media_id) &&
  (row.media_type === 'movie' || row.media_type === 'tv') &&
  typeof row.title === 'string'

const isValidFavorite = (row) => hasIdentity(row)

const isValidWatchlist = (row) =>
  hasIdentity(row) && (row.status === 'want' || row.status === 'watched')

const isValidRating = (row) =>
  hasIdentity(row) &&
  typeof row.stars === 'number' &&
  Number.isFinite(row.stars)

const isValidHistory = (row) => hasIdentity(row)

export function emptyLibrary() {
  return { favorites: [], watchlist: [], ratings: [], history: [] }
}

export function getStorage(source) {
  try {
    return source?.localStorage ?? null
  } catch {
    return null
  }
}

export function loadLibrary(storage) {
  if (!storage) return emptyLibrary()
  try {
    const raw = storage.getItem(LIBRARY_STORAGE_KEY)
    if (!raw) return emptyLibrary()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return emptyLibrary()
    }
    if (
      !LIBRARY_KEYS.every((key) => Array.isArray(parsed[key])) ||
      !parsed.favorites.every(isValidFavorite) ||
      !parsed.watchlist.every(isValidWatchlist) ||
      !parsed.ratings.every(isValidRating) ||
      !parsed.history.every(isValidHistory)
    ) {
      return emptyLibrary()
    }
    return {
      favorites: [...parsed.favorites],
      watchlist: [...parsed.watchlist],
      ratings: [...parsed.ratings],
      history: [...parsed.history].slice(0, 30),
    }
  } catch {
    return emptyLibrary()
  }
}

export function saveLibrary(storage, state) {
  if (!storage) return false
  try {
    storage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

const sameTitle = (row, item) =>
  row.media_id === item.id && row.media_type === item.media_type

function baseFields(item) {
  return {
    media_id: item.id,
    media_type: item.media_type,
    title: item.title,
    poster_path: item.poster_path,
    backdrop_path: item.backdrop_path,
    vote_average: item.vote_average,
    release_date: item.release_date,
  }
}

export function toggleFavoriteItem(state, item, now) {
  const existing = state.favorites.find((row) => sameTitle(row, item))
  if (existing) {
    return {
      state: {
        ...state,
        favorites: state.favorites.filter((row) => !sameTitle(row, item)),
      },
      added: false,
    }
  }
  const row = { ...baseFields(item), created_at: now }
  return { state: { ...state, favorites: [row, ...state.favorites] }, added: true }
}

export function markWatchedItem(state, item, now) {
  const existing = state.watchlist.find((row) => sameTitle(row, item))
  const row = {
    ...baseFields(item),
    status: 'watched',
    created_at: existing?.created_at ?? now,
    updated_at: now,
  }
  const others = state.watchlist.filter((entry) => !sameTitle(entry, item))
  return { ...state, watchlist: [row, ...others] }
}

export function setWatchStatusItem(state, item, status, now) {
  const existing = state.watchlist.find((row) => sameTitle(row, item))
  const nextStatus = existing?.status === status ? null : status
  if (!nextStatus) {
    return {
      state: {
        ...state,
        watchlist: state.watchlist.filter((row) => !sameTitle(row, item)),
      },
      status: null,
    }
  }
  const row = {
    ...baseFields(item),
    status: nextStatus,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  }
  const others = state.watchlist.filter((entry) => !sameTitle(entry, item))
  return { state: { ...state, watchlist: [row, ...others] }, status: nextStatus }
}

export function rateItem(state, item, stars, now) {
  const existing = state.ratings.find((row) => sameTitle(row, item))
  const row = {
    media_id: item.id,
    media_type: item.media_type,
    title: item.title,
    poster_path: item.poster_path,
    stars,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  }
  const others = state.ratings.filter((entry) => !sameTitle(entry, item))
  const withRating = { ...state, ratings: [row, ...others] }
  return markWatchedItem(withRating, item, now)
}

export function recordViewItem(state, item, now) {
  const row = {
    ...baseFields(item),
    viewed_at: now,
  }
  const others = state.history.filter((entry) => !sameTitle(entry, item))
  return { ...state, history: [row, ...others].slice(0, 30) }
}

export function clearHistoryItems(state) {
  return { ...state, history: [] }
}

export function normalizeRow(row) {
  return {
    ...row,
    id: row.media_id,
    name: row.media_type === 'tv' ? row.title : undefined,
    title: row.title,
  }
}
