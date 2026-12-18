import { fetchCsocSubmission, CSOC_SUBMISSION_PARTIAL } from './csoc.js'

const csocSubmissionSource = {
  fetchSubmission: fetchCsocSubmission,
  submissionPartial: CSOC_SUBMISSION_PARTIAL
}

const SOURCES_BY_CASE_TYPE = new Map([
  ['CSOC', csocSubmissionSource],
  ['CSOCCANCELLEDAFTERACCEPTANCE', csocSubmissionSource]
])

export function getCaseTypeSource(caseType) {
  if (!caseType) {
    return null
  }
  return SOURCES_BY_CASE_TYPE.get(String(caseType).toUpperCase()) ?? null
}
