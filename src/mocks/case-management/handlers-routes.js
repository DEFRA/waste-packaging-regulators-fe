import { http, HttpResponse } from 'msw'

import { dataHandler } from '#mocks/http.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import {
  normaliseQueryToken,
  parseMutationRequest,
  problemResponse,
  readListPagination,
  readOptionalRelevantYear,
  requireReadNation,
  validateAssignedToFilter
} from './handlers-http.js'

function handleListCasesGet(store, request) {
  const { nation, error } = requireReadNation(request)
  if (error) {
    return error
  }

  const url = new URL(request.url)
  const assignedTo = url.searchParams.getAll('assignedTo')
  const assignedToError = validateAssignedToFilter(assignedTo)
  if (assignedToError) {
    return assignedToError
  }

  const pagination = readListPagination(url)
  if (pagination.error) {
    return pagination.error
  }
  const { page, pageSize } = pagination
  const isTerminal = url.searchParams.get('isTerminal')

  return HttpResponse.json(
    store.listCases({
      nation,
      caseTypes: url.searchParams.getAll('caseType'),
      stateIds: url.searchParams.getAll('stateId'),
      assignedTo,
      callerUserId: normaliseQueryToken(request.headers.get('x-cdp-user-id')),
      isTerminal: isTerminal == null ? null : isTerminal === 'true',
      orgId: normaliseQueryToken(url.searchParams.get('orgId')),
      producerTypes: url.searchParams.getAll('producerType'),
      search: normaliseQueryToken(url.searchParams.get('search')),
      sort: normaliseQueryToken(url.searchParams.get('sort')),
      dir: normaliseQueryToken(url.searchParams.get('dir')),
      page,
      pageSize
    })
  )
}

function handleSearchCasesGet(store, request) {
  const { nation, error } = requireReadNation(request)
  if (error) {
    return error
  }

  const url = new URL(request.url)
  const search = normaliseQueryToken(url.searchParams.get('search'))
  if (!search) {
    return problemResponse(
      statusCodes.badRequest,
      'Invalid search',
      "Query parameter 'search' is required."
    )
  }

  const pagination = readListPagination(url)
  if (pagination.error) {
    return pagination.error
  }
  const { page, pageSize } = pagination

  return HttpResponse.json(
    store.searchCases({
      nation,
      caseTypes: url.searchParams.getAll('caseType'),
      producerTypes: url.searchParams.getAll('producerType'),
      search,
      relevantYear: readOptionalRelevantYear(url),
      sort:
        normaliseQueryToken(url.searchParams.get('sort')) ?? 'dateSubmitted',
      dir: normaliseQueryToken(url.searchParams.get('dir')) ?? 'desc',
      page,
      pageSize
    })
  )
}

function handleGetCaseById(store, request, params) {
  const { nation, error } = requireReadNation(request)
  if (error) {
    return error
  }

  const found = store.getCaseById(params.caseId, nation)
  if (!found) {
    return new HttpResponse(null, { status: statusCodes.notFound })
  }
  return HttpResponse.json(found)
}

async function handleAssignPost(store, request) {
  const { body, actor, error } = await parseMutationRequest(request)
  if (error) {
    return error
  }

  const result = store.assignCases(body, actor)
  if (!result.ok) {
    return problemResponse(result.status, result.title, result.detail)
  }

  return HttpResponse.json({
    assigned: result.assigned,
    failed: result.failed
  })
}

async function handleUnassignPost(store, request) {
  const { body, actor, error } = await parseMutationRequest(request)
  if (error) {
    return error
  }

  const result = store.unassignCases(body, actor)
  if (!result.ok) {
    return problemResponse(result.status, result.title, result.detail)
  }

  return HttpResponse.json({
    unassigned: result.unassigned,
    failed: result.failed
  })
}

async function handleCaseActionPost(store, request, params) {
  const { body, actor, error } = await parseMutationRequest(request)
  if (error) {
    return error
  }

  const result = store.applyAction(params.caseId, params.actionId, body, actor)
  if (!result.ok) {
    return result.status === statusCodes.notFound
      ? new HttpResponse(null, { status: statusCodes.notFound })
      : problemResponse(result.status, result.title, result.detail)
  }
  return HttpResponse.json(result.case)
}

export function buildCaseManagementRouteHandlers(store) {
  return {
    listCases: dataHandler(({ request }) => handleListCasesGet(store, request)),
    searchCases: dataHandler(({ request }) =>
      handleSearchCasesGet(store, request)
    ),
    getCase: dataHandler(({ params, request }) =>
      handleGetCaseById(store, request, params)
    ),
    assign: dataHandler(async ({ request }) =>
      handleAssignPost(store, request)
    ),
    unassign: dataHandler(async ({ request }) =>
      handleUnassignPost(store, request)
    ),
    applyAction: dataHandler(async ({ params, request }) =>
      handleCaseActionPost(store, request, params)
    )
  }
}

export function caseManagementHttpRoutes(store, base) {
  const routes = buildCaseManagementRouteHandlers(store)
  return [
    http.get(`${base}/cases`, routes.listCases),
    http.get(`${base}/cases/search`, routes.searchCases),
    http.get(`${base}/cases/:caseId`, routes.getCase),
    http.post(`${base}/cases/assign`, routes.assign),
    http.post(`${base}/cases/:caseId/actions/:actionId`, routes.applyAction),
    http.post(`${base}/cases/unassign`, routes.unassign)
  ]
}
