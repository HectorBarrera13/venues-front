import { authBaseUrl } from '../auth/config.js'
import { ROLES } from '../auth/constants.js'
import { decodeJwtPayload } from '../auth/jwt.js'
import { isVenueCredential } from '../auth/venueCredential.js'

const messages = {
  login: {
    400: 'Revisa el usuario y la contraseña.',
    401: 'El usuario o la contraseña no son correctos.',
    429: 'Demasiados intentos. Espera antes de volver a iniciar sesión.',
  },
  register: {
    400: 'Revisa los datos y verifica que el código de invitación sea válido y siga disponible.',
    409: 'Ese usuario ya está registrado.',
  },
}

export class AuthApiClient {
  constructor(baseUrl = authBaseUrl) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
  }

  async request(action, data, signal) {
    let response
    try {
      response = await fetch(`${this.baseUrl}/auth/${action}`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        redirect: 'error',
        signal,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new Error('No fue posible conectar con el servicio de autenticación.', { cause: error })
    }
    if (!response.ok) {
      throw new Error(messages[action][response.status] ?? 'El servicio de autenticación no pudo completar la solicitud.')
    }
    return response.json().catch((error) => {
      if (signal?.aborted) throw error
      throw new Error('El servicio de autenticación devolvió una respuesta inesperada.', { cause: error })
    })
  }

  async signIn(username, password, signal) {
    const result = await this.request('login', { username: username.trim(), password }, signal)
    const token = result?.accessToken
    if (result?.tokenType !== 'Bearer' || !isVenueCredential(token)
      || token.split('.').length !== 3 || !Number.isFinite(decodeJwtPayload(token)?.exp)) {
      throw new Error('El servicio de autenticación devolvió una sesión inválida.')
    }
    return token
  }

  async registerAndSignIn({ username, password, invitationCode }, signal) {
    const account = await this.request('register', { username, password, invitationCode }, signal)
    if (typeof account?.id !== 'string' || !account.id || typeof account.username !== 'string'
      || !Object.values(ROLES).includes(account.role)) {
      throw new Error('El servicio de autenticación devolvió una confirmación de registro inesperada.')
    }
    try {
      const token = await this.signIn(username, password, signal)
      const claims = decodeJwtPayload(token)
      return { account, token: claims.sub === account.id && claims.role === account.role ? token : null }
    } catch (error) {
      if (signal?.aborted) throw error
      return { account, token: null }
    }
  }
}

export default new AuthApiClient()
