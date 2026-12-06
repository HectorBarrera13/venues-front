import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthApiClient } from '../src/services/AuthApiClient.js'
import { partnerJwt } from './fixtures/partnerJwt.js'

const client = new AuthApiClient('/gateway/')
const credentials = { username: 'partner', password: ' password ', invitationCode: 'INVITATION' }
const account = { id: 'partner-id', username: credentials.username, role: 'VENUE_OWNER' }
const jwt = partnerJwt(account.role, account.id)
const loginResult = { accessToken: jwt, tokenType: 'Bearer', expiresIn: 28800 }

test('registration uses the invitation contract then signs in with the same password', async (context) => {
  const signal = new AbortController().signal
  for (const role of ['VENUE_OWNER', 'ORGANIZER']) {
    const partner = { ...account, role }
    const token = partnerJwt(role, partner.id)
    const calls = []
    const fetch = context.mock.method(globalThis, 'fetch', async (url, options) => {
      calls.push([url, JSON.parse(options.body)])
      assert.equal(options.method, 'POST')
      assert.equal(options.headers.Authorization, undefined)
      assert.equal(options.signal, signal)
      return url.endsWith('/register')
        ? Response.json(partner, { status: 201 })
        : Response.json({ ...loginResult, accessToken: token })
    })
    assert.deepEqual(await client.registerAndSignIn({ ...credentials, role: 'FAN' }, signal), { account: partner, token })
    assert.deepEqual(calls, [
      ['/gateway/auth/register', credentials],
      ['/gateway/auth/login', { username: credentials.username, password: credentials.password }],
    ])
    fetch.mock.restore()
  }
})

test('an unsuccessful registration never attempts login', async (context) => {
  for (const [status, message] of [[400, /invitación/], [409, /ya está registrado/], [503, /no pudo completar/]]) {
    const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(null, { status }))
    await assert.rejects(client.registerAndSignIn(credentials), message)
    assert.equal(fetch.mock.callCount(), 1)
    fetch.mock.restore()
  }
})

test('a failed or mismatched automatic login keeps the registration confirmation', async (context) => {
  for (const login of [
    new Response(null, { status: 401 }),
    Response.json({ ...loginResult, accessToken: partnerJwt(account.role, 'different-account') }),
  ]) {
    const fetch = context.mock.method(globalThis, 'fetch', async (url) => (
      url.endsWith('/register') ? Response.json(account, { status: 201 }) : login
    ))
    assert.deepEqual(await client.registerAndSignIn(credentials), { account, token: null })
    assert.equal(fetch.mock.callCount(), 2)
    fetch.mock.restore()
  }
})

test('login returns only the valid access token and rejects invalid service responses', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json(loginResult))
  assert.equal(await client.signIn(credentials.username, credentials.password), jwt)
  fetch.mock.restore()
  for (const token of ['mock:fixture', partnerJwt('FAN'), partnerJwt(account.role, account.id, 1)]) {
    const invalid = context.mock.method(globalThis, 'fetch', async () => Response.json({ ...loginResult, accessToken: token }))
    await assert.rejects(client.signIn(credentials.username, credentials.password), /sesión inválida/)
    invalid.mock.restore()
  }
})

test('login explains rejected credentials, throttling and connection errors', async (context) => {
  for (const [status, message] of [[401, /no son correctos/], [429, /Demasiados intentos/]]) {
    const fetch = context.mock.method(globalThis, 'fetch', async () => new Response(null, { status }))
    await assert.rejects(client.signIn(credentials.username, credentials.password), message)
    fetch.mock.restore()
  }
  context.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline') })
  await assert.rejects(client.signIn(credentials.username, credentials.password), /No fue posible conectar/)
})
