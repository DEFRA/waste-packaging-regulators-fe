import { translate } from '#server/common/helpers/i18n/translate.js'
import {
  CASE_LIST_TABS,
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
  CM_CASE_STATE_CLOSED_NO_CHANGE,
  CM_SUBMISSION_STATUS_BY_STATE
} from '#server/routes/cases/common/constants.js'
import { mapCaseListItemToRow } from './case-list-fetch.service.js'
import { NOT_APPLICABLE } from '#server/routes/certificatesOfCompliance/common/constants.js'

const [
  CASE_SEARCH_TAB_UNASSIGNED,
  CASE_SEARCH_TAB_ASSIGNED_TO_ME,
  CASE_SEARCH_TAB_ASSIGNED_TO_TEAM,
  CASE_SEARCH_TAB_COMPLETED
] = CASE_LIST_TABS

const COMPLETED_STATES = new Set([
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_CANCELLED,
  CM_CASE_STATE_CANCELLED_AFTER_REOPEN,
  CM_CASE_STATE_CLOSED_NO_CHANGE
])

function searchDetailTab(item, sessionUserId) {
  if (item.isTerminal) {
    return CASE_SEARCH_TAB_COMPLETED
  }
  if (item.assignedToId) {
    if (sessionUserId && item.assignedToId === sessionUserId) {
      return CASE_SEARCH_TAB_ASSIGNED_TO_ME
    }
    return CASE_SEARCH_TAB_ASSIGNED_TO_TEAM
  }
  return CASE_SEARCH_TAB_UNASSIGNED
}

export function mapCaseApiItemToSearchDisplayRow(
  item,
  locale,
  sessionUserId = null
) {
  const row = mapCaseListItemToRow(item)
  const stateKey = String(row.submissionStatus ?? '').toUpperCase()
  const unassignedLabel = translate(locale, 'cases.detail.summary.unassigned')

  const isCompleted = COMPLETED_STATES.has(stateKey)
  const assignedTo = isCompleted
    ? NOT_APPLICABLE
    : (row.assignedTo ?? unassignedLabel)
  const actionedBy = isCompleted
    ? (item.closedByName ?? NOT_APPLICABLE)
    : NOT_APPLICABLE

  return {
    caseId: row.caseId,
    organisationName: row.organisationName,
    organisationReferenceNumber: row.organisationId,
    submissionStatus:
      CM_SUBMISSION_STATUS_BY_STATE[stateKey] ?? row.submissionStatus,
    dateSubmitted: row.dateSubmitted,
    assignedTo,
    actionedBy,
    detailTab: searchDetailTab(item, sessionUserId)
  }
}
