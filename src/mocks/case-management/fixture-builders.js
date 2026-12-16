import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser
} from '#mocks/mock-auth-users.js'

const BASE_SUBMITTED_AT = Date.parse('2026-11-10T10:30:00.000Z')
export const DEFAULT_ASSIGNED_AT = '2026-11-12T09:15:00.000Z'
const DEFAULT_UNASSIGNED_AT = '2026-11-12T11:30:00.000Z'

export function isoHoursBefore(hoursAgo) {
  return new Date(BASE_SUBMITTED_AT - hoursAgo * 3_600_000).toISOString()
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
    lastModifiedAt: baseTimeline[0]?.performedAt ?? assignedAt ?? submittedAt,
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
