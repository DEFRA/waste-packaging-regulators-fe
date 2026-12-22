import { describe, expect, test, vi } from 'vitest'

import { ApiError } from '#services/apiBaseClient/api-error.js'
import {
  caseManagementSearchWithForbiddenRecovery,
  EMPTY_CASE_MANAGEMENT_SEARCH_RESULT,
  recoverCaseManagementSearchOnForbidden
} from './case-management-search-result.js'

describe('case-management-search-result', () => {
  const context = {
    logger: { warn: vi.fn() },
    searchTerm: 'Acme',
    logMessage: 'Search query returned 403 Forbidden'
  }

  test('returns empty search result when Case Management responds with 403', () => {
    const error = new ApiError({ status: 403, serviceName: 'case-management' })

    expect(recoverCaseManagementSearchOnForbidden(error, context)).toEqual(
      EMPTY_CASE_MANAGEMENT_SEARCH_RESULT
    )
    expect(context.logger.warn).toHaveBeenCalledWith(
      { err: error, searchTerm: 'Acme' },
      'Search query returned 403 Forbidden'
    )
  })

  test('re-throws non-forbidden API errors', async () => {
    const error = new ApiError({ status: 500, serviceName: 'case-management' })

    expect(() =>
      recoverCaseManagementSearchOnForbidden(error, context)
    ).toThrow(error)
  })

  test('wraps a search promise and recovers on 403', async () => {
    const resolved = await caseManagementSearchWithForbiddenRecovery(
      Promise.reject(
        new ApiError({ status: 403, serviceName: 'case-management' })
      ),
      context
    )

    expect(resolved).toEqual(EMPTY_CASE_MANAGEMENT_SEARCH_RESULT)
  })
})
