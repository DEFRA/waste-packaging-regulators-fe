import { translate } from '#server/common/helpers/i18n/translate.js'
import {
  translateActionLabels,
  translateSuccessBanner
} from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { buildCaseUrl } from '../common/case-url.js'
import { isPendingCmCase } from '../common/constants.js'

function actionUrl(caseRecord, path, { routePrefix, listQuery, locale }) {
  return buildCaseUrl({
    routePrefix,
    caseType: caseRecord.caseType,
    id: caseRecord.id,
    suffix: `/${path}`,
    query: listQuery,
    locale
  })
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
 * Whether the details page says why a decision was refused: not for a case the
 * person closed themselves, or for a reopened one.
 */
export function explainsRefusal(caseRecord, sessionUser) {
  return (
    isPendingCmCase(caseRecord) ||
    (caseRecord.isTerminal && caseRecord.closedById !== sessionUser?.id)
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
