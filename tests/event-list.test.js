import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventsApiClient } from '../src/services/EventsApiClient.js'
import { setToken } from '../src/auth/token.js'
import { partnerJwt } from './fixtures/partnerJwt.js'

const organizerId = '11111111-1111-1111-1111-111111111111'
const item = {
  id: '6f1c2a9e-3b7d-4c55-9a1e-2d4f8b6c0a11',
  version: 2,
  status: 'Draft',
  name: 'Concert',
  artist: null,
  event_starts_at: null,
  venue_id: null,
  poster_url: null,
  sales_window: null,
  published_at: null,
  updated_at: '2026-12-01T12:00:00Z',
}
const page = { items: [item], page: 2, per_page: 10, total_items: 11, total_pages: 2 }

test('getMyEvents calls /api/v1/events/mine with pagination, optional status filter and bearer token', async (context) => {
  const token = partnerJwt('ORGANIZER', organizerId)
  setToken(token)
  const controller = new AbortController()
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    const parsed = new URL(url)
    assert.equal(parsed.pathname, '/api/v1/events/mine')
    assert.equal(parsed.searchParams.get('organizer_id'), null)
    assert.equal(parsed.searchParams.get('page'), '2')
    assert.equal(parsed.searchParams.get('per_page'), '10')
    assert.equal(parsed.searchParams.get('status'), 'Draft')
    assert.equal(options.headers.Authorization, `Bearer ${token}`)
    assert.equal(options.signal, controller.signal)
    return Response.json(page)
  })
  assert.deepEqual(
    await new EventsApiClient('http://events.example').getMyEvents({ page: 2, status: 'Draft', signal: controller.signal }),
    page,
  )
  setToken(null)
})

test('getMyEvents rejects invalid status filters before making a request', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => { throw new Error('must not run') })
  await assert.rejects(
    new EventsApiClient('http://events.example').getMyEvents({ status: 'Published' }),
    (error) => error.status === 400,
  )
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('pagination clamps values and accepts an empty catalogue', async (context) => {
  context.mock.method(globalThis, 'fetch', async (url) => {
    const query = new URL(url).searchParams
    assert.equal(query.get('page'), '1')
    assert.equal(query.get('per_page'), '100')
    assert.equal(query.get('status'), null)
    return Response.json({ items: [], page: 1, per_page: 100, total_items: 0, total_pages: 0 })
  })
  const result = await new EventsApiClient('http://events.example').getMyEvents({ page: -2, perPage: 1000 })
  assert.deepEqual(result.items, [])
})

test('malformed responses are rejected cleanly', async (context) => {
  for (const payload of [
    {},
    { ...page, total_pages: -1 },
    { ...page, items: [{ ...item, status: 'Unknown' }] },
    { ...page, items: [{ ...item, version: 0 }] },
  ]) {
    context.mock.method(globalThis, 'fetch', async () => Response.json(payload))
    await assert.rejects(new EventsApiClient().getMyEvents(), /listado inesperado/)
  }
})

test('listing propagates error statuses, network errors, and cancellation', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response('not JSON', { status: 500 }))
  await assert.rejects(new EventsApiClient().getMyEvents(), (error) => error.status === 500)
  context.mock.method(globalThis, 'fetch', async () => { throw new Error('offline') })
  await assert.rejects(new EventsApiClient().getMyEvents(), /conectar con Events/)
  context.mock.method(globalThis, 'fetch', async () => { throw new DOMException('cancelled', 'AbortError') })
  await assert.rejects(new EventsApiClient().getMyEvents(), (error) => error.name === 'AbortError')
})
