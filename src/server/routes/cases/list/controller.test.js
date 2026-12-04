import { randomUUID } from 'node:crypto'
import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { AccountApiService } from '#services/account-api.service.js'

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
  const store = createCaseManagementStore(records)
  getMockServer().use(...caseManagementHandlers(store))
  return store
}

function makeCaseRecord(index, overrides = {}) {
  const orgNamePrefix =
    overrides.producerType === 'COMPLIANCE_SCHEME' ? 'Scheme' : 'Producer'
  const suffix = String(index).padStart(3, '0')
  return {
    id: randomUUID(),
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: new Date(
      Date.UTC(2026, 11, 15, 10, 30, 0) - index * 60000
    ).toISOString(),
    nation: 'ENGLAND',
    orgId: String(100000 + index),
    assignedToId: null,
    assignedToName: null,
    producerType: 'DIRECT_PRODUCER',
    displayData: {
      organisationName: {
        value: `${orgNamePrefix} ${suffix} Ltd`,
        type: 'string'
      }
    },
    timeline: [
      {
        action: 'case-created',
        actionDisplayName: 'Case created',
        performedAt: '2026-12-15T10:30:00.000Z',
        performedById: 'service:test',
        performedByName: 'System',
        details: {}
      }
    ],
    ...overrides
  }
}

describe('#casesList', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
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
    expect(response.payload).toContain('>\n  Assign\n</a>')
    expect(response.payload).toContain('Assign to me\n</button>')
    expect(response.payload).toContain('name="CSRFToken"')
  })

  it('lists open unassigned direct producer cases in the regulator nation', async () => {
    // Arrange
    const dpCaseId = randomUUID()
    givenCases([
      makeCaseRecord(1, {
        id: dpCaseId,
        orgId: '100010',
        submittedAt: '2026-12-15T10:30:00.000Z',
        displayData: {
          organisationName: {
            value: 'Unassigned Producer Ltd',
            type: 'string'
          }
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
    givenCases([
      makeCaseRecord(1, {
        orgId: '200001',
        producerType: 'COMPLIANCE_SCHEME',
        displayData: {
          organisationName: {
            value: 'Unassigned Scheme Ltd',
            type: 'string'
          }
        }
      }),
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
    expect(response.payload).toContain('Unassigned Scheme Ltd')
    expect(response.payload).toContain('200001')
    expect(response.payload).not.toContain('Producer Only Ltd')
  })

  it('paginates unassigned cases in pages of 20 (Scenario 3)', async () => {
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
    expect(page1.payload).toContain('Producer 001 Ltd')
    expect(page1.payload).toContain('Producer 020 Ltd')
    expect(page1.payload).not.toContain('Producer 021 Ltd')
    expect($page1('nav.govuk-pagination')).toHaveLength(1)

    const $page2 = cheerio.load(page2.payload)
    expect($page2('input[name="caseIds"]')).toHaveLength(5)
    expect(page2.payload).toContain('Producer 021 Ltd')
    expect(page2.payload).toContain('Producer 025 Ltd')
    expect(page2.payload).not.toContain('Producer 001 Ltd')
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

  it('shows no cases on the other direct producer tabs', async () => {
    // Arrange
    givenCases([])

    // Act
    const response = await app.get('/cases?type=direct-producers&tab=completed')

    // Assert
    expect(response.payload).toContain('Assigned to me (0)')
    expect(response.payload).toContain('Assigned to team (0)')
    expect(response.payload).toContain('aria-current="page">Completed (0)')
    expect(response.payload).toContain('There are no completed cases.')
  })

  describe('POST /cases/assign-to-me', () => {
    it.each([
      ['direct-producers', 'DIRECT_PRODUCER'],
      ['compliance-schemes', 'COMPLIANCE_SCHEME']
    ])(
      'assigns one %s case to the signed-in regulator and stays on Unassigned (Scenario 1)',
      async (type, producerType) => {
        // Arrange
        const target = makeCaseRecord(1, { producerType })
        const remaining = makeCaseRecord(2, { producerType })
        givenCases([target, remaining])
        const cookie = await app.signIn()

        // Act
        const postRes = await app.post(
          '/cases/assign-to-me',
          `type=${type}&page=1&caseIds=${target.id}`,
          cookie
        )
        const afterPostCookie = app.nextCookie(postRes, cookie)
        const listRes = await app.get(postRes.headers.location, afterPostCookie)
        const reloadRes = await app.get(
          postRes.headers.location,
          app.nextCookie(listRes, afterPostCookie)
        )
        const assignedTabRes = await app.get(
          `/cases?type=${type}&tab=assigned-to-me`,
          app.nextCookie(reloadRes, afterPostCookie)
        )

        // Assert
        expect(postRes.statusCode).toBe(302)
        expect(postRes.headers.location).toBe(
          `/cases?type=${type}&tab=unassigned`
        )
        expect(listRes.payload).toContain('1 submission assigned to you')
        expect(listRes.payload).toContain('Unassigned (1)')
        expect(listRes.payload).toContain('Assigned to me (1)')
        expect(listRes.payload).not.toContain(
          target.displayData.organisationName.value
        )
        expect(listRes.payload).toContain(
          remaining.displayData.organisationName.value
        )
        expect(reloadRes.payload).not.toContain('1 submission assigned to you')
        expect(assignedTabRes.payload).toContain(
          target.displayData.organisationName.value
        )
      }
    )

    it.each([
      ['direct-producers', 'DIRECT_PRODUCER'],
      ['compliance-schemes', 'COMPLIANCE_SCHEME']
    ])(
      'assigns multiple %s cases and shows plural success banner (Scenario 2)',
      async (type, producerType) => {
        // Arrange
        const cases = [1, 2, 3, 4].map((index) =>
          makeCaseRecord(index, { producerType })
        )
        givenCases(cases)
        const cookie = await app.signIn()
        const selected = cases
          .slice(0, 3)
          .map((c) => `caseIds=${c.id}`)
          .join('&')

        // Act
        const postRes = await app.post(
          '/cases/assign-to-me',
          `type=${type}&page=1&${selected}`,
          cookie
        )
        const listRes = await app.get(
          postRes.headers.location,
          app.nextCookie(postRes, cookie)
        )

        // Assert
        expect(listRes.payload).toContain('3 submissions assigned to you')
        expect(listRes.payload).toContain('Unassigned (1)')
        expect(listRes.payload).toContain('Assigned to me (3)')
        for (const assigned of cases.slice(0, 3)) {
          expect(listRes.payload).not.toContain(
            assigned.displayData.organisationName.value
          )
        }
        expect(listRes.payload).toContain(
          cases[3].displayData.organisationName.value
        )
      }
    )

    it('assigns only page 1 cases and leaves page 2 cases unassigned (Scenario 3)', async () => {
      // Arrange
      const cases = Array.from({ length: 25 }, (_, index) =>
        makeCaseRecord(index + 1)
      )
      givenCases(cases)
      const cookie = await app.signIn()
      const page1Ids = cases
        .slice(0, 20)
        .map((c) => `caseIds=${c.id}`)
        .join('&')

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&${page1Ids}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      expect(listRes.payload).toContain('20 submissions assigned to you')
      expect(listRes.payload).toContain('Unassigned (5)')
      expect(listRes.payload).toContain('Assigned to me (20)')
      expect(listRes.payload).toContain('Producer 021 Ltd')
      expect(listRes.payload).toContain('Producer 025 Ltd')
    })

    it('clamps to the previous page when the last case on page 2 is assigned', async () => {
      // Arrange
      const cases = Array.from({ length: 21 }, (_, index) =>
        makeCaseRecord(index + 1)
      )
      givenCases(cases)
      const cookie = await app.signIn()

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=2&caseIds=${cases[20].id}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      expect(postRes.headers.location).toBe(
        '/cases?type=direct-producers&tab=unassigned&page=2'
      )
      expect(listRes.statusCode).toBe(200)
      expect(listRes.payload).toContain('1 submission assigned to you')
      expect(listRes.payload).toContain('Producer 001 Ltd')
    })

    it.each(['direct-producers', 'compliance-schemes'])(
      'shows error summary and inline error without calling the API when no cases are selected for %s (Scenario 4)',
      async (type) => {
        // Arrange
        givenCases([
          makeCaseRecord(1, {
            producerType:
              type === 'compliance-schemes'
                ? 'COMPLIANCE_SCHEME'
                : 'DIRECT_PRODUCER'
          })
        ])
        let assignCalled = false
        getMockServer().use(
          http.post(
            `${config.get('caseManagementApi.baseUrl')}/cases/assign`,
            () => {
              assignCalled = true
              return HttpResponse.json({ assigned: [], failed: [] })
            }
          )
        )
        const cookie = await app.signIn()

        // Act
        const response = await app.post(
          '/cases/assign-to-me',
          `type=${type}&page=1`,
          cookie
        )

        // Assert
        expect(assignCalled).toBe(false)
        expect(response.statusCode).toBe(200)
        expect(response.payload).toContain(
          'Error: View certificates and statements of compliance'
        )
        expect(response.payload).toContain('There is a problem')
        expect(response.payload).toContain(
          '<a href="#case-selection-error">Select a submission to assign to you</a>'
        )
        expect(response.payload).toContain(
          '<p id="case-selection-error" class="govuk-error-message">'
        )
      }
    )

    it('shows two banners on partial failure when one case was already assigned (Scenario 5)', async () => {
      // Arrange
      const openA = makeCaseRecord(1)
      const openB = makeCaseRecord(2)
      const alreadyAssigned = makeCaseRecord(3, {
        assignedToId: 'caseworker-2',
        assignedToName: 'Jason Smith'
      })
      const store = givenCases([openA, openB, alreadyAssigned])
      const cookie = await app.signIn()

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&caseIds=${openA.id}&caseIds=${openB.id}&caseIds=${alreadyAssigned.id}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      const $ = cheerio.load(listRes.payload)
      const banners = $('.govuk-notification-banner')
      expect(banners).toHaveLength(2)
      expect(listRes.payload).toContain('2 submissions assigned to you')
      expect(listRes.payload).toContain(
        '1 submission could not be assigned because it has already been assigned'
      )
      expect(
        store.getCaseById(alreadyAssigned.id, 'ENGLAND').assignedToId
      ).toBe('caseworker-2')
      expect(
        store.getCaseById(alreadyAssigned.id, 'ENGLAND').assignedToName
      ).toBe('Jason Smith')
      expect(store.getCaseById(openA.id, 'ENGLAND').assignedToId).toBe(
        MOCK_AUTH_USER_OIDS.en
      )
      expect(store.getCaseById(openB.id, 'ENGLAND').assignedToId).toBe(
        MOCK_AUTH_USER_OIDS.en
      )
    })

    it('shows only the important banner in plural when multiple cases are already assigned', async () => {
      // Arrange
      const takenA = makeCaseRecord(1, {
        assignedToId: 'caseworker-2',
        assignedToName: 'Jason Smith'
      })
      const takenB = makeCaseRecord(2, {
        assignedToId: 'caseworker-2',
        assignedToName: 'Jason Smith'
      })
      givenCases([takenA, takenB])
      const cookie = await app.signIn()

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&caseIds=${takenA.id}&caseIds=${takenB.id}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      const $ = cheerio.load(listRes.payload)
      expect($('.govuk-notification-banner')).toHaveLength(1)
      expect(listRes.payload).not.toContain('assigned to you')
      expect(listRes.payload).toContain(
        '2 submissions could not be assigned because they have already been assigned'
      )
    })

    it('shows fallback failure banner when assignment fails for a non-already-assigned reason', async () => {
      // Arrange
      const terminal = makeCaseRecord(1, {
        stateId: 'ACCEPTED',
        isTerminal: true
      })
      givenCases([terminal])
      const cookie = await app.signIn()

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&caseIds=${terminal.id}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      expect(listRes.payload).toContain('1 submission could not be assigned')
      expect(listRes.payload).not.toContain('because it has already been')
    })

    it('records assignment history with timestamp and user name (Scenario 6)', async () => {
      // Arrange
      const target = makeCaseRecord(1)
      const store = givenCases([target])
      const cookie = await app.signIn()

      // Act
      await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&caseIds=${target.id}`,
        cookie
      )
      const updated = store.getCaseById(target.id, 'ENGLAND')
      const detailRes = await app.get(`/cases/CSoC/${target.id}`, cookie)

      // Assert
      expect(updated.assignedToId).toBe(MOCK_AUTH_USER_OIDS.en)
      expect(updated.assignedToName).toBe('James Walker')
      expect(updated.assignedAt).toBeTruthy()
      expect(updated.timeline).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            action: 'assigned',
            performedById: MOCK_AUTH_USER_OIDS.en,
            performedByName: 'James Walker',
            performedAt: updated.assignedAt
          })
        ])
      )
      expect(detailRes.statusCode).toBe(200)
      expect(detailRes.payload).toContain('James Walker')
    })

    it('sends all 10 selected cases in a single POST /cases/assign request (Scenario 8)', async () => {
      // Arrange
      const cases = Array.from({ length: 10 }, (_, index) =>
        makeCaseRecord(index + 1)
      )
      const store = givenCases(cases)
      const capturedBodies = []
      const assignBaseUrl = `${config.get('caseManagementApi.baseUrl')}/cases/assign`
      getMockServer().use(
        http.post(assignBaseUrl, async ({ request }) => {
          const body = await request.json()
          capturedBodies.push(body)
          const result = store.assignCases(body, {
            userId: request.headers.get('x-cdp-user-id'),
            nation: request.headers.get('x-cdp-user-nation')
          })
          return HttpResponse.json({
            assigned: result.assigned,
            failed: result.failed
          })
        })
      )
      const cookie = await app.signIn()
      const payload = cases.map((c) => `caseIds=${c.id}`).join('&')

      // Act
      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&page=1&${payload}`,
        cookie
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      // Assert
      expect(capturedBodies).toHaveLength(1)
      expect(capturedBodies[0]).toEqual({
        caseIds: cases.map((c) => c.id),
        assigneeId: MOCK_AUTH_USER_OIDS.en,
        assigneeName: 'James Walker',
        actorName: 'James Walker',
        onlyIfUnassigned: true
      })
      expect(listRes.payload).toContain('10 submissions assigned to you')
      expect(listRes.payload).toContain('Assigned to me (10)')
    })

    it('renders Welsh validation error and success banner when lang=cy', async () => {
      // Arrange
      const target = makeCaseRecord(1)
      givenCases([target])
      const cookie = await app.signIn()

      // Act — validation error in Welsh
      const errorRes = await app.post(
        '/cases/assign-to-me?lang=cy',
        'type=direct-producers&page=1',
        cookie
      )

      expect(errorRes.payload).toContain('Mae problem')
      expect(errorRes.payload).toContain(
        'Dewiswch gyflwyniad i&#39;w neilltuo i chi'
      )

      // Act — assign 1 case in Welsh
      const postRes = await app.post(
        '/cases/assign-to-me?lang=cy',
        `type=direct-producers&page=1&caseIds=${target.id}`,
        app.nextCookie(errorRes, cookie)
      )
      const listRes = await app.get(
        postRes.headers.location,
        app.nextCookie(postRes, cookie)
      )

      expect(postRes.headers.location).toBe(
        '/cases?type=direct-producers&tab=unassigned&lang=cy'
      )
      expect(listRes.payload).toContain(
        '1 cyflwyniad wedi&#39;i neilltuo i chi'
      )
    })

    it('enforces feature flag, nation check, type validation, CSRF, and upstream error handling', async () => {
      // Feature flag off -> 404
      config.set('caseManagement.enabled', false)
      const flagOffRes = await app.post(
        '/cases/assign-to-me',
        'type=direct-producers'
      )
      expect(flagOffRes.statusCode).toBe(404)
      config.set('caseManagement.enabled', true)

      // Unmapped nation -> 403
      getRegulatorCaseManagementNation.mockReturnValueOnce(null)
      const unmappedRes = await app.post(
        '/cases/assign-to-me',
        'type=direct-producers'
      )
      expect(unmappedRes.statusCode).toBe(403)

      // Invalid type -> 400
      const invalidTypeRes = await app.post(
        '/cases/assign-to-me',
        'type=everyone'
      )
      expect(invalidTypeRes.statusCode).toBe(400)

      // Missing CSRF token -> 403
      const noCsrfRes = await app.rawInject({
        method: 'POST',
        url: '/cases/assign-to-me',
        payload: 'type=direct-producers',
        headers: { 'content-type': 'application/x-www-form-urlencoded' }
      })
      expect(noCsrfRes.statusCode).toBe(403)

      // Upstream 500 -> 500 error page
      const target = makeCaseRecord(1)
      givenCases([target])
      getMockServer().use(
        http.post(
          `${config.get('caseManagementApi.baseUrl')}/cases/assign`,
          () => new HttpResponse(null, { status: 500 })
        )
      )
      const upstreamErrRes = await app.post(
        '/cases/assign-to-me',
        `type=direct-producers&caseIds=${target.id}`
      )
      expect(upstreamErrRes.statusCode).toBe(500)
      expect(upstreamErrRes.payload).toContain(
        'Sorry, there is a problem with the service'
      )
    })
  })

  describe('Assigned to me tab (Scenario 7)', () => {
    it.each([
      ['direct-producers', 'DIRECT_PRODUCER'],
      ['compliance-schemes', 'COMPLIANCE_SCHEME']
    ])(
      'shows only cases assigned to me for %s, accurate count, and Unassign button',
      async (type, producerType) => {
        // Arrange
        const otherType =
          producerType === 'DIRECT_PRODUCER'
            ? 'COMPLIANCE_SCHEME'
            : 'DIRECT_PRODUCER'
        const myCases = Array.from({ length: 10 }, (_, index) =>
          makeCaseRecord(index + 1, {
            producerType,
            assignedToId: MOCK_AUTH_USER_OIDS.en,
            assignedToName: 'James Walker'
          })
        )
        const otherUserCase = makeCaseRecord(11, {
          producerType,
          assignedToId: 'caseworker-2',
          assignedToName: 'Jason Smith',
          displayData: {
            organisationName: { value: 'Jason Assigned Ltd', type: 'string' }
          }
        })
        const wrongProducerTypeCase = makeCaseRecord(12, {
          producerType: otherType,
          assignedToId: MOCK_AUTH_USER_OIDS.en,
          assignedToName: 'James Walker',
          displayData: {
            organisationName: {
              value: 'Other Producer Type Ltd',
              type: 'string'
            }
          }
        })
        const unassignedCase = makeCaseRecord(13, {
          producerType,
          displayData: {
            organisationName: { value: 'Still Unassigned Ltd', type: 'string' }
          }
        })
        givenCases([
          ...myCases,
          otherUserCase,
          wrongProducerTypeCase,
          unassignedCase
        ])

        // Act
        const response = await app.get(`/cases?type=${type}&tab=assigned-to-me`)

        // Assert
        expect(response.statusCode).toBe(200)
        expect(response.payload).toContain('Unassigned (1)')
        expect(response.payload).toContain(
          'aria-current="page">Assigned to me (10)'
        )
        expect(response.payload).toContain(
          '<strong>10</strong>\n        cases assigned to you'
        )
        expect(response.payload).toContain('>\n  Unassign\n</a>')
        expect(response.payload).not.toContain('Assign to me')
        expect(response.payload).toContain('id="select-all" data-todo')
        expect(response.payload).toContain(
          myCases[0].displayData.organisationName.value
        )
        expect(response.payload).toContain(
          myCases[9].displayData.organisationName.value
        )
        expect(response.payload).not.toContain('Jason Assigned Ltd')
        expect(response.payload).not.toContain('Other Producer Type Ltd')
        expect(response.payload).not.toContain('Still Unassigned Ltd')
      }
    )
  })
})
