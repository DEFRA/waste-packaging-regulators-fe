import { describe, expect, test, vi, beforeEach } from 'vitest'
import Boom from '@hapi/boom'

import { ApiError } from '#services/apiBaseClient/api-error.js'
import { statusCodes } from '#server/common/constants/status-codes.js'

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

vi.mock('../sources/index.js', () => ({
  getCaseTypeSource: vi.fn()
}))

import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { getCaseTypeSource } from '../sources/index.js'
import { getCaseDetailViewModel } from './case-detail.service.js'

describe('getCaseDetailViewModel', () => {
  const sessionUser = { nationId: 1 }

  beforeEach(() => {
    vi.resetAllMocks()
  })

  test('throws not found when CM returns 404', async () => {
    createCaseManagementApiService.mockReturnValue({
      getCase: vi
        .fn()
        .mockRejectedValue(
          new ApiError({ message: 'missing', status: statusCodes.notFound })
        )
    })

    await expect(
      getCaseDetailViewModel({
        caseType: 'CSoC',
        caseId: 'missing',
        sessionUser,
        traceId: 'trace',
        locale: 'en',
        routePrefix: ''
      })
    ).rejects.toMatchObject({ output: { statusCode: 404 } })
  })

  test('throws not found when route case type does not match CM case type', async () => {
    createCaseManagementApiService.mockReturnValue({
      getCase: vi.fn().mockResolvedValue({ id: '1', caseType: 'OTHER' })
    })

    await expect(
      getCaseDetailViewModel({
        caseType: 'CSoC',
        caseId: '1',
        sessionUser,
        traceId: 'trace',
        locale: 'en',
        routePrefix: ''
      })
    ).rejects.toEqual(Boom.notFound())
  })

  test('merges submission fields and preserves case back link and assignee', async () => {
    createCaseManagementApiService.mockReturnValue({
      getCase: vi.fn().mockResolvedValue({
        id: 'case-1',
        caseType: 'CSoC',
        assignedToId: null,
        assignedToName: null,
        displayData: {
          organisationName: { value: 'Howco Group plc' }
        },
        timeline: []
      })
    })
    getCaseTypeSource.mockReturnValue({
      submissionPartial: 'cases/detail/partials/csoc-submission-detail.njk',
      fetchSubmission: vi.fn().mockResolvedValue({
        submissionUnavailable: false,
        submission: {
          companyName: 'Howco Group plc',
          submissionI18n: { t: (key) => key },
          previousYears: []
        }
      })
    })

    const vm = await getCaseDetailViewModel({
      caseType: 'CSoC',
      caseId: 'case-1',
      sessionUser,
      traceId: 'trace',
      locale: 'en',
      routePrefix: '',
      listQuery: { type: 'direct-producers', tab: 'unassigned' }
    })

    expect(vm.backlink).toContain('/cases?')
    expect(vm.backlink).toContain('type=direct-producers')
    expect(vm.showAssignee).toBe(true)
    expect(vm.assignee).toBe('Unassigned')
    expect(vm.assigneeIsUnassigned).toBe(true)
    expect(vm.pageTitle).toBe('Howco Group plc')
    expect(vm.submissionPartial).toBe(
      'cases/detail/partials/csoc-submission-detail.njk'
    )
  })

  test('returns shell when submission is unavailable', async () => {
    createCaseManagementApiService.mockReturnValue({
      getCase: vi.fn().mockResolvedValue({
        id: 'case-1',
        caseType: 'CSoC',
        displayData: {},
        timeline: []
      })
    })
    getCaseTypeSource.mockReturnValue({
      submissionPartial: 'cases/detail/partials/csoc-submission-detail.njk',
      fetchSubmission: vi.fn().mockResolvedValue({
        submission: null,
        submissionUnavailable: true
      })
    })

    const vm = await getCaseDetailViewModel({
      caseType: 'CSoC',
      caseId: 'case-1',
      sessionUser,
      traceId: 'trace',
      locale: 'en',
      routePrefix: ''
    })

    expect(vm.submissionUnavailable).toBe(true)
    expect(vm.showAssignee).toBeUndefined()
  })
})
