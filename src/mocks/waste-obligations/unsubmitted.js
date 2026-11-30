// Pure projection of a compliance record to the GET /compliance-declarations/unsubmitted
// row shape. No state — the store composes this over its record set.

import {
  OBLIGATION_YEAR,
  MOCK_BUSINESS_COUNTRY,
  COMPLIANCE_SCHEME
} from '#mocks/identities.js'
// The real backend materialises these two metrics from the same calculation the
// detail page runs, so the mock derives them with the very same helpers rather
// than restating the arithmetic. Crossing into the app layer from a mock is
// deliberate: test-helpers/msw/scenario.js already does it, and it is what stops
// the mock's numbers and the scenario factory's expected rows from drifting.
import { deriveRecyclingObligationsMet } from '#server/routes/certificatesOfCompliance/detail/detail-mapping.js'
import { calculateObligationCoveragePercentage } from '#server/routes/certificatesOfCompliance/common/display.js'

// Whole tonnes across every material, as the backend sums them.
export function totalObligatedTonnage(obligations) {
  return obligations.reduce(
    (sum, obligation) => sum + (obligation.tonnages?.obligated ?? 0),
    0
  )
}

// The endpoint serves materialised columns, so a row whose obligations have not
// been calculated yet reports null — "no successful calculation", which is not
// the same as a calculated zero.
function metricsFor(obligations) {
  if (!obligations?.length) {
    return {
      recyclingObligationsMet: null,
      obligationCoveragePercentage: null,
      totalObligatedTonnage: null
    }
  }

  return {
    recyclingObligationsMet: deriveRecyclingObligationsMet(obligations),
    obligationCoveragePercentage:
      calculateObligationCoveragePercentage(obligations),
    totalObligatedTonnage: totalObligatedTonnage(obligations)
  }
}

function isBlank(value) {
  return value == null || String(value).trim() === ''
}

// The waste-organisations name: for a compliance scheme, the scheme name.
function unsubmittedEndpointName(record) {
  return record.registrationType === COMPLIANCE_SCHEME
    ? (record.complianceSchemeName ?? record.organisationName)
    : record.organisationName
}

// What the not-submitted row shows: the operator, else the endpoint's name.
export function unsubmittedOrganisationName(record) {
  if (record.registrationType !== COMPLIANCE_SCHEME) {
    return record.organisationName
  }

  return isBlank(record.schemeOperatorName)
    ? unsubmittedEndpointName(record)
    : record.schemeOperatorName
}

export function toUnsubmittedOrganisation(record) {
  return {
    organisationId: record.organisationId,
    obligationYear: OBLIGATION_YEAR,
    registrationType: record.registrationType,
    businessCountry: record.businessCountry ?? MOCK_BUSINESS_COUNTRY,
    name: unsubmittedEndpointName(record),
    schemeOperatorName:
      record.registrationType === COMPLIANCE_SCHEME
        ? (record.schemeOperatorName ?? null)
        : null,
    referenceNumber: record.organisationReferenceNumber,
    ...metricsFor(record.obligations)
  }
}
