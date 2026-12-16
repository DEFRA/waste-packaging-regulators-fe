import { isDecisionRefused } from '#services/case-management-api.service.js'
import { cocPageI18n } from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { renderCancellationEmailPreview } from '#server/routes/certificatesOfCompliance/cancel/controller.js'
import {
  buildCancelReasonItems,
  getCancelReasonLabel,
  isValidCancelReason
} from '#server/routes/certificatesOfCompliance/cancel/reasons.js'
import { canDecideCase } from '../detail/case-decision.js'
import { caseDecisionSessionKeys } from '../common/decision-session.js'
import {
  caseUrl,
  getDecisionDocument,
  loadCaseForDecision,
  refuseDecision
} from '../common/decision-request.js'

const reasonUrl = (request, reason) =>
  caseUrl(request, '/cancel/reason', { reason })
const checkUrl = (request, reason) =>
  caseUrl(request, '/cancel/check', { reason })

function reasonErrors(docTypeLower, locale) {
  const text = cocPageI18n(locale, 'cancel').t('reason.error', {
    docTypeLower
  })
  return {
    summary: [{ text, href: '#cancel-reason' }],
    cancelReason: { text }
  }
}

async function renderReasonForm(
  request,
  h,
  context,
  { selected = null, showError = false } = {}
) {
  const { locale } = context
  const { companyName, registrationType, docTypeLower } =
    await getDecisionDocument(context)
  const i18n = cocPageI18n(locale, 'cancel')
  const errors = showError ? reasonErrors(docTypeLower, locale) : null
  const titleVerb = i18n.t(
    errors ? 'reason.titleVerb.error' : 'reason.titleVerb.cancel'
  )

  return h.view('certificatesOfCompliance/cancel/reason', {
    pageTitle: `${titleVerb} ${docTypeLower} — ${companyName}`,
    backlink: caseUrl(request),
    formAction: caseUrl(request, '/cancel/reason'),
    companyName,
    docTypeLower,
    reasonItems: buildCancelReasonItems(registrationType, selected, locale),
    errors,
    locale,
    i18n
  })
}

/**
 * Loads the case for a cancel step that needs a chosen reason. Returns a
 * response instead when the caller can't decide or has no valid reason yet.
 */
async function loadCancelStep(request, h, reason) {
  const context = await loadCaseForDecision(request)
  if (!canDecideCase(context.caseRecord, context.sessionUser)) {
    return { response: refuseDecision(request, h, context.caseRecord) }
  }
  if (!isValidCancelReason(reason)) {
    return { response: h.redirect(reasonUrl(request, null)) }
  }
  return { context }
}

export const casesCancelReasonGetController = {
  async handler(request, h) {
    const context = await loadCaseForDecision(request)
    if (!canDecideCase(context.caseRecord, context.sessionUser)) {
      return refuseDecision(request, h, context.caseRecord)
    }
    const { reason } = request.query
    return renderReasonForm(request, h, context, {
      selected: isValidCancelReason(reason) ? reason : null
    })
  }
}

export const casesCancelReasonPostController = {
  async handler(request, h) {
    const context = await loadCaseForDecision(request)
    if (!canDecideCase(context.caseRecord, context.sessionUser)) {
      return refuseDecision(request, h, context.caseRecord)
    }
    const reason = request.payload?.['cancel-reason']
    if (!isValidCancelReason(reason)) {
      return renderReasonForm(request, h, context, {
        selected: reason ?? null,
        showError: true
      })
    }
    return h.redirect(checkUrl(request, reason))
  }
}

export const casesCancelCheckGetController = {
  async handler(request, h) {
    const { reason } = request.query
    const { response, context } = await loadCancelStep(request, h, reason)
    if (response) {
      return response
    }

    const { locale } = context
    const { companyName, registrationType, docTypeLower } =
      await getDecisionDocument(context)
    const i18n = cocPageI18n(locale, 'cancel')

    return h.view('certificatesOfCompliance/cancel/check', {
      pageTitle: i18n.t('check.pageTitle', { companyName }),
      backlink: reasonUrl(request, reason),
      companyName,
      docTypeLower,
      reason,
      reasonLabel: getCancelReasonLabel(registrationType, reason, locale),
      reasonPath: reasonUrl(request, reason),
      emailPreviewUrl: caseUrl(request, '/cancel/email-preview', { reason }),
      cancelActionUrl: caseUrl(request, '/cancel', { reason }),
      locale,
      i18n
    })
  }
}

export const casesCancelEmailPreviewGetController = {
  async handler(request, h) {
    const { reason } = request.query
    const { response, context } = await loadCancelStep(request, h, reason)
    if (response) {
      return response
    }

    const { caseRecord, locale } = context
    return renderCancellationEmailPreview(request, h, {
      organisationId: caseRecord.orgId,
      id: caseRecord.sourceSystemId,
      reason,
      locale
    })
  }
}

/**
 * Never cancels: a GET lands here when the sign-in round trip returns the user
 * to the cancel POST address.
 */
export const casesCancelGetController = {
  handler(request, h) {
    const { reason } = request.query
    return h.redirect(
      checkUrl(request, isValidCancelReason(reason) ? reason : null)
    )
  }
}

export const casesCancelPostController = {
  async handler(request, h) {
    const reason = request.payload?.['cancel-reason']
    const { response, context } = await loadCancelStep(request, h, reason)
    if (response) {
      return response
    }

    const { api, caseRecord, sessionUser, traceId } = context
    const { registrationType } = await getDecisionDocument(context)
    try {
      await api.applyAction(
        caseRecord.id,
        'cancel',
        {
          // The English label, as the certificates cancel journey sends to Waste Obligations.
          decision: {
            reason: getCancelReasonLabel(registrationType, reason, 'en')
          },
          actorName: sessionUser.name,
          actorEmail: sessionUser.email
        },
        traceId
      )
    } catch (err) {
      if (isDecisionRefused(err)) {
        return refuseDecision(request, h)
      }
      throw err
    }

    request.yar.set(caseDecisionSessionKeys.outcome, {
      caseId: caseRecord.id,
      outcome: 'cancelled'
    })
    return h.redirect(caseUrl(request))
  }
}
