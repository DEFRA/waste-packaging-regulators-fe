import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { bindLocaleUrl } from '#server/common/helpers/i18n/locale-url.js'
import { translate } from '#server/common/helpers/i18n/translate.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern,
  assertOptionalString
} from '#server/common/helpers/query-validation.js'
import { caseManagementSearchWithForbiddenRecovery } from '#server/common/helpers/case-management-search-result.js'
import {
  SEARCH_TERM_MIN_LENGTH,
  SEARCH_TERM_MAX_LENGTH,
  DIRECT_PRODUCERS,
  VALID_ORGANISATION_TYPES,
  VALID_SUBMISSION_STATUSES
} from '../common/constants.js'
import {
  cocPageI18n,
  translateSearchResultCount
} from '../common/locale-strings.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCountryCode } from '#server/common/helpers/regulator-country-code.js'
import { getCertificatesOfComplianceViewModel } from './list.service.js'
import { getComplianceSearchResults } from './search.service.js'
import { formatDate } from '../common/dates.js'

export const parseSearchTerm = (rawSearch, locale = 'en') => {
  if (rawSearch === undefined) {
    return { searchTerm: '', errors: null }
  }

  const searchTerm = rawSearch.trim().slice(0, SEARCH_TERM_MAX_LENGTH)

  if (searchTerm === '') {
    const searchError = translate(
      locale,
      'certificatesOfCompliance.list.search.error'
    )
    return {
      searchTerm: '',
      errors: {
        summary: [{ text: searchError, href: '#search' }],
        search: { text: searchError }
      }
    }
  }

  if (searchTerm.length < SEARCH_TERM_MIN_LENGTH) {
    const minLengthError = translate(
      locale,
      'certificatesOfCompliance.list.search.errorMinLength'
    )
    return {
      searchTerm,
      errors: {
        summary: [{ text: minLengthError, href: '#search' }],
        search: { text: minLengthError }
      }
    }
  }

  return { searchTerm, errors: null }
}

// The page number now reaches the API rather than being applied to an in-memory
// slice, so a junk value has to be resolved here. `?page=abc` used to slice to
// an empty array and render an empty page; unguarded it would become a 400.
export const parsePageNumber = (raw) => {
  const page = Number.parseInt(raw, 10)
  return Number.isFinite(page) && page >= 1 ? page : 1
}

const complianceListSortKey = (organisationType) =>
  `complianceListSort:${organisationType}`

export const getDefaultSortColumn = (submissionStatus, type) => {
  if (submissionStatus !== 'not-submitted') {
    return 'DateSubmitted'
  }
  if (type === DIRECT_PRODUCERS) {
    return 'PercentageMet'
  }
  return 'RecyclingObligations'
}

const VALID_SORT_COLUMNS = new Set([
  'OrganisationName',
  'OrganisationId',
  'ReferenceNumber',
  'RecyclingObligations',
  'Regulation43',
  'PercentageMet',
  'DateSubmitted'
])
const VALID_SORT_DIRECTIONS = ['asc', 'desc']
const VALID_CLEAR_SORT_VALUES = ['true', 'false']
const SORT_QUERY_PATTERN = /^([A-Za-z0-9]+)(?:\[(asc|desc)\])?$/
const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/

function parseSortQuery(rawSort) {
  if (typeof rawSort !== 'string') {
    return null
  }
  const match = SORT_QUERY_PATTERN.exec(rawSort)
  if (!match || !VALID_SORT_COLUMNS.has(match[1])) {
    return null
  }
  return {
    sortColumn: match[1],
    sortDirection: match[2] ?? 'asc'
  }
}

export function resolveSortForSubmissionStatus(
  request,
  submissionStatus,
  type
) {
  const sortStorageKey = complianceListSortKey(type)
  const storedSorts = request.yar.get(sortStorageKey) ?? {}

  if (request.query.clearSort === 'true') {
    delete storedSorts[submissionStatus]
    request.yar.set(sortStorageKey, storedSorts)
  } else {
    const parsedSort = parseSortQuery(request.query.sort)
    if (parsedSort) {
      request.yar.set(sortStorageKey, {
        ...storedSorts,
        [submissionStatus]: {
          column: parsedSort.sortColumn,
          direction: parsedSort.sortDirection
        }
      })
      return parsedSort
    }
  }

  const stored = storedSorts[submissionStatus]
  if (stored) {
    return {
      sortColumn: stored.column,
      sortDirection: stored.direction
    }
  }

  const defaultSortColumn = getDefaultSortColumn(submissionStatus, type)
  const defaultSortDirection =
    defaultSortColumn === 'DateSubmitted' ? 'desc' : 'asc'

  return {
    sortColumn: defaultSortColumn,
    sortDirection: VALID_SORT_DIRECTIONS.includes(request.query.sortDirection)
      ? request.query.sortDirection
      : defaultSortDirection
  }
}

function validateListQuery(query) {
  assertOptionalAllowedValue(query.type, VALID_ORGANISATION_TYPES, 'type')
  assertOptionalAllowedValue(query.tab, VALID_SUBMISSION_STATUSES, 'tab')
  assertOptionalPattern(query.sort, SORT_QUERY_PATTERN, 'sort', {
    allowEmpty: true
  })
  assertOptionalAllowedValue(
    query.sortDirection,
    VALID_SORT_DIRECTIONS,
    'sortDirection'
  )
  assertOptionalAllowedValue(
    query.clearSort,
    VALID_CLEAR_SORT_VALUES,
    'clearSort'
  )
  assertOptionalPattern(query.page, PAGE_QUERY_PATTERN, 'page', {
    allowEmpty: true
  })
  assertOptionalString(query.search, 'search')
  assertOptionalLang(query.lang)
  return query
}

const formatItemDate = (item, locale) => ({
  ...item,
  dateSubmitted: formatDate(item.dateSubmitted, locale)
})

function buildListViewData(
  viewModel,
  search,
  {
    locale,
    i18n,
    searchTerm,
    errors,
    type,
    submissionStatus,
    routePrefix,
    useCaseManagementSearch = false
  }
) {
  const url = bindLocaleUrl(locale)
  const errorPrefix = translate(locale, 'common.errorPrefix')
  return {
    ...viewModel,
    items: viewModel.items.map((item) => formatItemDate(item, locale)),
    locale,
    i18n,
    searchTerm,
    errors,
    isSearch: search !== null,
    searchItems: (search?.items ?? []).map((item) =>
      formatItemDate(item, locale)
    ),
    searchResultCount: search?.total ?? 0,
    searchResultLabel: translateSearchResultCount(locale, search?.total ?? 0),
    searchTruncated: search?.truncated ?? false,
    useCaseManagementSearch,
    clearSearchUrl: url(
      `${routePrefix || '/'}?type=${type}&tab=${submissionStatus}`
    ),
    pageTitle: errors ? `${errorPrefix}${viewModel.heading}` : viewModel.heading
  }
}

export const certificatesOfComplianceController = {
  validate: {
    query: validateListQuery
  },
  async handler(request, h) {
    const locale = getLocale(request)

    const {
      type = DIRECT_PRODUCERS,
      tab: submissionStatus = 'pending',
      page = '1'
    } = request.query

    const { sortColumn, sortDirection } = resolveSortForSubmissionStatus(
      request,
      submissionStatus,
      type
    )

    const { searchTerm, errors } = parseSearchTerm(request.query.search, locale)
    const traceId = request.headers[config.get('tracing.header')]
    const routePrefix = getForwardedPrefix(request)
    const sessionUser = getSessionUser(request)
    const country = getRegulatorCountryCode(sessionUser)

    if (country == null && sessionUser != null) {
      request.logger.warn(
        'Session user has no mapped nationId; obligations list will not be filtered by country'
      )
    }

    const caseManagementSearch =
      config.get('caseManagement.enabled') && Boolean(searchTerm && !errors)

    const searchPromise =
      searchTerm && !errors
        ? caseManagementSearchWithForbiddenRecovery(
            getComplianceSearchResults(type, searchTerm, traceId, country, {
              sessionUser,
              locale
            }),
            {
              logger: request.logger,
              searchTerm,
              logMessage: 'Search query returned 403 Forbidden'
            }
          )
        : null

    const [viewModel, searchResult] = await Promise.all([
      getCertificatesOfComplianceViewModel(
        type,
        submissionStatus,
        parsePageNumber(page),
        sortColumn,
        sortDirection,
        { traceId, locale, routePrefix, country }
      ),
      searchPromise
    ])

    const i18n = cocPageI18n(locale, 'list')

    return h
      .view(
        'certificatesOfCompliance/list/index',
        buildListViewData(viewModel, searchResult, {
          locale,
          i18n,
          searchTerm,
          errors,
          type,
          submissionStatus,
          routePrefix,
          useCaseManagementSearch: caseManagementSearch
        })
      )
      .header('Cache-Control', 'no-cache, no-store, must-revalidate')
  }
}
