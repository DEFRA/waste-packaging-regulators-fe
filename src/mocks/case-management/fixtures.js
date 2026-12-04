import { MOCK_DECL_HOWCO_ID, orgs } from '#mocks/identities.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockEnglishRegulatorAuditUser
} from '#mocks/mock-auth-users.js'

const BASE_SUBMITTED_AT = Date.parse('2026-11-10T10:30:00.000Z')
const DEFAULT_ASSIGNED_AT = '2026-11-12T09:15:00.000Z'

function isoHoursBefore(hoursAgo) {
  return new Date(BASE_SUBMITTED_AT - hoursAgo * 3_600_000).toISOString()
}

function createdTimelineEntry(timestamp = '2026-11-10T10:30:00.000Z') {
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

function assignedTimelineEntry({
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

function buildCsocCase({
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
    lastModifiedAt: assignedAt ?? submittedAt,
    nation,
    orgId,
    sourceSystemId,
    producerType,
    assignedToId,
    timeline: baseTimeline,
    displayData: {
      organisationName: { value: orgName, type: 'string' },
      organisationId: { value: orgReference, type: 'string' }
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

const howcoTimeline = [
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
  { org: orgs.riverdale, sourceSystemId: 'decl-riverdale-unassigned' }
]

const syntheticUnassignedDirectProducerNames = [
  'Alder Packaging Ltd',
  'Birch Containers Ltd',
  'Cedar Boxes plc',
  'Damson Paper Co',
  'Elderboard Mill Ltd',
  'Firth Plastics Ltd',
  'Gorse Timber Packaging',
  'Hawthorn Cartons Ltd',
  'Ivy Glass Packaging',
  'Juniper Fibreboard Ltd',
  'Kelso Wraps & Films',
  'Linden Cans Ltd',
  'Willow Packaging Ltd'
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
  { org: orgs.beacon, sourceSystemId: 'decl-beacon-unassigned' }
]

const syntheticUnassignedSchemeNames = [
  'Amber Compliance Scheme',
  'Beryl Recovery Collective',
  'Cobalt Producer Network',
  'Dune Circular Scheme',
  'Flint Packaging Alliance',
  'Garnet Recycling Partners',
  'Harbour Producer Collective',
  'Indigo Materials Scheme',
  'Jasper Recovery Group',
  'Kyanite Producer Scheme',
  'Quartz Compliance Scheme'
]

export const caseManagementRecords = [
  {
    id: '01JBR0UNASSIGNEDDP01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-11-10T10:30:00.000Z',
    nation: 'ENGLAND',
    orgId: orgs.howco.id,
    sourceSystemId: MOCK_DECL_HOWCO_ID,
    producerType: 'DIRECT_PRODUCER',
    assignedToId: null,
    timeline: howcoTimeline,
    displayData: {
      organisationName: { value: orgs.howco.name, type: 'string' },
      organisationId: { value: orgs.howco.reference, type: 'string' }
    }
  },
  {
    id: '01JBR0UNASSIGNEDDP02',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-11-10T10:30:00.000Z',
    nation: 'ENGLAND',
    orgId: orgs.sterling.id,
    sourceSystemId: 'decl-sterling-unassigned',
    producerType: 'DIRECT_PRODUCER',
    assignedToId: null,
    timeline: howcoTimeline,
    displayData: {
      organisationName: { value: orgs.sterling.name, type: 'string' },
      organisationId: { value: orgs.sterling.reference, type: 'string' }
    }
  },
  {
    id: '01JBR0UNASSIGNEDSCHEME01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-11-10T10:30:00.000Z',
    nation: 'ENGLAND',
    orgId: orgs.greencircle.id,
    sourceSystemId: 'decl-greencircle-unassigned',
    producerType: 'COMPLIANCE_SCHEME',
    assignedToId: null,
    timeline: howcoTimeline,
    displayData: {
      organisationName: { value: orgs.greencircle.name, type: 'string' },
      organisationId: { value: orgs.greencircle.reference, type: 'string' }
    }
  },
  {
    id: '01JBR0WALESDP01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-11-10T10:30:00.000Z',
    nation: 'WALES',
    orgId: orgs.cwmniPacio.id,
    sourceSystemId: 'decl-cwmni-wales',
    producerType: 'DIRECT_PRODUCER',
    assignedToId: null,
    timeline: howcoTimeline,
    displayData: {
      organisationName: { value: orgs.cwmniPacio.name, type: 'string' },
      organisationId: { value: orgs.cwmniPacio.reference, type: 'string' }
    }
  },
  {
    id: '01JBR0ASSIGNEDDP01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: DEFAULT_ASSIGNED_AT,
    nation: 'ENGLAND',
    orgId: orgs.pinnacle.id,
    sourceSystemId: 'decl-pinnacle-assigned',
    producerType: 'DIRECT_PRODUCER',
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-1',
    timeline: [
      assignedTimelineEntry({
        id: '01JBR0ASSIGNEDDP01-TL02',
        assigneeId: 'caseworker-1',
        assigneeName: 'Case Worker One'
      }),
      ...howcoTimeline
    ],
    displayData: {
      organisationName: { value: orgs.pinnacle.name, type: 'string' },
      organisationId: { value: orgs.pinnacle.reference, type: 'string' }
    }
  },
  {
    id: '01JBR0CANCELLEDDP01',
    caseType: 'CSoC',
    stateId: 'CANCELLED',
    isTerminal: true,
    submittedAt: '2026-11-10T10:30:00.000Z',
    lastModifiedAt: '2026-12-01T14:00:00.000Z',
    nation: 'ENGLAND',
    orgId: orgs.howco.id,
    sourceSystemId: MOCK_DECL_HOWCO_ID,
    producerType: 'DIRECT_PRODUCER',
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    decision: { reason: 'Submitted against the wrong obligation year.' },
    timeline: [
      {
        id: '01JBR0CANCELLED-TL02',
        action: 'state-changed',
        actionDisplayName: 'Cancelled',
        details: {
          actionId: 'cancel',
          fromStateId: 'SUBMITTED',
          toStateId: 'CANCELLED',
          reason: 'Submitted against the wrong obligation year.'
        },
        performedAt: '2026-12-01T14:00:00.000Z',
        performedById: 'user-regulator-1',
        performedByName: 'Alex Regulator',
        stateId: 'CANCELLED'
      },
      ...howcoTimeline
    ],
    displayData: {
      organisationName: { value: orgs.howco.name, type: 'string' },
      organisationId: { value: orgs.howco.reference, type: 'string' }
    }
  },

  // Additional unassigned DIRECT_PRODUCER cases in ENGLAND (25 total with DP01 + DP02)
  ...unassignedDirectProducerOrgs.map(({ org, sourceSystemId }, index) =>
    buildCsocCase({
      id: `01JBR0UNASSIGNEDDP${String(index + 3).padStart(2, '0')}`,
      producerType: 'DIRECT_PRODUCER',
      orgId: org.id,
      orgName: org.name,
      orgReference: org.reference ?? org.id,
      sourceSystemId,
      submittedAt: isoHoursBefore(index + 1)
    })
  ),
  ...syntheticUnassignedDirectProducerNames.map((name, index) => {
    const suffix = String(index + 13).padStart(2, '0')
    return buildCsocCase({
      id: `01JBR0UNASSIGNEDDP${suffix}`,
      producerType: 'DIRECT_PRODUCER',
      orgId: `00000000-0000-4000-9000-0000000000${suffix}`,
      orgName: name,
      orgReference: String(910100 + index),
      sourceSystemId: `decl-mock-dp-${suffix}`,
      submittedAt: isoHoursBefore(index + 11)
    })
  }),

  // Additional unassigned COMPLIANCE_SCHEME cases in ENGLAND (25 total with SCHEME01)
  ...unassignedComplianceSchemeOrgs.map(({ org, sourceSystemId }, index) =>
    buildCsocCase({
      id: `01JBR0UNASSIGNEDSCHEME${String(index + 2).padStart(2, '0')}`,
      producerType: 'COMPLIANCE_SCHEME',
      orgId: org.id,
      orgName: org.name,
      orgReference: org.reference ?? org.id,
      sourceSystemId,
      submittedAt: isoHoursBefore(index + 1)
    })
  ),
  ...syntheticUnassignedSchemeNames.map((name, index) => {
    const suffix = String(index + 15).padStart(2, '0')
    return buildCsocCase({
      id: `01JBR0UNASSIGNEDSCHEME${suffix}`,
      producerType: 'COMPLIANCE_SCHEME',
      orgId: `00000000-0000-4000-9100-0000000000${suffix}`,
      orgName: name,
      orgReference: String(250100 + index),
      sourceSystemId: `decl-mock-scheme-${suffix}`,
      submittedAt: isoHoursBefore(index + 14)
    })
  }),

  // Assigned to signed-in English mock regulator (James Walker) - DIRECT_PRODUCER (3)
  ...[
    {
      id: '01JBR0MYDP01',
      orgId: '00000000-0000-4000-9200-000000000001',
      orgName: 'Avon Corrugated Ltd',
      orgReference: '920101',
      sourceSystemId: 'decl-my-dp-01',
      submittedAt: isoHoursBefore(2),
      assignedAt: '2026-11-11T09:00:00.000Z'
    },
    {
      id: '01JBR0MYDP02',
      orgId: '00000000-0000-4000-9200-000000000002',
      orgName: 'Beacon Tinplate Co',
      orgReference: '920102',
      sourceSystemId: 'decl-my-dp-02',
      submittedAt: isoHoursBefore(4),
      assignedAt: '2026-11-11T11:30:00.000Z'
    },
    {
      id: '01JBR0MYDP03',
      orgId: '00000000-0000-4000-9200-000000000003',
      orgName: 'Cotswold Bottling Ltd',
      orgReference: '920103',
      sourceSystemId: 'decl-my-dp-03',
      submittedAt: isoHoursBefore(6),
      assignedAt: '2026-11-12T08:45:00.000Z'
    }
  ].map((spec) =>
    buildCsocCase({
      ...spec,
      producerType: 'DIRECT_PRODUCER',
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: mockEnglishRegulatorAuditUser.name,
      assignedBy: MOCK_AUTH_USER_OIDS.en
    })
  ),

  // Assigned to signed-in English mock regulator (James Walker) - COMPLIANCE_SCHEME (3)
  ...[
    {
      id: '01JBR0MYSCHEME01',
      orgId: '00000000-0000-4000-9300-000000000001',
      orgName: 'Albion Producer Scheme',
      orgReference: '260101',
      sourceSystemId: 'decl-my-scheme-01',
      submittedAt: isoHoursBefore(3),
      assignedAt: '2026-11-11T10:15:00.000Z'
    },
    {
      id: '01JBR0MYSCHEME02',
      orgId: '00000000-0000-4000-9300-000000000002',
      orgName: 'Thames Recovery Alliance',
      orgReference: '260102',
      sourceSystemId: 'decl-my-scheme-02',
      submittedAt: isoHoursBefore(5),
      assignedAt: '2026-11-11T14:20:00.000Z'
    },
    {
      id: '01JBR0MYSCHEME03',
      orgId: '00000000-0000-4000-9300-000000000003',
      orgName: 'Pennine Compliance Network',
      orgReference: '260103',
      sourceSystemId: 'decl-my-scheme-03',
      submittedAt: isoHoursBefore(7),
      assignedAt: '2026-11-12T09:30:00.000Z'
    }
  ].map((spec) =>
    buildCsocCase({
      ...spec,
      producerType: 'COMPLIANCE_SCHEME',
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: mockEnglishRegulatorAuditUser.name,
      assignedBy: MOCK_AUTH_USER_OIDS.en
    })
  ),

  // Assigned to another caseworker in ENGLAND (DIRECT_PRODUCER + COMPLIANCE_SCHEME)
  buildCsocCase({
    id: '01JBR0ASSIGNEDDP02',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.ashfield.id,
    orgName: orgs.ashfield.name,
    orgReference: orgs.ashfield.reference ?? '920201',
    sourceSystemId: 'decl-ashfield-assigned',
    submittedAt: isoHoursBefore(8),
    assignedToId: 'caseworker-2',
    assignedToName: 'Jason Smith',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-2'
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME01',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: '00000000-0000-4000-9400-000000000001',
    orgName: 'Severn Producer Group',
    orgReference: '270101',
    sourceSystemId: 'decl-assigned-scheme-01',
    submittedAt: isoHoursBefore(5),
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-1'
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME02',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: '00000000-0000-4000-9400-000000000002',
    orgName: 'Solent Recovery Scheme',
    orgReference: '270102',
    sourceSystemId: 'decl-assigned-scheme-02',
    submittedAt: isoHoursBefore(9),
    assignedToId: 'caseworker-2',
    assignedToName: 'Jason Smith',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-2'
  }),

  // Concluded COMPLIANCE_SCHEME case in ENGLAND
  buildCsocCase({
    id: '01JBR0ACCEPTEDSCHEME01',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.ecopack.id,
    orgName: orgs.ecopack.name,
    orgReference: orgs.ecopack.reference,
    sourceSystemId: 'decl-ecopack-accepted',
    stateId: 'ACCEPTED',
    isTerminal: true,
    submittedAt: '2026-11-08T09:00:00.000Z',
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    assignedAt: '2026-11-12T15:00:00.000Z',
    assignedBy: 'caseworker-1',
    timeline: [
      {
        id: '01JBR0ACCEPTEDSCHEME01-TL02',
        action: 'state-changed',
        actionDisplayName: 'Accepted',
        details: {
          actionId: 'accept',
          fromStateId: 'SUBMITTED',
          toStateId: 'ACCEPTED'
        },
        performedAt: '2026-11-12T15:00:00.000Z',
        performedById: 'caseworker-1',
        performedByName: 'Case Worker One',
        stateId: 'ACCEPTED'
      },
      createdTimelineEntry('2026-11-08T09:00:00.000Z')
    ]
  }),

  // Additional nation fixtures (WALES, SCOTLAND, N_IRELAND)
  buildCsocCase({
    id: '01JBR0WALESSCHEME01',
    nation: 'WALES',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: '00000000-0000-4000-9500-000000000001',
    orgName: 'Cymru Circular Scheme',
    orgReference: '280101',
    sourceSystemId: 'decl-cymru-scheme-01',
    submittedAt: isoHoursBefore(3)
  }),
  buildCsocCase({
    id: '01JBR0SCOTLANDDP01',
    nation: 'SCOTLAND',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.highlandPack.id,
    orgName: orgs.highlandPack.name,
    orgReference: orgs.highlandPack.reference,
    sourceSystemId: 'decl-502691',
    submittedAt: isoHoursBefore(2)
  }),
  buildCsocCase({
    id: '01JBR0SCOTLANDSCHEME01',
    nation: 'SCOTLAND',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: '00000000-0000-4000-9500-000000000002',
    orgName: 'Caledonia Producer Scheme',
    orgReference: '280102',
    sourceSystemId: 'decl-caledonia-scheme-01',
    submittedAt: isoHoursBefore(4)
  }),
  buildCsocCase({
    id: '01JBR0NIRELANDDP01',
    nation: 'N_IRELAND',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.belfastPack.id,
    orgName: orgs.belfastPack.name,
    orgReference: orgs.belfastPack.reference,
    sourceSystemId: 'decl-603714',
    submittedAt: isoHoursBefore(2)
  }),
  buildCsocCase({
    id: '01JBR0NIRELANDSCHEME01',
    nation: 'N_IRELAND',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: '00000000-0000-4000-9500-000000000003',
    orgName: 'Ulster Recovery Alliance',
    orgReference: '280103',
    sourceSystemId: 'decl-ulster-scheme-01',
    submittedAt: isoHoursBefore(4)
  })
]
