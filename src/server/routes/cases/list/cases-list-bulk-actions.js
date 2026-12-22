import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { redirectToSignIn } from '#server/auth/session-user.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { DIRECT_PRODUCERS } from '#server/routes/certificatesOfCompliance/common/constants.js'
import {
  CASES_ASSIGN_ERROR_SESSION_KEY,
  CASES_ASSIGN_RESULT_SESSION_KEY,
  CASES_UNASSIGN_ERROR_SESSION_KEY,
  CASES_UNASSIGN_RESULT_SESSION_KEY,
  TAB_ASSIGNED_TO_ME,
  TAB_ASSIGNED_TO_TEAM,
  TAB_UNASSIGNED
} from './case-list-banners.js'
import {
  assignCsocCasesToMe,
  unassignCsocCases
} from './case-list-fetch.service.js'
import { formatCaseSortQuery } from './case-list-sort.js'
import { validateCasesActionQueryForTabs } from './case-list-validation.js'
import {
  assertSessionUserHasNation,
  buildCasesListRedirectUrl,
  chosenSortForTab,
  parseBulkCaseActionPayload,
  parsePageNumber,
  rethrowOrBadRequest,
  requireSessionUserWithNation
} from './cases-list-shared.js'
import {
  clearPendingCaseAction,
  consumePendingCaseAction,
  storePendingCaseAction,
  verifyActorToken
} from './pending-action.js'

async function executeBulkCaseAction(
  request,
  h,
  actionConfig,
  { sessionUser, tab, type, page, sort, caseIds }
) {
  const { errorSessionKey, resultSessionKey, executeAction } = actionConfig
  const locale = getLocale(request)
  const redirectUrl = buildCasesListRedirectUrl(request, locale, {
    type,
    tab,
    page,
    sort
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
      const tab = bulkActionTab(request, actionConfig)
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
          sort: chosenSortForTab(pending.sort, tab),
          caseIds: pending.caseIds
        })
      }

      const type = request.query.type || DIRECT_PRODUCERS
      const page = parsePageNumber(request.query.page)
      const sort = chosenSortForTab(request.query.sort, tab)
      const locale = getLocale(request)
      request.yar.set(resultSessionKey, { type, sessionExpired: true })
      return h.redirect(
        buildCasesListRedirectUrl(request, locale, { type, tab, page, sort })
      )
    }
  }
}

// The list tab a bulk action returns to: the `tab` it was posted from, or the
// action's first tab.
function bulkActionTab(request, { tabs }) {
  return request.query.tab ?? tabs[0]
}

function handleUnauthenticatedBulkAction(request, h, actionConfig) {
  const expectedUserId = verifyActorToken(request.payload?.actorToken)
  if (expectedUserId) {
    const { type, page, sort, caseIds } = parseBulkCaseActionPayload(request, {
      actionVerb: actionConfig.actionVerb,
      tab: bulkActionTab(request, actionConfig)
    })
    storePendingCaseAction(request, {
      action: actionConfig.actionVerb,
      type,
      page,
      sort: formatCaseSortQuery(sort),
      caseIds,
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
        return handleUnauthenticatedBulkAction(request, h, actionConfig)
      }

      assertSessionUserHasNation(sessionUser)
      const tab = bulkActionTab(request, actionConfig)
      const { type, page, sort, caseIds } = parseBulkCaseActionPayload(
        request,
        { actionVerb, tab }
      )
      return executeBulkCaseAction(request, h, actionConfig, {
        sessionUser,
        tab,
        type,
        page,
        sort,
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
