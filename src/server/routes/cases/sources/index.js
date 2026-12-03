import { fetchCsocSubmission, CSOC_SUBMISSION_PARTIAL } from './csoc.js'

const SOURCES_BY_CASE_TYPE = new Map([
  [
    'CSOC',
    {
      fetchSubmission: fetchCsocSubmission,
      submissionPartial: CSOC_SUBMISSION_PARTIAL
    }
  ]
])

export function getCaseTypeSource(caseType) {
  if (!caseType) {
    return null
  }
  return SOURCES_BY_CASE_TYPE.get(String(caseType).toUpperCase()) ?? null
}
