export const isDemoAuth = import.meta.env?.DEV === true && import.meta.env.VITE_AUTH_MODE === 'mock'
export const authBaseUrl = (import.meta.env?.VITE_AUTH_API_BASE_URL?.trim() || '').replace(/\/+$/, '')
