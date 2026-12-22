vi.mock('#config/config.js', () => ({
  config: { get: vi.fn() }
}))

vi.mock('#server/common/helpers/logging/logger.js', () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  })
}))

vi.mock('#services/waste-obligations-api.service.js', () => ({
  createWasteObligationsApiService: vi.fn()
}))

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

// list.service.js pulls these in, and their real modules read config at import time.
vi.mock('#services/waste-organisations-api.service.js', () => ({
  createWasteOrganisationsApiService: vi.fn()
}))

vi.mock('#services/account-api.service.js', () => ({
  createAccountApiService: vi.fn()
}))

import { config } from '#config/config.js'
import { CM_CASE_TYPE_CSOC } from '#server/routes/cases/common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import {
  getCaseManagementComplianceSearchResults,
  getComplianceSearchResults
} from './search.service.js'

function buildDeclaration(overrides = {}) {
  return {
    id: 'decl-1',
    status: 'Submitted',
    created: '2027-01-31',
    obligationStatus: 'Met',
    isRegulation43Compliant: true,
    obligations: [],
    organisation: {
      id: 'org-1',
      registrationType: 'DirectProducer',
      name: 'ZEINA FOODS LIMITED',
      referenceNumber: '100245'
    },
    ...overrides
  }
}

function buildUnsubmitted(overrides = {}) {
  return {
    organisationId: 'org-9',
    obligationYear: 2026,
    registrationType: 'DirectProducer',
    name: 'NEVER SUBMITTED LTD',
    referenceNumber: '100999',
    recyclingObligationsMet: null,
    obligationCoveragePercentage: null,
    ...overrides
  }
}

describe('#getComplianceSearchResults', () => {
  let listComplianceDeclarations
  let listUnsubmittedComplianceDeclarations

  beforeEach(() => {
    config.get.mockImplementation((key) => {
      if (key === 'caseManagement.enabled') {
        return false
      }
      return undefined
    })
    listComplianceDeclarations = vi.fn()
    // Search draws on both endpoints, so every test needs this stubbed even when
    // it only asserts on the declaration half.
    listUnsubmittedComplianceDeclarations = vi.fn().mockResolvedValue({
      unsubmittedOrganisations: [],
      total: 0
    })
    createWasteObligationsApiService.mockReturnValue({
      listComplianceDeclarations,
      listUnsubmittedComplianceDeclarations
    })
  })

  describe('with the real API', () => {
    beforeEach(() => {
      config.get.mockImplementation((key) => {
        if (key === 'useMockApi') {
          return false
        }
        if (key === 'caseManagement.enabled') {
          return false
        }
        return ''
      })
    })

    test('Should request pending, accepted and cancelled together for the page organisation type', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [],
        total: 0
      })

      await getComplianceSearchResults('compliance-schemes', 'zeina', 'trace-1')

      expect(listComplianceDeclarations).toHaveBeenCalledWith(
        {
          obligationYear: 2026,
          status: 'Submitted,Accepted,Cancelled',
          registrationType: 'ComplianceScheme',
          country: null,
          search: 'zeina',
          sortColumn: 'DateSubmitted',
          sortDirection: 'desc',
          page: 1,
          pageSize: 100
        },
        'trace-1'
      )
    })

    test('Should pass regulator country filter when provided', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [],
        total: 0
      })

      await getComplianceSearchResults(
        'direct-producers',
        'acme',
        'trace-1',
        'GB-SCT'
      )

      expect(listComplianceDeclarations).toHaveBeenCalledWith(
        expect.objectContaining({ country: 'GB-SCT' }),
        'trace-1'
      )
    })

    test('Should label Submitted as Pending, and pass Accepted and Cancelled through', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({ id: 'a', status: 'Submitted' }),
          buildDeclaration({ id: 'b', status: 'Accepted' }),
          buildDeclaration({ id: 'c', status: 'Cancelled' })
        ],
        total: 3
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items.map((item) => item.submissionStatus)).toEqual([
        'Pending',
        'Accepted',
        'Cancelled'
      ])
    })

    // Only Submitted, Accepted and Cancelled are requested, so this is a guard
    // against the API returning something else rather than an expected path.
    test('Should fall back to the raw status when it has no label', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({ id: 'a', status: 'Queried' })
        ],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items[0].submissionStatus).toBe('Queried')
    })

    // Ordering is delegated to the API via the sort parameter, so the rows are
    // rendered in the order they arrive rather than being reordered here.
    test('Should return one row per submission in the order the API returned them', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({ id: 'newer', created: '2027-02-20' }),
          buildDeclaration({ id: 'middle', created: '2027-01-31' }),
          buildDeclaration({ id: 'older', created: '2027-01-10' })
        ],
        total: 3
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items.map((item) => item.id)).toEqual(['newer', 'middle', 'older'])
      expect(listComplianceDeclarations).toHaveBeenCalledWith(
        expect.objectContaining({
          sortColumn: 'DateSubmitted',
          sortDirection: 'desc'
        }),
        undefined
      )
    })

    test('Should use the scheme operator name for compliance schemes', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({
            organisation: {
              id: 'org-2',
              registrationType: 'ComplianceScheme',
              name: null,
              schemeOperatorName: 'Operator Co',
              referenceNumber: '530001'
            }
          })
        ],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'compliance-schemes',
        'operator'
      )

      expect(items[0].organisationName).toBe('Operator Co')
      expect(items[0].organisationReferenceNumber).toBe('530001')
    })

    test('Should compute the percentage met from the embedded obligations', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({
            obligations: [
              { tonnages: { accepted: 90, obligated: 100 } },
              { tonnages: { accepted: 10, obligated: 100 } }
            ]
          })
        ],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items[0].obligationCoveragePercentage).toBe(50)
    })

    test('Should leave the percentage empty when there are no obligations', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [buildDeclaration({ obligations: [] })],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items[0].obligationCoveragePercentage).toBeNull()
    })

    test('Should report truncation when the total exceeds the rows returned', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [buildDeclaration()],
        total: 250
      })

      const result = await getComplianceSearchResults('direct-producers', 'ltd')

      expect(result.total).toBe(250)
      expect(result.truncated).toBe(true)
    })

    test('Should return no items when nothing matches', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [],
        total: 0
      })

      const result = await getComplianceSearchResults(
        'direct-producers',
        'zzzz'
      )

      expect(result).toEqual({ items: [], total: 0, truncated: false })
    })
  })

  describe('not-submitted organisations', () => {
    beforeEach(() => {
      config.get.mockImplementation((key) =>
        key === 'useMockApi' ? false : ''
      )
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [],
        total: 0
      })
    })

    test('Should request unsubmitted organisations for the same year, type and term', async () => {
      await getComplianceSearchResults('compliance-schemes', 'zeina', 'trace-1')

      expect(listUnsubmittedComplianceDeclarations).toHaveBeenCalledWith(
        {
          obligationYear: 2026,
          registrationType: 'ComplianceScheme',
          country: null,
          search: 'zeina',
          // DateSubmitted is not in this endpoint's sort vocabulary and would be
          // rejected, so search asks for name order.
          sort: 'Name[asc]',
          page: 1,
          pageSize: 100
        },
        'trace-1'
      )
    })

    test('Should pass the regulator country filter to both endpoints', async () => {
      await getComplianceSearchResults(
        'direct-producers',
        'acme',
        'trace-1',
        'GB-SCT'
      )

      expect(listComplianceDeclarations).toHaveBeenCalledWith(
        expect.objectContaining({ country: 'GB-SCT' }),
        'trace-1'
      )
      expect(listUnsubmittedComplianceDeclarations).toHaveBeenCalledWith(
        expect.objectContaining({ country: 'GB-SCT' }),
        'trace-1'
      )
    })

    test('Should label an unsubmitted organisation Not submitted and carry no declaration', async () => {
      listUnsubmittedComplianceDeclarations.mockResolvedValue({
        unsubmittedOrganisations: [
          buildUnsubmitted({
            name: 'NEVER SUBMITTED LTD',
            referenceNumber: '100999',
            recyclingObligationsMet: false,
            obligationCoveragePercentage: 12
          })
        ],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'never'
      )

      expect(items).toEqual([
        expect.objectContaining({
          id: null,
          submissionStatus: 'Not submitted',
          organisationName: 'NEVER SUBMITTED LTD',
          organisationReferenceNumber: '100999',
          recyclingObligationsMet: false,
          obligationCoveragePercentage: 12,
          // Regulation 43 is declaration content, and there is no declaration.
          regulation43Met: null,
          dateSubmitted: null
        })
      ])
    })

    test('Should sum the totals of both endpoints', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({ id: 'a' }),
          buildDeclaration({ id: 'b' })
        ],
        total: 2
      })
      listUnsubmittedComplianceDeclarations.mockResolvedValue({
        unsubmittedOrganisations: [buildUnsubmitted()],
        total: 1
      })

      const { total, truncated } = await getComplianceSearchResults(
        'direct-producers',
        'ltd'
      )

      expect(total).toBe(3)
      expect(truncated).toBe(false)
    })

    test('Should report truncation when only the unsubmitted search is capped', async () => {
      listUnsubmittedComplianceDeclarations.mockResolvedValue({
        unsubmittedOrganisations: [buildUnsubmitted()],
        total: 250
      })

      const { total, truncated } = await getComplianceSearchResults(
        'direct-producers',
        'ltd'
      )

      expect(total).toBe(250)
      expect(truncated).toBe(true)
    })

    // A cancelled-only organisation reaches both endpoints: the unsubmitted one
    // because it holds no live declaration, the declaration search because its
    // cancelled submission matched.
    test('Should lead a cancelled-only organisation with its Not submitted row', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [
          buildDeclaration({
            id: 'cancelled-1',
            status: 'Cancelled',
            organisation: {
              id: 'org-1',
              registrationType: 'DirectProducer',
              name: 'ZEINA FOODS LIMITED',
              referenceNumber: '100245'
            }
          })
        ],
        total: 1
      })
      listUnsubmittedComplianceDeclarations.mockResolvedValue({
        unsubmittedOrganisations: [
          buildUnsubmitted({
            organisationId: 'org-1',
            name: 'ZEINA FOODS LIMITED',
            referenceNumber: '100245'
          })
        ],
        total: 1
      })

      const { items, total } = await getComplianceSearchResults(
        'direct-producers',
        'zeina'
      )

      expect(items.map((item) => item.submissionStatus)).toEqual([
        'Not submitted',
        'Cancelled'
      ])
      expect(total).toBe(2)
    })

    test('Should place an organisation that has never submitted after one that has', async () => {
      listComplianceDeclarations.mockResolvedValue({
        complianceDeclarations: [buildDeclaration({ id: 'submitted-1' })],
        total: 1
      })
      listUnsubmittedComplianceDeclarations.mockResolvedValue({
        unsubmittedOrganisations: [
          buildUnsubmitted({ organisationId: 'org-never' })
        ],
        total: 1
      })

      const { items } = await getComplianceSearchResults(
        'direct-producers',
        'ltd'
      )

      expect(items.map((item) => item.submissionStatus)).toEqual([
        'Pending',
        'Not submitted'
      ])
    })
  })

  describe('case management search', () => {
    const sessionUser = { id: 'reg-1', nationId: 1 }

    test('delegates to Case Management when the feature flag is on', async () => {
      config.get.mockImplementation((key) =>
        key === 'caseManagement.enabled' ? true : undefined
      )
      const searchCases = vi.fn().mockResolvedValue({
        items: [
          {
            id: 'case-1',
            stateId: 'SUBMITTED',
            submittedAt: '2026-12-21T15:42:53.468Z',
            displayData: {
              organisationName: { value: 'CM Org Ltd', type: 'string' },
              organisationReference: { value: '100888', type: 'string' },
              dateSubmitted: {
                value: '2026-12-14T15:51:00.000Z',
                type: 'date'
              }
            }
          }
        ],
        totalCount: 1
      })
      createCaseManagementApiService.mockReturnValue({ searchCases })

      const result = await getComplianceSearchResults(
        'direct-producers',
        'CM Org',
        'trace-cm',
        null,
        { sessionUser, locale: 'en' }
      )

      expect(createCaseManagementApiService).toHaveBeenCalledWith({
        sessionUser
      })
      expect(searchCases).toHaveBeenCalledWith(
        {
          caseType: CM_CASE_TYPE_CSOC,
          producerType: 'DIRECT_PRODUCER',
          search: 'CM Org',
          relevantYear: 2026,
          page: 1,
          pageSize: 100,
          sort: 'dateSubmitted',
          dir: 'desc'
        },
        'trace-cm'
      )
      expect(result.items[0].organisationName).toBe('CM Org Ltd')
      expect(result.items[0].submissionStatus).toBe('Pending')
      expect(result.items[0].dateSubmitted).toBe('2026-12-14T15:51:00.000Z')
      expect(createWasteObligationsApiService).not.toHaveBeenCalled()
    })

    test('rejects search when the session user has no Case Management nation', async () => {
      await expect(
        getCaseManagementComplianceSearchResults(
          'direct-producers',
          'Acme',
          { nationId: 99 },
          'trace-1',
          'en'
        )
      ).rejects.toMatchObject({ output: { statusCode: 403 } })
    })
  })
})
