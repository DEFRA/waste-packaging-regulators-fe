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
import {
  assertSessionUserHasNation,
  buildCasesListRedirectUrl,
  parseBulkCaseActionPayload,
  parsePageNumber,
  rethrowOrBadRequest,
  requireSessionUserWithNation,
  validateCasesActionQueryForTabs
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
