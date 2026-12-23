import { config } from '#config/config.js'
import { bindLocaleUrl } from '#server/common/helpers/i18n/locale-url.js'
import { pageI18n, translate } from '#server/common/helpers/i18n/translate.js'
import {
  cocPageI18n,
  translateSearchResultCount
} from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import {
  COMPLIANCE_SCHEMES,
  COMPLIANCE_YEAR
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { formatDate } from '#server/routes/certificatesOfCompliance/common/dates.js'
import {
  CASE_LIST_TABS as TABS,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
  CM_SUBMISSION_STATUS_BY_STATE
} from '../common/constants.js'
import {
  pluralise,
  TAB_ASSIGNED_TO_ME,
  TAB_ASSIGNED_TO_TEAM,
  TAB_UNASSIGNED
} from './case-list-banners.js'
import { DEFAULT_SORT_BY_TAB, formatCaseSortQuery } from './case-list-sort.js'
import { createActorToken } from './pending-action.js'

const NON_SELECTABLE_STATES = new Set([
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN
])

export function casesListI18nKeyPrefix(organisationType) {
  return organisationType === COMPLIANCE_SCHEMES ? 'schemeList.' : ''
}

export function buildCasesListTypeUrl(
  url,
  routePrefix,
  type,
  extraParams = {}
) {
  const params = new URLSearchParams({ type, ...extraParams })
  return url(`${routePrefix}/cases?${params.toString()}`)
}

export function buildBulkActionUrl(
  routePrefix,
  url,
  { tab, type, page, sort }
) {
  const params = new URLSearchParams({ type })
  let actionPath
  switch (tab) {
    case TAB_UNASSIGNED:
      actionPath = '/cases/assign-to-me'
      break
    case TAB_ASSIGNED_TO_ME:
    case TAB_ASSIGNED_TO_TEAM:
      actionPath = '/cases/unassign'
      params.set('tab', tab)
      break
    default:
      return null
  }
  if (sort) {
    params.set('sort', formatCaseSortQuery(sort))
  }
  if (page > 1) {
    params.set('page', String(page))
  }
  return url(`${routePrefix}${actionPath}?${params.toString()}`)
}

function formatSearchItemDates(items, locale) {
  return items.map((item) => ({
    ...item,
    dateSubmitted: formatDate(item.dateSubmitted, locale)
  }))
}

function mapCaseRowsForView(items, locale) {
  return items.map((item) => ({
    ...item,
    isSelectable: !NON_SELECTABLE_STATES.has(
      String(item.submissionStatus).toUpperCase()
    ),
    dateSubmitted: formatDate(item.dateSubmitted, locale),
    submissionStatus:
      CM_SUBMISSION_STATUS_BY_STATE[item.submissionStatus] ??
      item.submissionStatus
  }))
}

function buildCasesListTabs({ i18n, url, routePrefix, type, tab, counts }) {
  return TABS.map((id) => ({
    id,
    text: i18n.t(`tabs.${id}`, { count: counts[id] }),
    href: buildCasesListTypeUrl(url, routePrefix, type, { tab: id }),
    current: id === tab
  }))
}

// `sort` is the order the list is shown in, including the tab's default;
// `chosenSort` is only what the regulator picked, so the default stays out of
// the page links and the form.
function buildListNavigation(
  url,
  { routePrefix, type, tab, chosenSort, currentPage, totalPages }
) {
  const sort = chosenSort ?? DEFAULT_SORT_BY_TAB[tab]
  const tabListPath = `${routePrefix}/cases?type=${type}&tab=${tab}`
  const sortQuery = formatCaseSortQuery(chosenSort)
  const paginationPath = sortQuery
    ? `${tabListPath}&sort=${sortQuery}`
    : tabListPath
  return {
    pagination: {
      currentPage,
      totalPages,
      baseUrl: url(paginationPath)
    },
    sort: {
      column: sort.column,
      direction: sort.direction,
      baseUrl: url(tabListPath)
    },
    sortQuery
  }
}

function buildCasesListSearchFields({
  locale,
  searchResult,
  isSearch,
  searchTerm,
  searchListI18n
}) {
  return {
    searchTerm,
    isSearch,
    searchListI18n,
    searchItems: formatSearchItemDates(searchResult?.items ?? [], locale),
    searchResultCount: searchResult?.total ?? 0,
    searchResultLabel: translateSearchResultCount(
      locale,
      searchResult?.total ?? 0
    ),
    searchTruncated: searchResult?.truncated ?? false,
    useCaseManagementSearch: isSearch
  }
}

export function buildCasesListViewContext({
  sessionUser,
  locale,
  routePrefix,
  url,
  type,
  tab,
  chosenSort,
  counts,
  currentPage,
  totalPages,
  items,
  banners,
  searchTerm,
  searchResult,
  errors
}) {
  const i18n = pageI18n(locale, 'cases.list')
  const heading = i18n.t('heading')
  const errorPrefix = translate(locale, 'common.errorPrefix').trim()
  const pageTitle = errors ? `${errorPrefix} ${heading}` : heading
  const isSearch = searchResult !== null
  const i18nKeyPrefix = casesListI18nKeyPrefix(type)
  const bulkActionUrl = buildBulkActionUrl(routePrefix, url, {
    tab,
    type,
    page: currentPage,
    sort: chosenSort
  })
  const viewItems = mapCaseRowsForView(items, locale)

  return {
    pageTitle,
    heading,
    complianceYear: String(COMPLIANCE_YEAR),
    locale,
    i18n,
    routePrefix,
    organisationType: type,
    activeTab: tab,
    showAssignButton: config.get('caseManagement.assignEnabled'),
    bulkActionUrl,
    actorToken: bulkActionUrl ? createActorToken(sessionUser.id) : null,
    errors,
    banners,
    tabs: buildCasesListTabs({ i18n, url, routePrefix, type, tab, counts }),
    tabCount: counts[tab],
    tabSummaryText: pluralise(
      i18n,
      `${i18nKeyPrefix}tabSummary.${tab}`,
      counts[tab]
    ),
    emptyTabMessage: i18n.t(`${i18nKeyPrefix}emptyTab.${tab}`),
    ...buildListNavigation(url, {
      routePrefix,
      type,
      tab,
      chosenSort,
      currentPage,
      totalPages
    }),
    items: viewItems,
    hasSelectableItems: viewItems.some((item) => item.isSelectable),
    clearSearchUrl: buildCasesListTypeUrl(url, routePrefix, type, { tab }),
    ...buildCasesListSearchFields({
      locale,
      searchResult,
      isSearch,
      searchTerm,
      searchListI18n: cocPageI18n(locale, 'list')
    })
  }
}

export function bindCasesListLocaleUrl(locale) {
  return bindLocaleUrl(locale)
}
