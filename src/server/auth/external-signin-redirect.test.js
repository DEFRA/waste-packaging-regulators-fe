import { describe, expect, it, vi } from 'vitest'

import { statusCodes } from '#server/common/constants/status-codes.js'

import {
  buildSigninRedirectHtml,
  convertExternalSigninRedirect
} from './external-signin-redirect.js'

function makeToolkit() {
  const chain = {
    code: vi.fn(),
    type: vi.fn(),
    header: vi.fn()
  }
  chain.code.mockReturnValue(chain)
  chain.type.mockReturnValue(chain)
  chain.header.mockReturnValue(chain)

  return {
    continue: Symbol('continue'),
    response: vi.fn(() => chain),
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
  describe('buildSigninRedirectHtml', () => {
    it('escapes HTML special characters in interpolated URL and strings', () => {
      const html = buildSigninRedirectHtml(
        'https://b2c.example.test/auth?a=1&b="quoted"&c=\'single\'&d=<tag>',
        'en'
      )

      expect(html).toContain(
        'content="0;url=https://b2c.example.test/auth?a=1&amp;b=&quot;quoted&quot;&amp;c=&#39;single&#39;&amp;d=&lt;tag&gt;"'
      )
      expect(html).toContain(
        '<a href="https://b2c.example.test/auth?a=1&amp;b=&quot;quoted&quot;&amp;c=&#39;single&#39;&amp;d=&lt;tag&gt;">Continue</a>'
      )
      expect(html).not.toContain('<tag>')
    })

    it('renders Welsh title and link text for cy locale', () => {
      const html = buildSigninRedirectHtml(
        'https://b2c.example.test/authorize',
        'cy'
      )

      expect(html).toContain('<html lang="cy">')
      expect(html).toContain('<title>Mewngofnodi</title>')
      expect(html).toContain('>Parhau</a>')
    })
  })

  describe('convertExternalSigninRedirect', () => {
    it('converts a 302 external authorize redirect into a 200 HTML meta-refresh response', () => {
      const request = makeRequest()
      const h = makeToolkit()

      const result = convertExternalSigninRedirect(request, h)

      expect(result).toBe(h.chain)
      expect(h.response).toHaveBeenCalledWith(
        expect.stringContaining(
          '<meta http-equiv="refresh" content="0;url=https://azdcuspoc2.b2clogin.com/tenant/flow/oauth2/v2.0/authorize?client_id=123&amp;state=abc">'
        )
      )
      expect(h.chain.code).toHaveBeenCalledWith(statusCodes.ok)
      expect(h.chain.type).toHaveBeenCalledWith('text/html')
      expect(h.chain.header).toHaveBeenCalledWith('Cache-Control', 'no-store')
      expect(h.chain.header).toHaveBeenCalledWith(
        'Referrer-Policy',
        'no-referrer'
      )
    })

    it('uses Welsh locale when requested by query parameter', () => {
      const request = makeRequest({ query: { lang: 'cy' } })
      const h = makeToolkit()

      convertExternalSigninRedirect(request, h)

      const html = h.response.mock.calls[0][0]
      expect(html).toContain('<html lang="cy">')
      expect(html).toContain('<title>Mewngofnodi</title>')
      expect(html).toContain('>Parhau</a>')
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
      expect(h.response).not.toHaveBeenCalled()
    })
  })
})
