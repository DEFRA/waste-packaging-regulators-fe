import { MOCK_DECL_HOWCO_ID, orgs } from '#mocks/identities.js'

const submittedAt = '2026-11-10T10:30:00.000Z'

const howcoTimeline = [
  {
    id: '01JBR0HOWCO-TIMELINE02',
    action: 'case-created',
    actionDisplayName: 'Case created',
    details: { caseType: 'CSoC', stateId: 'SUBMITTED' },
    performedAt: submittedAt,
    performedById: 'service:case-intake-processor',
    performedByName: 'case-intake-processor',
    stateId: 'SUBMITTED'
  }
]

export const caseManagementRecords = [
  {
    id: '01JBR0UNASSIGNEDDP01',
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt,
    lastModifiedAt: submittedAt,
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
    submittedAt,
    lastModifiedAt: submittedAt,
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
    submittedAt,
    lastModifiedAt: submittedAt,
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
    submittedAt,
    lastModifiedAt: submittedAt,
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
    submittedAt,
    lastModifiedAt: submittedAt,
    nation: 'ENGLAND',
    orgId: orgs.pinnacle.id,
    sourceSystemId: 'decl-pinnacle-assigned',
    producerType: 'DIRECT_PRODUCER',
    assignedToId: 'caseworker-1',
    assignedToName: 'Case Worker One',
    timeline: howcoTimeline,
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
    submittedAt,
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
  }
]
