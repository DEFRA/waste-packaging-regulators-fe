import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'
import { translate } from '#server/common/helpers/i18n/translate.js'
import { translateActionLabels } from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { CM_CASE_STATE_ACCEPTED, isPendingCmCase } from '../common/constants.js'

const INSET_BASE = 'cases.detail.decision.inset'

function documentNoun(registrationType, locale) {
  const key =
    registrationType === 'ComplianceScheme' ? 'statement' : 'certificate'
  return translate(
    locale,
    `certificatesOfCompliance.common.documentNoun.${key}`
  )
}

function actionUrl(caseRecord, path, { routePrefix, listQuery, locale }) {
  const params = new URLSearchParams()
  if (listQuery.type) {
    params.set('type', listQuery.type)
  }
  if (listQuery.tab) {
    params.set('tab', listQuery.tab)
  }
  const query = params.toString()
  const base = `${routePrefix}/cases/${encodeURIComponent(caseRecord.caseType)}/${encodeURIComponent(caseRecord.id)}/${path}`
  return localeUrl(query ? `${base}?${query}` : base, locale)
}

// Why someone other than the assignee sees text in place of the buttons, or
// null when there is nothing to say (a cancelled case).
function insetReason(caseRecord) {
  if (isPendingCmCase(caseRecord)) {
    if (!caseRecord.assignedToId) {
      return 'unassigned'
    }
    return caseRecord.assignedToName
      ? 'assignedToOther'
      : 'assignedToOtherUnnamed'
  }
  if (String(caseRecord.stateId).toUpperCase() === CM_CASE_STATE_ACCEPTED) {
    return 'accepted'
  }
  return null
}

/**
 * Only the person a pending case is assigned to can accept or cancel it.
 */
export function canDecideCase(caseRecord, sessionUser) {
  return (
    isPendingCmCase(caseRecord) &&
    Boolean(sessionUser?.id) &&
    caseRecord.assignedToId === sessionUser.id
  )
}

/**
 * The decision part of the case details page. Only the person a pending case is
 * assigned to can accept or cancel it; everyone else sees why not. A concluded
 * case keeps its last assignee, so the assignee is only read while it is pending.
 */
export function buildCaseDecision({
  caseRecord,
  sessionUser,
  registrationType,
  locale,
  routePrefix,
  listQuery = {}
}) {
  if (canDecideCase(caseRecord, sessionUser)) {
    const urlOptions = { routePrefix, listQuery, locale }
    return {
      showAccept: true,
      showCancel: true,
      labels: translateActionLabels(registrationType, locale),
      urls: {
        accept: actionUrl(caseRecord, 'accept', urlOptions),
        cancel: actionUrl(caseRecord, 'cancel/reason', urlOptions)
      },
      inset: null
    }
  }

  const reason = insetReason(caseRecord)
  return {
    showAccept: false,
    showCancel: false,
    inset: reason
      ? {
          reason,
          text: translate(locale, `${INSET_BASE}.${reason}`, {
            documentNoun: documentNoun(registrationType, locale),
            name: caseRecord.assignedToName ?? ''
          })
        }
      : null
  }
}
