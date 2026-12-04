import { MOCK_DECL_HOWCO_ID, orgs } from '#mocks/identities.js'
import {
  DEFAULT_ASSIGNED_AT,
  assignedTimelineEntry,
  buildCsocCase,
  buildMyAssignedCase,
  buildUnassignedOrgCases,
  createdTimelineEntry,
  howcoTimeline,
  isoHoursBefore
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
    orgReference: '440921',
    sourceSystemId: 'decl-dp-cancelled'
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
    orgReference: '221105',
    sourceSystemId: 'decl-cs-cancelled'
  }
]

const myAssignedCaseSpecs = [
  {
    id: '01JBR0MYDP01',
    producerType: 'DIRECT_PRODUCER',
    org: orgs.greenfield,
    sourceSystemId: 'decl-204872',
    submittedAt: isoHoursBefore(2),
    assignedAt: '2026-11-11T09:00:00.000Z'
  },
  {
    id: '01JBR0MYDP02',
    producerType: 'DIRECT_PRODUCER',
    org: orgs.acme,
    sourceSystemId: 'decl-309145',
    submittedAt: isoHoursBefore(4),
    assignedAt: '2026-11-11T11:30:00.000Z'
  },
  {
    id: '01JBR0MYDP03',
    producerType: 'DIRECT_PRODUCER',
    org: orgs.bluesky,
    sourceSystemId: 'decl-412067',
    submittedAt: isoHoursBefore(6),
    assignedAt: '2026-11-12T08:45:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME01',
    producerType: 'COMPLIANCE_SCHEME',
    org: orgs.ecopack,
    sourceSystemId: 'decl-cs-001',
    submittedAt: isoHoursBefore(3),
    assignedAt: '2026-11-11T10:15:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME02',
    producerType: 'COMPLIANCE_SCHEME',
    org: orgs.kestrel,
    sourceSystemId: 'decl-cs-003',
    submittedAt: isoHoursBefore(5),
    assignedAt: '2026-11-11T14:20:00.000Z'
  },
  {
    id: '01JBR0MYSCHEME03',
    producerType: 'COMPLIANCE_SCHEME',
    org: orgs.larchwood,
    sourceSystemId: 'decl-cs-004',
    submittedAt: isoHoursBefore(7),
    assignedAt: '2026-11-12T09:30:00.000Z'
  }
]

const nationCaseSpecs = [
  {
    id: '01JBR0WALESSCHEME01',
    nation: 'WALES',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.cymruScheme.id,
    orgName: orgs.cymruScheme.name,
    orgReference: orgs.cymruScheme.reference,
    sourceSystemId: 'decl-cymru-scheme-01',
    submittedAt: isoHoursBefore(3)
  },
  {
    id: '01JBR0SCOTLANDDP01',
    nation: 'SCOTLAND',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.highlandPack.id,
    orgName: orgs.highlandPack.name,
    orgReference: orgs.highlandPack.reference,
    sourceSystemId: 'decl-502691',
    submittedAt: isoHoursBefore(2)
  },
  {
    id: '01JBR0SCOTLANDSCHEME01',
    nation: 'SCOTLAND',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.caledoniaScheme.id,
    orgName: orgs.caledoniaScheme.name,
    orgReference: orgs.caledoniaScheme.reference,
    sourceSystemId: 'decl-caledonia-scheme-01',
    submittedAt: isoHoursBefore(4)
  },
  {
    id: '01JBR0NIRELANDDP01',
    nation: 'N_IRELAND',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.belfastPack.id,
    orgName: orgs.belfastPack.name,
    orgReference: orgs.belfastPack.reference,
    sourceSystemId: 'decl-603714',
    submittedAt: isoHoursBefore(2)
  },
  {
    id: '01JBR0NIRELANDSCHEME01',
    nation: 'N_IRELAND',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.ulsterScheme.id,
    orgName: orgs.ulsterScheme.name,
    orgReference: orgs.ulsterScheme.reference,
    sourceSystemId: 'decl-ulster-scheme-01',
    submittedAt: isoHoursBefore(4)
  }
]

export const caseManagementRecords = [
  buildCsocCase({
    id: '01JBR0UNASSIGNEDDP01',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.howco.id,
    orgName: orgs.howco.name,
    orgReference: orgs.howco.reference,
    sourceSystemId: MOCK_DECL_HOWCO_ID,
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0UNASSIGNEDDP02',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.sterling.id,
    orgName: orgs.sterling.name,
    orgReference: orgs.sterling.reference,
    sourceSystemId: 'decl-sterling-unassigned',
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0UNASSIGNEDSCHEME01',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.greencircle.id,
    orgName: orgs.greencircle.name,
    orgReference: orgs.greencircle.reference,
    sourceSystemId: 'decl-greencircle-unassigned',
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0WALESDP01',
    nation: 'WALES',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.cwmniPacio.id,
    orgName: orgs.cwmniPacio.name,
    orgReference: orgs.cwmniPacio.reference,
    sourceSystemId: 'decl-cwmni-wales',
    timeline: howcoTimeline
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDDP01',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.pinnacle.id,
    orgName: orgs.pinnacle.name,
    orgReference: orgs.pinnacle.reference,
    sourceSystemId: 'decl-pinnacle-assigned',
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    assignedBy: 'caseworker-1',
    timeline: [
      assignedTimelineEntry({
        id: '01JBR0ASSIGNEDDP01-TL02',
        assigneeId: 'caseworker-1',
        assigneeName: 'Case Worker One'
      }),
      ...howcoTimeline
    ]
  }),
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

  // Additional unassigned DIRECT_PRODUCER & COMPLIANCE_SCHEME cases (25 each in ENGLAND)
  ...buildUnassignedOrgCases({
    entries: unassignedDirectProducerOrgs,
    count: 23,
    producerType: 'DIRECT_PRODUCER',
    idPrefix: '01JBR0UNASSIGNEDDP',
    startNumber: 3
  }),
  ...buildUnassignedOrgCases({
    entries: unassignedComplianceSchemeOrgs,
    count: 24,
    producerType: 'COMPLIANCE_SCHEME',
    idPrefix: '01JBR0UNASSIGNEDSCHEME',
    startNumber: 2
  }),

  // Assigned to signed-in English mock regulator (James Walker)
  ...myAssignedCaseSpecs.map(buildMyAssignedCase),

  // Assigned to another caseworker in ENGLAND
  buildCsocCase({
    id: '01JBR0ASSIGNEDDP02',
    producerType: 'DIRECT_PRODUCER',
    orgId: orgs.ashfield.id,
    orgName: orgs.ashfield.name,
    orgReference: orgs.ashfield.reference ?? '440921',
    sourceSystemId: 'decl-dp-cancelled',
    submittedAt: isoHoursBefore(8),
    assignedToId: 'caseworker-2',
    assignedToName: 'Jason Smith',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-2'
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME01',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.nationwide.id,
    orgName: orgs.nationwide.name,
    orgReference: orgs.nationwide.reference,
    sourceSystemId: 'decl-cs-101',
    submittedAt: isoHoursBefore(5),
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    assignedAt: DEFAULT_ASSIGNED_AT,
    assignedBy: 'caseworker-1'
  }),
  buildCsocCase({
    id: '01JBR0ASSIGNEDSCHEME02',
    producerType: 'COMPLIANCE_SCHEME',
    orgId: orgs.riverside.id,
    orgName: orgs.riverside.name,
    orgReference: orgs.riverside.reference,
    sourceSystemId: 'decl-cs-102',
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
  ...nationCaseSpecs.map(buildCsocCase)
]
