import Boom from '@hapi/boom'

import { config } from '#config/config.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { translate } from '#server/common/helpers/i18n/translate.js'
import { getForwardedPrefix } from '#server/common/helpers/proxy/forwarded-prefix.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE } from '../common/constants.js'
import { takeCaseDecisionMessages } from '../common/decision-session.js'
import { buildCaseDecisionMessages } from './case-decision.js'
import { getCaseDetailViewModel } from './case-detail.service.js'

export const casesDetailController = {
  async handler(request, h) {
    if (!config.get('caseManagement.enabled')) {
      throw Boom.notFound()
    }

    const sessionUser = getSessionUser(request)
    if (getRegulatorCaseManagementNation(sessionUser) == null) {
      throw Boom.forbidden(CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE)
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

    const { refused, outcome } = takeCaseDecisionMessages(request.yar, id)
    // A refusal on a case that has closed meanwhile shows nothing, as when a
    // decision page is opened for a closed case.
    const messages = buildCaseDecisionMessages(
      { refused: refused && viewModel.casePending, outcome },
      viewModel.registrationType,
      locale
    )
    const pageTitle = messages.errors
      ? `${translate(locale, 'common.errorPrefix').trim()} ${viewModel.pageTitle}`
      : viewModel.pageTitle

    return h
      .view('cases/detail/index', { ...viewModel, ...messages, pageTitle })
      .header('Cache-Control', 'no-cache, no-store, must-revalidate')
  }
}
