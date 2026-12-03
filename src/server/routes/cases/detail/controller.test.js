import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { caseManagementRecords } from '#mocks/case-management/fixtures.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'

vi.mock(
  '#server/common/helpers/regulator-case-management-nation.js',
  async (importOriginal) => {
    const actual = await importOriginal()
    return {
      getRegulatorCaseManagementNation: vi.fn(
        actual.getRegulatorCaseManagementNation
      )
    }
  }
)

function givenCases(records) {
  getMockServer().use(
    ...caseManagementHandlers(createCaseManagementStore(records))
  )
}

describe('#casesDetail', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    givenCases(caseManagementRecords)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it('is not found when case management is disabled', async () => {
    config.set('caseManagement.enabled', false)
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(404)
  })

  it('renders submission details for a CSoC case', async () => {
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Howco Group plc')
    expect(response.payload).toContain('data-testid="wrc-heading"')
    expect(response.payload).toContain('Assigned to')
    expect(response.payload).toContain('govuk-hint">Unassigned')
    expect(response.payload).toContain('data-testid="obligations-table"')
    expect(response.payload).not.toContain('Case summary')
    expect(response.payload).not.toContain('Case history')
  })

  it('returns not found for an unknown case id', async () => {
    const response = await app.get('/cases/CSoC/unknown-case-id')
    expect(response.statusCode).toBe(404)
  })

  it('returns not found when route case type does not match', async () => {
    const response = await app.get('/cases/Other/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(404)
  })

  it('returns not found for a case in another nation', async () => {
    const response = await app.get('/cases/CSoC/01JBR0WALESDP01')
    expect(response.statusCode).toBe(404)
  })

  it('renders a cancelled CSoC case when declaration data is available', async () => {
    const response = await app.get('/cases/CSoC/01JBR0CANCELLEDDP01')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Howco Group plc')
  })

  it('renders Welsh copy with lang=cy', async () => {
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01?lang=cy')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('2026 tystysgrif cydymffurfio')
    expect(response.payload).not.toContain('Crynodeb yr achos')
  })

  it('shows submission unavailable when the declaration is missing', async () => {
    givenCases([
      {
        ...caseManagementRecords[0],
        id: '01JBR0MISSINGDECL',
        sourceSystemId: 'does-not-exist'
      }
    ])

    const response = await app.get('/cases/CSoC/01JBR0MISSINGDECL')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('data-testid="submission-unavailable"')
    expect(response.payload).toContain('Submission details are unavailable')
  })

  it('returns CM not-found as user not-found, not service unavailable', async () => {
    const response = await app.get('/cases/CSoC/01JBR0WALESDP01')
    expect(response.statusCode).toBe(404)
    expect(response.payload).not.toContain('Sorry, the service is unavailable')
  })

  it('is forbidden when the regulator has no Case Management nation', async () => {
    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(403)
  })
})
