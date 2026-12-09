import { useEffect, useRef, useState } from 'react'
import eventsApiClient from '../services/EventsApiClient.js'
import { createEventDraftPayload, EventValidationError } from '../services/eventRegistration.js'
import { canPerformAction } from '../auth/access.js'
import { getSession, goToSignIn } from '../auth/session.js'

function newUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16)
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8
    return value.toString(16)
  })
}

export default function useEventRegistration() {
  const [submission, setSubmission] = useState({ pending: false, error: '', fields: {}, confirmation: null })
  const pending = useRef(false)
  const postController = useRef(null)
  const idempotencyRef = useRef({ signature: '', key: '' })

  useEffect(() => () => postController.current?.abort(), [])

  async function submit(form) {
    if (pending.current || submission.confirmation) return
    const session = getSession()
    if (!canPerformAction(session, 'events.create')) {
      if (!session) goToSignIn()
      else setSubmission({ pending: false, error: 'No tienes permiso para registrar eventos.', fields: {}, confirmation: null })
      return
    }

    pending.current = true
    const controller = new AbortController()
    postController.current = controller
    setSubmission({ pending: true, error: '', fields: {}, confirmation: null })

    try {
      const payload = createEventDraftPayload(form)
      const signature = JSON.stringify(payload)
      if (idempotencyRef.current.signature !== signature || !idempotencyRef.current.key) {
        idempotencyRef.current = { signature, key: newUuid() }
      }

      const confirmation = await eventsApiClient.createEvent(payload, {
        idempotencyKey: idempotencyRef.current.key,
        signal: controller.signal,
      })

      if (!controller.signal.aborted && getSession()?.token === session.token) {
        idempotencyRef.current = { signature: '', key: '' }
        setSubmission({ pending: false, error: '', fields: {}, confirmation })
      }
    } catch (error) {
      if (controller.signal.aborted || getSession()?.token !== session.token) return
      if (error.status === 401) { goToSignIn(); return }
      setSubmission({
        pending: false,
        error: error.message,
        fields: error instanceof EventValidationError ? error.fields : {},
        confirmation: null,
      })
    } finally {
      pending.current = false
    }
  }

  return { submission, submit }
}
