import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import { getCsocCaseSubmissionViewModel } from '../detail/csoc-submission.service.js'

export const CSOC_SUBMISSION_PARTIAL =
  'cases/detail/partials/csoc-submission-detail.njk'

export async function fetchCsocSubmission({
  case: caseRecord,
  traceId,
  locale,
  routePrefix
}) {
  const obligationsApi = createWasteObligationsApiService()
  const declaration = await obligationsApi.getComplianceDeclarationOrNull(
    {
      organisationId: caseRecord.orgId,
      id: caseRecord.sourceSystemId
    },
    traceId
  )

  if (!declaration) {
    return { submission: null, submissionUnavailable: true }
  }

  const submission = await getCsocCaseSubmissionViewModel(
    caseRecord.orgId,
    caseRecord.sourceSystemId,
    { traceId, locale, routePrefix }
  )

  return {
    submissionUnavailable: false,
    submission
  }
}
