import { isDecisionRefused } from '#services/case-management-api.service.js'
import {
  cocPageI18n,
  translateCoc
} from '#server/routes/certificatesOfCompliance/common/locale-strings.js'
import { getCertificateOfComplianceDetailViewModel } from '#server/routes/certificatesOfCompliance/detail/detail.service.js'
import { canDecideCase } from '../detail/case-decision.js'
import { caseDecisionSessionKeys } from '../common/decision-session.js'
import {
  caseUrl,
  loadCaseForDecision,
  refuseDecision
} from '../common/decision-request.js'

async function renderForm(request, h, context, errors = null) {
  const { caseRecord, traceId, locale, routePrefix } = context
  const { companyName, registrationType } =
    await getCertificateOfComplianceDetailViewModel(
      caseRecord.orgId,
      caseRecord.sourceSystemId,
      { traceId, locale, routePrefix }
    )

  const i18n = cocPageI18n(locale, 'accept')
  const docTypeLower = translateCoc(
    locale,
    `common.documentNoun.${registrationType === 'ComplianceScheme' ? 'statement' : 'certificate'}`
  )
  const titleVerb = i18n.t(errors ? 'titleVerb.error' : 'titleVerb.accept')

  return h.view('certificatesOfCompliance/accept/index', {
    pageTitle: `${titleVerb} ${docTypeLower} — ${companyName}`,
    backlink: caseUrl(request),
    formAction: caseUrl(request, '/accept'),
    companyName,
    docTypeLower,
    errors,
    locale,
    i18n
  })
}

function requiredChoiceErrors(locale) {
  const text = cocPageI18n(locale, 'accept').t('error')
  return {
    summary: [{ text, href: '#confirm-accept' }],
    confirmAccept: { text }
  }
}

export const casesAcceptGetController = {
  async handler(request, h) {
    const context = await loadCaseForDecision(request)
    if (!canDecideCase(context.caseRecord, context.sessionUser)) {
      return refuseDecision(request, h)
    }
    return renderForm(request, h, context)
  }
}

export const casesAcceptPostController = {
  async handler(request, h) {
    const context = await loadCaseForDecision(request)
    const choice = request.payload?.['confirm-accept']

    if (choice === 'no') {
      return h.redirect(caseUrl(request))
    }
    if (choice !== 'yes') {
      return renderForm(
        request,
        h,
        context,
        requiredChoiceErrors(context.locale)
      )
    }
    if (!canDecideCase(context.caseRecord, context.sessionUser)) {
      return refuseDecision(request, h)
    }

    const { api, caseRecord, sessionUser, traceId } = context
    try {
      await api.applyAction(
        caseRecord.id,
        'accept',
        { actorName: sessionUser.name, actorEmail: sessionUser.email },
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
      outcome: 'accepted'
    })
    return h.redirect(caseUrl(request))
  }
}
