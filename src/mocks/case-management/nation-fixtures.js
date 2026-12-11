import { orgs } from '#mocks/identities.js'
import {
  MOCK_AUTH_USER_OIDS,
  mockNorthernIrelandRegulatorAuditUser,
  mockScottishRegulatorAuditUser,
  mockWelshRegulatorAuditUser
} from '#mocks/mock-auth-users.js'
import {
  MY_NATION_FIXTURE_HOURS_AGO,
  NATION_FIXTURE_HOURS_AGO,
  PRODUCER_TYPE_COMPLIANCE_SCHEME,
  PRODUCER_TYPE_DIRECT
} from './fixture-constants.js'
import {
  DEFAULT_ASSIGNED_AT,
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

export const nationCaseRecords = [
  ...nationCaseSpecs.map(buildCsocCase),
  ...myNationCaseSpecs.map(buildMyAssignedCase)
]
