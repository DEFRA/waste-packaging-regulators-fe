/** Case Management case types shown on the certificates-of-compliance case list. */
export const CM_CASE_TYPE_CSOC = 'CSoC'
export const CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE =
  'CSoCCancelledAfterAcceptance'

export const CSOC_LIST_CASE_TYPES = [
  CM_CASE_TYPE_CSOC,
  CM_CASE_TYPE_CSOC_CANCELLED_AFTER_ACCEPTANCE
]

/** Case Management CSoC lifecycle states (API `stateId` values). */
export const CM_CASE_STATE_SUBMITTED = 'SUBMITTED'
export const CM_CASE_STATE_ACCEPTED = 'ACCEPTED'
export const CM_CASE_STATE_CANCELLED = 'CANCELLED'

/** Display labels for submission-status tags on the case list and case detail. */
export const CM_SUBMISSION_STATUS_BY_STATE = {
  [CM_CASE_STATE_SUBMITTED]: 'Pending',
  [CM_CASE_STATE_ACCEPTED]: 'Accepted',
  [CM_CASE_STATE_CANCELLED]: 'Cancelled'
}

/** The case list's tabs (the `tab` query parameter). */
export const CASE_LIST_TABS = [
  'unassigned',
  'assigned-to-me',
  'assigned-to-team',
  'completed'
]

export function isPendingCmCase(caseRecord) {
  return (
    String(caseRecord.stateId).toUpperCase() === CM_CASE_STATE_SUBMITTED &&
    !caseRecord.isTerminal
  )
}

/** English summary-list labels (must match `cases.detail.submission.summary` in en.json). */
export const CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL = 'Assigned to'

/** Fragment used when the assignee is rendered with hint styling in HTML assertions. */
export const CASE_DETAIL_HTML_UNASSIGNED_ASSIGNEE = 'govuk-hint">Unassigned'
