import { describe, expect, test, vi, beforeEach } from 'vitest'

vi.mock('#services/account-api.service.js', () => ({
  createAccountApiService: vi.fn(() => ({}))
}))
vi.mock('#services/waste-obligations-api.service.js', () => ({
  createWasteObligationsApiService: vi.fn(() => ({}))
}))
vi.mock('#services/waste-organisations-api.service.js', () => ({
  createWasteOrganisationsApiService: vi.fn(() => ({}))
}))
vi.mock(
  '#server/routes/certificatesOfCompliance/detail/detail-fetch.service.js',
  () => ({
    getDeclarationDetail: vi.fn()
  })
)
vi.mock('./csoc-submission-history.js', () => ({
  loadPreviousYearDeclarations: vi.fn(),
  mapPreviousYears: vi.fn()
}))

import { getDeclarationDetail } from '#server/routes/certificatesOfCompliance/detail/detail-fetch.service.js'
import {
  loadPreviousYearDeclarations,
  mapPreviousYears
} from './csoc-submission-history.js'
import { getCsocCaseSubmissionViewModel } from './csoc-submission.service.js'

describe('getCsocCaseSubmissionViewModel', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  test('merges declaration detail with previous years and case submission i18n', async () => {
    getDeclarationDetail.mockResolvedValue({
      companyName: 'Howco Group plc',
      complianceYear: '2026',
      registrationType: 'DirectProducer'
    })
    loadPreviousYearDeclarations.mockResolvedValue([
      { year: 2025, declarations: [] }
    ])
    mapPreviousYears.mockReturnValue([{ year: '2025' }])

    const vm = await getCsocCaseSubmissionViewModel('org-1', 'decl-1', {
      traceId: 'trace-1',
      locale: 'en',
      routePrefix: ''
    })

    expect(getDeclarationDetail).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      'org-1',
      'decl-1',
      expect.objectContaining({ traceId: 'trace-1', locale: 'en' })
    )
    expect(loadPreviousYearDeclarations).toHaveBeenCalledWith(
      expect.anything(),
      'org-1',
      2026,
      'trace-1'
    )
    expect(mapPreviousYears).toHaveBeenCalledWith(
      [{ year: 2025, declarations: [] }],
      'org-1',
      'DirectProducer',
      'en',
      ''
    )
    expect(vm.companyName).toBe('Howco Group plc')
    expect(vm.previousYears).toEqual([{ year: '2025' }])
    expect(vm.submissionI18n.t('summary.assignedTo')).toBe('Assigned to')
    expect(vm.locale).toBe('en')
  })

  test('skips previous year fetch when compliance year is unknown', async () => {
    getDeclarationDetail.mockResolvedValue({
      companyName: 'Acme',
      complianceYear: null,
      registrationType: 'DirectProducer'
    })

    const vm = await getCsocCaseSubmissionViewModel('org-1', 'decl-1', {
      traceId: 'trace-1',
      locale: 'en',
      routePrefix: ''
    })

    expect(loadPreviousYearDeclarations).not.toHaveBeenCalled()
    expect(vm.previousYears).toEqual([])
  })
})
