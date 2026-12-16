import { vi } from 'vitest'

vi.mock('#services/govuk-notify.service.js', async (importOriginal) => {
  const { createCancellationEmailNotifyModuleMock } =
    await import('#test-helpers/cancellation-email-notify.mock.js')
  return createCancellationEmailNotifyModuleMock(importOriginal)
})

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { loadEmailPreviewPage } from '#server/routes/certificatesOfCompliance/cancel/cancel.page-object.js'

const FOUND = 302
const LIST_QUERY = '?type=direct-producers&tab=assigned-to-me'
// The email preview lists the approved contact and the submitter, so both are declared here.
const ORGS = [
  {
    name: 'Ashby Producers Ltd',
    status: 'pending',
    submitter: 'Nadia Roche',
    persons: [
      {
        firstName: 'Clara',
        lastName: 'Hughes',
        email: 'clara.hughes@ashby.test',
        telephoneNumber: '020 7946 0100',
        serviceRole: 'Approved Person'
      },
      {
        userId: 'scenario-user-0',
        firstName: 'Nadia',
        lastName: 'Roche',
        email: 'nadia.roche@scenario.test',
        serviceRole: 'Delegated Person'
      }
    ]
  },
  {
    name: 'Brookfield Compliance Operators',
    type: 'compliance-scheme',
    status: 'pending'
  }
]
const ME = {
  assignedToId: MOCK_AUTH_USER_OIDS.en,
  assignedToName: 'James Walker'
}
const COLLEAGUE = { assignedToId: 'caseworker-2', assignedToName: 'Sam Patel' }

const caseUrl = (id, suffix = '', query = '') =>
  `/cases/CSoC/${id}${suffix}${query}`

const cannotDecide = [
  ['an unassigned', 'unassigned'],
  ["a colleague's", 'colleagues'],
  ['an accepted', 'accepted']
]

describe('#casesCancel', () => {
  const app = setupRegulatorsApp()
  let store
  let cases

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    const scenario = app.given(ORGS)
    const producer = scenario.byName('Ashby Producers Ltd')
    const scheme = scenario.byName('Brookfield Compliance Operators')
    const caseFor = (index, org, overrides = {}) =>
      makeCaseRecord(index, {
        orgId: org.organisationId,
        sourceSystemId: org.declarationId,
        producerType:
          org.type === 'ComplianceScheme'
            ? 'COMPLIANCE_SCHEME'
            : 'DIRECT_PRODUCER',
        ...overrides
      })
    cases = {
      mine: caseFor(1, producer, ME),
      myScheme: caseFor(2, scheme, ME),
      unassigned: caseFor(3, producer),
      colleagues: caseFor(4, producer, COLLEAGUE),
      accepted: caseFor(5, scheme, { stateId: 'ACCEPTED', isTerminal: true })
    }
    store = givenCases(Object.values(cases))
    vi.spyOn(store, 'applyAction')
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
    vi.restoreAllMocks()
  })

  describe('GET /cancel/reason', () => {
    it('is not found when case management is disabled', async () => {
      config.set('caseManagement.enabled', false)
      const response = await app.get(caseUrl(cases.mine.id, '/cancel/reason'))
      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    it('asks the assignee why, posting back to the case route', async () => {
      const response = await app.get(
        caseUrl(cases.mine.id, '/cancel/reason', LIST_QUERY)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('name="cancel-reason"')
      expect(response.payload).toContain('value="incorrect-signer"')
      expect(response.payload).toContain('value="producer-request"')
      expect(response.payload).toContain(
        `action="/cases/CSoC/${cases.mine.id}/cancel/reason?type=direct-producers&amp;tab=assigned-to-me"`
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}?type=direct-producers&amp;tab=assigned-to-me"`
      )
    })

    it('pre-selects the reason carried in the URL', async () => {
      const response = await app.get(
        caseUrl(cases.mine.id, '/cancel/reason', '?reason=submitted-early')
      )

      expect(response.payload).toMatch(/value="submitted-early"\s+checked/)
    })

    it('uses statement wording for a compliance scheme', async () => {
      const response = await app.get(
        caseUrl(cases.myScheme.id, '/cancel/reason')
      )

      expect(response.payload).toContain('statement')
      expect(response.payload).not.toContain('this certificate')
    })

    it.each(cannotDecide)(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, key) => {
        const { id } = cases[key]
        const response = await app.get(caseUrl(id, '/cancel/reason'))

        expect(response.statusCode).toBe(FOUND)
        expect(response.headers.location).toBe(caseUrl(id))
      }
    )

    it('is not found for a case of another type', async () => {
      const response = await app.get(
        `/cases/Other/${cases.mine.id}/cancel/reason`
      )
      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('POST /cancel/reason', () => {
    it('re-asks with an error when no reason is chosen', async () => {
      const response = await app.post(
        caseUrl(cases.mine.id, '/cancel/reason'),
        ''
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
      expect(response.payload).toContain(
        'Select why you are cancelling this certificate'
      )
    })

    it('re-asks with an error for a reason that is not on the list', async () => {
      const response = await app.post(
        caseUrl(cases.mine.id, '/cancel/reason'),
        'cancel-reason=made-up'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
    })

    it('goes on to the check page with the reason and the list tab', async () => {
      const response = await app.post(
        caseUrl(cases.mine.id, '/cancel/reason', LIST_QUERY),
        'cancel-reason=obligations-changed'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(
          cases.mine.id,
          '/cancel/check',
          `${LIST_QUERY}&reason=obligations-changed`
        )
      )
    })

    it('sends someone the case is not assigned to back to its details page', async () => {
      const response = await app.post(
        caseUrl(cases.colleagues.id, '/cancel/reason'),
        'cancel-reason=obligations-changed'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(cases.colleagues.id))
    })
  })

  describe('GET /cancel/check', () => {
    it('shows the reason, a change link, the email preview link and posts to the cancel route', async () => {
      const response = await app.get(
        caseUrl(
          cases.mine.id,
          '/cancel/check',
          `${LIST_QUERY}&reason=producer-request`
        )
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('name="cancel-reason"')
      expect(response.payload).toContain('value="producer-request"')
      expect(response.payload).toContain(
        `action="/cases/CSoC/${cases.mine.id}/cancel?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"`
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}/cancel/reason?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"`
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}/cancel/email-preview?type=direct-producers&amp;tab=assigned-to-me&amp;reason=producer-request"`
      )
    })

    it('sends the user back to choose a reason when none is in the URL', async () => {
      const response = await app.get(caseUrl(cases.mine.id, '/cancel/check'))

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(cases.mine.id, '/cancel/reason')
      )
    })

    it.each(cannotDecide)(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, key) => {
        const { id } = cases[key]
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
        caseUrl(
          cases.mine.id,
          '/cancel/email-preview',
          '?reason=producer-request'
        )
      )
      const page = loadEmailPreviewPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.toLine).toBe(
        'clara.hughes@ashby.test, nadia.roche@scenario.test'
      )
    })

    it('sends the user back to choose a reason when none is in the URL', async () => {
      const response = await app.get(
        caseUrl(cases.mine.id, '/cancel/email-preview')
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(cases.mine.id, '/cancel/reason')
      )
    })

    it('sends someone the case is not assigned to back to its details page', async () => {
      const response = await app.get(
        caseUrl(
          cases.colleagues.id,
          '/cancel/email-preview',
          '?reason=producer-request'
        )
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(cases.colleagues.id))
    })
  })

  describe('GET /cancel', () => {
    it('goes to the check page and never cancels', async () => {
      const response = await app.get(
        caseUrl(
          cases.mine.id,
          '/cancel',
          `${LIST_QUERY}&reason=producer-request`
        )
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(
          cases.mine.id,
          '/cancel/check',
          `${LIST_QUERY}&reason=producer-request`
        )
      )
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('drops a reason that is not on the list', async () => {
      const response = await app.get(
        caseUrl(cases.mine.id, '/cancel', '?reason=made-up')
      )

      expect(response.headers.location).toBe(
        caseUrl(cases.mine.id, '/cancel/check')
      )
    })
  })

  describe('POST /cancel', () => {
    it('cancels the case through Case Management with the English reason, as the signed-in caseworker', async () => {
      const response = await app.post(
        caseUrl(cases.mine.id, '/cancel', `${LIST_QUERY}&lang=cy`),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(cases.mine.id, '', `${LIST_QUERY}&lang=cy`)
      )
      expect(store.applyAction).toHaveBeenCalledWith(
        cases.mine.id,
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
      const response = await app.post(caseUrl(cases.mine.id, '/cancel'), '')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        caseUrl(cases.mine.id, '/cancel/reason')
      )
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it.each(cannotDecide)(
      'makes no decision on %s case',
      async (_label, key) => {
        const { id } = cases[key]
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
        caseUrl(cases.mine.id, '/cancel'),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(caseUrl(cases.mine.id))
    })

    it('surfaces any other Case Management failure', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 400,
        title: 'Missing decision field',
        detail: 'Bad.'
      })

      const response = await app.post(
        caseUrl(cases.mine.id, '/cancel'),
        'cancel-reason=producer-request'
      )

      expect(response.statusCode).toBeGreaterThanOrEqual(400)
    })
  })
})
