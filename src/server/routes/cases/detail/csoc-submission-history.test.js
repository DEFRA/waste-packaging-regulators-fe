import { describe, expect, test, vi } from 'vitest'

import {
  loadPreviousYearDeclarations,
  mapPreviousYears
} from './csoc-submission-history.js'

describe('csoc-submission-history', () => {
  describe('loadPreviousYearDeclarations', () => {
    test('returns empty array when obligation year or org id is missing', async () => {
      const api = { listOrganisationComplianceDeclarations: vi.fn() }
      await expect(
        loadPreviousYearDeclarations(api, null, 2026, 'trace')
      ).resolves.toEqual([])
      await expect(
        loadPreviousYearDeclarations(api, 'org-1', null, 'trace')
      ).resolves.toEqual([])
      expect(api.listOrganisationComplianceDeclarations).not.toHaveBeenCalled()
    })

    test('requests the three prior obligation years', async () => {
      const listOrganisationComplianceDeclarations = vi
        .fn()
        .mockResolvedValue({ complianceDeclarations: [] })
      const api = { listOrganisationComplianceDeclarations }

      const result = await loadPreviousYearDeclarations(
        api,
        'org-1',
        2026,
        'trace-1'
      )

      expect(listOrganisationComplianceDeclarations).toHaveBeenCalledTimes(3)
      expect(listOrganisationComplianceDeclarations).toHaveBeenCalledWith(
        { organisationId: 'org-1', obligationYear: 2025 },
        'trace-1'
      )
      expect(listOrganisationComplianceDeclarations).toHaveBeenCalledWith(
        { organisationId: 'org-1', obligationYear: 2024 },
        'trace-1'
      )
      expect(listOrganisationComplianceDeclarations).toHaveBeenCalledWith(
        { organisationId: 'org-1', obligationYear: 2023 },
        'trace-1'
      )
      expect(result.map((entry) => entry.year)).toEqual([2025, 2024, 2023])
    })
  })

  describe('mapPreviousYears', () => {
    test('prefers Accepted over Submitted declarations and sorts years descending', () => {
      const rows = mapPreviousYears(
        [
          {
            year: 2024,
            declarations: [
              {
                id: 'd-sub',
                status: 'Submitted',
                created: '2024-10-01T00:00:00Z',
                obligationStatus: 'NotMet'
              },
              {
                id: 'd-acc',
                status: 'Accepted',
                created: '2024-11-01T00:00:00Z',
                obligationStatus: 'Met'
              }
            ]
          },
          {
            year: 2025,
            declarations: []
          },
          {
            year: 2023,
            declarations: [
              {
                id: 'd-2023',
                status: 'Submitted',
                created: '2023-11-18T00:00:00Z',
                obligationStatus: 'Met'
              }
            ]
          }
        ],
        'org-uuid',
        'DirectProducer',
        'en',
        ''
      )

      expect(rows).toHaveLength(2)
      expect(rows[0].year).toBe('2024')
      expect(rows[0].dateSubmitted).toMatch(/2024/)
      expect(rows[0].recyclingObligationsMet).toBe(true)
      expect(rows[0].viewCertificateUrl).toContain(
        '/org-uuid/certificate/d-acc'
      )
      expect(rows[1].year).toBe('2023')
    })

    test('uses statement path for compliance schemes', () => {
      const rows = mapPreviousYears(
        [
          {
            year: 2025,
            declarations: [
              {
                id: 'stmt-1',
                status: 'Submitted',
                created: '2025-01-06T00:00:00Z',
                obligationStatus: 'NotMet'
              }
            ]
          }
        ],
        'org-cs',
        'ComplianceScheme',
        'en',
        ''
      )

      expect(rows[0].viewCertificateUrl).toContain('/org-cs/statement/stmt-1')
      expect(rows[0].recyclingObligationsMet).toBe(false)
    })
  })
})
