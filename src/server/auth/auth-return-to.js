import { config } from '#config/config.js'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normaliseLocale
} from '#server/common/helpers/i18n/locales.js'

export const AUTH_RETURN_TO_COOKIE = 'auth-return-to'
export const AUTH_RETURN_TO_TTL_MS = 15 * 60 * 1000

const MAX_RETURN_TO_LENGTH = 2048
const SAFE_LOCAL_PATH_PATTERN = /^\/(?![/\\])[^\r\n]*$/

function isSafeLocalPath(value) {
  return (
    typeof value === 'string' &&
    value.length <= MAX_RETURN_TO_LENGTH &&
    SAFE_LOCAL_PATH_PATTERN.test(value)
  )
}

/**
 * Registers the encrypted pre-auth return-to cookie so post-login navigation
 * and locale survive B2C sign-ins longer than the short-lived `session` cookie.
 *
 * @param {import('@hapi/hapi').Server} server
 */
export function registerAuthReturnToCookie(server) {
  server.state(AUTH_RETURN_TO_COOKIE, {
    ttl: AUTH_RETURN_TO_TTL_MS,
    encoding: 'iron',
    password: config.get('session.cookie.password'),
    isSecure: config.get('session.cookie.secure'),
    isHttpOnly: true,
    isSameSite: 'Lax',
    path: '/',
    clearInvalid: true,
    ignoreErrors: true
  })
}

export function setAuthReturnTo(request, h, { returnTo, authLocale } = {}) {
  if (!isSafeLocalPath(returnTo)) {
    return
  }

  request?.yar?.set?.('returnTo', returnTo)

  const normalisedLocale = normaliseLocale(authLocale)
  const payload =
    isSupportedLocale(normalisedLocale) && normalisedLocale !== DEFAULT_LOCALE
      ? { returnTo, authLocale: normalisedLocale }
      : { returnTo }

  h?.state?.(AUTH_RETURN_TO_COOKIE, payload)
}

export function getAuthReturnTo(request) {
  const sessionReturnTo =
    request?.yar?._store === null ? null : request?.yar?.get?.('returnTo')
  if (isSafeLocalPath(sessionReturnTo)) {
    return sessionReturnTo
  }

  const cookieReturnTo = request?.state?.[AUTH_RETURN_TO_COOKIE]?.returnTo
  return isSafeLocalPath(cookieReturnTo) ? cookieReturnTo : null
}

export function getAuthReturnLocale(request) {
  const cookieLocale = normaliseLocale(
    request?.state?.[AUTH_RETURN_TO_COOKIE]?.authLocale
  )
  return isSupportedLocale(cookieLocale) ? cookieLocale : null
}

export function clearAuthReturnTo(request, h) {
  request?.yar?.clear?.('returnTo')
  h?.unstate?.(AUTH_RETURN_TO_COOKIE)
}
