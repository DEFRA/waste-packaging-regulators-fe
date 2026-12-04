import { setupServer } from 'msw/node'

import { config } from '#config/config.js'
import { caseManagementRecords } from './fixtures.js'
import { caseManagementHandlers } from './handlers.js'
import { createCaseManagementStore } from './store.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser
} from '#mocks/mock-auth-users.js'

const BASE_URL = config.get('caseManagementApi.baseUrl').replace(/\/+$/, '')

const HEADERS = {
  'content-type': 'application/json',
  'x-cdp-client-id': 'frontend',
  'x-cdp-user-id': MOCK_AUTH_USER_OIDS.en,
  'x-cdp-user-nation': 'ENGLAND'
}

describe('caseManagementHandlers', () => {
  let store
  let server

  beforeAll(() => {
    store = createCaseManagementStore(caseManagementRecords)
    server = setupServer(...caseManagementHandlers(store))
    server.listen({ onUnhandledRequest: 'error' })
  })

  beforeEach(() => {
    store = createCaseManagementStore(caseManagementRecords)
    server.use(...caseManagementHandlers(store))
  })

  afterEach(() => {
    config.set('mockErrorStatus', null)
    server.resetHandlers()
  })

  afterAll(() => {
    server.close()
  })

  it('lists cases filtered by assigneeId, unassigned and producerType for both workflows', async () => {
    const mineRes = await fetch(
      `${BASE_URL}/cases?assigneeId=${MOCK_AUTH_USER_OIDS.en}&producerType=COMPLIANCE_SCHEME`,
      { headers: HEADERS }
    )
    expect(mineRes.status).toBe(200)
    const mine = await mineRes.json()
    expect(mine.totalCount).toBe(3)
    expect(
      mine.items.every(
        (item) =>
          item.producerType === 'COMPLIANCE_SCHEME' &&
          item.assignedToId === MOCK_AUTH_USER_OIDS.en &&
          item.timeline === undefined
      )
    ).toBe(true)

    const unassignedDpRes = await fetch(
      `${BASE_URL}/cases?unassigned=true&producerType=DIRECT_PRODUCER&page=2&pageSize=20`,
      { headers: HEADERS }
    )
    expect(unassignedDpRes.status).toBe(200)
    const unassignedDp = await unassignedDpRes.json()
    expect(unassignedDp.totalCount).toBe(25)
    expect(unassignedDp.items).toHaveLength(5)
  })

  it('returns case details with timeline and 404 across nations', async () => {
    const detailRes = await fetch(`${BASE_URL}/cases/01JBR0UNASSIGNEDDP01`, {
      headers: HEADERS
    })
    expect(detailRes.status).toBe(200)
    const detail = await detailRes.json()
    expect(detail.timeline).toHaveLength(1)

    const walesRes = await fetch(`${BASE_URL}/cases/01JBR0WALESDP01`, {
      headers: HEADERS
    })
    expect(walesRes.status).toBe(404)
  })

  it('assigns cases via POST /cases/assign and reflects partial failures and updated lists', async () => {
    const assignRes = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        caseIds: [
          '01JBR0UNASSIGNEDDP01',
          '01JBR0UNASSIGNEDSCHEME01',
          '01JBR0ASSIGNEDDP01',
          '01JBR0WALESDP01',
          '01JBR0CANCELLEDDP01'
        ],
        assigneeId: MOCK_AUTH_USER_OIDS.en,
        assigneeName: mockEnglishRegulatorAuditUser.name,
        actorName: mockEnglishRegulatorAuditUser.name,
        onlyIfUnassigned: true
      })
    })

    expect(assignRes.status).toBe(200)
    const body = await assignRes.json()
    expect(body.assigned.map((c) => c.id)).toEqual([
      '01JBR0UNASSIGNEDDP01',
      '01JBR0UNASSIGNEDSCHEME01'
    ])
    expect(body.failed).toEqual([
      {
        caseId: '01JBR0ASSIGNEDDP01',
        reason: 'already_assigned',
        message: 'Case is already assigned.'
      },
      {
        caseId: '01JBR0WALESDP01',
        reason: 'not_found',
        message: "No case exists with id '01JBR0WALESDP01'."
      },
      {
        caseId: '01JBR0CANCELLEDDP01',
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be assigned.'
      }
    ])

    const updatedDetail = await fetch(
      `${BASE_URL}/cases/01JBR0UNASSIGNEDDP01`,
      { headers: HEADERS }
    )
    const updatedCase = await updatedDetail.json()
    expect(updatedCase.assignedToId).toBe(MOCK_AUTH_USER_OIDS.en)
    expect(updatedCase.timeline[0].action).toBe('assigned')
  })

  it('returns ProblemDetails errors for missing auth headers, invalid payloads and malformed JSON', async () => {
    const noClientId = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-user-id': MOCK_AUTH_USER_OIDS.en,
        'x-cdp-user-nation': 'ENGLAND'
      },
      body: JSON.stringify({
        caseIds: ['01JBR0UNASSIGNEDDP01'],
        assigneeId: MOCK_AUTH_USER_OIDS.en
      })
    })
    expect(noClientId.status).toBe(401)

    const noUserId = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-client-id': 'frontend',
        'x-cdp-user-nation': 'ENGLAND'
      },
      body: JSON.stringify({
        caseIds: ['01JBR0UNASSIGNEDDP01'],
        assigneeId: MOCK_AUTH_USER_OIDS.en
      })
    })
    expect(noUserId.status).toBe(401)

    const noNation = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-client-id': 'frontend',
        'x-cdp-user-id': MOCK_AUTH_USER_OIDS.en
      },
      body: JSON.stringify({
        caseIds: ['01JBR0UNASSIGNEDDP01'],
        assigneeId: MOCK_AUTH_USER_OIDS.en
      })
    })
    expect(noNation.status).toBe(403)

    const invalidBody = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ caseIds: [], assigneeId: MOCK_AUTH_USER_OIDS.en })
    })
    expect(invalidBody.status).toBe(400)
    expect((await invalidBody.json()).title).toBe('Invalid action')

    const malformedJson = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: '{ "caseIds": ['
    })
    expect(malformedJson.status).toBe(400)

    const arrayBody = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: '[1, 2, 3]'
    })
    expect(arrayBody.status).toBe(400)
  })

  it('honours MOCK_ERROR_STATUS via dataHandler', async () => {
    config.set('mockErrorStatus', 503)

    const response = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        caseIds: ['01JBR0UNASSIGNEDDP01'],
        assigneeId: MOCK_AUTH_USER_OIDS.en
      })
    })

    expect(response.status).toBe(503)
  })
})
