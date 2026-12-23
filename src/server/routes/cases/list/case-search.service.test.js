import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

import { CM_CASE_TYPE_CSOC } from '../common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { getCaseManagementComplianceSearchResults } from './case-search.service.js'

describe('#getCaseManagementComplianceSearchResults', () => {
  const sessionUser = { id: 'reg-1', nationId: 1 }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('searches Case Management and maps the cases to search rows', async () => {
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

    const result = await getCaseManagementComplianceSearchResults(
      'direct-producers',
      'CM Org',
      sessionUser,
      'trace-cm',
      'en'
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
    expect(result.total).toBe(1)
    expect(result.truncated).toBe(false)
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
    expect(createCaseManagementApiService).not.toHaveBeenCalled()
  })
})
