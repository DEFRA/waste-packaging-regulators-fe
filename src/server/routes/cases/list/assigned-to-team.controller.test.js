import { randomUUID } from 'node:crypto'
import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import {
  followRedirect,
  givenCases,
  makeCaseRecord
} from '#test-helpers/cases-list.js'

describe('Assigned to team tab', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it.each([
    ['direct-producers', 'DIRECT_PRODUCER'],
    ['compliance-schemes', 'COMPLIANCE_SCHEME']
  ])(
    'shows cases assigned to colleagues for %s with who they are assigned to and the count',
    async (type, producerType) => {
      // Arrange
      const colleagueA = randomUUID()
      const colleagueB = randomUUID()
      const colleagueCases = [
        makeCaseRecord(1, {
          producerType,
          assignedToId: colleagueA,
          assignedToName: 'Test Colleague A'
        }),
        makeCaseRecord(2, {
          producerType,
          assignedToId: colleagueB,
          assignedToName: 'Test Colleague B'
        }),
        makeCaseRecord(3, {
          producerType,
          assignedToId: colleagueA,
          assignedToName: 'Test Colleague A'
        })
      ]
      givenCases(colleagueCases)

      // Act
      const response = await app.get(`/cases?type=${type}&tab=assigned-to-team`)

      // Assert
      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain(
        'aria-current="page">Assigned to team (3)'
      )
      expect(response.payload).toContain(
        '<strong>3</strong>\n        cases assigned to your team'
      )
      const $ = cheerio.load(response.payload)
      expect(
        $('.app-cases-table th')
          .map((_, th) => $(th).text().trim())
          .get()
      ).toEqual([
        'Select all',
        'Organisation name',
        'Organisation ID',
        'Date submitted',
        'Submission status',
        'Assigned to'
      ])
      expect(
        $('.app-cases-table tbody tr')
          .map((_, row) => $(row).find('td').last().text().trim())
          .get()
      ).toEqual(['Test Colleague A', 'Test Colleague B', 'Test Colleague A'])
      // The list shows the oldest submission first.
      expect(
        $('input[name="caseIds"]')
          .map((_, input) => $(input).val())
          .get()
      ).toEqual(colleagueCases.map((record) => record.id).toReversed())
      expect(response.payload).toContain(
        `href="/cases/CSoC/${colleagueCases[0].id}?type=${type}&amp;tab=assigned-to-team"`
      )
      expect(
        $(
          `form[action="/cases/unassign?type=${type}&tab=assigned-to-team"] button[type="submit"]`
        )
          .text()
          .trim()
      ).toBe('Unassign')
    }
  )

  it('shows only colleagues’ cases, not my own or unassigned ones', async () => {
    // Arrange
    const colleagueCase = makeCaseRecord(1, {
      assignedToId: randomUUID(),
      assignedToName: 'Test Colleague A'
    })
    const myCase = makeCaseRecord(2, {
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: 'Test Regulator Me'
    })
    const unassignedCase = makeCaseRecord(3)
    givenCases([colleagueCase, myCase, unassignedCase])

    // Act
    const response = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-team'
    )

    // Assert
    expect(response.payload).toContain('Unassigned (1)')
    expect(response.payload).toContain('Assigned to me (1)')
    expect(response.payload).toContain(
      'aria-current="page">Assigned to team (1)'
    )
    const $ = cheerio.load(response.payload)
    expect(
      $('input[name="caseIds"]')
        .map((_, input) => $(input).val())
        .get()
    ).toEqual([colleagueCase.id])
  })

  it('shows only cases assigned to colleagues in my nation', async () => {
    // Arrange
    const englandCase = makeCaseRecord(1, {
      assignedToId: randomUUID(),
      assignedToName: 'Test Colleague England'
    })
    const scotlandCase = makeCaseRecord(2, {
      nation: 'SCOTLAND',
      assignedToId: randomUUID(),
      assignedToName: 'Test Colleague Scotland'
    })
    givenCases([englandCase, scotlandCase])

    // Act
    const response = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-team'
    )

    // Assert
    expect(response.payload).toContain(
      'aria-current="page">Assigned to team (1)'
    )
    const $ = cheerio.load(response.payload)
    expect(
      $('input[name="caseIds"]')
        .map((_, input) => $(input).val())
        .get()
    ).toEqual([englandCase.id])
  })

  it('paginates cases assigned to colleagues in pages of 20', async () => {
    // Arrange
    givenCases(
      Array.from({ length: 25 }, (_, index) =>
        makeCaseRecord(index + 1, {
          assignedToId: randomUUID(),
          assignedToName: 'Test Colleague A'
        })
      )
    )

    // Act
    const page1 = await app.get('/cases?tab=assigned-to-team')
    const page2 = await app.get('/cases?tab=assigned-to-team&page=2')

    // Assert
    const $page1 = cheerio.load(page1.payload)
    expect($page1('input[name="caseIds"]')).toHaveLength(20)
    expect(page1.payload).toContain('Assigned to team (25)')
    expect($page1('nav.govuk-pagination')).toHaveLength(1)
    const $page2 = cheerio.load(page2.payload)
    expect($page2('input[name="caseIds"]')).toHaveLength(5)
    expect(page2.payload).toContain('Producer 005 Ltd')
    expect(page2.payload).toContain('Producer 001 Ltd')
  })

  it('says there are no cases assigned to the team when there are none', async () => {
    // Arrange
    givenCases([])

    // Act
    const response = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-team'
    )

    // Assert
    expect(response.payload).toContain(
      'aria-current="page">Assigned to team (0)'
    )
    expect(response.payload).toContain(
      'There are no cases assigned to your team.'
    )
  })

  it('falls back to the English Assigned to column heading in Welsh', async () => {
    // Arrange
    givenCases([
      makeCaseRecord(1, {
        assignedToId: randomUUID(),
        assignedToName: 'Test Colleague A'
      })
    ])

    // Act
    const response = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-team&lang=cy'
    )

    // Assert
    expect(response.payload).toContain('Wedi neilltuo i&#39;r tîm (1)')
    expect(
      cheerio.load(response.payload)('.app-cases-table th').last().text().trim()
    ).toBe('Assigned to')
  })

  it.each([
    ['direct-producers', 'DIRECT_PRODUCER'],
    ['compliance-schemes', 'COMPLIANCE_SCHEME']
  ])(
    'unassigns a colleague’s %s case and stays on Assigned to team',
    async (type, producerType) => {
      // Arrange
      const colleague = randomUUID()
      const target = makeCaseRecord(1, {
        producerType,
        assignedToId: colleague,
        assignedToName: 'Test Colleague A'
      })
      const remaining = makeCaseRecord(2, {
        producerType,
        assignedToId: colleague,
        assignedToName: 'Test Colleague A'
      })
      const alreadyUnassigned = makeCaseRecord(3, { producerType })
      const store = givenCases([target, remaining, alreadyUnassigned])
      const unassignRequests = []
      getMockServer().use(
        http.post(
          `${config.get('caseManagementApi.baseUrl')}/cases/unassign`,
          async ({ request }) => {
            const body = await request.json()
            unassignRequests.push(body)
            const result = store.unassignCases(body, {
              userId: request.headers.get('x-cdp-user-id'),
              nation: request.headers.get('x-cdp-user-nation')
            })
            return HttpResponse.json({
              unassigned: result.unassigned,
              failed: result.failed
            })
          }
        )
      )
      const cookie = await app.signIn()

      // Act
      const postRes = await app.post(
        `/cases/unassign?type=${type}&tab=assigned-to-team`,
        `type=${type}&page=1&caseIds=${target.id}`,
        cookie
      )
      givenCases([
        { ...target, assignedToId: null, assignedToName: null },
        remaining,
        alreadyUnassigned
      ])
      const { response: listRes, cookie: listCookie } = await followRedirect(
        app,
        postRes,
        cookie
      )
      const unassignedTabRes = await app.get(
        `/cases?type=${type}&tab=unassigned`,
        listCookie
      )

      // Assert
      expect(unassignRequests).toEqual([
        { caseIds: [target.id], actorName: 'James Walker' }
      ])
      expect(postRes.statusCode).toBe(302)
      expect(postRes.headers.location).toBe(
        `/cases?type=${type}&tab=assigned-to-team`
      )
      expect(listRes.payload).toContain('1 submission unassigned')
      expect(listRes.payload).toContain('Unassigned (2)')
      expect(listRes.payload).toContain(
        'aria-current="page">Assigned to team (1)'
      )
      const $list = cheerio.load(listRes.payload)
      expect(
        $list('input[name="caseIds"]')
          .map((_, input) => $list(input).val())
          .get()
      ).toEqual([remaining.id])
      // Unassigned lists the oldest submission first.
      const $unassigned = cheerio.load(unassignedTabRes.payload)
      expect(
        $unassigned('input[name="caseIds"]')
          .map((_, input) => $unassigned(input).val())
          .get()
      ).toEqual([alreadyUnassigned.id, target.id])
    }
  )

  it('asks me to select a submission when I unassign with none selected', async () => {
    // Arrange
    const target = makeCaseRecord(1, {
      assignedToId: randomUUID(),
      assignedToName: 'Test Colleague A'
    })
    givenCases([target])
    let unassignCalled = false
    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/unassign`,
        () => {
          unassignCalled = true
          return HttpResponse.json({ unassigned: [], failed: [] })
        }
      )
    )
    const cookie = await app.signIn()

    // Act
    const postRes = await app.post(
      '/cases/unassign?type=direct-producers&tab=assigned-to-team',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes } = await followRedirect(app, postRes, cookie)

    // Assert
    expect(unassignCalled).toBe(false)
    expect(postRes.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-team'
    )
    expect(errorRes.payload).toContain('There is a problem')
    expect(errorRes.payload).toContain(
      `<a href="#select-${target.id}">Select a submission to unassign</a>`
    )
    expect(errorRes.payload).toContain(
      '<span class="govuk-visually-hidden">Error: </span>Select a submission to unassign'
    )
    expect(errorRes.payload).toContain(
      'aria-current="page">Assigned to team (1)'
    )
  })

  it('shows the unassign error and banner in Welsh on Assigned to team', async () => {
    // Arrange
    const target = makeCaseRecord(1, {
      assignedToId: randomUUID(),
      assignedToName: 'Test Colleague A'
    })
    givenCases([target])
    const cookie = await app.signIn()

    // Act
    const errorPost = await app.post(
      '/cases/unassign?type=direct-producers&tab=assigned-to-team&lang=cy',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes, cookie: errorCookie } = await followRedirect(
      app,
      errorPost,
      cookie
    )
    const unassignPost = await app.post(
      '/cases/unassign?type=direct-producers&tab=assigned-to-team&lang=cy',
      `type=direct-producers&page=1&caseIds=${target.id}`,
      errorCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      unassignPost,
      errorCookie
    )

    // Assert
    expect(errorPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-team&lang=cy'
    )
    expect(errorRes.payload).toContain('Mae problem')
    expect(errorRes.payload).toContain(
      'Gwall: </span>Dewiswch gyflwyniad i&#39;w heb ei neilltuo'
    )
    expect(unassignPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-team&lang=cy'
    )
    expect(listRes.payload).toContain('Llwyddiant')
    expect(listRes.payload).toContain('1 cyflwyniad heb ei neilltuo')
  })

  it('rejects unassigning to a tab that has no Unassign button', async () => {
    // Arrange
    givenCases([])

    // Act
    const postRes = await app.post(
      '/cases/unassign?type=direct-producers&tab=completed',
      'type=direct-producers&page=1'
    )
    const getRes = await app.get(
      '/cases/unassign?type=direct-producers&tab=unassigned'
    )

    // Assert
    expect(postRes.statusCode).toBe(400)
    expect(getRes.statusCode).toBe(400)
  })
})
