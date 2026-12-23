import { MOCK_DECL_HOWCO_ID, orgs } from '#mocks/identities.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import {
  ASHFIELD_ORGANISATION_REFERENCE,
  ASSIGNED_SUBMITTED_HOURS_AGO,
  BEACON_ORGANISATION_REFERENCE,
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
  CM_CASE_STATE_CLOSED_NO_CHANGE,
  CM_CASE_STATE_SUBMITTED,
  CM_CASE_TYPE_CSOC,
  MOCK_DISPLAY_FIELD_NUMBER,
  MOCK_DISPLAY_FIELD_STRING,
  COMPLETED_COMPLIANCE_SCHEME_BULK_COUNT,
  COMPLETED_COMPLIANCE_SCHEME_BULK_START,
  COMPLETED_DIRECT_PRODUCER_BULK_COUNT,
  COMPLETED_DIRECT_PRODUCER_BULK_START,
  DECLARATION_ID_ACME,
  DECLARATION_ID_BLUESKY,
  DECLARATION_ID_CS_CANCELLED,
  DECLARATION_ID_CS_NATIONWIDE,
  DECLARATION_ID_CS_RIVERSIDE,
  DECLARATION_ID_DP_CANCELLED,
  DECLARATION_ID_ECOPACK_ACCEPTED,
  MOCK_CASE_WORKER_ONE_ID,
  MOCK_CASE_WORKER_ONE_NAME,
  MOCK_CASE_WORKER_TWO_ID,
  MOCK_JASON_SMITH_NAME,
  MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT,
  MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_START,
  MY_ASSIGNED_DIRECT_PRODUCER_BULK_COUNT,
  MY_ASSIGNED_DIRECT_PRODUCER_BULK_START,
  MY_ASSIGNED_SUBMITTED_HOURS_AGO,
  PRODUCER_TYPE_COMPLIANCE_SCHEME,
  PRODUCER_TYPE_DIRECT,
  UNASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT,
  UNASSIGNED_COMPLIANCE_SCHEME_BULK_START,
  UNASSIGNED_DIRECT_PRODUCER_BULK_COUNT,
  UNASSIGNED_DIRECT_PRODUCER_BULK_START
} from './fixture-constants.js'
import {
  DEFAULT_ASSIGNED_AT,
  assignedTimelineEntry,
  buildCompletedOrgCases,
  buildCsocCase,
  buildMyAssignedCase,
  buildMyAssignedOrgCases,
  buildUnassignedOrgCases,
  createdTimelineEntry,
  howcoTimeline,
  isoHoursBefore,
  unassignedTimelineEntry
} from './fixture-builders.js'
import { nationCaseRecords } from './nation-fixtures.js'

const unassignedDirectProducerOrgs = [
  { org: orgs.greenfield, sourceSystemId: 'decl-204872' },
  { org: orgs.acme, sourceSystemId: DECLARATION_ID_ACME },
  { org: orgs.bluesky, sourceSystemId: DECLARATION_ID_BLUESKY },
  { org: orgs.redwood, sourceSystemId: 'decl-redwood-unassigned' },
  { org: orgs.meridian, sourceSystemId: 'decl-meridian-unassigned' },
  { org: orgs.coastal, sourceSystemId: 'decl-coastal-unassigned' },
  { org: orgs.thornbury, sourceSystemId: 'decl-thornbury-unassigned' },
  { org: orgs.oakfield, sourceSystemId: 'decl-oakfield-unassigned' },
  { org: orgs.hill, sourceSystemId: 'decl-hill-unassigned' },
  { org: orgs.riverdale, sourceSystemId: 'decl-riverdale-unassigned' },
  { org: orgs.pinnacle, sourceSystemId: 'decl-pinnacle-unassigned' },
  {
    org: orgs.ashfield,
    orgReference: ASHFIELD_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_DP_CANCELLED
  }
]

const unassignedComplianceSchemeOrgs = [
  { org: orgs.ecopack, sourceSystemId: 'decl-cs-001' },
  { org: orgs.kestrel, sourceSystemId: 'decl-cs-003' },
  { org: orgs.larchwood, sourceSystemId: 'decl-cs-004' },
  { org: orgs.nationwide, sourceSystemId: DECLARATION_ID_CS_NATIONWIDE },
  { org: orgs.riverside, sourceSystemId: DECLARATION_ID_CS_RIVERSIDE },
  { org: orgs.ashcroft, sourceSystemId: 'decl-cs-103' },
  { org: orgs.bramble, sourceSystemId: 'decl-cs-104' },
  { org: orgs.caldera, sourceSystemId: 'decl-cs-105' },
  { org: orgs.dovetail, sourceSystemId: 'decl-cs-106' },
  { org: orgs.futurepack, sourceSystemId: 'decl-futurepack-unassigned' },
  { org: orgs.metroline, sourceSystemId: 'decl-metroline-unassigned' },
  { org: orgs.southgate, sourceSystemId: 'decl-southgate-unassigned' },
  {
    org: orgs.beacon,
    orgReference: BEACON_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_CS_CANCELLED
  }
]

const completedDirectProducerAcceptedOrgs = [
  { org: orgs.acme, sourceSystemId: DECLARATION_ID_ACME },
  { org: orgs.bluesky, sourceSystemId: DECLARATION_ID_BLUESKY },
  { org: orgs.hill, sourceSystemId: 'decl-accepted-only' }
]

const completedDirectProducerCancelledOrgs = [
  {
    org: orgs.ashfield,
    orgReference: ASHFIELD_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_DP_CANCELLED
  },
  { org: orgs.riverdale, sourceSystemId: 'decl-cancelled-only' }
]

const completedComplianceSchemeAcceptedOrgs = [
  { org: orgs.nationwide, sourceSystemId: DECLARATION_ID_CS_NATIONWIDE },
  { org: orgs.riverside, sourceSystemId: DECLARATION_ID_CS_RIVERSIDE },
  { org: orgs.ashcroft, sourceSystemId: 'decl-cs-103' },
  { org: orgs.bramble, sourceSystemId: 'decl-cs-104' },
  { org: orgs.caldera, sourceSystemId: 'decl-cs-105' },
  { org: orgs.dovetail, sourceSystemId: 'decl-cs-106' },
  { org: orgs.ecopack, sourceSystemId: DECLARATION_ID_ECOPACK_ACCEPTED }
]

const completedComplianceSchemeCancelledOrgs = [
  {
    org: orgs.beacon,
    orgReference: BEACON_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_CS_CANCELLED
  }
]

const myAssignedCaseSpecs = [
  {
    id: '01JBR0MYDP01',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.greenfield,
    sourceSystemId: 'decl-204872',
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.dp01),
    assignedAt: '2026-11-11T09:00:00.000Z'
  },
  {
    id: '01JBR0MYDP02',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.acme,
    sourceSystemId: DECLARATION_ID_ACME,
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.dp02),
    assignedAt: '2026-11-11T11:30:00.000Z'
  },
  {
    id: '01JBR0MYDP03',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.bluesky,
    sourceSystemId: DECLARATION_ID_BLUESKY,
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.dp03),
    assignedAt: '2026-11-12T08:45:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME01',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.ecopack,
    sourceSystemId: 'decl-cs-001',
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.scheme01),
    assignedAt: '2026-11-11T10:15:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME02',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.kestrel,
    sourceSystemId: 'decl-cs-003',
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.scheme02),
    assignedAt: '2026-11-11T14:20:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME03',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.larchwood,
    sourceSystemId: 'decl-cs-004',
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.scheme03),
    assignedAt: '2026-11-12T09:30:00.000Z'
  }
]

export const caseManagementRecords = [
  buildCsocCase({
    id: '01JBR0UNASSIGNEDDP01',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.howco.id,
    orgName: orgs.howco.name,
    orgReference: orgs.howco.reference,
    sourceSystemId: MOCK_DECL_HOWCO_ID,
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0UNASSIGNEDDP02',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.sterling.id,
    orgName: orgs.sterling.name,
    orgReference: orgs.sterling.reference,
    sourceSystemId: 'decl-sterling-unassigned',
    timeline: [
      unassignedTimelineEntry({
        id: '01JBR0UNASSIGNEDDP02-TL03',
        previousAssigneeId: MOCK_AUTH_USER_OIDS.en,
        previousAssigneeName: mockEnglishRegulatorAuditUser.name
      }),
      assignedTimelineEntry({
        id: '01JBR0UNASSIGNEDDP02-TL02',
        assigneeId: MOCK_AUTH_USER_OIDS.en,
        assigneeName: mockEnglishRegulatorAuditUser.name
      }),
      ...howcoTimeline
    ]
  }),
  buildCsocCase({
    id: '01JBR0UNASSIGNEDSCHEME01',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.greencircle.id,
    orgName: orgs.greencircle.name,
    orgReference: orgs.greencircle.reference,
    sourceSystemId: 'decl-cs-002',
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0UNASSIGNEDSCHEME02',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.futurepack.id,
    orgName: orgs.futurepack.name,
    orgReference: orgs.futurepack.reference,
    sourceSystemId: 'decl-futurepack-unassigned',
    timeline: [
      unassignedTimelineEntry({
        id: '01JBR0UNASSIGNEDSCHEME02-TL03',
        previousAssigneeId: MOCK_AUTH_USER_OIDS.en,
        previousAssigneeName: mockEnglishRegulatorAuditUser.name
      }),
      assignedTimelineEntry({
        id: '01JBR0UNASSIGNEDSCHEME02-TL02',
        assigneeId: MOCK_AUTH_USER_OIDS.en,
        assigneeName: mockEnglishRegulatorAuditUser.name
      }),
      ...howcoTimeline
    ]
  }),
  buildCsocCase({
    id: '01JBR0WALESDP01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.cwmniPacio.id,
    orgName: orgs.cwmniPacio.name,
    orgReference: orgs.cwmniPacio.reference,
    sourceSystemId: 'decl-cwmni-wales',
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDDP01',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.pinnacle.id,
    orgName: orgs.pinnacle.name,
    orgReference: orgs.pinnacle.reference,
    sourceSystemId: 'decl-pinnacle-assigned',
    assignedToId: MOCK_CASE_WORKER_ONE_ID,
    assignedToName: MOCK_CASE_WORKER_ONE_NAME,
    assignedBy: MOCK_CASE_WORKER_ONE_ID,
    timeline: [
      assignedTimelineEntry({
        id: '01JBR0ASSIGNEDDP01-TL02',
        assigneeId: MOCK_CASE_WORKER_ONE_ID,
        assigneeName: MOCK_CASE_WORKER_ONE_NAME
      }),
      ...howcoTimeline
    ]
  }),
  {
    id: '01JBR0CANCELLEDDP01',
    caseType: CM_CASE_TYPE_CSOC,
    stateId: CM_CASE_STATE_CANCELLED,
    isTerminal: true,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-12-01T14:00:00.000Z',
    nation: 'ENGLAND',
    orgId: orgs.ashfield.id,
    sourceSystemId: DECLARATION_ID_DP_CANCELLED,
    producerType: PRODUCER_TYPE_DIRECT,
    assignedToId: MOCK_CASE_WORKER_ONE_ID,
    assignedToName: MOCK_CASE_WORKER_ONE_NAME,
    decision: { reason: 'Submitted against the wrong obligation year.' },
    timeline: [
      {
        id: '01JBR0CANCELLED-TL02',
        action: 'state-changed',
        actionDisplayName: 'Cancelled',
        details: {
          actionId: 'cancel',
          fromStateId: CM_CASE_STATE_SUBMITTED,
          toStateId: CM_CASE_STATE_CANCELLED,
          reason: 'Submitted against the wrong obligation year.'
        },
        performedAt: '2026-12-01T14:00:00.000Z',
        performedById: 'user-regulator-1',
        performedByName: 'Alex Regulator',
        stateId: CM_CASE_STATE_CANCELLED
      },
      ...howcoTimeline
    ],
    displayData: {
      organisationName: {
        value: orgs.ashfield.name,
        type: MOCK_DISPLAY_FIELD_STRING
      },
      organisationReference: {
        value: ASHFIELD_ORGANISATION_REFERENCE,
        type: MOCK_DISPLAY_FIELD_STRING
      },
      obligationYear: { value: '2026', type: MOCK_DISPLAY_FIELD_NUMBER }
    }
  },

  ...buildUnassignedOrgCases({
    entries: unassignedDirectProducerOrgs,
    count: UNASSIGNED_DIRECT_PRODUCER_BULK_COUNT,
    producerType: PRODUCER_TYPE_DIRECT,
    idPrefix: '01JBR0UNASSIGNEDDP',
    startNumber: UNASSIGNED_DIRECT_PRODUCER_BULK_START
  }),
  ...buildUnassignedOrgCases({
    entries: unassignedComplianceSchemeOrgs,
    count: UNASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT,
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    idPrefix: '01JBR0UNASSIGNEDSCHEME',
    startNumber: UNASSIGNED_COMPLIANCE_SCHEME_BULK_START
  }),

  ...myAssignedCaseSpecs.map(buildMyAssignedCase),
  ...buildMyAssignedOrgCases({
    entries: unassignedDirectProducerOrgs.filter(
      ({ org }) => org !== orgs.ashfield
    ),
    count: MY_ASSIGNED_DIRECT_PRODUCER_BULK_COUNT,
    producerType: PRODUCER_TYPE_DIRECT,
    idPrefix: '01JBR0MYDP',
    startNumber: MY_ASSIGNED_DIRECT_PRODUCER_BULK_START
  }),
  ...buildMyAssignedOrgCases({
    entries: unassignedComplianceSchemeOrgs.filter(
      ({ org }) => org !== orgs.beacon
    ),
    count: MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT,
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    idPrefix: '01JBR0MYSCHEME',
    startNumber: MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_START
  }),

  buildCsocCase({
    id: '01JBR0ASSIGNEDDP02',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.ashfield.id,
    orgName: orgs.ashfield.name,
    orgReference: orgs.ashfield.reference ?? ASHFIELD_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_DP_CANCELLED,
    submittedAt: isoHoursBefore(ASSIGNED_SUBMITTED_HOURS_AGO.dp02),
    assignedToId: MOCK_CASE_WORKER_TWO_ID,
    assignedToName: MOCK_JASON_SMITH_NAME,
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: MOCK_CASE_WORKER_TWO_ID
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME01',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.nationwide.id,
    orgName: orgs.nationwide.name,
    orgReference: orgs.nationwide.reference,
    sourceSystemId: DECLARATION_ID_CS_NATIONWIDE,
    submittedAt: isoHoursBefore(ASSIGNED_SUBMITTED_HOURS_AGO.scheme01),
    assignedToId: MOCK_CASE_WORKER_ONE_ID,
    assignedToName: MOCK_CASE_WORKER_ONE_NAME,
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: MOCK_CASE_WORKER_ONE_ID
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME02',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.riverside.id,
    orgName: orgs.riverside.name,
    orgReference: orgs.riverside.reference,
    sourceSystemId: DECLARATION_ID_CS_RIVERSIDE,
    submittedAt: isoHoursBefore(ASSIGNED_SUBMITTED_HOURS_AGO.scheme02),
    assignedToId: MOCK_CASE_WORKER_TWO_ID,
    assignedToName: MOCK_JASON_SMITH_NAME,
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: MOCK_CASE_WORKER_TWO_ID
  }),

  buildCsocCase({
    id: '01JBR0ACCEPTEDSCHEME01',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.ecopack.id,
    orgName: orgs.ecopack.name,
    orgReference: orgs.ecopack.reference,
    sourceSystemId: DECLARATION_ID_ECOPACK_ACCEPTED,
    stateId: CM_CASE_STATE_ACCEPTED,
    isTerminal: true,
    submittedAt: '2026-11-08T09:00:00.000Z',
    assignedToId: MOCK_CASE_WORKER_ONE_ID,
    assignedToName: MOCK_CASE_WORKER_ONE_NAME,
    assignedAt: '2026-11-12T15:00:00.000Z',
    assignedBy: MOCK_CASE_WORKER_ONE_ID,
    timeline: [
      {
        id: '01JBR0ACCEPTEDSCHEME01-TL02',
        action: 'state-changed',
        actionDisplayName: 'Accepted',
        details: {
          actionId: 'accept',
          fromStateId: CM_CASE_STATE_SUBMITTED,
          toStateId: CM_CASE_STATE_ACCEPTED
        },
        performedAt: '2026-11-12T15:00:00.000Z',
        performedById: MOCK_CASE_WORKER_ONE_ID,
        performedByName: MOCK_CASE_WORKER_ONE_NAME,
        stateId: CM_CASE_STATE_ACCEPTED
      },
      createdTimelineEntry('2026-11-08T09:00:00.000Z')
    ]
  }),
  buildCsocCase({
    id: '01JBR0CANCELLEDREOPENDP01',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.ashfield.id,
    orgName: orgs.ashfield.name,
    orgReference: orgs.ashfield.reference ?? ASHFIELD_ORGANISATION_REFERENCE,
    sourceSystemId: DECLARATION_ID_DP_CANCELLED,
    stateId: CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
    isTerminal: true,
    submittedAt: '2026-11-06T09:00:00.000Z',
    closedById: MOCK_CASE_WORKER_ONE_ID,
    closedByName: MOCK_CASE_WORKER_ONE_NAME,
    closedAt: '2026-11-20T11:00:00.000Z',
    decision: { reason: 'Producer requested to cancel.' },
    timeline: [
      {
        id: '01JBR0CANCELLEDREOPENDP01-TL04',
        action: 'state-changed',
        actionDisplayName: 'Cancelled',
        details: {
          actionId: 'cancel',
          fromStateId: 'REOPENED',
          toStateId: CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
          reason: 'Producer requested to cancel.'
        },
        performedAt: '2026-11-20T11:00:00.000Z',
        performedById: MOCK_CASE_WORKER_ONE_ID,
        performedByName: MOCK_CASE_WORKER_ONE_NAME,
        stateId: CM_CASE_STATE_CANCELLED_AFTER_REOPEN
      },
      {
        id: '01JBR0CANCELLEDREOPENDP01-TL03',
        action: 'reopened',
        actionDisplayName: 'Case reopened',
        details: {
          fromStateId: CM_CASE_STATE_ACCEPTED,
          toStateId: 'REOPENED',
          reason: 'Producer asked to cancel after acceptance.'
        },
        performedAt: '2026-11-20T10:00:00.000Z',
        performedById: MOCK_CASE_WORKER_ONE_ID,
        performedByName: MOCK_CASE_WORKER_ONE_NAME,
        stateId: 'REOPENED'
      },
      {
        id: '01JBR0CANCELLEDREOPENDP01-TL02',
        action: 'state-changed',
        actionDisplayName: 'Accepted',
        details: {
          actionId: 'accept',
          fromStateId: CM_CASE_STATE_SUBMITTED,
          toStateId: CM_CASE_STATE_ACCEPTED
        },
        performedAt: '2026-11-10T15:00:00.000Z',
        performedById: MOCK_CASE_WORKER_ONE_ID,
        performedByName: MOCK_CASE_WORKER_ONE_NAME,
        stateId: CM_CASE_STATE_ACCEPTED
      },
      createdTimelineEntry('2026-11-06T09:00:00.000Z')
    ]
  }),
  buildCsocCase({
    id: '01JBR0CLOSEDNOCHANGESCHEME01',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.ecopack.id,
    orgName: orgs.ecopack.name,
    orgReference: orgs.ecopack.reference,
    sourceSystemId: DECLARATION_ID_ECOPACK_ACCEPTED,
    stateId: CM_CASE_STATE_CLOSED_NO_CHANGE,
    isTerminal: true,
    submittedAt: '2026-11-05T09:00:00.000Z',
    closedById: MOCK_CASE_WORKER_TWO_ID,
    closedByName: MOCK_JASON_SMITH_NAME,
    closedAt: '2026-11-21T11:00:00.000Z',
    decision: { reason: 'The submission stands as accepted.' },
    timeline: [
      {
        id: '01JBR0CLOSEDNOCHANGESCHEME01-TL04',
        action: 'state-changed',
        actionDisplayName: 'Closed with no change',
        details: {
          actionId: 'close-no-change',
          fromStateId: 'REOPENED',
          toStateId: CM_CASE_STATE_CLOSED_NO_CHANGE,
          reason: 'The submission stands as accepted.'
        },
        performedAt: '2026-11-21T11:00:00.000Z',
        performedById: MOCK_CASE_WORKER_TWO_ID,
        performedByName: MOCK_JASON_SMITH_NAME,
        stateId: CM_CASE_STATE_CLOSED_NO_CHANGE
      },
      {
        id: '01JBR0CLOSEDNOCHANGESCHEME01-TL03',
        action: 'reopened',
        actionDisplayName: 'Case reopened',
        details: {
          fromStateId: CM_CASE_STATE_ACCEPTED,
          toStateId: 'REOPENED',
          reason: 'Checking the accepted submission again.'
        },
        performedAt: '2026-11-21T10:00:00.000Z',
        performedById: MOCK_CASE_WORKER_TWO_ID,
        performedByName: MOCK_JASON_SMITH_NAME,
        stateId: 'REOPENED'
      },
      {
        id: '01JBR0CLOSEDNOCHANGESCHEME01-TL02',
        action: 'state-changed',
        actionDisplayName: 'Accepted',
        details: {
          actionId: 'accept',
          fromStateId: CM_CASE_STATE_SUBMITTED,
          toStateId: CM_CASE_STATE_ACCEPTED
        },
        performedAt: '2026-11-10T16:00:00.000Z',
        performedById: MOCK_CASE_WORKER_TWO_ID,
        performedByName: MOCK_JASON_SMITH_NAME,
        stateId: CM_CASE_STATE_ACCEPTED
      },
      createdTimelineEntry('2026-11-05T09:00:00.000Z')
    ]
  }),

  ...buildCompletedOrgCases({
    acceptedEntries: completedDirectProducerAcceptedOrgs,
    cancelledEntries: completedDirectProducerCancelledOrgs,
    count: COMPLETED_DIRECT_PRODUCER_BULK_COUNT,
    producerType: PRODUCER_TYPE_DIRECT,
    idPrefix: '01JBR0COMPLETEDDP',
    startNumber: COMPLETED_DIRECT_PRODUCER_BULK_START
  }),
  ...buildCompletedOrgCases({
    acceptedEntries: completedComplianceSchemeAcceptedOrgs,
    cancelledEntries: completedComplianceSchemeCancelledOrgs,
    count: COMPLETED_COMPLIANCE_SCHEME_BULK_COUNT,
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    idPrefix: '01JBR0COMPLETEDSCHEME',
    startNumber: COMPLETED_COMPLIANCE_SCHEME_BULK_START
  }),

  ...nationCaseRecords
]
