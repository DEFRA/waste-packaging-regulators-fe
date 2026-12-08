import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import {
  bindLocaleUrl,
  redirectWithLocale
} from '#server/common/helpers/i18n/locale-url.js'
import { pageI18n, translate } from '#server/common/helpers/i18n/translate.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern
} from '#server/common/helpers/query-validation.js'
import {
  COMPLIANCE_SCHEMES,
  COMPLIANCE_YEAR,
  DIRECT_PRODUCERS,
  PAGE_SIZE,
  VALID_ORGANISATION_TYPES
} from '#server/routes/certificatesOfCompliance/common/constants.js'
import { formatDate } from '#server/routes/certificatesOfCompliance/common/dates.js'
import {
  assignCsocCasesToMe,
  fetchCasesListData
} from './case-list-fetch.service.js'

const TABS = ['unassigned', 'assigned-to-me', 'assigned-to-team', 'completed']
const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/
const CASES_ASSIGN_RESULT_SESSION_KEY = 'cases-assign-result'
const CASES_ASSIGN_ERROR_SESSION_KEY = 'cases-assign-error'
const MAX_CASE_PAGE = 1000
const MAX_CASE_ID_LENGTH = 128
const MAX_BULK_ASSIGN_COUNT = 100

// Case Management CSoC states, shown with the certificate statuses the
// submission-status tag already renders.
const SUBMISSION_STATUS_BY_STATE = {
  SUBMITTED: 'Pending',
  ACCEPTED: 'Accepted',
  CANCELLED: 'Cancelled'
}

const parsePageNumber = (raw) => {
  const page = Number.parseInt(raw, 10)
  return Number.isFinite(page) && page >= 1 ? Math.min(page, MAX_CASE_PAGE) : 1
}

function requireSessionUserWithNation(request) {
  const sessionUser = getSessionUser(request)
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden('Session user has no mapped Case Management nation')
  }
  return sessionUser
}

function pluralise(i18n, baseKey, count) {
  return i18n.t(`${baseKey}.${count === 1 ? 'one' : 'other'}`, { count })
}

function casesListI18nKeyPrefix(organisationType) {
  return organisationType === COMPLIANCE_SCHEMES ? 'schemeList.' : ''
}

function buildUnassignedRedirectUrl(request, locale, type, page) {
  const routePrefix = getForwardedPrefix(request)
  const url = bindLocaleUrl(locale)
  const params = new URLSearchParams({
    type,
    tab: 'unassigned'
  })
  if (page > 1) {
    params.set('page', String(page))
  }
  return url(`${routePrefix}/cases?${params.toString()}`)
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

function readAndClearAssignBanners(request, i18n, { type, tab }) {
  const assignResult = request.yar.get(CASES_ASSIGN_RESULT_SESSION_KEY)
  if (tab !== 'unassigned' || assignResult?.type !== type) {
    return null
  }
  request.yar.clear(CASES_ASSIGN_RESULT_SESSION_KEY)

  const {
    assignedCount = 0,
    alreadyAssignedCount = 0,
    otherFailedCount = 0
  } = assignResult

  const success =
    assignedCount > 0
      ? pluralise(i18n, 'banners.assigned', assignedCount)
      : null

  const failures = []
  if (alreadyAssignedCount > 0) {
    failures.push(
      pluralise(i18n, 'banners.alreadyAssigned', alreadyAssignedCount)
    )
  }
  if (otherFailedCount > 0) {
    failures.push(pluralise(i18n, 'banners.failedOther', otherFailedCount))
  }

  return success || failures.length > 0 ? { success, failures } : null
}

function readAndClearSelectionError(request, { type, tab }) {
  const assignError = request.yar.get(CASES_ASSIGN_ERROR_SESSION_KEY)
  if (tab !== 'unassigned' || assignError?.type !== type) {
    return false
  }
  request.yar.clear(CASES_ASSIGN_ERROR_SESSION_KEY)
  return true
}

function validateCasesListQuery(query) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }
  assertOptionalAllowedValue(query.type, VALID_ORGANISATION_TYPES, 'type')
  assertOptionalAllowedValue(query.tab, TABS, 'tab')
  assertOptionalPattern(query.page, PAGE_QUERY_PATTERN, 'page', {
    allowEmpty: true
  })
  assertOptionalLang(query.lang)
  return query
}

function validateCasesAssignQuery(query) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }
  assertOptionalLang(query.lang)
  return query
}

function rethrowOrBadRequest(message) {
  return (_request, _h, err) => {
    throw err?.isBoom ? err : Boom.badRequest(message)
  }
}

async function renderCasesListView(
  request,
  h,
  { type, tab, page, hasSelectionError, banners }
) {
  const sessionUser = requireSessionUserWithNation(request)

  const locale = getLocale(request)
  const routePrefix = getForwardedPrefix(request)
  const url = bindLocaleUrl(locale)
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
  let errors = null
  if (hasSelectionError) {
    const errorText = i18n.t('errors.selectSubmission')
    const targetHref =
      items.length > 0 ? `#select-${items[0].caseId}` : '#case-selection-error'
    errors = {
      summary: [{ text: errorText, href: targetHref }],
      selection: { text: errorText }
    }
  }

  const heading = i18n.t('heading')
  const errorPrefix = translate(locale, 'common.errorPrefix').trim()
  const pageTitle = errors ? `${errorPrefix} ${heading}` : heading
  const i18nKeyPrefix = casesListI18nKeyPrefix(type)

  return h
    .view('cases/list/index', {
      pageTitle,
      heading,
      complianceYear: String(COMPLIANCE_YEAR),
      locale,
      i18n,
      routePrefix,
      organisationType: type,
      activeTab: tab,
      errors,
      banners,
      tabs: TABS.map((id) => ({
        id,
        text: i18n.t(`tabs.${id}`, { count: counts[id] }),
        href: url(`${routePrefix}/cases?type=${type}&tab=${id}`),
        current: id === tab
      })),
      tabCount: counts[tab],
      tabSummaryText: pluralise(
        i18n,
        `${i18nKeyPrefix}tabSummary.${tab}`,
        counts[tab]
      ),
      emptyTabMessage: i18n.t(`${i18nKeyPrefix}emptyTab.${tab}`),
      pagination: {
        currentPage,
        totalPages,
        baseUrl: url(`${routePrefix}/cases?type=${type}&tab=${tab}`)
      },
      items: items.map((item) => ({
        ...item,
        dateSubmitted: formatDate(item.dateSubmitted, locale),
        submissionStatus:
          SUBMISSION_STATUS_BY_STATE[item.submissionStatus] ??
          item.submissionStatus
      }))
    })
    .header('Cache-Control', 'no-cache, no-store, must-revalidate')
}

export const casesListController = {
  validate: {
    query: validateCasesListQuery,
    failAction: rethrowOrBadRequest('Invalid request query input')
  },
  async handler(request, h) {
    const { type = DIRECT_PRODUCERS, tab = 'unassigned', page } = request.query
    const locale = getLocale(request)
    const i18n = pageI18n(locale, 'cases.list')
    const banners = readAndClearAssignBanners(request, i18n, { type, tab })
    const hasSelectionError = readAndClearSelectionError(request, { type, tab })

    return renderCasesListView(request, h, {
      type,
      tab,
      page: parsePageNumber(page),
      hasSelectionError,
      banners
    })
  }
}

export const casesAssignToMeGetController = {
  validate: {
    query: validateCasesAssignQuery,
    failAction: rethrowOrBadRequest('Invalid request query input')
  },
  handler(request, h) {
    requireSessionUserWithNation(request)
    return redirectWithLocale(h, request, '/cases')
  }
}

export const casesAssignToMeController = {
  validate: {
    query: validateCasesAssignQuery,
    failAction: rethrowOrBadRequest('Invalid request input')
  },
  async handler(request, h) {
    const sessionUser = requireSessionUserWithNation(request)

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
    if (caseIds.length > MAX_BULK_ASSIGN_COUNT) {
      throw Boom.badRequest(
        `Cannot assign more than ${MAX_BULK_ASSIGN_COUNT} cases at once`
      )
    }
    if (caseIds.some((id) => id.length > MAX_CASE_ID_LENGTH)) {
      throw Boom.badRequest(
        `Case IDs must be ${MAX_CASE_ID_LENGTH} characters or fewer`
      )
    }

    const locale = getLocale(request)

    if (caseIds.length === 0) {
      request.yar.set(CASES_ASSIGN_ERROR_SESSION_KEY, { type })
      return h.redirect(buildUnassignedRedirectUrl(request, locale, type, page))
    }

    const traceId = request.headers[config.get('tracing.header')]
    const { assigned, failed } = await assignCsocCasesToMe(
      sessionUser,
      traceId,
      caseIds
    )

    const alreadyAssignedCount = failed.filter(
      (item) => item.reason === 'already_assigned'
    ).length

    request.yar.set(CASES_ASSIGN_RESULT_SESSION_KEY, {
      type,
      assignedCount: assigned.length,
      alreadyAssignedCount,
      otherFailedCount: failed.length - alreadyAssignedCount
    })

    return h.redirect(buildUnassignedRedirectUrl(request, locale, type, page))
  }
}
