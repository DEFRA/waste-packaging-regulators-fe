import Boom from '@hapi/boom'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import {
  CM_CASE_TYPE_CSOC,
  CM_SEARCH_SORT_DATE_SUBMITTED,
  CM_SEARCH_SORT_DIR_DESC,
  CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE
} from '../common/constants.js'
import {
  COMPLIANCE_YEAR,
  SEARCH_RESULTS_PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { CASE_PRODUCER_TYPE_BY_ORGANISATION_TYPE } from './case-list-fetch.service.js'
import { mapCaseApiItemToSearchDisplayRow } from './case-management-search-display.js'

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
