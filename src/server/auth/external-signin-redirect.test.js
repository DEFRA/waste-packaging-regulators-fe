import { describe, expect, it, vi } from 'vitest'

import { statusCodes } from '#server/common/constants/status-codes.js'

import { convertExternalSigninRedirect } from './external-signin-redirect.js'

function makeToolkit() {
  const chain = {
    code: vi.fn(),
    header: vi.fn()
  }
  chain.code.mockReturnValue(chain)
  chain.header.mockReturnValue(chain)

  return {
    continue: Symbol('continue'),
    view: vi.fn(() => chain),
    chain
  }
}

function makeRequest(overrides = {}) {
  return {
    query: {},
    headers: {},
    yar: { _store: null },
    response: {
      statusCode: statusCodes.found,
      headers: {
        location:
          'https://azdcuspoc2.b2clogin.com/tenant/flow/oauth2/v2.0/authorize?client_id=123&state=abc'
      }
    },
    ...overrides
  }
}

describe('#external-signin-redirect', () => {
  describe('convertExternalSigninRedirect', () => {
    it('renders the bounce view for a 302 external authorize redirect', () => {
      const request = makeRequest()
      const h = makeToolkit()

      const result = convertExternalSigninRedirect(request, h)

      expect(result).toBe(h.chain)
      expect(h.view).toHaveBeenCalledWith('auth/sign-in-redirect', {
        authorizeUrl:
          'https://azdcuspoc2.b2clogin.com/tenant/flow/oauth2/v2.0/authorize?client_id=123&state=abc',
        locale: 'en',
        title: 'Sign in',
        continueText: 'Continue'
      })
      expect(h.chain.code).toHaveBeenCalledWith(statusCodes.ok)
      expect(h.chain.header).toHaveBeenCalledWith('Cache-Control', 'no-store')
      expect(h.chain.header).toHaveBeenCalledWith(
        'Referrer-Policy',
        'no-referrer'
      )
    })

    it('uses Welsh view strings when requested by query parameter', () => {
      const request = makeRequest({ query: { lang: 'cy' } })
      const h = makeToolkit()

      convertExternalSigninRedirect(request, h)

      expect(h.view).toHaveBeenCalledWith('auth/sign-in-redirect', {
        authorizeUrl:
          'https://azdcuspoc2.b2clogin.com/tenant/flow/oauth2/v2.0/authorize?client_id=123&state=abc',
        locale: 'cy',
        title: 'Mewngofnodi',
        continueText: 'Parhau'
      })
    })

    it.each([
      ['missing response', { response: undefined }],
      [
        'Boom response',
        {
          response: {
            isBoom: true,
            statusCode: statusCodes.found,
            headers: { location: 'https://b2c.example.test/auth' }
          }
        }
      ],
      [
        'non-302 200 response',
        {
          response: {
            statusCode: statusCodes.ok,
            headers: { location: 'https://b2c.example.test/auth' }
          }
        }
      ],
      [
        'non-302 403 response',
        {
          response: {
            statusCode: statusCodes.forbidden,
            headers: { location: 'https://b2c.example.test/auth' }
          }
        }
      ],
      [
        'non-302 500 response',
        {
          response: {
            statusCode: statusCodes.internalServerError,
            headers: { location: 'https://b2c.example.test/auth' }
          }
        }
      ],
      [
        'missing location header',
        { response: { statusCode: statusCodes.found, headers: {} } }
      ],
      [
        'local root redirect',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: '/' }
          }
        }
      ],
      [
        'local cases redirect',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: '/cases' }
          }
        }
      ],
      [
        'local sign-in-failed redirect',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: '/sign-in-failed' }
          }
        }
      ],
      [
        'protocol-relative URL',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: '//evil.example/auth' }
          }
        }
      ],
      [
        'javascript URI',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: 'javascript:alert(1)' }
          }
        }
      ],
      [
        'malformed external URL',
        {
          response: {
            statusCode: statusCodes.found,
            headers: { location: 'https://[invalid' }
          }
        }
      ]
    ])('passes through unchanged for %s', (_case, overrides) => {
      const request = makeRequest(overrides)
      const h = makeToolkit()

      const result = convertExternalSigninRedirect(request, h)

      expect(result).toBe(h.continue)
      expect(h.view).not.toHaveBeenCalled()
    })
  })
})
