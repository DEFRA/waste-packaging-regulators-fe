import { vi } from 'vitest'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { caseDecisionSessionKeys } from '../common/decision-session.js'

vi.mock(
  '#server/common/helpers/regulator-case-management-nation.js',
  async (importOriginal) => {
    const actual = await importOriginal()
    return {
      getRegulatorCaseManagementNation: vi.fn(
        actual.getRegulatorCaseManagementNation
      )
    }
  }
)

const FOUND = 302
const ORGS = [
  { name: 'Ashby Producers Ltd', status: 'pending' },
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

const acceptUrl = (id, query = '') => `/cases/CSoC/${id}/accept${query}`
const detailUrl = (id, query = '') => `/cases/CSoC/${id}${query}`

describe('#casesAccept', () => {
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

  describe('GET', () => {
    it('is not found when case management is disabled', async () => {
      config.set('caseManagement.enabled', false)
      const response = await app.get(acceptUrl(cases.mine.id))
      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    it('asks the assignee to confirm, posting back to the case route', async () => {
      const response = await app.get(
        acceptUrl(cases.mine.id, '?type=direct-producers&tab=assigned-to-me')
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain(
        'Are you sure you want to accept this certificate for Ashby Producers Ltd?'
      )
      expect(response.payload).toContain('name="confirm-accept"')
      expect(response.payload).toContain(
        `action="/cases/CSoC/${cases.mine.id}/accept?type=direct-producers&amp;tab=assigned-to-me"`
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}?type=direct-producers&amp;tab=assigned-to-me"`
      )
    })

    it('uses statement wording for a compliance scheme', async () => {
      const response = await app.get(acceptUrl(cases.myScheme.id))

      expect(response.payload).toContain(
        'Are you sure you want to accept this statement for'
      )
    })

    it.each([
      ['unassigned', 'unassigned'],
      ["a colleague's", 'colleagues'],
      ['an accepted', 'accepted']
    ])(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, key) => {
        const { id } = cases[key]
        const response = await app.get(acceptUrl(id))

        expect(response.statusCode).toBe(FOUND)
        expect(response.headers.location).toBe(detailUrl(id))
      }
    )

    it('is not found for a case that does not exist', async () => {
      const response = await app.get(acceptUrl('unknown-case-id'))
      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    it('is forbidden when the regulator has no Case Management nation', async () => {
      getRegulatorCaseManagementNation.mockReturnValueOnce(null)
      const response = await app.get(acceptUrl(cases.mine.id))
      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    it('is not found for a case of another type', async () => {
      const response = await app.get(`/cases/Other/${cases.mine.id}/accept`)
      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('POST', () => {
    it('re-asks with an error when nothing is chosen', async () => {
      const response = await app.post(acceptUrl(cases.mine.id), '')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('goes back to the details page without a decision on "no"', async () => {
      const response = await app.post(
        acceptUrl(cases.mine.id),
        'confirm-accept=no'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(cases.mine.id))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('accepts the case through Case Management on "yes", as the signed-in caseworker', async () => {
      const response = await app.post(
        acceptUrl(cases.mine.id, '?type=direct-producers&tab=assigned-to-me'),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        detailUrl(cases.mine.id, '?type=direct-producers&tab=assigned-to-me')
      )
      expect(store.applyAction).toHaveBeenCalledWith(
        cases.mine.id,
        'accept',
        { actorName: 'James Walker', actorEmail: 'mock-user@test.local' },
        expect.objectContaining({ nation: 'ENGLAND' })
      )
    })

    it('sends someone the case is not assigned to back to its details page, even without a choice', async () => {
      const response = await app.post(acceptUrl(cases.colleagues.id), '')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(cases.colleagues.id))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('makes no decision for someone the case is not assigned to', async () => {
      const response = await app.post(
        acceptUrl(cases.colleagues.id),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(cases.colleagues.id))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('goes back to the details page when Case Management refuses the decision', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 409,
        title: 'Not assigned to caller',
        detail: 'Unassigned meanwhile.'
      })

      const response = await app.post(
        acceptUrl(cases.mine.id),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(cases.mine.id))
    })

    it('surfaces any other Case Management failure', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 400,
        title: 'Invalid action',
        detail: 'Bad.'
      })

      const response = await app.post(
        acceptUrl(cases.mine.id),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBeGreaterThanOrEqual(400)
    })
  })

  it('names its session keys for the details page', () => {
    expect(caseDecisionSessionKeys).toEqual({
      refused: expect.any(String),
      outcome: expect.any(String)
    })
  })
})
