import { describe, expect, test, vi } from 'vitest'

import { config } from '#config/config.js'
import {
  CaseManagementApiService,
  createCaseManagementApiService
} from './case-management-api.service.js'

function mockOkResponse(data, status = 200) {
  return {
    ok: true,
    status,
    headers: {
      get: vi.fn().mockReturnValue('application/json; charset=utf-8')
    },
    json: vi.fn().mockResolvedValue(data)
  }
}

const eaSessionUser = {
  id: 'user-1',
  name: 'Alex Regulator',
  email: 'alex@example.com',
  nationId: 1
}

describe('CaseManagementApiService', () => {
  test('listCases calls GET /cases with query params', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      headers: { 'x-cdp-client-id': 'frontend' },
      fetchImpl
    })

    await service.listCases({
      caseType: 'CSoC',
      unassigned: true,
      page: 2,
      pageSize: 10
    })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases?caseType=CSoC&unassigned=true&page=2&pageSize=10',
      expect.objectContaining({ method: 'GET' })
    )
  })

  test('listCases supports multiple caseType values', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.listCases({ caseType: ['CSoC', 'Other'] })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases?caseType=CSoC&caseType=Other',
      expect.any(Object)
    )
  })

  test('listCases sends each producerType filter', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.listCases({
      producerType: ['DIRECT_PRODUCER', 'COMPLIANCE_SCHEME']
    })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases?producerType=DIRECT_PRODUCER&producerType=COMPLIANCE_SCHEME',
      expect.any(Object)
    )
  })

  test('listCases sends every other filter, sort and direction', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.listCases({
      stateId: ['SUBMITTED', '', null],
      isTerminal: false,
      assigneeId: 'user-2',
      orgId: '100010',
      search: 'Acme',
      sort: 'submittedAt',
      dir: 'desc'
    })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases?stateId=SUBMITTED&isTerminal=false&assigneeId=user-2&orgId=100010&search=Acme&sort=submittedAt&dir=desc',
      expect.any(Object)
    )
  })

  test('getCase calls GET /cases/{id}', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        mockOkResponse({ id: '01JBR0UNASSIGNEDDP01', caseType: 'CSoC' })
      )
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.getCase('01JBR0UNASSIGNEDDP01', 'trace-1')

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases/01JBR0UNASSIGNEDDP01',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ 'x-cdp-request-id': 'trace-1' })
      })
    )
  })

  test('listCases with no filters calls GET /cases with no query string', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.listCases()

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases',
      expect.any(Object)
    )
  })

  test('assignCases posts to POST /cases/assign with payload and tracing header', async () => {
    const responseBody = { assigned: [{ id: 'case-1' }], failed: [] }
    const fetchImpl = vi.fn().mockResolvedValue(mockOkResponse(responseBody))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      headers: { 'x-cdp-client-id': 'frontend' },
      fetchImpl
    })

    const result = await service.assignCases(
      {
        caseIds: ['case-1', 'case-2'],
        assigneeId: 'user-1',
        assigneeName: 'Alex Regulator',
        actorName: 'Alex Regulator',
        onlyIfUnassigned: true
      },
      'trace-assign-1'
    )

    expect(result).toEqual(responseBody)
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases/assign',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-cdp-client-id': 'frontend',
          'x-cdp-request-id': 'trace-assign-1'
        }),
        body: JSON.stringify({
          caseIds: ['case-1', 'case-2'],
          assigneeId: 'user-1',
          assigneeName: 'Alex Regulator',
          actorName: 'Alex Regulator',
          onlyIfUnassigned: true
        })
      })
    )
  })

  test('assignCases omits optional fields when undefined', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ assigned: [], failed: [] }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.assignCases({
      caseIds: ['case-1'],
      assigneeId: 'user-1'
    })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases/assign',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          caseIds: ['case-1'],
          assigneeId: 'user-1'
        })
      })
    )
  })

  test('unassignCases posts to POST /cases/unassign with payload and tracing header', async () => {
    const responseBody = { unassigned: [{ id: 'case-1' }], failed: [] }
    const fetchImpl = vi.fn().mockResolvedValue(mockOkResponse(responseBody))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      headers: { 'x-cdp-client-id': 'frontend' },
      fetchImpl
    })

    const result = await service.unassignCases(
      {
        caseIds: ['case-1', 'case-2'],
        actorName: 'Alex Regulator'
      },
      'trace-unassign-1'
    )

    expect(result).toEqual(responseBody)
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases/unassign',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'x-cdp-client-id': 'frontend',
          'x-cdp-request-id': 'trace-unassign-1'
        }),
        body: JSON.stringify({
          caseIds: ['case-1', 'case-2'],
          actorName: 'Alex Regulator'
        })
      })
    )
  })

  test('unassignCases omits optional actorName when undefined', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ unassigned: [], failed: [] }))
    const service = new CaseManagementApiService({
      baseUrl: 'http://localhost:8085',
      authMode: 'none',
      fetchImpl
    })

    await service.unassignCases({
      caseIds: ['case-1']
    })

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases/unassign',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          caseIds: ['case-1']
        })
      })
    )
  })
})

describe('createCaseManagementApiService', () => {
  test('throws when session user has no mapped nation', () => {
    expect(() =>
      createCaseManagementApiService({ sessionUser: { nationId: 99 } })
    ).toThrow(/mapped regulator nation/)
  })

  test('sends trust headers on requests', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
    const service = createCaseManagementApiService({
      sessionUser: eaSessionUser,
      fetchImpl
    })

    await service.listCases({ caseType: 'CSoC' }, 'trace-cm-1')

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:8085/cases?caseType=CSoC',
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-cdp-client-id': 'frontend',
          'x-cdp-user-id': 'user-1',
          'x-cdp-user-nation': 'ENGLAND',
          'x-cdp-request-id': 'trace-cm-1'
        })
      })
    )
  })

  test('createCaseManagementApiService creates service instance', () => {
    const service = createCaseManagementApiService({
      sessionUser: eaSessionUser,
      baseUrl: config.get('caseManagementApi.baseUrl'),
      fetchImpl: vi.fn()
    })

    expect(service).toBeInstanceOf(CaseManagementApiService)
  })

  test('sends the CDP API key when one is configured', async () => {
    config.set('caseManagementApi.xApiKey', 'dev-api-key')
    try {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(mockOkResponse({ items: [], totalCount: 0 }))
      const service = createCaseManagementApiService({
        sessionUser: eaSessionUser,
        fetchImpl
      })

      await service.listCases()

      expect(fetchImpl).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({ 'x-api-key': 'dev-api-key' })
        })
      )
    } finally {
      config.set('caseManagementApi.xApiKey', null)
    }
  })
})
