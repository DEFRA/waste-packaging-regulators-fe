import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'
import { translate } from '#server/common/helpers/i18n/translate.js'
import {
  translateActionLabels,
  translateSuccessBanner
} from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { isPendingCmCase } from '../common/constants.js'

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
 * The decision buttons on the case details page, shown only to the person a
 * pending case is assigned to. A concluded case keeps its last assignee, so the
 * assignee is only read while it is pending.
 */
export function buildCaseDecision({
  caseRecord,
  sessionUser,
  registrationType,
  locale,
  routePrefix,
  listQuery = {}
}) {
  if (!canDecideCase(caseRecord, sessionUser)) {
    return { showAccept: false, showCancel: false }
  }

  const urlOptions = { routePrefix, listQuery, locale }
  return {
    showAccept: true,
    showCancel: true,
    labels: translateActionLabels(registrationType, locale),
    urls: {
      accept: actionUrl(caseRecord, 'accept', urlOptions),
      cancel: actionUrl(caseRecord, 'cancel/reason', urlOptions)
    }
  }
}

/**
 * The error summary after a refused decision, or the banner after an accepted
 * or cancelled one.
 */
export function buildCaseDecisionMessages(
  { refused, outcome },
  registrationType,
  locale
) {
  return {
    errors: refused
      ? {
          summary: [
            { text: translate(locale, 'cases.detail.decision.refused') }
          ]
        }
      : null,
    successBanner: outcome
      ? {
          ...translateSuccessBanner(registrationType, outcome, locale),
          type: outcome
        }
      : null
  }
}
