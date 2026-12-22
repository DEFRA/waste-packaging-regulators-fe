import { describe, expect, test, vi } from 'vitest'

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { CM_CASE_TYPE_CSOC } from '../common/constants.js'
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
          organisationReference: { value: '100010', type: 'string' },
          dateSubmitted: {
            value: '2026-11-08T09:00:00.000Z',
            type: 'date'
          }
        }
      })
    ).toEqual({
      caseId: 'case-1',
      organisationName: 'Acme Ltd',
      organisationId: '100010',
      dateSubmitted: '2026-11-08T09:00:00.000Z',
      submissionStatus: 'SUBMITTED',
      producerType: 'DIRECT_PRODUCER',
      actionedBy: null,
      assignedTo: null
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

  test('falls back to submittedAt when displayData has no dateSubmitted', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-date',
        submittedAt: '2026-11-10T10:30:00.000Z',
        displayData: {
          organisationName: { value: 'Acme Ltd', type: 'string' }
        }
      })
    ).toMatchObject({
      dateSubmitted: '2026-11-10T10:30:00.000Z'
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
      organisationName: 'Plain Ltd',
      organisationId: '100020',
      dateSubmitted: null,
      submissionStatus: null,
      producerType: null,
      actionedBy: null,
      assignedTo: null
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

  test('shows the assignee as assigned to, not who closed the case', () => {
    expect(
      mapCaseListItemToRow({
        id: 'case-7',
        closedByName: 'Casey Closer',
        assignedToName: 'Alex Regulator'
      }).assignedTo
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
        assignedTo: ['nobody'],
        isTerminal: false,
        page: 1,
        pageSize: 20
      },
      'trace-1'
    )
    expect(result.items).toHaveLength(1)
    expect(result.totalCount).toBe(244)
  })

  test('asks for open cases assigned to the caller', async () => {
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
        caseType: CM_CASE_TYPE_CSOC,
        producerType: 'COMPLIANCE_SCHEME',
        assignedTo: ['self'],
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
        caseType: CM_CASE_TYPE_CSOC,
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

  test('asks for cases assigned to others, open or completed', async () => {
    const listCases = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'team-1',
          orgId: '100010',
          stateId: 'SUBMITTED',
          assignedToName: 'Test Colleague A',
          submittedAt: '2026-01-01T00:00:00.000Z',
          producerType: 'DIRECT_PRODUCER',
          displayData: {}
        }
      ],
      totalCount: 60,
      page: 1,
      pageSize: 20
    })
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

    expect(listCases).toHaveBeenCalledWith(
      {
        caseType: CM_CASE_TYPE_CSOC,
        producerType: 'DIRECT_PRODUCER',
        assignedTo: ['others'],
        isTerminal: false,
        page: 1,
        pageSize: 20
      },
      'trace-3b'
    )
    expect(result.items[0]).toMatchObject({
      caseId: 'team-1',
      assignedTo: 'Test Colleague A'
    })
    expect(result.totalCount).toBe(60)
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
      expect.objectContaining({
        assignedTo: ['nobody'],
        page: 1,
        pageSize: 20
      }),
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
      if (params.assignedTo?.includes('nobody')) {
        return Promise.resolve({
          items: [{ id: 'case-u-1', displayData: {} }],
          totalCount: 25
        })
      }
      if (params.assignedTo?.includes('others')) {
        return Promise.resolve({
          items: [{ id: 'case-t-1', displayData: {} }],
          totalCount: 7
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
        assignedTo: ['nobody'],
        page: 1,
        pageSize: 20
      }),
      'trace-list-1'
    )
    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        producerType: 'COMPLIANCE_SCHEME',
        assignedTo: ['self'],
        page: 1,
        pageSize: 1
      }),
      'trace-list-1'
    )
    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        producerType: 'COMPLIANCE_SCHEME',
        assignedTo: ['others'],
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
      'assigned-to-team': 7,
      completed: 2
    })
    expect(result.currentPage).toBe(1)
    expect(result.totalPages).toBe(2)
    expect(result.items).toHaveLength(1)
  })

  test('clamps to the last valid page when requested page exceeds total pages', async () => {
    const listCases = vi.fn().mockImplementation((params) => {
      if (params.assignedTo?.includes('self')) {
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

describe('fetchCasesListData sorting', () => {
  const sessionUser = { id: 'user-1', nationId: 1 }
  const isUnassignedTab = (params) =>
    Boolean(params.assignedTo?.includes('nobody'))

  test('sends the sort as sort and dir on the active tab only', async () => {
    const listCases = vi
      .fn()
      .mockResolvedValue({ items: [{ id: 'case-1' }], totalCount: 1 })
    createCaseManagementApiService.mockReturnValue({ listCases })

    await fetchCasesListData(sessionUser, 'trace-1', {
      tab: 'unassigned',
      sort: { column: 'name', direction: 'desc' }
    })

    const calls = listCases.mock.calls.map(([params]) => params)
    expect(calls.filter(isUnassignedTab)).toEqual([
      expect.objectContaining({ sort: 'name', dir: 'desc' })
    ])
    for (const params of calls.filter((p) => !isUnassignedTab(p))) {
      expect(params).not.toHaveProperty('sort')
      expect(params).not.toHaveProperty('dir')
    }
  })

  test('keeps the sort when it falls back to the last page', async () => {
    const listCases = vi
      .fn()
      .mockImplementation((params) =>
        Promise.resolve(
          isUnassignedTab(params) && params.page === 5
            ? { items: [], totalCount: 25 }
            : { items: [{ id: 'case-1' }], totalCount: 25 }
        )
      )
    createCaseManagementApiService.mockReturnValue({ listCases })

    const result = await fetchCasesListData(sessionUser, 'trace-1', {
      tab: 'unassigned',
      page: 5,
      pageSize: 20,
      sort: { column: 'status', direction: 'asc' }
    })

    expect(result.currentPage).toBe(2)
    expect(listCases).toHaveBeenCalledWith(
      expect.objectContaining({
        assignedTo: ['nobody'],
        page: 2,
        sort: 'status',
        dir: 'asc'
      }),
      'trace-1'
    )
  })

  test('sends no sort or dir when none is chosen', async () => {
    const listCases = vi.fn().mockResolvedValue({ items: [], totalCount: 0 })
    createCaseManagementApiService.mockReturnValue({ listCases })

    await fetchCasesListData(sessionUser, 'trace-1', { tab: 'unassigned' })

    for (const [params] of listCases.mock.calls) {
      expect(params).not.toHaveProperty('sort')
      expect(params).not.toHaveProperty('dir')
    }
  })
})
