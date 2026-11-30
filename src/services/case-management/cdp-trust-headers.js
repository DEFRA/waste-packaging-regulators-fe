import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'

function textOrEmpty(value) {
  return value == null ? '' : String(value)
}

export function buildCaseManagementTrustHeaders({
  sessionUser,
  clientId,
  authKey
}) {
  const nation = getRegulatorCaseManagementNation(sessionUser)

  const headers = {
    'x-cdp-client-id': clientId,
    'x-cdp-user-id': textOrEmpty(sessionUser?.id),
    'x-cdp-user-name': textOrEmpty(sessionUser?.name),
    'x-cdp-user-nation': nation ?? '',
    'x-cdp-user-email': textOrEmpty(sessionUser?.email)
  }

  if (!authKey) {
    return headers
  }

  return {
    ...headers,
    'x-cdp-auth-key': authKey
  }
}
