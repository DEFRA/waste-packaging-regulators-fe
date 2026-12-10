import { caseManagementRecords } from './fixtures.js'
import { orgs } from '#mocks/identities.js'
import {
  MAX_ACTOR_NAME_LENGTH,
  MAX_ASSIGNEE_ID_LENGTH,
  MAX_BULK_ASSIGN_COUNT,
  MAX_BULK_UNASSIGN_COUNT,
  MAX_CASE_ID_LENGTH,
  createCaseManagementStore
} from './store.js'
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

describe('caseManagementRecords default fixtures', () => {
  it('provides unique case ids across direct producers, compliance schemes and all four nations', () => {
    expect(caseManagementRecords.length).toBeGreaterThan(0)
    const ids = caseManagementRecords.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    const knownOrgIds = new Set(Object.values(orgs).map((o) => o.id))
    expect(
      caseManagementRecords.filter((r) => !knownOrgIds.has(r.orgId))
    ).toEqual([])
    const nations = new Set(caseManagementRecords.map((r) => r.nation))
    expect(nations).toEqual(
      new Set(['ENGLAND', 'WALES', 'SCOTLAND', 'N_IRELAND'])
    )
    const producerTypes = new Set(
      caseManagementRecords.map((r) => r.producerType)
    )
    expect(producerTypes).toEqual(
      new Set(['DIRECT_PRODUCER', 'COMPLIANCE_SCHEME'])
    )
    for (const producerType of ['DIRECT_PRODUCER', 'COMPLIANCE_SCHEME']) {
      expect(
        caseManagementRecords.some(
          (r) =>
            r.producerType === producerType &&
            !r.isTerminal &&
            r.assignedToId == null
        )
      ).toBe(true)
      expect(
        caseManagementRecords.some(
          (r) =>
            r.producerType === producerType &&
            !r.isTerminal &&
            r.assignedToId === MOCK_AUTH_USER_OIDS.en
        )
      ).toBe(true)
    }
  })
})

describe('createCaseManagementStore listCases', () => {
  it('filters by assigneeId, unassignedOnly, combined OR mode, stateIds, orgId, search and clamps pagination', () => {
    const store = createCaseManagementStore([
      makeCase({
        id: '01A-UNASSIGNED',
        submittedAt: '2026-11-09T10:00:00.000Z',
        orgId: 'org-a',
        stateId: 'SUBMITTED',
        assignedToId: null,
        decision: { reason: 'none' }
      }),
      makeCase({
        id: '01B-MINE',
        submittedAt: '2026-11-11T10:00:00.000Z',
        orgId: 'org-b',
        stateId: 'SUBMITTED',
        assignedToId: 'alice-1'
      }),
      makeCase({
        id: '01C-OTHER',
        submittedAt: '2026-11-10T10:00:00.000Z',
        orgId: 'org-a',
        stateId: 'ACCEPTED',
        isTerminal: true,
        assignedToId: 'bob-2'
      })
    ])

    const mine = store.listCases({ nation: 'ENGLAND', assigneeId: 'alice-1' })
    expect(mine.items.map((c) => c.id)).toEqual(['01B-MINE'])
    expect(mine.items[0].timeline).toBeUndefined()
    expect(mine.items[0].decision).toBeUndefined()

    const mineOrUnassigned = store.listCases({
      nation: 'ENGLAND',
      assigneeId: 'alice-1',
      unassignedOnly: true
    })
    expect(mineOrUnassigned.items.map((c) => c.id)).toEqual([
      '01B-MINE',
      '01A-UNASSIGNED'
    ])

    const byOrgAndState = store.listCases({
      nation: 'ENGLAND',
      orgId: 'org-a',
      stateIds: ['accepted']
    })
    expect(byOrgAndState.items.map((c) => c.id)).toEqual(['01C-OTHER'])

    const bySearch = store.listCases({ nation: 'ENGLAND', search: '01a-' })
    expect(bySearch.items.map((c) => c.id)).toEqual(['01A-UNASSIGNED'])

    const clamped = store.listCases({
      nation: 'ENGLAND',
      page: 0,
      pageSize: 500
    })
    expect(clamped.page).toBe(1)
    expect(clamped.pageSize).toBe(100)
  })
})

describe('createCaseManagementStore assignCases', () => {
  it('assigns single and multiple cases across both producer types, deduplicates ids and updates lists and timelines', () => {
    const c1 = makeCase({
      id: 'dp-1',
      producerType: 'DIRECT_PRODUCER',
      submittedAt: '2026-11-10T10:00:00.000Z'
    })
    const c2 = makeCase({
      id: 'cs-1',
      producerType: 'COMPLIANCE_SCHEME',
      submittedAt: '2026-11-10T09:00:00.000Z'
    })
    const c3 = makeCase({
      id: 'dp-2',
      producerType: 'DIRECT_PRODUCER',
      submittedAt: '2026-11-10T08:00:00.000Z'
    })

    const store = createCaseManagementStore([c1, c2, c3])

    const result = store.assignCases(
      {
        caseIds: [c1.id, `  ${c1.id}  `, c2.id, c3.id],
        assigneeId: ACTOR.userId,
        assigneeName: '  James Walker  ',
        actorName: '  James Walker  ',
        onlyIfUnassigned: true
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.failed).toEqual([])
    expect(result.assigned.map((c) => c.id)).toEqual([c1.id, c2.id, c3.id])
    for (const item of result.assigned) {
      expect(item.assignedToId).toBe(ACTOR.userId)
      expect(item.assignedToName).toBe('James Walker')
      expect(item.assignedBy).toBe(ACTOR.userId)
      expect(item.assignedAt).toBeTruthy()
      expect(item.timeline).toBeUndefined()
    }

    expect(
      store.listCases({ nation: 'ENGLAND', unassignedOnly: true }).totalCount
    ).toBe(3)
    expect(
      store.listCases({ nation: 'ENGLAND', assigneeId: ACTOR.userId })
        .totalCount
    ).toBe(0)

    const detail = store.getCaseById(c1.id, 'ENGLAND')
    expect(detail.assignedToId).toBeNull()
    expect(detail.timeline).toHaveLength(1)
    expect(c1.assignedToId).toBeNull()
  })

  it('reports per-case already_assigned, not_found and terminal_state failures without rolling back eligible cases', () => {
    const eligible = makeCase({ id: 'eligible-1' })
    const alreadyTaken = makeCase({
      id: 'taken-1',
      assignedToId: 'jason-1',
      assignedToName: 'Jason Smith',
      assignedBy: 'jason-1'
    })
    const otherNation = makeCase({ id: 'wales-1', nation: 'WALES' })
    const concluded = makeCase({
      id: 'closed-1',
      stateId: 'CANCELLED',
      isTerminal: true
    })

    const store = createCaseManagementStore([
      eligible,
      alreadyTaken,
      otherNation,
      concluded
    ])

    const result = store.assignCases(
      {
        caseIds: [
          eligible.id,
          alreadyTaken.id,
          otherNation.id,
          concluded.id,
          'missing-id'
        ],
        assigneeId: ACTOR.userId,
        assigneeName: 'James Walker',
        actorName: 'James Walker',
        onlyIfUnassigned: true
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.assigned.map((c) => c.id)).toEqual([eligible.id])
    expect(result.failed).toEqual([
      {
        caseId: alreadyTaken.id,
        reason: 'already_assigned',
        message: 'Case is already assigned.'
      },
      {
        caseId: otherNation.id,
        reason: 'not_found',
        message: `No case exists with id '${otherNation.id}'.`
      },
      {
        caseId: concluded.id,
        reason: 'terminal_state',
        message: 'This case has concluded and can no longer be assigned.'
      },
      {
        caseId: 'missing-id',
        reason: 'not_found',
        message: "No case exists with id 'missing-id'."
      }
    ])
    expect(store.getCaseById(alreadyTaken.id, 'ENGLAND').assignedToId).toBe(
      'jason-1'
    )
  })

  it('supports reassignment and idempotent replay when onlyIfUnassigned is false', () => {
    const reassigned = makeCase({
      id: 'taken-by-bob',
      assignedToId: 'bob-2',
      assignedToName: 'Bob Other',
      assignedAt: '2026-11-11T08:00:00.000Z',
      assignedBy: 'bob-2'
    })
    const sameUser = makeCase({
      id: 'already-mine',
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker',
      assignedAt: '2026-11-11T08:00:00.000Z',
      assignedBy: ACTOR.userId
    })

    const store = createCaseManagementStore([reassigned, sameUser])

    const result = store.assignCases(
      {
        caseIds: [reassigned.id, sameUser.id],
        assigneeId: ACTOR.userId,
        assigneeName: 'James Walker'
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.failed).toEqual([])
    expect(result.assigned.map((c) => c.id)).toEqual([
      reassigned.id,
      sameUser.id
    ])

    expect(result.assigned[0]).toMatchObject({
      assignedToId: ACTOR.userId,
      assignedToName: 'James Walker',
      assignedBy: ACTOR.userId
    })
    expect(result.assigned[0].assignedAt).toBeTruthy()
    expect(result.assigned[1].assignedAt).toBe('2026-11-11T08:00:00.000Z')

    const unchanged = store.getCaseById(reassigned.id, 'ENGLAND')
    expect(unchanged.assignedToId).toBe('bob-2')
    expect(unchanged.timeline).toHaveLength(1)
  })

  it('enforces exact boundary limits for max count, caseId length, assigneeId length and actor/assignee name length', () => {
    const maxCaseId = 'i'.repeat(MAX_CASE_ID_LENGTH)
    const records = Array.from({ length: MAX_BULK_ASSIGN_COUNT }, (_, i) =>
      makeCase({ id: i === 0 ? maxCaseId : `case-${i}` })
    )
    const store = createCaseManagementStore(records)

    const result = store.assignCases(
      {
        caseIds: records.map((r) => r.id),
        assigneeId: 'a'.repeat(MAX_ASSIGNEE_ID_LENGTH),
        assigneeName: 'b'.repeat(MAX_ACTOR_NAME_LENGTH),
        actorName: 'c'.repeat(MAX_ACTOR_NAME_LENGTH),
        onlyIfUnassigned: true
      },
      ACTOR
    )

    expect(result.ok).toBe(true)
    expect(result.assigned).toHaveLength(MAX_BULK_ASSIGN_COUNT)
    expect(result.failed).toEqual([])
  })

  it.each([
    [
      'missing actor userId',
      { caseIds: ['c1'], assigneeId: 'alice-1' },
      { userId: '  ', nation: 'ENGLAND' },
      401
    ],
    [
      'missing actor nation',
      { caseIds: ['c1'], assigneeId: 'alice-1' },
      { userId: 'alice-1', nation: null },
      403
    ],
    ['missing caseIds', { assigneeId: 'alice-1' }, ACTOR, 400],
    ['empty caseIds', { caseIds: [], assigneeId: 'alice-1' }, ACTOR, 400],
    [
      'over max bulk count',
      {
        caseIds: Array.from(
          { length: MAX_BULK_ASSIGN_COUNT + 1 },
          (_, i) => `c-${i}`
        ),
        assigneeId: 'alice-1'
      },
      ACTOR,
      400
    ],
    [
      'blank entry in caseIds',
      { caseIds: ['c1', '   '], assigneeId: 'alice-1' },
      ACTOR,
      400
    ],
    [
      'over max caseId length',
      {
        caseIds: ['i'.repeat(MAX_CASE_ID_LENGTH + 1)],
        assigneeId: 'alice-1'
      },
      ACTOR,
      400
    ],
    ['blank assigneeId', { caseIds: ['c1'], assigneeId: '   ' }, ACTOR, 400],
    [
      'over max assigneeId length',
      {
        caseIds: ['c1'],
        assigneeId: 'a'.repeat(MAX_ASSIGNEE_ID_LENGTH + 1)
      },
      ACTOR,
      400
    ],
    [
      'non-string assigneeName',
      { caseIds: ['c1'], assigneeId: 'alice-1', assigneeName: 42 },
      ACTOR,
      400
    ],
    [
      'over max assigneeName length',
      {
        caseIds: ['c1'],
        assigneeId: 'alice-1',
        assigneeName: 'x'.repeat(MAX_ACTOR_NAME_LENGTH + 1)
      },
      ACTOR,
      400
    ],
    [
      'over max actorName length',
      {
        caseIds: ['c1'],
        assigneeId: 'alice-1',
        actorName: 'x'.repeat(MAX_ACTOR_NAME_LENGTH + 1)
      },
      ACTOR,
      400
    ]
  ])(
    'fails fast with %s without modifying any case',
    (_label, command, actor, expectedStatus) => {
      const target = makeCase({ id: 'c1' })
      const store = createCaseManagementStore([target])

      const result = store.assignCases(command, actor)

      expect(result.ok).toBe(false)
      expect(result.status).toBe(expectedStatus)
      expect(result.detail).toBeTruthy()
      expect(store.getCaseById('c1', 'ENGLAND').assignedToId).toBeNull()
    }
  )
})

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
      store.listCases({ nation: 'ENGLAND', assigneeId: ACTOR.userId })
        .totalCount
    ).toBe(3)
    expect(
      store.listCases({ nation: 'ENGLAND', unassignedOnly: true }).totalCount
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
