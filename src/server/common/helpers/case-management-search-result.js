import { statusCodes } from '#server/common/constants/status-codes.js'
import { ApiError } from '#services/apiBaseClient/api-error.js'

export const EMPTY_CASE_MANAGEMENT_SEARCH_RESULT = Object.freeze({
  items: [],
  total: 0,
  truncated: false
})

export function recoverCaseManagementSearchOnForbidden(
  error,
  { logger, searchTerm, logMessage }
) {
  if (error instanceof ApiError && error.status === statusCodes.forbidden) {
    logger.warn({ err: error, searchTerm }, logMessage)
    return EMPTY_CASE_MANAGEMENT_SEARCH_RESULT
  }
  throw error
}

export function caseManagementSearchWithForbiddenRecovery(promise, context) {
  return promise.catch((error) =>
    recoverCaseManagementSearchOnForbidden(error, context)
  )
}
