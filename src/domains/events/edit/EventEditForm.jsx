import { useEffect, useRef, useState } from 'react'
import { formatVenueLocation } from '../../../services/venueFormat.js'
import {
  EVENT_LIMITS,
  formatBrowserTimezoneLabel,
  formatDatetimeForInput,
  formatLocalDatePreview,
  parseEventDate,
} from '../../../services/eventRegistration.js'
import SupportActsField from '../SupportActsField.jsx'
import SchedulingChecklist from '../SchedulingChecklist.jsx'
import PosterPreview from '../PosterPreview.jsx'

const STATUS_LABELS = {
  Draft: 'Borrador',
  Scheduled: 'Programado',
}

const DETAILS_FIELD_IDS = {
  name: 'edit-event-name',
  artist: 'edit-event-artist',
  tour: 'edit-event-tour',
  support_acts: 'edit-event-support-act-input',
  event_starts_at: 'edit-event-starts-at',
  doors_open_at: 'edit-event-doors-open-at',
  description: 'edit-event-description',
  poster_url: 'edit-event-poster-url',
}

function getDoorsGapWarning(doorsInput, startsInput) {
  const doors = parseEventDate(doorsInput)
  const starts = parseEventDate(startsInput)
  if (!doors || !starts) return ''
  const diffHours = (starts.getTime() - doors.getTime()) / (1000 * 60 * 60)
  if (diffHours > 24) {
    return 'La apertura de puertas está programada más de 24 horas antes del inicio del espectáculo. Verifica la fecha.'
  }
  return ''
}

export default function EventEditForm({
  eventId,
  event,
  locked = false,
  detailsForm,
  detailsSubmission,
  detailsDirty = false,
  catalogue,
  selectedVenueId,
  mapState,
  mapUpgraded = false,
  zoneRows,
  venueSubmission,
  venueDirty = false,
  salesForm,
  salesSubmission,
  salesDirty = false,
  hasUnsavedChanges = false,
  scheduleSubmission,
  onChangeDetailsField,
  onSelectVenue,
  onChangeZonePrice,
  onChangeSalesField,
  onReloadCatalogue,
  onReloadMap,
  onSubmitDetails,
  onSubmitVenue,
  onSubmitSalesWindow,
  onSubmitSchedule,
}) {
  const [draftAct, setDraftAct] = useState('')
  const detailsFormRef = useRef(null)
  const venueFormRef = useRef(null)
  const salesFormRef = useRef(null)

  const userTimezone = formatBrowserTimezoneLabel()
  const isScheduled = event?.status === 'Scheduled'
  const effectiveDetailsDirty = detailsDirty || Boolean(draftAct.trim())
  const effectiveUnsaved = hasUnsavedChanges || Boolean(draftAct.trim())

  const duplicateZoneNames = new Set(
    zoneRows
      .map((row) => row.name)
      .filter((name, index, list) => list.indexOf(name) !== index),
  )

  const detailHref = `/events/${encodeURIComponent(eventId)}`
  const resolvedVenue = catalogue.venues.find((venue) => venue.id === (event?.venue_id || selectedVenueId))

  const startsPreview = formatLocalDatePreview(detailsForm.event_starts_at)
  const doorsPreview = formatLocalDatePreview(detailsForm.doors_open_at)
  const doorsGapWarning = getDoorsGapWarning(detailsForm.doors_open_at, detailsForm.event_starts_at)
  const salesStartsPreview = formatLocalDatePreview(salesForm.starts_at)
  const salesEndsPreview = formatLocalDatePreview(salesForm.ends_at)
  const showStartInputMax = formatDatetimeForInput(event?.event_starts_at)

  useEffect(() => {
    const firstKey = Object.keys(DETAILS_FIELD_IDS).find((key) => detailsSubmission.fields?.[key])
    if (!firstKey) return
    detailsFormRef.current?.querySelector(`#${DETAILS_FIELD_IDS[firstKey]}`)?.focus()
  }, [detailsSubmission.fields])

  useEffect(() => {
    const firstKey = Object.keys(venueSubmission.fields || {}).find((key) => venueSubmission.fields[key])
    if (!firstKey) return
    if (firstKey === 'venue_id') venueFormRef.current?.querySelector('#edit-event-venue')?.focus()
    else if (firstKey.startsWith('zone:')) {
      const zoneId = firstKey.slice(5)
      venueFormRef.current?.querySelector(`#zone-price-${CSS?.escape ? CSS.escape(zoneId) : zoneId}`)?.focus()
    }
  }, [venueSubmission.fields])

  useEffect(() => {
    if (salesSubmission.fields?.starts_at) salesFormRef.current?.querySelector('#edit-sales-starts-at')?.focus()
    else if (salesSubmission.fields?.ends_at) salesFormRef.current?.querySelector('#edit-sales-ends-at')?.focus()
  }, [salesSubmission.fields])

  const detailsComplete = Boolean(event?.name && event?.artist && event?.event_starts_at)
  const venueComplete = Boolean(
    event?.venue_id
    && Array.isArray(event?.zones)
    && event.zones.length > 0
    && event.zones.every((zone) => Number.isSafeInteger(zone?.price) && zone.price > 0),
  )
  const salesComplete = Boolean(event?.sales_window?.starts_at && event?.sales_window?.ends_at)

  return (
    <section className="event-edit-workspace" aria-labelledby="event-edit-title">
      <nav className="breadcrumb-nav" aria-label="Navegación de retorno">
        <a className="back-link" href={detailHref}>
          ← Volver al evento
        </a>
      </nav>

      <div className="venue-register-heading">
        <div className="event-detail-badges">
          <span className={`event-status ${event?.status === 'Draft' ? 'event-status--draft' : ''}`}>
            {STATUS_LABELS[event?.status] || event?.status}
          </span>
          {event?.published_at && <span className="event-badge event-badge--published">Publicado</span>}
          {locked && <span className="event-badge event-badge--locked">Bloqueado</span>}
        </div>
        <h1 id="event-edit-title">
          {event?.status === 'Draft' ? 'Configurar borrador' : 'Editar evento'}
          {event?.name ? ` · ${event.name}` : ''}
        </h1>
        <p>
          Guarda cada sección de forma independiente. Horario local: {userTimezone}.
        </p>
      </div>

      {!locked && (
        <nav className="edit-section-nav" aria-label="Secciones del evento">
          <a className="edit-section-pill" href="#section-details">
            <span className={`section-dot ${effectiveDetailsDirty ? 'section-dot--dirty' : detailsComplete ? 'section-dot--ok' : ''}`} aria-hidden="true" />
            1. Detalles
          </a>
          <a className="edit-section-pill" href="#section-venue">
            <span className={`section-dot ${venueDirty ? 'section-dot--dirty' : venueComplete ? 'section-dot--ok' : ''}`} aria-hidden="true" />
            2. Recinto y precios
          </a>
          <a className="edit-section-pill" href="#section-sales">
            <span className={`section-dot ${salesDirty ? 'section-dot--dirty' : salesComplete ? 'section-dot--ok' : ''}`} aria-hidden="true" />
            3. Ventana de venta
          </a>
          {event?.status === 'Draft' && (
            <a className="edit-section-pill" href="#section-schedule">
              <span className="section-dot" aria-hidden="true" />
              4. Programar
            </a>
          )}
        </nav>
      )}

      {locked && (
        <div className="event-locked-banner event-locked-banner--actionable" role="alert">
          <span>Este evento está bloqueado porque su ventana de venta ya comenzó. Los datos son de solo lectura.</span>
          <a className="secondary-button" href={detailHref}>Ver resumen del evento</a>
        </div>
      )}

      {scheduleSubmission.successMessage && event?.status === 'Scheduled' && (
        <div className="form-success" role="status">
          {scheduleSubmission.successMessage}
        </div>
      )}

      {/* Section 1: Show Details (PATCH /api/v1/events/{id}) */}
      <form
        id="section-details"
        ref={detailsFormRef}
        className="venue-register-form event-edit-section"
        onSubmit={async (submitEvent) => {
          submitEvent.preventDefault()
          const saved = await onSubmitDetails(draftAct)
          if (saved) setDraftAct('')
        }}
        noValidate
      >
        <div className="event-section-header">
          <div>
            <h2>1. Detalles del espectáculo</h2>
            <p className="field-hint">
              {isScheduled
                ? 'En un evento programado el nombre, artista e inicio del espectáculo son obligatorios.'
                : 'Define la información pública del espectáculo y sus horarios.'}
            </p>
          </div>
          {!locked && effectiveDetailsDirty && (
            <span className="unsaved-pill" role="status">Cambios sin guardar</span>
          )}
        </div>

        <div className="form-fields">
          <div className="form-field form-field--full">
            <label htmlFor="edit-event-name">
              Nombre del evento <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-event-name"
              name="name"
              type="text"
              required
              maxLength={EVENT_LIMITS.NAME_MAX}
              value={detailsForm.name}
              onChange={(e) => onChangeDetailsField('name', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.name)}
              aria-describedby={detailsSubmission.fields.name ? 'edit-name-error' : undefined}
            />
            {detailsSubmission.fields.name && (
              <p id="edit-name-error" className="form-error" role="alert">{detailsSubmission.fields.name}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="edit-event-artist">
              Artista principal {isScheduled && <span className="required-mark" aria-hidden="true">*</span>}
            </label>
            <input
              id="edit-event-artist"
              name="artist"
              type="text"
              required={isScheduled}
              maxLength={EVENT_LIMITS.ARTIST_MAX}
              placeholder="Ej. Fuerza Regida"
              value={detailsForm.artist}
              onChange={(e) => onChangeDetailsField('artist', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.artist)}
              aria-describedby={detailsSubmission.fields.artist ? 'edit-artist-error' : undefined}
            />
            {detailsSubmission.fields.artist && (
              <p id="edit-artist-error" className="form-error" role="alert">{detailsSubmission.fields.artist}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="edit-event-tour">Gira</label>
            <input
              id="edit-event-tour"
              name="tour"
              type="text"
              maxLength={EVENT_LIMITS.TOUR_MAX}
              placeholder="Ej. Pero No Te Enamores Tour"
              value={detailsForm.tour}
              onChange={(e) => onChangeDetailsField('tour', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.tour)}
              aria-describedby={detailsSubmission.fields.tour ? 'edit-tour-error' : undefined}
            />
            {detailsSubmission.fields.tour && (
              <p id="edit-tour-error" className="form-error" role="alert">{detailsSubmission.fields.tour}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="edit-event-starts-at">
              Inicio del espectáculo {isScheduled && <span className="required-mark" aria-hidden="true">*</span>}
            </label>
            <input
              id="edit-event-starts-at"
              name="event_starts_at"
              type="datetime-local"
              required={isScheduled}
              value={detailsForm.event_starts_at}
              onChange={(e) => onChangeDetailsField('event_starts_at', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.event_starts_at)}
              aria-describedby={['edit-event-timezone', detailsSubmission.fields.event_starts_at ? 'edit-starts-error' : null].filter(Boolean).join(' ')}
            />
            <p id="edit-event-timezone" className="field-hint">
              {startsPreview || `Horario local: ${userTimezone}.`}
            </p>
            {detailsSubmission.fields.event_starts_at && (
              <p id="edit-starts-error" className="form-error" role="alert">{detailsSubmission.fields.event_starts_at}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="edit-event-doors-open-at">Apertura de puertas</label>
            <input
              id="edit-event-doors-open-at"
              name="doors_open_at"
              type="datetime-local"
              max={detailsForm.event_starts_at || undefined}
              value={detailsForm.doors_open_at}
              onChange={(e) => onChangeDetailsField('doors_open_at', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.doors_open_at)}
              aria-describedby={['edit-doors-hint', detailsSubmission.fields.doors_open_at ? 'edit-doors-error' : null].filter(Boolean).join(' ')}
            />
            <p id="edit-doors-hint" className="field-hint">
              {doorsPreview || 'Igual o anterior al inicio del espectáculo.'}
            </p>
            {doorsGapWarning && <p className="event-warning-inline" role="status">{doorsGapWarning}</p>}
            {detailsSubmission.fields.doors_open_at && (
              <p id="edit-doors-error" className="form-error" role="alert">{detailsSubmission.fields.doors_open_at}</p>
            )}
          </div>

          <SupportActsField
            idPrefix="edit-event"
            value={detailsForm.support_acts}
            onChange={(acts) => onChangeDetailsField('support_acts', acts)}
            draftValue={draftAct}
            onDraftChange={setDraftAct}
            disabled={locked || detailsSubmission.pending}
            error={detailsSubmission.fields.support_acts}
          />

          <div className="form-field form-field--full">
            <label htmlFor="edit-event-description">Descripción</label>
            <textarea
              id="edit-event-description"
              name="description"
              rows={4}
              maxLength={EVENT_LIMITS.DESCRIPTION_MAX}
              placeholder="Detalles del espectáculo, recomendaciones o notas para asistentes."
              value={detailsForm.description}
              onChange={(e) => onChangeDetailsField('description', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.description)}
              aria-describedby={detailsSubmission.fields.description ? 'edit-description-error' : undefined}
            />
            {detailsSubmission.fields.description && (
              <p id="edit-description-error" className="form-error" role="alert">{detailsSubmission.fields.description}</p>
            )}
          </div>

          <div className="form-field form-field--full">
            <label htmlFor="edit-event-poster-url">URL del póster</label>
            <input
              id="edit-event-poster-url"
              name="poster_url"
              type="url"
              placeholder="https://cdn.example.com/poster.jpg"
              maxLength={EVENT_LIMITS.POSTER_URL_MAX}
              value={detailsForm.poster_url}
              onChange={(e) => onChangeDetailsField('poster_url', e.target.value)}
              disabled={locked || detailsSubmission.pending}
              aria-invalid={Boolean(detailsSubmission.fields.poster_url)}
              aria-describedby={['edit-poster-hint', detailsSubmission.fields.poster_url ? 'edit-poster-error' : null].filter(Boolean).join(' ')}
            />
            <p id="edit-poster-hint" className="field-hint">Dirección absoluta con https://.</p>
            {detailsSubmission.fields.poster_url && (
              <p id="edit-poster-error" className="form-error" role="alert">{detailsSubmission.fields.poster_url}</p>
            )}
            <PosterPreview url={detailsForm.poster_url} alt={`Vista previa del póster de ${detailsForm.name || 'evento'}`} compact />
          </div>
        </div>

        {detailsSubmission.error && (
          <p className="form-error form-error--summary" role="alert">{detailsSubmission.error}</p>
        )}
        {detailsSubmission.successMessage && (
          <p className="form-success" role="status">{detailsSubmission.successMessage}</p>
        )}

        {!locked && (
          <div className="form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={detailsSubmission.pending || !effectiveDetailsDirty}
            >
              {detailsSubmission.pending ? 'Guardando detalles…' : 'Guardar detalles'}
            </button>
          </div>
        )}
      </form>

      {/* Section 2: Venue & Zone Pricing (PUT /api/v1/events/{id}/venue) */}
      <form
        id="section-venue"
        ref={venueFormRef}
        className="venue-register-form event-edit-section"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault()
          onSubmitVenue()
        }}
        noValidate
      >
        <div className="event-section-header">
          <div>
            <h2>2. Recinto y precios por zona (USD)</h2>
            <p className="field-hint">
              {isScheduled
                ? 'Selecciona el recinto y mantén todas sus zonas con precio en USD.'
                : 'Selecciona un recinto con mapa de asientos y fija el precio en USD para cada zona.'}
            </p>
          </div>
          {!locked && venueDirty && (
            <span className="unsaved-pill" role="status">Cambios sin guardar</span>
          )}
        </div>

        <div className="form-fields">
          <div className="form-field form-field--full">
            <label htmlFor="edit-event-venue">Recinto</label>
            <select
              id="edit-event-venue"
              name="venue_id"
              value={selectedVenueId}
              onChange={(e) => onSelectVenue(e.target.value)}
              disabled={locked || catalogue.loading || Boolean(catalogue.error) || venueSubmission.pending}
              aria-invalid={Boolean(venueSubmission.fields.venue_id)}
              aria-describedby={venueSubmission.fields.venue_id ? 'edit-venue-error' : undefined}
            >
              <option value="">Selecciona un recinto</option>
              {catalogue.venues.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                  {formatVenueLocation(venue) ? ` · ${formatVenueLocation(venue)}` : ''}
                </option>
              ))}
            </select>
            {venueSubmission.fields.venue_id && (
              <p id="edit-venue-error" className="form-error" role="alert">{venueSubmission.fields.venue_id}</p>
            )}
          </div>

          {catalogue.loading && <p className="form-field--full field-hint" role="status">Cargando recintos…</p>}
          {catalogue.error && (
            <div role="alert" className="event-venue-warning form-field--full">
              <p>{catalogue.error}</p>
              <button type="button" className="secondary-button" onClick={onReloadCatalogue}>
                Reintentar catálogo
              </button>
            </div>
          )}
          {!catalogue.loading && !catalogue.error && catalogue.venues.length === 0 && (
            <p className="form-field--full field-hint" role="status">
              Aún no hay recintos con mapa disponible. Un propietario debe registrar uno y guardar su mapa de asientos.
            </p>
          )}

          {selectedVenueId && mapState.loading && (
            <p className="form-field--full field-hint" role="status">Cargando zonas del mapa de asientos…</p>
          )}

          {selectedVenueId && mapState.error && (
            <div role="alert" className="event-venue-warning form-field--full">
              <p>{mapState.error}</p>
              <button type="button" className="secondary-button" onClick={onReloadMap}>
                Reintentar mapa
              </button>
            </div>
          )}

          {mapUpgraded && (
            <p className="event-warning-inline form-field--full" role="status">
              El recinto publicó una versión más reciente del mapa (versión {mapState.version}). Los precios de las zonas existentes se conservarán; solo deberás asignar precio a las zonas nuevas.
            </p>
          )}

          {selectedVenueId && !mapState.loading && !mapState.error && zoneRows.length > 0 && (
            <div className="zone-pricing-list form-field--full">
              <p className="field-hint">
                Mapa de asientos versión {mapState.version ?? '—'} · Introduce cada precio en USD (por ejemplo 65.00).
              </p>
              <div className="zone-pricing-grid">
                {zoneRows.map((zone) => {
                  const fieldError = venueSubmission.fields[`zone:${zone.venue_zone_id}`]
                  const showSlug = duplicateZoneNames.has(zone.name)
                  const errorId = `zone-price-error-${zone.venue_zone_id}`
                  return (
                    <div className="zone-pricing-row" key={zone.venue_zone_id}>
                      <label htmlFor={`zone-price-${zone.venue_zone_id}`}>
                        <span>{zone.name}</span>
                        {showSlug && <span className="zone-id-hint"> ({zone.venue_zone_id})</span>}
                      </label>
                      <div className={`zone-price-input-wrap ${fieldError ? 'zone-price-input-wrap--invalid' : ''}`}>
                        <span className="currency-prefix" aria-hidden="true">$</span>
                        <input
                          id={`zone-price-${zone.venue_zone_id}`}
                          name={`zone_price_${zone.venue_zone_id}`}
                          type="text"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={zone.priceInput}
                          onChange={(e) => onChangeZonePrice(zone.venue_zone_id, e.target.value)}
                          disabled={locked || venueSubmission.pending}
                          aria-invalid={Boolean(fieldError)}
                          aria-describedby={fieldError ? errorId : undefined}
                        />
                        <span className="currency-suffix">USD</span>
                      </div>
                      {fieldError && <p id={errorId} className="form-error" role="alert">{fieldError}</p>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {venueSubmission.fields.zones && (
            <p className="form-error form-field--full" role="alert">{venueSubmission.fields.zones}</p>
          )}
        </div>

        {venueSubmission.error && (
          <p className="form-error form-error--summary" role="alert">{venueSubmission.error}</p>
        )}
        {venueSubmission.successMessage && (
          <p className="form-success" role="status">{venueSubmission.successMessage}</p>
        )}

        {!locked && (
          <div className="form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={venueSubmission.pending || catalogue.loading || mapState.loading || !selectedVenueId || Boolean(mapState.error)}
            >
              {venueSubmission.pending ? 'Guardando recinto y precios…' : 'Guardar recinto y precios'}
            </button>
          </div>
        )}
      </form>

      {/* Section 3: Sales Window (PUT /api/v1/events/{id}/sales-window) */}
      <form
        id="section-sales"
        ref={salesFormRef}
        className="venue-register-form event-edit-section"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault()
          onSubmitSalesWindow()
        }}
        noValidate
      >
        <div className="event-section-header">
          <div>
            <h2>3. Ventana de venta</h2>
            <p className="field-hint">
              Debe abrir en el futuro y cerrar a más tardar al inicio del espectáculo.
            </p>
          </div>
          {!locked && salesDirty && (
            <span className="unsaved-pill" role="status">Cambios sin guardar</span>
          )}
        </div>

        {!event?.event_starts_at && (
          <p className="event-warning-inline" role="status">
            Guarda primero el inicio del espectáculo en la sección 1 para configurar la ventana de venta.
          </p>
        )}

        <div className="form-fields">
          <div className="form-field">
            <label htmlFor="edit-sales-starts-at">
              Inicio de venta <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-sales-starts-at"
              name="starts_at"
              type="datetime-local"
              required
              max={showStartInputMax || undefined}
              value={salesForm.starts_at}
              onChange={(e) => onChangeSalesField('starts_at', e.target.value)}
              disabled={locked || salesSubmission.pending || !event?.event_starts_at}
              aria-invalid={Boolean(salesSubmission.fields.starts_at)}
              aria-describedby={['edit-sales-starts-hint', salesSubmission.fields.starts_at ? 'edit-sales-starts-error' : null].filter(Boolean).join(' ')}
            />
            <p id="edit-sales-starts-hint" className="field-hint">
              {salesStartsPreview || `Horario local: ${userTimezone}.`}
            </p>
            {salesSubmission.fields.starts_at && (
              <p id="edit-sales-starts-error" className="form-error" role="alert">{salesSubmission.fields.starts_at}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="edit-sales-ends-at">
              Cierre de venta <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-sales-ends-at"
              name="ends_at"
              type="datetime-local"
              required
              min={salesForm.starts_at || undefined}
              max={showStartInputMax || undefined}
              value={salesForm.ends_at}
              onChange={(e) => onChangeSalesField('ends_at', e.target.value)}
              disabled={locked || salesSubmission.pending || !event?.event_starts_at}
              aria-invalid={Boolean(salesSubmission.fields.ends_at)}
              aria-describedby={['edit-sales-ends-hint', salesSubmission.fields.ends_at ? 'edit-sales-ends-error' : null].filter(Boolean).join(' ')}
            />
            <p id="edit-sales-ends-hint" className="field-hint">
              {salesEndsPreview || 'No puede ser posterior al inicio del espectáculo.'}
            </p>
            {salesSubmission.fields.ends_at && (
              <p id="edit-sales-ends-error" className="form-error" role="alert">{salesSubmission.fields.ends_at}</p>
            )}
          </div>
        </div>

        {salesSubmission.error && (
          <p className="form-error form-error--summary" role="alert">{salesSubmission.error}</p>
        )}
        {salesSubmission.successMessage && (
          <p className="form-success" role="status">{salesSubmission.successMessage}</p>
        )}

        {!locked && (
          <div className="form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={salesSubmission.pending || !event?.event_starts_at || !salesDirty}
            >
              {salesSubmission.pending ? 'Guardando ventana de venta…' : 'Guardar ventana de venta'}
            </button>
          </div>
        )}
      </form>

      {/* Section 4: Schedule Event (POST /api/v1/events/{id}/schedule) */}
      {event?.status === 'Draft' && (
        <SchedulingChecklist
          event={event}
          venueName={resolvedVenue?.name || ''}
          hasUnsavedChanges={effectiveUnsaved}
          scheduling={scheduleSubmission}
          onSchedule={onSubmitSchedule}
        />
      )}

      {Number.isSafeInteger(event?.version) && (
        <p className="event-meta-footnote">Revisión #{event.version}</p>
      )}
    </section>
  )
}
