import { describe, it, expect, vi } from 'vitest'
import { signinOidcController, signInFailedController } from './controller.js'

const { mockGetAccountDetailsById } = vi.hoisted(() => ({
  mockGetAccountDetailsById: vi.fn()
}))

vi.mock('#services/account-api.service.js', () => ({
  createAccountApiService: () => ({
    getAccountDetailsById: mockGetAccountDetailsById
  })
}))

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

function makeLogger() {
  return { warn: vi.fn() }
}

describe('signinOidcController when the sign-in callback fails', () => {
  // What Bell hands the handler in `try` mode: not authenticated, an error
  // naming the cause, and partial credentials that carry no profile.
  function failedRequest({
    message,
    data,
    query = {},
    state,
    yar = makeYar(),
    logger = makeLogger()
  } = {}) {
    const error = message ? new Error(message) : undefined
    if (error && data) {
      error.data = data
    }
    return {
      auth: {
        isAuthenticated: false,
        credentials: { provider: 'azure-ad-b2c', query: {} },
        error
      },
      query,
      headers: {},
      state,
      yar,
      logger
    }
  }

  const cancelledDescription =
    'AADB2C90091: The user has cancelled entering self-asserted information.\r\nCorrelation ID: 1234'

  it.each([
    [
      'B2C returns access_denied',
      {
        message: `App rejected: ${cancelledDescription}`,
        query: {
          error: 'access_denied',
          error_description: cancelledDescription
        }
      },
      'access_denied'
    ],
    [
      'the state does not match',
      {
        message: 'Incorrect azure-ad-b2c state parameter',
        query: { code: 'auth-code', state: 'stale-state' }
      },
      'state_mismatch'
    ],
    [
      'the state cookie is missing or expired',
      {
        message: 'Missing azure-ad-b2c request token cookie',
        query: { code: 'auth-code', state: 'some-state', refresh: '1' }
      },
      'missing_state_cookie'
    ],
    [
      'the code-for-token exchange fails',
      {
        message: 'Failed obtaining azure-ad-b2c access token',
        query: { code: 'auth-code', state: 'some-state' }
      },
      'token_exchange_failed'
    ]
  ])(
    'redirects to the sign-in-failed page and logs a warning when %s',
    async (_case, options, reason) => {
      const logger = makeLogger()
      const result = await signinOidcController.handler(
        failedRequest({ ...options, logger }),
        makeH()
      )

      expect(result).toBe('redirect:/sign-in-failed')
      expect(logger.warn).toHaveBeenCalledWith(
        { signIn: expect.objectContaining({ reason }) },
        `Sign-in callback failed: ${reason}`
      )
    }
  )

  it.each([
    ['a failure it does not recognise', 'Something else went wrong'],
    ['no error from Bell at all', undefined]
  ])('logs reason unknown for %s', async (_case, message) => {
    const logger = makeLogger()
    await signinOidcController.handler(
      failedRequest({ message, logger }),
      makeH()
    )

    expect(logger.warn).toHaveBeenCalledWith(
      { signIn: { reason: 'unknown' } },
      'Sign-in callback failed: unknown'
    )
  })

  it("logs B2C's error and AADB2C code but not its free-text description", async () => {
    const logger = makeLogger()
    await signinOidcController.handler(
      failedRequest({
        message: `App rejected: ${cancelledDescription}`,
        query: {
          error: 'access_denied',
          error_description: cancelledDescription
        },
        logger
      }),
      makeH()
    )

    expect(logger.warn).toHaveBeenCalledWith(
      {
        signIn: {
          reason: 'access_denied',
          b2cError: 'access_denied',
          b2cErrorCode: 'AADB2C90091'
        }
      },
      'Sign-in callback failed: access_denied'
    )
  })

  it('leaves out a B2C error value that is not an OAuth error code', async () => {
    const logger = makeLogger()
    await signinOidcController.handler(
      failedRequest({
        message: 'Something else went wrong',
        query: { error: '<script>alert(1)</script>' },
        logger
      }),
      makeH()
    )

    expect(logger.warn.mock.calls[0][0].signIn).not.toHaveProperty('b2cError')
  })

  it('keeps the auth code, state and token payload out of the log', async () => {
    const logger = makeLogger()
    await signinOidcController.handler(
      failedRequest({
        message: 'Failed obtaining azure-ad-b2c access token',
        data: {
          access_token: 'secret-access-token',
          id_token: 'secret-id-token'
        },
        query: { code: 'secret-auth-code', state: 'secret-state' },
        logger
      }),
      makeH()
    )

    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret-')
  })

  it('does not call the account API, even though Bell passes partial credentials', async () => {
    await signinOidcController.handler(
      failedRequest({ message: 'Incorrect azure-ad-b2c state parameter' }),
      makeH()
    )

    expect(mockGetAccountDetailsById).not.toHaveBeenCalled()
  })

  it('does not set user in the session', async () => {
    const yar = makeYar()
    await signinOidcController.handler(
      failedRequest({
        message: 'Incorrect azure-ad-b2c state parameter',
        yar
      }),
      makeH()
    )

    expect(yar.set).not.toHaveBeenCalledWith('user', expect.anything())
  })

  // returnTo is a protected page, which would send them straight back to
  // /signin-oidc: a loop.
  it('does not send the person back into the service or into sign-in by itself', async () => {
    const h = makeH()
    await signinOidcController.handler(
      failedRequest({
        message: 'Missing azure-ad-b2c request token cookie',
        yar: makeYar({ returnTo: '/certificates-of-compliance' })
      }),
      h
    )

    expect(h.redirect).toHaveBeenCalledTimes(1)
    expect(h.redirect).toHaveBeenCalledWith('/sign-in-failed')
  })

  it('keeps returnTo and authLocale so a retry lands where the person was going', async () => {
    const yar = makeYar({
      returnTo: '/certificates-of-compliance',
      authLocale: 'cy'
    })
    const h = makeH()
    const result = await signinOidcController.handler(
      failedRequest({
        message: 'Incorrect azure-ad-b2c state parameter',
        yar
      }),
      h
    )

    expect(result).toBe('redirect:/sign-in-failed?lang=cy')
    expect(yar.clear).not.toHaveBeenCalledWith('returnTo')
    expect(yar.clear).not.toHaveBeenCalledWith('authLocale')
    expect(h.unstate).not.toHaveBeenCalledWith('auth-return-to')
  })

  it('redirects to /sign-in-failed?lang=cy from auth-return-to cookie when yar has no authLocale', async () => {
    const h = makeH()
    const result = await signinOidcController.handler(
      {
        ...failedRequest({
          message: 'Incorrect azure-ad-b2c state parameter',
          state: {
            'auth-return-to': {
              returnTo: '/?type=direct-producers&search=Aldbury',
              authLocale: 'cy'
            }
          }
        }),
        headers: { 'accept-language': 'en-GB' }
      },
      h
    )

    expect(result).toBe('redirect:/sign-in-failed?lang=cy')
    expect(h.unstate).not.toHaveBeenCalledWith('auth-return-to')
  })

  it('redirects to the sign-in-failed page behind the proxy prefix', async () => {
    const result = await signinOidcController.handler(
      {
        ...failedRequest({
          message: 'Incorrect azure-ad-b2c state parameter'
        }),
        headers: { 'x-forwarded-prefix': '/certificates-of-compliance' }
      },
      makeH()
    )

    expect(result).toBe('redirect:/certificates-of-compliance/sign-in-failed')
  })

  it('sends someone already signed in on to returnTo when a callback is replayed', async () => {
    const yar = makeYar({
      user: { name: 'Jane Smith' },
      returnTo: '/certificates-of-compliance'
    })
    const h = makeH()
    await signinOidcController.handler(
      failedRequest({
        message: 'Missing azure-ad-b2c request token cookie',
        yar
      }),
      h
    )

    expect(h.redirect).toHaveBeenCalledWith('/certificates-of-compliance')
  })

  it('shows a refused person the 403 again when they reload its callback', async () => {
    const h = makeH()
    const result = await signinOidcController.handler(
      failedRequest({
        message: 'Missing azure-ad-b2c request token cookie',
        yar: makeYar({ deniedUser: { name: 'Percy Producer' } })
      }),
      h
    )

    expect(h.view).toHaveBeenCalledWith(
      'error/access-denied',
      expect.anything()
    )
    expect(result).toEqual({ status: 403 })
  })

  it('logs a refused person reloading its callback once, as a warning with the reason', async () => {
    const logger = makeLogger()
    const result = await signinOidcController.handler(
      failedRequest({
        message: 'Missing azure-ad-b2c request token cookie',
        yar: makeYar({ deniedUser: { name: 'Percy Producer' } }),
        logger
      }),
      makeH()
    )

    // Not a Boom, so boom-error-logger does not log it a second time.
    expect(result.isBoom).toBeUndefined()
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(
      { signIn: { reason: 'missing_state_cookie' } },
      'Sign-in callback failed: missing_state_cookie'
    )
  })
})

describe('signInFailedController', () => {
  function render(request = {}) {
    const h = makeH()
    signInFailedController.handler(
      { query: {}, headers: {}, yar: makeYar(), ...request },
      h
    )
    return h.view.mock.calls[0]
  }

  it('renders the sign-in-failed page with a link to try again', () => {
    const [view, context] = render()

    expect(view).toBe('auth/sign-in-failed')
    expect(context).toEqual({
      pageTitle: 'Sorry, there was a problem signing you in',
      heading: 'Sorry, there was a problem signing you in',
      tryAgainPrefix: 'Try to',
      tryAgainLinkText: 'sign in again',
      tryAgainSuffix: '.',
      tryAgainUrl: '/signin-oidc'
    })
  })

  it('keeps Welsh on the try-again link, with English text until it is translated', () => {
    const [, context] = render({ query: { lang: 'cy' } })

    expect(context).toMatchObject({
      heading: 'Sorry, there was a problem signing you in',
      tryAgainUrl: '/signin-oidc?lang=cy'
    })
  })

  it('links the retry to /signin-oidc behind the proxy prefix', () => {
    const [, context] = render({
      headers: { 'x-forwarded-prefix': '/certificates-of-compliance' }
    })

    expect(context.tryAgainUrl).toBe('/certificates-of-compliance/signin-oidc')
  })
})
