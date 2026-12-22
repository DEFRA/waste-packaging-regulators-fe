import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import { bindLocaleUrl } from '#server/common/helpers/i18n/locale-url.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern,
  assertOptionalString
} from '#server/common/helpers/query-validation.js'
import {
  DIRECT_PRODUCERS,
  VALID_ORGANISATION_TYPES
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import {
  CASE_LIST_TABS as TABS,
  CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE
} from '../common/constants.js'
export { TAB_UNASSIGNED } from './case-list-banners.js'

export const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/
export const MAX_CASE_PAGE = 1000
export const MAX_CASE_ID_LENGTH = 128
export const MAX_BULK_ACTION_COUNT = 100

export const CASE_LIST_SEARCH_FORBIDDEN_LOG =
  'Case list search returned 403 Forbidden'

export const parsePageNumber = (raw) => {
  const page = Number.parseInt(raw, 10)
  return Number.isFinite(page) && page >= 1 ? Math.min(page, MAX_CASE_PAGE) : 1
}

export function assertSessionUserHasNation(sessionUser) {
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden(CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE)
  }
  return sessionUser
}

export function requireSessionUserWithNation(request) {
  return assertSessionUserHasNation(getSessionUser(request))
}

export function validateCasesListQuery(query) {
  validateCasesActionQuery(query)
  assertOptionalAllowedValue(query.tab, TABS, 'tab')
  assertOptionalString(query.search, 'search')
  return query
}

export function validateCasesActionQuery(query) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }
  assertOptionalAllowedValue(query.type, VALID_ORGANISATION_TYPES, 'type')
  assertOptionalPattern(query.page, PAGE_QUERY_PATTERN, 'page', {
    allowEmpty: true
  })
  assertOptionalLang(query.lang)
  return query
}

export function validateCasesActionQueryForTabs(tabs) {
  return (query) => {
    validateCasesActionQuery(query)
    assertOptionalAllowedValue(query.tab, tabs, 'tab')
    return query
  }
}

function normaliseCaseIds(rawCaseIds) {
  if (rawCaseIds == null) {
    return []
  }
  const values = Array.isArray(rawCaseIds) ? rawCaseIds : [rawCaseIds]
  return [
    ...new Set(
      values
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean)
    )
  ]
}

export function parseBulkCaseActionPayload(request, actionVerb) {
  const type = request.payload?.type || DIRECT_PRODUCERS
  if (!VALID_ORGANISATION_TYPES.includes(type)) {
    throw Boom.badRequest('Invalid type')
  }

  const rawPage = request.payload?.page
  try {
    assertOptionalPattern(rawPage, PAGE_QUERY_PATTERN, 'page', {
      allowEmpty: true
    })
  } catch {
    throw Boom.badRequest('Invalid page')
  }

  const page = parsePageNumber(rawPage)
  const caseIds = normaliseCaseIds(request.payload?.caseIds)
  if (caseIds.length > MAX_BULK_ACTION_COUNT) {
    throw Boom.badRequest(
      `Cannot ${actionVerb} more than ${MAX_BULK_ACTION_COUNT} cases at once`
    )
  }
  if (caseIds.some((id) => id.length > MAX_CASE_ID_LENGTH)) {
    throw Boom.badRequest(
      `Case IDs must be ${MAX_CASE_ID_LENGTH} characters or fewer`
    )
  }

  return { type, page, caseIds }
}

export function rethrowOrBadRequest(message) {
  return (_request, _h, err) => {
    throw err?.isBoom ? err : Boom.badRequest(message)
  }
}

export function buildCasesListRedirectUrl(
  request,
  locale,
  { type, tab, page }
) {
  const routePrefix = getForwardedPrefix(request)
  const url = bindLocaleUrl(locale)
  const params = new URLSearchParams({
    type,
    tab
  })
  if (page > 1) {
    params.set('page', String(page))
  }
  return url(`${routePrefix}/cases?${params.toString()}`)
}

export function buildSelectionErrors(i18n, selectionErrorKey, items) {
  if (!selectionErrorKey) {
    return null
  }
  const errorText = i18n.t(selectionErrorKey)
  const targetHref =
    items.length > 0 ? `#select-${items[0].caseId}` : '#case-selection-error'
  return {
    summary: [{ text: errorText, href: targetHref }],
    selection: { text: errorText }
  }
}

export function mergeListErrors(selectionErrors, searchErrors) {
  if (!selectionErrors && !searchErrors) {
    return null
  }
  if (!selectionErrors) {
    return searchErrors
  }
  if (!searchErrors) {
    return selectionErrors
  }
  return {
    summary: [...searchErrors.summary, ...selectionErrors.summary],
    search: searchErrors.search,
    selection: selectionErrors.selection
  }
}
