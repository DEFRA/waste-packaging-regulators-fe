import { describe, expect, test, vi } from 'vitest'

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

import {
  CM_CASE_TYPE_CSOC,
  CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
  CSOC_LIST_CASE_TYPES
} from '#server/routes/cases/common/constants.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import {
  assignCsocCasesToMe,
  fetchCasesListData,
  fetchCsocCases,
  mapCaseListItemToRow,
  unassignCsocCases
} from './case-list-fetch.service.js'

describe('mapCaseListItemToRow', () => {
  test('reads organisation fields from displayData', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-1',
        orgId: '550e8400-e29b-41d4-a716-446655440000',
        stateId: 'SUBMITTED',
        submittedAt: '2026-11-10T10:30:00.000Z',
        producerType: 'DIRECT_PRODUCER',
        displayData: {
          organisationName: { value: 'Acme Ltd', type: 'string' },
          organisationReference: { value: '100010', type: 'string' }
        }
      })
    ).toEqual({
      caseId: 'case-1',
      caseType: null,
      organisationName: 'Acme Ltd',
      organisationId: '100010',
      dateSubmitted: '2026-11-10T10:30:00.000Z',
      submissionStatus: 'SUBMITTED',
      producerType: 'DIRECT_PRODUCER',
      actionedBy: null
    })
  })

  test('leaves the organisation ID empty without a reference, never the orgId GUID', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-g',
        orgId: '550e8400-e29b-41d4-a716-446655440000',
        displayData: {
          organisationName: { value: 'Acme Ltd', type: 'string' }
        }
      })
    ).toMatchObject({
      organisationId: null
    })
  })

  test('falls back to null, or to displayData, for missing fields', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-2',
        displayData: {
          organisationName: 'Plain Ltd',
          organisationReference: 100020
        }
      })
    ).toEqual({
      caseId: 'case-2',
      caseType: null,
      organisationName: 'Plain Ltd',
      organisationId: '100020',
      dateSubmitted: null,
      submissionStatus: null,
      producerType: null,
      actionedBy: null
    })
  })

  test('shows who closed a case as actioned by', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-5',
        closedByName: 'Casey Closer',
        assignedToName: null
      }).actionedBy
    ).toBe('Casey Closer')
  })

  test('falls back to the assignee for a case closed before Case Management recorded who closed it', () => {
    expect(
      mapCaseListItemToRow({ id: 'case-6', assignedToName: 'Alex Regulator' })
        .actionedBy
    ).toBe('Alex Regulator')
  })

  test('reads a display field with no value, or no displayData, as null', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-3',
        displayData: { organisationName: { value: null, type: 'string' } }
      }).organisationName
    ).toBeNull()
    expect(mapCaseListItemToRow({ id: 'case-4' }).organisationName).toBeNull()
  })
})

describe('fetchCsocCases', () => {
  test('asks for open unassigned direct producer CSoC cases and keeps the total', async () => {
    const listCases = vi.fn().mockResolvedValue({
      items: [
        {
          id: '1',
          orgId: 'a',
          stateId: 'SUBMITTED',
          submittedAt: '2026-01-01T00:00:00.000Z',
          producerType: 'DIRECT_PRODUCER',
          displayData: {}
        }
      ],
      totalCount: 244,
      page: 1,
      pageSize: 20
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const sessionUser = { id: 'user-1', nationId: 1 }
    const result = await fetchCsocCases(sessionUser, 'trace-1', {
      producerType: 'DIRECT_PRODUCER',
      tab: 'unassigned',
      page: 1,
      pageSize: 20
    })

    expect(listCases).toHaveBeenCalledWith(
      {
        caseType: CM_CASE_TYPE_CSOC,
        producerType: 'DIRECT_PRODUCER',
        unassigned: true,
        isTerminal: false,
        page: 1,
        pageSize: 20
      },
      'trace-1'
    )
    expect(result.items).toHaveLength(1)
    expect(result.totalCount).toBe(244)
  })

  test('asks for open assigned-to-me cases by assigneeId', async () => {
    const listCases = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'cs-1',
          orgId: '200001',
          stateId: 'SUBMITTED',
          submittedAt: '2026-01-02T00:00:00.000Z',
          producerType: 'COMPLIANCE_SCHEME',
          displayData: {}
        }
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCsocCases(
      { id: 'user-9', nationId: 1 },
      'trace-2',
      {
        producerType: 'COMPLIANCE_SCHEME',
        tab: 'assigned-to-me',
        page: 1,
        pageSize: 20
      }
    )

    expect(listCases).toHaveBeenCalledWith(
      {
        caseType: CSOC_LIST_CASE_TYPES,
        producerType: 'COMPLIANCE_SCHEME',
        assigneeId: 'user-9',
        isTerminal: false,
        page: 1,
        pageSize: 20
      },
      'trace-2'
    )
    expect(result.items).toHaveLength(1)
    expect(result.totalCount).toBe(1)
  })

  test('asks for completed terminal cases without assignee filters', async () => {
    const listCases = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'done-1',
          orgId: '100010',
          stateId: 'CANCELLED',
          assignedToName: 'Alex Regulator',
          submittedAt: '2026-01-01T00:00:00.000Z',
          producerType: 'DIRECT_PRODUCER',
          displayData: {}
        }
      ],
      totalCount: 3,
      page: 1,
      pageSize: 20
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCsocCases(
      { id: 'user-1', nationId: 1 },
      'trace-3',
      {
        producerType: 'DIRECT_PRODUCER',
        tab: 'completed',
        page: 1,
        pageSize: 20
      }
    )

    expect(listCases).toHaveBeenCalledWith(
      {
        caseType: CSOC_LIST_CASE_TYPES,
        producerType: 'DIRECT_PRODUCER',
        isTerminal: true,
        page: 1,
        pageSize: 20
      },
      'trace-3'
    )
    expect(result.items[0]).toMatchObject({
      caseId: 'done-1',
      actionedBy: 'Alex Regulator'
    })
    expect(result.totalCount).toBe(3)
  })

  test('puts unassigned cancelled-after-acceptance cases on the unassigned tab', async () => {
    const listCases = vi.fn().mockImplementation((params) => {
      if (params.caseType === CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE) {
        return Promise.resolve({
          items: [
            {
              id: 'caa-unassigned',
              caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
              stateId: 'CANCELLED',
              isTerminal: true,
              displayData: {
                organisationName: {
                  value: 'Example Producer England 100126 Ltd',
                  type: 'string'
                },
                organisationReference: { value: '100126', type: 'string' }
              }
            },
            {
              id: 'caa-completed',
              caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
              stateId: 'CANCELLED',
              isTerminal: true,
              closedById: 'user-1',
              closedByName: 'Regulator Admin England',
              displayData: {
                organisationName: {
                  value: 'Example Producer England 100036 Ltd',
                  type: 'string'
                },
                organisationReference: { value: '100036', type: 'string' }
              }
            }
          ],
          totalCount: 2,
          page: 1,
          pageSize: 100
        })
      }
      return Promise.resolve({
        items: [
          {
            id: 'open-1',
            caseType: CM_CASE_TYPE_CSOC,
            stateId: 'SUBMITTED',
            displayData: {}
          }
        ],
        totalCount: 29,
        page: 1,
        pageSize: 20
      })
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCsocCases(
      { id: 'user-1', nationId: 1 },
      'trace-caa-unassigned',
      {
        producerType: 'DIRECT_PRODUCER',
        tab: 'unassigned',
        page: 1,
        pageSize: 20
      }
    )

    expect(result.totalCount).toBe(30)
    expect(result.items.map((item) => item.caseId)).toEqual([
      'caa-unassigned',
      'open-1'
    ])
    expect(result.items[0]).toMatchObject({
      caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
      organisationId: '100126',
      submissionStatus: 'CANCELLED'
    })
  })

  test('keeps cancelled-after-acceptance cases with a closer on the completed tab', async () => {
    const listCases = vi.fn().mockImplementation((params) => {
      if (params.caseType === CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE) {
        return Promise.resolve({
          items: [
            {
              id: 'caa-unassigned',
              caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
              assignedToId: null,
              closedByName: null,
              displayData: {}
            },
            {
              id: 'caa-completed',
              caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
              closedById: 'user-1',
              closedByName: 'Regulator Admin England',
              displayData: {}
            }
          ],
          totalCount: 2
        })
      }
      return Promise.resolve({
        items: [
          {
            id: 'caa-unassigned',
            caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
            displayData: {}
          },
          {
            id: 'caa-completed',
            caseType: CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE,
            closedByName: 'Regulator Admin England',
            displayData: {}
          },
          {
            id: 'done-csoc',
            caseType: CM_CASE_TYPE_CSOC,
            assignedToName: 'Alex Regulator',
            displayData: {}
          }
        ],
        totalCount: 31,
        page: 1,
        pageSize: 20
      })
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCsocCases(
      { id: 'user-1', nationId: 1 },
      'trace-caa-completed',
      {
        producerType: 'DIRECT_PRODUCER',
        tab: 'completed',
        page: 1,
        pageSize: 20
      }
    )

    expect(result.totalCount).toBe(30)
    expect(result.items.map((item) => item.caseId)).toEqual([
      'caa-completed',
      'done-csoc'
    ])
  })

  test('returns an empty page without calling the API for unsupported tabs', async () => {
    const listCases = vi.fn()
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCsocCases(
      { id: 'user-1', nationId: 1 },
      'trace-3b',
      {
        producerType: 'DIRECT_PRODUCER',
        tab: 'assigned-to-team',
        page: 1,
        pageSize: 20
      }
    )

    expect(listCases).not.toHaveBeenCalled()
    expect(result).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 20 })
  })

  test('uses the requested paging and no cases when the response leaves them out', async () => {
    createCaseManagementApiService.mockReturnValue({
      listCases: vi.fn().mockResolvedValue({})
    })

    const result = await fetchCsocCases(
      { id: 'user-1', nationId: 1 },
      'trace-4',
      {
        producerType: 'DIRECT_PRODUCER',
        tab: 'unassigned',
        page: 3,
        pageSize: 50
      }
    )

    expect(result).toEqual({ items: [], totalCount: 0, page: 3, pageSize: 50 })
  })

  test('asks for the first page of 20 on unassigned by default', async () => {
    const listCases = vi.fn().mockResolvedValue({})
    createCaseManagementApiService.mockReturnValue({ listCases })

    await fetchCsocCases({ id: 'user-1', nationId: 1 }, 'trace-5', {
      producerType: 'DIRECT_PRODUCER'
    })

    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({ unassigned: true, page: 1, pageSize: 20 }),
      'trace-5'
    )
  })
})

describe('fetchCasesListData', () => {
  test('fetches active tab rows and parallel count probe for compliance schemes', async () => {
    const listCases = vi.fn().mockImplementation((params) => {
      if (params.isTerminal) {
        return Promise.resolve({
          items: [
            { id: 'case-c-1', assignedToName: 'Jamie Lee', displayData: {} }
          ],
          totalCount: 2
        })
      }
      if (params.unassigned) {
        return Promise.resolve({
          items: [{ id: 'case-u-1', displayData: {} }],
          totalCount: 25
        })
      }
      return Promise.resolve({
        items: [{ id: 'case-m-1', displayData: {} }],
        totalCount: 4
      })
    })
    createCaseManagementApiService.mockClear()
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCasesListData(
      { id: 'user-1', nationId: 1 },
      'trace-list-1',
      {
        organisationType: 'compliance-schemes',
        tab: 'unassigned',
        page: 1,
        pageSize: 20
      }
    )

    expect(createCaseManagementApiService).toHaveBeenCalledTimes(1)

    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        producerType: 'COMPLIANCE_SCHEME',
        unassigned: true,
        page: 1,
        pageSize: 20
      }),
      'trace-list-1'
    )
    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        producerType: 'COMPLIANCE_SCHEME',
        assigneeId: 'user-1',
        page: 1,
        pageSize: 1
      }),
      'trace-list-1'
    )
    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        producerType: 'COMPLIANCE_SCHEME',
        isTerminal: true,
        page: 1,
        pageSize: 1
      }),
      'trace-list-1'
    )
    expect(result.counts).toEqual({
      unassigned: 25,
      'assigned-to-me': 4,
      'assigned-to-team': 0,
      completed: 2
    })
    expect(result.currentPage).toBe(1)
    expect(result.totalPages).toBe(2)
    expect(result.items).toHaveLength(1)
  })

  test('clamps to the last valid page when requested page exceeds total pages', async () => {
    const listCases = vi.fn().mockImplementation((params) => {
      if (params.assigneeId) {
        return Promise.resolve({ items: [], totalCount: 0 })
      }
      if (params.page === 3) {
        return Promise.resolve({ items: [], totalCount: 21 })
      }
      return Promise.resolve({
        items: [{ id: 'case-21', displayData: {} }],
        totalCount: 21
      })
    })
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCasesListData(
      { id: 'user-1', nationId: 1 },
      'trace-clamp-1',
      {
        organisationType: 'direct-producers',
        tab: 'unassigned',
        page: 3,
        pageSize: 20
      }
    )

    expect(result.currentPage).toBe(2)
    expect(result.totalPages).toBe(2)
    expect(result.items.map((item) => item.caseId)).toEqual(['case-21'])
  })

  test('returns empty data for an unmapped organisation type', async () => {
    const listCases = vi.fn()
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCasesListData(
      { id: 'user-1', nationId: 1 },
      'trace-unknown',
      { organisationType: 'unknown', tab: 'unassigned', page: 1 }
    )

    expect(listCases).not.toHaveBeenCalled()
    expect(result).toEqual({
      items: [],
      counts: {
        unassigned: 0,
        'assigned-to-me': 0,
        'assigned-to-team': 0,
        completed: 0
      },
      currentPage: 1,
      totalPages: 1
    })
  })
})

describe('assignCsocCasesToMe', () => {
  test('calls assignCases with current regulator identity and onlyIfUnassigned', async () => {
    const assignCases = vi.fn().mockResolvedValue({
      assigned: [{ id: 'case-1' }],
      failed: []
    })
    createCaseManagementApiService.mockReturnValue({ assignCases })

    const result = await assignCsocCasesToMe(
      { id: 'user-1', name: 'James Walker', nationId: 1 },
      'trace-assign-1',
      ['case-1']
    )

    expect(assignCases).toHaveBeenCalledWith(
      {
        caseIds: ['case-1'],
        assigneeId: 'user-1',
        assigneeName: 'James Walker',
        actorName: 'James Walker',
        onlyIfUnassigned: true
      },
      'trace-assign-1'
    )
    expect(result).toEqual({ assigned: [{ id: 'case-1' }], failed: [] })
  })

  test('defaults missing assigned and failed arrays to empty', async () => {
    createCaseManagementApiService.mockReturnValue({
      assignCases: vi.fn().mockResolvedValue(null)
    })

    const result = await assignCsocCasesToMe(
      { id: 'user-1', name: 'James Walker', nationId: 1 },
      'trace-assign-2',
      ['case-1']
    )

    expect(result).toEqual({ assigned: [], failed: [] })
  })
})

describe('unassignCsocCases', () => {
  test('calls unassignCases with current regulator name and tracing header', async () => {
    const unassignCases = vi.fn().mockResolvedValue({
      unassigned: [{ id: 'case-1' }],
      failed: []
    })
    createCaseManagementApiService.mockReturnValue({ unassignCases })

    const result = await unassignCsocCases(
      { id: 'user-1', name: 'James Walker', nationId: 1 },
      'trace-unassign-1',
      ['case-1']
    )

    expect(unassignCases).toHaveBeenCalledWith(
      {
        caseIds: ['case-1'],
        actorName: 'James Walker'
      },
      'trace-unassign-1'
    )
    expect(result).toEqual({ unassigned: [{ id: 'case-1' }], failed: [] })
  })

  test('defaults missing unassigned and failed arrays to empty', async () => {
    createCaseManagementApiService.mockReturnValue({
      unassignCases: vi.fn().mockResolvedValue(null)
    })

    const result = await unassignCsocCases(
      { id: 'user-1', name: 'James Walker', nationId: 1 },
      'trace-unassign-2',
      ['case-1']
    )

    expect(result).toEqual({ unassigned: [], failed: [] })
  })
})
