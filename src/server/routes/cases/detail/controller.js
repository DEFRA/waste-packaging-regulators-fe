import Boom from '@hapi/boom'

import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { getCaseDetailViewModel } from './case-detail.service.js'

export const casesDetailController = {
  async handler(request, h) {
    if (!config.get('caseManagement.enabled')) {
      throw Boom.notFound()
    }

    const sessionUser = getSessionUser(request)
    if (getRegulatorCaseManagementNation(sessionUser) == null) {
      throw Boom.forbidden('Session user has no mapped Case Management nation')
    }

    const { caseType, id } = request.params
    const traceId = request.headers[config.get('tracing.header')]
    const locale = getLocale(request)
    const routePrefix = getForwardedPrefix(request)
    const { type, tab } = request.query

    const viewModel = await getCaseDetailViewModel({
      caseType,
      caseId: id,
      sessionUser,
      traceId,
      locale,
      routePrefix,
      listQuery: { type, tab }
    })

    return h
      .view('cases/detail/index', viewModel)
      .header('Cache-Control', 'no-cache, no-store, must-revalidate')
  }
}
