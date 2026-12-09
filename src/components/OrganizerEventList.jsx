import {
  formatBrowserTimezoneLabel,
  formatEventDate,
  isEventLocked,
} from '../services/eventRegistration.js'

const STATUS_LABELS = {
  Draft: 'Borrador',
  Scheduled: 'Programado',
}

const STATUS_OPTIONS = [
  { value: '', label: 'Todos' },
  { value: 'Draft', label: 'Borradores' },
  { value: 'Scheduled', label: 'Programados' },
]

function EventStartTime({ isoDate }) {
  const formatted = formatEventDate(isoDate, { dateStyle: 'medium', timeStyle: 'short' })
  if (!formatted) return <p>Fecha por confirmar</p>
  return (
    <p>
      <time dateTime={isoDate}>{formatted}</time>
    </p>
  )
}

function formatSalesWindowSummary(salesWindow) {
  if (!salesWindow?.starts_at || !salesWindow?.ends_at) return null
  const start = formatEventDate(salesWindow.starts_at, { dateStyle: 'medium', timeStyle: 'short' })
  const end = formatEventDate(salesWindow.ends_at, { dateStyle: 'medium', timeStyle: 'short' })
  if (!start || !end) return null
  return `Venta: ${start} – ${end}`
}

function getDraftMissingSummary(event) {
  if (event?.status !== 'Draft') return null
  const missing = []
  if (!event.artist?.trim()) missing.push('artista')
  if (!event.event_starts_at) missing.push('fecha')
  if (!event.venue_id) missing.push('recinto')
  if (!event.sales_window?.starts_at) missing.push('ventana de venta')
  if (missing.length === 0) return 'Falta revisar precios y programar'
  return `Pendiente: ${missing.join(', ')}`
}

export default function OrganizerEventList({
  events = [],
  venues = [],
  loading = false,
  venuesLoading = false,
  error = '',
  venueError = '',
  page = 1,
  perPage = 10,
  statusFilter = '',
  totalItems = 0,
  totalPages = 0,
  onPageChange,
  onPerPageChange,
  onStatusFilterChange,
  onRetry,
  onVenueRetry,
}) {
  const venueNames = new Map(venues.filter((venue) => venue?.id).map((venue) => [venue.id, venue.name]))
  const tzLabel = formatBrowserTimezoneLabel()

  return (
    <section className="events-page" aria-labelledby="events-title">
      <header className="events-page-header">
        <div className="events-page-heading">
          <h1 id="events-title">Mis eventos</h1>
          <p className="field-hint">
            {totalItems > 0 ? `${totalItems} eventos · ` : ''}Horario local: {tzLabel}.
          </p>
        </div>
        <a className="primary-button" href="/events/register">Registrar evento</a>
      </header>

      {onStatusFilterChange && (
        <div className="events-filter-bar" role="group" aria-label="Filtrar por estado">
          {STATUS_OPTIONS.map((option) => {
            const active = statusFilter === option.value
            return (
              <button
                key={option.value || 'all'}
                type="button"
                className={`status-filter-tab ${active ? 'status-filter-tab--active' : ''}`}
                aria-pressed={active}
                onClick={() => onStatusFilterChange(option.value)}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      )}

      {venueError && (
        <div className="event-venue-warning" role="status">
          <p>{venueError}</p>
          <button className="secondary-button" type="button" onClick={onVenueRetry}>Reintentar recintos</button>
        </div>
      )}

      {loading ? (
        <div aria-busy="true" role="status">
          <p className="sr-only">Cargando eventos…</p>
          <div className="skeleton-grid">
            {[1, 2, 3].map((slot) => (
              <div className="skeleton-card" key={slot}>
                <div className="skeleton-line skeleton-line--short" />
                <div className="skeleton-line skeleton-line--title" />
                <div className="skeleton-line" />
                <div className="skeleton-line skeleton-line--short" />
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="state-panel state-panel--error" role="alert">
          <div className="state-panel-inner">
            <h2>No pudimos cargar tus eventos</h2>
            <p>{error}</p>
            <button className="primary-button" type="button" onClick={onRetry}>Reintentar</button>
          </div>
        </div>
      ) : events.length === 0 ? (
        <div className="state-panel">
          <div className="state-panel-inner">
            <h2>{statusFilter ? 'No hay eventos con este estado' : 'Aún no tienes eventos'}</h2>
            <p>
              {statusFilter
                ? 'No hay registros que coincidan con el filtro seleccionado.'
                : 'Crea tu primer borrador de evento para configurar recinto, precios y venta.'}
            </p>
            <div className="state-panel-actions">
              {statusFilter && onStatusFilterChange && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => onStatusFilterChange('')}
                >
                  Mostrar todos los eventos
                </button>
              )}
              <a className="primary-button" href="/events/register">Registrar mi primer evento</a>
            </div>
          </div>
        </div>
      ) : (
        <div className="venues-grid">
          {events.map((event) => {
            const locked = isEventLocked(event)
            const salesSummary = formatSalesWindowSummary(event.sales_window)
            const draftHint = getDraftMissingSummary(event)
            const venueLabel = !event.venue_id
              ? 'Recinto por asignar'
              : (venueNames.get(event.venue_id) || (venuesLoading ? 'Cargando recinto…' : 'Recinto no disponible'))

            return (
              <article className="event-card" key={event.id}>
                <div className="event-detail-badges">
                  <span className={`event-status ${event.status === 'Draft' ? 'event-status--draft' : ''}`}>
                    {STATUS_LABELS[event.status] || event.status}
                  </span>
                  {event.published_at && <span className="event-badge event-badge--published">Publicado</span>}
                  {locked && <span className="event-badge event-badge--locked">Bloqueado</span>}
                </div>
                <h2>{event.name}</h2>
                <p className="event-card-artist">{event.artist || 'Artista por confirmar'}</p>
                <div className="event-dates">
                  <EventStartTime isoDate={event.event_starts_at} />
                </div>
                <p className="event-card-venue">{venueLabel}</p>
                {salesSummary && <p className="field-hint">{salesSummary}</p>}
                {draftHint && <p className="event-card-readiness">{draftHint}</p>}
                <div className="event-card-actions">
                  {!locked && (
                    <a className="primary-button event-card-primary" href={`/events/${encodeURIComponent(event.id)}/edit`}>
                      {event.status === 'Draft' ? 'Configurar' : 'Editar'}
                      <span className="sr-only"> {event.name}</span>
                    </a>
                  )}
                  <a className="secondary-button" href={`/events/${encodeURIComponent(event.id)}`}>
                    Ver detalles<span className="sr-only"> de {event.name}</span>
                  </a>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {!loading && !error && totalItems > 0 && (
        <nav className="event-pagination" aria-label="Paginación de eventos">
          <label>
            Por página{' '}
            <select value={perPage} onChange={(event) => onPerPageChange(Number(event.target.value))}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <span className="event-pagination-info" aria-live="polite">
            Página {page} de {totalPages} · {totalItems} eventos
          </span>
          <div className="event-pagination-controls">
            <button className="secondary-button" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
              Anterior
            </button>
            <button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
              Siguiente
            </button>
          </div>
        </nav>
      )}
    </section>
  )
}
