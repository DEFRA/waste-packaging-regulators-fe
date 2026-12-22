import { config } from '#config/config.js'
import { trimTrailingSlash } from '#services/apiBaseClient/trim-trailing.slash.js'
import { caseManagementHttpRoutes } from './handlers-routes.js'

export function caseManagementHandlers(store) {
  const base = trimTrailingSlash(config.get('caseManagementApi.baseUrl'))
  return caseManagementHttpRoutes(store, base)
}
