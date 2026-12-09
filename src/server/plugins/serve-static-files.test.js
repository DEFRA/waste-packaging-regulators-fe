import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { load } from 'cheerio'
import { createServer } from '#server/server.js'
import { statusCodes } from '#server/common/constants/status-codes.js'

const require = createRequire(import.meta.url)
const wrcAssetsImagesDir = path.join(
  path.dirname(
    require.resolve('@defra/waste-regulator-components-fe/package.json')
  ),
  'dist/wrc/assets/images'
)

describe('#serveStaticFiles', () => {
  let server

  describe('When secure context is disabled', () => {
    beforeAll(async () => {
      server = await createServer()
      await server.initialize()
    })

    afterAll(async () => {
      await server.stop({ timeout: 0 })
    })

    test('Should serve favicon as expected', async () => {
      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/favicon.ico'
      })

      expect(statusCode).toBe(statusCodes.noContent)
    })

    test.each([
      'favicon.ico',
      'favicon.svg',
      'apple-touch-icon.png',
      'govuk-crest.svg'
    ])(
      'Should serve the Defra %s instead of the GOV.UK default',
      async (icon) => {
        const { statusCode, rawPayload } = await server.inject({
          method: 'GET',
          url: `/public/assets/images/${icon}`
        })

        expect(statusCode).toBe(statusCodes.ok)
        expect(rawPayload).toEqual(
          readFileSync(path.join(wrcAssetsImagesDir, icon))
        )
      }
    )

    test('Should reject query parameters on /favicon.ico with 400', async () => {
      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/favicon.ico?v=1'
      })

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test.each([
      '/public/assets/images/favicon.svg?v=1',
      '/public/assets/images/favicon.svg?v=1%20AND%201=1',
      '/public/assets/images/favicon.ico?v=1',
      '/public/assets/images/apple-touch-icon.png?v=1'
    ])('Should reject query parameters on %s with 400', async (url) => {
      const { statusCode } = await server.inject({
        method: 'GET',
        url
      })

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test('Should render layout icon links without query strings and serve each icon', async () => {
      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/cookies'
      })

      expect(statusCode).toBe(statusCodes.ok)

      const $ = load(result)
      const hrefs = $('link[rel="icon"], link[rel="apple-touch-icon"]')
        .map((_, el) => $(el).attr('href'))
        .get()

      expect(hrefs).toEqual([
        '/public/assets/images/favicon.ico',
        '/public/assets/images/favicon.svg',
        '/public/assets/images/apple-touch-icon.png'
      ])

      for (const href of hrefs) {
        const iconResponse = await server.inject({
          method: 'GET',
          url: href
        })
        expect(iconResponse.statusCode).toBe(statusCodes.ok)
      }
    })
  })
})
