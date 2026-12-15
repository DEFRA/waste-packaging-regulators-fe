import { vi } from 'vitest'

vi.mock('#services/govuk-notify.service.js', async (importOriginal) => {
  const { createCancellationEmailNotifyModuleMock } =
    await import('#test-helpers/cancellation-email-notify.mock.js')
  return createCancellationEmailNotifyModuleMock(importOriginal)
})

import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { caseManagementRecords } from '#mocks/case-management/fixtures.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { loadEmailPreviewPage } from '#server/routes/certificatesOfCompliance/cancel/cancel.page-object.js'

const FOUND = 302
const MINE = '01JBR0MYDP01'
const MINE_ACME = '01JBR0MYDP02'
const MY_SCHEME = '01JBR0MYSCHEME01'
const UNASSIGNED = '01JBR0UNASSIGNEDDP01'
const COLLEAGUES = '01JBR0ASSIGNEDDP02'
const ACCEPTED = '01JBR0ACCEPTEDSCHEME01'
const LIST_QUERY = '?type=direct-producers&tab=assigned-to-me'

const caseUrl = (id, suffix = '', query = '') =>
  `/cases/CSoC/${id}${suffix}${query}`

const cannotDecide = [
  ['an unassigned', UNASSIGNED],
  ["a colleague's", COLLEAGUES],
  ['an accepted', ACCEPTED]
]

describe('#casesCancel', () => {
  const app = setupRegulatorsApp()
  let store

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    store = createCaseManagementStore(caseManagementRecords)
    vi.spyOn(store, 'applyAction')
    getMockServer().use(...caseManagementHandlers(store))
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
    vi.restoreAllMocks()
  })

  describe('GET /cancel/reason', () => {
    it('is not found when case management is disabled', async () => {
      config.set('caseManagement.enabled', false)
      const response = await app.get(caseUrl(MINE, '/cancel/reason'))
      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    it('asks the assignee why, posting back to the case route', async () => {
      const response = await app.get(
        caseUrl(MINE, '/cancel/reason', LIST_QUERY)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('name="cancel-reason"')
      expect(response.payload).toContain('value="incorrect-signer"')
      expect(response.payload).toContain('value="producer-request"')
      expect(response.payload).toContain(
        'action="/cases/CSoC/01JBR0MYDP01/cancel/reason?type=direct-producers&amp;tab=assigned-to-me"'
      )
      expect(response.payload).toContain(
        'href="/cases/CSoC/01JBR0MYDP01?type=direct-producers&amp;tab=assigned-to-me"'
      )
    })

    it('pre-selects the reason carried in the URL', async () => {
      const response = await app.get(
        caseUrl(MINE, '/cancel/reason', '?reason=submitted-early')
      )

      expect(response.payload).toMatch(/value="submitted-early"\s+checked/)
    })

    it('uses statement wording for a compliance scheme', async () => {
      const response = await app.get(caseUrl(MY_SCHEME, '/cancel/reason'))

      expect(response.payload).toContain('statement')
      expect(response.payload).not.toContain('this certificate')
    })

    it.each(cannotDecide)(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, id) => {
        const response = await app.get(caseUrl(id, '/cancel/reason'))

        expect(response.statusCode).toBe(FOUND)
        expect(response.headers.location).toBe(caseUrl(id))
      }
    )

    it('is not found for a case of another type', async () => {
      const response = await app.get(`/cases/Other/${MINE}/cancel/reason`)
      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('POST /cancel/reason', () => {
    it('re-asks with an error when no reason is chosen', async () => {
      const response = await app.post(caseUrl(MINE, '/cancel/reason'), '')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
      expect(response.payload).toContain(
        'Select why you are cancelling this certificate'
      )
    })

    it('re-asks with an error for a reason that is not on the list', async () => {
      const response = await app.post(
        caseUrl(MINE, '/cancel/reason'),
        'cancel-reason=made-up'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
    })

    it('goes on to the check page with the reason and the list tab', async () => {
      const response = await app.post(
        caseUrl(MINE, '/cancel/reason', LIST_QUERY),
        'cancel-reason=obligations-changed'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(
          MINE,
          '/cancel/check',
          `${LIST_QUERY}&reason=obligations-changed`
        )
      )
    })

    it('sends someone the case is not assigned to back to its details page', async () => {
      const response = await app.post(
        caseUrl(COLLEAGUES, '/cancel/reason'),
        'cancel-reason=obligations-changed'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(COLLEAGUES))
    })
  })

  describe('GET /cancel/check', () => {
    it('shows the reason, a change link, the email preview link and posts to the cancel route', async () => {
      const response = await app.get(
        caseUrl(MINE, '/cancel/check', `${LIST_QUERY}&reason=producer-request`)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('name="cancel-reason"')
      expect(response.payload).toContain('value="producer-request"')
      expect(response.payload).toContain(
        'action="/cases/CSoC/01JBR0MYDP01/cancel?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"'
      )
      expect(response.payload).toContain(
        'href="/cases/CSoC/01JBR0MYDP01/cancel/reason?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"'
      )
      expect(response.payload).toContain(
        'href="/cases/CSoC/01JBR0MYDP01/cancel/email-preview?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"'
      )
    })

    it('sends the user back to choose a reason when none is in the URL', async () => {
      const response = await app.get(caseUrl(MINE, '/cancel/check'))

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(MINE, '/cancel/reason'))
    })

    it.each(cannotDecide)(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, id) => {
        const response = await app.get(
          caseUrl(id, '/cancel/check', '?reason=producer-request')
        )

        expect(response.statusCode).toBe(FOUND)
        expect(response.headers.location).toBe(caseUrl(id))
      }
    )
  })

  describe('GET /cancel/email-preview', () => {
    it('previews the email for the case’s declaration', async () => {
      const response = await app.get(
        caseUrl(MINE_ACME, '/cancel/email-preview', '?reason=producer-request')
      )
      const page = loadEmailPreviewPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.toLine).toBe('catherine.morris@acme.test, user@example.com')
    })

    it('sends the user back to choose a reason when none is in the URL', async () => {
      const response = await app.get(caseUrl(MINE, '/cancel/email-preview'))

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(MINE, '/cancel/reason'))
    })

    it('sends someone the case is not assigned to back to its details page', async () => {
      const response = await app.get(
        caseUrl(COLLEAGUES, '/cancel/email-preview', '?reason=producer-request')
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(COLLEAGUES))
    })
  })

  describe('GET /cancel', () => {
    it('goes to the check page and never cancels', async () => {
      const response = await app.get(
        caseUrl(MINE, '/cancel', `${LIST_QUERY}&reason=producer-request`)
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(MINE, '/cancel/check', `${LIST_QUERY}&reason=producer-request`)
      )
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('drops a reason that is not on the list', async () => {
      const response = await app.get(
        caseUrl(MINE, '/cancel', '?reason=made-up')
      )

      expect(response.headers.location).toBe(caseUrl(MINE, '/cancel/check'))
    })
  })

  describe('POST /cancel', () => {
    it('cancels the case through Case Management with the English reason, as the signed-in caseworker', async () => {
      const response = await app.post(
        caseUrl(MINE, '/cancel', `${LIST_QUERY}&lang=cy`),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(MINE, '', `${LIST_QUERY}&lang=cy`)
      )
      expect(store.applyAction).toHaveBeenCalledWith(
        MINE,
        'cancel',
        {
          decision: { reason: 'Producer requested to cancel' },
          actorName: 'James Walker',
          actorEmail: 'mock-user@test.local'
        },
        expect.objectContaining({ nation: 'ENGLAND' })
      )
    })

    it('sends the user back to choose a reason when none is posted', async () => {
      const response = await app.post(caseUrl(MINE, '/cancel'), '')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(MINE, '/cancel/reason'))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it.each(cannotDecide)(
      'makes no decision on %s case',
      async (_label, id) => {
        const response = await app.post(
          caseUrl(id, '/cancel'),
          'cancel-reason=producer-request'
        )

        expect(response.statusCode).toBe(FOUND)
        expect(response.headers.location).toBe(caseUrl(id))
        expect(store.applyAction).not.toHaveBeenCalled()
      }
    )

    it('goes back to the details page when Case Management refuses the decision', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 409,
        title: 'Not assigned to caller',
        detail: 'Unassigned meanwhile.'
      })

      const response = await app.post(
        caseUrl(MINE, '/cancel'),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(MINE))
    })

    it('surfaces any other Case Management failure', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 400,
        title: 'Missing decision field',
        detail: 'Bad.'
      })

      const response = await app.post(
        caseUrl(MINE, '/cancel'),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBeGreaterThanOrEqual(400)
    })
  })
})
