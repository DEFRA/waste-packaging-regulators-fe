import { describe, it, expect, vi, beforeEach } from 'vitest'
import { signinOidcController } from './controller.js'

const { mockGetAccountDetailsById } = vi.hoisted(() => ({
  mockGetAccountDetailsById: vi.fn()
}))

vi.mock('#services/account-api.service.js', () => ({
  createAccountApiService: () => ({
    getAccountDetailsById: mockGetAccountDetailsById
  })
}))

const mockAccountDetails = {
  firstName: 'Jane',
  lastName: 'Smith',
  organisationName: 'Test Agency',
  serviceRole: 'Regulator Admin',
  serviceRoleId: 4,
  contactEmail: 'jane.smith@test.gov.uk',
  nationId: 1
}

// Credentials shape after Bell parses the Azure AD B2C id_token into a profile
const credentials = {
  profile: {
    oid: 'user-oid-123',
    email: 'jane@example.com'
  }
}

const signedIn = { isAuthenticated: true, credentials }

function makeYar(initial = {}) {
  const store = Object.fromEntries(
    Object.entries(initial).filter(([, value]) => value)
  )
  return {
    id: 'session-id',
    get: vi.fn((key) => store[key] ?? null),
    set: vi.fn((key, val) => {
      store[key] = val
    }),
    clear: vi.fn((key) => {
      delete store[key]
    }),
    _store: store
  }
}

function makeH() {
  return {
    redirect: vi.fn((url) => `redirect:${url}`),
    view: vi.fn(() => ({ code: vi.fn((status) => ({ status })) })),
    unstate: vi.fn()
  }
}

describe('signinOidcController', () => {
  describe('with valid credentials', () => {
    beforeEach(() => {
      mockGetAccountDetailsById.mockResolvedValue({ ...mockAccountDetails })
    })

    it('calls getAccountDetailsById with the oid from credentials profile', async () => {
      await signinOidcController.handler(
        { auth: signedIn, yar: makeYar() },
        makeH()
      )

      expect(mockGetAccountDetailsById).toHaveBeenCalledWith('user-oid-123')
    })

    it('stores the user in yar with id from credentials profile oid', async () => {
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      const stored = yar.set.mock.calls.find(([key]) => key === 'user')?.[1]
      expect(stored?.id).toBe('user-oid-123')
    })

    it('stores the user in yar with email from credentials profile', async () => {
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      const stored = yar.set.mock.calls.find(([key]) => key === 'user')?.[1]
      expect(stored?.email).toBe('jane@example.com')
    })

    it('stores the user in yar with name derived from firstName and lastName', async () => {
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      const stored = yar.set.mock.calls.find(([key]) => key === 'user')?.[1]
      expect(stored?.name).toBe('Jane Smith')
    })

    it('stores the full account details alongside id, email, and name', async () => {
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      const stored = yar.set.mock.calls.find(([key]) => key === 'user')?.[1]
      expect(stored).toMatchObject(mockAccountDetails)
    })

    it('redirects to / when no returnTo is set', async () => {
      const h = makeH()
      await signinOidcController.handler({ auth: signedIn, yar: makeYar() }, h)

      expect(h.redirect).toHaveBeenCalledWith('/')
    })

    it('redirects to the returnTo URL when one is set', async () => {
      const h = makeH()
      await signinOidcController.handler(
        {
          auth: signedIn,
          yar: makeYar({ returnTo: '/certificates-of-compliance?tab=pending' })
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith(
        '/certificates-of-compliance?tab=pending'
      )
    })

    it('clears returnTo from the session after redirecting', async () => {
      const yar = makeYar({ returnTo: '/some-path' })
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      expect(yar.clear).toHaveBeenCalledWith('returnTo')
    })

    it('appends lang=cy to returnTo from authLocale after OAuth sign-in', async () => {
      const h = makeH()
      await signinOidcController.handler(
        {
          auth: signedIn,
          query: {},
          headers: { 'accept-language': 'en-GB' },
          yar: makeYar({
            returnTo: '/certificates-of-compliance/download',
            authLocale: 'cy'
          })
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith(
        '/certificates-of-compliance/download?lang=cy'
      )
    })

    it('clears authLocale from the session after redirecting', async () => {
      const yar = makeYar({ authLocale: 'cy' })
      await signinOidcController.handler(
        {
          auth: signedIn,
          query: {},
          headers: {},
          yar
        },
        makeH()
      )

      expect(yar.clear).toHaveBeenCalledWith('authLocale')
    })

    it('falls back to auth-return-to cookie when yar has no returnTo and clears the cookie', async () => {
      const h = makeH()
      const searchUrl =
        '/?type=direct-producers&tab=pending&sort=DateSubmitted%5Bdesc%5D&search=Aldbury'

      await signinOidcController.handler(
        {
          auth: signedIn,
          query: {},
          headers: {},
          state: { 'auth-return-to': { returnTo: searchUrl } },
          yar: makeYar()
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith(searchUrl)
      expect(h.unstate).toHaveBeenCalledWith('auth-return-to')
    })

    it('appends lang=cy from auth-return-to cookie when yar has no authLocale', async () => {
      const h = makeH()

      await signinOidcController.handler(
        {
          auth: signedIn,
          query: {},
          headers: { 'accept-language': 'en-GB' },
          state: {
            'auth-return-to': {
              returnTo: '/?type=direct-producers&search=Aldbury',
              authLocale: 'cy'
            }
          },
          yar: makeYar()
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith(
        '/?type=direct-producers&search=Aldbury&lang=cy'
      )
      expect(h.unstate).toHaveBeenCalledWith('auth-return-to')
    })

    it('prefers query lang over yar and auth-return-to authLocale when redirecting after sign-in', async () => {
      const h = makeH()

      await signinOidcController.handler(
        {
          auth: signedIn,
          query: { lang: 'cy' },
          headers: { 'accept-language': 'en-GB' },
          state: {
            'auth-return-to': {
              returnTo: '/?type=direct-producers&search=Aldbury',
              authLocale: 'en'
            }
          },
          yar: makeYar({ authLocale: 'en' })
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith(
        '/?type=direct-producers&search=Aldbury&lang=cy'
      )
    })

    it('uses query lang=en over cy in yar and auth-return-to when redirecting after sign-in', async () => {
      const h = makeH()

      await signinOidcController.handler(
        {
          auth: signedIn,
          query: { lang: 'en' },
          headers: {},
          state: {
            'auth-return-to': {
              returnTo: '/cases',
              authLocale: 'cy'
            }
          },
          yar: makeYar({ returnTo: '/cases', authLocale: 'cy' })
        },
        h
      )

      expect(h.redirect).toHaveBeenCalledWith('/cases')
    })
  })

  describe('without a regulator service role', () => {
    const nonRegulatorAccount = {
      firstName: 'Percy',
      lastName: 'Producer',
      serviceRole: 'Basic User',
      serviceRoleId: 3
    }

    it('responds with 403 forbidden for a non-regulator account', async () => {
      mockGetAccountDetailsById.mockResolvedValue(nonRegulatorAccount)
      const result = await signinOidcController.handler(
        { auth: signedIn, yar: makeYar() },
        makeH()
      )

      expect(result.isBoom).toBe(true)
      expect(result.output.statusCode).toBe(403)
    })

    it('responds with 403 forbidden when the account lookup returns no details', async () => {
      mockGetAccountDetailsById.mockResolvedValue({})
      const result = await signinOidcController.handler(
        { auth: signedIn, yar: makeYar() },
        makeH()
      )

      expect(result.output.statusCode).toBe(403)
    })

    it('does not store a user in the session for a non-regulator', async () => {
      mockGetAccountDetailsById.mockResolvedValue(nonRegulatorAccount)
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      expect(yar.set).not.toHaveBeenCalledWith('user', expect.anything())
    })

    it('clears a user left in the session by an earlier sign-in', async () => {
      mockGetAccountDetailsById.mockResolvedValue(nonRegulatorAccount)
      const yar = makeYar({
        user: { name: 'Jane Smith' },
        'cases-pending-action': { action: 'assign', caseIds: ['case-1'] }
      })
      const h = makeH()
      await signinOidcController.handler({ auth: signedIn, yar }, h)

      expect(yar.get('user')).toBeNull()
      expect(yar.clear).toHaveBeenCalledWith('cases-pending-action')
      expect(h.unstate).toHaveBeenCalledWith('auth-return-to')
      expect(yar.get('deniedUser')).toEqual({ name: 'Percy Producer' })
    })

    it('does not redirect a non-regulator into the service', async () => {
      mockGetAccountDetailsById.mockResolvedValue(nonRegulatorAccount)
      const h = makeH()
      await signinOidcController.handler({ auth: signedIn, yar: makeYar() }, h)

      expect(h.redirect).not.toHaveBeenCalled()
    })

    it('records the refused person by display name, so the 403 page can offer sign out', async () => {
      mockGetAccountDetailsById.mockResolvedValue(nonRegulatorAccount)
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      expect(yar.set).toHaveBeenCalledWith('deniedUser', {
        name: 'Percy Producer'
      })
    })

    it('records an empty display name when the account lookup returns no details', async () => {
      mockGetAccountDetailsById.mockResolvedValue({})
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      expect(yar.set).toHaveBeenCalledWith('deniedUser', { name: '' })
    })
  })

  describe('after a refused sign-in', () => {
    it('clears deniedUser once a regulator signs in', async () => {
      mockGetAccountDetailsById.mockResolvedValue({ ...mockAccountDetails })
      const yar = makeYar()
      await signinOidcController.handler({ auth: signedIn, yar }, makeH())

      expect(yar.clear).toHaveBeenCalledWith('deniedUser')
    })
  })

  describe('when B2C signs someone in without an id_token', () => {
    it.each([
      ['there is no profile', { isAuthenticated: true, credentials: {} }],
      [
        'the profile has no oid claim',
        {
          isAuthenticated: true,
          credentials: { profile: { email: 'jane@example.com' } }
        }
      ]
    ])('answers with an explicit 500 when %s', async (_case, auth) => {
      const yar = makeYar()
      const result = await signinOidcController.handler({ auth, yar }, makeH())

      expect(result.isBoom).toBe(true)
      expect(result.output.statusCode).toBe(500)
      expect(result.message).toBe(
        'B2C sign-in returned no id_token with an oid claim'
      )
      expect(mockGetAccountDetailsById).not.toHaveBeenCalled()
      expect(yar.set).not.toHaveBeenCalled()
    })
  })
})
