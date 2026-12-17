import { createHmac, timingSafeEqual } from 'node:crypto'

import { config } from '#config/config.js'
import { VALID_ORGANISATION_TYPES } from '#server/routes/certificatesOfCompliance/common/constants.js'
import { CASE_SORT_QUERY_PATTERN } from './case-list-sort.js'

export const PENDING_CASE_ACTION_SESSION_KEY = 'cases-pending-action'
export const PENDING_ACTION_TTL_MS = 120_000

const ACTOR_HMAC_DOMAIN = 'cases-actor:'

function signActorPayload(payloadB64) {
  return createHmac('sha256', config.get('session.cookie.password'))
    .update(`${ACTOR_HMAC_DOMAIN}${payloadB64}`)
    .digest('base64url')
}

function hasValidSignature(payloadB64, signatureB64) {
  const expectedSig = Buffer.from(signActorPayload(payloadB64), 'utf8')
  const actualSig = Buffer.from(signatureB64, 'utf8')
  return (
    expectedSig.length === actualSig.length &&
    timingSafeEqual(expectedSig, actualSig)
  )
}

function parseActorPayload(payloadB64, now) {
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    )
    if (
      typeof parsed?.oid !== 'string' ||
      !parsed.oid ||
      !Number.isFinite(parsed.exp) ||
      now > parsed.exp
    ) {
      return null
    }
    return parsed.oid
  } catch {
    return null
  }
}

export function createActorToken(userId, now = Date.now()) {
  if (typeof userId !== 'string' || !userId) {
    return null
  }

  const payload = {
    oid: userId,
    exp: now + config.get('session.cache.ttl')
  }
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  )
  return `${payloadB64}.${signActorPayload(payloadB64)}`
}

export function verifyActorToken(token, now = Date.now()) {
  if (typeof token !== 'string' || !token) {
    return null
  }

  const parts = token.split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null
  }

  const [payloadB64, signatureB64] = parts
  if (!hasValidSignature(payloadB64, signatureB64)) {
    return null
  }

  return parseActorPayload(payloadB64, now)
}

export function storePendingCaseAction(
  request,
  { action, type, page, sort = null, caseIds, expectedUserId },
  now = Date.now()
) {
  request.yar.set(PENDING_CASE_ACTION_SESSION_KEY, {
    action,
    type,
    page,
    sort,
    caseIds,
    expectedUserId,
    expiresAt: now + PENDING_ACTION_TTL_MS
  })
}

function hasValidPendingMetadata(pending, { action, sessionUserId }, now) {
  return (
    pending?.action === action &&
    Number.isFinite(pending.expiresAt) &&
    now <= pending.expiresAt &&
    typeof pending.expectedUserId === 'string' &&
    pending.expectedUserId === sessionUserId
  )
}

function hasValidPendingTarget(pending) {
  return (
    VALID_ORGANISATION_TYPES.includes(pending.type) &&
    Number.isInteger(pending.page) &&
    pending.page >= 1 &&
    (pending.sort == null || CASE_SORT_QUERY_PATTERN.test(pending.sort)) &&
    Array.isArray(pending.caseIds)
  )
}

function isValidPendingAction(pending, context, now) {
  return (
    hasValidPendingMetadata(pending, context, now) &&
    hasValidPendingTarget(pending)
  )
}

export function consumePendingCaseAction(
  request,
  { action, sessionUserId },
  now = Date.now()
) {
  const pending = request.yar.get(PENDING_CASE_ACTION_SESSION_KEY)
  if (!pending) {
    return null
  }

  request.yar.clear(PENDING_CASE_ACTION_SESSION_KEY)

  return isValidPendingAction(pending, { action, sessionUserId }, now)
    ? pending
    : null
}

export function clearPendingCaseAction(request) {
  request.yar.clear(PENDING_CASE_ACTION_SESSION_KEY)
}
