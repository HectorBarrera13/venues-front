import { useState } from 'react'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { ROLES, SIGN_IN_PATH } from '../auth/constants.js'
import VenueOwnerOnly from './VenueOwnerOnly.jsx'
import { persistToken } from '../auth/token.js'
import { getPartnerHome } from '../auth/mockAuth.js'
import { replaceRoute } from '../navigation.js'
import { canPerformAction } from '../auth/access.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function resolveDisplayIdentity(currentUser) {
  if (!currentUser) return { label: '', roleLabel: '', initials: '', title: '' }
  const roleLabel = currentUser.role === ROLES.VENUE_OWNER ? 'Propietario' : 'Organizador'
  const rawName = (currentUser.name || '').trim()
  const isRawId = !rawName || UUID_RE.test(rawName)
  const label = isRawId ? roleLabel : rawName
  const initials = isRawId
    ? (currentUser.role === ROLES.VENUE_OWNER ? 'PR' : 'OR')
    : rawName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const title = isRawId && rawName ? `${roleLabel} (${rawName})` : label
  return { label, roleLabel, initials, title }
}

function Header({
  isRegisterRoute = typeof window !== 'undefined' && (window.location?.pathname === '/venues/register' || window.location?.pathname === '/events/register'),
  currentPath = (typeof window !== 'undefined' && window.location?.pathname) || '/',
  hideEventsPrimaryCta = false,
}) {
  const { currentUser } = useCurrentUser()
  const [menuOpen, setMenuOpen] = useState(false)
  const identity = resolveDisplayIdentity(currentUser)
  const isOrganizer = currentUser?.role === ROLES.ORGANIZER
  const homePath = getPartnerHome(currentUser)
  const isHomeActive = !isRegisterRoute && (
    isOrganizer
      ? (currentPath === '/events' || currentPath.startsWith('/events/'))
      : (currentPath === '/' || currentPath === '/venues' || (currentPath.startsWith('/venues/') && currentPath !== '/venues/search'))
  )
  const isVenueSearchActive = currentPath === '/venues/search'

  function handleSignOut() {
    setMenuOpen(false)
    persistToken(null)
    replaceRoute(SIGN_IN_PATH)
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href={homePath} aria-label="Backstage, inicio">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span className="brand-name">Backstage</span>
        </a>

        <nav className="main-nav" aria-label="Navegación principal">
          <a href={homePath} aria-current={isHomeActive ? 'page' : undefined}>
            {isOrganizer ? 'Mis eventos' : 'Mis recintos'}
          </a>
          <VenueOwnerOnly>
            <a href="/venues/search" aria-current={isVenueSearchActive ? 'page' : undefined}>
              Buscar recintos
            </a>
          </VenueOwnerOnly>
        </nav>

        {currentUser && (
          <div className="user-summary" aria-label={`Sesión de ${identity.label}`} title={identity.title}>
            <span className="user-avatar" aria-hidden="true">{identity.initials}</span>
            <span className="user-copy">
              <span className="user-name">{identity.label}</span>
              {identity.label !== identity.roleLabel && (
                <span className="user-role">{identity.roleLabel}</span>
              )}
            </span>
          </div>
        )}

        {!isRegisterRoute && (
          <VenueOwnerOnly>
            <a className="primary-button primary-button--light" href="/venues/register">
              <svg className="button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              Registrar recinto
            </a>
          </VenueOwnerOnly>
        )}

        {!isRegisterRoute && !hideEventsPrimaryCta && canPerformAction(currentUser, 'events.create') && (
          <a className="primary-button primary-button--light" href="/events/register">
            Registrar evento
          </a>
        )}

        <button className="sign-out-button header-desktop-signout" type="button" onClick={handleSignOut}>
          Cerrar sesión
        </button>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-panel"
          aria-label={menuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? (
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-panel" className="mobile-nav-panel" aria-label="Menú móvil">
          {currentUser && (
            <div className="mobile-nav-user" title={identity.title}>
              <span className="user-avatar" aria-hidden="true">{identity.initials}</span>
              <div>
                <p className="mobile-nav-user-name">{identity.label}</p>
                {identity.label !== identity.roleLabel && (
                  <p className="mobile-nav-user-role">{identity.roleLabel}</p>
                )}
              </div>
            </div>
          )}
          <div className="mobile-nav-links">
            <a href={homePath} aria-current={isHomeActive ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
              {isOrganizer ? 'Mis eventos' : 'Mis recintos'}
            </a>
            <VenueOwnerOnly>
              <a href="/venues/search" aria-current={isVenueSearchActive ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
                Buscar recintos
              </a>
            </VenueOwnerOnly>
            {!isRegisterRoute && canPerformAction(currentUser, 'events.create') && (
              <a href="/events/register" onClick={() => setMenuOpen(false)}>
                Registrar evento
              </a>
            )}
            <VenueOwnerOnly>
              {!isRegisterRoute && (
                <a href="/venues/register" onClick={() => setMenuOpen(false)}>
                  Registrar recinto
                </a>
              )}
            </VenueOwnerOnly>
          </div>
          <button className="sign-out-button mobile-nav-signout" type="button" onClick={handleSignOut}>
            Cerrar sesión
          </button>
        </nav>
      )}
    </header>
  )
}

export default Header
