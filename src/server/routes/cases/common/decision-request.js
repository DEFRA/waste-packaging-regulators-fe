import Boom from '@hapi/boom'

import { config } from '#config/config.js'
import { ApiError } from '#services/apiBaseClient/api-error.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { translateCoc } from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { getCertificateOfComplianceDetailViewModel } from '#server/routes/certificatesOfCompliance/detail/detail.service.js'
import { buildCaseUrl } from './case-url.js'
import {
  CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE,
  isPendingCmCase
} from './constants.js'
import { caseDecisionSessionKeys } from './decision-session.js'

/**
 * A case page's address for the case in the request, e.g.
 * caseUrl(request, '/accept') for the accept page.
 */
export function caseUrl(request, suffix = '', extraParams = {}) {
  const { caseType, id } = request.params
  return buildCaseUrl({
    routePrefix: getForwardedPrefix(request),
    caseType,
    id,
    suffix,
    query: request.query,
    extraParams,
    locale: getLocale(request)
  })
}

/**
 * Loads the case an accept or cancel page acts on, with what those pages need.
 * Not found when Case Management is off, the case is missing or another type.
 */
export async function loadCaseForDecision(request) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }

  const sessionUser = getSessionUser(request)
  if (getRegulatorCaseManagementNation(sessionUser) == null) {
    throw Boom.forbidden(CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE)
  }

  const { caseType, id } = request.params
  const traceId = request.headers[config.get('tracing.header')]
  const api = createCaseManagementApiService({ sessionUser })

  let caseRecord
  try {
    caseRecord = await api.getCase(id, traceId)
  } catch (err) {
    if (err instanceof ApiError && err.status === statusCodes.notFound) {
      throw Boom.notFound()
    }
    throw err
  }

  if (
    String(caseType).toUpperCase() !== String(caseRecord.caseType).toUpperCase()
  ) {
    throw Boom.notFound()
  }

  return {
    api,
    caseRecord,
    sessionUser,
    traceId,
    locale: getLocale(request),
    routePrefix: getForwardedPrefix(request)
  }
}

/**
 * The declaration a case is about, as the accept and cancel pages name it.
 */
export async function getDecisionDocument({
  caseRecord,
  traceId,
  locale,
  routePrefix
}) {
  const { companyName, registrationType } =
    await getCertificateOfComplianceDetailViewModel(
      caseRecord.orgId,
      caseRecord.sourceSystemId,
      { traceId, locale, routePrefix }
    )
  const noun =
    registrationType === 'ComplianceScheme' ? 'statement' : 'certificate'
  return {
    companyName,
    registrationType,
    docTypeLower: translateCoc(locale, `common.documentNoun.${noun}`)
  }
}

/**
 * No decision was made: back to the details page, which says why once. A case
 * that is no longer pending goes back without it: its page shows the outcome.
 */
export function refuseDecision(request, h, caseRecord) {
  if (!caseRecord || isPendingCmCase(caseRecord)) {
    request.yar.set(caseDecisionSessionKeys.refused, request.params.id)
  }
  return h.redirect(caseUrl(request))
}
