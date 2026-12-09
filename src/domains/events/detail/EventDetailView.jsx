import { formatVenueLocation } from '../../../services/venueFormat.js'
import {
  formatBrowserTimezoneLabel,
  formatEventDate,
  formatUsdPrice,
  isEventLocked,
} from '../../../services/eventRegistration.js'
import SchedulingChecklist from '../SchedulingChecklist.jsx'
import PosterPreview from '../PosterPreview.jsx'

const STATUS_LABELS = {
  Draft: 'Borrador',
  Scheduled: 'Programado',
}

function FormattedTime({ isoDate, fallback = 'Por confirmar' }) {
  const formatted = formatEventDate(isoDate, { dateStyle: 'full', timeStyle: 'short' })
  if (!formatted) return <span>{fallback}</span>
  return <time dateTime={isoDate}>{formatted}</time>
}

export default function EventDetailView({
  event,
  venue,
  loading = false,
  error = '',
  status = 0,
  venuesLoading = false,
  venueError = '',
  canEdit = false,
  isOwner = false,
  locked = false,
  scheduling = { pending: false, error: '', successMessage: '' },
  onSchedule,
  onRetry,
  onRetryVenue,
}) {
  if (loading) {
    return (
      <section className="event-detail-container" aria-busy="true" role="status">
        <p className="sr-only">Cargando información del evento…</p>
        <div className="skeleton-card">
          <div className="skeleton-line skeleton-line--short" />
          <div className="skeleton-line skeleton-line--title" />
          <div className="skeleton-line" />
        </div>
        <div className="event-detail-grid">
          <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line skeleton-line--short" /></div>
          <div className="skeleton-card"><div className="skeleton-line" /><div className="skeleton-line skeleton-line--short" /></div>
        </div>
      </section>
    )
  }

  if (error) {
    if (status === 404) {
      return (
        <section className="state-panel state-panel--error" role="alert">
          <div className="state-panel-inner">
            <h2>Evento no encontrado</h2>
            <p>El evento solicitado no existe o no tienes acceso para verlo.</p>
            <a className="primary-button" href="/events">Volver a mis eventos</a>
          </div>
        </section>
      )
    }

    return (
      <section className="state-panel state-panel--error" role="alert">
        <div className="state-panel-inner">
          <h2>No pudimos cargar el evento</h2>
          <p>{error}</p>
          <div className="state-panel-actions">
            {onRetry && (
              <button className="primary-button" type="button" onClick={onRetry}>
                Reintentar
              </button>
            )}
            <a className="secondary-button" href="/events">Volver a mis eventos</a>
          </div>
        </div>
      </section>
    )
  }

  if (!event) return null

  const isLocked = locked || isEventLocked(event)
  const userTimezone = formatBrowserTimezoneLabel()
  const supportActs = Array.isArray(event.support_acts) ? event.support_acts : []
  const zones = Array.isArray(event.zones) ? event.zones : []
  const editHref = `/events/${encodeURIComponent(event.id)}/edit`

  return (
    <article className="event-detail-container" aria-labelledby="event-title">
      <nav className="breadcrumb-nav" aria-label="Navegación de retorno">
        <a className="back-link" href="/events">
          ← Volver a mis eventos
        </a>
      </nav>

      <header className="event-detail-header">
        <div className="event-detail-header-main">
          <div className="event-detail-badges">
            <span className={`event-status ${event.status === 'Draft' ? 'event-status--draft' : ''}`}>
              {STATUS_LABELS[event.status] || event.status}
            </span>
            {event.published_at && (
              <span className="event-badge event-badge--published">Publicado</span>
            )}
            {isLocked && (
              <span className="event-badge event-badge--locked">Bloqueado</span>
            )}
          </div>
          <h1 id="event-title">{event.name}</h1>
          <p className="event-detail-artist">{event.artist || 'Artista por confirmar'}</p>
          {event.tour && <p className="event-detail-tour">Gira: {event.tour}</p>}
          {supportActs.length > 0 && (
            <p className="field-hint">
              <strong>Invitados:</strong> {supportActs.join(', ')}
            </p>
          )}
        </div>

        {canEdit && !isLocked && (
          <div className="event-detail-header-actions">
            <a className="primary-button" href={editHref}>
              {event.status === 'Draft' ? 'Configurar evento' : 'Editar evento'}
            </a>
          </div>
        )}
      </header>

      {isLocked && (
        <div className="event-locked-banner" role="status">
          Este evento está bloqueado porque su ventana de venta ya comenzó. Ya no admite cambios.
        </div>
      )}

      {scheduling.successMessage && event.status === 'Scheduled' && (
        <div className="form-success" role="status">
          {scheduling.successMessage}
        </div>
      )}

      <div className="event-detail-grid">
        <section className="event-detail-card" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading">Fecha y horario</h2>
          <div className="event-schedules-list">
            <p className="event-schedule-time">
              <strong>Inicio:</strong>{' '}
              <FormattedTime isoDate={event.event_starts_at} fallback="Fecha por confirmar" />
            </p>
            {event.doors_open_at && (
              <p className="event-schedule-time">
                <strong>Apertura de puertas:</strong>{' '}
                <FormattedTime isoDate={event.doors_open_at} />
              </p>
            )}
          </div>
          <p className="field-hint">Horario local: {userTimezone}.</p>
        </section>

        <section className="event-detail-card" aria-labelledby="sales-window-heading">
          <h2 id="sales-window-heading">Ventana de venta</h2>
          {event.sales_window ? (
            <div className="event-schedules-list">
              <p className="event-schedule-time">
                <strong>Abre:</strong> <FormattedTime isoDate={event.sales_window.starts_at} />
              </p>
              <p className="event-schedule-time">
                <strong>Cierra:</strong> <FormattedTime isoDate={event.sales_window.ends_at} />
              </p>
              {event.published_at && (
                <p className="field-hint">
                  <strong>Publicado el:</strong> <FormattedTime isoDate={event.published_at} />
                </p>
              )}
            </div>
          ) : (
            <p className="field-hint">Aún no se ha configurado una ventana de venta.</p>
          )}
        </section>

        <section className="event-detail-card event-detail-card--full" aria-labelledby="venue-heading">
          <h2 id="venue-heading">Recinto y precios por zona</h2>
          {!event.venue_id ? (
            <p className="field-hint">Aún no se ha asignado un recinto.</p>
          ) : (
            <>
              {venue ? (
                <div className="event-venue-info">
                  <p className="event-venue-name">{venue.name}</p>
                  {formatVenueLocation(venue) && (
                    <p className="venue-location">{formatVenueLocation(venue)}</p>
                  )}
                </div>
              ) : venuesLoading ? (
                <p className="field-hint">Cargando datos del recinto…</p>
              ) : venueError ? (
                <div className="event-venue-warning" role="status">
                  <p>{venueError}</p>
                  {onRetryVenue && (
                    <button className="secondary-button" type="button" onClick={onRetryVenue}>
                      Reintentar recinto
                    </button>
                  )}
                </div>
              ) : (
                <p className="field-hint">Recinto asignado ({event.venue_id})</p>
              )}

              {zones.length > 0 ? (
                <div className="event-zones-table-wrap">
                  <table className="event-zones-table">
                    <thead>
                      <tr>
                        <th>Zona</th>
                        <th className="event-zones-price-col">Precio ({event.currency || 'USD'})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zones.map((zone) => (
                        <tr key={zone.venue_zone_id}>
                          <td>{zone.name}</td>
                          <td className="event-zones-price-col">
                            {formatUsdPrice(zone.price, event.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="field-hint">Sin zonas registradas en el mapa.</p>
              )}

              {Number.isSafeInteger(event.venue_map_version) && (
                <p className="field-hint">Mapa de asientos guardado: versión {event.venue_map_version}.</p>
              )}
            </>
          )}
        </section>

        {(event.description || event.poster_url) && (
          <section className="event-detail-card event-detail-card--full" aria-labelledby="details-heading">
            <h2 id="details-heading">Información adicional</h2>
            {event.description && <p className="event-description">{event.description}</p>}
            {event.poster_url && (
              <PosterPreview url={event.poster_url} alt={`Póster de ${event.name}`} showLink />
            )}
          </section>
        )}

        {isOwner && event.status === 'Draft' && (
          <SchedulingChecklist
            event={event}
            venueName={venue?.name || ''}
            editBaseHref={editHref}
            scheduling={scheduling}
            onSchedule={onSchedule}
          />
        )}
      </div>

      {Number.isSafeInteger(event.version) && (
        <p className="event-meta-footnote">Revisión #{event.version}</p>
      )}
    </article>
  )
}
