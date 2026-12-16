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
    displayData: {
      organisationName: { value: 'Test Org Ltd', type: 'string' }
    },
    ...overrides
  }
}

function makeSeedCases() {
  return [
    makeCase({
      id: 'case-my-cs-01',
      producerType: 'COMPLIANCE_SCHEME',
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: mockEnglishRegulatorAuditUser.name
    }),
    makeCase({ id: 'case-unassigned-dp-01' }),
    makeCase({
      id: 'case-assigned-dp-01',
      assignedToId: 'caseworker-1',
      assignedToName: 'Case Worker One'
    }),
    makeCase({
      id: 'case-cancelled-dp-01',
      stateId: 'CANCELLED',
      isTerminal: true,
      assignedToId: 'caseworker-1',
      assignedToName: 'Case Worker One'
    }),
    makeCase({ id: 'case-wales-dp-01', nation: 'WALES' })
  ]
}

describe('caseManagementHandlers POST /cases/{id}/actions/{actionId}', () => {
  let server

  beforeAll(() => {
    server = setupServer()
    server.listen({ onUnhandledRequest: 'error' })
  })

  beforeEach(() => {
    server.use(
      ...caseManagementHandlers(createCaseManagementStore(makeSeedCases()))
    )
  })

  afterEach(() => {
    server.resetHandlers()
  })

  afterAll(() => {
    server.close()
  })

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
