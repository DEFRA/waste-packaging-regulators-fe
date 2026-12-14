import { describe, expect, test } from 'vitest'

import { translate } from '#server/common/helpers/i18n/translate.js'
import {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_SUBMITTED
} from '../common/constants.js'
import { buildCaseDecision } from './case-decision.js'

const me = { id: 'user-me', name: 'Me Caseworker' }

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

function insetText(key, locale = 'en', params = {}) {
  return translate(locale, `cases.detail.decision.inset.${key}`, params)
}

describe('buildCaseDecision', () => {
  test('a pending case assigned to me shows accept and cancel and no inset', () => {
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
      },
      inset: null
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

  test('a pending case nobody is assigned to shows no buttons and says it is unassigned', () => {
    const decision = decide(pendingCase())

    expect(decision).toMatchObject({
      showAccept: false,
      showCancel: false,
      inset: {
        reason: 'unassigned',
        text: insetText('unassigned', 'en', { documentNoun: 'certificate' })
      }
    })
    expect(decision.inset.text).toBe('This certificate is unassigned.')
  })

  test('a pending case assigned to a colleague shows no buttons and the colleague-assigned inset', () => {
    const decision = decide(
      pendingCase({ assignedToId: 'user-other', assignedToName: 'Sam Other' })
    )

    expect(decision).toMatchObject({
      showAccept: false,
      showCancel: false,
      inset: {
        reason: 'assignedToOther',
        text: insetText('assignedToOther', 'en', {
          documentNoun: 'certificate',
          name: 'Sam Other'
        })
      }
    })
  })

  test('a colleague with no name on the case gets the wording without a name, not their id', () => {
    const decision = decide(pendingCase({ assignedToId: 'user-other' }))

    expect(decision.inset.reason).toBe('assignedToOtherUnnamed')
    expect(decision.inset.text).not.toContain('user-other')
  })

  test('an accepted case shows no cancel button, even to the person who accepted it', () => {
    const decision = decide(
      pendingCase({
        stateId: CM_CASE_STATE_ACCEPTED,
        isTerminal: true,
        assignedToId: me.id,
        assignedToName: me.name
      })
    )

    expect(decision).toMatchObject({
      showAccept: false,
      showCancel: false,
      inset: { reason: 'accepted', text: insetText('accepted') }
    })
  })

  test('a cancelled case shows neither buttons nor an inset', () => {
    const decision = decide(
      pendingCase({ stateId: CM_CASE_STATE_CANCELLED, isTerminal: true })
    )

    expect(decision).toMatchObject({
      showAccept: false,
      showCancel: false,
      inset: null
    })
  })

  test('a session without a user id never matches the assignee', () => {
    const decision = decide(pendingCase({ assignedToId: null }), {
      sessionUser: {}
    })

    expect(decision.showAccept).toBe(false)
  })

  test('the inset is translated', () => {
    const decision = decide(pendingCase(), { locale: 'cy' })

    expect(decision.inset.text).toBe(
      insetText('unassigned', 'cy', {
        documentNoun: translate(
          'cy',
          'certificatesOfCompliance.common.documentNoun.certificate'
        )
      })
    )
  })
})
