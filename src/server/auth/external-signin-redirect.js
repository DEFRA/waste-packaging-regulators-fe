import { statusCodes } from '#server/common/constants/status-codes.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { translate } from '#server/common/helpers/i18n/translate.js'

function parseExternalHttpUrl(location) {
  if (typeof location !== 'string' || !/^https?:\/\//i.test(location)) {
    return null
  }

  try {
    return new URL(location).href
  } catch {
    return null
  }
}

function isFoundRedirectResponse(response) {
  return Boolean(
    response && !response.isBoom && response.statusCode === statusCodes.found
  )
}

// Breaks Chrome's `Content-Security-Policy: form-action 'self'` redirect-chain
// check when a form submission triggers `/signin-oidc` -> B2C authorize URL,
// preserving Hapi state cookies while starting a fresh non-form navigation.
export function convertExternalSigninRedirect(request, h) {
  const { response } = request
  if (!isFoundRedirectResponse(response)) {
    return h.continue
  }

  const authorizeUrl = parseExternalHttpUrl(response.headers?.location)
  if (!authorizeUrl) {
    return h.continue
  }

  const locale = getLocale(request)

  return h
    .view('auth/sign-in-redirect', {
      authorizeUrl,
      locale,
      title: translate(locale, 'common.nav.signIn'),
      continueText: translate(locale, 'common.continue')
    })
    .code(statusCodes.ok)
    .header('Cache-Control', 'no-store')
    .header('Referrer-Policy', 'no-referrer')
}
