import {
  OBLIGATION_YEAR,
  MOCK_BUSINESS_COUNTRY,
  MOCK_STATUS_SUBMITTED,
  MOCK_STATUS_ACCEPTED
} from '#mocks/identities.js'
import { defaultObligations } from './obligation-data.js'
import { isSubmittedRecord, toDeclaration } from './declaration.js'
import { toUnsubmittedOrganisation } from './unsubmitted.js'
import {
  statusMatcherForQuery,
  recordSearchText,
  sortRecords,
  parsePositiveInt,
  parseUnsubmittedSort,
  sortUnsubmitted
} from './query.js'

export const DEFAULT_UNSUBMITTED_PAGE_SIZE = 20

function emptyUnsubmittedPage() {
  return {
    unsubmittedOrganisations: [],
    total: 0,
    page: 1,
    pageSize: DEFAULT_UNSUBMITTED_PAGE_SIZE
  }
}

function declarationMatchesQuery(record, criteria) {
  if (!criteria.matchesStatus(record)) {
    return false
  }
  if (
    criteria.registrationType != null &&
    record.registrationType !== criteria.registrationType
  ) {
    return false
  }
  if (
    criteria.country != null &&
    (record.businessCountry ?? MOCK_BUSINESS_COUNTRY) !== criteria.country
  ) {
    return false
  }
  return !(
    criteria.search && !recordSearchText(record).includes(criteria.search)
  )
}

function recordMatchesOrgAndYear(record, organisationId, obligationYear) {
  if (!isSubmittedRecord(record) || record.organisationId !== organisationId) {
    return false
  }
  if (obligationYear == null) {
    return true
  }
  return (record.obligationYear ?? OBLIGATION_YEAR) === obligationYear
}

function submittedOrganisationIds(records) {
  return new Set(
    records
      .filter(
        (record) =>
          record.declarationStatus === MOCK_STATUS_SUBMITTED ||
          record.declarationStatus === MOCK_STATUS_ACCEPTED
      )
      .map((record) => record.organisationId)
  )
}

function parseRegistrationTypes(searchParams) {
  return (searchParams.get('registrationType') ?? '')
    .split(',')
    .map((type) => type.trim())
    .filter(Boolean)
}

function shouldSkipUnsubmittedRecord(
  record,
  submittedIds,
  seen,
  requestedTypes
) {
  if (
    submittedIds.has(record.organisationId) ||
    seen.has(record.organisationId)
  ) {
    return true
  }
  return (
    requestedTypes.length > 0 &&
    !requestedTypes.includes(record.registrationType)
  )
}

function collectUnsubmittedRows(records, submittedIds, requestedTypes) {
  const seen = new Set()
  return records.reduce((rows, record) => {
    if (
      shouldSkipUnsubmittedRecord(record, submittedIds, seen, requestedTypes)
    ) {
      return rows
    }
    seen.add(record.organisationId)
    rows.push(toUnsubmittedOrganisation(record))
    return rows
  }, [])
}

function filterUnsubmittedByCountryAndSearch(rows, country, search) {
  let filtered = rows
  if (country != null) {
    filtered = filtered.filter((row) => row.businessCountry === country)
  }
  if (search) {
    filtered = filtered.filter((row) =>
      [row.name, row.schemeOperatorName, row.referenceNumber]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search)
    )
  }
  return filtered
}

function paginateUnsubmittedRows(rows, searchParams) {
  const total = rows.length
  const page = parsePositiveInt(searchParams.get('page'), 1)
  const pageSize = parsePositiveInt(
    searchParams.get('pageSize'),
    DEFAULT_UNSUBMITTED_PAGE_SIZE
  )
  const start = (page - 1) * pageSize

  return {
    unsubmittedOrganisations: rows.slice(start, start + pageSize),
    total,
    page,
    pageSize
  }
}

export function createObligationStoreQueries(records, notSubmittedByOrgId) {
  const recordByDeclarationId = new Map(
    records
      .filter(isSubmittedRecord)
      .map((record) => [record.declarationId, record])
  )

  function getDeclarationById(id) {
    const record = recordByDeclarationId.get(id)
    return record ? toDeclaration(record) : null
  }

  function declarationsForOrganisation(organisationId, obligationYear = null) {
    return records
      .filter((record) =>
        recordMatchesOrgAndYear(record, organisationId, obligationYear)
      )
      .map((record) => toDeclaration(record))
      .toSorted((a, b) => new Date(b.updated) - new Date(a.updated))
  }

  function obligationsForOrganisation(organisationId) {
    const record = notSubmittedByOrgId.get(organisationId)
    return {
      organisationId,
      obligationYear: OBLIGATION_YEAR,
      obligations: record ? record.obligations : defaultObligations
    }
  }

  function queryDeclarations(searchParams) {
    const criteria = {
      matchesStatus: statusMatcherForQuery(searchParams.get('status')),
      registrationType: searchParams.get('registrationType'),
      country: searchParams.get('country'),
      search: searchParams.get('search')?.trim().toLowerCase()
    }

    const matched = sortRecords(
      records.filter((record) => declarationMatchesQuery(record, criteria)),
      searchParams.get('sort')
    )

    const total = matched.length
    const page = parsePositiveInt(searchParams.get('page'), 1)
    const pageSize = parsePositiveInt(searchParams.get('pageSize'), total || 1)
    const start = (page - 1) * pageSize

    return {
      complianceDeclarations: matched
        .slice(start, start + pageSize)
        .map(toDeclaration),
      total,
      page,
      pageSize
    }
  }

  function queryUnsubmitted(searchParams) {
    const obligationYear = searchParams.get('obligationYear')
    if (obligationYear != null && Number(obligationYear) !== OBLIGATION_YEAR) {
      return emptyUnsubmittedPage()
    }

    const requestedTypes = parseRegistrationTypes(searchParams)
    const country = searchParams.get('country')
    const search = searchParams.get('search')?.trim().toLowerCase()

    let rows = collectUnsubmittedRows(
      records,
      submittedOrganisationIds(records),
      requestedTypes
    )
    rows = filterUnsubmittedByCountryAndSearch(rows, country, search)
    rows = sortUnsubmitted(rows, parseUnsubmittedSort(searchParams.get('sort')))

    return paginateUnsubmittedRows(rows, searchParams)
  }

  return {
    getDeclarationById,
    declarationsForOrganisation,
    obligationsForOrganisation,
    queryDeclarations,
    queryUnsubmitted
  }
}
