import { describe, expect, test } from 'vitest'

import {
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_SUBMITTED,
  CM_SUBMISSION_STATUS_BY_STATE
} from '../common/constants.js'
import { mapCaseDetailSummary, mapTimelineRow } from './case-summary-mapping.js'

const PENDING_SUBMISSION_STATUS =
  CM_SUBMISSION_STATUS_BY_STATE[CM_CASE_STATE_SUBMITTED]

describe('case-summary-mapping', () => {
  test('maps case summary and marks intake as System', () => {
    const summary = mapCaseDetailSummary(
      {
        id: '01CASE',
        stateId: CM_CASE_STATE_SUBMITTED,
        submittedAt: '2026-11-10T10:30:00.000Z',
        assignedToId: null,
        isTerminal: false,
        displayData: {
          organisationName: { value: 'Howco Group plc', type: 'string' }
        },
        timeline: [
          {
            action: 'case-created',
            actionDisplayName: 'Case created',
            performedAt: '2026-11-10T10:30:00.000Z',
            performedById: 'service:intake',
            performedByName: 'intake'
          }
        ]
      },
      'en'
    )

    expect(summary.organisationName).toBe('Howco Group plc')
    expect(summary.submissionStatus).toBe(PENDING_SUBMISSION_STATUS)
    expect(summary.assignee).toBe('Unassigned')
    expect(summary.timeline[0].by).toBe('System')
  })

  test('shows terminal decision reason', () => {
    const summary = mapCaseDetailSummary(
      {
        stateId: CM_CASE_STATE_CANCELLED,
        submittedAt: '2026-11-10T10:30:00.000Z',
        isTerminal: true,
        decision: { reason: 'Wrong year.' },
        displayData: {},
        timeline: []
      },
      'en'
    )

    expect(summary.decisionReason).toBe('Wrong year.')
  })

  test('mapTimelineRow uses note text as detail', () => {
    const row = mapTimelineRow(
      {
        action: 'note-added',
        actionDisplayName: 'Note added',
        performedAt: '2026-11-11T10:30:00.000Z',
        performedByName: 'Alex Regulator',
        details: { text: 'Please review materials.' }
      },
      'en',
      { t: (key) => key }
    )

    expect(row.detail).toBe('Please review materials.')
    expect(row.by).toBe('Alex Regulator')
  })
})
