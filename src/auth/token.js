import { DEMO_TOKEN_STORAGE_KEY, TOKEN_STORAGE_KEY } from './constants.js'
import { isDemoAuth } from './config.js'
import { isVenueCredential } from './venueCredential.js'

export const VENUE_TOKEN_STORAGE_KEY = 'ds-aster.venue-access-token'
export const SIGNED_OUT_STORAGE_KEY = 'ds-aster.signed-out'

const normalize = (token) => typeof token === 'string' && token.trim() ? token.trim() : null

// A factory keeps storage/development sources explicit and independently testable.
export function createTokenStore({ demo = false, readDevToken = () => import.meta.env?.VITE_DEV_TOKEN } = {}) {
  const storageKey = demo ? DEMO_TOKEN_STORAGE_KEY : TOKEN_STORAGE_KEY
  let tokenInMemory
  let venueTokenInMemory
  const listeners = new Set()

  function read(key) {
    try { return window.localStorage.getItem(key) } catch { return null }
  }

  function write(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, value)
    } catch { /* In-memory sessions still work with blocked browser storage. */ }
  }

  function getToken() {
    if (tokenInMemory !== undefined) return tokenInMemory
    const storedToken = normalize(read(storageKey))
    if (!demo) return storedToken
    if (read(SIGNED_OUT_STORAGE_KEY) === '1') return null
    return storedToken ?? normalize(readDevToken())
  }

  function setToken(token) {
    const nextToken = normalize(token)
    if (nextToken === tokenInMemory) return
    tokenInMemory = nextToken
    listeners.forEach((listener) => listener())
  }

  // Used only during an explicit login, including after a persisted sign-out.
  function getConfiguredVenueToken() {
    const token = getToken()
    if (!demo) return isVenueCredential(token) ? token : null
    return [token, venueTokenInMemory, read(VENUE_TOKEN_STORAGE_KEY), normalize(readDevToken())]
      .find(isVenueCredential) ?? null
  }

  function getVenueToken() {
    if (!getToken()) return null
    return getConfiguredVenueToken()
  }

  function persistToken(token) {
    const nextToken = normalize(token)
    if (!demo) {
      write(storageKey, nextToken)
      setToken(nextToken)
      return
    }
    const currentVenue = getConfiguredVenueToken()
    if (nextToken) {
      const venueToken = isVenueCredential(nextToken) ? nextToken : currentVenue
      venueTokenInMemory = venueToken
      write(VENUE_TOKEN_STORAGE_KEY, venueToken)
      write(SIGNED_OUT_STORAGE_KEY, null)
    } else {
      venueTokenInMemory = null
      write(VENUE_TOKEN_STORAGE_KEY, null)
      write(SIGNED_OUT_STORAGE_KEY, '1')
    }
    write(storageKey, nextToken)
    setToken(nextToken)
  }

  function subscribeToToken(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { getToken, setToken, persistToken, subscribeToToken, getVenueToken, getConfiguredVenueToken }
}

const store = createTokenStore({ demo: isDemoAuth })
export const { getToken, setToken, persistToken, subscribeToToken, getVenueToken, getConfiguredVenueToken } = store
// Demo Events expects the organizer fixture, while live clients share the JWT.
export const getEventsToken = isDemoAuth ? getToken : getVenueToken
