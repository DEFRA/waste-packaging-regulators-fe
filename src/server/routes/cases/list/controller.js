import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { pageI18n } from '#server/common/helpers/i18n/translate.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { caseManagementSearchWithForbiddenRecovery } from '#server/common/helpers/case-management-search-result.js'
import { parseSearchTerm } from '#server/routes/certificatesOfCompliance/list/controller.js'
import { getCaseManagementComplianceSearchResults } from '#server/routes/certificatesOfCompliance/list/search.service.js'
import {
  DIRECT_PRODUCERS,
  PAGE_SIZE
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { fetchCasesListData } from './case-list-fetch.service.js'
import {
  readAndClearActionBanners,
  readAndClearSelectionError
} from './case-list-banners.js'
import {
  buildCasesListViewContext,
  bindCasesListLocaleUrl
} from './cases-list-view-model.js'
import {
  CASE_LIST_SEARCH_FORBIDDEN_LOG,
  mergeListErrors,
  buildSelectionErrors,
  parsePageNumber,
  rethrowOrBadRequest,
  requireSessionUserWithNation,
  validateCasesListQuery,
  TAB_UNASSIGNED
} from './cases-list-shared.js'

export {
  casesAssignToMeController,
  casesAssignToMeGetController,
  casesUnassignController,
  casesUnassignGetController
} from './cases-list-bulk-actions.js'

async function renderCasesListView(
  request,
  h,
  {
    type,
    tab,
    page,
    selectionErrorKey,
    banners,
    searchTerm = '',
    searchResult = null,
    searchErrors = null
  }
) {
  const sessionUser = requireSessionUserWithNation(request)
  const locale = getLocale(request)
  const routePrefix = getForwardedPrefix(request)
  const url = bindCasesListLocaleUrl(locale)
  const traceId = request.headers[config.get('tracing.header')]

  const { items, counts, currentPage, totalPages } = await fetchCasesListData(
    sessionUser,
    traceId,
    {
      organisationType: type,
      tab,
      page,
      pageSize: PAGE_SIZE
    }
  )

  const i18n = pageI18n(locale, 'cases.list')
  const errors = mergeListErrors(
    buildSelectionErrors(i18n, selectionErrorKey, items),
    searchErrors
  )

  return h
    .view(
      'cases/list/index',
      buildCasesListViewContext({
        sessionUser,
        locale,
        routePrefix,
        url,
        type,
        tab,
        counts,
        currentPage,
        totalPages,
        items,
        banners,
        searchTerm,
        searchResult,
        errors
      })
    )
    .header('Cache-Control', 'no-cache, no-store, must-revalidate')
}

function runCasesListSearch({
  request,
  searchTerm,
  searchErrors,
  type,
  sessionUser,
  traceId,
  locale
}) {
  if (!searchTerm || searchErrors) {
    return { searchPromise: null, hasSearchQuery: false }
  }

  return {
    hasSearchQuery: true,
    searchPromise: caseManagementSearchWithForbiddenRecovery(
      getCaseManagementComplianceSearchResults(
        type,
        searchTerm,
        sessionUser,
        traceId,
        locale
      ),
      {
        logger: request.logger,
        searchTerm,
        logMessage: CASE_LIST_SEARCH_FORBIDDEN_LOG
      }
    )
  }
}

export const casesListController = {
  validate: {
    query: validateCasesListQuery,
    failAction: rethrowOrBadRequest('Invalid request query input')
  },
  async handler(request, h) {
    const {
      type = DIRECT_PRODUCERS,
      tab = TAB_UNASSIGNED,
      page
    } = request.query
    const locale = getLocale(request)
    const i18n = pageI18n(locale, 'cases.list')
    const banners = readAndClearActionBanners(request, i18n, { type, tab })
    const selectionErrorKey = readAndClearSelectionError(request, { type, tab })
    const { searchTerm, errors: searchErrors } = parseSearchTerm(
      request.query.search,
      locale
    )
    const traceId = request.headers[config.get('tracing.header')]
    const sessionUser = getSessionUser(request)

    const { searchPromise, hasSearchQuery } = runCasesListSearch({
      request,
      searchTerm,
      searchErrors,
      type,
      sessionUser,
      traceId,
      locale
    })
    const searchResult = searchPromise ? await searchPromise : null

    return renderCasesListView(request, h, {
      type,
      tab,
      page: parsePageNumber(page),
      selectionErrorKey,
      banners,
      searchTerm,
      searchResult: hasSearchQuery ? searchResult : null,
      searchErrors
    })
  }
}
