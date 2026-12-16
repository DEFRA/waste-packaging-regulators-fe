import Boom from '@hapi/boom'

import { ApiError } from '#services/apiBaseClient/api-error.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { localeUrl } from '#server/common/helpers/i18n/locale-url.js'
import { pageI18n } from '#server/common/helpers/i18n/translate.js'
import { isPendingCmCase } from '../common/constants.js'
import { getCaseTypeSource } from '../sources/index.js'
import { buildCaseDecision } from './case-decision.js'
import { mapCaseDetailSummary } from './case-summary-mapping.js'

function caseTypesMatch(routeCaseType, actualCaseType) {
  return (
    String(routeCaseType).toUpperCase() === String(actualCaseType).toUpperCase()
  )
}

async function loadCaseRecord(api, caseId, traceId) {
  try {
    return await api.getCase(caseId, traceId)
  } catch (err) {
    if (err instanceof ApiError && err.status === statusCodes.notFound) {
      throw Boom.notFound()
    }
    throw err
  }
}

function buildCasesBacklinkPath(routePrefix, listQuery) {
  const backlinkParams = new URLSearchParams()
  if (listQuery.type) {
    backlinkParams.set('type', listQuery.type)
  }
  if (listQuery.tab) {
    backlinkParams.set('tab', listQuery.tab)
  }
  const backlinkQuery = backlinkParams.toString()
  return backlinkQuery
    ? `${routePrefix}/cases?${backlinkQuery}`
    : `${routePrefix}/cases`
}

function buildCaseDetailBase({
  summary,
  locale,
  routePrefix,
  i18n,
  submissionUnavailable,
  submissionPartial,
  backlinkPath
}) {
  return {
    pageTitle: summary.organisationName,
    heading: summary.organisationName,
    locale,
    caseI18n: i18n,
    routePrefix,
    backlink: localeUrl(backlinkPath, locale),
    backlinkText: i18n.t('backlinkText'),
    caseSummary: summary,
    submissionUnavailable,
    submissionPartial
  }
}

function mergeSubmissionViewModel(
  base,
  submission,
  caseRecord,
  summary,
  decisionContext
) {
  const { submissionI18n, ...submissionFields } = submission
  return {
    ...base,
    ...submissionFields,
    submissionI18n,
    pageTitle: submissionFields.companyName || base.pageTitle,
    heading: submissionFields.companyName || base.heading,
    backlink: base.backlink,
    backlinkText: base.backlinkText,
    caseSubmissionStatusTag: summary.submissionStatus,
    showAssignee: isPendingCmCase(caseRecord),
    assignee: summary.assignee,
    assigneeIsUnassigned:
      !caseRecord.assignedToName && !caseRecord.assignedToId,
    decision: buildCaseDecision({
      caseRecord,
      registrationType: submissionFields.registrationType,
      ...decisionContext
    })
  }
}

export async function getCaseDetailViewModel({
  caseType,
  caseId,
  sessionUser,
  traceId,
  locale,
  routePrefix,
  listQuery = {}
}) {
  const api = createCaseManagementApiService({ sessionUser })
  const caseRecord = await loadCaseRecord(api, caseId, traceId)

  if (!caseTypesMatch(caseType, caseRecord.caseType)) {
    throw Boom.notFound()
  }

  const source = getCaseTypeSource(caseRecord.caseType)
  if (!source) {
    throw Boom.notFound()
  }

  const summary = mapCaseDetailSummary(caseRecord, locale)
  const { submission, submissionUnavailable } = await source.fetchSubmission({
    case: caseRecord,
    traceId,
    locale,
    routePrefix
  })

  const i18n = pageI18n(locale, 'cases.detail')
  const base = buildCaseDetailBase({
    summary,
    locale,
    routePrefix,
    i18n,
    submissionUnavailable,
    submissionPartial: source.submissionPartial,
    backlinkPath: buildCasesBacklinkPath(routePrefix, listQuery)
  })

  const viewModel = submission
    ? mergeSubmissionViewModel(base, submission, caseRecord, summary, {
        sessionUser,
        locale,
        routePrefix,
        listQuery
      })
    : base
  return { ...viewModel, casePending: isPendingCmCase(caseRecord) }
}
