import { createAccountApiService } from '#services/account-api.service.js'
import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import { createWasteOrganisationsApiService } from '#services/waste-organisations-api.service.js'
import { pageI18n } from '#server/common/helpers/i18n/translate.js'
import { getDeclarationDetail } from '#server/routes/certificatesOfCompliance/detail/detail-fetch.service.js'
import {
  loadPreviousYearDeclarations,
  mapPreviousYears
} from './csoc-submission-history.js'

export async function getCsocCaseSubmissionViewModel(
  organisationId,
  declarationId,
  { traceId, locale = 'en', routePrefix = '' } = {}
) {
  const obligationsApi = createWasteObligationsApiService()
  const organisationsApi = createWasteOrganisationsApiService()
  const accountApi = createAccountApiService()

  const detail = await getDeclarationDetail(
    obligationsApi,
    organisationsApi,
    accountApi,
    organisationId,
    declarationId,
    { traceId, locale, routePrefix }
  )

  const obligationYear =
    detail.complianceYear != null ? Number(detail.complianceYear) : null

  let previousYears = []
  if (obligationYear != null && organisationId != null) {
    const previousYearDeclarations = await loadPreviousYearDeclarations(
      obligationsApi,
      organisationId,
      obligationYear,
      traceId
    )
    previousYears = mapPreviousYears(
      previousYearDeclarations,
      organisationId,
      detail.registrationType,
      locale,
      routePrefix
    )
  }

  return {
    ...detail,
    previousYears,
    submissionI18n: pageI18n(locale, 'cases.detail.submission'),
    locale
  }
}
