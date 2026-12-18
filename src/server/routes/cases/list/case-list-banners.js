export const TAB_UNASSIGNED = 'unassigned'
export const TAB_ASSIGNED_TO_ME = 'assigned-to-me'
export const TAB_ASSIGNED_TO_TEAM = 'assigned-to-team'

export const CASES_ASSIGN_RESULT_SESSION_KEY = 'cases-assign-result'
export const CASES_ASSIGN_ERROR_SESSION_KEY = 'cases-assign-error'
export const CASES_UNASSIGN_RESULT_SESSION_KEY = 'cases-unassign-result'
export const CASES_UNASSIGN_ERROR_SESSION_KEY = 'cases-unassign-error'

const SELECTION_ERROR_BY_TAB = {
  [TAB_UNASSIGNED]: {
    sessionKey: CASES_ASSIGN_ERROR_SESSION_KEY,
    errorKey: 'errors.selectSubmission'
  },
  [TAB_ASSIGNED_TO_ME]: {
    sessionKey: CASES_UNASSIGN_ERROR_SESSION_KEY,
    errorKey: 'errors.selectSubmissionToUnassign'
  },
  [TAB_ASSIGNED_TO_TEAM]: {
    sessionKey: CASES_UNASSIGN_ERROR_SESSION_KEY,
    errorKey: 'errors.selectSubmissionToUnassign'
  }
}

export function pluralise(i18n, baseKey, count) {
  return i18n.t(`${baseKey}.${count === 1 ? 'one' : 'other'}`, { count })
}

function buildAssignBanners(i18n, assignResult) {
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

function buildUnassignBanners(i18n, unassignResult) {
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

const ACTION_BANNERS_BY_TAB = {
  [TAB_UNASSIGNED]: {
    sessionKey: CASES_ASSIGN_RESULT_SESSION_KEY,
    sessionExpiredKey: 'banners.assignSessionExpired',
    buildBanners: buildAssignBanners
  },
  [TAB_ASSIGNED_TO_ME]: {
    sessionKey: CASES_UNASSIGN_RESULT_SESSION_KEY,
    sessionExpiredKey: 'banners.unassignSessionExpired',
    buildBanners: buildUnassignBanners
  },
  [TAB_ASSIGNED_TO_TEAM]: {
    sessionKey: CASES_UNASSIGN_RESULT_SESSION_KEY,
    sessionExpiredKey: 'banners.unassignSessionExpired',
    buildBanners: buildUnassignBanners
  }
}

export function readAndClearActionBanners(request, i18n, { type, tab }) {
  const configForTab = ACTION_BANNERS_BY_TAB[tab]
  if (!configForTab) {
    return null
  }

  const result = request.yar.get(configForTab.sessionKey)
  if (result?.type !== type) {
    return null
  }
  request.yar.clear(configForTab.sessionKey)

  if (result.sessionExpired) {
    return {
      success: null,
      failures: [i18n.t(configForTab.sessionExpiredKey)]
    }
  }

  return configForTab.buildBanners(i18n, result)
}

export function readAndClearSelectionError(request, { type, tab }) {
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
