import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'

/**
 * A case page's address, keeping the list tab (`type`, `tab`) and the
 * language. Extra query parameters are added when they have a value.
 */
export function buildCaseUrl({
  routePrefix = '',
  caseType,
  id,
  suffix = '',
  query = {},
  extraParams = {},
  locale
}) {
  const params = new URLSearchParams()
  for (const name of ['type', 'tab']) {
    if (query[name]) {
      params.set(name, query[name])
    }
  }
  for (const [name, value] of Object.entries(extraParams)) {
    if (value) {
      params.set(name, value)
    }
  }
  const search = params.toString()
  const path = `${routePrefix}/cases/${encodeURIComponent(caseType)}/${encodeURIComponent(id)}${suffix}`
  return localeUrl(search ? `${path}?${search}` : path, locale)
}
