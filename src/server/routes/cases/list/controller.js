import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { bindLocaleUrl } from '#server/common/helpers/i18n/locale-url.js'
import { pageI18n, translate } from '#server/common/helpers/i18n/translate.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { redirectToSignIn } from '#server/auth/session-user.js'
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
  CASE_LIST_TABS as TABS,
  CM_CASE_STATE_CANCELLED,
  CM_SUBMISSION_STATUS_BY_STATE
} from '../common/constants.js'
import {
  CASES_ASSIGN_ERROR_SESSION_KEY,
  CASES_ASSIGN_RESULT_SESSION_KEY,
  CASES_UNASSIGN_ERROR_SESSION_KEY,
  CASES_UNASSIGN_RESULT_SESSION_KEY,
  pluralise,
  readAndClearActionBanners,
  readAndClearSelectionError,
  TAB_ASSIGNED_TO_ME,
  TAB_ASSIGNED_TO_TEAM,
  TAB_UNASSIGNED
} from './case-list-banners.js'
import {
  assignCsocCasesToMe,
  fetchCasesListData,
  unassignCsocCases
} from './case-list-fetch.service.js'
import {
  clearPendingCaseAction,
  consumePendingCaseAction,
  createActorToken,
  storePendingCaseAction,
  verifyActorToken
} from './pending-action.js'

const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/
const MAX_CASE_PAGE = 1000
const MAX_CASE_ID_LENGTH = 128
const MAX_BULK_ACTION_COUNT = 100

const parsePageNumber = (raw) => {
  const page = Number.parseInt(raw, 10)
  return Number.isFinite(page) && page >= 1 ? Math.min(page, MAX_CASE_PAGE) : 1
}

function assertSessionUserHasNation(sessionUser) {
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden('Session user has no mapped Case Management nation')
  }
  return sessionUser
}

function requireSessionUserWithNation(request) {
  return assertSessionUserHasNation(getSessionUser(request))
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

function buildBulkActionUrl(routePrefix, url, { tab, type, page }) {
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
  if (page > 1) {
    params.set('page', String(page))
  }
  return url(`${routePrefix}${actionPath}?${params.toString()}`)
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

function validateCasesListQuery(query) {
  validateCasesActionQuery(query)
  assertOptionalAllowedValue(query.tab, TABS, 'tab')
  return query
}

function validateCasesActionQuery(query) {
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

function validateCasesActionQueryForTabs(tabs) {
  return (query) => {
    validateCasesActionQuery(query)
    assertOptionalAllowedValue(query.tab, tabs, 'tab')
    return query
  }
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

function buildSelectionErrors(i18n, selectionErrorKey, items) {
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

function mapCaseRowsForView(items, locale) {
  return items.map((item) => ({
    ...item,
    isSelectable:
      String(item.submissionStatus).toUpperCase() !== CM_CASE_STATE_CANCELLED,
    dateSubmitted: formatDate(item.dateSubmitted, locale),
    submissionStatus:
      CM_SUBMISSION_STATUS_BY_STATE[item.submissionStatus] ??
      item.submissionStatus
  }))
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
  const errors = buildSelectionErrors(i18n, selectionErrorKey, items)

  const heading = i18n.t('heading')
  const errorPrefix = translate(locale, 'common.errorPrefix').trim()
  const pageTitle = errors ? `${errorPrefix} ${heading}` : heading
  const i18nKeyPrefix = casesListI18nKeyPrefix(type)
  const bulkActionUrl = buildBulkActionUrl(routePrefix, url, {
    tab,
    type,
    page: currentPage
  })

  const viewItems = mapCaseRowsForView(items, locale)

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
      showAssignButton: config.get('caseManagement.assignEnabled'),
      bulkActionUrl,
      actorToken: bulkActionUrl ? createActorToken(sessionUser.id) : null,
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
      items: viewItems,
      hasSelectableItems: viewItems.some((item) => item.isSelectable)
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

async function executeBulkCaseAction(
  request,
  h,
  actionConfig,
  { sessionUser, tab, type, page, caseIds }
) {
  const { errorSessionKey, resultSessionKey, executeAction } = actionConfig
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
    ...actionConfig.buildResultPayload(actionResult)
  })

  return h.redirect(redirectUrl)
}

function createCasesActionGetController(actionConfig) {
  const { actionVerb, tabs, resultSessionKey } = actionConfig
  return {
    validate: {
      query: validateCasesActionQueryForTabs(tabs),
      failAction: rethrowOrBadRequest('Invalid request query input')
    },
    handler(request, h) {
      const sessionUser = requireSessionUserWithNation(request)
      const tab = request.query.tab ?? tabs[0]
      const pending = consumePendingCaseAction(request, {
        action: actionVerb,
        sessionUserId: sessionUser.id
      })
      if (pending) {
        return executeBulkCaseAction(request, h, actionConfig, {
          sessionUser,
          tab,
          type: pending.type,
          page: pending.page,
          caseIds: pending.caseIds
        })
      }

      const type = request.query.type || DIRECT_PRODUCERS
      const page = parsePageNumber(request.query.page)
      const locale = getLocale(request)
      request.yar.set(resultSessionKey, { type, sessionExpired: true })
      return h.redirect(
        buildCasesListRedirectUrl(request, locale, { type, tab, page })
      )
    }
  }
}

function handleUnauthenticatedBulkAction(request, h, actionVerb) {
  const expectedUserId = verifyActorToken(request.payload?.actorToken)
  if (expectedUserId) {
    storePendingCaseAction(request, {
      action: actionVerb,
      ...parseBulkCaseActionPayload(request, actionVerb),
      expectedUserId
    })
  } else {
    clearPendingCaseAction(request)
  }
  return redirectToSignIn(request, h)
}

function createBulkCaseActionController(actionConfig) {
  const { actionVerb, tabs } = actionConfig
  return {
    validate: {
      query: validateCasesActionQueryForTabs(tabs),
      failAction: rethrowOrBadRequest('Invalid request input')
    },
    handler(request, h) {
      const sessionUser = getSessionUser(request)
      if (!sessionUser) {
        return handleUnauthenticatedBulkAction(request, h, actionVerb)
      }

      assertSessionUserHasNation(sessionUser)
      const { type, page, caseIds } = parseBulkCaseActionPayload(
        request,
        actionVerb
      )
      return executeBulkCaseAction(request, h, actionConfig, {
        sessionUser,
        tab: request.query.tab ?? tabs[0],
        type,
        page,
        caseIds
      })
    }
  }
}

const ASSIGN_TO_ME_ACTION = {
  actionVerb: 'assign',
  tabs: [TAB_UNASSIGNED],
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
}

const UNASSIGN_ACTION = {
  actionVerb: 'unassign',
  tabs: [TAB_ASSIGNED_TO_ME, TAB_ASSIGNED_TO_TEAM],
  errorSessionKey: CASES_UNASSIGN_ERROR_SESSION_KEY,
  resultSessionKey: CASES_UNASSIGN_RESULT_SESSION_KEY,
  executeAction: unassignCsocCases,
  buildResultPayload: ({ unassigned, failed }) => ({
    unassignedCount: unassigned.length,
    failedCount: failed.length
  })
}

export const casesAssignToMeGetController =
  createCasesActionGetController(ASSIGN_TO_ME_ACTION)

export const casesUnassignGetController =
  createCasesActionGetController(UNASSIGN_ACTION)

export const casesAssignToMeController =
  createBulkCaseActionController(ASSIGN_TO_ME_ACTION)

export const casesUnassignController =
  createBulkCaseActionController(UNASSIGN_ACTION)
