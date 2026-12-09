import { useState } from 'react'
import { EVENT_LIMITS } from '../../services/eventRegistration.js'

export default function SupportActsField({
  value = [],
  onChange,
  draftValue,
  onDraftChange,
  disabled = false,
  error = '',
  idPrefix = 'event',
}) {
  const [internalDraft, setInternalDraft] = useState('')
  const [localNotice, setLocalNotice] = useState('')
  const draftAct = draftValue !== undefined ? draftValue : internalDraft
  const setDraftAct = onDraftChange ?? setInternalDraft

  const acts = Array.isArray(value) ? value : []
  const atLimit = acts.length >= EVENT_LIMITS.SUPPORT_ACTS_MAX
  const hintId = `${idPrefix}-support-acts-hint`
  const errorId = `${idPrefix}-support-acts-error`

  function addAct() {
    const trimmed = draftAct.trim()
    if (!trimmed || atLimit) return
    if (acts.some((act) => act.toLowerCase() === trimmed.toLowerCase())) {
      setLocalNotice(`"${trimmed}" ya está en la lista de invitados.`)
      return
    }
    setLocalNotice('')
    onChange([...acts, trimmed])
    setDraftAct('')
  }

  function removeAct(index) {
    setLocalNotice('')
    onChange(acts.filter((_, currentIndex) => currentIndex !== index))
  }

  function moveAct(index, delta) {
    const target = index + delta
    if (target < 0 || target >= acts.length) return
    const next = [...acts]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      addAct()
    }
  }

  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ')

  return (
    <div className="form-field form-field--full">
      <label htmlFor={`${idPrefix}-support-act-input`}>
        Artistas invitados / teloneros
      </label>
      <div className="support-acts-input-row">
        <input
          id={`${idPrefix}-support-act-input`}
          name="support_act_draft"
          type="text"
          maxLength={EVENT_LIMITS.SUPPORT_ACT_MAX}
          placeholder="Ej. Grupo Frontera"
          value={draftAct}
          onChange={(event) => {
            setLocalNotice('')
            setDraftAct(event.target.value)
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled || atLimit}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className="secondary-button"
          onClick={addAct}
          disabled={disabled || atLimit || !draftAct.trim()}
        >
          Agregar
        </button>
      </div>
      <p id={hintId} className="field-hint">
        Orden de presentación · {acts.length} de {EVENT_LIMITS.SUPPORT_ACTS_MAX} agregados.
      </p>
      {localNotice && <p className="form-error" role="status">{localNotice}</p>}
      {acts.length > 0 && (
        <ol className="support-acts-list" aria-label="Artistas invitados en orden de presentación">
          {acts.map((act, index) => (
            <li className="support-act-chip" key={`${act}-${index}`}>
              <span className="support-act-index" aria-hidden="true">{index + 1}.</span>
              <span className="support-act-name">{act}</span>
              <div className="support-act-controls">
                {acts.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="support-act-icon-btn"
                      onClick={() => moveAct(index, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Subir a ${act} en el orden`}
                    >
                      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 10l4-4 4 4" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="support-act-icon-btn"
                      onClick={() => moveAct(index, 1)}
                      disabled={disabled || index === acts.length - 1}
                      aria-label={`Bajar a ${act} en el orden`}
                    >
                      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 6l4 4 4-4" />
                      </svg>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="support-act-icon-btn support-act-icon-btn--remove"
                  onClick={() => removeAct(index)}
                  disabled={disabled}
                  aria-label={`Quitar a ${act}`}
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {error && <p id={errorId} className="form-error" role="alert">{error}</p>}
    </div>
  )
}
