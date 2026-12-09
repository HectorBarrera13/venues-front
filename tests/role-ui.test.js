/* global global */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { Buffer } from 'node:buffer'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformWithOxc } from 'vite'
import { partnerJwt } from './fixtures/partnerJwt.js'
import { persistToken } from '../src/auth/token.js'

// Compile the actual JSX components using the project's existing Vite compiler.
// Absolute imports let Node evaluate the result without writing generated files.
const require = createRequire(import.meta.url)
async function compileComponent(url) {
  const { code } = await transformWithOxc(await readFile(url, 'utf8'), url.pathname, {
    jsx: { runtime: 'automatic' },
  })
  let resolved = code
  for (const match of code.matchAll(/from (['"])([^'"]+)\1/g)) {
    const specifier = match[2]
    let target
    if (specifier.startsWith('.')) {
      const dependency = new URL(specifier, url)
      target = dependency.pathname.endsWith('.jsx') ? await compileComponent(dependency) : dependency.href
    } else target = pathToFileURL(require.resolve(specifier)).href
    resolved = resolved.replace(match[0], `from ${JSON.stringify(target)}`)
  }
  return `data:text/javascript;base64,${Buffer.from(resolved).toString('base64')}`
}

async function loadComponent(name) {
  return (await import(await compileComponent(new URL(`../src/components/${name}.jsx`, import.meta.url)))).default
}

async function loadDomainComponent(relativePath) {
  return (await import(await compileComponent(new URL(`../src/domains/${relativePath}.jsx`, import.meta.url)))).default
}

global.window = { localStorage: { setItem() {}, removeItem() {}, getItem() { return null } } }
const Header = await loadComponent('Header')
const VenueCard = await loadComponent('VenueCard')
const EventRegisterForm = await loadComponent('EventRegisterForm')
const PartnerRegister = await loadComponent('PartnerRegister')
const PartnerSignIn = await loadComponent('PartnerSignIn')
const OrganizerEventList = await loadComponent('OrganizerEventList')
const EventDetailView = await loadDomainComponent('events/detail/EventDetailView')
const EventEditForm = await loadDomainComponent('events/edit/EventEditForm')
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props))

test('event list renders metadata, venue names, status filter, pagination and detail/edit links', () => {
  const props = {
    events: [{
      id: 'event-a',
      version: 2,
      name: 'Muse Tour',
      artist: 'Muse',
      status: 'Scheduled',
      venue_id: 'venue-a',
      event_starts_at: '2099-12-01T20:00:00Z',
      sales_window: { starts_at: '2099-10-01T10:00:00Z', ends_at: '2099-12-01T18:00:00Z' },
      published_at: '2099-09-21T10:00:00Z',
    }],
    venues: [{ id: 'venue-a', name: 'Arena A' }],
    page: 2,
    totalPages: 3,
    totalItems: 25,
    statusFilter: '',
    onStatusFilterChange() {},
  }
  const html = render(OrganizerEventList, props)
  for (const text of ['Muse Tour', 'Muse', 'Programado', 'Publicado', 'Arena A', 'Página 2 de 3', '25 eventos']) assert.ok(html.includes(text))
  assert.match(html, /dateTime="2099-12-01T20:00:00Z"/)
  assert.match(html, /href="\/events\/event-a"/)
  assert.match(html, /href="\/events\/event-a\/edit"/)
  assert.match(html, /href="\/events\/register"/)
  assert.match(html, /Filtrar por estado/)
  assert.match(html, /aria-pressed="true">Todos/)
  assert.doesNotMatch(html, /disabled=""/)
  const firstPage = render(OrganizerEventList, { ...props, page: 1 })
  assert.match(firstPage, /disabled="">Anterior/)
  const lastPage = render(OrganizerEventList, { ...props, page: 3 })
  assert.match(lastPage, /disabled="">Siguiente/)
})

test('list handles loading, failure, empty, unassigned venue and missing venue states independently', () => {
  assert.match(render(OrganizerEventList, { loading: true }), /Cargando eventos/)
  assert.match(render(OrganizerEventList, { error: 'Offline' }), /Reintentar/)
  assert.match(render(OrganizerEventList), /Aún no tienes eventos/)
  const props = {
    events: [
      { id: 'event-a', version: 1, name: 'Concert', status: 'Scheduled', venue_id: 'missing', event_starts_at: null },
      { id: 'event-b', version: 1, name: 'Draft Show', status: 'Draft', venue_id: null, event_starts_at: null },
    ],
    venueError: 'Catálogo no disponible',
  }
  const html = render(OrganizerEventList, props)
  assert.match(html, /Concert/)
  assert.match(html, /Draft Show/)
  assert.match(html, /Borrador/)
  assert.match(html, /Recinto no disponible/)
  assert.match(html, /Recinto por asignar/)
  assert.match(html, /Fecha por confirmar/)
  assert.match(html, /Reintentar recintos/)
  assert.doesNotMatch(html, /No pudimos cargar tus eventos/)
  assert.doesNotMatch(render(OrganizerEventList, { ...props, loading: true }), /Concert/)
  assert.doesNotMatch(render(OrganizerEventList, { ...props, error: 'Offline' }), /Concert/)
})

test('registration UI has username, passwords and invitation without a role selector', () => {
  const html = render(PartnerRegister)
  for (const field of ['username', 'password', 'confirmPassword', 'invitationCode']) assert.match(html, new RegExp(`name="${field}"`))
  assert.doesNotMatch(html, /name="role"|name="email"|<select/)
  const inputNames = [...html.matchAll(/<input[^>]*\bname="([^"]+)"/g)].map((match) => match[1]).sort()
  assert.deepEqual(inputNames, ['confirmPassword', 'invitationCode', 'password', 'username'])
  assert.doesNotMatch(html, /type="(?:hidden|radio|checkbox)"/)
  assert.match(html, /El código de invitación determina el tipo de cuenta/)
  assert.match(html, /autoComplete="new-password"/)
  assert.match(html, /minLength="8"/)
  assert.match(html, /aria-describedby="password-minimum"/)
  assert.match(html, /id="password-minimum" aria-live="polite"/)
  assert.doesNotMatch(html, /aria-invalid="true"/)
  const login = render(PartnerSignIn)
  assert.match(login, /name="username"/)
  assert.doesNotMatch(login, /type="email"/)
  assert.match(login, /href="\/register"/)
  assert.doesNotMatch(login, /Cuentas de demostración/)
  assert.doesNotMatch(html, /Invitaciones de demostración/)
})

test('header follows the active role and hides owner actions from organizers', () => {
  persistToken(partnerJwt())
  const organizerHeader = render(Header, { isRegisterRoute: false })
  assert.match(organizerHeader, /Mis eventos/)
  assert.match(organizerHeader, /Registrar evento/)
  assert.doesNotMatch(organizerHeader, /Registrar recinto|Mis recintos/)
  persistToken(partnerJwt('VENUE_OWNER'))
  const ownerHeader = render(Header, { isRegisterRoute: false })
  assert.match(ownerHeader, /Mis recintos/)
  assert.match(ownerHeader, /Registrar recinto/)
  assert.doesNotMatch(ownerHeader, /Mis eventos/)
  assert.doesNotMatch(ownerHeader, /Registrar evento/)
  persistToken(null)
})

test('event draft form renders C1 show detail fields without identity inputs and shows draft confirmation', () => {
  const props = {
    submission: { pending: false, fields: {}, error: '', confirmation: null },
    onSubmit() {},
  }
  const html = render(EventRegisterForm, props)
  for (const field of ['name', 'artist', 'tour', 'event_starts_at', 'doors_open_at', 'description', 'poster_url']) {
    assert.match(html, new RegExp(`name="${field}"`))
  }
  assert.match(html, /datetime-local/)
  assert.doesNotMatch(html, /name="organizer_id"|name="role"|name="venue_id"/)
  assert.match(render(EventRegisterForm, { ...props, submission: { ...props.submission, pending: true } }), /Creando borrador/)
  const confirmed = render(EventRegisterForm, {
    ...props,
    submission: {
      ...props.submission,
      confirmation: {
        id: 'event-123',
        version: 1,
        status: 'Draft',
        name: 'Stored draft',
        artist: 'Muse',
        event_starts_at: '2099-12-01T20:00:00Z',
      },
    },
  })
  assert.match(confirmed, /Borrador de evento creado/)
  assert.match(confirmed, /Stored draft/)
  assert.match(confirmed, /href="\/events\/event-123\/edit"/)
  assert.doesNotMatch(confirmed, /<form/)
})

test('event detail and edit workspace render v0.2.0 zones, sales window, checklist and locked state', () => {
  const draftEvent = {
    id: 'event-draft',
    version: 2,
    status: 'Draft',
    organizer_id: 'org-1',
    name: 'Fuerza Regida - Merida',
    artist: 'Fuerza Regida',
    tour: 'Pero No Te Enamores Tour',
    support_acts: ['Grupo Frontera'],
    event_starts_at: '2099-12-20T03:00:00Z',
    doors_open_at: '2099-12-20T01:00:00Z',
    description: 'One night only.',
    poster_url: 'https://cdn.example.com/poster.jpg',
    venue_id: 'venue-a',
    venue_map_version: 2,
    currency: 'USD',
    zones: [{ venue_zone_id: 'z-pit', name: 'Pit', price: 65000 }],
    sales_window: { starts_at: '2099-12-01T16:00:00Z', ends_at: '2099-12-19T23:00:00Z' },
    published_at: null,
  }

  const detailHtml = render(EventDetailView, {
    event: draftEvent,
    venue: { id: 'venue-a', name: 'Foro Sol', city: 'Mérida', country: 'MX' },
    canEdit: true,
    isOwner: true,
    onSchedule() {},
  })
  for (const text of ['Fuerza Regida - Merida', 'Pero No Te Enamores Tour', 'Grupo Frontera', 'Pit', '$65.00 USD', 'Programar evento', 'Configurar evento']) {
    assert.ok(detailHtml.includes(text), `expected detail HTML to include "${text}"`)
  }

  const lockedHtml = render(EventDetailView, {
    event: {
      ...draftEvent,
      status: 'Scheduled',
      sales_window: { starts_at: '2020-01-01T00:00:00Z', ends_at: '2099-12-19T23:00:00Z' },
      published_at: '2019-12-20T00:00:00Z',
    },
    venue: { id: 'venue-a', name: 'Foro Sol' },
    canEdit: false,
    isOwner: true,
    locked: true,
  })
  assert.match(lockedHtml, /Bloqueado/)
  assert.match(lockedHtml, /Publicado/)
  assert.doesNotMatch(lockedHtml, /Editar evento|Configurar evento/)

  const editHtml = render(EventEditForm, {
    eventId: draftEvent.id,
    event: draftEvent,
    locked: false,
    detailsForm: {
      name: draftEvent.name,
      artist: draftEvent.artist,
      tour: draftEvent.tour,
      support_acts: draftEvent.support_acts,
      event_starts_at: '2099-12-20T03:00',
      doors_open_at: '2099-12-20T01:00',
      description: draftEvent.description,
      poster_url: draftEvent.poster_url,
    },
    detailsSubmission: { pending: false, error: '', fields: {}, successMessage: '' },
    catalogue: { venues: [{ id: 'venue-a', name: 'Foro Sol' }], loading: false, error: '' },
    selectedVenueId: 'venue-a',
    mapState: { version: 2, loading: false, error: '' },
    zoneRows: [{ venue_zone_id: 'z-pit', name: 'Pit', priceInput: '65.00' }],
    venueSubmission: { pending: false, error: '', fields: {}, successMessage: '' },
    salesForm: { starts_at: '2099-12-01T16:00', ends_at: '2099-12-19T23:00' },
    salesSubmission: { pending: false, error: '', fields: {}, successMessage: '' },
    scheduleSubmission: { pending: false, error: '', successMessage: '' },
    onChangeDetailsField() {},
    onSelectVenue() {},
    onChangeZonePrice() {},
    onChangeSalesField() {},
    onReloadCatalogue() {},
    onReloadMap() {},
    onSubmitDetails() {},
    onSubmitVenue() {},
    onSubmitSalesWindow() {},
    onSubmitSchedule() {},
  })
  for (const text of ['1. Detalles del espectáculo', '2. Recinto y precios por zona (USD)', '3. Ventana de venta', 'Pit', 'Programar evento']) {
    assert.ok(editHtml.includes(text), `expected edit HTML to include "${text}"`)
  }
})

test('actual venue cards show mutation controls only to their current owner', () => {
  const venue = { name: 'Arena', ownerId: '22222222-2222-2222-2222-222222222222' }
  persistToken(partnerJwt('VENUE_OWNER', venue.ownerId))
  assert.match(render(VenueCard, { venue }), /Dibujar mapa de Arena/)
  assert.doesNotMatch(render(VenueCard, { venue: { ...venue, ownerId: 'another-owner' } }), /Dibujar mapa de Arena|Editar mapa de Arena/)
  persistToken(partnerJwt())
  assert.doesNotMatch(render(VenueCard, { venue }), /Dibujar mapa de Arena|Editar mapa de Arena/)
  persistToken(null)
  assert.doesNotMatch(render(VenueCard, { venue }), /Dibujar mapa de Arena|Editar mapa de Arena/)
})
