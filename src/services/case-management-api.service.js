import { config } from '#config/config.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { ApiError } from './apiBaseClient/api-error.js'
import { BaseApiService } from './apiBaseClient/base-api.service.js'
import { buildCaseManagementTrustHeaders } from './case-management/cdp-trust-headers.js'

function buildPathWithQuery(basePath, queryString) {
  if (!queryString) {
    return basePath
  }
  return `${basePath}?${queryString}`
}

function appendQueryValues(params, name, value) {
  if (value == null) {
    return
  }
  const values = Array.isArray(value) ? value : [value]
  for (const entry of values) {
    if (entry != null && entry !== '') {
      params.append(name, String(entry))
    }
  }
}

export class CaseManagementApiService extends BaseApiService {
  constructor(options = {}) {
    super({
      ...options,
      serviceName: 'case-management'
    })
  }

  async listCases(
    {
      caseType,
      stateId,
      isTerminal,
      assignedTo,
      orgId,
      producerType,
      search,
      page,
      pageSize,
      sort,
      dir
    } = {},
    traceId
  ) {
    const params = new URLSearchParams()
    appendQueryValues(params, 'caseType', caseType)
    appendQueryValues(params, 'stateId', stateId)
    if (isTerminal != null) {
      params.set('isTerminal', String(isTerminal))
    }
    appendQueryValues(params, 'assignedTo', assignedTo)
    if (orgId != null) {
      params.set('orgId', orgId)
    }
    appendQueryValues(params, 'producerType', producerType)
    if (search) {
      params.set('search', search)
    }
    if (page != null) {
      params.set('page', String(page))
    }
    if (pageSize != null) {
      params.set('pageSize', String(pageSize))
    }
    if (sort != null) {
      params.set('sort', sort)
    }
    if (dir != null) {
      params.set('dir', dir)
    }

    return this.getJson(
      buildPathWithQuery('/cases', params.toString()),
      this.getTracingHeader(traceId)
    )
  }

  async searchCases(
    {
      caseType,
      producerType,
      search,
      relevantYear,
      page,
      pageSize,
      sort,
      dir
    } = {},
    traceId
  ) {
    const params = new URLSearchParams()
    appendQueryValues(params, 'caseType', caseType)
    appendQueryValues(params, 'producerType', producerType)
    if (search) {
      params.set('search', search)
    }
    if (relevantYear != null) {
      params.set('relevantYear', String(relevantYear))
    }
    if (page != null) {
      params.set('page', String(page))
    }
    if (pageSize != null) {
      params.set('pageSize', String(pageSize))
    }
    if (sort != null) {
      params.set('sort', sort)
    }
    if (dir != null) {
      params.set('dir', dir)
    }

    return this.getJson(
      buildPathWithQuery('/cases/search', params.toString()),
      this.getTracingHeader(traceId)
    )
  }

  async getCase(caseId, traceId) {
    const encodedId = encodeURIComponent(String(caseId))
    return this.getJson(`/cases/${encodedId}`, this.getTracingHeader(traceId))
  }

  async assignCases(
    { caseIds, assigneeId, assigneeName, actorName, onlyIfUnassigned },
    traceId
  ) {
    const body = {
      caseIds,
      assigneeId,
      ...(assigneeName != null ? { assigneeName } : {}),
      ...(actorName != null ? { actorName } : {}),
      ...(onlyIfUnassigned != null ? { onlyIfUnassigned } : {})
    }

    return this.postJson('/cases/assign', body, this.getTracingHeader(traceId))
  }

  // Accepts or cancels a case. Only its assignee can; anyone else gets a 409.
  async applyAction(
    caseId,
    actionId,
    { decision, actorName, actorEmail } = {},
    traceId
  ) {
    const body = {
      ...(decision != null ? { decision } : {}),
      ...(actorName != null ? { actorName } : {}),
      ...(actorEmail != null ? { actorEmail } : {})
    }

    return this.postJson(
      `/cases/${encodeURIComponent(String(caseId))}/actions/${encodeURIComponent(String(actionId))}`,
      body,
      this.getTracingHeader(traceId)
    )
  }

  async unassignCases({ caseIds, actorName }, traceId) {
    const body = {
      caseIds,
      ...(actorName != null ? { actorName } : {})
    }

    return this.postJson(
      '/cases/unassign',
      body,
      this.getTracingHeader(traceId)
    )
  }
}

/**
 * True when Case Management refused a decision and made no change: the case is
 * not assigned to the caller, it has concluded, or it changed meanwhile (all 409).
 */
export function isDecisionRefused(error) {
  return error instanceof ApiError && error.status === statusCodes.conflict
}

export function createCaseManagementApiService({
  sessionUser,
  ...options
} = {}) {
  if (!getRegulatorCaseManagementNation(sessionUser)) {
    throw new Error(
      'Cannot create Case Management API client without a mapped regulator nation'
    )
  }

  const clientId = config.get('caseManagementApi.clientId')
  const authKey = config.get('caseManagementApi.authKey')
  const xApiKey = config.get('caseManagementApi.xApiKey')
  const trustHeaders = buildCaseManagementTrustHeaders({
    sessionUser,
    clientId,
    authKey
  })

  return new CaseManagementApiService({
    baseUrl: config.get('caseManagementApi.baseUrl'),
    requestTimeoutMs: config.get('caseManagementApi.requestTimeoutMs'),
    authMode: 'none',
    headers: {
      ...trustHeaders,
      ...(xApiKey ? { 'x-api-key': xApiKey } : {})
    },
    tracingHeader: config.get('tracing.header'),
    ...options
  })
}
