import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import {
  CM_CASE_TYPE_CSOC,
  CM_SEARCH_SORT_DATE_SUBMITTED,
  CM_SEARCH_SORT_DIR_DESC,
  CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE
} from '#server/routes/cases/common/constants.js'
import { CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE } from '#server/routes/cases/list/case-list-fetch.service.js'
import {
  registrationTypeByOrganisationType,
  searchSubmissionStatusByDeclarationStatus,
  COMPLIANCE_YEAR,
  SEARCH_RESULTS_PAGE_SIZE,
  SEARCH_STATUSES,
  SEARCH_STATUS_NOT_SUBMITTED,
  SEARCH_UNSUBMITTED_SORT
} from '../common/constants.js'
import { mapDeclarationToItem, mapUnsubmittedToItem } from './list.service.js'
import { groupSearchItemsByOrganisation } from './search-grouping.js'
import { mapCaseApiItemToSearchDisplayRow } from './case-management-search-display.js'

function mapDeclarationToSearchItem(declaration) {
  return {
    ...mapDeclarationToItem(declaration),
    submissionStatus:
      searchSubmissionStatusByDeclarationStatus[declaration.status] ??
      declaration.status
  }
}

function mapUnsubmittedToSearchItem(row) {
  return {
    ...mapUnsubmittedToItem(row),
    submissionStatus: SEARCH_STATUS_NOT_SUBMITTED
  }
}

export async function getCaseManagementComplianceSearchResults(
  organisationType,
  searchTerm,
  sessionUser,
  traceId,
  locale
) {
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden(CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE)
  }

  const producerType = CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE[organisationType]
  const api = createCaseManagementApiService({ sessionUser })
  const response = await api.searchCases(
    {
      caseType: CM_CASE_TYPE_CSOC,
      producerType,
      search: searchTerm,
      relevantYear: COMPLIANCE_YEAR,
      page: 1,
      pageSize: SEARCH_RESULTS_PAGE_SIZE,
      sort: CM_SEARCH_SORT_DATE_SUBMITTED,
      dir: CM_SEARCH_SORT_DIR_DESC
    },
    traceId
  )

  const items = (response.items ?? []).map((item) =>
    mapCaseApiItemToSearchDisplayRow(item, locale, sessionUser?.id)
  )
  const total = response.totalCount ?? items.length

  return {
    items,
    total,
    truncated: total > items.length
  }
}

// Two endpoints, because "not submitted" is not a declaration status: the
// declaration search can only return organisations that have submitted.
export async function getComplianceSearchResults(
  organisationType,
  searchTerm,
  traceId,
  country = null,
  { sessionUser, locale } = {}
) {
  if (config.get('caseManagement.enabled')) {
    return getCaseManagementComplianceSearchResults(
      organisationType,
      searchTerm,
      sessionUser,
      traceId,
      locale
    )
  }

  const obligationsApi = createWasteObligationsApiService()
  const registrationType = registrationTypeByOrganisationType[organisationType]

  const [declarationData, unsubmittedData] = await Promise.all([
    obligationsApi.listComplianceDeclarations(
      {
        // obligationYear scopes results to the compliance year the page is showing,
        // and is the prefix of the ObligationYear_Status_OrganisationRegistrationType
        // index, so without it the search cannot use that index.
        obligationYear: COMPLIANCE_YEAR,
        status: SEARCH_STATUSES,
        registrationType,
        country,
        search: searchTerm,
        sortColumn: 'DateSubmitted',
        sortDirection: 'desc',
        page: 1,
        pageSize: SEARCH_RESULTS_PAGE_SIZE
      },
      traceId
    ),
    obligationsApi.listUnsubmittedComplianceDeclarations(
      {
        obligationYear: COMPLIANCE_YEAR,
        registrationType,
        country,
        search: searchTerm,
        sort: SEARCH_UNSUBMITTED_SORT,
        page: 1,
        pageSize: SEARCH_RESULTS_PAGE_SIZE
      },
      traceId
    )
  ])

  const items = groupSearchItemsByOrganisation(
    declarationData.complianceDeclarations.map(mapDeclarationToSearchItem),
    unsubmittedData.unsubmittedOrganisations.map(mapUnsubmittedToSearchItem)
  )

  // Rows that exist, not rows rendered: a cancelled-only organisation counts two.
  const total = declarationData.total + unsubmittedData.total

  return {
    items,
    total,
    truncated: total > items.length
  }
}
