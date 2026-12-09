import assert from 'node:assert/strict'
import { partnerJwt } from './fixtures/partnerJwt.js'
import { test } from 'node:test'
import process from 'node:process'
import { EventsApiClient } from '../src/services/EventsApiClient.js'
import { setToken } from '../src/auth/token.js'
import { formatDatetimeForInput } from '../src/domains/events/edit/useEventEdit.js'
import { canManageEvent } from '../src/auth/access.js'
import {
  createEventPatchPayload,
  EventValidationError,
} from '../src/services/eventRegistration.js'

const eventId = '22222222-3333-4444-5555-666666666666'
const organizerId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const otherOrganizerId = 'ffffffff-bbbb-cccc-dddd-eeeeeeeeeeee'
const venueId = '77777777-8888-9999-aaaa-bbbbbbbbbbbb'

const sampleEventDto = {
  id: eventId,
  version: 2,
  status: 'Draft',
  organizer_id: organizerId,
  name: 'Concierto Acústico',
  artist: 'Guitarrista',
  tour: 'Gira 2099',
  support_acts: ['Invitado A'],
  event_starts_at: '2099-11-15T19:30:00Z',
  doors_open_at: '2099-11-15T18:00:00Z',
  description: 'Show íntimo',
  poster_url: null,
  venue_id: venueId,
  venue_map_version: 1,
  currency: 'USD',
  zones: [{ venue_zone_id: 'z-pit', name: 'Pit', price: 65000 }],
  sales_window: {
    starts_at: '2099-10-01T10:00:00Z',
    ends_at: '2099-11-15T18:00:00Z',
  },
  published_at: null,
  created_at: '2026-04-01T12:00:00Z',
  updated_at: '2026-04-01T12:00:00Z',
}

test('updateEvent sends PATCH with bearer token, explicit nulls and no unknown fields', async (context) => {
  const token = partnerJwt()
  setToken(token)

  const patch = { name: 'Concierto Renovado', tour: null }
  const updatedDto = { ...sampleEventDto, version: 3, name: 'Concierto Renovado', tour: null }

  context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `http://events.example/api/v1/events/${eventId}`)
    assert.equal(options.method, 'PATCH')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.equal(options.headers.Accept, 'application/json')
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.deepEqual(JSON.parse(options.body), patch)
    return Response.json(updatedDto, { status: 200 })
  })

  const client = new EventsApiClient('http://events.example')
  const result = await client.updateEvent(eventId, { ...patch, venue_id: venueId, date: '2099-01-01T00:00:00Z' })
  assert.deepEqual(result, updatedDto)

  setToken(null)
})

test('setEventVenue sends PUT /venue with only venue_id and zone prices (no zone names)', async (context) => {
  const token = partnerJwt()
  setToken(token)

  context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `http://events.example/api/v1/events/${eventId}/venue`)
    assert.equal(options.method, 'PUT')
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.deepEqual(JSON.parse(options.body), {
      venue_id: venueId,
      zones: [{ venue_zone_id: 'z-pit', price: 65000 }],
    })
    return Response.json(sampleEventDto, { status: 200 })
  })

  const client = new EventsApiClient('http://events.example')
  const result = await client.setEventVenue(eventId, {
    venue_id: venueId,
    zones: [{ venue_zone_id: 'z-pit', name: 'MUST NOT SEND', price: 65000 }],
  })
  assert.deepEqual(result, sampleEventDto)

  setToken(null)
})

test('setSalesWindow sends PUT /sales-window with starts_at and ends_at', async (context) => {
  const token = partnerJwt()
  setToken(token)
  const payload = {
    starts_at: '2099-10-01T10:00:00Z',
    ends_at: '2099-11-15T18:00:00Z',
  }

  context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, `http://events.example/api/v1/events/${eventId}/sales-window`)
    assert.equal(options.method, 'PUT')
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.deepEqual(JSON.parse(options.body), payload)
    return Response.json(sampleEventDto, { status: 200 })
  })

  const client = new EventsApiClient('http://events.example')
  assert.deepEqual(await client.setSalesWindow(eventId, payload), sampleEventDto)

  setToken(null)
})

test('updateEvent validates event ID and rejects empty patch bodies', async (context) => {
  const client = new EventsApiClient('http://events.example')
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => {
    throw new Error('should not be called')
  })

  for (const invalidId of ['', '   ', null, undefined, 42]) {
    await assert.rejects(
      client.updateEvent(invalidId, { name: 'Show' }),
      (error) => error.status === 400 && error.message.includes('inválido'),
    )
  }
  await assert.rejects(
    client.updateEvent(eventId, {}),
    (error) => error.status === 400 && error.message.includes('cambios'),
  )
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('updateEvent propagates HTTP error status codes including 409 locked', async (context) => {
  const client = new EventsApiClient('http://events.example')

  context.mock.method(globalThis, 'fetch', async () => {
    return Response.json({ error: 'Event locked: its sales have opened' }, { status: 409 })
  })
  await assert.rejects(
    client.updateEvent(eventId, { name: 'New' }),
    (error) => error.status === 409 && error.message.includes('locked'),
  )

  context.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }))
  await assert.rejects(
    client.updateEvent(eventId, { name: 'New' }),
    (error) => error.status === 404 && error.message.includes('no existe o fue retirado'),
  )

  context.mock.method(globalThis, 'fetch', async () => {
    return Response.json({ error: 'doors_open_at must not be later than event_starts_at' }, { status: 422 })
  })
  await assert.rejects(
    client.updateEvent(eventId, { name: 'New' }),
    (error) => error.status === 422 && error.message.includes('doors_open_at'),
  )
})

test('updateEvent differentiates network failure from cancellation', async (context) => {
  const client = new EventsApiClient('http://events.example')

  context.mock.method(globalThis, 'fetch', async () => {
    throw new Error('network down')
  })
  await assert.rejects(
    client.updateEvent(eventId, { name: 'New' }),
    (error) => error.message.includes('No fue posible conectar con Events.'),
  )

  context.mock.method(globalThis, 'fetch', async () => {
    throw new DOMException('aborted', 'AbortError')
  })
  await assert.rejects(
    client.updateEvent(eventId, { name: 'New' }),
    (error) => error.name === 'AbortError',
  )
})

test('formatDatetimeForInput correctly formats ISO dates to local input string without shifts', () => {
  const oldTimezone = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    assert.equal(formatDatetimeForInput('2099-08-20T20:30:00.000Z'), '2099-08-20T20:30')
    assert.equal(formatDatetimeForInput(''), '')
    assert.equal(formatDatetimeForInput(null), '')
    assert.equal(formatDatetimeForInput('invalid-date'), '')
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ
    else process.env.TZ = oldTimezone
  }
})

test('canManageEvent restricts editing to the owning organizer', () => {
  const ownerSession = { role: 'ORGANIZER', userId: organizerId }
  const otherSession = { role: 'ORGANIZER', userId: otherOrganizerId }
  const venueOwnerSession = { role: 'VENUE_OWNER', userId: organizerId }
  const event = { id: eventId, organizer_id: organizerId }

  assert.equal(canManageEvent(ownerSession, event), true)
  assert.equal(canManageEvent(otherSession, event), false)
  assert.equal(canManageEvent(venueOwnerSession, event), false)
  assert.equal(canManageEvent(null, event), false)
  assert.equal(canManageEvent(ownerSession, null), false)
})

test('patch validation prevents clearing required fields on Scheduled events and moving show before sales end', () => {
  const oldTimezone = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    const scheduled = { ...sampleEventDto, status: 'Scheduled' }
    assert.throws(
      () => createEventPatchPayload({
        name: scheduled.name,
        artist: '',
        tour: '',
        support_acts: [],
        event_starts_at: '2099-11-15T19:30',
        doors_open_at: '',
        description: '',
        poster_url: '',
      }, scheduled),
      (error) => error instanceof EventValidationError && Boolean(error.fields.artist),
    )

    assert.throws(
      () => createEventPatchPayload({
        name: scheduled.name,
        artist: scheduled.artist,
        tour: '',
        support_acts: [],
        event_starts_at: '2099-11-15T17:00',
        doors_open_at: '',
        description: '',
        poster_url: '',
      }, scheduled),
      (error) => error instanceof EventValidationError && Boolean(error.fields.event_starts_at),
    )
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ
    else process.env.TZ = oldTimezone
  }
})
