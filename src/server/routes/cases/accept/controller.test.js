import { vi } from 'vitest'

import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { caseManagementRecords } from '#mocks/case-management/fixtures.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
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
const MINE = '01JBR0MYDP01'
const MY_SCHEME = '01JBR0MYSCHEME01'
const UNASSIGNED = '01JBR0UNASSIGNEDDP01'
const COLLEAGUES = '01JBR0ASSIGNEDDP02'
const ACCEPTED = '01JBR0ACCEPTEDSCHEME01'

const acceptUrl = (id, query = '') => `/cases/CSoC/${id}/accept${query}`
const detailUrl = (id, query = '') => `/cases/CSoC/${id}${query}`

describe('#casesAccept', () => {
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

  describe('GET', () => {
    it('is not found when case management is disabled', async () => {
      config.set('caseManagement.enabled', false)
      const response = await app.get(acceptUrl(MINE))
      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    it('asks the assignee to confirm, posting back to the case route', async () => {
      const response = await app.get(
        acceptUrl(MINE, '?type=direct-producers&tab=assigned-to-me')
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain(
        'Are you sure you want to accept this certificate for'
      )
      expect(response.payload).toContain('name="confirm-accept"')
      expect(response.payload).toContain(
        'action="/cases/CSoC/01JBR0MYDP01/accept?type=direct-producers&amp;tab=assigned-to-me"'
      )
      expect(response.payload).toContain(
        'href="/cases/CSoC/01JBR0MYDP01?type=direct-producers&amp;tab=assigned-to-me"'
      )
    })

    it('uses statement wording for a compliance scheme', async () => {
      const response = await app.get(acceptUrl(MY_SCHEME))

      expect(response.payload).toContain(
        'Are you sure you want to accept this statement for'
      )
    })

    it.each([
      ['unassigned', UNASSIGNED],
      ["a colleague's", COLLEAGUES],
      ['an accepted', ACCEPTED]
    ])(
      'sends someone who cannot decide %s case back to its details page',
      async (_label, id) => {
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
      const response = await app.get(acceptUrl(MINE))
      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    it('is not found for a case of another type', async () => {
      const response = await app.get(`/cases/Other/${MINE}/accept`)
      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('POST', () => {
    it('re-asks with an error when nothing is chosen', async () => {
      const response = await app.post(acceptUrl(MINE), '')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('govuk-error-summary')
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('goes back to the details page without a decision on "no"', async () => {
      const response = await app.post(acceptUrl(MINE), 'confirm-accept=no')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(MINE))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('accepts the case through Case Management on "yes", as the signed-in caseworker', async () => {
      const response = await app.post(
        acceptUrl(MINE, '?type=direct-producers&tab=assigned-to-me'),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(
        detailUrl(MINE, '?type=direct-producers&tab=assigned-to-me')
      )
      expect(store.applyAction).toHaveBeenCalledWith(
        MINE,
        'accept',
        { actorName: 'James Walker', actorEmail: 'mock-user@test.local' },
        expect.objectContaining({ nation: 'ENGLAND' })
      )
    })

    it('sends someone the case is not assigned to back to its details page, even without a choice', async () => {
      const response = await app.post(acceptUrl(COLLEAGUES), '')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(COLLEAGUES))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('makes no decision for someone the case is not assigned to', async () => {
      const response = await app.post(
        acceptUrl(COLLEAGUES),
        'confirm-accept=yes'
      )

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(COLLEAGUES))
      expect(store.applyAction).not.toHaveBeenCalled()
    })

    it('goes back to the details page when Case Management refuses the decision', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 409,
        title: 'Not assigned to caller',
        detail: 'Unassigned meanwhile.'
      })

      const response = await app.post(acceptUrl(MINE), 'confirm-accept=yes')

      expect(response.statusCode).toBe(FOUND)
      expect(response.headers.location).toBe(detailUrl(MINE))
    })

    it('surfaces any other Case Management failure', async () => {
      store.applyAction.mockReturnValue({
        ok: false,
        status: 400,
        title: 'Invalid action',
        detail: 'Bad.'
      })

      const response = await app.post(acceptUrl(MINE), 'confirm-accept=yes')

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
