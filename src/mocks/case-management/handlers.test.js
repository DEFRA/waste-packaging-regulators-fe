import { setupServer } from 'msw/node'

import { config } from '#config/config.js'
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

function makeCase(overrides = {}) {
  return {
    id: 'case-default-01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-11-10T10:30:00.000Z',
    nation: 'ENGLAND',
    orgId: 'org-test-1',
    sourceSystemId: 'decl-test-1',
    producerType: 'DIRECT_PRODUCER',
    assignedToId: null,
    timeline: [
      {
        id: 'tl-1',
        action: 'case-created',
        actionDisplayName: 'Case created',
        details: { caseType: 'CSoC', stateId: 'SUBMITTED' },
        performedAt: '2026-11-10T10:30:00.000Z',
        performedById: 'service:case-intake-processor',
        performedByName: 'case-intake-processor',
        stateId: 'SUBMITTED'
      }
    ],
    displayData: {
      organisationName: { value: 'Test Org Ltd', type: 'string' },
      organisationId: { value: '100001', type: 'string' }
    },
    ...overrides
  }
}

function makeSeedCases() {
  const unassignedDp = Array.from({ length: 25 }, (_, index) =>
    makeCase({
      id: `case-unassigned-dp-${String(index + 1).padStart(2, '0')}`,
      submittedAt: new Date(
        Date.parse('2026-11-10T10:30:00.000Z') - index * 60_000
      ).toISOString()
    })
  )

  const mySchemes = Array.from({ length: 3 }, (_, index) =>
    makeCase({
      id: `case-my-cs-${String(index + 1).padStart(2, '0')}`,
      producerType: 'COMPLIANCE_SCHEME',
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: mockEnglishRegulatorAuditUser.name
    })
  )

  return [
    ...unassignedDp,
    makeCase({
      id: 'case-unassigned-cs-01',
      producerType: 'COMPLIANCE_SCHEME'
    }),
    ...mySchemes,
    makeCase({
      id: 'case-assigned-dp-01',
      assignedToId: 'caseworker-1',
      assignedToName: 'Case Worker One'
    }),
    makeCase({
      id: 'case-wales-dp-01',
      nation: 'WALES'
    }),
    makeCase({
      id: 'case-cancelled-dp-01',
      stateId: 'CANCELLED',
      isTerminal: true,
      assignedToId: 'caseworker-1',
      assignedToName: 'Case Worker One'
    })
  ]
}

describe('caseManagementHandlers', () => {
  let store
  let server

  beforeAll(() => {
    store = createCaseManagementStore(makeSeedCases())
    server = setupServer(...caseManagementHandlers(store))
    server.listen({ onUnhandledRequest: 'error' })
  })

  beforeEach(() => {
    store = createCaseManagementStore(makeSeedCases())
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

    const overMaxPageRes = await fetch(`${BASE_URL}/cases?page=1001`, {
      headers: HEADERS
    })
    expect(overMaxPageRes.status).toBe(400)
    expect(await overMaxPageRes.json()).toMatchObject({
      title: 'Page out of range',
      detail: "'page' must be <= 1000."
    })
  })

  it('returns case details with timeline and 404 across nations', async () => {
    const detailRes = await fetch(`${BASE_URL}/cases/case-unassigned-dp-01`, {
      headers: HEADERS
    })
    expect(detailRes.status).toBe(200)
    const detail = await detailRes.json()
    expect(detail.timeline).toHaveLength(1)

    const walesRes = await fetch(`${BASE_URL}/cases/case-wales-dp-01`, {
      headers: HEADERS
    })
    expect(walesRes.status).toBe(404)

    const listNoNationRes = await fetch(`${BASE_URL}/cases`, {
      headers: { 'x-cdp-client-id': 'frontend' }
    })
    expect(listNoNationRes.status).toBe(403)

    const detailNoNationRes = await fetch(
      `${BASE_URL}/cases/case-unassigned-dp-01`,
      { headers: { 'x-cdp-client-id': 'frontend' } }
    )
    expect(detailNoNationRes.status).toBe(403)
  })

  it('assigns cases via POST /cases/assign, reports partial failures and keeps the store stateless', async () => {
    const assignRes = await fetch(`${BASE_URL}/cases/assign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        caseIds: [
          'case-unassigned-dp-01',
          'case-unassigned-cs-01',
          'case-assigned-dp-01',
          'case-wales-dp-01',
          'case-cancelled-dp-01'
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
      'case-unassigned-dp-01',
      'case-unassigned-cs-01'
    ])
    expect(body.assigned[0]).toMatchObject({
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: mockEnglishRegulatorAuditUser.name,
      assignedBy: MOCK_AUTH_USER_OIDS.en
    })
    expect(body.assigned[0].assignedAt).toBeTruthy()
    expect(body.failed).toEqual([
      {
        caseId: 'case-assigned-dp-01',
        reason: 'already_assigned',
        message: 'Case is already assigned.'
      },
      {
        caseId: 'case-wales-dp-01',
        reason: 'not_found',
        message: "No case exists with id 'case-wales-dp-01'."
      },
      {
        caseId: 'case-cancelled-dp-01',
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be assigned.'
      }
    ])

    const updatedDetail = await fetch(
      `${BASE_URL}/cases/case-unassigned-dp-01`,
      {
        headers: HEADERS
      }
    )
    const updatedCase = await updatedDetail.json()
    expect(updatedCase.assignedToId).toBeNull()
  })

  describe('POST /cases/{id}/actions/{actionId}', () => {
    const ACTOR_BODY = {
      actorName: mockEnglishRegulatorAuditUser.name,
      actorEmail: 'caseworker@regulator.example'
    }

    function applyAction(caseId, actionId, body = ACTOR_BODY) {
      return fetch(`${BASE_URL}/cases/${caseId}/actions/${actionId}`, {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify(body)
      })
    }

    it('accepts a case for its assignee and keeps the store stateless', async () => {
      const response = await applyAction('case-my-cs-01', 'accept')

      expect(response.status).toBe(200)
      const accepted = await response.json()
      expect(accepted).toMatchObject({
        id: 'case-my-cs-01',
        stateId: 'ACCEPTED',
        isTerminal: true,
        assignedToId: null,
        assignedToName: null,
        closedById: MOCK_AUTH_USER_OIDS.en,
        closedByName: mockEnglishRegulatorAuditUser.name
      })
      expect(Date.parse(accepted.closedAt)).not.toBeNaN()
      const after = await fetch(`${BASE_URL}/cases/case-my-cs-01`, {
        headers: HEADERS
      })
      expect((await after.json()).stateId).toBe('SUBMITTED')
    })

    it('cancels a case for its assignee with a reason', async () => {
      const response = await applyAction('case-my-cs-01', 'cancel', {
        ...ACTOR_BODY,
        decision: { reason: 'incorrect-signer' }
      })

      expect(response.status).toBe(200)
      expect(await response.json()).toMatchObject({
        stateId: 'CANCELLED',
        isTerminal: true,
        decision: { reason: 'incorrect-signer' }
      })
    })

    it.each([
      ['an unassigned case', 'case-unassigned-dp-01'],
      ["a colleague's case", 'case-assigned-dp-01']
    ])('refuses %s with 409 Not assigned to caller', async (_label, caseId) => {
      const response = await applyAction(caseId, 'accept')

      expect(response.status).toBe(409)
      expect(await response.json()).toMatchObject({
        title: 'Not assigned to caller'
      })
    })

    it('refuses a concluded case with 409 Action not allowed', async () => {
      const response = await applyAction('case-cancelled-dp-01', 'accept')

      expect(response.status).toBe(409)
      expect((await response.json()).title).toBe('Action not allowed')
    })

    it('refuses a cancel without a reason with 400', async () => {
      const response = await applyAction('case-my-cs-01', 'cancel')

      expect(response.status).toBe(400)
      expect((await response.json()).title).toBe('Invalid action')
    })

    it('refuses an action the case type does not declare with 400', async () => {
      const response = await applyAction('case-my-cs-01', 'approve')

      expect(response.status).toBe(400)
    })

    it('returns 404 for a case in another nation', async () => {
      const response = await applyAction('case-wales-dp-01', 'accept')

      expect(response.status).toBe(404)
    })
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
        caseIds: ['case-unassigned-dp-01'],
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
        caseIds: ['case-unassigned-dp-01'],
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
        caseIds: ['case-unassigned-dp-01'],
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
        caseIds: ['case-unassigned-dp-01'],
        assigneeId: MOCK_AUTH_USER_OIDS.en
      })
    })

    expect(response.status).toBe(503)
  })

  it('unassigns cases via POST /cases/unassign, reports partial failures and keeps the store stateless', async () => {
    const unassignRes = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        caseIds: [
          'case-my-cs-01',
          'case-assigned-dp-01',
          'case-unassigned-dp-01',
          'case-wales-dp-01',
          'case-cancelled-dp-01',
          'missing-case-id'
        ],
        actorName: mockEnglishRegulatorAuditUser.name
      })
    })

    expect(unassignRes.status).toBe(200)
    const body = await unassignRes.json()
    expect(body.unassigned.map((c) => c.id)).toEqual([
      'case-my-cs-01',
      'case-assigned-dp-01',
      'case-unassigned-dp-01'
    ])
    expect(body.unassigned[0]).toMatchObject({
      assignedToId: null,
      assignedToName: null,
      assignedAt: null,
      assignedBy: null
    })
    expect(body.failed).toEqual([
      {
        caseId: 'case-wales-dp-01',
        reason: 'not_found',
        message: "No case exists with id 'case-wales-dp-01'."
      },
      {
        caseId: 'case-cancelled-dp-01',
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be unassigned.'
      },
      {
        caseId: 'missing-case-id',
        reason: 'not_found',
        message: "No case exists with id 'missing-case-id'."
      }
    ])

    const persistedDetail = await fetch(`${BASE_URL}/cases/case-my-cs-01`, {
      headers: HEADERS
    })
    const persistedCase = await persistedDetail.json()
    expect(persistedCase.assignedToId).toBe(MOCK_AUTH_USER_OIDS.en)
  })

  it('returns ProblemDetails errors for POST /cases/unassign auth, validation and JSON errors', async () => {
    const noClientId = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-user-id': MOCK_AUTH_USER_OIDS.en,
        'x-cdp-user-nation': 'ENGLAND'
      },
      body: JSON.stringify({ caseIds: ['case-my-cs-01'] })
    })
    expect(noClientId.status).toBe(401)

    const noUserId = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-client-id': 'frontend',
        'x-cdp-user-nation': 'ENGLAND'
      },
      body: JSON.stringify({ caseIds: ['case-my-cs-01'] })
    })
    expect(noUserId.status).toBe(401)

    const noNation = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cdp-client-id': 'frontend',
        'x-cdp-user-id': MOCK_AUTH_USER_OIDS.en
      },
      body: JSON.stringify({ caseIds: ['case-my-cs-01'] })
    })
    expect(noNation.status).toBe(403)

    const invalidBody = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ caseIds: [] })
    })
    expect(invalidBody.status).toBe(400)
    expect((await invalidBody.json()).title).toBe('Invalid action')

    const malformedJson = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: HEADERS,
      body: '{ "caseIds": ['
    })
    expect(malformedJson.status).toBe(400)

    const arrayBody = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: HEADERS,
      body: '[1, 2, 3]'
    })
    expect(arrayBody.status).toBe(400)
  })

  it('honours MOCK_ERROR_STATUS on POST /cases/unassign via dataHandler', async () => {
    config.set('mockErrorStatus', 503)

    const response = await fetch(`${BASE_URL}/cases/unassign`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        caseIds: ['case-my-cs-01']
      })
    })

    expect(response.status).toBe(503)
  })
})
