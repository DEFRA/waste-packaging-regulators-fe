export {
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED
} from '#server/routes/cases/common/constants.js'

export const MOCK_CASE_WORKER_ONE_ID = 'caseworker-1'
export const MOCK_CASE_WORKER_TWO_ID = 'caseworker-2'
export const MOCK_CASE_WORKER_ONE_NAME = 'Case Worker One'
export const MOCK_JASON_SMITH_NAME = 'Jason Smith'

export const ASHFIELD_ORGANISATION_REFERENCE = '440921'
export const BEACON_ORGANISATION_REFERENCE = '221105'
export const DECLARATION_ID_DP_CANCELLED = 'decl-dp-cancelled'
export const DECLARATION_ID_CS_CANCELLED = 'decl-cs-cancelled'
export const DECLARATION_ID_ECOPACK_ACCEPTED = 'decl-ecopack-accepted'

export const PRODUCER_TYPE_DIRECT = 'DIRECT_PRODUCER'
export const PRODUCER_TYPE_COMPLIANCE_SCHEME = 'COMPLIANCE_SCHEME'

export const UNASSIGNED_DIRECT_PRODUCER_BULK_COUNT = 23
export const UNASSIGNED_DIRECT_PRODUCER_BULK_START = 3
export const UNASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT = 23
export const UNASSIGNED_COMPLIANCE_SCHEME_BULK_START = 3

export const MY_ASSIGNED_DIRECT_PRODUCER_BULK_COUNT = 22
export const MY_ASSIGNED_DIRECT_PRODUCER_BULK_START = 4
export const MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_COUNT = 22
export const MY_ASSIGNED_COMPLIANCE_SCHEME_BULK_START = 4

export const COMPLETED_DIRECT_PRODUCER_BULK_COUNT = 24
export const COMPLETED_DIRECT_PRODUCER_BULK_START = 2
export const COMPLETED_COMPLIANCE_SCHEME_BULK_COUNT = 24
export const COMPLETED_COMPLIANCE_SCHEME_BULK_START = 2

export const MY_ASSIGNED_SUBMITTED_HOURS_AGO = {
  dp01: 2,
  dp02: 4,
  dp03: 6,
  scheme01: 3,
  scheme02: 5,
  scheme03: 7
}

export const ASSIGNED_SUBMITTED_HOURS_AGO = {
  dp02: 8,
  scheme01: 5,
  scheme02: 9
}

export const NATION_FIXTURE_HOURS_AGO = {
  walesScheme: 3,
  scotlandDp: 2,
  scotlandScheme: 4,
  ulsterDp: 2,
  ulsterScheme: 4
}

export const MY_NATION_FIXTURE_HOURS_AGO = {
  walesDp: 5,
  walesScheme: 6,
  scotlandDp: 5,
  scotlandScheme: 6,
  ulsterDp: 5,
  ulsterScheme: 6
}

export const COMPLETED_NATION_FIXTURE_HOURS_AGO = {
  accepted: 12,
  cancelled: 18
}
