import { NOT_APPLICABLE } from '#server/routes/certificatesOfCompliance/common/constants.js'
import { mapCaseApiItemToSearchDisplayRow } from './case-management-search-display.js'

function makeApiCase(overrides = {}) {
  return {
    id: 'case-1',
    isTerminal: false,
    assignedToId: null,
    displayData: {
      organisationName: { value: 'Acme Ltd', type: 'string' },
      organisationReference: { value: '100010', type: 'string' },
      dateSubmitted: { value: '2026-12-14T15:51:00.000Z', type: 'date' }
    },
    submittedAt: '2026-12-21T15:42:53.468Z',
    stateId: 'SUBMITTED',
    ...overrides
  }
}

describe('mapCaseApiItemToSearchDisplayRow', () => {
  test('pending unassigned shows Unassigned and Not applicable for actioned by', () => {
    const row = mapCaseApiItemToSearchDisplayRow(makeApiCase(), 'en')
    expect(row.submissionStatus).toBe('Pending')
    expect(row.assignedTo).toBe('Unassigned')
    expect(row.actionedBy).toBe(NOT_APPLICABLE)
    expect(row.dateSubmitted).toBe('2026-12-14T15:51:00.000Z')
    expect(row.detailTab).toBe('unassigned')
  })

  test('pending assigned to another user links to assigned-to-team', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        assignedToId: 'user-1',
        assignedToName: 'Jamie Walker'
      }),
      'en',
      'current-user'
    )
    expect(row.assignedTo).toBe('Jamie Walker')
    expect(row.actionedBy).toBe(NOT_APPLICABLE)
    expect(row.detailTab).toBe('assigned-to-team')
  })

  test('pending assigned to session user links to assigned-to-me', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        assignedToId: 'current-user',
        assignedToName: 'Jamie Walker'
      }),
      'en',
      'current-user'
    )
    expect(row.detailTab).toBe('assigned-to-me')
  })

  test('accepted shows Not applicable for assigned to and closed by for actioned by', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        stateId: 'ACCEPTED',
        isTerminal: true,
        closedByName: 'Alex Regulator'
      }),
      'en'
    )
    expect(row.submissionStatus).toBe('Accepted')
    expect(row.assignedTo).toBe(NOT_APPLICABLE)
    expect(row.actionedBy).toBe('Alex Regulator')
    expect(row.detailTab).toBe('completed')
  })

  test('cancelled shows Not applicable for assigned to and closed by for actioned by', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        stateId: 'CANCELLED',
        isTerminal: true,
        closedByName: 'Casey Closer'
      }),
      'en'
    )
    expect(row.submissionStatus).toBe('Cancelled')
    expect(row.assignedTo).toBe(NOT_APPLICABLE)
    expect(row.actionedBy).toBe('Casey Closer')
  })

  test('cancelled after reopen shows as cancelled with Not applicable for assigned to and closed by for actioned by', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        stateId: 'CANCELLED_AFTER_REOPEN',
        isTerminal: true,
        assignedToName: 'Sam Assignee',
        closedByName: 'Casey Closer'
      }),
      'en'
    )
    expect(row.submissionStatus).toBe('Cancelled')
    expect(row.assignedTo).toBe(NOT_APPLICABLE)
    expect(row.actionedBy).toBe('Casey Closer')
    expect(row.detailTab).toBe('completed')
  })

  test('closed with no change shows as accepted with Not applicable for assigned to and closed by for actioned by', () => {
    const row = mapCaseApiItemToSearchDisplayRow(
      makeApiCase({
        stateId: 'CLOSED_NO_CHANGE',
        isTerminal: true,
        closedByName: 'Casey Closer'
      }),
      'en'
    )
    expect(row.submissionStatus).toBe('Accepted')
    expect(row.assignedTo).toBe(NOT_APPLICABLE)
    expect(row.actionedBy).toBe('Casey Closer')
    expect(row.detailTab).toBe('completed')
  })
})
