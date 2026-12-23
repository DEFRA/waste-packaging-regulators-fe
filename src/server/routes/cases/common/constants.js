/** Case type for certificates / statements of compliance in Case Management. */
export const CM_CASE_TYPE_CSOC = 'CSoC'

/** Case Management CSoC lifecycle states (API `stateId` values). */
export const CM_CASE_STATE_SUBMITTED = 'SUBMITTED'
export const CM_CASE_STATE_ACCEPTED = 'ACCEPTED'
export const CM_CASE_STATE_CANCELLED = 'CANCELLED'
export const CM_CASE_STATE_CANCELLED_AFTER_REOPEN = 'CANCELLED_AFTER_REOPEN'
export const CM_CASE_STATE_CLOSED_NO_CHANGE = 'CLOSED_NO_CHANGE'

/** Display labels for submission-status tags on the case list and case detail. */
export const CM_SUBMISSION_STATUS_BY_STATE = {
  [CM_CASE_STATE_SUBMITTED]: 'Pending',
  [CM_CASE_STATE_ACCEPTED]: 'Accepted',
  [CM_CASE_STATE_CANCELLED]: 'Cancelled',
  [CM_CASE_STATE_CANCELLED_AFTER_REOPEN]: 'Cancelled',
  [CM_CASE_STATE_CLOSED_NO_CHANGE]: 'Accepted'
}

/** The case list's tabs (the `tab` query parameter). */
export const CASE_LIST_TABS = [
  'unassigned',
  'assigned-to-me',
  'assigned-to-team',
  'completed'
]

export const CM_SESSION_USER_NATION_FORBIDDEN_MESSAGE =
  'Session user has no mapped Case Management nation'

/** Case Management `GET /cases/search` sort token (declaration date submitted). */
export const CM_SEARCH_SORT_DATE_SUBMITTED = 'dateSubmitted'

export const CM_SEARCH_SORT_DIR_DESC = 'desc'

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
