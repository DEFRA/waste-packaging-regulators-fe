import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const configValues = vi.hoisted(() => ({}))

vi.mock('#config/config.js', () => ({
  config: {
    get: vi.fn((key) => configValues[key])
  }
}))

vi.mock('#services/apiBaseClient/oauth-token.js', () => ({
  getServiceOAuthAccessToken: vi.fn()
}))

vi.mock('#services/waste-obligations-api.service.js', () => ({
  createWasteObligationsApiService: vi.fn()
}))

vi.mock('#services/waste-organisations-api.service.js', () => ({
  createWasteOrganisationsApiService: vi.fn()
}))

vi.mock('#services/govuk-notify.service.js', () => ({
  previewCancellationTemplate: vi.fn()
}))

vi.mock('#services/case-management-api.service.js', () => ({
  createCaseManagementApiService: vi.fn()
}))

vi.mock('#services/aws/generate-token.js', () => ({
  generateToken: vi.fn()
}))

import { runHealthChecks } from './health.service.js'
import { getServiceOAuthAccessToken } from '#services/apiBaseClient/oauth-token.js'
import { createWasteObligationsApiService } from '#services/waste-obligations-api.service.js'
import { createWasteOrganisationsApiService } from '#services/waste-organisations-api.service.js'
import { previewCancellationTemplate } from '#services/govuk-notify.service.js'
import { createCaseManagementApiService } from '#services/case-management-api.service.js'
import { generateToken } from '#services/aws/generate-token.js'
import { cancellationEmailTemplateIds } from '#server/routes/certificatesOfCompliance/cancel/cancellation-email-templates.js'

const sts = { send: vi.fn() }

describe('runHealthChecks', () => {
  let obligationsService
  let organisationsService
  let caseManagementService
  let fetchMock

  beforeEach(() => {
    Object.assign(configValues, {
      'accountApi.clientId': 'test-client-id',
      'accountApi.clientSecret': 'test-client-secret',
      'accountApi.scope': 'api://test/.default',
      'accountApi.tokenEndpoint': 'https://login.test/token',
      'caseManagement.enabled': true,
      'caseManagementApi.baseUrl': 'https://case-management.test/',
      'caseManagementApi.webIdentityAudience': 'api://case-management'
    })
    obligationsService = {
      listComplianceDeclarations: vi.fn().mockResolvedValue({})
    }
    organisationsService = {
      listComplianceOrganisations: vi.fn().mockResolvedValue({})
    }
    caseManagementService = {
      listCases: vi.fn().mockResolvedValue({ items: [], totalCount: 0 })
    }
    createWasteObligationsApiService.mockReturnValue(obligationsService)
    createWasteOrganisationsApiService.mockReturnValue(organisationsService)
    createCaseManagementApiService.mockReturnValue(caseManagementService)
    getServiceOAuthAccessToken.mockResolvedValue('test-token')
    previewCancellationTemplate.mockResolvedValue({
      subject: 'Preview subject',
      body: '<p>Preview body</p>'
    })
    generateToken.mockResolvedValue('web-identity-token')
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns success when all checks pass', async () => {
    const result = await runHealthChecks({ sts })

    expect(result.message).toBe('success')
    expect(result.checks['case-management-secure']).toEqual({
      ok: true
    })
    expect(result.checks['waste-obligations']).toEqual({ ok: true })
    expect(result.checks['waste-organisations']).toEqual({ ok: true })
    expect(result.checks['account-token']).toEqual({ ok: true })
    expect(result.checks['govuk-notify']).toEqual({ ok: true })
    expect(result.checks['case-management']).toEqual({ ok: true })
  })

  it('calls case management with pageSize 1 and a 5s timeout', async () => {
    await runHealthChecks()

    expect(createCaseManagementApiService).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionUser: expect.objectContaining({
          nationId: 1,
          email: 'health-check@regulator.example'
        }),
        requestTimeoutMs: 5000
      })
    )
    expect(caseManagementService.listCases).toHaveBeenCalledWith({
      caseType: 'CSoC',
      pageSize: 1
    })
  })

  it('skips the case management check when case management is disabled', async () => {
    // Arrange
    configValues['caseManagement.enabled'] = false

    // Act
    const result = await runHealthChecks()

    // Assert
    expect(result.message).toBe('success')
    expect(Object.keys(result.checks)).toEqual([
      'waste-obligations',
      'waste-organisations',
      'account-token',
      'govuk-notify'
    ])
    expect(createCaseManagementApiService).not.toHaveBeenCalled()
  })

  it('calls waste obligations with pageSize 1 and a 5s timeout', async () => {
    await runHealthChecks()

    expect(createWasteObligationsApiService).toHaveBeenCalledWith({
      requestTimeoutMs: 5000
    })
    expect(obligationsService.listComplianceDeclarations).toHaveBeenCalledWith({
      pageSize: 1
    })
  })

  it('calls waste organisations with default params and a 5s timeout', async () => {
    await runHealthChecks()

    expect(createWasteOrganisationsApiService).toHaveBeenCalledWith({
      requestTimeoutMs: 5000
    })
    expect(
      organisationsService.listComplianceOrganisations
    ).toHaveBeenCalledWith({})
  })

  it('calls getServiceOAuthAccessToken with account API config', async () => {
    await runHealthChecks()

    expect(getServiceOAuthAccessToken).toHaveBeenCalledWith({
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      scope: 'api://test/.default',
      tokenEndpoint: 'https://login.test/token'
    })
  })

  it('calls previewCancellationTemplate with expected templateId and personalisation', async () => {
    await runHealthChecks()

    expect(previewCancellationTemplate).toHaveBeenCalledWith(
      cancellationEmailTemplateIds.producerRequested.en,
      expect.objectContaining({
        firstName: 'Health',
        lastName: 'Check',
        certOrStatementBullet: expect.any(String)
      })
    )
  })

  it('returns degraded and records the error when waste obligations fails', async () => {
    obligationsService.listComplianceDeclarations.mockRejectedValue(
      new Error('Connection refused')
    )

    const result = await runHealthChecks()

    expect(result.message).toBe('degraded')
    expect(result.checks['waste-obligations']).toEqual({
      ok: false,
      error: 'Connection refused'
    })
    expect(result.checks['waste-organisations']).toEqual({ ok: true })
    expect(result.checks['account-token']).toEqual({ ok: true })
    expect(result.checks['govuk-notify']).toEqual({ ok: true })
  })

  it('returns degraded and records the error when waste organisations fails', async () => {
    organisationsService.listComplianceOrganisations.mockRejectedValue(
      new Error('timeout')
    )

    const result = await runHealthChecks()

    expect(result.message).toBe('degraded')
    expect(result.checks['waste-organisations']).toEqual({
      ok: false,
      error: 'timeout'
    })
    expect(result.checks['waste-obligations']).toEqual({ ok: true })
    expect(result.checks['account-token']).toEqual({ ok: true })
    expect(result.checks['govuk-notify']).toEqual({ ok: true })
  })

  it('returns degraded and records the error when the account token check fails', async () => {
    getServiceOAuthAccessToken.mockRejectedValue(
      new Error('OAuth token request failed (401 Unauthorized)')
    )

    const result = await runHealthChecks()

    expect(result.message).toBe('degraded')
    expect(result.checks['account-token']).toEqual({
      ok: false,
      error: 'OAuth token request failed (401 Unauthorized)'
    })
    expect(result.checks['waste-obligations']).toEqual({ ok: true })
    expect(result.checks['waste-organisations']).toEqual({ ok: true })
    expect(result.checks['govuk-notify']).toEqual({ ok: true })
  })

  it('returns degraded and records the error when govuk notify fails', async () => {
    previewCancellationTemplate.mockRejectedValue(
      new Error('GOV.UK Notify API key is not configured')
    )

    const result = await runHealthChecks()

    expect(result.message).toBe('degraded')
    expect(result.checks['govuk-notify']).toEqual({
      ok: false,
      error: 'GOV.UK Notify API key is not configured'
    })
    expect(result.checks['waste-obligations']).toEqual({ ok: true })
    expect(result.checks['waste-organisations']).toEqual({ ok: true })
    expect(result.checks['account-token']).toEqual({ ok: true })
  })

  it('returns degraded when all checks fail', async () => {
    obligationsService.listComplianceDeclarations.mockRejectedValue(
      new Error('timeout')
    )
    organisationsService.listComplianceOrganisations.mockRejectedValue(
      new Error('timeout')
    )
    getServiceOAuthAccessToken.mockRejectedValue(new Error('auth error'))
    previewCancellationTemplate.mockRejectedValue(new Error('notify error'))
    caseManagementService.listCases.mockRejectedValue(
      new Error('case management error')
    )
    generateToken.mockRejectedValue(new Error('sts error'))

    const result = await runHealthChecks()

    expect(result.message).toBe('degraded')
    expect(Object.values(result.checks).every((c) => !c.ok)).toBe(true)
  })

  it('runs all checks in parallel (all six are called even when one fails)', async () => {
    obligationsService.listComplianceDeclarations.mockRejectedValue(
      new Error('down')
    )

    await runHealthChecks()

    expect(organisationsService.listComplianceOrganisations).toHaveBeenCalled()
    expect(getServiceOAuthAccessToken).toHaveBeenCalled()
    expect(previewCancellationTemplate).toHaveBeenCalled()
    expect(caseManagementService.listCases).toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalled()
  })

  describe('case-management-secure', () => {
    it('generates a token for the configured audience with the STS client', async () => {
      await runHealthChecks({ sts })

      expect(generateToken).toHaveBeenCalledWith(
        sts,
        'api://case-management',
        5000,
        expect.any(AbortSignal)
      )
    })

    it('calls health/secure on the case management base URL with the bearer token and a 5s timeout', async () => {
      await runHealthChecks({ sts })

      expect(fetchMock).toHaveBeenCalledOnce()
      expect(fetchMock).toHaveBeenCalledWith(
        'https://case-management.test/health/secure',
        {
          method: 'GET',
          headers: { Authorization: 'Bearer web-identity-token' },
          signal: expect.any(AbortSignal)
        }
      )
    })

    it('leaves the other checks authenticating as before', async () => {
      await runHealthChecks({ sts })

      expect(getServiceOAuthAccessToken).toHaveBeenCalledWith({
        clientId: 'test-client-id',
        clientSecret: 'test-client-secret',
        scope: 'api://test/.default',
        tokenEndpoint: 'https://login.test/token'
      })
      expect(createWasteObligationsApiService).toHaveBeenCalledWith({
        requestTimeoutMs: 5000
      })
      expect(createWasteOrganisationsApiService).toHaveBeenCalledWith({
        requestTimeoutMs: 5000
      })
      expect(createCaseManagementApiService).toHaveBeenCalledWith({
        sessionUser: expect.objectContaining({ nationId: 1 }),
        requestTimeoutMs: 5000
      })
      expect(generateToken).toHaveBeenCalledOnce()
    })

    it('reports degraded without calling STS when no audience is configured', async () => {
      configValues['caseManagementApi.webIdentityAudience'] = ''

      const result = await runHealthChecks({ sts })

      expect(result.message).toBe('degraded')
      expect(result.checks['case-management-secure']).toEqual({
        ok: false,
        error: 'WebIdentity audience is not configured'
      })
      expect(generateToken).not.toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('reports degraded when the token cannot be generated', async () => {
      generateToken.mockRejectedValue(new Error('AccessDenied'))

      const result = await runHealthChecks({ sts })

      expect(result.message).toBe('degraded')
      expect(result.checks['case-management-secure']).toEqual({
        ok: false,
        error: 'AccessDenied'
      })
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('reports degraded when health/secure rejects the token', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 401 })

      const result = await runHealthChecks({ sts })

      expect(result.message).toBe('degraded')
      expect(result.checks['case-management-secure']).toEqual({
        ok: false,
        error: 'health/secure responded with status 401'
      })
      expect(result.checks['case-management']).toEqual({ ok: true })
    })

    it('reports degraded when health/secure is unreachable', async () => {
      fetchMock.mockRejectedValue(new Error('fetch failed'))

      const result = await runHealthChecks({ sts })

      expect(result.checks['case-management-secure']).toEqual({
        ok: false,
        error: 'fetch failed'
      })
    })
  })
})
