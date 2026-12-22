import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'
import { VALID_ORGANISATION_TYPES } from '#server/routes/certificatesOfCompliance/common/constants.js'
import { CASE_LIST_TABS } from './constants.js'

const ALLOWED_LIST_VALUES = {
  type: VALID_ORGANISATION_TYPES,
  tab: CASE_LIST_TABS
}

/**
 * The list tab (`type`, `tab`) from a request's query, keeping only allowed
 * values, so nothing else is carried into links or redirects.
 */
export function listQueryParams(query = {}) {
  const params = new URLSearchParams()
  for (const [name, allowed] of Object.entries(ALLOWED_LIST_VALUES)) {
    if (allowed.includes(query[name])) {
      params.set(name, query[name])
    }
  }
  return params
}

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
  const params = listQueryParams(query)
  for (const [name, value] of Object.entries(extraParams)) {
    if (value) {
      params.set(name, value)
    }
  }
  const search = params.toString()
  const path = `${routePrefix}/cases/${encodeURIComponent(caseType)}/${encodeURIComponent(id)}${suffix}`
  return localeUrl(search ? `${path}?${search}` : path, locale)
}
