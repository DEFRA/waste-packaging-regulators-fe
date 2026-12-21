import { config } from '#config/config.js'
import { getSessionUser } from '#server/common/helpers/get-session-user.js'
import { getRegulatorCountryCode } from '#server/common/helpers/regulator-country-code.js'
import { getLocale } from '#server/common/helpers/i18n/get-locale.js'
import { assertOptionalLang } from '#server/common/helpers/query-validation.js'
import { VALID_ORGANISATION_TYPES } from '../common/constants.js'
import { getComplianceReport } from './report.service.js'

function validateDownloadQuery(query) {
  if (!VALID_ORGANISATION_TYPES.includes(query.organisation_type)) {
    throw new Error('Invalid organisation_type')
  }
  assertOptionalLang(query.lang)
  return query
}

export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export const certificatesOfComplianceDownloadController = {
  validate: {
    query: validateDownloadQuery
  },
  async handler(request, h) {
    const { organisation_type: organisationType } = request.query

    const traceId = request.headers[config.get('tracing.header')]
    const sessionUser = getSessionUser(request)
    const country = getRegulatorCountryCode(sessionUser)

    if (country == null && sessionUser != null) {
      request.logger.warn(
        'Session user has no mapped nationId; compliance report will not be filtered by country'
      )
    }

    const { filename, buffer } = await getComplianceReport(
      organisationType,
      traceId,
      country,
      getLocale(request)
    )

    return h
      .response(buffer)
      .type(XLSX_CONTENT_TYPE)
      .header('content-disposition', `attachment; filename="${filename}"`)
      .header('Cache-Control', 'no-store')
  }
}
