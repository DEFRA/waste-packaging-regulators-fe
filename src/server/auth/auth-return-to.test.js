import { describe, expect, it, vi } from 'vitest'

import { config } from '#config/config.js'

import {
  AUTH_RETURN_TO_COOKIE,
  AUTH_RETURN_TO_TTL_MS,
  clearAuthReturnTo,
  getAuthReturnLocale,
  getAuthReturnTo,
  registerAuthReturnToCookie,
  setAuthReturnTo
} from './auth-return-to.js'

function buildRequest({ session = {}, cookieState = undefined, yar } = {}) {
  const store = new Map(Object.entries(session))
  return {
    yar: yar ?? {
      get: vi.fn((key) => store.get(key) ?? null),
      set: vi.fn((key, value) => store.set(key, value)),
      clear: vi.fn((key) => store.delete(key))
    },
    store,
    state:
      cookieState === undefined ? {} : { [AUTH_RETURN_TO_COOKIE]: cookieState }
  }
}

describe('#auth-return-to', () => {
  describe('registerAuthReturnToCookie', () => {
    it('registers an encrypted Lax HttpOnly cookie with a 15-minute TTL', () => {
      const server = { state: vi.fn() }

      registerAuthReturnToCookie(server)

      expect(server.state).toHaveBeenCalledWith(AUTH_RETURN_TO_COOKIE, {
        ttl: AUTH_RETURN_TO_TTL_MS,
        encoding: 'iron',
        password: config.get('session.cookie.password'),
        isSecure: config.get('session.cookie.secure'),
        isHttpOnly: true,
        isSameSite: 'Lax',
        path: '/',
        clearInvalid: true,
        ignoreErrors: true
      })
    })
  })

  describe('setAuthReturnTo', () => {
    it('stores returnTo in both yar and the cookie', () => {
      const request = buildRequest()
      const h = { state: vi.fn() }

      setAuthReturnTo(request, h, {
        returnTo: '/?type=direct-producers&search=Acme',
        authLocale: 'en'
      })

      expect(request.store.get('returnTo')).toBe(
        '/?type=direct-producers&search=Acme'
      )
      expect(h.state).toHaveBeenCalledWith(AUTH_RETURN_TO_COOKIE, {
        returnTo: '/?type=direct-producers&search=Acme'
      })
    })

    it('includes non-English authLocale in the cookie payload', () => {
      const request = buildRequest()
      const h = { state: vi.fn() }

      setAuthReturnTo(request, h, {
        returnTo: '/certificates-of-compliance?search=Acme',
        authLocale: 'cy-GB'
      })

      expect(h.state).toHaveBeenCalledWith(AUTH_RETURN_TO_COOKIE, {
        returnTo: '/certificates-of-compliance?search=Acme',
        authLocale: 'cy'
      })
    })

    it.each([
      ['missing returnTo', undefined],
      ['external URL', 'https://evil.example/phish'],
      ['protocol-relative URL', '//evil.example/phish'],
      ['backslash-prefixed path', '/\\evil.example/phish'],
      ['CR/LF characters in path', '/cases\r\nSet-Cookie: evil=1'],
      ['relative non-slash path', 'cases'],
      ['oversized path', `/${'a'.repeat(2048)}`]
    ])('ignores unsafe returnTo values (%s)', (_, unsafeReturnTo) => {
      const request = buildRequest()
      const h = { state: vi.fn() }

      setAuthReturnTo(request, h, {
        returnTo: unsafeReturnTo,
        authLocale: 'cy'
      })

      expect(request.store.has('returnTo')).toBe(false)
      expect(h.state).not.toHaveBeenCalled()
    })
  })

  describe('getAuthReturnTo', () => {
    it('prefers yar returnTo when present and safe', () => {
      const request = buildRequest({
        session: { returnTo: '/cases?tab=unassigned' },
        cookieState: { returnTo: '/?search=Acme' }
      })

      expect(getAuthReturnTo(request)).toBe('/cases?tab=unassigned')
    })

    it('falls back to the cookie returnTo when yar is empty', () => {
      const request = buildRequest({
        cookieState: { returnTo: '/?type=direct-producers&search=Acme' }
      })

      expect(getAuthReturnTo(request)).toBe(
        '/?type=direct-producers&search=Acme'
      )
    })

    it('falls back to the cookie returnTo when yar _store is null', () => {
      const yar = { _store: null, get: vi.fn() }
      const request = buildRequest({
        yar,
        cookieState: { returnTo: '/?search=Acme' }
      })

      expect(getAuthReturnTo(request)).toBe('/?search=Acme')
      expect(yar.get).not.toHaveBeenCalled()
    })

    it('rejects unsafe returnTo values from both yar and the cookie', () => {
      const request = buildRequest({
        session: { returnTo: '//evil.example' },
        cookieState: { returnTo: 'https://evil.example' }
      })

      expect(getAuthReturnTo(request)).toBeNull()
    })
  })

  describe('getAuthReturnLocale', () => {
    it('returns normalised supported locale from the cookie', () => {
      expect(
        getAuthReturnLocale(buildRequest({ cookieState: { authLocale: 'cy' } }))
      ).toBe('cy')
      expect(
        getAuthReturnLocale(
          buildRequest({ cookieState: { authLocale: 'en-GB' } })
        )
      ).toBe('en')
    })

    it('returns null when missing or unsupported', () => {
      expect(getAuthReturnLocale(buildRequest())).toBeNull()
      expect(
        getAuthReturnLocale(buildRequest({ cookieState: { authLocale: 'fr' } }))
      ).toBeNull()
    })
  })

  describe('clearAuthReturnTo', () => {
    it('clears both yar returnTo and the auth-return-to cookie', () => {
      const request = buildRequest({ session: { returnTo: '/?search=Acme' } })
      const h = { unstate: vi.fn() }

      clearAuthReturnTo(request, h)

      expect(request.yar.clear).toHaveBeenCalledWith('returnTo')
      expect(h.unstate).toHaveBeenCalledWith(AUTH_RETURN_TO_COOKIE)
    })
  })
})
