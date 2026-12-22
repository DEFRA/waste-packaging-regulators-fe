import { HttpResponse } from 'msw'

import { statusCodes } from '#server/common/constants/status-codes.js'
import { ASSIGNED_TO_VALUES, MAX_LIST_PAGE } from './store.js'

export function problemResponse(status, title, detail) {
  return HttpResponse.json(
    { title, status, detail },
    { status, headers: { 'content-type': 'application/problem+json' } }
  )
}

export function normaliseQueryToken(value) {
  const trimmed = value?.trim()
  return trimmed || null
}

export function readListPagination(url) {
  const page = Number.parseInt(url.searchParams.get('page') ?? '1', 10)
  if (Number.isFinite(page) && page > MAX_LIST_PAGE) {
    return {
      error: problemResponse(
        statusCodes.badRequest,
        'Page out of range',
        `'page' must be <= ${MAX_LIST_PAGE}.`
      )
    }
  }
  const pageSize = Number.parseInt(url.searchParams.get('pageSize') ?? '20', 10)
  return { page, pageSize }
}

export function readOptionalRelevantYear(url) {
  const relevantYearRaw = url.searchParams.get('relevantYear')
  const relevantYear =
    relevantYearRaw == null || relevantYearRaw === ''
      ? null
      : Number.parseInt(relevantYearRaw, 10)
  return Number.isFinite(relevantYear) ? relevantYear : null
}

export function requireReadNation(request) {
  const nation = normaliseQueryToken(request.headers.get('x-cdp-user-nation'))
  if (!nation) {
    return {
      error: problemResponse(
        statusCodes.forbidden,
        'Not authorised',
        "Reading cases requires a 'user:nation' claim scoping the caller to a nation."
      )
    }
  }
  return { nation }
}

export async function parseMutationRequest(request) {
  const clientId = request.headers.get('x-cdp-client-id')?.trim()
  if (!clientId) {
    return {
      error: problemResponse(
        statusCodes.unauthorized,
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
      error: problemResponse(
        statusCodes.badRequest,
        'Invalid action',
        'Malformed JSON body.'
      )
    }
  }

  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      error: problemResponse(
        statusCodes.badRequest,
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

export function validateAssignedToFilter(assignedTo) {
  const unknownAssignedTo = assignedTo.find(
    (value) => !ASSIGNED_TO_VALUES.includes(value)
  )
  if (unknownAssignedTo !== undefined) {
    return problemResponse(
      statusCodes.badRequest,
      'Invalid filter',
      `Unknown 'assignedTo' value '${unknownAssignedTo}'.`
    )
  }
  return null
}
