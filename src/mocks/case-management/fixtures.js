import { MOCK_DECL_HOWCO_ID, orgs } from '#mocks/identities.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser,
  mockNorthernIrelandRegulatorAuditUser,
  mockScottishRegulatorAuditUser,
  mockWelshRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import {
  ASHFIELD_ORGANISATION_REFERENCE,
  ASSIGNED_SUBMITTED_HOURS_AGO,
  BEACON_ORGANISATION_REFERENCE,
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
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
  MY_NATION_FIXTURE_HOURS_AGO,
  NATION_FIXTURE_HOURS_AGO,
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
  buildCsocCase,
  buildMyAssignedCase,
  buildMyAssignedOrgCases,
  buildUnassignedOrgCases,
  createdTimelineEntry,
  howcoTimeline,
  isoHoursBefore,
  unassignedTimelineEntry
} from './fixture-builders.js'

const unassignedDirectProducerOrgs = [
  { org: orgs.greenfield, sourceSystemId: 'decl-204872' },
  { org: orgs.acme, sourceSystemId: 'decl-309145' },
  { org: orgs.bluesky, sourceSystemId: 'decl-412067' },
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
  { org: orgs.nationwide, sourceSystemId: 'decl-cs-101' },
  { org: orgs.riverside, sourceSystemId: 'decl-cs-102' },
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
    sourceSystemId: 'decl-cs-cancelled'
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
    sourceSystemId: 'decl-309145',
    submittedAt: isoHoursBefore(MY_ASSIGNED_SUBMITTED_HOURS_AGO.dp02),
    assignedAt: '2026-11-11T11:30:00.000Z'
  },
  {
    id: '01JBR0MYDP03',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.bluesky,
    sourceSystemId: 'decl-412067',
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

const nationCaseSpecs = [
  {
    id: '01JBR0WALESSCHEME01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.cymruScheme.id,
    orgName: orgs.cymruScheme.name,
    orgReference: orgs.cymruScheme.reference,
    sourceSystemId: 'decl-cymru-scheme-01',
    submittedAt: isoHoursBefore(NATION_FIXTURE_HOURS_AGO.walesScheme)
  },
  {
    id: '01JBR0SCOTLANDDP01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.highlandPack.id,
    orgName: orgs.highlandPack.name,
    orgReference: orgs.highlandPack.reference,
    sourceSystemId: 'decl-502691',
    submittedAt: isoHoursBefore(NATION_FIXTURE_HOURS_AGO.scotlandDp)
  },
  {
    id: '01JBR0SCOTLANDSCHEME01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.caledoniaScheme.id,
    orgName: orgs.caledoniaScheme.name,
    orgReference: orgs.caledoniaScheme.reference,
    sourceSystemId: 'decl-caledonia-scheme-01',
    submittedAt: isoHoursBefore(NATION_FIXTURE_HOURS_AGO.scotlandScheme)
  },
  {
    id: '01JBR0NIRELANDDP01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_DIRECT,
    orgId: orgs.belfastPack.id,
    orgName: orgs.belfastPack.name,
    orgReference: orgs.belfastPack.reference,
    sourceSystemId: 'decl-603714',
    submittedAt: isoHoursBefore(NATION_FIXTURE_HOURS_AGO.ulsterDp)
  },
  {
    id: '01JBR0NIRELANDSCHEME01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    orgId: orgs.ulsterScheme.id,
    orgName: orgs.ulsterScheme.name,
    orgReference: orgs.ulsterScheme.reference,
    sourceSystemId: 'decl-ulster-scheme-01',
    submittedAt: isoHoursBefore(NATION_FIXTURE_HOURS_AGO.ulsterScheme)
  }
]

const myNationCaseSpecs = [
  {
    id: '01JBR0MYWALESDP01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.cwmniPacio,
    sourceSystemId: 'decl-cwmni-wales',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.walesDp),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.cy,
    assignedToName: mockWelshRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.cy
  },
  {
    id: '01JBR0MYWALESSCHEME01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.cymruScheme,
    sourceSystemId: 'decl-cymru-scheme-01',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.walesScheme),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.cy,
    assignedToName: mockWelshRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.cy
  },
  {
    id: '01JBR0MYSCOTLANDDP01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.highlandPack,
    sourceSystemId: 'decl-502691',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.scotlandDp),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.sct,
    assignedToName: mockScottishRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.sct
  },
  {
    id: '01JBR0MYSCOTLANDSCHEME01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.caledoniaScheme,
    sourceSystemId: 'decl-caledonia-scheme-01',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.scotlandScheme),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.sct,
    assignedToName: mockScottishRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.sct
  },
  {
    id: '01JBR0MYNIRELANDDP01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.belfastPack,
    sourceSystemId: 'decl-603714',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.ulsterDp),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.nir,
    assignedToName: mockNorthernIrelandRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.nir
  },
  {
    id: '01JBR0MYNIRELANDSCHEME01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.ulsterScheme,
    sourceSystemId: 'decl-ulster-scheme-01',
    submittedAt: isoHoursBefore(MY_NATION_FIXTURE_HOURS_AGO.ulsterScheme),
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedToId: MOCK_AUTH_USER_OIDS.nir,
    assignedToName: mockNorthernIrelandRegulatorAuditUser.name,
    assignedBy: MOCK_AUTH_USER_OIDS.nir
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
    caseType: 'CSoC',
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
          fromStateId: 'SUBMITTED',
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
      organisationName: { value: orgs.ashfield.name, type: 'string' },
      organisationId: {
        value: ASHFIELD_ORGANISATION_REFERENCE,
        type: 'string'
      }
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
    sourceSystemId: 'decl-cs-101',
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
    sourceSystemId: 'decl-cs-102',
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
          fromStateId: 'SUBMITTED',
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

  ...nationCaseSpecs.map(buildCsocCase),
  ...myNationCaseSpecs.map(buildMyAssignedCase)
]
