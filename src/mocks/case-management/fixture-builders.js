import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import { CANONICAL_CANCEL_REASON_LABELS } from '#server/routes/certificatesOfCompliance/cancel/canonical-reason-labels.js'
import {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  MOCK_CASE_WORKER_ONE_ID,
  MOCK_CASE_WORKER_ONE_NAME,
  MOCK_CASE_WORKER_TWO_ID,
  MOCK_JASON_SMITH_NAME,
  PRODUCER_TYPE_COMPLIANCE_SCHEME,
  PRODUCER_TYPE_DIRECT
} from './fixture-constants.js'

const BASE_SUBMITTED_AT = Date.parse('2026-11-10T10:30:00.000Z')
const BASE_COMPLETED_AT = Date.parse('2026-12-01T12:00:00.000Z')
const MS_PER_HOUR = 3_600_000
const COMPLETED_SUBMITTED_HOURS_OFFSET = 10
export const DEFAULT_ASSIGNED_AT = '2026-11-12T09:15:00.000Z'
const DEFAULT_UNASSIGNED_AT = '2026-11-12T11:30:00.000Z'

const ALTERNATING_COMPLETED_STATES = [
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED
]

const COMPLETED_ACTORS = [
  { id: MOCK_AUTH_USER_OIDS.en, name: mockEnglishRegulatorAuditUser.name },
  { id: MOCK_CASE_WORKER_ONE_ID, name: MOCK_CASE_WORKER_ONE_NAME },
  { id: MOCK_CASE_WORKER_TWO_ID, name: MOCK_JASON_SMITH_NAME }
]

const COMPLETED_CANCEL_REASONS = {
  [PRODUCER_TYPE_DIRECT]: [
    CANONICAL_CANCEL_REASON_LABELS.NOT_SIGNED_BY_CORRECT_PERSON,
    CANONICAL_CANCEL_REASON_LABELS.RECYCLING_OBLIGATIONS_CHANGED,
    CANONICAL_CANCEL_REASON_LABELS.PRODUCER_CAN_MEET_RECYCLING_OBLIGATIONS,
    CANONICAL_CANCEL_REASON_LABELS.PRODUCER_REQUESTED_TO_CANCEL
  ],
  [PRODUCER_TYPE_COMPLIANCE_SCHEME]: [
    CANONICAL_CANCEL_REASON_LABELS.NOT_SIGNED_BY_CORRECT_PERSON,
    CANONICAL_CANCEL_REASON_LABELS.RECYCLING_OBLIGATIONS_CHANGED,
    CANONICAL_CANCEL_REASON_LABELS.COMPLIANCE_SCHEME_CAN_MEET_RECYCLING_OBLIGATIONS,
    CANONICAL_CANCEL_REASON_LABELS.COMPLIANCE_SCHEME_REQUESTED_TO_CANCEL
  ]
}

export function isoHoursBefore(hoursAgo, baseTimestamp = BASE_SUBMITTED_AT) {
  return new Date(baseTimestamp - hoursAgo * MS_PER_HOUR).toISOString()
}

export function createdTimelineEntry(timestamp = '2026-11-10T10:30:00.000Z') {
  return {
    id: `01JBR0TL-${timestamp.replaceAll(/[^0-9]/g, '').slice(0, 14)}`,
    action: 'case-created',
    actionDisplayName: 'Case created',
    details: { caseType: 'CSoC', stateId: 'SUBMITTED' },
    performedAt: timestamp,
    performedById: 'service:case-intake-processor',
    performedByName: 'case-intake-processor',
    stateId: 'SUBMITTED'
  }
}

export function assignedTimelineEntry({
  id,
  assigneeId,
  assigneeName,
  actorId = assigneeId,
  actorName = assigneeName,
  performedAt = DEFAULT_ASSIGNED_AT
}) {
  return {
    id,
    action: 'assigned',
    actionDisplayName: 'Assigned',
    details: {
      assigneeId,
      assigneeName,
      previousAssigneeId: null,
      previousAssigneeName: null
    },
    performedAt,
    performedById: actorId,
    performedByName: actorName,
    stateId: 'SUBMITTED'
  }
}

export function unassignedTimelineEntry({
  id,
  previousAssigneeId,
  previousAssigneeName,
  actorId = previousAssigneeId,
  actorName = previousAssigneeName,
  performedAt = DEFAULT_UNASSIGNED_AT
}) {
  return {
    id,
    action: 'unassigned',
    actionDisplayName: 'Unassigned',
    details: {
      previousAssigneeId,
      previousAssigneeName
    },
    performedAt,
    performedById: actorId,
    performedByName: actorName,
    stateId: 'SUBMITTED'
  }
}

export const howcoTimeline = [
  {
    id: '01JBR0HOWCO-TIMELINE02',
    action: 'case-created',
    actionDisplayName: 'Case created',
    details: { caseType: 'CSoC', stateId: 'SUBMITTED' },
    performedAt: '2026-11-10T10:30:00.000Z',
    performedById: 'service:case-intake-processor',
    performedByName: 'case-intake-processor',
    stateId: 'SUBMITTED'
  }
]

export function buildCsocCase({
  id,
  nation = 'ENGLAND',
  producerType,
  orgId,
  orgName,
  orgReference,
  sourceSystemId,
  submittedAt = '2026-11-10T10:30:00.000Z',
  stateId = 'SUBMITTED',
  isTerminal = false,
  assignedToId = null,
  assignedToName,
  assignedAt,
  assignedBy,
  closedById,
  closedByName,
  closedAt,
  decision,
  timeline
}) {
  const baseTimeline = timeline ?? [
    ...(assignedToId
      ? [
          assignedTimelineEntry({
            id: `${id}-TL-ASSIGNED`,
            assigneeId: assignedToId,
            assigneeName: assignedToName ?? assignedToId,
            actorId: assignedBy ?? assignedToId,
            actorName: assignedToName ?? assignedToId,
            performedAt: assignedAt ?? DEFAULT_ASSIGNED_AT
          })
        ]
      : []),
    createdTimelineEntry(submittedAt)
  ]

  const record = {
    id,
    caseType: 'CSoC',
    stateId,
    isTerminal,
    submittedAt,
    lastModifiedAt:
      baseTimeline[0]?.performedAt ?? closedAt ?? assignedAt ?? submittedAt,
    nation,
    orgId,
    sourceSystemId,
    producerType,
    assignedToId,
    timeline: baseTimeline,
    displayData: {
      organisationName: { value: orgName, type: 'string' },
      organisationReference: { value: orgReference, type: 'string' }
    }
  }

  if (assignedToId) {
    record.assignedToName = assignedToName
    record.assignedAt = assignedAt ?? DEFAULT_ASSIGNED_AT
    record.assignedBy = assignedBy ?? assignedToId
  }
  if (closedById) {
    record.closedById = closedById
    record.closedByName = closedByName
  }
  if (closedAt) {
    record.closedAt = closedAt
  }
  if (decision) {
    record.decision = decision
  }

  return record
}

export function buildUnassignedOrgCases({
  entries,
  count = entries.length,
  producerType,
  idPrefix,
  startNumber
}) {
  return Array.from({ length: count }, (_, index) => {
    const { org, orgReference, sourceSystemId } =
      entries[index % entries.length]
    return buildCsocCase({
      id: `${idPrefix}${String(index + startNumber).padStart(2, '0')}`,
      producerType,
      orgId: org.id,
      orgName: org.name,
      orgReference: org.reference ?? orgReference ?? org.id,
      sourceSystemId,
      submittedAt: isoHoursBefore(index + 1)
    })
  })
}

export function buildMyAssignedCase({
  org,
  orgReference,
  assignedToId = MOCK_AUTH_USER_OIDS.en,
  assignedToName = mockEnglishRegulatorAuditUser.name,
  assignedBy = assignedToId,
  ...spec
}) {
  return buildCsocCase({
    ...spec,
    orgId: org.id,
    orgName: org.name,
    orgReference: org.reference ?? orgReference ?? org.id,
    assignedToId,
    assignedToName,
    assignedBy
  })
}

export function buildMyAssignedOrgCases({
  entries,
  count = entries.length,
  producerType,
  idPrefix,
  startNumber
}) {
  return Array.from({ length: count }, (_, index) => {
    const { org, orgReference, sourceSystemId } =
      entries[index % entries.length]
    return buildMyAssignedCase({
      id: `${idPrefix}${String(index + startNumber).padStart(2, '0')}`,
      producerType,
      org,
      orgReference,
      sourceSystemId,
      submittedAt: isoHoursBefore(index + startNumber + 4),
      assignedAt: DEFAULT_ASSIGNED_AT
    })
  })
}

export function buildCompletedCsocCase({
  id,
  nation = 'ENGLAND',
  producerType,
  org,
  orgReference,
  sourceSystemId,
  stateId,
  submittedAt = '2026-11-10T10:30:00.000Z',
  closedAt,
  closedById,
  closedByName,
  decision
}) {
  const isCancelled = stateId === CM_CASE_STATE_CANCELLED
  return buildCsocCase({
    id,
    nation,
    producerType,
    orgId: org.id,
    orgName: org.name,
    orgReference: org.reference ?? orgReference ?? org.id,
    sourceSystemId,
    submittedAt,
    stateId,
    isTerminal: true,
    closedById,
    closedByName,
    closedAt,
    decision,
    timeline: [
      {
        id: `${id}-TL-CLOSED`,
        action: 'state-changed',
        actionDisplayName: isCancelled ? 'Cancelled' : 'Accepted',
        details: {
          actionId: isCancelled ? 'cancel' : 'accept',
          fromStateId: 'SUBMITTED',
          toStateId: stateId,
          ...(decision?.reason ? { reason: decision.reason } : {})
        },
        performedAt: closedAt,
        performedById: closedById,
        performedByName: closedByName,
        stateId
      },
      createdTimelineEntry(submittedAt)
    ]
  })
}

export function buildCompletedOrgCases({
  acceptedEntries,
  cancelledEntries,
  count = acceptedEntries.length + cancelledEntries.length,
  producerType,
  idPrefix,
  startNumber
}) {
  const reasons =
    COMPLETED_CANCEL_REASONS[producerType] ??
    COMPLETED_CANCEL_REASONS[PRODUCER_TYPE_DIRECT]

  return Array.from({ length: count }, (_, index) => {
    const stateId =
      ALTERNATING_COMPLETED_STATES[index % ALTERNATING_COMPLETED_STATES.length]
    const isCancelled = stateId === CM_CASE_STATE_CANCELLED
    const pool = isCancelled ? cancelledEntries : acceptedEntries
    const entryIndex = Math.floor(index / ALTERNATING_COMPLETED_STATES.length)
    const { org, orgReference, sourceSystemId } = pool[entryIndex % pool.length]
    const actor = COMPLETED_ACTORS[index % COMPLETED_ACTORS.length]
    const closedAt = isoHoursBefore(index, BASE_COMPLETED_AT)

    return buildCompletedCsocCase({
      id: `${idPrefix}${String(index + startNumber).padStart(2, '0')}`,
      producerType,
      org,
      orgReference,
      sourceSystemId,
      stateId,
      submittedAt: isoHoursBefore(
        index + startNumber + COMPLETED_SUBMITTED_HOURS_OFFSET
      ),
      closedAt,
      closedById: actor.id,
      closedByName: actor.name,
      ...(isCancelled
        ? { decision: { reason: reasons[entryIndex % reasons.length] } }
        : {})
    })
  })
}
