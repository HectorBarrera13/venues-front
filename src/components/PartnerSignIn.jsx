import { useEffect, useRef, useState } from 'react'
import { signInMockPartner } from '../auth/mockAuth.js'
import { getConfiguredVenueToken, persistToken } from '../auth/token.js'
import { selectOwnerLoginToken } from '../auth/venueCredential.js'
import { authBaseUrl, isDemoAuth } from '../auth/config.js'
import authApiClient from '../services/AuthApiClient.js'
import { replaceRoute } from '../navigation.js'

export default function PartnerSignIn() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  async function handleSubmit(event) {
    event.preventDefault()
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    try {
      const token = isDemoAuth
        ? selectOwnerLoginToken(await signInMockPartner(username, password), getConfiguredVenueToken())
        : await authApiClient.signIn(username, password, controller.signal)
      if (!controller.signal.aborted) persistToken(token)
    } catch (signInError) {
      if (!controller.signal.aborted) setError(signInError.message)
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <main className="sign-in-page">
      <section className="sign-in-card" aria-labelledby="sign-in-title">
        <span className="brand-mark" aria-hidden="true">B</span>
        <p className="eyebrow">Ticket D-Saster · Backstage</p>
        <h1 id="sign-in-title">Inicia sesión</h1>
        <p>Accede a tu espacio para administrar recintos o eventos.</p>
        <form method="post" action={`${authBaseUrl}/auth/login`} onSubmit={handleSubmit} className="sign-in-form" aria-busy={pending}>
          <div className="form-field">
            <label htmlFor="sign-in-username">Usuario</label>
            <input id="sign-in-username" name="username" type="text" autoComplete="username"
              autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="next"
              required value={username} disabled={pending} onChange={(event) => { setUsername(event.target.value); setError('') }} />
          </div>
          <div className="form-field">
            <label htmlFor="sign-in-password">Contraseña</label>
            <input id="sign-in-password" name="password" type="password" autoComplete="current-password"
              enterKeyHint="go"
              required value={password} disabled={pending} onChange={(event) => { setPassword(event.target.value); setError('') }} />
          </div>
          {error && <p className="sign-in-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={pending}>{pending ? 'Iniciando sesión…' : 'Iniciar sesión'}</button>
        </form>
        <a className="back-link" href="/register" onClick={(event) => { event.preventDefault(); replaceRoute('/register') }}>Registrarme con invitación</a>
        {isDemoAuth && <aside className="demo-accounts" aria-label="Cuentas de demostración">
          <strong>Acceso de demostración</strong>
          <p>Organizador: <code>organizer@example.com</code></p>
          <p>Propietario: <code>owner@example.com</code></p>
          <p>Contraseña: <code>Backstage123!</code></p>
        </aside>}
      </section>
    </main>
  )
}
