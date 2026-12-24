import { describe, expect, test } from 'vitest'

import {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
  CM_CASE_STATE_SUBMITTED
} from '../common/constants.js'
import {
  buildCaseDecision,
  buildCaseDecisionMessages,
  explainsRefusal
} from './case-decision.js'

const me = { id: 'user-me', name: 'Me Caseworker' }
const noButtons = { showAccept: false, showCancel: false }

function pendingCase(overrides = {}) {
  return {
    id: 'case-1',
    caseType: 'CSoC',
    stateId: CM_CASE_STATE_SUBMITTED,
    isTerminal: false,
    assignedToId: null,
    assignedToName: null,
    ...overrides
  }
}

function decide(caseRecord, overrides = {}) {
  return buildCaseDecision({
    caseRecord,
    sessionUser: me,
    registrationType: 'DirectProducer',
    locale: 'en',
    routePrefix: '',
    listQuery: {},
    ...overrides
  })
}

describe('buildCaseDecision', () => {
  test('a pending case assigned to me shows accept and cancel', () => {
    const decision = decide(
      pendingCase({ assignedToId: me.id, assignedToName: me.name })
    )

    expect(decision).toEqual({
      showAccept: true,
      showCancel: true,
      labels: { accept: 'Accept certificate', cancel: 'Cancel certificate' },
      urls: {
        accept: '/cases/CSoC/case-1/accept',
        cancel: '/cases/CSoC/case-1/cancel/reason'
      }
    })
  })

  test('a compliance scheme case is labelled as a statement', () => {
    const decision = decide(pendingCase({ assignedToId: me.id }), {
      registrationType: 'ComplianceScheme'
    })

    expect(decision.labels).toEqual({
      accept: 'Accept statement',
      cancel: 'Cancel statement'
    })
  })

  test('the action links keep the list tab, the route prefix and the language', () => {
    const decision = decide(pendingCase({ assignedToId: me.id }), {
      routePrefix: '/regulators',
      listQuery: { type: 'direct-producers', tab: 'assigned-to-me' },
      locale: 'cy'
    })

    expect(decision.urls).toEqual({
      accept:
        '/regulators/cases/CSoC/case-1/accept?type=direct-producers&tab=assigned-to-me&lang=cy',
      cancel:
        '/regulators/cases/CSoC/case-1/cancel/reason?type=direct-producers&tab=assigned-to-me&lang=cy'
    })
  })

  test('a pending case nobody is assigned to shows no buttons', () => {
    expect(decide(pendingCase())).toEqual(noButtons)
  })

  test('a pending case assigned to a colleague shows no buttons', () => {
    const decision = decide(
      pendingCase({ assignedToId: 'user-other', assignedToName: 'Sam Other' })
    )

    expect(decision).toEqual(noButtons)
  })

  test('an accepted case shows no buttons, even to the person who accepted it', () => {
    const decision = decide(
      pendingCase({
        stateId: CM_CASE_STATE_ACCEPTED,
        isTerminal: true,
        assignedToId: me.id,
        assignedToName: me.name
      })
    )

    expect(decision).toEqual(noButtons)
  })

  test('a cancelled case shows no buttons, even to the person who cancelled it', () => {
    const decision = decide(
      pendingCase({
        stateId: CM_CASE_STATE_CANCELLED,
        isTerminal: true,
        assignedToId: me.id
      })
    )

    expect(decision).toEqual(noButtons)
  })

  test('a session without a user id never matches the assignee', () => {
    const decision = decide(pendingCase({ assignedToId: null }), {
      sessionUser: {}
    })

    expect(decision.showAccept).toBe(false)
  })
})

describe('buildCaseDecisionMessages', () => {
  test('nothing to say after a plain visit', () => {
    expect(
      buildCaseDecisionMessages(
        { refused: false, outcome: null },
        'DirectProducer',
        'en'
      )
    ).toEqual({ errors: null, successBanner: null })
  })

  test('a compliance scheme gets the statement banner', () => {
    const { successBanner } = buildCaseDecisionMessages(
      { refused: false, outcome: 'accepted' },
      'ComplianceScheme',
      'en'
    )

    expect(successBanner).toMatchObject({
      heading: 'Statement accepted',
      type: 'accepted'
    })
  })

  test('a refused decision gets an error summary without a banner', () => {
    expect(
      buildCaseDecisionMessages(
        { refused: true, outcome: null },
        'DirectProducer',
        'en'
      )
    ).toEqual({
      errors: {
        summary: [
          {
            text: 'This case is no longer assigned to you'
          }
        ]
      },
      successBanner: null
    })
  })
})

describe('explainsRefusal', () => {
  const closedCase = (stateId, closedById) =>
    pendingCase({ stateId, isTerminal: true, closedById })

  test.each([
    ['a pending case', pendingCase()],
    [
      'a case a colleague accepted',
      closedCase(CM_CASE_STATE_ACCEPTED, 'colleague')
    ],
    [
      'a case a colleague cancelled after a reopen',
      closedCase(CM_CASE_STATE_CANCELLED_AFTER_REOPEN, 'colleague')
    ],
    [
      'a closed case with no record of who closed it',
      closedCase(CM_CASE_STATE_CANCELLED, null)
    ]
  ])('is true for %s', (_label, caseRecord) => {
    expect(explainsRefusal(caseRecord, me)).toBe(true)
  })

  test.each([
    ['a case I closed', closedCase(CM_CASE_STATE_ACCEPTED, me.id)],
    [
      'a reopened case, which is open',
      pendingCase({ stateId: 'REOPENED', assignedToId: me.id })
    ]
  ])('is false for %s', (_label, caseRecord) => {
    expect(explainsRefusal(caseRecord, me)).toBe(false)
  })
})
