import { statusCodes } from '#server/common/constants/status-codes.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { translate } from '#server/common/helpers/i18n/translate.js'

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '"': '&quot;',
  "'": '&#39;',
  '<': '&lt;',
  '>': '&gt;'
}

function escapeHtml(value) {
  return String(value).replace(/[&"'<>]/g, (char) => HTML_ESCAPE_MAP[char])
}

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

export function buildSigninRedirectHtml(authorizeUrl, locale) {
  const safeUrl = escapeHtml(authorizeUrl)
  const safeLocale = escapeHtml(locale)
  const title = escapeHtml(translate(locale, 'common.nav.signIn'))
  const continueText = escapeHtml(translate(locale, 'common.continue'))

  return `<!DOCTYPE html><html lang="${safeLocale}"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safeUrl}"><title>${title}</title></head><body><p><a href="${safeUrl}">${continueText}</a></p></body></html>`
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
  const html = buildSigninRedirectHtml(authorizeUrl, locale)

  return (
    h
      .response(html)
      .code(statusCodes.ok)
      // Blankie only adds CSP when content-type is exact `'text/html'`; Hapi appends `; charset=utf-8` on send.
      .type('text/html')
      .header('Cache-Control', 'no-store')
      .header('Referrer-Policy', 'no-referrer')
  )
}
