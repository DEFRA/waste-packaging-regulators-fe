import { config } from '#config/config.js'
import { getServiceOAuthAccessToken } from '#services/apiBaseClient/oauth-token.js'
import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import { createWasteOrganisationsApiService } from '#services/waste-organisations-api.service.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { previewCancellationTemplate } from '#services/govuk-notify.service.js'
import { generateToken } from '#services/aws/generate-token.js'
import { cancellationEmailTemplateIds } from '#server/routes/certificatesOfCompliance/cancel/cancellation-email-templates.js'
import { buildCancellationNotificationParameters } from '#server/routes/certificatesOfCompliance/actions/cancellation-notification-parameters.js'
import { trimTrailingSlash } from '#services/apiBaseClient/trim-trailing.slash.js'

const HEALTH_CHECK_TIMEOUT_MS = 5000

const HEALTH_CHECK_CASE_MANAGEMENT_USER = {
  id: '00000000-0000-4000-8000-00000000f001',
  name: 'Health Check',
  email: 'health-check@regulator.example',
  nationId: 1
}

const HEALTH_CHECK_NOTIFY_PERSONALISATION = {
  ...buildCancellationNotificationParameters({
    registrationType: 'DirectProducer',
    environmentalRegulator: 'EA'
  }),
  year: 2027,
  regulatorEmail: 'packagingproducers@environment-agency.gov.uk',
  firstName: 'Health',
  lastName: 'Check'
}

async function checkWasteObligationsApi() {
  const service = createWasteObligationsApiService({
    requestTimeoutMs: HEALTH_CHECK_TIMEOUT_MS
  })
  await service.listComplianceDeclarations({ pageSize: 1 })
}

async function checkWasteOrganisationsApi() {
  const service = createWasteOrganisationsApiService({
    requestTimeoutMs: HEALTH_CHECK_TIMEOUT_MS
  })
  await service.listComplianceOrganisations({})
}

async function checkAccountApiToken() {
  await getServiceOAuthAccessToken({
    clientId: config.get('accountApi.clientId'),
    clientSecret: config.get('accountApi.clientSecret'),
    scope: config.get('accountApi.scope'),
    tokenEndpoint: config.get('accountApi.tokenEndpoint')
  })
}

async function checkGovukNotify() {
  await previewCancellationTemplate(
    cancellationEmailTemplateIds.producerRequested.en,
    HEALTH_CHECK_NOTIFY_PERSONALISATION
  )
}

async function checkCaseManagementApi() {
  const service = createCaseManagementApiService({
    sessionUser: HEALTH_CHECK_CASE_MANAGEMENT_USER,
    requestTimeoutMs: HEALTH_CHECK_TIMEOUT_MS
  })
  await service.listCases({ caseType: 'CSoC', pageSize: 1 })
}

async function checkWastePackagingRegulators(sts) {
  const audience = config.get('caseManagementApi.webIdentityAudience')
  if (!audience) {
    throw new Error('WebIdentity audience is not configured')
  }

  const token = await generateToken(
    sts,
    audience,
    HEALTH_CHECK_TIMEOUT_MS,
    AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS)
  )
  const baseUrl = trimTrailingSlash(config.get('caseManagementApi.baseUrl'))
  const response = await fetch(`${baseUrl}/health/secure`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS)
  })

  if (!response.ok) {
    throw new Error(`health/secure responded with status ${response.status}`)
  }
}

export async function runHealthChecks({ sts } = {}) {
  const caseManagementEnabled = config.get('caseManagement.enabled')

  const [
    obligations,
    organisations,
    accountToken,
    notify,
    secure,
    caseManagement
  ] = await Promise.allSettled([
    checkWasteObligationsApi(),
    checkWasteOrganisationsApi(),
    checkAccountApiToken(),
    checkGovukNotify(),
    caseManagementEnabled ? checkWastePackagingRegulators(sts) : undefined,
    caseManagementEnabled ? checkCaseManagementApi() : undefined
  ])

  const checks = {
    'waste-obligations': toCheckResult(obligations),
    'waste-organisations': toCheckResult(organisations),
    'account-token': toCheckResult(accountToken),
    'govuk-notify': toCheckResult(notify)
  }
  if (caseManagementEnabled) {
    checks['case-management-secure'] = toCheckResult(secure)
    checks['case-management'] = toCheckResult(caseManagement)
  }

  const allOk = Object.values(checks).every((c) => c.ok)

  return { message: allOk ? 'success' : 'degraded', checks }
}

function toCheckResult(settled) {
  if (settled.status === 'fulfilled') {
    return { ok: true }
  }
  return { ok: false, error: settled.reason?.message ?? String(settled.reason) }
}
