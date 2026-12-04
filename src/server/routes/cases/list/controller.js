import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { bindLocaleUrl } from '#server/common/helpers/i18n/locale-url.js'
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

// Case Management CSoC states, shown with the certificate statuses the
// submission-status tag already renders.
const SUBMISSION_STATUS_BY_STATE = {
  SUBMITTED: 'Pending',
  ACCEPTED: 'Accepted',
  CANCELLED: 'Cancelled'
}

export const parsePageNumber = (raw) => {
  const page = Number.parseInt(raw, 10)
  return Number.isFinite(page) && page >= 1 ? page : 1
}

function normaliseCaseIds(rawCaseIds) {
  if (rawCaseIds == null) {
    return []
  }
  const values = Array.isArray(rawCaseIds) ? rawCaseIds : [rawCaseIds]
  return values
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean)
}

function readAndClearAssignBanners(request, i18n) {
  const assignResult = request.yar.get(CASES_ASSIGN_RESULT_SESSION_KEY)
  if (!assignResult) {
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
      ? i18n.t(
          assignedCount === 1
            ? 'banners.assigned.one'
            : 'banners.assigned.other',
          { count: assignedCount }
        )
      : null

  const failures = []
  if (alreadyAssignedCount > 0) {
    failures.push(
      i18n.t(
        alreadyAssignedCount === 1
          ? 'banners.alreadyAssigned.one'
          : 'banners.alreadyAssigned.other',
        { count: alreadyAssignedCount }
      )
    )
  }
  if (otherFailedCount > 0) {
    failures.push(
      i18n.t(
        otherFailedCount === 1
          ? 'banners.failedOther.one'
          : 'banners.failedOther.other',
        { count: otherFailedCount }
      )
    )
  }

  return success || failures.length > 0 ? { success, failures } : null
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

async function renderCasesListView(
  request,
  h,
  { type, tab, page, errors = null, banners = null }
) {
  const sessionUser = getSessionUser(request)
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden('Session user has no mapped Case Management nation')
  }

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
  const heading = i18n.t('heading')
  const pageTitle = errors
    ? `${translate(locale, 'common.errorPrefix')}${heading}`
    : heading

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
      tabSummaryText: i18n.t(
        `tabSummary.${tab}.${counts[tab] === 1 ? 'one' : 'other'}`
      ),
      emptyTabMessage: i18n.t(`emptyTab.${tab}`),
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
    failAction: (_request, _h, err) => {
      throw err?.isBoom ? err : Boom.badRequest('Invalid request query input')
    }
  },
  async handler(request, h) {
    const { type = DIRECT_PRODUCERS, tab = 'unassigned', page } = request.query
    const locale = getLocale(request)
    const i18n = pageI18n(locale, 'cases.list')
    const banners = readAndClearAssignBanners(request, i18n)

    return renderCasesListView(request, h, {
      type,
      tab,
      page: parsePageNumber(page),
      banners
    })
  }
}

export const casesAssignToMeController = {
  validate: {
    query: validateCasesAssignQuery,
    failAction: (_request, _h, err) => {
      throw err?.isBoom ? err : Boom.badRequest('Invalid request input')
    }
  },
  async handler(request, h) {
    const sessionUser = getSessionUser(request)
    if (getRegulatorCaseManagementNation(sessionUser) == null) {
      throw Boom.forbidden('Session user has no mapped Case Management nation')
    }

    const type = request.payload?.type || DIRECT_PRODUCERS
    if (!VALID_ORGANISATION_TYPES.includes(type)) {
      throw Boom.badRequest('Invalid type')
    }

    const page = parsePageNumber(request.payload?.page)
    const caseIds = normaliseCaseIds(request.payload?.caseIds)

    const locale = getLocale(request)
    const i18n = pageI18n(locale, 'cases.list')

    if (caseIds.length === 0) {
      const errorText = i18n.t('errors.selectSubmission')
      const errors = {
        summary: [{ text: errorText, href: '#case-selection-error' }],
        selection: { text: errorText }
      }
      return renderCasesListView(request, h, {
        type,
        tab: 'unassigned',
        page,
        errors
      })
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
      assignedCount: assigned.length,
      alreadyAssignedCount,
      otherFailedCount: failed.length - alreadyAssignedCount
    })

    const routePrefix = getForwardedPrefix(request)
    const url = bindLocaleUrl(locale)
    const params = new URLSearchParams({
      type,
      tab: 'unassigned'
    })
    if (page > 1) {
      params.set('page', String(page))
    }

    return h.redirect(url(`${routePrefix}/cases?${params.toString()}`))
  }
}
