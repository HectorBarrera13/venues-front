import { getEventsToken } from '../auth/token.js'
import { rejectSessionOnUnauthorized } from '../auth/session.js'

const SHOW_DETAIL_FIELDS = [
  'name',
  'artist',
  'tour',
  'support_acts',
  'event_starts_at',
  'doors_open_at',
  'description',
  'poster_url',
]

const VALID_STATUSES = new Set(['Draft', 'Scheduled'])

export class EventApiError extends Error {
  constructor(message, status, { retryAfter = null } = {}) {
    super(message)
    this.name = 'EventApiError'
    this.status = status
    this.retryAfter = retryAfter
  }
}

function readRetryAfter(response) {
  const raw = response.headers?.get?.('retry-after')
  if (!raw) return null
  const seconds = Number(raw)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
}

function isValidEventDto(payload) {
  return Boolean(
    payload
    && typeof payload === 'object'
    && typeof payload.id === 'string' && payload.id
    && Number.isSafeInteger(payload.version) && payload.version >= 1
    && VALID_STATUSES.has(payload.status)
    && typeof payload.organizer_id === 'string' && payload.organizer_id
    && typeof payload.name === 'string'
    && Array.isArray(payload.support_acts)
    && Array.isArray(payload.zones)
    && (payload.venue_id === null || payload.venue_id === undefined || typeof payload.venue_id === 'string'),
  )
}

function isValidMyEventSummary(item) {
  return Boolean(
    item
    && typeof item === 'object'
    && typeof item.id === 'string' && item.id
    && Number.isSafeInteger(item.version) && item.version >= 1
    && VALID_STATUSES.has(item.status)
    && typeof item.name === 'string'
    && (item.venue_id === null || item.venue_id === undefined || typeof item.venue_id === 'string'),
  )
}

function pickShowDetailFields(data, { allowNull = false } = {}) {
  const body = {}
  for (const field of SHOW_DETAIL_FIELDS) {
    if (!Object.hasOwn(data ?? {}, field)) continue
    const value = data[field]
    if (value === undefined) continue
    if (value === null && !allowNull) continue
    body[field] = value
  }
  return body
}

function generateIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16)
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8
    return value.toString(16)
  })
}

function buildFallbackMessage(status, overrides = {}) {
  return overrides[status] ?? {
    400: 'La solicitud contiene datos inválidos.',
    401: 'Tu sesión no es válida o expiró. Inicia sesión de nuevo.',
    403: 'Solo los organizadores pueden administrar eventos.',
    404: 'El evento no existe o pertenece a otro organizador.',
    409: 'Este evento está bloqueado porque su ventana de venta ya comenzó.',
    422: 'Los datos del evento no cumplen con las reglas de validación.',
    503: 'El servicio de eventos no está disponible temporalmente. Inténtalo de nuevo en unos segundos.',
  }[status] ?? 'No pudimos completar la operación. Inténtalo de nuevo.'
}

export class EventsApiClient {
  constructor(baseUrl = import.meta.env?.VITE_EVENTS_API_BASE_URL || '/events-api') {
    this.baseUrl = baseUrl.replace(/\/$/, '')
  }

  async #request(path, { method = 'GET', body, headers = {}, signal, fallbackMessages = {} } = {}) {
    const token = getEventsToken()
    const requestHeaders = {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    }

    let response
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: requestHeaders,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal,
      })
    } catch (error) {
      if (error.name === 'AbortError') throw error
      throw new Error('No fue posible conectar con Events.', { cause: error })
    }

    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      rejectSessionOnUnauthorized(response, token, getEventsToken, signal)
      const retryAfter = response.status === 503 ? readRetryAfter(response) : null
      const message = typeof payload?.error === 'string' && payload.error.trim()
        ? payload.error
        : buildFallbackMessage(response.status, fallbackMessages)
      throw new EventApiError(message, response.status, { retryAfter })
    }

    return { status: response.status, payload }
  }

  async getMyEvents({ page = 1, perPage = 10, status = '', signal } = {}) {
    if (status && !VALID_STATUSES.has(status)) {
      throw new EventApiError('Estado de filtro inválido.', 400)
    }
    const boundedInteger = (value, minimum, maximum, fallback) => Number.isFinite(Number(value))
      ? Math.min(maximum, Math.max(minimum, Math.trunc(Number(value)))) : fallback

    const query = new URLSearchParams({
      page: String(boundedInteger(page, 1, Number.MAX_SAFE_INTEGER, 1)),
      per_page: String(boundedInteger(perPage, 1, 100, 10)),
    })
    if (status) query.set('status', status)

    const { payload } = await this.#request(`/api/v1/events/mine?${query}`, {
      signal,
      fallbackMessages: { 500: 'No pudimos cargar tus eventos.' },
    })

    if (!Array.isArray(payload?.items)
      || !['page', 'per_page', 'total_items', 'total_pages'].every((field) => Number.isSafeInteger(payload[field]))
      || payload.page < 1 || payload.per_page < 1 || payload.per_page > 100
      || payload.total_items < 0 || payload.total_pages < 0
      || !payload.items.every(isValidMyEventSummary)) {
      throw new Error('Events devolvió un listado inesperado.')
    }

    return payload
  }

  async createEvent(data, { idempotencyKey = generateIdempotencyKey(), signal } = {}) {
    if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
      throw new EventApiError('La clave de idempotencia es inválida.', 400)
    }
    const body = pickShowDetailFields(data, { allowNull: false })
    const { status, payload } = await this.#request('/api/v1/events', {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': idempotencyKey.trim() },
      signal,
      fallbackMessages: {
        400: 'Revisa los datos enviados al crear el borrador.',
        403: 'Solo los organizadores pueden crear eventos.',
        422: 'Revisa el nombre, fechas o campos opcionales del borrador.',
      },
    })

    if (status !== 201 || !isValidEventDto(payload)) {
      throw new Error('Events devolvió una confirmación inesperada.')
    }
    return payload
  }

  async getEvent(id, { signal } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new EventApiError('Identificador de evento inválido.', 400)
    }
    const { payload } = await this.#request(`/api/v1/events/${encodeURIComponent(id.trim())}`, {
      signal,
      fallbackMessages: {
        400: 'Identificador de evento inválido.',
        404: 'Evento no encontrado.',
        500: 'No pudimos cargar el evento.',
      },
    })

    if (!isValidEventDto(payload)) {
      throw new Error('Events devolvió un detalle inesperado.')
    }
    return payload
  }

  async updateEvent(id, data, { signal } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new EventApiError('Identificador de evento inválido.', 400)
    }
    const body = pickShowDetailFields(data, { allowNull: true })
    if (Object.keys(body).length === 0) {
      throw new EventApiError('No hay cambios para guardar.', 400)
    }

    const { payload } = await this.#request(`/api/v1/events/${encodeURIComponent(id.trim())}`, {
      method: 'PATCH',
      body,
      signal,
      fallbackMessages: {
        400: 'Revisa los datos enviados para actualizar el evento.',
        403: 'Solo el organizador propietario puede editar este evento.',
        404: 'El evento no existe o fue retirado.',
        422: 'Los cambios no cumplen las reglas del evento.',
      },
    })

    if (!isValidEventDto(payload)) {
      throw new Error('Events devolvió un detalle inesperado.')
    }
    return payload
  }

  async setEventVenue(id, data, { signal } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new EventApiError('Identificador de evento inválido.', 400)
    }
    const zones = Array.isArray(data?.zones)
      ? data.zones.map((zone) => ({
        venue_zone_id: zone.venue_zone_id,
        price: zone.price,
      }))
      : []

    const { payload } = await this.#request(`/api/v1/events/${encodeURIComponent(id.trim())}/venue`, {
      method: 'PUT',
      body: {
        venue_id: data?.venue_id,
        zones,
      },
      signal,
      fallbackMessages: {
        400: 'Revisa el recinto y los precios enviados.',
        404: 'El evento no existe o pertenece a otro organizador.',
        422: 'El recinto, mapa o precios de zona no son válidos.',
      },
    })

    if (!isValidEventDto(payload)) {
      throw new Error('Events devolvió un detalle inesperado.')
    }
    return payload
  }

  async setSalesWindow(id, data, { signal } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new EventApiError('Identificador de evento inválido.', 400)
    }
    const { payload } = await this.#request(`/api/v1/events/${encodeURIComponent(id.trim())}/sales-window`, {
      method: 'PUT',
      body: {
        starts_at: data?.starts_at,
        ends_at: data?.ends_at,
      },
      signal,
      fallbackMessages: {
        400: 'Revisa las fechas enviadas para la ventana de venta.',
        404: 'El evento no existe o pertenece a otro organizador.',
        422: 'La ventana de venta debe abrir en el futuro y cerrar antes del inicio del espectáculo.',
      },
    })

    if (!isValidEventDto(payload)) {
      throw new Error('Events devolvió un detalle inesperado.')
    }
    return payload
  }

  async scheduleEvent(id, { signal } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new EventApiError('Identificador de evento inválido.', 400)
    }
    const { payload } = await this.#request(`/api/v1/events/${encodeURIComponent(id.trim())}/schedule`, {
      method: 'POST',
      signal,
      fallbackMessages: {
        404: 'El evento no existe o pertenece a otro organizador.',
        422: 'El evento aún no cumple todos los requisitos para programarse.',
      },
    })

    if (!isValidEventDto(payload)) {
      throw new Error('Events devolvió un detalle inesperado.')
    }
    return payload
  }
}

export default new EventsApiClient()
