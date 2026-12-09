import { useEffect, useRef, useState } from 'react'
import {
  EVENT_LIMITS,
  formatBrowserTimezoneLabel,
  formatEventDate,
  formatLocalDatePreview,
} from '../services/eventRegistration.js'
import SupportActsField from '../domains/events/SupportActsField.jsx'
import PosterPreview from '../domains/events/PosterPreview.jsx'

const INITIAL_FORM = {
  name: '',
  artist: '',
  tour: '',
  support_acts: [],
  event_starts_at: '',
  doors_open_at: '',
  description: '',
  poster_url: '',
}

const FIELD_ORDER = ['name', 'artist', 'event_starts_at', 'tour', 'doors_open_at', 'support_acts', 'description', 'poster_url']
const FIELD_INPUT_IDS = {
  name: 'event-name',
  artist: 'event-artist',
  event_starts_at: 'event-starts-at',
  tour: 'event-tour',
  doors_open_at: 'event-doors-open-at',
  support_acts: 'event-support-act-input',
  description: 'event-description',
  poster_url: 'event-poster-url',
}
const OPTIONAL_FIELDS = new Set(['tour', 'doors_open_at', 'support_acts', 'description', 'poster_url'])

export default function EventRegisterForm({ submission, onSubmit }) {
  const [form, setForm] = useState(INITIAL_FORM)
  const [draftAct, setDraftAct] = useState('')
  const [optionalOpen, setOptionalOpen] = useState(false)
  const formRef = useRef(null)
  const timezone = formatBrowserTimezoneLabel()
  const change = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }))

  const hasOptionalError = Object.keys(submission.fields || {}).some((key) => OPTIONAL_FIELDS.has(key) && submission.fields[key])

  useEffect(() => {
    const firstInvalid = FIELD_ORDER.find((field) => submission.fields?.[field])
    if (!firstInvalid) return
    const input = formRef.current?.querySelector(`#${FIELD_INPUT_IDS[firstInvalid]}`)
    input?.focus()
  }, [submission.fields])

  if (submission.confirmation) {
    const event = submission.confirmation
    return (
      <section className="state-panel" role="status" aria-labelledby="event-confirmation-title">
        <div className="state-panel-inner">
          <span className="event-status event-status--draft">Borrador</span>
          <h1 id="event-confirmation-title">Borrador de evento creado</h1>
          <h2>{event.name}</h2>
          {event.artist && <p>{event.artist}</p>}
          {event.event_starts_at && (
            <p>{formatEventDate(event.event_starts_at)} · {timezone}</p>
          )}
          <p className="field-hint">
            Siguiente paso: asigna un recinto, define los precios por zona y configura la ventana de venta para programar el evento.
          </p>
          <div className="state-panel-actions">
            <a className="primary-button" href={`/events/${encodeURIComponent(event.id)}/edit`}>
              Configurar recinto, precios y programación
            </a>
            <a className="secondary-button" href={`/events/${encodeURIComponent(event.id)}`}>
              Ver borrador
            </a>
            <a className="secondary-button" href="/events">Volver a mis eventos</a>
          </div>
        </div>
      </section>
    )
  }

  const startsPreview = formatLocalDatePreview(form.event_starts_at)
  const doorsPreview = formatLocalDatePreview(form.doors_open_at)

  return (
    <section className="venue-register-page" aria-labelledby="event-register-title">
      <nav className="breadcrumb-nav" aria-label="Navegación de retorno">
        <a className="back-link" href="/events">← Volver a mis eventos</a>
      </nav>
      <div className="venue-register-heading">
        <h1 id="event-register-title">Crea un borrador de evento</h1>
        <p>
          Solo el nombre es obligatorio para iniciar. Después podrás asignar recinto, fijar precios por zona,
          configurar la ventana de venta y programar el evento.
        </p>
      </div>

      <form
        ref={formRef}
        className="venue-register-form"
        onSubmit={(event) => {
          event.preventDefault()
          const pendingAct = draftAct.trim()
          const nextForm = pendingAct
            ? { ...form, support_acts: [...form.support_acts, pendingAct] }
            : form
          if (pendingAct) setDraftAct('')
          onSubmit(nextForm)
        }}
        noValidate
      >
        <div className="form-fields">
          <div className="form-field form-field--full">
            <label htmlFor="event-name">
              Nombre del evento <span className="required-mark" aria-hidden="true">*</span>
              <span className="sr-only"> (obligatorio)</span>
            </label>
            <input
              id="event-name"
              name="name"
              type="text"
              required
              maxLength={EVENT_LIMITS.NAME_MAX}
              placeholder="Ej. Fuerza Regida - Mérida"
              value={form.name}
              onChange={change('name')}
              disabled={submission.pending}
              aria-invalid={Boolean(submission.fields.name)}
              aria-describedby={submission.fields.name ? 'event-name-error' : undefined}
            />
            {submission.fields.name && (
              <p id="event-name-error" className="form-error" role="alert">{submission.fields.name}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="event-artist">Artista principal</label>
            <input
              id="event-artist"
              name="artist"
              type="text"
              maxLength={EVENT_LIMITS.ARTIST_MAX}
              placeholder="Ej. Fuerza Regida"
              value={form.artist}
              onChange={change('artist')}
              disabled={submission.pending}
              aria-invalid={Boolean(submission.fields.artist)}
              aria-describedby={['event-artist-hint', submission.fields.artist ? 'event-artist-error' : null].filter(Boolean).join(' ')}
            />
            <p id="event-artist-hint" className="field-hint">Opcional en borrador; requerido para programar.</p>
            {submission.fields.artist && (
              <p id="event-artist-error" className="form-error" role="alert">{submission.fields.artist}</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="event-starts-at">Inicio del espectáculo</label>
            <input
              id="event-starts-at"
              name="event_starts_at"
              type="datetime-local"
              value={form.event_starts_at}
              onChange={change('event_starts_at')}
              disabled={submission.pending}
              aria-invalid={Boolean(submission.fields.event_starts_at)}
              aria-describedby={['event-timezone', submission.fields.event_starts_at ? 'event-starts-at-error' : null].filter(Boolean).join(' ')}
            />
            <p id="event-timezone" className="field-hint">
              {startsPreview ? `${startsPreview} · ${timezone}` : `Horario local: ${timezone}. Requerido para programar.`}
            </p>
            {submission.fields.event_starts_at && (
              <p id="event-starts-at-error" className="form-error" role="alert">{submission.fields.event_starts_at}</p>
            )}
          </div>
        </div>

        <details
          className="optional-fields-disclosure"
          open={optionalOpen || hasOptionalError}
          onToggle={(event) => setOptionalOpen(event.currentTarget.open)}
        >
          <summary>Detalles adicionales (gira, apertura de puertas, invitados, descripción y póster)</summary>
          <div className="form-fields optional-fields-body">
            <div className="form-field">
              <label htmlFor="event-tour">Gira</label>
              <input
                id="event-tour"
                name="tour"
                type="text"
                maxLength={EVENT_LIMITS.TOUR_MAX}
                placeholder="Ej. Pero No Te Enamores Tour"
                value={form.tour}
                onChange={change('tour')}
                disabled={submission.pending}
                aria-invalid={Boolean(submission.fields.tour)}
                aria-describedby={submission.fields.tour ? 'event-tour-error' : undefined}
              />
              {submission.fields.tour && (
                <p id="event-tour-error" className="form-error" role="alert">{submission.fields.tour}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="event-doors-open-at">Apertura de puertas</label>
              <input
                id="event-doors-open-at"
                name="doors_open_at"
                type="datetime-local"
                max={form.event_starts_at || undefined}
                value={form.doors_open_at}
                onChange={change('doors_open_at')}
                disabled={submission.pending}
                aria-invalid={Boolean(submission.fields.doors_open_at)}
                aria-describedby={['event-doors-hint', submission.fields.doors_open_at ? 'event-doors-error' : null].filter(Boolean).join(' ')}
              />
              <p id="event-doors-hint" className="field-hint">
                {doorsPreview || 'Igual o anterior al inicio del espectáculo.'}
              </p>
              {submission.fields.doors_open_at && (
                <p id="event-doors-error" className="form-error" role="alert">{submission.fields.doors_open_at}</p>
              )}
            </div>

            <SupportActsField
              idPrefix="event"
              value={form.support_acts}
              onChange={(acts) => setForm((previous) => ({ ...previous, support_acts: acts }))}
              draftValue={draftAct}
              onDraftChange={setDraftAct}
              disabled={submission.pending}
              error={submission.fields.support_acts}
            />

            <div className="form-field form-field--full">
              <label htmlFor="event-description">Descripción</label>
              <textarea
                id="event-description"
                name="description"
                rows={4}
                maxLength={EVENT_LIMITS.DESCRIPTION_MAX}
                placeholder="Detalles del espectáculo, recomendaciones o notas para asistentes."
                value={form.description}
                onChange={change('description')}
                disabled={submission.pending}
                aria-invalid={Boolean(submission.fields.description)}
                aria-describedby={submission.fields.description ? 'event-description-error' : undefined}
              />
              {submission.fields.description && (
                <p id="event-description-error" className="form-error" role="alert">{submission.fields.description}</p>
              )}
            </div>

            <div className="form-field form-field--full">
              <label htmlFor="event-poster-url">URL del póster</label>
              <input
                id="event-poster-url"
                name="poster_url"
                type="url"
                placeholder="https://cdn.example.com/poster.jpg"
                maxLength={EVENT_LIMITS.POSTER_URL_MAX}
                value={form.poster_url}
                onChange={change('poster_url')}
                disabled={submission.pending}
                aria-invalid={Boolean(submission.fields.poster_url)}
                aria-describedby={['event-poster-hint', submission.fields.poster_url ? 'event-poster-error' : null].filter(Boolean).join(' ')}
              />
              <p id="event-poster-hint" className="field-hint">Dirección absoluta con https://.</p>
              {submission.fields.poster_url && (
                <p id="event-poster-error" className="form-error" role="alert">{submission.fields.poster_url}</p>
              )}
              <PosterPreview url={form.poster_url} alt="Vista previa del póster" compact />
            </div>
          </div>
        </details>

        {submission.error && (
          <p className="form-error form-error--summary" role="alert">{submission.error}</p>
        )}

        <div className="form-actions">
          <a className="secondary-button" href="/events">Cancelar</a>
          <button className="primary-button" type="submit" disabled={submission.pending}>
            {submission.pending ? 'Creando borrador…' : 'Crear borrador'}
          </button>
        </div>
      </form>
    </section>
  )
}
