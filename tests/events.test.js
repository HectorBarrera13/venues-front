import assert from 'node:assert/strict'
import { partnerJwt } from './fixtures/partnerJwt.js'
import { test } from 'node:test'
import process from 'node:process'
import {
  createEventDraftPayload,
  createEventPatchPayload,
  createSalesWindowPayload,
  createVenuePricingPayload,
  EventValidationError,
  formatUsdPrice,
  getSchedulingChecklist,
  isEventLocked,
  parseEventDate,
  thousandthsToUsdInput,
  usdStringToThousandths,
} from '../src/services/eventRegistration.js'
import { EventsApiClient } from '../src/services/EventsApiClient.js'
import { setToken } from '../src/auth/token.js'

const eventId = '6f1c2a9e-3b7d-4c55-9a1e-2d4f8b6c0a11'
const organizerId = '11111111-1111-1111-1111-111111111111'
const venueId = '33333333-3333-3333-3333-333333333333'
const venues = [{ id: venueId, name: 'Arena', ownerId: 'another-partner' }]

const sampleDraftDto = {
  id: eventId,
  version: 1,
  status: 'Draft',
  organizer_id: organizerId,
  name: 'Muse Tour',
  artist: 'Muse',
  tour: 'Will of the People',
  support_acts: ['Royal Blood'],
  event_starts_at: '2099-12-01T20:00:00Z',
  doors_open_at: '2099-12-01T18:30:00Z',
  description: 'One night only',
  poster_url: 'https://cdn.example.com/poster.jpg',
  venue_id: null,
  venue_map_version: null,
  currency: 'USD',
  zones: [],
  sales_window: null,
  published_at: null,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
}

test('draft registration trims text, converts local times to UTC, allows name-only draft and excludes identity/venue', () => {
  const oldTimezone = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    assert.deepEqual(createEventDraftPayload({ name: '  Summer Night  ' }), {
      name: 'Summer Night',
    })

    assert.deepEqual(
      createEventDraftPayload({
        name: ' Muse Tour ',
        artist: ' Muse ',
        tour: ' Will of the People ',
        support_acts: [' Royal Blood ', '  '],
        event_starts_at: '2099-12-01T20:00',
        doors_open_at: '2099-12-01T18:30',
        description: ' One night only ',
        poster_url: ' https://cdn.example.com/poster.jpg ',
        venue_id: venueId,
        organizer_id: 'spoofed',
        role: 'ORGANIZER',
      }),
      {
        name: 'Muse Tour',
        artist: 'Muse',
        tour: 'Will of the People',
        support_acts: ['Royal Blood'],
        event_starts_at: '2099-12-01T20:00:00.000Z',
        doors_open_at: '2099-12-01T18:30:00.000Z',
        description: 'One night only',
        poster_url: 'https://cdn.example.com/poster.jpg',
      },
    )
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ
    else process.env.TZ = oldTimezone
  }
})

test('draft validation enforces backend field limits, https poster URL and doors <= show start', () => {
  assert.throws(
    () => createEventDraftPayload({ name: '   ' }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.name),
  )
  assert.throws(
    () => createEventDraftPayload({ name: 'x'.repeat(201) }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.name),
  )
  assert.equal(createEventDraftPayload({ name: 'é'.repeat(200) }).name.length, 200)

  assert.throws(
    () => createEventDraftPayload({ name: 'Show', artist: 'a'.repeat(201) }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.artist),
  )
  assert.throws(
    () => createEventDraftPayload({ name: 'Show', support_acts: Array.from({ length: 21 }, (_, i) => `Act ${i}`) }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.support_acts),
  )
  assert.throws(
    () => createEventDraftPayload({ name: 'Show', poster_url: 'http://cdn.example.com/p.jpg' }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.poster_url),
  )
  assert.throws(
    () => createEventDraftPayload({
      name: 'Show',
      event_starts_at: '2099-12-01T20:00',
      doors_open_at: '2099-12-01T21:00',
    }),
    (error) => error instanceof EventValidationError && Boolean(error.fields.doors_open_at),
  )
  assert.equal(parseEventDate('2099-12-01'), null)
  assert.equal(parseEventDate('2099-02-30T20:00'), null)
  assert.equal(parseEventDate('2099-12-01T24:00'), null)
})

test('USD thousandths helpers convert without floating-point drift', () => {
  assert.equal(usdStringToThousandths('65'), 65000)
  assert.equal(usdStringToThousandths('65.5'), 65500)
  assert.equal(usdStringToThousandths('19.99'), 19990)
  assert.equal(usdStringToThousandths('0.001'), 1)
  assert.equal(usdStringToThousandths('.50'), 500)
  assert.equal(usdStringToThousandths('0'), null)
  assert.equal(usdStringToThousandths('-10'), null)
  assert.equal(usdStringToThousandths('10.1234'), null)
  assert.equal(usdStringToThousandths('abc'), null)

  assert.equal(thousandthsToUsdInput(65000), '65.00')
  assert.equal(thousandthsToUsdInput(65500), '65.50')
  assert.equal(thousandthsToUsdInput(65505), '65.505')
  assert.equal(thousandthsToUsdInput(null), '')

  assert.equal(formatUsdPrice(65000), '$65.00 USD')
  assert.equal(formatUsdPrice(65505), '$65.505 USD')
  assert.equal(formatUsdPrice(null), 'Sin precio')
})

test('venue pricing payload omits zone names and enforces positive USD prices', () => {
  const payload = createVenuePricingPayload(
    venueId,
    [
      { venue_zone_id: 'z-pit', name: 'Pit', priceInput: '65.00' },
      { venue_zone_id: 'z-upper', name: 'Upper', priceInput: '' },
    ],
    { venues, isScheduled: false },
  )
  assert.deepEqual(payload, {
    venue_id: venueId,
    zones: [{ venue_zone_id: 'z-pit', price: 65000 }],
  })

  assert.throws(
    () => createVenuePricingPayload(
      venueId,
      [{ venue_zone_id: 'z-pit', name: 'Pit', priceInput: '' }],
      { venues, isScheduled: true },
    ),
    (error) => error instanceof EventValidationError && Boolean(error.fields['zone:z-pit']),
  )

  assert.throws(
    () => createVenuePricingPayload(
      venueId,
      [{ venue_zone_id: 'z-pit', name: 'Pit', priceInput: '0' }],
      { venues, isScheduled: false },
    ),
    (error) => error instanceof EventValidationError && Boolean(error.fields['zone:z-pit']),
  )
})

test('sales window payload validates now < starts_at < ends_at <= event_starts_at', () => {
  const oldTimezone = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    const now = Date.parse('2099-01-01T00:00:00Z')
    const showStart = '2099-12-01T20:00:00Z'
    assert.deepEqual(
      createSalesWindowPayload({ starts_at: '2099-06-01T10:00', ends_at: '2099-12-01T18:00' }, showStart, now),
      { starts_at: '2099-06-01T10:00:00.000Z', ends_at: '2099-12-01T18:00:00.000Z' },
    )
    assert.throws(
      () => createSalesWindowPayload({ starts_at: '2099-06-01T10:00', ends_at: '2099-12-01T18:00' }, null, now),
      EventValidationError,
    )
    assert.throws(
      () => createSalesWindowPayload({ starts_at: '2098-12-01T10:00', ends_at: '2099-06-01T10:00' }, showStart, now),
      (error) => error instanceof EventValidationError && Boolean(error.fields.starts_at),
    )
    assert.throws(
      () => createSalesWindowPayload({ starts_at: '2099-06-01T10:00', ends_at: '2099-06-01T10:00' }, showStart, now),
      (error) => error instanceof EventValidationError && Boolean(error.fields.ends_at),
    )
    assert.throws(
      () => createSalesWindowPayload({ starts_at: '2099-06-01T10:00', ends_at: '2099-12-02T10:00' }, showStart, now),
      (error) => error instanceof EventValidationError && Boolean(error.fields.ends_at),
    )
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ
    else process.env.TZ = oldTimezone
  }
})

test('scheduling checklist and lock helpers mirror backend C4/C5 rules', () => {
  const now = Date.parse('2099-01-01T00:00:00Z')
  const readyDraft = {
    ...sampleDraftDto,
    venue_id: venueId,
    venue_map_version: 1,
    zones: [{ venue_zone_id: 'z-1', name: 'Pit', price: 65000 }],
    sales_window: { starts_at: '2099-06-01T10:00:00Z', ends_at: '2099-11-30T10:00:00Z' },
  }
  assert.equal(getSchedulingChecklist(readyDraft, now).ready, true)
  assert.equal(isEventLocked(readyDraft, now), false)

  const unpriced = { ...readyDraft, zones: [{ venue_zone_id: 'z-1', name: 'Pit', price: null }] }
  assert.equal(getSchedulingChecklist(unpriced, now).ready, false)

  const scheduledOpen = {
    ...readyDraft,
    status: 'Scheduled',
    sales_window: { starts_at: '2098-12-01T10:00:00Z', ends_at: '2099-11-30T10:00:00Z' },
  }
  assert.equal(isEventLocked(scheduledOpen, now), true)
  assert.equal(isEventLocked({ ...scheduledOpen, status: 'Draft' }, now), false)
})

test('Events POST sends Idempotency-Key, bearer credential and allowed draft fields only', async (context) => {
  const token = partnerJwt()
  setToken(token)
  const idempotencyKey = '99999999-9999-4999-8999-999999999999'
  const payload = createEventDraftPayload({ name: 'Muse Tour', artist: 'Muse' })
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'http://events.example/api/v1/events')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.equal(options.headers['Idempotency-Key'], idempotencyKey)
    assert.deepEqual(JSON.parse(options.body), payload)
    return Response.json(sampleDraftDto, { status: 201 })
  })
  assert.deepEqual(
    await new EventsApiClient('http://events.example/').createEvent(
      { ...payload, organizer_id: 'spoofed', venue_id: venueId, date: '2099-01-01T00:00:00Z' },
      { idempotencyKey },
    ),
    sampleDraftDto,
  )
  setToken(null)
})

test('API error statuses including 409 and 503 with Retry-After are exposed cleanly', async (context) => {
  for (const status of [400, 401, 403, 409, 422, 500]) {
    context.mock.method(globalThis, 'fetch', async () => new Response('not JSON', { status }))
    await assert.rejects(new EventsApiClient().createEvent({ name: 'Show' }), (error) => error.status === status)
  }
  context.mock.method(globalThis, 'fetch', async () => Response.json(
    { error: 'Service temporarily unavailable' },
    { status: 503, headers: { 'Retry-After': '12' } },
  ))
  await assert.rejects(
    new EventsApiClient().createEvent({ name: 'Show' }),
    (error) => error.status === 503 && error.retryAfter === 12,
  )
  context.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 201 }))
  await assert.rejects(new EventsApiClient().createEvent({ name: 'Show' }), /confirmación inesperada/)
})

test('network errors and request cancellation remain distinct', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => { throw new Error('offline') })
  await assert.rejects(new EventsApiClient().createEvent({ name: 'Show' }), /No fue posible conectar/)
  context.mock.method(globalThis, 'fetch', async () => { throw new DOMException('cancelled', 'AbortError') })
  await assert.rejects(new EventsApiClient().createEvent({ name: 'Show' }), (error) => error.name === 'AbortError')
})

test('patch payload sends only changed fields and explicit null when clearing optional fields', () => {
  const oldTimezone = process.env.TZ
  process.env.TZ = 'UTC'
  try {
    const patch = createEventPatchPayload(
      {
        name: 'Muse Tour',
        artist: 'Muse',
        tour: '',
        support_acts: ['Royal Blood'],
        event_starts_at: '2099-12-01T20:00',
        doors_open_at: '',
        description: 'Updated description',
        poster_url: 'https://cdn.example.com/poster.jpg',
      },
      sampleDraftDto,
    )
    assert.deepEqual(patch, {
      tour: null,
      doors_open_at: null,
      description: 'Updated description',
    })
  } finally {
    if (oldTimezone === undefined) delete process.env.TZ
    else process.env.TZ = oldTimezone
  }
})
