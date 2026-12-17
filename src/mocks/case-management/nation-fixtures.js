import { orgs } from '#mocks/identities.js'
import { CANONICAL_CANCEL_REASON_LABELS } from '#server/routes/certificatesOfCompliance/cancel/canonical-reason-labels.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockNorthernIrelandRegulatorAuditUser,
  mockScottishRegulatorAuditUser,
  mockWelshRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  COMPLETED_NATION_FIXTURE_HOURS_AGO,
  MY_NATION_FIXTURE_HOURS_AGO,
  NATION_FIXTURE_HOURS_AGO,
  PRODUCER_TYPE_COMPLIANCE_SCHEME,
  PRODUCER_TYPE_DIRECT
} from './fixture-constants.js'
import {
  DEFAULT_ASSIGNED_AT,
  buildCompletedCsocCase,
  buildCsocCase,
  buildMyAssignedCase,
  isoHoursBefore
} from './fixture-builders.js'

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

const completedNationCaseSpecs = [
  {
    id: '01JBR0WALESACCEPTED01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.cwmniPacio,
    sourceSystemId: 'decl-401583',
    stateId: CM_CASE_STATE_ACCEPTED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.accepted),
    closedAt: '2026-11-28T10:00:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.cy,
    closedByName: mockWelshRegulatorAuditUser.name
  },
  {
    id: '01JBR0WALESCANCELLED01',
    nation: 'WALES',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.cymruScheme,
    sourceSystemId: 'decl-cymru-scheme-01',
    stateId: CM_CASE_STATE_CANCELLED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.cancelled),
    closedAt: '2026-11-27T15:30:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.cy,
    closedByName: mockWelshRegulatorAuditUser.name,
    decision: {
      reason:
        CANONICAL_CANCEL_REASON_LABELS.COMPLIANCE_SCHEME_REQUESTED_TO_CANCEL
    }
  },
  {
    id: '01JBR0SCOTLANDACCEPTED01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.highlandPack,
    sourceSystemId: 'decl-502692',
    stateId: CM_CASE_STATE_ACCEPTED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.accepted),
    closedAt: '2026-11-28T11:15:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.sct,
    closedByName: mockScottishRegulatorAuditUser.name
  },
  {
    id: '01JBR0SCOTLANDCANCELLED01',
    nation: 'SCOTLAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.caledoniaScheme,
    sourceSystemId: 'decl-caledonia-scheme-01',
    stateId: CM_CASE_STATE_CANCELLED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.cancelled),
    closedAt: '2026-11-27T16:45:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.sct,
    closedByName: mockScottishRegulatorAuditUser.name,
    decision: {
      reason: CANONICAL_CANCEL_REASON_LABELS.RECYCLING_OBLIGATIONS_CHANGED
    }
  },
  {
    id: '01JBR0NIRELANDACCEPTED01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_DIRECT,
    org: orgs.belfastPack,
    sourceSystemId: 'decl-603715',
    stateId: CM_CASE_STATE_ACCEPTED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.accepted),
    closedAt: '2026-11-28T12:30:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.nir,
    closedByName: mockNorthernIrelandRegulatorAuditUser.name
  },
  {
    id: '01JBR0NIRELANDCANCELLED01',
    nation: 'N_IRELAND',
    producerType: PRODUCER_TYPE_COMPLIANCE_SCHEME,
    org: orgs.ulsterScheme,
    sourceSystemId: 'decl-ulster-scheme-01',
    stateId: CM_CASE_STATE_CANCELLED,
    submittedAt: isoHoursBefore(COMPLETED_NATION_FIXTURE_HOURS_AGO.cancelled),
    closedAt: '2026-11-27T17:00:00.000Z',
    closedById: MOCK_AUTH_USER_OIDS.nir,
    closedByName: mockNorthernIrelandRegulatorAuditUser.name,
    decision: {
      reason: CANONICAL_CANCEL_REASON_LABELS.NOT_SIGNED_BY_CORRECT_PERSON
    }
  }
]

export const nationCaseRecords = [
  ...nationCaseSpecs.map(buildCsocCase),
  ...myNationCaseSpecs.map(buildMyAssignedCase),
  ...completedNationCaseSpecs.map(buildCompletedCsocCase)
]
