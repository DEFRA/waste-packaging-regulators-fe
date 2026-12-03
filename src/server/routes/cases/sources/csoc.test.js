import { describe, expect, test, vi, beforeEach } from 'vitest'

vi.mock('#services/waste-obligations-api.service.js', () => ({
  createWasteObligationsApiService: vi.fn()
}))

vi.mock('../detail/csoc-submission.service.js', () => ({
  getCsocCaseSubmissionViewModel: vi.fn()
}))

import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import { getCsocCaseSubmissionViewModel } from '../detail/csoc-submission.service.js'
import { fetchCsocSubmission } from './csoc.js'

describe('cases/sources/csoc', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  test('returns submission unavailable when the declaration is missing', async () => {
    createWasteObligationsApiService.mockReturnValue({
      getComplianceDeclarationOrNull: vi.fn().mockResolvedValue(null)
    })

    const result = await fetchCsocSubmission({
      case: { orgId: 'org-1', sourceSystemId: 'decl-1' },
      traceId: 'trace-1',
      locale: 'en',
      routePrefix: ''
    })

    expect(result).toEqual({
      submission: null,
      submissionUnavailable: true
    })
    expect(getCsocCaseSubmissionViewModel).not.toHaveBeenCalled()
  })

  test('loads submission via case submission service when declaration exists', async () => {
    const submissionVm = { companyName: 'Acme Ltd', previousYears: [] }
    createWasteObligationsApiService.mockReturnValue({
      getComplianceDeclarationOrNull: vi
        .fn()
        .mockResolvedValue({ id: 'decl-1' })
    })
    getCsocCaseSubmissionViewModel.mockResolvedValue(submissionVm)

    const result = await fetchCsocSubmission({
      case: { orgId: 'org-1', sourceSystemId: 'decl-1' },
      traceId: 'trace-2',
      locale: 'en',
      routePrefix: '/prefix'
    })

    expect(getCsocCaseSubmissionViewModel).toHaveBeenCalledWith(
      'org-1',
      'decl-1',
      {
        traceId: 'trace-2',
        locale: 'en',
        routePrefix: '/prefix'
      }
    )
    expect(result).toEqual({
      submissionUnavailable: false,
      submission: submissionVm
    })
  })
})
