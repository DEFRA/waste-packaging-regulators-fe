import { caseManagementRecords } from './fixtures.js'
import { orgs } from '#mocks/identities.js'
import {
  MAX_ACTOR_NAME_LENGTH,
  MAX_ASSIGNEE_ID_LENGTH,
  MAX_BULK_ASSIGN_COUNT,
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
      for (const stateId of ['ACCEPTED', 'CANCELLED']) {
        expect(
          caseManagementRecords.some(
            (r) =>
              r.nation === 'ENGLAND' &&
              r.producerType === producerType &&
              r.isTerminal &&
              r.stateId === stateId
          )
        ).toBe(true)
      }
    }
    for (const nation of ['ENGLAND', 'WALES', 'SCOTLAND', 'N_IRELAND']) {
      for (const stateId of ['ACCEPTED', 'CANCELLED']) {
        expect(
          caseManagementRecords.some(
            (r) => r.nation === nation && r.isTerminal && r.stateId === stateId
          )
        ).toBe(true)
      }
    }
    const terminalRecords = caseManagementRecords.filter((r) => r.isTerminal)
    expect(
      terminalRecords.every((r) => Boolean(r.closedByName ?? r.assignedToName))
    ).toBe(true)
    expect(
      terminalRecords
        .filter((r) => r.stateId === 'CANCELLED')
        .every((r) => Boolean(r.decision?.reason))
    ).toBe(true)
    expect(
      caseManagementRecords.some(
        (r) =>
          r.nation === 'ENGLAND' &&
          r.isTerminal &&
          r.stateId === 'CANCELLED_AFTER_REOPEN'
      )
    ).toBe(true)
    expect(
      caseManagementRecords.some(
        (r) =>
          r.nation === 'ENGLAND' &&
          r.isTerminal &&
          r.stateId === 'CLOSED_NO_CHANGE'
      )
    ).toBe(true)
  })
})

describe('createCaseManagementStore listCases', () => {
  it('filters by assignedTo relative to the caller, stateIds, orgId, search and clamps pagination', () => {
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

    const mine = store.listCases({
      nation: 'ENGLAND',
      assignedTo: ['self'],
      callerUserId: 'alice-1'
    })
    expect(mine.items.map((c) => c.id)).toEqual(['01B-MINE'])
    expect(mine.items[0].timeline).toBeUndefined()
    expect(mine.items[0].decision).toBeUndefined()

    const others = store.listCases({
      nation: 'ENGLAND',
      assignedTo: ['others'],
      callerUserId: 'alice-1'
    })
    expect(others.items.map((c) => c.id)).toEqual(['01C-OTHER'])

    const nobody = store.listCases({
      nation: 'ENGLAND',
      assignedTo: ['nobody'],
      callerUserId: 'alice-1'
    })
    expect(nobody.items.map((c) => c.id)).toEqual(['01A-UNASSIGNED'])

    const mineOrUnassigned = store.listCases({
      nation: 'ENGLAND',
      assignedTo: ['self', 'nobody'],
      callerUserId: 'alice-1'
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

describe('createCaseManagementStore searchCases', () => {
  it('matches organisation name, reference or org id case-insensitively and filters producer type', () => {
    const store = createCaseManagementStore([
      makeCase({
        id: 'search-dp',
        orgId: 'org-dp',
        producerType: 'DIRECT_PRODUCER',
        submittedAt: '2026-06-01T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Halton Foods Ltd', type: 'string' },
          organisationReference: { value: '100245', type: 'string' },
          obligationYear: { value: '2026', type: 'number' }
        }
      }),
      makeCase({
        id: 'search-cs',
        orgId: 'org-cs',
        producerType: 'COMPLIANCE_SCHEME',
        submittedAt: '2026-06-02T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Halton Scheme Ltd', type: 'string' },
          organisationReference: { value: '200245', type: 'string' },
          obligationYear: { value: '2026', type: 'number' }
        }
      }),
      makeCase({
        id: 'search-old-year',
        orgId: 'org-old',
        producerType: 'DIRECT_PRODUCER',
        submittedAt: '2026-06-01T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Halton Old Year Ltd', type: 'string' },
          obligationYear: { value: '2025', type: 'number' }
        }
      })
    ])

    const byName = store.searchCases({
      nation: 'ENGLAND',
      caseTypes: ['CSoC'],
      producerTypes: ['DIRECT_PRODUCER'],
      search: 'halton',
      relevantYear: 2026
    })
    expect(byName.items.map((c) => c.id)).toEqual(['search-dp'])

    const byRef = store.searchCases({
      nation: 'ENGLAND',
      caseTypes: ['CSoC'],
      producerTypes: ['DIRECT_PRODUCER'],
      search: '100245',
      relevantYear: 2026
    })
    expect(byRef.items.map((c) => c.id)).toEqual(['search-dp'])
  })

  it('orders matches by display dateSubmitted descending, falling back to submittedAt', () => {
    const store = createCaseManagementStore([
      makeCase({
        id: 'older-display',
        producerType: 'DIRECT_PRODUCER',
        submittedAt: '2026-12-21T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Sort Test Older', type: 'string' },
          obligationYear: { value: '2026', type: 'number' },
          dateSubmitted: { value: '2026-12-10T10:00:00.000Z', type: 'date' }
        }
      }),
      makeCase({
        id: 'newer-display',
        producerType: 'DIRECT_PRODUCER',
        submittedAt: '2026-12-01T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Sort Test Newer', type: 'string' },
          obligationYear: { value: '2026', type: 'number' },
          dateSubmitted: { value: '2026-12-20T10:00:00.000Z', type: 'date' }
        }
      }),
      makeCase({
        id: 'fallback-submitted',
        producerType: 'DIRECT_PRODUCER',
        submittedAt: '2026-12-22T10:00:00.000Z',
        displayData: {
          organisationName: { value: 'Sort Test Fallback', type: 'string' },
          obligationYear: { value: '2026', type: 'number' }
        }
      })
    ])

    const result = store.searchCases({
      nation: 'ENGLAND',
      caseTypes: ['CSoC'],
      producerTypes: ['DIRECT_PRODUCER'],
      search: 'Sort Test',
      relevantYear: 2026,
      sort: 'dateSubmitted',
      dir: 'desc'
    })

    expect(result.items.map((c) => c.id)).toEqual([
      'fallback-submitted',
      'newer-display',
      'older-display'
    ])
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
      store.listCases({ nation: 'ENGLAND', assignedTo: ['nobody'] }).totalCount
    ).toBe(3)
    expect(
      store.listCases({
        nation: 'ENGLAND',
        assignedTo: ['self'],
        callerUserId: ACTOR.userId
      }).totalCount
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

describe('createCaseManagementStore listCases sorting', () => {
  const store = createCaseManagementStore([
    makeCase({
      id: 'case-b',
      assignedToName: 'Sam Jones',
      stateId: 'ACCEPTED',
      submittedAt: '2026-11-12T10:00:00.000Z',
      displayData: { organisationName: { value: 'Bravo Ltd', type: 'string' } }
    }),
    makeCase({
      id: 'case-a',
      assignedToName: 'Max Lee',
      stateId: 'CANCELLED',
      submittedAt: '2026-11-10T10:00:00.000Z',
      displayData: { organisationName: { value: 'alpha Ltd', type: 'string' } }
    }),
    makeCase({
      id: 'case-c',
      assignedToName: 'alex Kerr',
      stateId: 'SUBMITTED',
      submittedAt: '2026-11-11T10:00:00.000Z',
      displayData: {
        organisationName: { value: 'Charlie Ltd', type: 'string' }
      }
    })
  ])

  const idsFor = (filters) =>
    store.listCases({ nation: 'ENGLAND', ...filters }).items.map((c) => c.id)

  it.each([
    [{}, ['case-b', 'case-c', 'case-a']],
    [{ sort: 'name', dir: 'asc' }, ['case-a', 'case-b', 'case-c']],
    [{ sort: 'name', dir: 'desc' }, ['case-c', 'case-b', 'case-a']],
    [{ sort: 'date', dir: 'asc' }, ['case-a', 'case-c', 'case-b']],
    [{ sort: 'date', dir: 'desc' }, ['case-b', 'case-c', 'case-a']],
    [{ sort: 'status', dir: 'asc' }, ['case-b', 'case-a', 'case-c']],
    [{ sort: 'status', dir: 'desc' }, ['case-c', 'case-a', 'case-b']],
    [{ sort: 'assignee', dir: 'asc' }, ['case-c', 'case-a', 'case-b']],
    [{ sort: 'assignee', dir: 'desc' }, ['case-b', 'case-a', 'case-c']],
    [{ sort: 'name' }, ['case-a', 'case-b', 'case-c']],
    [{ sort: 'unknown', dir: 'asc' }, ['case-b', 'case-c', 'case-a']]
  ])('orders the list for %o', (filters, expected) => {
    expect(idsFor(filters)).toEqual(expected)
  })

  const idsFrom = (records, filters) =>
    createCaseManagementStore(records.map(makeCase))
      .listCases({ nation: 'ENGLAND', ...filters })
      .items.map((c) => c.id)

  describe.each(['name', 'status', 'assignee'])('ties under %s', (sort) => {
    const tied = (isTerminal) => [
      { id: 'middle', isTerminal, submittedAt: '2026-11-11T10:00:00.000Z' },
      { id: 'newer', isTerminal, submittedAt: '2026-11-12T10:00:00.000Z' },
      { id: 'older', isTerminal, submittedAt: '2026-11-10T10:00:00.000Z' }
    ]

    it.each(['asc', 'desc'])(
      'go newest submitted first only when listing concluded cases (%s)',
      (dir) => {
        const newestFirst = ['newer', 'middle', 'older']
        const oldestFirst = ['older', 'middle', 'newer']

        expect(idsFrom(tied(true), { sort, dir, isTerminal: true })).toEqual(
          newestFirst
        )
        expect(idsFrom(tied(false), { sort, dir, isTerminal: false })).toEqual(
          oldestFirst
        )
        expect(idsFrom(tied(true), { sort, dir })).toEqual(oldestFirst)
      }
    )
  })

  it.each([
    [{}],
    [{ sort: 'date', dir: 'asc' }],
    [{ sort: 'date', dir: 'desc' }],
    [{ sort: 'name', dir: 'desc' }]
  ])('breaks submission time ties by ascending id for %o', (filters) => {
    expect(idsFrom([{ id: 'case-2' }, { id: 'case-1' }], filters)).toEqual([
      'case-1',
      'case-2'
    ])
  })

  it.each([
    ['asc', ['assigned', 'closed-alex', 'closed-sam', 'closed-nameless']],
    ['desc', ['assigned', 'closed-sam', 'closed-alex', 'closed-nameless']]
  ])(
    'breaks assignee ties by who closed the case, nameless last (%s)',
    (dir, expected) => {
      const records = [
        { id: 'closed-nameless' },
        { id: 'closed-sam', closedByName: 'Sam Jones' },
        { id: 'assigned', assignedToName: 'Max Lee' },
        { id: 'closed-alex', closedByName: 'alex Kerr' }
      ]

      expect(idsFrom(records, { sort: 'assignee', dir })).toEqual(expected)
    }
  )

  it.each(['asc', 'desc'])(
    'lists cases with no organisation name last (%s)',
    (dir) => {
      const records = [{ id: 'nameless', displayData: {} }, { id: 'named' }]

      expect(idsFrom(records, { sort: 'name', dir })).toEqual([
        'named',
        'nameless'
      ])
    }
  )
})
