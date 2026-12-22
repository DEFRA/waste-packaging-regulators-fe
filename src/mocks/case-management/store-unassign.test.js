import {
  MAX_ACTOR_NAME_LENGTH,
  MAX_BULK_UNASSIGN_COUNT,
  MAX_CASE_ID_LENGTH
} from './store-validation.js'
import { createCaseManagementStore } from './store.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'

const ACTOR = { userId: MOCK_AUTH_USER_OIDS.en, nation: 'ENGLAND' }

function makeCase(overrides = {}) {
  return {
    id: '01JBR0TESTCASE0001',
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

describe('createCaseManagementStore unassignCases', () => {
  it('unassigns single and multiple cases across both producer types, deduplicates ids and keeps the store stateless', () => {
    const c1 = makeCase({
      id: 'my-dp-1',
      producerType: 'DIRECT_PRODUCER',
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker',
      assignedAt: '2026-11-11T09:00:00.000Z',
      assignedBy: ACTOR.userId,
      submittedAt: '2026-11-10T10:00:00.000Z'
    })
    const c2 = makeCase({
      id: 'my-cs-1',
      producerType: 'COMPLIANCE_SCHEME',
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker',
      assignedAt: '2026-11-11T10:00:00.000Z',
      assignedBy: ACTOR.userId,
      submittedAt: '2026-11-10T09:00:00.000Z'
    })
    const c3 = makeCase({
      id: 'my-dp-2',
      producerType: 'DIRECT_PRODUCER',
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker',
      assignedAt: '2026-11-11T11:00:00.000Z',
      assignedBy: ACTOR.userId,
      submittedAt: '2026-11-10T08:00:00.000Z'
    })

    const store = createCaseManagementStore([c1, c2, c3])

    const result = store.unassignCases(
      {
        caseIds: [c1.id, `  ${c1.id}  `, c2.id, c3.id],
        actorName: '  James Walker  '
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.failed).toEqual([])
    expect(result.unassigned.map((c) => c.id)).toEqual([c1.id, c2.id, c3.id])
    for (const item of result.unassigned) {
      expect(item.assignedToId).toBeNull()
      expect(item.assignedToName).toBeNull()
      expect(item.assignedAt).toBeNull()
      expect(item.assignedBy).toBeNull()
      expect(item.lastModifiedAt).toBeTruthy()
      expect(item.timeline).toBeUndefined()
      expect(item.decision).toBeUndefined()
    }

    expect(
      store.listCases({
        nation: 'ENGLAND',
        assignedTo: ['self'],
        callerUserId: ACTOR.userId
      }).totalCount
    ).toBe(3)
    expect(
      store.listCases({ nation: 'ENGLAND', assignedTo: ['nobody'] }).totalCount
    ).toBe(0)

    const detail = store.getCaseById(c1.id, 'ENGLAND')
    expect(detail.assignedToId).toBe(ACTOR.userId)
    expect(detail.timeline).toHaveLength(1)
    expect(c1.assignedToId).toBe(ACTOR.userId)
  })

  it('unassigns a colleague case and treats already-unassigned cases as idempotent no-ops', () => {
    const colleagueCase = makeCase({
      id: 'colleague-1',
      assignedToId: 'jason-1',
      assignedToName: 'Jason Smith',
      assignedAt: '2026-11-11T08:00:00.000Z',
      assignedBy: 'jason-1'
    })
    const alreadyUnassigned = makeCase({
      id: 'unassigned-1',
      assignedToId: null,
      lastModifiedAt: '2026-11-10T10:30:00.000Z'
    })

    const store = createCaseManagementStore([colleagueCase, alreadyUnassigned])

    const result = store.unassignCases(
      {
        caseIds: [colleagueCase.id, alreadyUnassigned.id],
        actorName: 'James Walker'
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.failed).toEqual([])
    expect(result.unassigned.map((c) => c.id)).toEqual([
      colleagueCase.id,
      alreadyUnassigned.id
    ])
    expect(result.unassigned[0]).toMatchObject({
      assignedToId: null,
      assignedToName: null,
      assignedAt: null,
      assignedBy: null
    })
    expect(result.unassigned[1].lastModifiedAt).toBe('2026-11-10T10:30:00.000Z')
    expect(store.getCaseById(colleagueCase.id, 'ENGLAND').assignedToId).toBe(
      'jason-1'
    )
  })

  it('reports per-case not_found and terminal_state failures without failing eligible cases', () => {
    const eligible = makeCase({
      id: 'eligible-1',
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker'
    })
    const otherNation = makeCase({
      id: 'wales-1',
      nation: 'WALES',
      assignedToId: 'welsh-user-1'
    })
    const concluded = makeCase({
      id: 'closed-1',
      stateId: 'CANCELLED',
      isTerminal: true,
      assignedToId: ACTOR.userId
    })

    const store = createCaseManagementStore([eligible, otherNation, concluded])

    const result = store.unassignCases(
      {
        caseIds: [eligible.id, otherNation.id, concluded.id, 'missing-id'],
        actorName: 'James Walker'
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.unassigned.map((c) => c.id)).toEqual([eligible.id])
    expect(result.failed).toEqual([
      {
        caseId: otherNation.id,
        reason: 'not_found',
        message: `No case exists with id '${otherNation.id}'.`
      },
      {
        caseId: concluded.id,
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be unassigned.'
      },
      {
        caseId: 'missing-id',
        reason: 'not_found',
        message: "No case exists with id 'missing-id'."
      }
    ])
  })

  it('enforces exact boundary limits for max count, caseId length and actorName length', () => {
    const maxCaseId = 'i'.repeat(MAX_CASE_ID_LENGTH)
    const records = Array.from({ length: MAX_BULK_UNASSIGN_COUNT }, (_, i) =>
      makeCase({
        id: i === 0 ? maxCaseId : `case-${i}`,
        assignedToId: ACTOR.userId,
        assignedToName: 'James Walker'
      })
    )
    const store = createCaseManagementStore(records)

    const result = store.unassignCases(
      {
        caseIds: records.map((r) => r.id),
        actorName: 'c'.repeat(MAX_ACTOR_NAME_LENGTH)
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.unassigned).toHaveLength(MAX_BULK_UNASSIGN_COUNT)
    expect(result.failed).toEqual([])
  })

  it.each([
    [
      'missing actor userId',
      { caseIds: ['c1'] },
      { userId: '  ', nation: 'ENGLAND' },
      401
    ],
    [
      'missing actor nation',
      { caseIds: ['c1'] },
      { userId: 'alice-1', nation: null },
      403
    ],
    ['missing caseIds', {}, ACTOR, 400],
    ['empty caseIds', { caseIds: [] }, ACTOR, 400],
    [
      'over max bulk count',
      {
        caseIds: Array.from(
          { length: MAX_BULK_UNASSIGN_COUNT + 1 },
          (_, i) => `c-${i}`
        )
      },
      ACTOR,
      400
    ],
    ['blank entry in caseIds', { caseIds: ['c1', '   '] }, ACTOR, 400],
    [
      'over max caseId length',
      { caseIds: ['i'.repeat(MAX_CASE_ID_LENGTH + 1)] },
      ACTOR,
      400
    ],
    ['non-string actorName', { caseIds: ['c1'], actorName: 42 }, ACTOR, 400],
    [
      'over max actorName length',
      { caseIds: ['c1'], actorName: 'x'.repeat(MAX_ACTOR_NAME_LENGTH + 1) },
      ACTOR,
      400
    ]
  ])(
    'fails fast with %s without modifying any case',
    (_label, command, actor, expectedStatus) => {
      const target = makeCase({ id: 'c1', assignedToId: ACTOR.userId })
      const store = createCaseManagementStore([target])

      const result = store.unassignCases(command, actor)

      expect(result.ok).toBe(false)
      expect(result.status).toBe(expectedStatus)
      expect(result.detail).toBeTruthy()
      expect(store.getCaseById('c1', 'ENGLAND').assignedToId).toBe(ACTOR.userId)
    }
  )
})
