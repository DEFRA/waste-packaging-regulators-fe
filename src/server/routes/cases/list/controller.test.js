import { randomUUID } from 'node:crypto'
import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { AccountApiService } from '#services/account-api.service.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'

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

function expectEmptySelectionCell($, caseId) {
  expect($(`input#select-${caseId}`)).toHaveLength(0)
  const firstCell = $(`a[href*="/cases/CSoC/${caseId}"]`)
    .closest('tr')
    .children('td')
    .first()
  expect(firstCell.text().trim()).toBe('')
  expect(firstCell.children()).toHaveLength(0)
}

describe('#casesList', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    config.set('caseManagement.assignEnabled', false)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
    config.set('caseManagement.assignEnabled', false)
  })

  it('is not found when the case management flag is off', async () => {
    // Arrange
    config.set('caseManagement.enabled', false)

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.statusCode).toBe(404)
  })

  it('is not found rather than bad request for invalid query when the case management flag is off', async () => {
    config.set('caseManagement.enabled', false)
    const getAccountSpy = vi.spyOn(
      AccountApiService.prototype,
      'getAccountDetailsById'
    )
    try {
      const response = await app.get('/cases?type=everyone')

      expect(response.statusCode).toBe(404)
      expect(getAccountSpy).not.toHaveBeenCalled()
    } finally {
      getAccountSpy.mockRestore()
    }
  })

  it.each([
    ['organisation type', '/cases?type=everyone'],
    [
      'SQLi organisation type',
      '/cases?type=case%20randomblob(1000000)%20when%20not%20null%20then%201%20else%201%20end'
    ],
    ['tab', '/cases?tab=everything'],
    ['lang', "/cases?lang=en-GB'%20OR%201%3D1"]
  ])('is a bad request for an unknown %s', async (_, url) => {
    // Act
    const response = await app.get(url)

    // Assert
    expect(response.statusCode).toBe(400)
  })

  it('rejects invalid query params before calling the Account API', async () => {
    const getAccountSpy = vi.spyOn(
      AccountApiService.prototype,
      'getAccountDetailsById'
    )
    try {
      const response = await app.get(
        '/cases?type=case%20randomblob(1000000)%20when%20not%20null%20then%201%20else%201%20end'
      )

      expect(response.statusCode).toBe(400)
      expect(getAccountSpy).not.toHaveBeenCalled()
    } finally {
      getAccountSpy.mockRestore()
    }
  })

  it('is forbidden when the regulator has no Case Management nation', async () => {
    // Arrange
    getRegulatorCaseManagementNation.mockReturnValueOnce(null)

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.statusCode).toBe(403)
  })

  it.each([
    ['is down', () => new HttpResponse(null, { status: 503 })],
    ['is not found', () => new HttpResponse(null, { status: 404 })],
    ['cannot be reached', () => HttpResponse.error()]
  ])(
    'says the service is unavailable when Case Management %s',
    async (_, resolver) => {
      // Arrange
      getMockServer().use(
        http.get(`${config.get('caseManagementApi.baseUrl')}/cases`, resolver)
      )

      // Act
      const response = await app.get('/cases')

      // Assert
      expect(response.statusCode).toBe(503)
      expect(response.payload).toContain('Sorry, the service is unavailable')
    }
  )

  it('says there is a problem with the service when Case Management errors', async () => {
    // Arrange
    getMockServer().use(
      http.get(
        `${config.get('caseManagementApi.baseUrl')}/cases`,
        () => new HttpResponse(null, { status: 500 })
      )
    )

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.statusCode).toBe(500)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
  })

  it('shows a state it has no status for as it is', async () => {
    // Arrange
    givenCases([
      {
        id: randomUUID(),
        caseType: 'CSoC',
        stateId: 'UNDER_REVIEW',
        isTerminal: false,
        submittedAt: '2026-12-15T10:30:00.000Z',
        nation: 'ENGLAND',
        orgId: '100010',
        assignedToId: null,
        producerType: 'DIRECT_PRODUCER',
        displayData: {
          organisationName: { value: 'Producer Ltd', type: 'string' }
        }
      }
    ])

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.payload).toContain('UNDER_REVIEW')
  })

  it('renders a selection checkbox when stateId is missing', async () => {
    const caseId = randomUUID()
    givenCases([makeCaseRecord(1, { id: caseId, stateId: null })])

    const response = await app.get('/cases')

    const $ = cheerio.load(response.payload)
    expect($(`input#select-${caseId}[name="caseIds"]`)).toHaveLength(1)
  })

  it('shows the page layout', async () => {
    // Arrange
    givenCases([])

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('2026 relevant year')
    expect(response.payload).toContain(
      'View certificates and statements of compliance'
    )
    expect(response.payload).toContain('Search by organisation name or ID')
    expect(response.payload).toContain(
      'aria-current="page" href="/cases?type=direct-producers">Direct producers'
    )
    expect(response.payload).toContain('Compliance schemes')
    expect(response.payload).toContain('Download report (Excel)')
    expect(response.payload).toContain('aria-current="page">Unassigned (0)')
    expect(response.payload).toContain('Assigned to me (0)')
    expect(response.payload).toContain('Assigned to team (0)')
    expect(response.payload).toContain('Completed (0)')
    expect(response.payload).not.toContain('>\n  Assign\n</a>')
    expect(response.payload).toContain('Assign to me\n</button>')
    const $ = cheerio.load(response.payload)
    expect(
      $(
        'form[action="/cases/assign-to-me?type=direct-producers"] button[type="submit"]'
      ).attr('data-prevent-double-click')
    ).toBe('true')
    expect(response.payload).toContain('name="CSRFToken"')
  })

  it('lists open unassigned direct producer cases in the regulator nation', async () => {
    // Arrange
    const dpCaseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: dpCaseId,
        orgId: '550e8400-e29b-41d4-a716-446655440010',
        submittedAt: '2026-12-15T10:30:00.000Z',
        displayData: {
          organisationName: {
            value: 'Unassigned Producer Ltd',
            type: 'string'
          },
          organisationReference: { value: '100010', type: 'string' }
        }
      }),
      makeCaseRecord(2, {
        orgId: '200001',
        producerType: 'COMPLIANCE_SCHEME',
        displayData: {
          organisationName: { value: 'Scheme Ltd', type: 'string' }
        }
      }),
      makeCaseRecord(3, {
        orgId: '100011',
        stateId: 'ACCEPTED',
        isTerminal: true,
        displayData: {
          organisationName: { value: 'Concluded Producer Ltd', type: 'string' }
        }
      }),
      makeCaseRecord(4, {
        orgId: '100012',
        nation: 'WALES',
        displayData: {
          organisationName: { value: 'Welsh Producer Ltd', type: 'string' }
        }
      })
    ])

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.payload).toContain('Unassigned (1)')
    expect(response.payload).toContain(
      '<strong>1</strong>\n        unassigned case\n'
    )
    expect(response.payload).toContain('Unassigned Producer Ltd')
    expect(response.payload).toContain(
      `href="/cases/CSoC/${dpCaseId}?type=direct-producers&amp;tab=unassigned"`
    )
    expect(response.payload).toContain('100010')
    expect(response.payload).toContain('15 December 2026')
    expect(response.payload).toContain('govuk-tag--blue">Pending')
    expect(response.payload).toContain('id="select-all" data-case-select-all')
    expect(response.payload).not.toContain('id="select-all" data-todo')
    expect(response.payload).toContain(
      `name="caseIds" value="${dpCaseId}" data-case-select-item`
    )
    expect(response.payload).not.toContain('Scheme Ltd')
    expect(response.payload).not.toContain('Concluded Producer Ltd')
    expect(response.payload).not.toContain('Welsh Producer Ltd')
  })

  it('lists open unassigned compliance scheme cases and excludes direct producers', async () => {
    // Arrange
    const schemeCase = makeCaseRecord(1, {
      orgId: '550e8400-e29b-41d4-a716-446655440201',
      producerType: 'COMPLIANCE_SCHEME',
      submittedAt: '2026-12-15T10:30:00.000Z',
      displayData: {
        organisationName: {
          value: 'Unassigned Scheme Ltd',
          type: 'string'
        },
        organisationReference: { value: '200001', type: 'string' }
      }
    })
    givenCases([
      schemeCase,
      makeCaseRecord(2, {
        orgId: '100010',
        producerType: 'DIRECT_PRODUCER',
        displayData: {
          organisationName: { value: 'Producer Only Ltd', type: 'string' }
        }
      })
    ])

    // Act
    const response = await app.get('/cases?type=compliance-schemes')

    // Assert
    expect(response.payload).toContain('aria-current="page">Unassigned (1)')
    expect(response.payload).toContain(
      '<strong>1</strong>\n        unassigned submission\n'
    )
    expect(response.payload).toContain('Unassigned Scheme Ltd')
    expect(response.payload).toContain(
      `href="/cases/CSoC/${schemeCase.id}?type=compliance-schemes&amp;tab=unassigned"`
    )
    expect(response.payload).toContain('200001')
    expect(response.payload).toContain('15 December 2026')
    expect(response.payload).toContain('govuk-tag--blue">Pending')
    expect(response.payload).toContain('id="select-all" data-case-select-all')
    expect(response.payload).toContain(
      `name="caseIds" value="${schemeCase.id}" data-case-select-item`
    )
    expect(response.payload).not.toContain('Producer Only Ltd')
    expect(response.payload).not.toContain('unassigned case')
  })

  it('shows the compliance schemes page layout', async () => {
    givenCases([])

    const response = await app.get('/cases?type=compliance-schemes')

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain(
      'aria-current="page" href="/cases?type=compliance-schemes">Compliance schemes'
    )
    expect(response.payload).toContain('Download report (Excel)')
    expect(response.payload).toContain('aria-current="page">Unassigned (0)')
    expect(response.payload).toContain('Assigned to me (0)')
    expect(response.payload).toContain('Assigned to team (0)')
    expect(response.payload).toContain('Completed (0)')
    expect(response.payload).not.toContain('>\n  Assign\n</a>')
    expect(response.payload).toContain('Assign to me\n</button>')
    expect(response.payload).toContain(
      'action="/cases/assign-to-me?type=compliance-schemes"'
    )
  })

  it('shows unassigned compliance scheme submission count in the tab and heading', async () => {
    givenCases(
      Array.from({ length: 4 }, (_, index) =>
        makeCaseRecord(index + 1, { producerType: 'COMPLIANCE_SCHEME' })
      )
    )

    const response = await app.get('/cases?type=compliance-schemes')

    expect(response.payload).toContain('aria-current="page">Unassigned (4)')
    expect(response.payload).toContain(
      '<strong>4</strong>\n        unassigned submissions\n'
    )
  })

  it('says there are no unassigned submissions for compliance schemes when there are none', async () => {
    givenCases([])

    const response = await app.get('/cases?type=compliance-schemes')

    expect(response.payload).toContain('Unassigned (0)')
    expect(response.payload).toContain('No unassigned submissions')
    expect(response.payload).not.toContain('There are no unassigned cases.')
  })

  it('shows no cases on the other compliance scheme tabs', async () => {
    givenCases([])

    const response = await app.get(
      '/cases?type=compliance-schemes&tab=completed'
    )

    expect(response.payload).toContain('Assigned to me (0)')
    expect(response.payload).toContain('Assigned to team (0)')
    expect(response.payload).toContain('aria-current="page">Completed (0)')
    expect(response.payload).toContain('No completed submissions')
    expect(response.payload).not.toContain('>\n  Assign\n</a>')
    expect(response.payload).toContain('Assign to me\n</a>')
    expect(response.payload).toContain('href="#todo" role="button"')
    expect(response.payload).not.toContain('/cases/assign-to-me')
  })

  it('lists open unassigned compliance scheme cases in the regulator nation only', async () => {
    const schemeCaseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: schemeCaseId,
        orgId: '200010',
        producerType: 'COMPLIANCE_SCHEME',
        displayData: {
          organisationName: {
            value: 'England Scheme Ltd',
            type: 'string'
          }
        }
      }),
      makeCaseRecord(2, {
        orgId: '200011',
        producerType: 'COMPLIANCE_SCHEME',
        nation: 'SCOTLAND',
        displayData: {
          organisationName: { value: 'Scotland Scheme Ltd', type: 'string' }
        }
      }),
      makeCaseRecord(3, {
        orgId: '100010',
        producerType: 'DIRECT_PRODUCER',
        displayData: {
          organisationName: { value: 'Producer Only Ltd', type: 'string' }
        }
      })
    ])

    const response = await app.get('/cases?type=compliance-schemes')

    expect(response.payload).toContain('Unassigned (1)')
    expect(response.payload).toContain('England Scheme Ltd')
    expect(response.payload).not.toContain('Scotland Scheme Ltd')
    expect(response.payload).not.toContain('Producer Only Ltd')
  })

  it('paginates unassigned cases in pages of 20, oldest first', async () => {
    // Arrange
    givenCases(
      Array.from({ length: 25 }, (_, index) => makeCaseRecord(index + 1))
    )

    // Act
    const page1 = await app.get('/cases')
    const page2 = await app.get('/cases?page=2')

    // Assert
    const $page1 = cheerio.load(page1.payload)
    expect($page1('input[name="caseIds"]')).toHaveLength(20)
    expect(page1.payload).toContain('Unassigned (25)')
    expect(page1.payload).toContain('Producer 025 Ltd')
    expect(page1.payload).toContain('Producer 006 Ltd')
    expect(page1.payload).not.toContain('Producer 005 Ltd')
    expect($page1('nav.govuk-pagination')).toHaveLength(1)

    const $page2 = cheerio.load(page2.payload)
    expect($page2('input[name="caseIds"]')).toHaveLength(5)
    expect(
      $page2(
        'form[action="/cases/assign-to-me?type=direct-producers&page=2"] button[type="submit"]'
      )
    ).toHaveLength(1)
    expect(page2.payload).toContain('Producer 005 Ltd')
    expect(page2.payload).toContain('Producer 001 Ltd')
    expect(page2.payload).not.toContain('Producer 025 Ltd')
  })

  it('says there are no unassigned cases when there are none', async () => {
    // Arrange
    givenCases([])

    // Act
    const response = await app.get('/cases')

    // Assert
    expect(response.payload).toContain('Unassigned (0)')
    expect(response.payload).toContain('There are no unassigned cases.')
  })

  it('clamps requested pages above 1000 before calling the Case Management API', async () => {
    const cases = Array.from({ length: 25 }, (_, index) =>
      makeCaseRecord(index + 1)
    )
    givenCases(cases)

    const response = await app.get('/cases?page=1001')

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('aria-label="Page 2"')
    expect(response.payload).toContain('aria-current="page"')
    expect(response.payload).toContain(
      cases[0].displayData.organisationName.value
    )
  })

  it('shows no cases on the other direct producer tabs', async () => {
    // Arrange
    givenCases([])

    // Act
    const response = await app.get('/cases?type=direct-producers&tab=completed')

    // Assert
    expect(response.payload).toContain('Assigned to me (0)')
    expect(response.payload).toContain('Assigned to team (0)')
    expect(response.payload).toContain('aria-current="page">Completed (0)')
    expect(response.payload).toContain('No completed submissions')
    expect(response.payload).not.toContain('>\n  Assign\n</a>')
    expect(response.payload).toContain('Assign to me\n</a>')
    expect(response.payload).toContain('href="#todo" role="button"')
    expect(response.payload).not.toContain('/cases/assign-to-me')
  })

  it('lists completed direct producer cases with decision tags and actioned by', async () => {
    const completedCaseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: completedCaseId,
        stateId: 'CANCELLED',
        isTerminal: true,
        submittedAt: '2026-11-10T10:30:00.000Z',
        assignedToId: 'user-regulator-1',
        assignedToName: 'Alex Regulator',
        displayData: {
          organisationName: {
            value: 'Cancelled Producer Ltd',
            type: 'string'
          }
        }
      }),
      makeCaseRecord(2, {
        stateId: 'ACCEPTED',
        isTerminal: true,
        assignedToName: 'Other Nation Regulator',
        nation: 'SCOTLAND',
        displayData: {
          organisationName: { value: 'Scottish Completed Ltd', type: 'string' }
        }
      }),
      makeCaseRecord(3, {
        displayData: {
          organisationName: { value: 'Open Producer Ltd', type: 'string' }
        }
      })
    ])

    const response = await app.get('/cases?type=direct-producers&tab=completed')

    expect(response.payload).toContain('aria-current="page">Completed (1)')
    expect(response.payload).toContain(
      'These are completed submissions for the 2026 relevant year.'
    )
    expect(response.payload).toContain(
      '<strong>1</strong>\n        completed submission\n'
    )
    expect(response.payload).toContain('Actioned by')
    expect(response.payload).toContain('Cancelled Producer Ltd')
    expect(response.payload).toContain('Alex Regulator')
    expect(response.payload).toContain('govuk-tag--yellow">Cancelled')
    expect(response.payload).toContain(
      `href="/cases/CSoC/${completedCaseId}?type=direct-producers&amp;tab=completed"`
    )
    expect(response.payload).not.toContain('Scottish Completed Ltd')
    expect(response.payload).not.toContain('Open Producer Ltd')
    expect(response.payload).toContain('Assign to me\n</a>')
    expect(response.payload).not.toContain('/cases/assign-to-me')
    const $ = cheerio.load(response.payload)
    expect($('#select-all')).toHaveLength(0)
    expectEmptySelectionCell($, completedCaseId)
  })

  it('searches cases via GET /cases/search without the not-implemented placeholder', async () => {
    const caseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: caseId,
        displayData: {
          organisationName: {
            value: 'Cases List Search Ltd',
            type: 'string'
          },
          organisationReference: { value: '100811', type: 'string' }
        }
      })
    ])

    const response = await app.get(
      '/certificates-of-compliance/cases?type=direct-producers&tab=unassigned&search=Cases%20List'
    )

    expect(response.statusCode).toBe(200)
    expect(response.payload).not.toContain('action="#todo"')
    expect(response.payload).toContain('Cases List Search Ltd')
    expect(response.payload).toContain('Date submitted')
    expect(response.payload).toContain(`/cases/CSoC/${caseId}`)
    expect(response.payload).toContain('tab=unassigned')
  })

  it('shows search validation errors without styling the bulk-action form as errored', async () => {
    givenCases([])

    const response = await app.get(
      '/certificates-of-compliance/cases?type=direct-producers&tab=unassigned&search=a'
    )

    expect(response.statusCode).toBe(200)
    const $ = cheerio.load(response.payload)
    expect($('.govuk-error-summary a[href="#search"]').text()).toContain(
      'Enter at least 3 characters'
    )
    const bulkForm = $('form[action*="/cases/assign-to-me"]').first()
    expect(bulkForm.find('.govuk-form-group--error')).toHaveLength(0)
    expect($('#search-results')).toHaveLength(0)
  })

  it('shows an error when search is empty whitespace', async () => {
    givenCases([])

    const response = await app.get(
      '/cases?type=direct-producers&tab=unassigned&search=%20%20'
    )

    expect(response.statusCode).toBe(200)
    const $ = cheerio.load(response.payload)
    expect($('.govuk-error-summary a[href="#search"]').text()).toContain(
      'Enter an organisation name or ID'
    )
  })

  it('returns zero search results when the search API responds with 403 Forbidden', async () => {
    givenCases([])
    getMockServer().use(
      http.get(
        `${config.get('caseManagementApi.baseUrl')}/cases/search`,
        () => new HttpResponse(null, { status: 403 })
      )
    )

    const response = await app.get(
      '/cases?type=direct-producers&tab=unassigned&search=ValidTerm'
    )

    expect(response.statusCode).toBe(200)
    const $ = cheerio.load(response.payload)
    expect($('.govuk-error-summary')).toHaveLength(0)
    expect($('#search-results')).toHaveLength(1)
    expect($('#search-results').text()).toContain('0 results for')
  })

  it('links search results assigned to the signed-in user with tab=assigned-to-me', async () => {
    const caseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: caseId,
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker',
        displayData: {
          organisationName: {
            value: 'My Assigned Search Ltd',
            type: 'string'
          },
          organisationReference: { value: '100812', type: 'string' }
        }
      })
    ])

    const response = await app.get(
      '/cases?type=direct-producers&tab=unassigned&search=My%20Assigned'
    )

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('My Assigned Search Ltd')
    expect(response.payload).toContain(
      `href="/cases/CSoC/${caseId}?type=direct-producers&amp;tab=assigned-to-me"`
    )
  })

  it('shows combined search and selection errors on GET after unassign validation', async () => {
    givenCases([
      makeCaseRecord(1, {
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker'
      })
    ])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      'type=direct-producers&page=1',
      cookie
    )
    expect(postRes.statusCode).toBe(302)
    const listCookie = app.nextCookie(postRes, cookie)
    const response = await app.get(
      `${postRes.headers.location}&search=a`,
      listCookie
    )

    expect(response.statusCode).toBe(200)
    const $ = cheerio.load(response.payload)
    expect($('.govuk-error-summary a[href="#search"]').text()).toContain(
      'Enter at least 3 characters'
    )
    expect($('.govuk-error-summary a[href^="#select-"]').text()).toContain(
      'Select a submission to unassign'
    )
    expect($('#case-selection-error')).toHaveLength(1)
  })

  it('lists completed compliance scheme cases with accepted and cancelled tags', async () => {
    const acceptedId = randomUUID()
    const cancelledId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: acceptedId,
        producerType: 'COMPLIANCE_SCHEME',
        stateId: 'ACCEPTED',
        isTerminal: true,
        assignedToName: 'Jamie Walker',
        displayData: {
          organisationName: { value: 'Accepted Scheme Ltd', type: 'string' }
        }
      }),
      makeCaseRecord(2, {
        id: cancelledId,
        producerType: 'COMPLIANCE_SCHEME',
        stateId: 'CANCELLED',
        isTerminal: true,
        assignedToName: 'Pat Taylor',
        displayData: {
          organisationName: { value: 'Cancelled Scheme Ltd', type: 'string' }
        }
      })
    ])

    const response = await app.get(
      '/cases?type=compliance-schemes&tab=completed'
    )

    expect(response.payload).toContain('aria-current="page">Completed (2)')
    expect(response.payload).toContain(
      '<strong>2</strong>\n        completed submissions\n'
    )
    expect(response.payload).toContain('Accepted Scheme Ltd')
    expect(response.payload).toContain('Cancelled Scheme Ltd')
    expect(response.payload).toContain('govuk-tag--green">Accepted')
    expect(response.payload).toContain('govuk-tag--yellow">Cancelled')
    expect(response.payload).toContain('Jamie Walker')
    expect(response.payload).toContain('Pat Taylor')
    const $ = cheerio.load(response.payload)
    expect($('#select-all')).toHaveLength(1)
    expect($(`input#select-${acceptedId}[name="caseIds"]`)).toHaveLength(1)
    expectEmptySelectionCell($, cancelledId)
  })

  it('lists a case cancelled after reopen as cancelled with no checkbox', async () => {
    const cancelledAfterReopenId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: cancelledAfterReopenId,
        stateId: 'CANCELLED_AFTER_REOPEN',
        isTerminal: true,
        displayData: {
          organisationName: { value: 'Reopened Producer Ltd', type: 'string' }
        }
      })
    ])

    const response = await app.get('/cases?type=direct-producers&tab=completed')

    expect(response.payload).toContain('Reopened Producer Ltd')
    expect(response.payload).toContain('govuk-tag--yellow">Cancelled')
    expect(response.payload).not.toContain('CANCELLED_AFTER_REOPEN')
    const $ = cheerio.load(response.payload)
    expect($('#select-all')).toHaveLength(0)
    expectEmptySelectionCell($, cancelledAfterReopenId)
  })

  it('lists a case closed with no change as accepted with a checkbox', async () => {
    const closedNoChangeId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: closedNoChangeId,
        stateId: 'CLOSED_NO_CHANGE',
        isTerminal: true,
        displayData: {
          organisationName: { value: 'Unchanged Producer Ltd', type: 'string' }
        }
      })
    ])

    const response = await app.get('/cases?type=direct-producers&tab=completed')

    expect(response.payload).toContain('Unchanged Producer Ltd')
    expect(response.payload).toContain('govuk-tag--green">Accepted')
    expect(response.payload).not.toContain('CLOSED_NO_CHANGE')
    const $ = cheerio.load(response.payload)
    expect($('#select-all')).toHaveLength(1)
    expect($(`input#select-${closedNoChangeId}[name="caseIds"]`)).toHaveLength(
      1
    )
  })

  it.each([
    ['direct-producers', 'unassigned'],
    ['direct-producers', 'completed'],
    ['compliance-schemes', 'unassigned'],
    ['compliance-schemes', 'completed']
  ])(
    'shows the Assign button on %s %s tab when caseManagement.assignEnabled is true',
    async (type, tab) => {
      config.set('caseManagement.assignEnabled', true)
      givenCases([])

      const response = await app.get(`/cases?type=${type}&tab=${tab}`)

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('>\n  Assign\n</a>')
    }
  )

  it.each(['assigned-to-me', 'assigned-to-team'])(
    'does not show the Assign button on %s tab even when caseManagement.assignEnabled is true',
    async (tab) => {
      config.set('caseManagement.assignEnabled', true)
      givenCases([])

      const response = await app.get(`/cases?type=direct-producers&tab=${tab}`)

      expect(response.statusCode).toBe(200)
      expect(response.payload).not.toContain('>\n  Assign\n</a>')
    }
  )
})
