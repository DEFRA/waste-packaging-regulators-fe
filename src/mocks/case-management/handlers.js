import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { dataHandler } from '#mocks/http.js'
import { trimTrailingSlash } from '#services/apiBaseClient/trim-trailing.slash.js'
import { ASSIGNED_TO_VALUES, MAX_LIST_PAGE } from './store.js'

function problemResponse(status, title, detail) {
  return HttpResponse.json(
    { title, status, detail },
    { status, headers: { 'content-type': 'application/problem+json' } }
  )
}

function normaliseQueryToken(value) {
  const trimmed = value?.trim()
  return trimmed || null
}

function requireReadNation(request) {
  const nation = normaliseQueryToken(request.headers.get('x-cdp-user-nation'))
  if (!nation) {
    return {
      error: problemResponse(
        403,
        'Not authorised',
        "Reading cases requires a 'user:nation' claim scoping the caller to a nation."
      )
    }
  }
  return { nation }
}

async function parseMutationRequest(request) {
  const clientId = request.headers.get('x-cdp-client-id')?.trim()
  if (!clientId) {
    return {
      error: problemResponse(
        401,
        'Authentication required',
        "Missing or blank 'x-cdp-client-id' header."
      )
    }
  }

  let body
  try {
    body = await request.json()
  } catch {
    return {
      error: problemResponse(400, 'Invalid action', 'Malformed JSON body.')
    }
  }

  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      error: problemResponse(
        400,
        'Invalid action',
        'Request body must be a JSON object.'
      )
    }
  }

  return {
    body,
    actor: {
      userId: request.headers.get('x-cdp-user-id'),
      nation: request.headers.get('x-cdp-user-nation')
    }
  }
}

export function caseManagementHandlers(store) {
  const base = trimTrailingSlash(config.get('caseManagementApi.baseUrl'))

  return [
    http.get(
      `${base}/cases`,
      dataHandler(({ request }) => {
        const { nation, error } = requireReadNation(request)
        if (error) {
          return error
        }

        const url = new URL(request.url)
        const caseTypes = url.searchParams.getAll('caseType')
        const stateIds = url.searchParams.getAll('stateId')
        const assignedTo = url.searchParams.getAll('assignedTo')
        const unknownAssignedTo = assignedTo.find(
          (value) => !ASSIGNED_TO_VALUES.includes(value)
        )
        if (unknownAssignedTo !== undefined) {
          return problemResponse(
            400,
            'Invalid filter',
            `Unknown 'assignedTo' value '${unknownAssignedTo}'.`
          )
        }
        const callerUserId = normaliseQueryToken(
          request.headers.get('x-cdp-user-id')
        )
        const isTerminal = url.searchParams.get('isTerminal')
        const producerTypes = url.searchParams.getAll('producerType')
        const page = Number.parseInt(url.searchParams.get('page') ?? '1', 10)
        if (Number.isFinite(page) && page > MAX_LIST_PAGE) {
          return problemResponse(
            400,
            'Page out of range',
            `'page' must be <= ${MAX_LIST_PAGE}.`
          )
        }
        const pageSize = Number.parseInt(
          url.searchParams.get('pageSize') ?? '20',
          10
        )

        const body = store.listCases({
          nation,
          caseTypes,
          stateIds,
          assignedTo,
          callerUserId,
          isTerminal: isTerminal == null ? null : isTerminal === 'true',
          orgId: normaliseQueryToken(url.searchParams.get('orgId')),
          producerTypes,
          search: normaliseQueryToken(url.searchParams.get('search')),
          sort: normaliseQueryToken(url.searchParams.get('sort')),
          dir: normaliseQueryToken(url.searchParams.get('dir')),
          page,
          pageSize
        })

        return HttpResponse.json(body)
      })
    ),
    http.get(
      `${base}/cases/:caseId`,
      dataHandler(({ params, request }) => {
        const { nation, error } = requireReadNation(request)
        if (error) {
          return error
        }

        const found = store.getCaseById(params.caseId, nation)
        if (!found) {
          return new HttpResponse(null, { status: 404 })
        }
        return HttpResponse.json(found)
      })
    ),
    http.post(
      `${base}/cases/assign`,
      dataHandler(async ({ request }) => {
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
      })
    ),
    http.post(
      `${base}/cases/:caseId/actions/:actionId`,
      dataHandler(async ({ params, request }) => {
        const { body, actor, error } = await parseMutationRequest(request)
        if (error) {
          return error
        }

        const result = store.applyAction(
          params.caseId,
          params.actionId,
          body,
          actor
        )
        if (!result.ok) {
          return result.status === 404
            ? new HttpResponse(null, { status: 404 })
            : problemResponse(result.status, result.title, result.detail)
        }
        return HttpResponse.json(result.case)
      })
    ),
    http.post(
      `${base}/cases/unassign`,
      dataHandler(async ({ request }) => {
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
      })
    )
  ]
}
