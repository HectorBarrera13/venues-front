import { useState } from 'react'

function isHttpsUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false
  try {
    const parsed = new URL(raw.trim())
    return parsed.protocol === 'https:' && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

export default function PosterPreview({ url, alt, showLink = false, compact = false }) {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  const [failedUrl, setFailedUrl] = useState('')

  if (!trimmed || !isHttpsUrl(trimmed)) return null

  const broken = failedUrl === trimmed

  return (
    <div className={`event-poster-preview ${compact ? 'event-poster-preview--compact' : ''}`}>
      {broken ? (
        <div className="event-poster-fallback" role="status">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="m3 16 5-5 4 4 3-3 6 6" />
            <circle cx="9" cy="9" r="1.3" />
          </svg>
          <span>No se pudo cargar la imagen del póster. Verifica que la URL siga disponible.</span>
        </div>
      ) : (
        <img
          src={trimmed}
          alt={alt}
          loading="lazy"
          onError={() => setFailedUrl(trimmed)}
        />
      )}
      {showLink && (
        <a
          className="poster-external-link"
          href={trimmed}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir imagen original ↗
        </a>
      )}
    </div>
  )
}
