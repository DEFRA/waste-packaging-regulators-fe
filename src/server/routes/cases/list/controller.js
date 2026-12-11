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
import { CM_SUBMISSION_STATUS_BY_STATE } from '../common/constants.js'
import {
  assignCsocCasesToMe,
  fetchCasesListData,
  unassignCsocCases
} from './case-list-fetch.service.js'

const TAB_UNASSIGNED = 'unassigned'
const TAB_ASSIGNED_TO_ME = 'assigned-to-me'
const TABS = [
  TAB_UNASSIGNED,
  TAB_ASSIGNED_TO_ME,
  'assigned-to-team',
  'completed'
]
const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/
const CASES_ASSIGN_RESULT_SESSION_KEY = 'cases-assign-result'
const CASES_ASSIGN_ERROR_SESSION_KEY = 'cases-assign-error'
const CASES_UNASSIGN_RESULT_SESSION_KEY = 'cases-unassign-result'
const CASES_UNASSIGN_ERROR_SESSION_KEY = 'cases-unassign-error'
const SELECTION_ERROR_BY_TAB = {
  [TAB_UNASSIGNED]: {
    sessionKey: CASES_ASSIGN_ERROR_SESSION_KEY,
    errorKey: 'errors.selectSubmission'
  },
  [TAB_ASSIGNED_TO_ME]: {
    sessionKey: CASES_UNASSIGN_ERROR_SESSION_KEY,
    errorKey: 'errors.selectSubmissionToUnassign'
  }
}
const MAX_CASE_PAGE = 1000
const MAX_CASE_ID_LENGTH = 128
const MAX_BULK_ACTION_COUNT = 100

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

function buildCasesListRedirectUrl(request, locale, { type, tab, page }) {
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

function readAndClearAssignBanners(request, i18n, type) {
  const assignResult = request.yar.get(CASES_ASSIGN_RESULT_SESSION_KEY)
  if (assignResult?.type !== type) {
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

function readAndClearUnassignBanners(request, i18n, type) {
  const unassignResult = request.yar.get(CASES_UNASSIGN_RESULT_SESSION_KEY)
  if (unassignResult?.type !== type) {
    return null
  }
  request.yar.clear(CASES_UNASSIGN_RESULT_SESSION_KEY)

  const { unassignedCount = 0, failedCount = 0 } = unassignResult
  const success =
    unassignedCount > 0
      ? pluralise(i18n, 'banners.unassigned', unassignedCount)
      : null
  const failures =
    failedCount > 0
      ? [pluralise(i18n, 'banners.unassignFailed', failedCount)]
      : []

  return success || failures.length > 0 ? { success, failures } : null
}

function readAndClearActionBanners(request, i18n, { type, tab }) {
  if (tab === TAB_UNASSIGNED) {
    return readAndClearAssignBanners(request, i18n, type)
  }

  if (tab === TAB_ASSIGNED_TO_ME) {
    return readAndClearUnassignBanners(request, i18n, type)
  }

  return null
}

function readAndClearSelectionError(request, { type, tab }) {
  const configForTab = SELECTION_ERROR_BY_TAB[tab]
  if (!configForTab) {
    return null
  }

  const storedError = request.yar.get(configForTab.sessionKey)
  if (storedError?.type !== type) {
    return null
  }
  request.yar.clear(configForTab.sessionKey)
  return configForTab.errorKey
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

function validateCasesActionQuery(query) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }
  assertOptionalLang(query.lang)
  return query
}

function parseBulkCaseActionPayload(request, actionVerb) {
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

function rethrowOrBadRequest(message) {
  return (_request, _h, err) => {
    throw err?.isBoom ? err : Boom.badRequest(message)
  }
}

async function renderCasesListView(
  request,
  h,
  { type, tab, page, selectionErrorKey, banners }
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
  if (selectionErrorKey) {
    const errorText = i18n.t(selectionErrorKey)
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
          CM_SUBMISSION_STATUS_BY_STATE[item.submissionStatus] ??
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
    const {
      type = DIRECT_PRODUCERS,
      tab = TAB_UNASSIGNED,
      page
    } = request.query
    const locale = getLocale(request)
    const i18n = pageI18n(locale, 'cases.list')
    const banners = readAndClearActionBanners(request, i18n, { type, tab })
    const selectionErrorKey = readAndClearSelectionError(request, { type, tab })

    return renderCasesListView(request, h, {
      type,
      tab,
      page: parsePageNumber(page),
      selectionErrorKey,
      banners
    })
  }
}

function createCasesActionGetController(redirectPath) {
  return {
    validate: {
      query: validateCasesActionQuery,
      failAction: rethrowOrBadRequest('Invalid request query input')
    },
    handler(request, h) {
      requireSessionUserWithNation(request)
      return redirectWithLocale(h, request, redirectPath)
    }
  }
}

export const casesAssignToMeGetController =
  createCasesActionGetController('/cases')

export const casesUnassignGetController = createCasesActionGetController(
  '/cases?tab=assigned-to-me'
)

function createBulkCaseActionController({
  actionVerb,
  tab,
  errorSessionKey,
  resultSessionKey,
  executeAction,
  buildResultPayload
}) {
  return {
    validate: {
      query: validateCasesActionQuery,
      failAction: rethrowOrBadRequest('Invalid request input')
    },
    async handler(request, h) {
      const sessionUser = requireSessionUserWithNation(request)
      const { type, page, caseIds } = parseBulkCaseActionPayload(
        request,
        actionVerb
      )
      const locale = getLocale(request)
      const redirectUrl = buildCasesListRedirectUrl(request, locale, {
        type,
        tab,
        page
      })

      if (caseIds.length === 0) {
        request.yar.set(errorSessionKey, { type })
        return h.redirect(redirectUrl)
      }

      const traceId = request.headers[config.get('tracing.header')]
      const actionResult = await executeAction(sessionUser, traceId, caseIds)

      request.yar.set(resultSessionKey, {
        type,
        ...buildResultPayload(actionResult)
      })

      return h.redirect(redirectUrl)
    }
  }
}

export const casesAssignToMeController = createBulkCaseActionController({
  actionVerb: 'assign',
  tab: TAB_UNASSIGNED,
  errorSessionKey: CASES_ASSIGN_ERROR_SESSION_KEY,
  resultSessionKey: CASES_ASSIGN_RESULT_SESSION_KEY,
  executeAction: assignCsocCasesToMe,
  buildResultPayload: ({ assigned, failed }) => {
    const alreadyAssignedCount = failed.filter(
      (item) => item.reason === 'already_assigned'
    ).length
    return {
      assignedCount: assigned.length,
      alreadyAssignedCount,
      otherFailedCount: failed.length - alreadyAssignedCount
    }
  }
})

export const casesUnassignController = createBulkCaseActionController({
  actionVerb: 'unassign',
  tab: TAB_ASSIGNED_TO_ME,
  errorSessionKey: CASES_UNASSIGN_ERROR_SESSION_KEY,
  resultSessionKey: CASES_UNASSIGN_RESULT_SESSION_KEY,
  executeAction: unassignCsocCases,
  buildResultPayload: ({ unassigned, failed }) => ({
    unassignedCount: unassigned.length,
    failedCount: failed.length
  })
})
