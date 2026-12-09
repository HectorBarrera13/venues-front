const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NIL_UUID = '00000000-0000-0000-0000-000000000000'

export const EVENT_LIMITS = Object.freeze({
  NAME_MAX: 200,
  ARTIST_MAX: 200,
  TOUR_MAX: 200,
  SUPPORT_ACTS_MAX: 20,
  SUPPORT_ACT_MAX: 200,
  DESCRIPTION_MAX: 5000,
  POSTER_URL_MAX: 2048,
})

export class EventValidationError extends Error {
  constructor(fields, message = 'Revisa los datos del evento.') {
    super(message)
    this.fields = fields
  }
}

function charLength(value) {
  return [...value].length
}

export function isValidUuid(value) {
  return typeof value === 'string' && UUID.test(value) && value !== NIL_UUID
}

export function parseEventDate(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const [year, month, day, hour, minute] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day, hour, minute)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day
    || date.getHours() !== hour || date.getMinutes() !== minute) return null
  return date
}

export function formatDatetimeForInput(isoDateString) {
  if (!isoDateString) return ''
  const date = new Date(isoDateString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function lockMeridiemSpace(text) {
  return text.replace(/\s+([ap]\.\s*m\.?)/gi, '\u00A0$1')
}

export function formatEventDate(isoDateString, { dateStyle = 'medium', timeStyle = 'short' } = {}) {
  if (!isoDateString || Number.isNaN(Date.parse(isoDateString))) return ''
  const formatted = new Date(isoDateString).toLocaleString('es-MX', { dateStyle, timeStyle })
  return lockMeridiemSpace(formatted)
}

export function formatLocalDatePreview(localInputValue) {
  const parsed = parseEventDate(localInputValue)
  if (!parsed) return ''
  const formatted = parsed.toLocaleString('es-MX', { dateStyle: 'full', timeStyle: 'short' })
  return lockMeridiemSpace(formatted)
}

export function formatBrowserTimezoneLabel(date = new Date()) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  const hours = Math.floor(abs / 60)
  const mins = abs % 60
  const offset = mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`
  return `${tz} (${offset})`
}

export function usdStringToThousandths(raw) {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null
    return usdStringToThousandths(String(raw))
  }
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const match = /^(\d+)(?:\.(\d{1,3}))?$|^\.(\d{1,3})$/.exec(trimmed)
  if (!match) return null
  const whole = match[1] ? Number(match[1]) : 0
  const fracRaw = match[2] ?? match[3] ?? ''
  const frac = Number(fracRaw.padEnd(3, '0'))
  const total = whole * 1000 + frac
  if (!Number.isSafeInteger(total) || total <= 0) return null
  return total
}

export function thousandthsToUsdInput(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return ''
  const whole = Math.floor(amount / 1000)
  const remainder = amount % 1000
  const millis = String(remainder).padStart(3, '0')
  return millis.endsWith('0') ? `${whole}.${millis.slice(0, 2)}` : `${whole}.${millis}`
}

export function formatUsdPrice(amount, currency = 'USD') {
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'Sin precio'
  const whole = Math.floor(amount / 1000)
  const remainder = amount % 1000
  const millis = String(remainder).padStart(3, '0')
  const decimals = millis.endsWith('0') ? millis.slice(0, 2) : millis
  return `$${whole.toLocaleString('en-US')}.${decimals} ${currency || 'USD'}`
}

function validateOptionalText(value, max, label, fields, key) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (charLength(trimmed) > max) {
    fields[key] = `${label} no puede superar ${max} caracteres.`
    return null
  }
  return trimmed
}

function validateSupportActs(rawActs, fields) {
  const list = Array.isArray(rawActs) ? rawActs : []
  const cleaned = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)

  if (cleaned.length > EVENT_LIMITS.SUPPORT_ACTS_MAX) {
    fields.support_acts = `Puedes agregar como máximo ${EVENT_LIMITS.SUPPORT_ACTS_MAX} artistas invitados.`
    return []
  }

  for (const act of cleaned) {
    if (charLength(act) > EVENT_LIMITS.SUPPORT_ACT_MAX) {
      fields.support_acts = `Cada artista invitado debe tener máximo ${EVENT_LIMITS.SUPPORT_ACT_MAX} caracteres.`
      return []
    }
  }

  return cleaned
}

function validatePosterUrl(rawUrl, fields) {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  if (charLength(trimmed) > EVENT_LIMITS.POSTER_URL_MAX) {
    fields.poster_url = `La URL del póster no puede superar ${EVENT_LIMITS.POSTER_URL_MAX} caracteres.`
    return null
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      fields.poster_url = 'La URL del póster debe ser una dirección absoluta con https://.'
      return null
    }
  } catch {
    fields.poster_url = 'La URL del póster debe ser una dirección absoluta con https://.'
    return null
  }
  return trimmed
}

function arraysEqual(left = [], right = []) {
  if (left.length !== right.length) return false
  return left.every((value, index) => value === right[index])
}

function sameInstant(leftIso, rightIso) {
  if (!leftIso && !rightIso) return true
  if (!leftIso || !rightIso) return false
  return Date.parse(leftIso) === Date.parse(rightIso)
}

export function createEventDraftPayload(form = {}) {
  const fields = {}
  const name = typeof form.name === 'string' ? form.name.trim() : ''
  if (!name) fields.name = 'El nombre es obligatorio.'
  else if (charLength(name) > EVENT_LIMITS.NAME_MAX) {
    fields.name = `El nombre no puede superar ${EVENT_LIMITS.NAME_MAX} caracteres.`
  }

  const artist = validateOptionalText(form.artist, EVENT_LIMITS.ARTIST_MAX, 'El artista', fields, 'artist')
  const tour = validateOptionalText(form.tour, EVENT_LIMITS.TOUR_MAX, 'La gira', fields, 'tour')
  const supportActs = validateSupportActs(form.support_acts, fields)
  const description = validateOptionalText(form.description, EVENT_LIMITS.DESCRIPTION_MAX, 'La descripción', fields, 'description')
  const posterUrl = validatePosterUrl(form.poster_url, fields)

  let eventStartsDate = null
  if (typeof form.event_starts_at === 'string' && form.event_starts_at.trim()) {
    eventStartsDate = parseEventDate(form.event_starts_at.trim())
    if (!eventStartsDate) fields.event_starts_at = 'Introduce una fecha y hora de inicio válidas.'
  }

  let doorsOpenDate = null
  if (typeof form.doors_open_at === 'string' && form.doors_open_at.trim()) {
    doorsOpenDate = parseEventDate(form.doors_open_at.trim())
    if (!doorsOpenDate) fields.doors_open_at = 'Introduce una fecha y hora válidas para la apertura de puertas.'
  }

  if (doorsOpenDate && eventStartsDate && doorsOpenDate.getTime() > eventStartsDate.getTime()) {
    fields.doors_open_at = 'La apertura de puertas no puede ser posterior al inicio del espectáculo.'
  }

  if (Object.keys(fields).length) throw new EventValidationError(fields)

  const payload = { name }
  if (artist) payload.artist = artist
  if (tour) payload.tour = tour
  if (supportActs.length > 0) payload.support_acts = supportActs
  if (eventStartsDate) payload.event_starts_at = eventStartsDate.toISOString()
  if (doorsOpenDate) payload.doors_open_at = doorsOpenDate.toISOString()
  if (description) payload.description = description
  if (posterUrl) payload.poster_url = posterUrl
  return payload
}

export function createEventPatchPayload(form = {}, originalEvent = {}) {
  const fields = {}
  const isScheduled = originalEvent?.status === 'Scheduled'

  const name = typeof form.name === 'string' ? form.name.trim() : ''
  if (!name) fields.name = 'El nombre es obligatorio.'
  else if (charLength(name) > EVENT_LIMITS.NAME_MAX) {
    fields.name = `El nombre no puede superar ${EVENT_LIMITS.NAME_MAX} caracteres.`
  }

  const artist = validateOptionalText(form.artist, EVENT_LIMITS.ARTIST_MAX, 'El artista', fields, 'artist')
  if (isScheduled && !artist && !fields.artist) {
    fields.artist = 'Un evento programado debe mantener un artista principal.'
  }

  const tour = validateOptionalText(form.tour, EVENT_LIMITS.TOUR_MAX, 'La gira', fields, 'tour')
  const supportActs = validateSupportActs(form.support_acts, fields)
  const description = validateOptionalText(form.description, EVENT_LIMITS.DESCRIPTION_MAX, 'La descripción', fields, 'description')
  const posterUrl = validatePosterUrl(form.poster_url, fields)

  let eventStartsDate = null
  const rawStarts = typeof form.event_starts_at === 'string' ? form.event_starts_at.trim() : ''
  if (rawStarts) {
    eventStartsDate = parseEventDate(rawStarts)
    if (!eventStartsDate) fields.event_starts_at = 'Introduce una fecha y hora de inicio válidas.'
  } else if (isScheduled) {
    fields.event_starts_at = 'Un evento programado debe mantener su fecha y hora de inicio.'
  }

  let doorsOpenDate = null
  const rawDoors = typeof form.doors_open_at === 'string' ? form.doors_open_at.trim() : ''
  if (rawDoors) {
    doorsOpenDate = parseEventDate(rawDoors)
    if (!doorsOpenDate) fields.doors_open_at = 'Introduce una fecha y hora válidas para la apertura de puertas.'
  }

  if (doorsOpenDate && eventStartsDate && doorsOpenDate.getTime() > eventStartsDate.getTime()) {
    fields.doors_open_at = 'La apertura de puertas no puede ser posterior al inicio del espectáculo.'
  }

  const saleEndsMs = originalEvent?.sales_window?.ends_at ? Date.parse(originalEvent.sales_window.ends_at) : Number.NaN
  if (eventStartsDate && Number.isFinite(saleEndsMs) && eventStartsDate.getTime() < saleEndsMs) {
    fields.event_starts_at = 'El inicio del espectáculo no puede ser anterior al cierre de la ventana de venta.'
  }

  if (Object.keys(fields).length) throw new EventValidationError(fields)

  const patch = {}
  if (name !== (originalEvent?.name ?? '')) patch.name = name

  const prevArtist = originalEvent?.artist ?? null
  if (artist !== prevArtist) patch.artist = artist

  const prevTour = originalEvent?.tour ?? null
  if (tour !== prevTour) patch.tour = tour

  const prevSupportActs = Array.isArray(originalEvent?.support_acts) ? originalEvent.support_acts : []
  if (!arraysEqual(supportActs, prevSupportActs)) patch.support_acts = supportActs

  const nextStartsIso = eventStartsDate ? eventStartsDate.toISOString() : null
  const prevStartsIso = originalEvent?.event_starts_at ?? null
  if (!sameInstant(nextStartsIso, prevStartsIso)) patch.event_starts_at = nextStartsIso

  const nextDoorsIso = doorsOpenDate ? doorsOpenDate.toISOString() : null
  const prevDoorsIso = originalEvent?.doors_open_at ?? null
  if (!sameInstant(nextDoorsIso, prevDoorsIso)) patch.doors_open_at = nextDoorsIso

  const prevDescription = originalEvent?.description ?? null
  if (description !== prevDescription) patch.description = description

  const prevPosterUrl = originalEvent?.poster_url ?? null
  if (posterUrl !== prevPosterUrl) patch.poster_url = posterUrl

  if (Object.keys(patch).length === 0) {
    throw new EventValidationError({}, 'No hay cambios en los detalles del espectáculo para guardar.')
  }

  return patch
}

export function createVenuePricingPayload(venueId, zoneEntries = [], { venues = [], isScheduled = false } = {}) {
  const fields = {}
  const trimmedVenueId = typeof venueId === 'string' ? venueId.trim() : ''

  if (!trimmedVenueId || (venues.length > 0 && !venues.some((venue) => venue.id === trimmedVenueId))) {
    fields.venue_id = 'Selecciona un recinto del catálogo.'
  } else if (!isValidUuid(trimmedVenueId)) {
    fields.venue_id = 'Este recinto no tiene un identificador compatible con Events.'
  }

  const zones = []
  if (isScheduled && zoneEntries.length === 0) {
    fields.zones = 'El recinto seleccionado no tiene zonas disponibles para fijar precios.'
  }

  for (const entry of zoneEntries) {
    const zoneId = typeof entry?.venue_zone_id === 'string' ? entry.venue_zone_id.trim() : ''
    if (!zoneId) continue
    const rawPrice = typeof entry?.priceInput === 'string' ? entry.priceInput.trim() : ''
    if (!rawPrice) {
      if (isScheduled) {
        fields[`zone:${zoneId}`] = 'Todas las zonas deben tener un precio en un evento programado.'
      }
      continue
    }
    const price = usdStringToThousandths(rawPrice)
    if (!price) {
      fields[`zone:${zoneId}`] = 'Introduce un precio válido en USD mayor a 0 (máximo 3 decimales).'
      continue
    }
    zones.push({ venue_zone_id: zoneId, price })
  }

  if (Object.keys(fields).length) {
    throw new EventValidationError(fields, 'Revisa el recinto y los precios de las zonas.')
  }

  return { venue_id: trimmedVenueId, zones }
}

export function createSalesWindowPayload(form = {}, eventStartsAt = null, now = Date.now()) {
  const fields = {}
  const showStartMs = eventStartsAt ? Date.parse(eventStartsAt) : Number.NaN
  if (!Number.isFinite(showStartMs)) {
    throw new EventValidationError(
      { starts_at: 'Define primero la fecha y hora de inicio del espectáculo.' },
      'Debes guardar la fecha y hora de inicio del espectáculo antes de configurar la ventana de venta.',
    )
  }

  const startsDate = parseEventDate(typeof form.starts_at === 'string' ? form.starts_at.trim() : '')
  if (!startsDate) fields.starts_at = 'Introduce una fecha y hora válidas de inicio de venta.'
  else if (startsDate.getTime() <= now) fields.starts_at = 'El inicio de venta debe estar en el futuro.'

  const endsDate = parseEventDate(typeof form.ends_at === 'string' ? form.ends_at.trim() : '')
  if (!endsDate) fields.ends_at = 'Introduce una fecha y hora válidas de cierre de venta.'
  else if (startsDate && endsDate.getTime() <= startsDate.getTime()) {
    fields.ends_at = 'El cierre de venta debe ser posterior al inicio de venta.'
  } else if (endsDate.getTime() > showStartMs) {
    fields.ends_at = 'El cierre de venta no puede ser posterior al inicio del espectáculo.'
  }

  if (Object.keys(fields).length) {
    throw new EventValidationError(fields, 'Revisa las fechas de la ventana de venta.')
  }

  return {
    starts_at: startsDate.toISOString(),
    ends_at: endsDate.toISOString(),
  }
}

export function isEventLocked(event, now = Date.now()) {
  if (!event || event.status !== 'Scheduled') return false
  const startsAt = event.sales_window?.starts_at
  if (!startsAt) return false
  const startsMs = Date.parse(startsAt)
  return Number.isFinite(startsMs) && startsMs <= now
}

export function getSchedulingChecklist(event, now = Date.now()) {
  const hasArtist = typeof event?.artist === 'string' && event.artist.trim().length > 0
  const hasShowStart = Boolean(event?.event_starts_at && Number.isFinite(Date.parse(event.event_starts_at)))
  const hasVenue = Boolean(event?.venue_id)
  const zones = Array.isArray(event?.zones) ? event.zones : []
  const hasZones = zones.length > 0
  const allZonesPriced = hasZones && zones.every((zone) => Number.isSafeInteger(zone?.price) && zone.price > 0)
  const hasSalesWindow = Boolean(
    event?.sales_window?.starts_at
    && event?.sales_window?.ends_at
    && Number.isFinite(Date.parse(event.sales_window.starts_at))
    && Number.isFinite(Date.parse(event.sales_window.ends_at)),
  )
  const salesWindowFuture = hasSalesWindow && Date.parse(event.sales_window.starts_at) > now

  const items = [
    { key: 'artist', label: 'Artista principal definido', ok: hasArtist },
    { key: 'event_starts_at', label: 'Fecha y hora de inicio del espectáculo definidas', ok: hasShowStart },
    { key: 'venue_id', label: 'Recinto asignado', ok: hasVenue },
    { key: 'zones_present', label: 'El recinto tiene zonas en su mapa', ok: hasZones },
    { key: 'zones_priced', label: 'Todas las zonas tienen un precio en USD', ok: allZonesPriced },
    { key: 'sales_window', label: 'Ventana de venta configurada', ok: hasSalesWindow },
    { key: 'sales_window_future', label: 'El inicio de venta aún está en el futuro', ok: salesWindowFuture },
  ]

  return {
    ready: items.every((item) => item.ok),
    items,
  }
}

// Keep backward-compatible name for any direct callers during transition.
export const createEventPayload = createEventDraftPayload
