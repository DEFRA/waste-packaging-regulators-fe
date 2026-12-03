// waste-obligations store: a read-only projection over one set of compliance records.
// It answers the detail lookup, org history and listing query; projections live
// in declaration.js, query semantics in query.js.

import { createObligationStoreQueries } from './store-queries.js'

function buildStoreIndexes(records) {
  const notSubmittedByOrgId = new Map(
    records
      .filter((record) => record.submissionStatus === 'not-submitted')
      .map((record) => [record.organisationId, record])
  )
  const listedOrganisationIds = new Set(
    records
      .filter((record) => record.submissionStatus != null)
      .map((record) => record.organisationId)
  )

  return { notSubmittedByOrgId, listedOrganisationIds }
}

// Binds the query logic to one set of compliance records. `listedOrganisationIds`
// is exposed so the organisations mock can filter its listing to the same organisations.
export function createObligationsStore(records = []) {
  const { notSubmittedByOrgId, listedOrganisationIds } =
    buildStoreIndexes(records)

  return {
    ...createObligationStoreQueries(records, notSubmittedByOrgId),
    listedOrganisationIds
  }
}
