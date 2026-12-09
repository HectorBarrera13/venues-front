import { useState } from 'react'
import {
  formatEventDate,
  formatUsdPrice,
  getSchedulingChecklist,
} from '../../services/eventRegistration.js'

const ITEM_SECTION_ANCHORS = {
  artist: '#section-details',
  event_starts_at: '#section-details',
  venue_id: '#section-venue',
  zones_present: '#section-venue',
  zones_priced: '#section-venue',
  sales_window: '#section-sales',
  sales_window_future: '#section-sales',
}

export default function SchedulingChecklist({
  event,
  venueName = '',
  editBaseHref = '',
  hasUnsavedChanges = false,
  scheduling = { pending: false, error: '', successMessage: '' },
  onSchedule,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (!event || event.status !== 'Draft') return null

  const checklist = getSchedulingChecklist(event)
  const completedCount = checklist.items.filter((item) => item.ok).length
  const totalCount = checklist.items.length
  const canScheduleNow = checklist.ready && !hasUnsavedChanges && !scheduling.pending

  function handleConfirmSchedule() {
    setConfirmOpen(false)
    onSchedule?.()
  }

  return (
    <section
      id="section-schedule"
      className="event-detail-card event-detail-card--full"
      aria-labelledby="schedule-readiness-heading"
    >
      <div className="event-section-header">
        <div>
          <h2 id="schedule-readiness-heading">Programar evento</h2>
          <p className="field-hint">
            Al programar este borrador quedará listo para publicarse antes del inicio de venta
            (o de inmediato si el inicio de venta está próximo).
          </p>
        </div>
        <span className={`readiness-pill ${checklist.ready ? 'readiness-pill--ready' : ''}`}>
          {completedCount} de {totalCount} requisitos
        </span>
      </div>

      <ul className="scheduling-checklist" aria-label="Requisitos para programar">
        {checklist.items.map((item) => {
          const anchor = ITEM_SECTION_ANCHORS[item.key]
          const href = anchor ? `${editBaseHref}${anchor}` : null
          return (
            <li
              key={item.key}
              className={`scheduling-checklist-item ${item.ok ? 'scheduling-checklist-item--ok' : 'scheduling-checklist-item--pending'}`}
            >
              {item.ok ? (
                <svg className="checklist-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              ) : (
                <svg className="checklist-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="8" cy="8" r="5.5" />
                </svg>
              )}
              <span className="sr-only">{item.ok ? 'Completado: ' : 'Pendiente: '}</span>
              {!item.ok && href ? (
                <a className="checklist-item-link" href={href}>{item.label}</a>
              ) : (
                <span>{item.label}</span>
              )}
            </li>
          )
        })}
      </ul>

      {hasUnsavedChanges && (
        <p className="event-warning-inline" role="status">
          Tienes cambios sin guardar en una sección. Guarda tus cambios antes de programar el evento.
        </p>
      )}

      {scheduling.error && <p className="form-error form-error--summary" role="alert">{scheduling.error}</p>}
      {scheduling.successMessage && <p className="form-success" role="status">{scheduling.successMessage}</p>}

      {onSchedule && (
        <div className="checklist-footer">
          <button
            type="button"
            className="primary-button"
            onClick={() => setConfirmOpen(true)}
            disabled={!canScheduleNow}
          >
            {scheduling.pending ? 'Programando…' : 'Programar evento'}
          </button>
        </div>
      )}

      {confirmOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmOpen(false)}>
          <div
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-schedule-title"
            aria-describedby="confirm-schedule-desc"
            onClick={(clickEvent) => clickEvent.stopPropagation()}
          >
            <h3 id="confirm-schedule-title">Confirmar programación de evento</h3>
            <p id="confirm-schedule-desc" className="field-hint">
              Revisa los datos antes de pasar <strong>{event.name}</strong> a estado <strong>Programado</strong>:
            </p>
            <dl className="confirm-summary-list">
              <div>
                <dt>Artista</dt>
                <dd>{event.artist}</dd>
              </div>
              <div>
                <dt>Inicio del espectáculo</dt>
                <dd>{formatEventDate(event.event_starts_at, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
              </div>
              <div>
                <dt>Recinto</dt>
                <dd>{venueName || event.venue_id}</dd>
              </div>
              <div>
                <dt>Precios ({event.currency || 'USD'})</dt>
                <dd>
                  {(event.zones || []).map((zone) => `${zone.name}: ${formatUsdPrice(zone.price, event.currency)}`).join(' · ')}
                </dd>
              </div>
              <div>
                <dt>Ventana de venta</dt>
                <dd>
                  {formatEventDate(event.sales_window?.starts_at)} – {formatEventDate(event.sales_window?.ends_at)}
                </dd>
              </div>
            </dl>
            <p className="event-locked-banner">
              Cuando abra la venta el{' '}
              <strong>{formatEventDate(event.sales_window?.starts_at)}</strong>, el evento se bloqueará y ya no admitirá cambios.
            </p>
            <div className="confirm-dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmOpen(false)}>
                Revisar datos
              </button>
              <button type="button" className="primary-button" onClick={handleConfirmSchedule}>
                Confirmar y programar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
