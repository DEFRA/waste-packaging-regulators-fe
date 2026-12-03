import {
  formatDate,
  formatHistoryDate
} from '#server/routes/certificatesOfCompliance/common/dates.js'
import { pageI18n } from '#server/common/helpers/i18n/translate.js'

const SUBMISSION_STATUS_BY_STATE = {
  SUBMITTED: 'Pending',
  ACCEPTED: 'Accepted',
  CANCELLED: 'Cancelled'
}

function displayFieldValue(displayData, fieldName) {
  const field = displayData?.[fieldName]
  if (field == null) {
    return null
  }
  if (typeof field === 'object' && field !== null && 'value' in field) {
    return field.value ?? null
  }
  return String(field)
}

function resolvePerformedByName(entry, i18n) {
  if (
    entry.action === 'case-created' ||
    (entry.performedById && String(entry.performedById).startsWith('service:'))
  ) {
    return i18n.t('timeline.system')
  }
  return (
    entry.performedByName ??
    entry.performedById ??
    i18n.t('timeline.unknownActor')
  )
}

function mapTimelineDetailText(entry) {
  const { details = {} } = entry
  if (details.text) {
    return details.text
  }
  if (details.reason) {
    return details.reason
  }
  if (details.actionDisplayName && details.toStateId) {
    return details.actionDisplayName
  }
  return ''
}

export function mapTimelineRow(entry, locale, i18n) {
  return {
    when: formatHistoryDate(entry.performedAt, locale) ?? '',
    action: entry.actionDisplayName ?? entry.action ?? '',
    by: resolvePerformedByName(entry, i18n),
    detail: mapTimelineDetailText(entry)
  }
}

export function mapCaseDetailSummary(caseRecord, locale) {
  const i18n = pageI18n(locale, 'cases.detail')
  const displayData = caseRecord.displayData ?? {}
  const organisationName =
    displayFieldValue(displayData, 'organisationName') ??
    i18n.t('summary.unknownOrganisation')
  const submissionStatus =
    SUBMISSION_STATUS_BY_STATE[caseRecord.stateId] ?? caseRecord.stateId

  return {
    caseId: caseRecord.id,
    organisationName,
    submissionStatus,
    submittedAt: formatDate(caseRecord.submittedAt, locale),
    assignee:
      caseRecord.assignedToName ??
      (caseRecord.assignedToId
        ? caseRecord.assignedToId
        : i18n.t('summary.unassigned')),
    decisionReason: caseRecord.isTerminal
      ? (caseRecord.decision?.reason ?? null)
      : null,
    timeline: (caseRecord.timeline ?? []).map((entry) =>
      mapTimelineRow(entry, locale, i18n)
    )
  }
}
